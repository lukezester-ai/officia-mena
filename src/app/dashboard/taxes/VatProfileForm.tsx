'use client';

import { useEffect, useState, useTransition } from 'react';
import { getVatProfile, saveVatProfile } from './profile-actions';

type Account = { id: string; code: string; name: string };
type VatRate = { code: 'standard' | 'reduced' | 'zero_rated' | 'exempt' | 'out_of_scope'; supplyType: 'domestic' | 'export' | 'reverse_charge' | 'intra_gcc'; labelAr: string; labelEn: string; rate: number };
type Profile = { country: string; baseCurrency: string; defaultVatRate: string | null; vatRates: VatRate[]; outputVatAccountCode: string; inputVatAccountCode: string; outputAccounts: Account[]; inputAccounts: Account[] };

export default function VatProfileForm() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [message, setMessage] = useState('');
  const [locale, setLocale] = useState<'ar' | 'en'>('ar');
  const [pending, startTransition] = useTransition();
  useEffect(() => {
    setLocale(document.cookie.split('; ').some((item) => item === 'officia_locale=en') ? 'en' : 'ar');
    void getVatProfile().then((result) => {
      if (result.success && result.data) setProfile(result.data as Profile);
      else setMessage(result.error || 'تعذر تحميل إعدادات الضريبة.');
    });
  }, []);
  const english = locale === 'en';
  const save = () => {
    if (!profile) return;
    startTransition(async () => {
      const defaultVatRate = Number(profile.defaultVatRate);
      const vatRates = profile.vatRates.map((item) => item.code === 'standard' && item.supplyType === 'domestic' ? { ...item, rate: defaultVatRate } : item);
      const result = await saveVatProfile({ country: profile.country.trim().toUpperCase(), baseCurrency: profile.baseCurrency, defaultVatRate,
        vatRates, outputVatAccountCode: profile.outputVatAccountCode, inputVatAccountCode: profile.inputVatAccountCode });
      setMessage(result.success ? (english ? 'VAT settings saved.' : 'تم حفظ إعدادات ضريبة القيمة المضافة.') : result.error || (english ? 'Could not save settings.' : 'تعذر حفظ الإعدادات.'));
    });
  };
  if (!profile) return <p className="text-sm text-zinc-400">{message || (english ? 'Loading settings…' : 'جارٍ تحميل الإعدادات…')}</p>;
  const categoryLabels: Record<VatRate['code'], [string, string]> = {
    standard: ['Standard rated', 'النسبة الأساسية'], reduced: ['Reduced rated', 'نسبة مخفضة'],
    zero_rated: ['Zero rated', 'نسبة صفرية'], exempt: ['Exempt', 'معفى'], out_of_scope: ['Out of scope', 'خارج النطاق'],
  };
  const supplyLabels: Record<VatRate['supplyType'], [string, string]> = {
    domestic: ['Domestic', 'محلي'], export: ['Export', 'تصدير'], reverse_charge: ['Reverse charge', 'احتساب عكسي'], intra_gcc: ['Intra-GCC', 'داخل الخليج'],
  };
  return <section className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5" dir={english ? 'ltr' : 'rtl'}>
    <h2 className="text-lg font-black text-white">{english ? 'Company VAT profile' : 'ملف ضريبة القيمة المضافة للمنشأة'}</h2>
    <p className="mt-1 text-xs leading-5 text-zinc-400">{english ? 'Configure rates for your registered jurisdiction and map the ledger accounts used by VAT reports. Confirm rates with your tax adviser.' : 'اضبط النسب حسب الدولة المسجل فيها نشاطك واربط حسابات دفتر الأستاذ المستخدمة في التقارير. يرجى التحقق من النسب مع مستشارك الضريبي.'}</p>
    <div className="mt-4 grid gap-3 md:grid-cols-3">
      <label className="grid gap-1 text-xs text-zinc-400">{english ? 'Country code (ISO 3166-1 alpha-2)' : 'رمز الدولة (ISO من حرفين)'}<input maxLength={2} value={profile.country} onChange={(event) => setProfile({ ...profile, country: event.target.value.toUpperCase() })} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white" /></label>
      <label className="grid gap-1 text-xs text-zinc-400">{english ? 'Base currency' : 'العملة الأساسية'}<select value={profile.baseCurrency} onChange={(event) => setProfile({ ...profile, baseCurrency: event.target.value })} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">{['SAR', 'AED', 'BHD', 'KWD', 'OMR', 'QAR', 'USD', 'EUR'].map((code) => <option key={code}>{code}</option>)}</select></label>
      {profile.vatRates.map((item) => <label key={`${item.code}:${item.supplyType}`} className="grid gap-1 text-xs text-zinc-400">{english ? `${categoryLabels[item.code][0]} · ${supplyLabels[item.supplyType][0]}` : `${categoryLabels[item.code][1]} · ${supplyLabels[item.supplyType][1]}`} (%)<input type="number" min="0" max="100" step="0.01" value={item.rate} disabled={['zero_rated', 'exempt', 'out_of_scope'].includes(item.code)}
        onChange={(event) => setProfile({ ...profile, defaultVatRate: item.code === 'standard' && item.supplyType === 'domestic' ? event.target.value : profile.defaultVatRate,
          vatRates: profile.vatRates.map((rate) => rate.code === item.code && rate.supplyType === item.supplyType ? { ...rate, rate: Number(event.target.value) } : rate) })} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white disabled:opacity-50" /></label>)}
      <label className="grid gap-1 text-xs text-zinc-400">{english ? 'Output VAT account' : 'حساب ضريبة المخرجات'}<select value={profile.outputVatAccountCode} onChange={(event) => setProfile({ ...profile, outputVatAccountCode: event.target.value })} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">{profile.outputAccounts.map((account) => <option key={account.id} value={account.code}>{account.code} · {account.name}</option>)}</select></label>
      <label className="grid gap-1 text-xs text-zinc-400">{english ? 'Input VAT account' : 'حساب ضريبة المدخلات'}<select value={profile.inputVatAccountCode} onChange={(event) => setProfile({ ...profile, inputVatAccountCode: event.target.value })} className="rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-white">{profile.inputAccounts.map((account) => <option key={account.id} value={account.code}>{account.code} · {account.name}</option>)}</select></label>
    </div>
    <div className="mt-4 flex items-center gap-3"><button disabled={pending} onClick={save} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{pending ? (english ? 'Saving…' : 'جارٍ الحفظ…') : (english ? 'Save settings' : 'حفظ الإعدادات')}</button><span className="text-xs text-zinc-300">{message}</span></div>
  </section>;
}
