import Link from 'next/link';
import { and, eq, inArray } from 'drizzle-orm';
import { db } from '@/lib/db/db';
import { requireTenant } from '@/lib/auth/get-tenant';
import { invoices } from '@/lib/db/schema/invoices';
import { invoicePayments } from '@/lib/db/schema/invoice_payments';
import { cookies } from 'next/headers';

const currencies = ['SAR', 'AED', 'BHD', 'KWD', 'OMR', 'QAR', 'USD', 'EUR'];

export default async function ReceivablesAgingPage({ searchParams }: { searchParams: Promise<{ currency?: string }> }) {
  const tenant = await requireTenant();
  const locale = (await cookies()).get('officia_locale')?.value === 'en' ? 'en' : 'ar';
  const en = locale === 'en';
  const params = await searchParams;
  const currency = currencies.includes(params.currency || '') ? params.currency! : (tenant.baseCurrency || 'SAR');
  const now = new Date();
  const openInvoices = await db.select({ id: invoices.id, invoiceNumber: invoices.invoiceNumber, clientName: invoices.clientName,
    totalAmount: invoices.totalAmount, issueDate: invoices.issueDate, dueDate: invoices.dueDate })
    .from(invoices).where(and(eq(invoices.tenantId, tenant.id), eq(invoices.currency, currency), inArray(invoices.status, ['issued', 'overdue'])));
  const payments = await db.select({ invoiceId: invoicePayments.invoiceId, amount: invoicePayments.amount }).from(invoicePayments)
    .where(and(eq(invoicePayments.tenantId, tenant.id), eq(invoicePayments.currency, currency)));
  const paidByInvoice = new Map<string, number>();
  for (const payment of payments) paidByInvoice.set(payment.invoiceId, (paidByInvoice.get(payment.invoiceId) || 0) + Number(payment.amount));
  const buckets = [0, 0, 0, 0, 0];
  const rows = openInvoices.map((invoice) => {
    const balance = Math.max(0, Number(invoice.totalAmount) - (paidByInvoice.get(invoice.id) || 0));
    const baseDate = invoice.dueDate || invoice.issueDate;
    const ageDays = Math.floor((now.getTime() - baseDate.getTime()) / 86_400_000);
    const bucket = ageDays < 0 ? 0 : ageDays <= 30 ? 1 : ageDays <= 60 ? 2 : ageDays <= 90 ? 3 : 4;
    buckets[bucket] += balance;
    return { ...invoice, balance, ageDays };
  }).filter((invoice) => invoice.balance > 0).sort((a, b) => b.ageDays - a.ageDays);
  const labels = en ? ['Not yet due', '1–30 days', '31–60 days', '61–90 days', 'Over 90 days'] : ['غير مستحق', '1–30 يوماً', '31–60 يوماً', '61–90 يوماً', 'أكثر من 90 يوماً'];
  const total = buckets.reduce((sum, value) => sum + value, 0);
  return <main className="mx-auto max-w-6xl space-y-6 p-6" dir={en ? 'ltr' : 'rtl'}>
    <div className="flex flex-wrap items-end justify-between gap-4"><div><Link href="/dashboard/invoices" className="text-sm font-bold text-emerald-700">{en ? 'Invoices' : 'الفواتير'}</Link>
      <h1 className="mt-2 text-3xl font-black text-zinc-900">{en ? 'Receivables aging' : 'أعمار الذمم المدينة'}</h1><p className="mt-1 text-sm text-zinc-600">{en ? 'Open balances after recorded payments.' : 'الأرصدة المفتوحة بعد طرح الدفعات المسجلة.'}</p></div>
      <form method="get" className="flex items-center gap-2"><label htmlFor="currency" className="text-sm">{en ? 'Currency' : 'العملة'}</label><select id="currency" name="currency" defaultValue={currency} className="rounded-lg border px-3 py-2">{currencies.map((code) => <option key={code}>{code}</option>)}</select><button className="rounded-lg bg-zinc-900 px-4 py-2 text-sm font-bold text-white">{en ? 'Apply' : 'تطبيق'}</button></form></div>
    <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">{labels.map((label, index) => <article key={label} className="rounded-2xl border bg-white p-5"><p className="text-sm text-zinc-500">{label}</p><p className="mt-2 text-xl font-black text-zinc-900" dir="ltr">{buckets[index].toLocaleString('en-US', { minimumFractionDigits: 2 })} {currency}</p></article>)}</section>
    <section className="overflow-x-auto rounded-2xl border bg-white"><div className="border-b p-4 font-black">{en ? 'Outstanding total: ' : 'الإجمالي المتبقي: '}<bdi dir="ltr">{new Intl.NumberFormat(en ? 'en-US' : 'ar-SA', { minimumFractionDigits: 2 }).format(total)} {currency}</bdi></div><table className="w-full text-right text-sm"><thead className="bg-zinc-50"><tr><th className="p-3">{en ? 'Invoice' : 'الفاتورة'}</th><th className="p-3">{en ? 'Customer' : 'العميل'}</th><th className="p-3">{en ? 'Due date' : 'الاستحقاق'}</th><th className="p-3">{en ? 'Aging' : 'حالة الاستحقاق'}</th><th className="p-3">{en ? 'Balance' : 'المتبقي'}</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id} className="border-t"><td className="p-3"><Link className="font-bold text-blue-700" href={`/dashboard/invoices/${row.id}`}>{row.invoiceNumber}</Link></td><td className="p-3">{row.clientName}</td><td className="p-3">{row.dueDate?.toLocaleDateString(en ? 'en-GB' : 'ar-SA-u-ca-gregory') || '—'}</td><td className="p-3">{row.ageDays < 0 ? (en ? `${Math.abs(row.ageDays)} days remaining` : `متبقي ${Math.abs(row.ageDays)} يوم`) : (en ? `${row.ageDays} days overdue` : `${row.ageDays} يوم تأخير`)}</td><td className="p-3 font-bold" dir="ltr">{new Intl.NumberFormat(en ? 'en-US' : 'ar-SA', { minimumFractionDigits: 2 }).format(row.balance)} {currency}</td></tr>)}{rows.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-zinc-500">{en ? 'No open receivables in this currency.' : 'لا توجد ذمم مفتوحة بهذه العملة.'}</td></tr>}</tbody></table></section>
  </main>;
}
