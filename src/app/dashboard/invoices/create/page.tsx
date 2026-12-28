/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
'use client';

import React, { useState, useEffect } from 'react';
import { FileText, ArrowRight, Save, QrCode, Calculator, Sparkles, Loader2, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createInvoice } from '../invoice-actions';
import { extractInvoiceData } from '../autofill-actions';
import { getVatProfile } from '../../taxes/profile-actions';

interface LineItem {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
}

export default function CreateInvoicePage() {
  const router = useRouter();
  const [isSubmitting, setIsSubmitting] = useState(false);
  
  // AI Fill State
  const [aiPrompt, setAiPrompt] = useState('');
  const [isAiLoading, setIsAiLoading] = useState(false);

  // Form State
  const [clientName, setClientName] = useState('');
  const [clientTrn, setClientTrn] = useState('');
  const [items, setItems] = useState<LineItem[]>([]);
  const [vatRate, setVatRate] = useState('');
  const [vatCategory, setVatCategory] = useState('standard');
  const [supplyType, setSupplyType] = useState('domestic');
  const [documentLanguage, setDocumentLanguage] = useState<'ar' | 'en'>('ar');
  const [vatRates, setVatRates] = useState<Array<{ code: string; supplyType: string; labelAr: string; labelEn: string; rate: number }>>([]);
  const [baseCurrency, setBaseCurrency] = useState('SAR');
  const [vatProfileReady, setVatProfileReady] = useState(false);

  useEffect(() => {
    setDocumentLanguage(document.cookie.split('; ').some((item) => item === 'officia_locale=en') ? 'en' : 'ar');
    void getVatProfile().then((result) => {
      if (result.success && result.data?.defaultVatRate !== null && result.data?.defaultVatRate !== undefined) setVatRate(String(result.data.defaultVatRate));
      if (result.success && result.data?.vatRates) setVatRates(result.data.vatRates);
      if (result.success && result.data?.baseCurrency) setBaseCurrency(result.data.baseCurrency);
      setVatProfileReady(true);
    });
  }, []);

  // Calculated values
  const subtotal = items.reduce((sum, item) => sum + (item.quantity * item.unitPrice), 0);
  const vatAmount = subtotal * (parseFloat(vatRate) / 100);
  const totalAmount = subtotal + vatAmount;

  const handleAiFill = async () => {
    if (!aiPrompt) return;
    setIsAiLoading(true);
    
    const res = await extractInvoiceData(aiPrompt);
    if (res.success && res.data) {
      if (res.data.clientName) {
        setClientName(res.data.clientName);
      }
      
      if (res.data.items && res.data.items.length > 0) {
        const newItems = res.data.items.map((i: any) => ({
          id: Math.random().toString(36).substr(2, 9),
          description: i.description,
          quantity: i.quantity,
          unitPrice: i.unitPrice
        }));
        setItems([...items, ...newItems]);
      }
      setAiPrompt('');
    } else {
      alert('فشل الذكاء الاصطناعي في تحليل النص');
    }
    
    setIsAiLoading(false);
  };

  const handleSave = async (isDraft: boolean) => {
    if (!clientName || items.length === 0 || !vatProfileReady || vatRate === '') {
      alert(!vatProfileReady || vatRate === '' ? 'يرجى ضبط نسبة ضريبة القيمة المضافة في إعدادات الضرائب أولاً.' : 'يرجى إدخال اسم العميل وإضافة منتج واحد على الأقل');
      return;
    }
    
    setIsSubmitting(true);
    
    // Format items as a readable string to save in the notes field
    const formattedNotes = "المنتجات:\n" + items.map(i => `- ${i.description} (الكمية: ${i.quantity}, السعر: ${i.unitPrice})`).join('\n');
    
    const res = await createInvoice({
      clientName,
      clientTrn,
      subtotal: subtotal,
      vatRate: parseFloat(vatRate),
      vatCategory: vatCategory as 'standard' | 'reduced' | 'zero_rated' | 'exempt' | 'out_of_scope',
      supplyType: supplyType as 'domestic' | 'export' | 'reverse_charge' | 'intra_gcc',
      documentLanguage,
      isDraft,
      notes: formattedNotes
    });
    
    if (res.success) {
      router.push('/dashboard/invoices');
    } else {
      alert('حدث خطأ: ' + res.error);
      setIsSubmitting(false);
    }
  };

  const addItem = () => {
    setItems([...items, { id: Math.random().toString(36).substr(2, 9), description: '', quantity: 1, unitPrice: 0 }]);
  };

  const updateItem = (id: string, field: keyof LineItem, value: any) => {
    setItems(items.map(item => item.id === id ? { ...item, [field]: value } : item));
  };

  const removeItem = (id: string) => {
    setItems(items.filter(item => item.id !== id));
  };

  const formatMoney = (val: number) => {
    return new Intl.NumberFormat(documentLanguage === 'en' ? 'en-US' : 'ar-SA', { style: 'currency', currency: baseCurrency }).format(val);
  };

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-12" dir="rtl">
      
      {/* Header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/invoices" className="p-2 bg-white/5 rounded-full border border-white/10 hover:bg-white/10 transition-colors">
          <ArrowRight size={20} className="text-white" />
        </Link>
        <div>
          <h1 className="text-3xl font-bold text-white mb-1 flex items-center gap-3">
            <FileText className="text-primary" size={32} />
            إنشاء فاتورة ذكية
          </h1>
          <p className="text-muted-foreground text-sm">أضف المنتجات يدوياً أو استخدم الذكاء الاصطناعي لتعبئة الفاتورة فوراً</p>
        </div>
      </div>

      {/* AI Smart Fill Box */}
      <div className="bg-gradient-to-br from-primary/20 to-transparent border border-primary/30 rounded-3xl p-6 shadow-xl relative overflow-hidden">
        <div className="absolute left-0 top-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full"></div>
        <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
          <Sparkles className="text-primary" /> التعبئة الذكية (AI Auto-fill)
        </h2>
        <div className="flex gap-3 relative z-10">
          <input 
            type="text" 
            value={aiPrompt}
            onChange={(e) => setAiPrompt(e.target.value)}
            placeholder="مثال: بعت 2 شاشة سامسونج بسعر 1000 ريال لشركة التقنية..."
            className="flex-1 bg-black/40 border border-white/10 rounded-xl px-4 py-3 text-white placeholder-white/30 focus:outline-none focus:border-primary/50"
            onKeyDown={(e) => e.key === 'Enter' && handleAiFill()}
          />
          <button 
            onClick={handleAiFill}
            disabled={isAiLoading || !aiPrompt}
            className="bg-primary hover:bg-primary/90 text-black font-bold px-6 py-3 rounded-xl transition-all disabled:opacity-50 flex items-center gap-2"
          >
            {isAiLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : <Sparkles className="w-5 h-5" />}
            توليد الفاتورة
          </button>
        </div>
      </div>

      <div className="bg-card rounded-3xl border border-white/5 shadow-xl overflow-hidden">
        <div className="p-8 space-y-8">
          
          {/* Client Details */}
          <div>
            <h2 className="text-lg font-bold text-white mb-4 border-b border-white/10 pb-2">بيانات العميل</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-bold text-muted-foreground mb-2">اسم العميل أو الشركة *</label>
                <input 
                  type="text" 
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary/50 transition-colors"
                />
              </div>
              <div>
                <label className="block text-sm font-bold text-muted-foreground mb-2">الرقم الضريبي (TRN)</label>
                <input 
                  type="text" 
                  value={clientTrn}
                  onChange={(e) => setClientTrn(e.target.value)}
                  className="w-full bg-black/20 border border-white/10 rounded-xl px-4 py-3 text-white focus:outline-none focus:border-primary/50 transition-colors font-mono"
                />
              </div>
            </div>
          </div>

          {/* Line Items */}
          <div>
            <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-4">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FileText size={18} className="text-primary" /> المنتجات والخدمات
              </h2>
              <button 
                onClick={addItem}
                className="text-primary hover:text-primary/80 text-sm font-bold flex items-center gap-1 bg-primary/10 px-3 py-1 rounded-lg"
              >
                <Plus size={16} /> إضافة سطر
              </button>
            </div>
            
            <div className="space-y-3 mb-6">
              {items.length === 0 ? (
                <div className="text-center py-8 bg-black/20 rounded-xl border border-white/5 border-dashed">
                  <p className="text-muted-foreground text-sm">لا توجد منتجات. استخدم الذكاء الاصطناعي أو أضف يدوياً.</p>
                </div>
              ) : (
                items.map((item, index) => (
                  <div key={item.id} className="flex items-center gap-3 bg-black/20 p-2 rounded-xl border border-white/5">
                    <div className="flex-1">
                      <input 
                        type="text" 
                        value={item.description}
                        onChange={(e) => updateItem(item.id, 'description', e.target.value)}
                        placeholder="الوصف"
                        className="w-full bg-transparent border-none px-3 py-2 text-white focus:outline-none text-sm"
                      />
                    </div>
                    <div className="w-24">
                      <input 
                        type="number" 
                        value={item.quantity || ''}
                        onChange={(e) => updateItem(item.id, 'quantity', parseFloat(e.target.value) || 0)}
                        placeholder="الكمية"
                        className="w-full bg-black/30 border border-white/5 rounded-lg px-3 py-2 text-white focus:outline-none text-center text-sm font-mono"
                      />
                    </div>
                    <div className="w-32">
                      <input 
                        type="number" 
                        value={item.unitPrice || ''}
                        onChange={(e) => updateItem(item.id, 'unitPrice', parseFloat(e.target.value) || 0)}
                        placeholder="السعر"
                        className="w-full bg-black/30 border border-white/5 rounded-lg px-3 py-2 text-white focus:outline-none text-center text-sm font-mono"
                      />
                    </div>
                    <div className="w-32 text-center text-primary font-mono font-bold text-sm bg-primary/5 py-2 rounded-lg">
                      {formatMoney(item.quantity * item.unitPrice)}
                    </div>
                    <button 
                      onClick={() => removeItem(item.id)}
                      className="p-2 text-muted-foreground hover:text-destructive transition-colors bg-white/5 rounded-lg"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="flex justify-end">
              <div className="w-64">
                <label className="block text-sm font-bold text-muted-foreground mb-2">فئة ضريبة القيمة المضافة (VAT)</label>
                <select value={vatCategory} onChange={(event) => { setVatCategory(event.target.value); const selected = vatRates.find((item) => item.code === event.target.value && (item as { supplyType?: string }).supplyType === supplyType); if (selected) setVatRate(String(selected.rate)); }} className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white">
                  {vatRates.filter((item) => item.supplyType === supplyType).map((item) => <option key={item.code} value={item.code} className="bg-zinc-900">{item.labelAr} · {item.rate}%</option>)}
                </select>
                <label className="mt-3 block text-sm font-bold text-muted-foreground mb-2">نوع التوريد</label>
                <select value={supplyType} onChange={(event) => { const nextSupply = event.target.value; setSupplyType(nextSupply); const selected = vatRates.find((item) => item.code === vatCategory && (item as { supplyType?: string }).supplyType === nextSupply); if (selected) setVatRate(String(selected.rate)); }} className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white">
                  <option value="domestic" className="bg-zinc-900">محلي</option><option value="export" className="bg-zinc-900">تصدير</option><option value="reverse_charge" className="bg-zinc-900">احتساب عكسي</option><option value="intra_gcc" className="bg-zinc-900">توريد داخل دول الخليج</option>
                </select>
                <label className="mt-3 block text-sm font-bold text-muted-foreground mb-2">لغة الفاتورة</label>
                <select value={documentLanguage} onChange={(event) => setDocumentLanguage(event.target.value as 'ar' | 'en')} className="w-full rounded-xl border border-white/10 bg-black/20 px-4 py-3 text-white">
                  <option value="ar" className="bg-zinc-900">العربية</option><option value="en" className="bg-zinc-900">English</option>
                </select>
                <Link href="/dashboard/taxes" className="mt-2 inline-block text-xs font-bold text-primary hover:underline">إدارة إعدادات الضريبة</Link>
              </div>
            </div>
          </div>

          {/* Summary Box */}
          <div className="bg-[#07070F] rounded-2xl p-6 text-white border border-white/10">
            <h3 className="font-bold text-primary mb-4">ملخص الفاتورة</h3>
            <div className="space-y-3 font-mono text-sm">
              <div className="flex justify-between text-white/70">
                <span>المبلغ الأساسي</span>
                <span>{formatMoney(subtotal)}</span>
              </div>
              <div className="flex justify-between text-white/70">
                <span>قيمة الضريبة</span>
                <span>{formatMoney(vatAmount)}</span>
              </div>
              <div className="flex justify-between text-xl font-bold text-white border-t border-white/20 pt-3 mt-2">
                <span>الإجمالي المستحق</span>
                <span className="text-primary">{formatMoney(totalAmount)}</span>
              </div>
            </div>
          </div>
          
        </div>
        
        {/* Actions */}
        <div className="p-6 bg-black/20 border-t border-white/5 flex flex-col sm:flex-row gap-4">
          <button 
            onClick={() => handleSave(true)}
            disabled={isSubmitting || items.length === 0}
            className="flex-1 bg-white/5 hover:bg-white/10 text-white font-bold py-4 rounded-xl border border-white/10 transition-colors flex justify-center items-center gap-2 disabled:opacity-50"
          >
            <Save size={20} /> حفظ كمسودة
          </button>
          
          <button 
            onClick={() => handleSave(false)}
            disabled={isSubmitting || items.length === 0}
            className="flex-1 bg-primary hover:bg-primary/90 text-black font-bold py-4 rounded-xl transition-colors shadow-lg flex justify-center items-center gap-2 disabled:opacity-50"
          >
            <QrCode size={20} /> 
            إصدار رسمي (ZATCA QR)
          </button>
        </div>
      </div>
    </div>
  );
}
