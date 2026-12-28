'use client';

import { Download, FileSpreadsheet } from 'lucide-react';
import { exportInvoiceToPDF } from '@/lib/utils/export-pdf';
import { exportInvoiceToExcel } from '@/lib/utils/export-excel';

interface InvoiceExportButtonsProps {
  invoice: {
    invoiceNumber: string;
    createdAt?: Date | string;
    clientName?: string;
    totalAmount?: number;
    currency?: string;
    language?: 'ar' | 'en';
    printUrl?: string;
    items?: Array<{
      description?: string;
      quantity?: number;
      price?: number;
    }>;
  };
}

export default function InvoiceExportButtons({ invoice }: InvoiceExportButtonsProps) {
  const handleExportPDF = () => {
    if (invoice.printUrl) {
      window.open(invoice.printUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    exportInvoiceToPDF(invoice);
  };

  const handleExportExcel = () => {
    exportInvoiceToExcel(invoice);
  };

  return (
    <div className="flex gap-2">
      <button
        onClick={handleExportPDF}
        className="bg-white border-2 border-[var(--color-desert-200)] hover:border-[var(--color-desert-300)] text-[var(--color-desert-700)] font-bold py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-2"
        title={invoice.language === 'en' ? 'Print or save as PDF' : 'طباعة / حفظ PDF'}
      >
        <Download size={18} />
        PDF
      </button>
      <button
        onClick={handleExportExcel}
        className="bg-white border-2 border-[var(--color-desert-200)] hover:border-[var(--color-desert-300)] text-[var(--color-desert-700)] font-bold py-2 px-4 rounded-xl transition-colors shadow-sm flex items-center gap-2"
        title={invoice.language === 'en' ? 'Export Excel' : 'تصدير Excel'}
      >
        <FileSpreadsheet size={18} />
        Excel
      </button>
    </div>
  );
}
