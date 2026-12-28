'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { recordInvoicePayment } from './payment-actions';

export default function InvoicePaymentForm({ invoiceId, outstanding, currency, language = 'ar' }: { invoiceId: string; outstanding: string; currency: string; language?: 'ar' | 'en' }) {
  const en = language === 'en';
  const router = useRouter();
  const [amount, setAmount] = useState(outstanding);
  const [method, setMethod] = useState<'bank_transfer' | 'cash' | 'card' | 'other'>('bank_transfer');
  const [reference, setReference] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();
  if (Number(outstanding) <= 0) return <p className="text-sm font-bold text-emerald-700">{en ? 'Invoice paid in full.' : 'تم سداد الفاتورة بالكامل.'}</p>;
  const submit = () => startTransition(async () => {
    const key = idempotencyKey || crypto.randomUUID();
    setIdempotencyKey(key);
    const result = await recordInvoicePayment({ invoiceId, amount: Number(amount), method, reference: reference || undefined, idempotencyKey: key });
    setMessage(result.success ? (en ? 'Payment recorded and balance updated.' : 'تم تسجيل الدفعة وتحديث الرصيد.') : result.error || (en ? 'Could not record payment.' : 'تعذر تسجيل الدفعة.'));
    if (result.success) { setIdempotencyKey(''); router.refresh(); }
  });
  return <section className="rounded-2xl border border-[var(--color-desert-200)] bg-white p-5" dir={en ? 'ltr' : 'rtl'}>
    <h2 className="font-black text-[var(--color-desert-900)]">{en ? 'Record a payment' : 'تسجيل دفعة'}</h2>
    <p className="mt-1 text-sm text-[var(--color-desert-600)]">{en ? 'Outstanding:' : 'المتبقي:'} <bdi dir="ltr">{Number(outstanding).toFixed(2)} {currency}</bdi></p>
    <div className="mt-4 grid gap-3 md:grid-cols-3">
      <label className="grid gap-1 text-xs text-zinc-600">{en ? 'Amount' : 'المبلغ'}<input type="number" min="0.01" max={outstanding} step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className="rounded-lg border px-3 py-2 text-sm" /></label>
      <label className="grid gap-1 text-xs text-zinc-600">{en ? 'Payment method' : 'طريقة الدفع'}<select value={method} onChange={(event) => setMethod(event.target.value as typeof method)} className="rounded-lg border px-3 py-2 text-sm"><option value="bank_transfer">{en ? 'Bank transfer' : 'تحويل بنكي'}</option><option value="cash">{en ? 'Cash' : 'نقداً'}</option><option value="card">{en ? 'Card' : 'بطاقة'}</option><option value="other">{en ? 'Other' : 'أخرى'}</option></select></label>
      <label className="grid gap-1 text-xs text-zinc-600">{en ? 'Payment reference' : 'مرجع الدفع'}<input value={reference} onChange={(event) => setReference(event.target.value)} className="rounded-lg border px-3 py-2 text-sm" /></label>
    </div>
    <div className="mt-4 flex items-center gap-3"><button disabled={pending || !Number(amount)} onClick={submit} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{pending ? (en ? 'Recording…' : 'جارٍ التسجيل…') : (en ? 'Record payment' : 'تسجيل الدفعة')}</button><span className="text-xs text-zinc-600">{message}</span></div>
  </section>;
}
