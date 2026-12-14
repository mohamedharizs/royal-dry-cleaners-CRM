import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Edit3,
  FileDown,
  MessageCircle,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {
  ReceiptBackCard,
  ReceiptFrontCard,
  type ReceiptPreviewData,
} from '../components/ReceiptCards';
import { fetchBillByNo } from '../lib/dataService';
import type { Bill } from '../types';
import { formatBillNo, formatDateDDMMYYYY, formatMoney } from '../utils/format';
import { generateA6ReceiptPdf } from '../utils/pdfExport';
import { buildWhatsAppBillUrl } from '../utils/whatsapp';

interface PrintPreviewPageProps {
  billNo: number;
  onBack: () => void;
  onEditBill?: (bill: Bill) => void;
}

export const PrintPreviewPage: React.FC<PrintPreviewPageProps> = ({
  billNo,
  onBack,
  onEditBill,
}) => {
  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [downloading, setDownloading] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchBillByNo(billNo)
      .then((found) => {
        if (!cancelled) setBill(found);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [billNo]);

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white p-8 text-sm font-semibold text-slate-600">
          <RefreshCw className="h-4 w-4 animate-spin text-[#16A34A]" />
          Loading Bill #{formatBillNo(billNo)}...
        </div>
      </div>
    );
  }

  if (!bill) {
    return (
      <div className="mx-auto max-w-5xl p-6">
        <div className="rounded-lg border border-rose-200 bg-white p-8 text-center">
          <p className="text-sm font-bold text-slate-900">
            Bill #{formatBillNo(billNo)} not found.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            It may not be synced or stored in local cache.
          </p>
          <button
            type="button"
            onClick={onBack}
            className="mt-4 inline-flex items-center gap-1.5 rounded-[6px] border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Go Back
          </button>
        </div>
      </div>
    );
  }

  const previewData: ReceiptPreviewData = {
    billNo: bill.bill_no,
    customerName: bill.customer_name,
    customerPhone: bill.customer_phone,
    bookingDate: bill.booking_date,
    dueDate: bill.due_date,
    items: bill.items,
    totalQty: bill.total_qty,
    subTotal: bill.sub_total,
    additionalCharges: bill.additional_charges,
    discount: bill.discount,
    netAmount: bill.net_amount,
    advance: bill.advance,
    balance: bill.balance,
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await generateA6ReceiptPdf(previewData);
    } finally {
      setDownloading(false);
    }
  };

  const handleWhatsApp = () => {
    const url = buildWhatsAppBillUrl({
      phone: bill.customer_phone,
      customerName: bill.customer_name,
      billNo: bill.bill_no,
      totalPieces: bill.total_qty,
      netAmount: bill.net_amount,
      advance: bill.advance,
      balance: bill.balance,
      dueDate: bill.due_date,
      pdfUrl: bill.pdf_url,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="mx-auto max-w-6xl p-4 sm:p-6">
      {/* Top Action Bar (hidden when printing) */}
      <div className="mb-5 flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 print:hidden sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </button>
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-xs font-extrabold text-white">
                #{formatBillNo(bill.bill_no)}
              </span>
              <h2 className="text-sm font-extrabold uppercase text-slate-900">
                {bill.customer_name}
              </h2>
              <span className="font-mono text-xs font-semibold text-slate-500">
                {bill.customer_phone}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Booked {formatDateDDMMYYYY(bill.booking_date)} • Due{' '}
              {formatDateDDMMYYYY(bill.due_date)} • Net ₹{formatMoney(bill.net_amount)} •
              Bal ₹{formatMoney(bill.balance)}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onEditBill && (
            <button
              type="button"
              onClick={() => onEditBill(bill)}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              <Edit3 className="h-3.5 w-3.5" />
              Edit Bill
            </button>
          )}
          <button
            type="button"
            onClick={handleWhatsApp}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-emerald-300 bg-[#ECFDF5] px-3 py-2 text-xs font-bold text-[#15803D] hover:bg-emerald-100"
          >
            <MessageCircle className="h-3.5 w-3.5" />
            WhatsApp
          </button>
          <button
            type="button"
            disabled={downloading}
            onClick={handleDownloadPdf}
            className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            <FileDown className="h-3.5 w-3.5" />
            {downloading ? 'Generating...' : 'Download A6 PDF'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#16A34A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#15803D]"
          >
            <Printer className="h-3.5 w-3.5" />
            Print Receipt
          </button>
        </div>
      </div>

      {/* 2-Page A6 Receipt Preview */}
      <div className="rounded-lg border border-slate-200 bg-[#F1F5F9] p-5 print:border-none print:bg-white print:p-0">
        <div className="flex flex-wrap items-start justify-center gap-6">
          <div className="flex flex-col items-center">
            <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden">
              Page 1 — Front Receipt
            </span>
            <div className="bg-white shadow-sm ring-1 ring-slate-300 print:shadow-none print:ring-0">
              <ReceiptFrontCard data={previewData} />
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden">
              Page 2 — Back Conditions
            </span>
            <div className="bg-white shadow-sm ring-1 ring-slate-300 print:shadow-none print:ring-0">
              <ReceiptBackCard />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

