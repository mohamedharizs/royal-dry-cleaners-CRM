import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  FileDown,
  FileSearch,
  Plus,
  Printer,
  RefreshCw,
  Share2,
  X,
} from 'lucide-react';
import {
  ReceiptBackCard,
  ReceiptFrontCard,
  type ReceiptPreviewData,
} from '../components/ReceiptCards';
import { fetchBillByNo } from '../lib/dataService';
import type { Bill } from '../types';
import { formatBillNo, formatDateDDMMYYYY, formatMoney } from '../utils/format';
import {
  downloadBlob,
  generateA6ReceiptPdf,
  generateA6ReceiptPdfBlob,
} from '../utils/pdfExport';
import { buildWhatsAppBillUrl } from '../utils/whatsapp';

type PrintPagesMode = 'front' | 'both';

interface PrintPreviewPageProps {
  initialBillNo?: number | null;
  toastMessage?: string | null;
  onDismissToast?: () => void;
  onNewBill?: () => void;
  onEditBill?: (bill: Bill) => void;
}

export const PrintPreviewPage: React.FC<PrintPreviewPageProps> = ({
  initialBillNo = null,
  toastMessage = null,
  onDismissToast,
  onNewBill,
  onEditBill,
}) => {
  const [billNoInput, setBillNoInput] = useState<string>(() =>
    initialBillNo ? formatBillNo(initialBillNo) : ''
  );
  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState<boolean>(Boolean(initialBillNo));
  const [lookupError, setLookupError] = useState<string>('');
  const [downloading, setDownloading] = useState<boolean>(false);
  const [sharing, setSharing] = useState<boolean>(false);
  const [printMode, setPrintMode] = useState<PrintPagesMode>('front');

  const billNoInputRef = useRef<HTMLInputElement>(null);

  const loadBillByNumber = useCallback(async (num: number) => {
    if (!Number.isFinite(num) || num <= 0) {
      setLookupError('Please enter a valid Bill No (e.g. 1 or 000001).');
      setBill(null);
      return;
    }
    const padded = formatBillNo(num);
    setBillNoInput(padded);
    setLookupError('');
    setLoading(true);
    try {
      const found = await fetchBillByNo(num);
      if (!found) {
        setBill(null);
        setLookupError(`Bill #${padded} not found in Supabase or local cache.`);
      } else {
        setBill(found);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initialBillNo && initialBillNo > 0) {
      loadBillByNumber(initialBillNo);
    } else {
      setBill(null);
      setBillNoInput('');
      setLookupError('');
      setLoading(false);
      setTimeout(() => billNoInputRef.current?.focus(), 0);
    }
  }, [initialBillNo, loadBillByNumber]);

  const handlePrint = useCallback(() => {
    if (!bill) return;
    window.print();
  }, [bill]);

  // Keyboard shortcuts on Print Preview: Ctrl/Cmd+P or Enter (when not in input)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        if (bill) {
          e.preventDefault();
          handlePrint();
        }
        return;
      }
      if (
        e.key === 'Enter' &&
        bill &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'BUTTON'
      ) {
        e.preventDefault();
        handlePrint();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [bill, handlePrint]);

  const handleViewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(billNoInput);
    loadBillByNumber(num);
  };

  const handleBillNoBlur = () => {
    const num = Number(billNoInput);
    if (billNoInput && Number.isFinite(num) && num > 0) {
      setBillNoInput(formatBillNo(num));
    }
  };

  const previewData: ReceiptPreviewData | null = bill
    ? {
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
      }
    : null;

  // Always generates complete 2-page A6 PDF (Front + Back)
  const handleDownloadPdf = async () => {
    if (!previewData) return;
    setDownloading(true);
    try {
      await generateA6ReceiptPdf(previewData);
    } finally {
      setDownloading(false);
    }
  };

  // Always shares complete 2-page A6 PDF via Web Share API or falls back to PDF download + WhatsApp Web
  const handleSharePdf = async () => {
    if (!bill || !previewData) return;
    setSharing(true);
    try {
      const { blob } = await generateA6ReceiptPdfBlob(previewData);
      const shareFilename = `Bill_${formatBillNo(bill.bill_no)}.pdf`;
      const pdfFile = new File([blob], shareFilename, {
        type: 'application/pdf',
      });

      const canShareFile =
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [pdfFile] });

      if (canShareFile) {
        try {
          await navigator.share({
            title: `Royal Dry Cleaners — Bill #${formatBillNo(bill.bill_no)}`,
            text: `Bill #${formatBillNo(bill.bill_no)} for ${
              bill.customer_name
            } • Net ₹${formatMoney(bill.net_amount)}`,
            files: [pdfFile],
          });
          return;
        } catch (err) {
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
          // Fall through to download + WhatsApp fallback
        }
      }

      downloadBlob(blob, shareFilename);
      const waUrl = buildWhatsAppBillUrl({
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
      window.open(waUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="rdc-print-page-root mx-auto max-w-6xl p-4 print:m-0 print:max-w-none print:p-0 sm:p-6">

      {/* Top-Right Confirmation Toast */}
      {toastMessage && (
        <div className="fixed right-4 top-16 z-50 flex items-center gap-2.5 rounded-lg border border-emerald-300 bg-[#ECFDF5] px-4 py-2.5 text-xs font-bold text-[#14532D] shadow-lg print:hidden">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
          <span>{toastMessage}</span>
          {onDismissToast && (
            <button
              type="button"
              onClick={onDismissToast}
              className="ml-1 rounded p-0.5 text-emerald-700 hover:bg-emerald-200/60"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Top Control Bar (hidden when printing) */}
      <div className="mb-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm print:hidden">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Bill No Search + View */}
          <form
            onSubmit={handleViewSubmit}
            className="flex flex-wrap items-center gap-2"
          >
            <label className="text-xs font-bold text-slate-700">Bill No</label>
            <div className="relative w-32">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-slate-400">
                #
              </span>
              <input
                ref={billNoInputRef}
                type="text"
                inputMode="numeric"
                value={billNoInput}
                onChange={(e) => {
                  setBillNoInput(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setLookupError('');
                }}
                onBlur={handleBillNoBlur}
                placeholder="000001"
                className="pos-input h-9 w-full border border-slate-200 bg-white pl-7 pr-3 font-mono text-xs font-bold text-slate-900 placeholder:text-slate-400"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
            >
              <FileSearch className="h-3.5 w-3.5" />
              {loading ? 'Loading...' : 'View'}
            </button>

            {bill && (
              <div className="ml-1 hidden items-center gap-2 text-xs text-slate-600 sm:flex">
                <span className="font-bold uppercase text-slate-900">
                  {bill.customer_name}
                </span>
                <span>•</span>
                <span className="font-mono">{bill.customer_phone}</span>
                <span>•</span>
                <span>Booked {formatDateDDMMYYYY(bill.booking_date)}</span>
                <span>•</span>
                <span className="font-mono font-bold text-slate-900">
                  ₹{formatMoney(bill.net_amount)}
                </span>
              </div>
            )}
          </form>

          {/* Action Buttons + Segmented Print Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            {/* Segmented Toggle: Front Only (Default) | Front + Back */}
            <div className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setPrintMode('front')}
                className={`h-8 rounded-md px-2.5 text-xs font-bold transition ${
                  printMode === 'front'
                    ? 'bg-white text-[#15803D] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Front Only (Default)
              </button>
              <button
                type="button"
                onClick={() => setPrintMode('both')}
                className={`h-8 rounded-md px-2.5 text-xs font-bold transition ${
                  printMode === 'both'
                    ? 'bg-white text-[#15803D] shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Front + Back
              </button>
            </div>

            {bill && onEditBill && (
              <button
                type="button"
                onClick={() => onEditBill(bill)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
              >
                <Edit3 className="h-3.5 w-3.5" />
                Edit Bill
              </button>
            )}

            <button
              type="button"
              disabled={!previewData || downloading}
              onClick={handleDownloadPdf}
              title="Downloads complete 2-page A6 PDF (Front + Back)"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
            >
              <FileDown className="h-3.5 w-3.5" />
              {downloading ? 'Generating...' : 'Download PDF'}
            </button>

            <button
              type="button"
              disabled={!previewData || sharing}
              onClick={handleSharePdf}
              title="Shares complete 2-page A6 PDF (Front + Back)"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#ECFDF5] px-3 text-xs font-bold text-[#15803D] hover:bg-emerald-100 disabled:opacity-50"
            >
              <Share2 className="h-3.5 w-3.5" />
              {sharing ? 'Preparing...' : 'Share PDF'}
            </button>

            <button
              type="button"
              disabled={!bill}
              onClick={handlePrint}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#15803D] disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              Print Receipt
            </button>

            {onNewBill && (
              <button
                type="button"
                onClick={onNewBill}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100"
              >
                <Plus className="h-3.5 w-3.5" />
                New Bill (F2)
              </button>
            )}
          </div>
        </div>

        {lookupError && (
          <p className="mt-2.5 text-xs font-semibold text-rose-700">
            {lookupError}
          </p>
        )}
      </div>

      {/* Report Canvas */}
      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm font-semibold text-slate-600 print:hidden">
          <RefreshCw className="h-4 w-4 animate-spin text-[#16A34A]" />
          Loading Bill #{billNoInput || '...'}...
        </div>
      ) : !previewData ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-12 text-center print:hidden">
          <Printer className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
          <p className="text-sm font-bold text-slate-700">
            Enter a Bill No above and press Enter or View
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Loads any bill from Supabase or local offline cache for A4/A6 printing.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-[#F1F5F9] p-5 print:m-0 print:border-none print:bg-white print:p-0">
          <div className="flex flex-wrap items-start justify-center gap-6 print:m-0 print:block print:p-0">
            <div
              className={`rdc-print-sheet flex flex-col items-center ${
                printMode === 'both' ? 'rdc-print-sheet--break' : ''
              }`}
            >
              <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden">
                Page 1 — Front Receipt (105mm × 148mm)
              </span>
              <div
                id="printable-receipt-area"
                className="bg-white shadow-sm ring-1 ring-slate-300 print:shadow-none print:ring-0"
              >
                <ReceiptFrontCard data={previewData} />
              </div>
            </div>

            {printMode === 'both' && (
              <div className="rdc-print-sheet flex flex-col items-center">
                <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden">
                  Page 2 — Back Conditions (105mm × 148mm)
                </span>
                <div className="rdc-print-box bg-white shadow-sm ring-1 ring-slate-300 print:shadow-none print:ring-0">
                  <ReceiptBackCard />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
