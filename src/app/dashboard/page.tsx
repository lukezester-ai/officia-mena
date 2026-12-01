import { db } from '@/lib/db/db';
import { invoices } from '@/lib/db/schema/invoices';
import { clients } from '@/lib/db/schema/clients';
import { products } from '@/lib/db/schema/inventory';
import { expenses } from '@/lib/db/schema/expenses';
import { invoicePayments } from '@/lib/db/schema/invoice_payments';
import { bankAccounts, bankTransactions } from '@/lib/db/schema/bank';
import { accounts, journalEntries, journalLines } from '@/lib/db/schema/accounting';
import { requireTenant } from '@/lib/auth/get-tenant';
import { and, eq, gte, lte, inArray, sql } from 'drizzle-orm';
import { cookies } from 'next/headers';
import { FileText, Users, Package, Wallet, TrendingUp } from 'lucide-react';
import Link from 'next/link';

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ period?: string; currency?: string }> }) {
  const tenant = await requireTenant();
  const params = await searchParams;
  const locale = (await cookies()).get('officia_locale')?.value === 'en' ? 'en' : 'ar';
  const currency = ['SAR', 'AED', 'BHD', 'KWD', 'OMR', 'QAR', 'USD', 'EUR'].includes(params.currency || '') ? params.currency! : (tenant.baseCurrency || 'SAR');
  const period = ['30d', '90d', '12m', 'year'].includes(params.period || '') ? params.period! : '12m';
  const now = new Date();
  const periodStart = new Date(now);
  if (period === '30d') periodStart.setDate(now.getDate() - 30);
  else if (period === '90d') periodStart.setDate(now.getDate() - 90);
  else if (period === 'year') periodStart.setUTCMonth(0, 1);
  else periodStart.setUTCMonth(now.getUTCMonth() - 11, 1);
  periodStart.setHours(0, 0, 0, 0);

  // 1. Fetch metrics
  const allInvoiceRows = await db.select({ id: invoices.id, issueDate: invoices.issueDate, totalAmount: invoices.totalAmount, status: invoices.status, dueDate: invoices.dueDate })
    .from(invoices)
    .where(and(eq(invoices.tenantId, tenant.id), eq(invoices.currency, currency)));
  const invoiceRows = allInvoiceRows.filter((invoice) => invoice.issueDate >= periodStart && invoice.issueDate <= now);
  const paymentRows = await db.select({ invoiceId: invoicePayments.invoiceId, amount: invoicePayments.amount, paidAt: invoicePayments.paidAt })
    .from(invoicePayments).where(and(eq(invoicePayments.tenantId, tenant.id), eq(invoicePayments.currency, currency)));
  const paidByInvoice = new Map<string, number>();
  for (const payment of paymentRows) paidByInvoice.set(payment.invoiceId, (paidByInvoice.get(payment.invoiceId) || 0) + Number(payment.amount));
  const [expenseRows, bankRows, pnlRows] = await Promise.all([
    db.select({ id: expenses.id, amount: expenses.amount, status: expenses.status }).from(expenses)
      .where(and(eq(expenses.tenantId, tenant.id), eq(expenses.currency, currency), gte(expenses.expenseDate, periodStart), lte(expenses.expenseDate, now), inArray(expenses.status, ['approved', 'reimbursed']))),
    db.select({ amount: bankTransactions.amount, type: bankTransactions.type }).from(bankTransactions)
      .innerJoin(bankAccounts, and(eq(bankTransactions.accountId, bankAccounts.id), eq(bankAccounts.tenantId, tenant.id)))
      .where(and(eq(bankTransactions.tenantId, tenant.id), eq(bankAccounts.currency, currency), eq(bankTransactions.status, 'reconciled'), gte(bankTransactions.transactionDate, periodStart), lte(bankTransactions.transactionDate, now))),
    db.select({ accountType: accounts.type, debit: journalLines.debit, credit: journalLines.credit }).from(journalLines)
      .innerJoin(accounts, and(eq(journalLines.accountId, accounts.id), eq(journalLines.tenantId, accounts.tenantId)))
      .innerJoin(journalEntries, and(eq(journalLines.journalEntryId, journalEntries.id), eq(journalEntries.tenantId, tenant.id)))
      .where(and(eq(journalLines.tenantId, tenant.id), eq(journalEntries.currency, currency), eq(journalEntries.status, 'posted'), gte(journalEntries.entryDate, periodStart), lte(journalEntries.entryDate, now), inArray(accounts.type, ['revenue', 'expense']))),
  ]);
  const paidExpenseRows = await db.select({ expenseId: bankTransactions.reconciledExpenseId, amount: bankTransactions.amount }).from(bankTransactions)
    .innerJoin(bankAccounts, and(eq(bankTransactions.accountId, bankAccounts.id), eq(bankAccounts.tenantId, tenant.id)))
    .where(and(eq(bankTransactions.tenantId, tenant.id), eq(bankAccounts.currency, currency), eq(bankTransactions.status, 'reconciled'), eq(bankTransactions.type, 'OUT'), inArray(bankTransactions.reconciledExpenseId, expenseRows.map((row) => row.id))));
  
  const clientsResult = await db.select({ count: sql<number>`count(*)` })
    .from(clients)
    .where(eq(clients.tenantId, tenant.id));
    
  const productsResult = await db.select({ count: sql<number>`count(*)` })
    .from(products)
    .where(eq(products.tenantId, tenant.id));

  const totalInvoices = invoiceRows.length;
  const periodPayments = paymentRows.filter((payment) => payment.paidAt >= periodStart && payment.paidAt <= now).reduce((sum, payment) => sum + Number(payment.amount), 0);
  const legacyPaid = invoiceRows.filter((invoice) => invoice.status === 'paid' && !paidByInvoice.has(invoice.id)).reduce((sum, invoice) => sum + Number(invoice.totalAmount || 0), 0);
  const totalRevenue = periodPayments + legacyPaid;
  const outstandingFor = (invoice: typeof allInvoiceRows[number]) => Math.max(0, Number(invoice.totalAmount || 0) - (paidByInvoice.get(invoice.id) || 0));
  const receivables = allInvoiceRows.filter((invoice) => ['issued', 'overdue'].includes(invoice.status || '')).reduce((sum, invoice) => sum + outstandingFor(invoice), 0);
  const overdue = allInvoiceRows.filter((invoice) => ['issued', 'overdue'].includes(invoice.status || '') && invoice.dueDate && invoice.dueDate < now)
    .reduce((sum, invoice) => sum + outstandingFor(invoice), 0);
  const netCashFlow = bankRows.reduce((sum, row) => sum + (row.type === 'IN' ? Math.abs(Number(row.amount || 0)) : -Math.abs(Number(row.amount || 0))), 0);
  const ledgerRevenue = pnlRows.reduce((sum, row) => sum + (row.accountType === 'revenue' ? Number(row.credit || 0) - Number(row.debit || 0) : 0), 0);
  const ledgerCosts = pnlRows.reduce((sum, row) => sum + (row.accountType === 'expense' ? Number(row.debit || 0) - Number(row.credit || 0) : 0), 0);
  const margin = ledgerRevenue > 0 ? (((ledgerRevenue - ledgerCosts) / ledgerRevenue) * 100) : 0;
  const paidByExpense = new Map<string, number>();
  for (const payment of paidExpenseRows) if (payment.expenseId) paidByExpense.set(payment.expenseId, (paidByExpense.get(payment.expenseId) || 0) + Math.abs(Number(payment.amount || 0)));
  const payables = expenseRows.filter((expense) => expense.status === 'approved')
    .reduce((sum, expense) => sum + Math.max(0, Number(expense.amount || 0) - (paidByExpense.get(expense.id) || 0)), 0);
  const totalClients = Number(clientsResult[0]?.count || 0);
  const totalProducts = Number(productsResult[0]?.count || 0);

  const chartStart = new Date();
  chartStart.setUTCMonth(chartStart.getUTCMonth() - 11, 1);
  chartStart.setUTCHours(0, 0, 0, 0);
  const monthlyRevenue = new Map<string, number>();
  for (const payment of paymentRows.filter((row) => row.paidAt >= chartStart)) {
    const key = `${payment.paidAt.getUTCFullYear()}-${payment.paidAt.getUTCMonth()}`;
    monthlyRevenue.set(key, (monthlyRevenue.get(key) || 0) + Number(payment.amount || 0));
  }
  for (const invoice of allInvoiceRows.filter((row) => row.status === 'paid' && !paidByInvoice.has(row.id) && row.issueDate >= chartStart)) {
    const key = `${invoice.issueDate.getUTCFullYear()}-${invoice.issueDate.getUTCMonth()}`;
    monthlyRevenue.set(key, (monthlyRevenue.get(key) || 0) + Number(invoice.totalAmount || 0));
  }
  const chartPoints = Array.from({ length: 12 }, (_, index) => {
    const month = new Date(Date.UTC(chartStart.getUTCFullYear(), chartStart.getUTCMonth() + index, 1));
    return monthlyRevenue.get(`${month.getUTCFullYear()}-${month.getUTCMonth()}`) || 0;
  });
  const maxPoint = Math.max(...chartPoints, 1);
  
  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-white">
            {locale === 'en' ? 'Welcome to' : 'مرحباً بك في'} <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-indigo-500">Officia MENA</span>
          </h1>
          <p className="text-zinc-400 mt-1">
            {locale === 'en' ? `Business overview (${tenant.name}).` : `نظرة عامة على أداء أعمالك (${tenant.name}).`}
          </p>
        </div>
      </div>

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-800 bg-zinc-900/50 p-4">
        <label className="grid gap-1 text-xs text-zinc-400">{locale === 'en' ? 'Period' : 'الفترة'}
          <select name="period" defaultValue={period} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
            <option value="30d">{locale === 'en' ? 'Last 30 days' : 'آخر 30 يوماً'}</option><option value="90d">{locale === 'en' ? 'Last 90 days' : 'آخر 90 يوماً'}</option>
            <option value="12m">{locale === 'en' ? 'Last 12 months' : 'آخر 12 شهراً'}</option><option value="year">{locale === 'en' ? 'This year' : 'هذا العام'}</option>
          </select>
        </label>
        <label className="grid gap-1 text-xs text-zinc-400">{locale === 'en' ? 'Currency' : 'العملة'}
          <select name="currency" defaultValue={currency} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">
            {['SAR', 'AED', 'BHD', 'KWD', 'OMR', 'QAR', 'USD', 'EUR'].map((code) => <option key={code}>{code}</option>)}
          </select>
        </label>
        <button className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-bold text-white">{locale === 'en' ? 'Apply' : 'تطبيق'}</button>
      </form>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        
        {/* Revenue Card */}
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-6 backdrop-blur-xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
            <Wallet className="w-24 h-24 text-emerald-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-center gap-3 text-zinc-400 mb-2">
              <div className="p-2 bg-emerald-500/10 text-emerald-400 rounded-lg">
                <Wallet className="w-5 h-5" />
              </div>
              <span className="font-medium">{locale === 'en' ? 'Paid revenue' : 'الإيرادات المحصلة'}</span>
            </div>
            <div className="text-3xl font-bold text-white flex items-end gap-2">
              <span className="font-sans" dir="ltr">{totalRevenue.toFixed(2)}</span>
              <span className="text-lg text-emerald-500 mb-1">{currency}</span>
            </div>
          </div>
        </div>

        {/* Invoices Card */}
        <Link href="/dashboard/invoices" className="bg-zinc-900/60 border border-zinc-800 hover:border-blue-500/50 rounded-2xl p-6 backdrop-blur-xl relative overflow-hidden group transition-all">
          <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
            <FileText className="w-24 h-24 text-blue-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-center gap-3 text-zinc-400 mb-2">
              <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg">
                <FileText className="w-5 h-5" />
              </div>
              <span className="font-medium">{locale === 'en' ? 'Invoices in period' : 'الفواتير في الفترة'}</span>
            </div>
            <div className="text-3xl font-bold text-white font-sans" dir="ltr">{totalInvoices}</div>
          </div>
        </Link>

        {/* Clients Card */}
        <Link href="/dashboard/clients" className="bg-zinc-900/60 border border-zinc-800 hover:border-indigo-500/50 rounded-2xl p-6 backdrop-blur-xl relative overflow-hidden group transition-all">
          <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
            <Users className="w-24 h-24 text-indigo-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-center gap-3 text-zinc-400 mb-2">
              <div className="p-2 bg-indigo-500/10 text-indigo-400 rounded-lg">
                <Users className="w-5 h-5" />
              </div>
              <span className="font-medium">{locale === 'en' ? 'Clients and companies' : 'العملاء والشركات'}</span>
            </div>
            <div className="text-3xl font-bold text-white font-sans" dir="ltr">{totalClients}</div>
          </div>
        </Link>

        {/* Products Card */}
        <Link href="/dashboard/products" className="bg-zinc-900/60 border border-zinc-800 hover:border-purple-500/50 rounded-2xl p-6 backdrop-blur-xl relative overflow-hidden group transition-all">
          <div className="absolute top-0 right-0 p-6 opacity-10 group-hover:opacity-20 transition-opacity">
            <Package className="w-24 h-24 text-purple-500" />
          </div>
          <div className="relative z-10">
            <div className="flex items-center gap-3 text-zinc-400 mb-2">
              <div className="p-2 bg-purple-500/10 text-purple-400 rounded-lg">
                <Package className="w-5 h-5" />
              </div>
              <span className="font-medium">{locale === 'en' ? 'Products and services' : 'المنتجات والخدمات'}</span>
            </div>
            <div className="text-3xl font-bold text-white font-sans" dir="ltr">{totalProducts}</div>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {[
          { title: locale === 'en' ? 'Open receivables' : 'الذمم المدينة', value: receivables, color: 'text-amber-400' },
          { title: locale === 'en' ? 'Approved expenses to pay' : 'مصروفات معتمدة غير مدفوعة', value: payables, color: 'text-orange-400' },
          { title: locale === 'en' ? 'Overdue invoices' : 'الفواتير المتأخرة', value: overdue, color: 'text-rose-400' },
          { title: locale === 'en' ? 'Reconciled bank cash flow' : 'التدفق النقدي البنكي المطابق', value: netCashFlow, color: netCashFlow >= 0 ? 'text-emerald-400' : 'text-rose-400' },
          { title: locale === 'en' ? 'Ledger operating margin' : 'الهامش التشغيلي من دفتر الأستاذ', value: `${margin.toFixed(1)}%`, color: 'text-blue-400' },
        ].map((metric) => <div key={metric.title} className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
          <p className="text-sm text-zinc-400">{metric.title}</p>
          <p className={`mt-3 text-2xl font-bold ${metric.color}`} dir="ltr">{typeof metric.value === 'number' ? `${metric.value.toLocaleString(locale === 'en' ? 'en-US' : 'ar-SA', { maximumFractionDigits: 2 })} ${currency}` : metric.value}</p>
          <p className="mt-1 text-xs text-zinc-500">{locale === 'en' ? `Selected period · ${period}` : `الفترة المحددة · ${period}`}</p>
        </div>)}
      </div>
      <p className="-mt-5 text-xs text-zinc-500">{locale === 'en' ? 'Cash flow uses reconciled bank transactions. Margin uses posted revenue and expense ledger entries, including recorded payroll and inventory cost.' : 'يُحتسب التدفق النقدي من معاملات البنك المطابقة، والهامش من قيود الإيرادات والمصروفات المرحلة، بما فيها الرواتب وتكلفة المخزون المسجلة.'}</p>

      {/* SVG Chart Section */}
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-8 backdrop-blur-xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-white">{locale === 'en' ? 'Collected revenue (last 12 months)' : 'الإيرادات المحصلة (آخر 12 شهر)'}</h2>
            <p className="text-sm text-zinc-400">{locale === 'en' ? 'Monthly sales overview' : 'نظرة عامة على نمو المبيعات'}</p>
          </div>
          <div className="p-3 bg-blue-500/10 text-blue-400 rounded-xl">
            <TrendingUp className="w-6 h-6" />
          </div>
        </div>

        {/* Custom SVG Area Chart */}
        <div className="h-72 w-full relative pt-4">
          <svg className="w-full h-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 1000 200">
            
            <defs>
              <linearGradient id="area-gradient" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor="#3b82f6" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#3b82f6" stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* Grid Lines */}
            <line x1="0" y1="0" x2="1000" y2="0" stroke="#27272a" strokeWidth="1" />
            <line x1="0" y1="50" x2="1000" y2="50" stroke="#27272a" strokeWidth="1" />
            <line x1="0" y1="100" x2="1000" y2="100" stroke="#27272a" strokeWidth="1" />
            <line x1="0" y1="150" x2="1000" y2="150" stroke="#27272a" strokeWidth="1" />
            <line x1="0" y1="200" x2="1000" y2="200" stroke="#27272a" strokeWidth="2" />

            {/* Area Path */}
            <path 
              d={`M 0 200 ${chartPoints.map((p, i) => `L ${(i / (chartPoints.length - 1)) * 1000} ${200 - (p / maxPoint) * 180}`).join(' ')} L 1000 200 Z`} 
              fill="url(#area-gradient)" 
            />

            {/* Line Path */}
            <path 
              d={`M 0 ${200 - (chartPoints[0] / maxPoint) * 180} ${chartPoints.map((p, i) => `L ${(i / (chartPoints.length - 1)) * 1000} ${200 - (p / maxPoint) * 180}`).join(' ')}`} 
              fill="none" 
              stroke="#3b82f6" 
              strokeWidth="4" 
              strokeLinejoin="round" 
              strokeLinecap="round" 
            />
            
            {/* Dots */}
            {chartPoints.map((p, i) => (
              <circle 
                key={i} 
                cx={(i / (chartPoints.length - 1)) * 1000} 
                cy={200 - (p / maxPoint) * 180} 
                r="6" 
                fill="#18181b" 
                stroke="#3b82f6" 
                strokeWidth="3" 
                className="hover:r-8 transition-all cursor-pointer"
              />
            ))}
          </svg>
          
          {/* X Axis Labels */}
          <div className="flex justify-between mt-4 text-xs font-medium text-zinc-500 font-sans" dir="ltr">
            {Array.from({ length: 12 }, (_, index) => new Date(Date.UTC(chartStart.getUTCFullYear(), chartStart.getUTCMonth() + index, 1))
              .toLocaleDateString(locale === 'en' ? 'en-US' : 'ar-SA', { month: 'short', timeZone: 'UTC' })).map((month, index) => <span key={`${month}-${index}`}>{month}</span>)}
          </div>
        </div>

      </div>

    </div>
  );
}
