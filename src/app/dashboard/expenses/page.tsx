/* eslint-disable @typescript-eslint/no-explicit-any */
 
'use client';

import React, { useState, useEffect } from 'react';
import { CreditCard, Plus, Filter, FileText, CheckCircle2, Clock, ScanLine } from 'lucide-react';
import Link from 'next/link';
import { approveExpense, createExpense, getExpenses } from './expenses-actions';
import { getVatProfile } from '../taxes/profile-actions';

export default function ExpensesPage() {
  const [expenses, setExpenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  
  // New Expense Form State
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [cat, setCat] = useState('office');
  const [vatCategory, setVatCategory] = useState('standard');
  const [supplyType, setSupplyType] = useState('domestic');
  const [baseCurrency, setBaseCurrency] = useState('SAR');
  const [locale, setLocale] = useState<'ar' | 'en'>('ar');
  const [vatRates, setVatRates] = useState<Array<{ code: string; supplyType: string; labelAr: string; rate: number }>>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setLocale(document.cookie.split('; ').some((item) => item === 'officia_locale=en') ? 'en' : 'ar');
    fetchExpenses();
    void getVatProfile().then((result) => { if (result.success && result.data) {
      setBaseCurrency(result.data.baseCurrency || 'SAR');
      setVatRates(result.data.vatRates as Array<{ code: string; supplyType: string; labelAr: string; rate: number }>);
    } });
  }, []);

  const fetchExpenses = async () => {
    setLoading(true);
    const res = await getExpenses();
    if (res.success && res.data) {
      setExpenses(res.data);
    }
    setLoading(false);
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await createExpense({
      description: desc,
      amount: parseFloat(amount),
      category: cat,
      vatCategory: vatCategory as 'standard' | 'reduced' | 'zero_rated' | 'exempt' | 'out_of_scope',
      supplyType: supplyType as 'domestic' | 'export' | 'reverse_charge' | 'intra_gcc',
      expenseDate: new Date().toISOString()
    });
    
    if (res.success) {
      setShowModal(false);
      setDesc('');
      setAmount('');
      fetchExpenses();
    } else {
      alert('فشل في إضافة المصروف');
    }
    setIsSubmitting(false);
  };

  const handleApprove = async (id: string) => {
    const res = await approveExpense(id);
    if (res.success) {
      fetchExpenses();
    } else {
      alert(res.error || 'فشل في الموافقة على المصروف');
    }
  };

  const formatMoney = (val: string) => {
    return new Intl.NumberFormat(locale === 'en' ? 'en-US' : 'ar-SA', { style: 'currency', currency: baseCurrency }).format(Number(val));
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8" dir={locale === 'en' ? 'ltr' : 'rtl'}>
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-[var(--color-desert-900)] mb-1 flex items-center gap-3">
            <CreditCard className="text-[var(--color-gold-600)]" size={32} />
            {locale === 'en' ? 'Expense management' : 'إدارة النفقات'}
          </h1>
          <p className="text-[var(--color-desert-600)] text-sm">{locale === 'en' ? 'Record and track company expenses' : 'سجل وتتبع جميع مصاريف الشركة'}</p>
        </div>
        <div className="flex gap-3">
          <Link 
            href="/dashboard/expenses/ocr"
            className="bg-white border-2 border-[var(--color-gold-500)] hover:bg-[var(--color-gold-50)] text-[var(--color-gold-700)] font-bold py-3 px-6 rounded-xl transition-colors shadow-sm flex items-center gap-2"
          >
            <ScanLine size={20} /> 
            {locale === 'en' ? 'Scan receipt 📸' : 'مسح إيصال 📸'}
          </Link>
          
          <button 
            onClick={() => {
              setDesc(''); setAmount(''); setCat('office'); setShowModal(true);
            }}
            className="bg-[var(--color-gold-500)] hover:bg-[var(--color-gold-600)] text-black font-bold py-3 px-6 rounded-xl transition-colors shadow-sm flex items-center gap-2"
          >
            <Plus size={20} /> {locale === 'en' ? 'Add expense manually' : 'إضافة نفقة يدوياً'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-3xl border border-[var(--color-desert-200)] shadow-sm overflow-hidden">
        <div className="p-6 border-b border-[var(--color-desert-200)] flex justify-between items-center bg-[var(--color-desert-50)]">
          <h2 className="font-bold text-[var(--color-desert-900)]">{locale === 'en' ? 'Expense register' : 'سجل النفقات'}</h2>
          <button className="text-[var(--color-desert-500)] hover:text-[var(--color-desert-900)] p-2 bg-white rounded-lg border border-[var(--color-desert-200)]">
            <Filter size={18} />
          </button>
        </div>
        
        <div className="overflow-x-auto">
          <table className={`w-full ${locale === 'en' ? 'text-left' : 'text-right'}`} dir={locale === 'en' ? 'ltr' : 'rtl'}>
            <thead className="text-xs text-[var(--color-desert-500)] bg-[var(--color-desert-50)]/50">
              <tr>
                <th className="px-6 py-4 font-bold">{locale === 'en' ? 'Description' : 'الوصف'}</th>
                <th className="px-6 py-4 font-bold">{locale === 'en' ? 'Category' : 'التصنيف'}</th>
                <th className="px-6 py-4 font-bold">{locale === 'en' ? 'Amount' : 'المبلغ'}</th>
                <th className="px-6 py-4 font-bold">{locale === 'en' ? 'Date' : 'التاريخ'}</th>
                <th className="px-6 py-4 font-bold">{locale === 'en' ? 'Status' : 'الحالة'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-desert-100)]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-[var(--color-desert-400)]">
                    {locale === 'en' ? 'Loading…' : 'جاري التحميل...'}
                  </td>
                </tr>
              ) : expenses.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-8 text-center">
                    <div className="flex flex-col items-center gap-3 text-[var(--color-desert-400)]">
                      <FileText size={32} />
                      <p>{locale === 'en' ? 'No expenses recorded yet' : 'لا توجد نفقات مسجلة بعد'}</p>
                    </div>
                  </td>
                </tr>
              ) : (
                expenses.map((exp) => (
                  <tr key={exp.id} className="hover:bg-[var(--color-desert-50)]/50 transition-colors">
                    <td className="px-6 py-4">
                      <p className="font-bold text-[var(--color-desert-900)]">{exp.description}</p>
                    </td>
                    <td className="px-6 py-4">
                      <span className="bg-white border border-[var(--color-desert-200)] px-2 py-1 rounded-lg text-xs font-bold text-[var(--color-desert-600)]">
                        {exp.category}
                      </span>
                    </td>
                    <td className="px-6 py-4 font-mono font-bold text-[var(--color-desert-900)]">
                      {formatMoney(exp.amount)}
                    </td>
                    <td className="px-6 py-4 text-sm text-[var(--color-desert-500)]">
                      {new Date(exp.expenseDate).toLocaleDateString(locale === 'en' ? 'en-GB' : 'ar-SA-u-ca-gregory')}
                    </td>
                    <td className="px-6 py-4">
                      {exp.status === 'pending' ? (
                        <div className="flex items-center gap-2">
                          <span className="flex items-center gap-1 text-amber-600 bg-amber-50 px-2 py-1 rounded-lg w-max text-xs font-bold border border-amber-200">
                            <Clock size={14} /> {locale === 'en' ? 'Awaiting approval' : 'بانتظار التسوية'}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleApprove(exp.id)}
                            className="text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 px-2 py-1 rounded-lg text-xs font-bold"
                          >
                          {locale === 'en' ? 'Approve' : 'اعتماد'}
                          </button>
                        </div>
                      ) : (
                        <span className="flex items-center gap-1 text-emerald-600 bg-emerald-50 px-2 py-1 rounded-lg w-max text-xs font-bold border border-emerald-200">
                          <CheckCircle2 size={14} /> {locale === 'en' ? 'Settled' : 'تمت التسوية'}
                        </span>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in-95 duration-200" dir="rtl">
            <div className="p-6 border-b border-[var(--color-desert-200)] bg-[var(--color-desert-50)]">
              <h2 className="text-xl font-bold text-[var(--color-desert-900)]">إضافة نفقة جديدة</h2>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-bold text-[var(--color-desert-700)] mb-2">{locale === 'en' ? 'Description' : 'الوصف'}</label>
                <input 
                  type="text" 
                  value={desc}
                  onChange={(e) => setDesc(e.target.value)}
                  className="w-full bg-[var(--color-desert-50)] border border-[var(--color-desert-200)] rounded-xl px-4 py-3 focus:outline-none focus:border-[var(--color-gold-500)]"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-[var(--color-desert-700)] mb-2">المبلغ شامل الضريبة ({baseCurrency})</label>
                <input 
                  type="number" 
                  step="0.01"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-[var(--color-desert-50)] border border-[var(--color-desert-200)] rounded-xl px-4 py-3 focus:outline-none focus:border-[var(--color-gold-500)]"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-[var(--color-desert-700)] mb-2">{locale === 'en' ? 'Input VAT category' : 'فئة ضريبة المدخلات'}</label>
                <select value={vatCategory} onChange={(e) => setVatCategory(e.target.value)} className="w-full bg-[var(--color-desert-50)] border border-[var(--color-desert-200)] rounded-xl px-4 py-3">
                  {vatRates.filter((rate) => rate.supplyType === supplyType).map((rate) => <option key={rate.code} value={rate.code}>{rate.labelAr} · {rate.rate}%</option>)}
                </select>
                <label className="mt-3 block text-sm font-bold text-[var(--color-desert-700)] mb-2">{locale === 'en' ? 'Supply type' : 'نوع التوريد'}</label>
                <select value={supplyType} onChange={(e) => setSupplyType(e.target.value)} className="w-full bg-[var(--color-desert-50)] border border-[var(--color-desert-200)] rounded-xl px-4 py-3">
                  <option value="domestic">{locale === 'en' ? 'Domestic' : 'محلي'}</option><option value="export">{locale === 'en' ? 'Export' : 'تصدير'}</option><option value="reverse_charge">{locale === 'en' ? 'Reverse charge' : 'احتساب عكسي'}</option><option value="intra_gcc">{locale === 'en' ? 'Intra-GCC' : 'داخل الخليج'}</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-bold text-[var(--color-desert-700)] mb-2">{locale === 'en' ? 'Expense category' : 'التصنيف'}</label>
                <select 
                  value={cat}
                  onChange={(e) => setCat(e.target.value)}
                  className="w-full bg-[var(--color-desert-50)] border border-[var(--color-desert-200)] rounded-xl px-4 py-3 focus:outline-none focus:border-[var(--color-gold-500)]"
                >
                  <option value="office">{locale === 'en' ? 'Office supplies' : 'مستلزمات مكتبية'}</option>
                  <option value="travel">{locale === 'en' ? 'Travel and lodging' : 'سفر وإقامة'}</option>
                  <option value="software">{locale === 'en' ? 'Software and subscriptions' : 'برمجيات واشتراكات'}</option>
                  <option value="meals">{locale === 'en' ? 'Meals and hospitality' : 'ضيافة ووجبات'}</option>
                </select>
              </div>
              <div className="flex gap-3 pt-4">
                <button 
                  type="submit" 
                  disabled={isSubmitting}
                  className="flex-1 bg-[var(--color-desert-900)] hover:bg-black text-white font-bold py-3 rounded-xl disabled:opacity-50"
                >
                  {isSubmitting ? (locale === 'en' ? 'Saving…' : 'جاري الحفظ...') : (locale === 'en' ? 'Save expense' : 'حفظ النفقة')}
                </button>
                <button 
                  type="button" 
                  onClick={() => setShowModal(false)}
                  className="flex-1 bg-white border border-[var(--color-desert-200)] hover:bg-[var(--color-desert-50)] text-[var(--color-desert-700)] font-bold py-3 rounded-xl"
                >
                  {locale === 'en' ? 'Cancel' : 'إلغاء'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
