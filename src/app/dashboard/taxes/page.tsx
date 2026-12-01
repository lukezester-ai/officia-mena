'use client';

import { useEffect, useState, useTransition } from 'react';
import { Building2, Calculator, Download, FileCheck2, RefreshCw } from 'lucide-react';
import { generateVatReturn } from './actions';
import VatProfileForm from './VatProfileForm';

type VatReturn = {
  tenant: {
    name: string;
    crn: string;
    trn: string;
    country: string;
    baseCurrency: string;
  };
  period: string;
  periodLabel: string;
  sales: {
    taxableAmount: number;
    vat: number;
    accountCode: string;
    standardRate: number;
    categories: Array<{ key: string; taxableAmount: number; vat: number; count: number }>;
  };
  purchases: {
    taxableAmount: number;
    vat: number;
    accountCode: string;
    categories: Array<{ key: string; taxableAmount: number; vat: number; count: number }>;
  };
  netVatDue: number;
  position: 'payable' | 'recoverable';
  generatedAt: string;
};

const months = [
  { value: 1, label: 'يناير', en: 'January' },
  { value: 2, label: 'فبراير', en: 'February' },
  { value: 3, label: 'مارس', en: 'March' },
  { value: 4, label: 'أبريل', en: 'April' },
  { value: 5, label: 'مايو', en: 'May' },
  { value: 6, label: 'يونيو', en: 'June' },
  { value: 7, label: 'يوليو', en: 'July' },
  { value: 8, label: 'أغسطس', en: 'August' },
  { value: 9, label: 'سبتمبر', en: 'September' },
  { value: 10, label: 'أكتوبر', en: 'October' },
  { value: 11, label: 'نوفمبر', en: 'November' },
  { value: 12, label: 'ديسمبر', en: 'December' },
];

function money(value: number, locale: string, currency = 'SAR') {
  return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ar-SA', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(value);
}

function currentYearOptions() {
  const year = new Date().getFullYear();
  return [year - 1, year, year + 1];
}

