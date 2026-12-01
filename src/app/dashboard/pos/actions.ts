'use server';

import { db } from '@/lib/db/db';
import { products, inventoryLevels, stockMovements } from '@/lib/db/schema/inventory';
import { invoices } from '@/lib/db/schema/invoices';
import { and, eq, inArray, sql } from 'drizzle-orm';
import { requireTenant } from '@/lib/auth/get-tenant';
import { revalidatePath } from 'next/cache';
import { generateZatcaQrCode, ZatcaTags } from '@/lib/accounting/zatca-qr';
import { postInventoryCogs, postPosSale } from '@/lib/accounting/postings';
import { requireRole } from '@/lib/auth/rbac';
import { z } from 'zod';

interface PosLineItem {
  id: string;
  qty: number;
}

const checkoutSchema = z.object({
  items: z.array(z.object({ id: z.string().uuid(), qty: z.number().int().positive().max(10_000) })).min(1).max(200),
  subtotal: z.number().finite().positive().max(999_999_999.99),
  vatRate: z.number().finite().min(0).max(100),
  paymentMethod: z.enum(['cash', 'card', 'bank_transfer']),
});

export async function getPosProducts() {
  try {
    const tenant = await requireTenant();
    
    // Fetch all products for this tenant with their quantities
    const data = await db
      .select({
        id: products.id,
        name: products.name,
        unitPrice: products.unitPrice,
        category: products.category,
        qty: inventoryLevels.quantity
      })
      .from(products)
      .leftJoin(inventoryLevels, eq(products.id, inventoryLevels.productId))
      .where(eq(products.tenantId, tenant.id))
      .limit(100); // Limit for POS performance
      
    // Map data to ensure no null quantities
    const mapped = data.map(p => ({
      ...p,
      qty: p.qty || 0
    }));
      
    return { success: true, data: mapped };
  } catch (error: unknown) {
    return { success: false, error: (error instanceof Error ? error.message : String(error)) };
  }
}

export async function checkoutPos(data: {
  items: PosLineItem[];
  subtotal: number;
  vatRate: number;
  paymentMethod: string;
}) {
  try {
    await requireRole('admin', 'finance', 'manager', 'member');
    const tenant = await requireTenant();
    data = checkoutSchema.parse(data);
    const vatRate = Number(tenant.defaultVatRate);
    if (!Number.isFinite(vatRate) || vatRate < 0 || vatRate > 100) throw new Error('Configure the company VAT rate in Tax settings before POS checkout.');
    
    const productIdsForPricing = data.items.map((item) => item.id);
    const pricedProducts = await db.select({ id: products.id, unitPrice: products.unitPrice })
      .from(products)
      .where(and(eq(products.tenantId, tenant.id), inArray(products.id, productIdsForPricing)));
    const priceByProductId = new Map(pricedProducts.map((product) => [product.id, Number(product.unitPrice)]));
    if (pricedProducts.length !== new Set(productIdsForPricing).size) {
      throw new Error('One or more products are invalid for this tenant.');
    }
    const subtotal = data.items.reduce((sum, item) => sum + (priceByProductId.get(item.id) || 0) * item.qty, 0);
    const vatAmount = subtotal * (vatRate / 100);
    const totalAmount = subtotal + vatAmount;
    
    // 1. Generate ZATCA QR (Since POS is immediate issuance)
    const zatcaData: ZatcaTags = {
      sellerName: tenant.name,
      vatNumber: tenant.trn || '',
      timestamp: new Date().toISOString(),
      invoiceTotal: totalAmount.toFixed(2),
      vatTotal: vatAmount.toFixed(2)
    };
    const qrCode = generateZatcaQrCode(zatcaData);
    
    // 2. Generate Invoice Number
    const invNumber = `POS-${new Date().toISOString().slice(0,10).replace(/-/g, '')}-${Math.floor(Math.random() * 10000)}`;

    // 3. Insert into Invoices Table (B2C Cash Customer)
    const [invoice] = await db.insert(invoices).values({
      tenantId: tenant.id,
      invoiceNumber: invNumber,
      clientName: 'Cash Customer (B2C)',
      clientTrn: null,
      subtotal: subtotal.toFixed(2),
      vatRate: vatRate.toFixed(2),
      vatCategory: 'standard', supplyType: 'domestic',
      currency: tenant.baseCurrency || 'SAR',
      vatAmount: vatAmount.toFixed(2),
      totalAmount: totalAmount.toFixed(2),
      issueDate: new Date(),
      status: 'issued',
      zatcaQrCode: qrCode,
      isZatcaReported: false,
      zatcaStatus: 'pending',
    }).returning();

    await postPosSale({
      tenantId: tenant.id,
      invoiceId: invoice.id,
      invoiceNumber: invNumber,
      subtotal,
      vatAmount,
      totalAmount,
      currency: invoice.currency,
      entryDate: invoice.issueDate,
    });

    const realItems = data.items.filter((item) => item.id && item.id.length >= 10);
    const productIds = realItems.map((item) => item.id);
    const productCosts = productIds.length > 0
      ? await db
          .select({
            id: products.id,
            costPrice: products.costPrice,
          })
          .from(products)
          .where(and(eq(products.tenantId, tenant.id), inArray(products.id, productIds)))
      : [];
    const costByProductId = new Map(productCosts.map((product) => [product.id, Number(product.costPrice || 0)]));
    const cogsAmount = realItems.reduce((sum, item) => {
      const unitCost = costByProductId.get(item.id) || 0;
      return sum + unitCost * Number(item.qty || 0);
    }, 0);

    await postInventoryCogs({
      tenantId: tenant.id,
      sourceId: invoice.id,
      referenceNumber: invNumber,
      amount: cogsAmount.toFixed(2),
      currency: invoice.currency,
      entryDate: invoice.issueDate,
    });

    // 4. Cross-Department Automation: Deduct Inventory
    for (const item of realItems) {
      
      // Reduce inventory
      await db.update(inventoryLevels)
        .set({ quantity: sql`${inventoryLevels.quantity} - ${item.qty}` })
        .where(and(eq(inventoryLevels.tenantId, tenant.id), eq(inventoryLevels.productId, item.id)));
        
      // Record stock movement (optional but good for tracking)
      // We assume warehouseId is the first one found for this product, for simplicity
      const invLevel = await db.query.inventoryLevels.findFirst({
        where: and(eq(inventoryLevels.tenantId, tenant.id), eq(inventoryLevels.productId, item.id))
      });
      if (invLevel) {
        await db.insert(stockMovements).values({
          tenantId: tenant.id,
          productId: item.id,
          warehouseId: invLevel.warehouseId,
          type: 'OUT',
          quantity: item.qty,
          referenceId: invNumber,
          notes: 'POS Sale'
        });
      }
    }
    
    revalidatePath('/dashboard/inventory');
    revalidatePath('/dashboard/taxes');
    revalidatePath('/dashboard/accounting');
    
    return { success: true, invoiceNumber: invNumber, qrCode };
  } catch (error: unknown) {
    console.error('POS Checkout error:', error);
    return { success: false, error: (error instanceof Error ? error.message : String(error)) };
  }
}