export default function TaxesPage() {
  const today = new Date();
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [year, setYear] = useState(today.getFullYear());
  const [data, setData] = useState<VatReturn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [locale, setLocale] = useState<'ar' | 'en'>('ar');
  useEffect(() => { setLocale(document.cookie.split('; ').some((item) => item === 'officia_locale=en') ? 'en' : 'ar'); }, []);
  const en = locale === 'en';

  const loadVatReturn = () => {
    startTransition(async () => {
      setError(null);
      const result = await generateVatReturn(month, year);

      if (result.success && result.data) {
        setData(result.data as VatReturn);
      } else {
        setData(null);
        setError(result.error || 'تعذر إنشاء الإقرار الضريبي.');
      }
    });
  };

  useEffect(() => {
    loadVatReturn();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const outputVat = data?.sales.vat || 0;
  const inputVat = data?.purchases.vat || 0;
  const generatedAt = data
    ? new Date(data.generatedAt).toLocaleString(en ? 'en-US' : 'ar-SA-u-ca-gregory')
    : '';
  const localizedPeriod = data
    ? new Date(`${data.period}-01T00:00:00`).toLocaleDateString(en ? 'en-GB' : 'ar-SA-u-ca-gregory', { month: 'long', year: 'numeric' })
    : '';

  return (
    <div className="mx-auto max-w-6xl space-y-6" dir={en ? 'ltr' : 'rtl'}>
      <VatProfileForm />
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <div className="flex items-center gap-3 text-[var(--color-gold-600)]">
            <Calculator size={28} />
            <span className="text-sm font-black uppercase tracking-[0.18em]">{en ? 'Value added tax' : 'ضريبة القيمة المضافة'}</span>
          </div>
          <h1 className="mt-2 text-3xl font-black text-[var(--color-desert-900)]">
            {en ? 'VAT return' : 'الإقرار الضريبي لضريبة القيمة المضافة'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-7 text-[var(--color-desert-600)]">
            {en ? 'A ledger-based summary of output VAT, input VAT and the net payable or recoverable amount.' : 'ملخص ضريبي مبني على قيود دفتر الأستاذ: ضريبة المخرجات، ضريبة المدخلات، وصافي الضريبة المستحقة أو القابلة للاسترداد.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <select
            value={month}
            onChange={(event) => setMonth(Number(event.target.value))}
            className="h-11 rounded-lg border border-[var(--color-desert-200)] bg-white px-4 text-sm font-bold text-[var(--color-desert-900)]"
          >
            {months.map((item) => (
              <option key={item.value} value={item.value}>
                {en ? item.en : item.label}
              </option>
            ))}
          </select>
          <select
            value={year}
            onChange={(event) => setYear(Number(event.target.value))}
            className="h-11 rounded-lg border border-[var(--color-desert-200)] bg-white px-4 text-sm font-bold text-[var(--color-desert-900)]"
          >
            {currentYearOptions().map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
          <button
            onClick={loadVatReturn}
            disabled={isPending}
            className="inline-flex h-11 items-center gap-2 rounded-lg bg-[var(--color-desert-900)] px-5 text-sm font-black text-white transition-colors hover:bg-black disabled:opacity-60"
          >
            <RefreshCw size={18} className={isPending ? 'animate-spin' : ''} />
            {en ? 'Refresh' : 'تحديث'}
          </button>
          <button
            onClick={() => window.print()}
            className="inline-flex h-11 items-center gap-2 rounded-lg border border-[var(--color-desert-200)] bg-white px-5 text-sm font-black text-[var(--color-desert-800)] transition-colors hover:bg-[var(--color-desert-50)]"
          >
            <Download size={18} />
            {en ? 'Print / save PDF' : 'تصدير PDF'}
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm font-bold text-red-700">
          {error}
        </div>
      ) : null}

      <section className="grid gap-4 md:grid-cols-3">
        <div className="rounded-lg border border-[var(--color-desert-200)] bg-white p-5 shadow-sm">
          <div className="text-sm font-bold text-[var(--color-desert-500)]">{en ? 'Output VAT' : 'ضريبة المخرجات'}</div>
          <div className="mt-3 font-mono text-2xl font-black text-amber-600">{money(outputVat, locale, data?.tenant.baseCurrency)}</div>
        </div>
        <div className="rounded-lg border border-[var(--color-desert-200)] bg-white p-5 shadow-sm">
          <div className="text-sm font-bold text-[var(--color-desert-500)]">{en ? 'Input VAT' : 'ضريبة المدخلات'}</div>
          <div className="mt-3 font-mono text-2xl font-black text-emerald-600">{money(inputVat, locale, data?.tenant.baseCurrency)}</div>
        </div>
        <div className="rounded-lg border border-[var(--color-desert-200)] bg-[var(--color-desert-950)] p-5 shadow-sm">
          <div className="text-sm font-bold text-white/60">
            {data?.position === 'recoverable' ? (en ? 'VAT recoverable' : 'ضريبة قابلة للاسترداد') : (en ? 'VAT payable' : 'ضريبة مستحقة الدفع')}
          </div>
          <div className="mt-3 font-mono text-2xl font-black text-[var(--color-gold-400)]">
            {money(data?.netVatDue || 0, locale, data?.tenant.baseCurrency)}
          </div>
        </div>
      </section>

      {data ? (
        <section id="vat-return" className="overflow-hidden rounded-lg border border-[var(--color-desert-200)] bg-white shadow-sm">
          <div className="grid gap-6 border-b border-[var(--color-desert-200)] bg-[var(--color-desert-50)] p-6 lg:grid-cols-[1fr_auto]">
            <div className="flex items-start gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-[var(--color-desert-900)]">
                <Building2 className="text-[var(--color-gold-500)]" size={28} />
              </div>
              <div>
                <h2 className="text-xl font-black text-[var(--color-desert-900)]">{data.tenant.name}</h2>
                <div className="mt-2 grid gap-1 text-sm text-[var(--color-desert-600)]">
                  <span>{en ? 'Tax number: ' : 'الرقم الضريبي: '}<bdi className="font-mono font-bold">{data.tenant.trn || (en ? 'Not registered' : 'غير مسجل')}</bdi></span>
                  <span>{en ? 'Commercial registration: ' : 'السجل التجاري: '}<bdi className="font-mono font-bold">{data.tenant.crn}</bdi></span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--color-desert-200)] bg-white p-4 text-sm">
              <div className="text-[var(--color-desert-500)]">{en ? 'Tax period' : 'الفترة الضريبية'}</div>
              <div className="mt-1 font-black text-[var(--color-desert-900)]">{localizedPeriod}</div>
              <div className="mt-2 font-mono text-xs text-[var(--color-desert-500)]">{data.period}</div>
            </div>
          </div>

          <div className="divide-y divide-[var(--color-desert-100)]">
            <div className="grid grid-cols-[1fr_180px_180px] gap-4 p-5 text-sm font-black text-[var(--color-desert-500)]">
              <div>{en ? 'Item' : 'البند'}</div>
              <div className="text-left">{en ? 'Taxable amount' : 'المبلغ الخاضع'}</div>
              <div className="text-left">{en ? 'Tax' : 'الضريبة'}</div>
            </div>

            <div className="grid grid-cols-[1fr_180px_180px] gap-4 p-5 text-sm">
              <div>
                <div className="font-black text-[var(--color-desert-900)]">{en ? `Sales · configured rate ${data.sales.standardRate}%` : `المبيعات · النسبة المضبوطة ${data.sales.standardRate}%`}</div>
                <div className="mt-1 text-xs text-[var(--color-desert-500)]">{en ? `Ledger account ${data.sales.accountCode}` : `من حساب دفتر الأستاذ ${data.sales.accountCode}`}</div>
              </div>
              <div className="text-left font-mono font-bold">{money(data.sales.taxableAmount, locale, data.tenant.baseCurrency)}</div>
              <div className="text-left font-mono font-black text-amber-600">{money(data.sales.vat, locale, data.tenant.baseCurrency)}</div>
            </div>

            {data.sales.categories.length > 0 && <div className="border-t p-5">
              <h3 className="mb-3 text-sm font-black text-[var(--color-desert-900)]">{en ? 'Sales by VAT category and supply type' : 'المبيعات حسب فئة الضريبة ونوع التوريد'}</h3>
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-[var(--color-desert-500)]"><th className="py-2 text-start">{en ? 'Supply / category' : 'التوريد / الفئة'}</th><th className="py-2 text-end">{en ? 'Taxable base' : 'الأساس الخاضع'}</th><th className="py-2 text-end">{en ? 'VAT' : 'الضريبة'}</th><th className="py-2 text-end">{en ? 'Invoices' : 'الفواتير'}</th></tr></thead><tbody>{data.sales.categories.map((row) => {
                const [supply, category] = row.key.split(':');
                const categories: Record<string, [string, string]> = { standard: ['Standard', 'أساسية'], reduced: ['Reduced', 'مخفضة'], zero_rated: ['Zero rated', 'صفرية'], exempt: ['Exempt', 'معفاة'], out_of_scope: ['Out of scope', 'خارج النطاق'], unclassified: ['Unclassified legacy', 'غير مصنف'] };
                const supplies: Record<string, [string, string]> = { domestic: ['Domestic', 'محلي'], export: ['Export', 'تصدير'], reverse_charge: ['Reverse charge', 'احتساب عكسي'], intra_gcc: ['Intra-GCC', 'داخل الخليج'] };
                return <tr key={row.key} className="border-t"><td className="py-2">{en ? supplies[supply]?.[0] || supply : supplies[supply]?.[1] || supply} · {en ? categories[category]?.[0] || category : categories[category]?.[1] || category}</td><td className="py-2 text-end font-mono">{money(row.taxableAmount, locale, data.tenant.baseCurrency)}</td><td className="py-2 text-end font-mono">{money(row.vat, locale, data.tenant.baseCurrency)}</td><td className="py-2 text-end">{row.count}</td></tr>;
              })}</tbody></table></div>
            </div>}

            <div className="grid grid-cols-[1fr_180px_180px] gap-4 p-5 text-sm">
              <div>
                <div className="font-black text-[var(--color-desert-900)]">{en ? 'Purchases · input VAT' : 'المشتريات · ضريبة المدخلات'}</div>
                <div className="mt-1 text-xs text-[var(--color-desert-500)]">{en ? `Ledger account ${data.purchases.accountCode}` : `من حساب دفتر الأستاذ ${data.purchases.accountCode}`}</div>
              </div>
              <div className="text-left font-mono font-bold">{money(data.purchases.taxableAmount, locale, data.tenant.baseCurrency)}</div>
              <div className="text-left font-mono font-black text-emerald-600">{money(data.purchases.vat, locale, data.tenant.baseCurrency)}</div>
            </div>
            {data.purchases.categories.length > 0 && <div className="border-t p-5">
              <h3 className="mb-3 text-sm font-black text-[var(--color-desert-900)]">{en ? 'Purchases by VAT category and supply type' : 'المشتريات حسب فئة الضريبة ونوع التوريد'}</h3>
              <div className="overflow-x-auto"><table className="w-full text-sm"><thead><tr className="text-[var(--color-desert-500)]"><th className="py-2 text-start">{en ? 'Supply / category' : 'التوريد / الفئة'}</th><th className="py-2 text-end">{en ? 'Taxable base' : 'الأساس الخاضع'}</th><th className="py-2 text-end">{en ? 'VAT' : 'الضريبة'}</th><th className="py-2 text-end">{en ? 'Expenses' : 'المصروفات'}</th></tr></thead><tbody>{data.purchases.categories.map((row) => {
                const [supply, category] = row.key.split(':');
                const categories: Record<string, [string, string]> = { standard: ['Standard', 'أساسية'], reduced: ['Reduced', 'مخفضة'], zero_rated: ['Zero rated', 'صفرية'], exempt: ['Exempt', 'معفاة'], out_of_scope: ['Out of scope', 'خارج النطاق'], unclassified: ['Unclassified legacy', 'غير مصنف'] };
                const supplies: Record<string, [string, string]> = { domestic: ['Domestic', 'محلي'], export: ['Export', 'تصدير'], reverse_charge: ['Reverse charge', 'احتساب عكسي'], intra_gcc: ['Intra-GCC', 'داخل الخليج'] };
                return <tr key={row.key} className="border-t"><td className="py-2">{en ? supplies[supply]?.[0] || supply : supplies[supply]?.[1] || supply} · {en ? categories[category]?.[0] || category : categories[category]?.[1] || category}</td><td className="py-2 text-end font-mono">{money(row.taxableAmount, locale, data.tenant.baseCurrency)}</td><td className="py-2 text-end font-mono">{money(row.vat, locale, data.tenant.baseCurrency)}</td><td className="py-2 text-end">{row.count}</td></tr>;
              })}</tbody></table></div>
            </div>}
          </div>

          <div className="bg-[var(--color-desert-950)] p-6 text-white">
            <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
              <div className="flex items-center gap-3">
                <FileCheck2 className="text-[var(--color-gold-400)]" size={24} />
                <div>
                  <div className="font-black">{en ? 'Net VAT' : 'صافي ضريبة القيمة المضافة'}</div>
                  <div className="mt-1 text-xs text-white/50">{en ? 'Generated: ' : 'تاريخ الإنشاء: '}{generatedAt}</div>
                </div>
              </div>
              <div className="text-left">
                <div className="text-sm font-bold text-white/60">
                  {data.position === 'recoverable' ? (en ? 'Credit due to the company' : 'رصيد دائن لصالح المنشأة') : (en ? 'Amount payable to the authority' : 'مبلغ مستحق للهيئة')}
                </div>
                <div className="mt-1 font-mono text-3xl font-black text-[var(--color-gold-400)]">
                  {money(data.netVatDue, locale, data.tenant.baseCurrency)}
                </div>
              </div>
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-lg border border-[var(--color-desert-200)] bg-white p-10 text-center text-sm font-bold text-[var(--color-desert-500)]">
          {isPending ? (en ? 'Generating VAT return…' : 'جاري إنشاء الإقرار الضريبي...') : (en ? 'No tax data for the selected period.' : 'لا توجد بيانات ضريبية للفترة المحددة.')}
        </div>
      )}
    </div>
  );
}
