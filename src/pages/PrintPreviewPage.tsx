import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  FileDown,
  FileSearch,
  List,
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
import {
  fetchAllBills,
  fetchBillByNo,
  updateBillStatus,
} from '../lib/dataService';
import type { Bill } from '../types';
import { formatBillNo, formatDateDDMMYYYY, formatMoney } from '../utils/format';
import { generateA6ReceiptPdf } from '../utils/pdfExport';
import { buildWhatsAppBillUrl, openWhatsAppUrl } from '../utils/whatsapp';

type PrintPagesMode = 'front' | 'both';

interface PrintPreviewPageProps {
  initialBillNo?: number | null;
  toastMessage?: string | null;
  onDismissToast?: () => void;
  onNewBill?: () => void;
  onEditBill?: (bill: Bill) => void;
  onBillUpdated?: () => void;
}

export const PrintPreviewPage: React.FC<PrintPreviewPageProps> = ({
  initialBillNo = null,
  toastMessage = null,
  onDismissToast,
  onNewBill,
  onEditBill,
  onBillUpdated,
}) => {
  const [billNoInput, setBillNoInput] = useState<string>(() =>
    initialBillNo ? formatBillNo(initialBillNo) : ''
  );
  const [bill, setBill] = useState<Bill | null>(null);
  const [billsList, setBillsList] = useState<Bill[]>([]);
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(Boolean(initialBillNo));
  const [lookupError, setLookupError] = useState<string>('');
  const [downloading, setDownloading] = useState<boolean>(false);
  const [busyStatusBillNo, setBusyStatusBillNo] = useState<number | null>(null);
  const [printMode, setPrintMode] = useState<PrintPagesMode>('front');

  const billNoInputRef = useRef<HTMLInputElement>(null);

  const loadBillsList = useCallback(async () => {
    setLoadingList(true);
    try {
      const all = await fetchAllBills();
      setBillsList([...all].sort((a, b) => b.bill_no - a.bill_no));
    } finally {
      setLoadingList(false);
    }
  }, []);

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
    loadBillsList();
  }, [loadBillsList]);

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

  const sortedBillsList = useMemo(
    () => [...billsList].sort((a, b) => b.bill_no - a.bill_no),
    [billsList]
  );

  const handleToggleDeliveryStatus = async (targetBill: Bill) => {
    const nextStatus =
      targetBill.status === 'Delivered' ? 'Received' : 'Delivered';
    setBusyStatusBillNo(targetBill.bill_no);
    try {
      const updated = await updateBillStatus(targetBill.bill_no, nextStatus);
      if (updated) {
        setBillsList((prev) =>
          prev.map((b) => (b.bill_no === targetBill.bill_no ? updated : b))
        );
        setBill((prev) =>
          prev && prev.bill_no === targetBill.bill_no ? updated : prev
        );
        onBillUpdated?.();
      }
    } finally {
      setBusyStatusBillNo(null);
    }
  };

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

  // Direct synchronous WhatsApp redirect so mobile Safari/Chrome popup blockers never block it
  const handleShareWhatsApp = () => {
    if (!bill) return;
    const whatsappUrl = buildWhatsAppBillUrl({
      phone: bill.customer_phone,
      customerName: bill.customer_name,
      billNo: bill.bill_no,
      bookingDate: bill.booking_date,
      dueDate: bill.due_date,
      items: bill.items,
      totalPieces: bill.total_qty,
      netAmount: bill.net_amount,
      advance: bill.advance,
      balance: bill.balance,
      pdfUrl: bill.pdf_url,
    });

    if (!whatsappUrl) {
      setLookupError('Customer phone number is missing or invalid.');
      return;
    }

    setLookupError('');
    openWhatsAppUrl(whatsappUrl);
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
              <>
                <button
                  type="button"
                  onClick={() => {
                    setBill(null);
                    setBillNoInput('');
                    setLookupError('');
                    loadBillsList();
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <List className="h-3.5 w-3.5" />
                  All Bills
                </button>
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
              </>
            )}
          </form>

          {/* Action Buttons + Segmented Print Mode Toggle */}
          <div className="flex flex-wrap items-center gap-2">
            {bill && (
              <button
                type="button"
                disabled={busyStatusBillNo === bill.bill_no}
                onClick={() => handleToggleDeliveryStatus(bill)}
                title="Click to toggle Pending / Delivered"
                className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-bold transition disabled:opacity-50 ${
                  bill.status === 'Delivered'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                {bill.status === 'Delivered' ? (
                  <>
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Delivered
                  </>
                ) : (
                  <>
                    <Clock className="h-3.5 w-3.5" />
                    Pending
                  </>
                )}
              </button>
            )}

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
              disabled={!bill}
              onClick={handleShareWhatsApp}
              title="Open customer's WhatsApp chat with pre-filled bill summary"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#ECFDF5] px-3 text-xs font-bold text-[#15803D] hover:bg-emerald-100 disabled:opacity-50"
            >
              <Share2 className="h-3.5 w-3.5" />
              Share Bill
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

      {/* Report Canvas OR Newest-First Bills List */}
      {loading ? (
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-8 text-sm font-semibold text-slate-600 print:hidden">
          <RefreshCw className="h-4 w-4 animate-spin text-[#16A34A]" />
          Loading Bill #{billNoInput || '...'}...
        </div>
      ) : !previewData ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm print:hidden">
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-3">
            <div>
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
                All Bills — Newest First ({sortedBillsList.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                Click any bill to preview &amp; print, or toggle Pending / Delivered directly
              </p>
            </div>
            <button
              type="button"
              onClick={loadBillsList}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingList ? 'animate-spin' : ''}`}
              />
              Refresh
            </button>
          </div>

          {sortedBillsList.length === 0 ? (
            <div className="p-12 text-center">
              <Printer className="mx-auto mb-2.5 h-8 w-8 text-slate-300" />
              <p className="text-sm font-bold text-slate-700">
                No bills recorded yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Create a bill in New Bill (F2) or enter a Bill No above.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#F8FAFC] text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="px-4 py-2.5">Bill No</th>
                    <th className="px-4 py-2.5">Customer</th>
                    <th className="px-4 py-2.5">Booking</th>
                    <th className="px-4 py-2.5">Due Date</th>
                    <th className="px-4 py-2.5 text-center">Pieces</th>
                    <th className="px-4 py-2.5 text-right">Net Amt</th>
                    <th className="px-4 py-2.5 text-right">Balance</th>
                    <th className="px-4 py-2.5">Delivery Status</th>
                    <th className="px-4 py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sortedBillsList.map((b) => {
                    const isDelivered = b.status === 'Delivered';
                    return (
                      <tr key={b.bill_no} className="hover:bg-slate-50/80">
                        <td className="px-4 py-2.5 font-mono font-extrabold text-slate-900">
                          #{formatBillNo(b.bill_no)}
                        </td>
                        <td className="px-4 py-2.5">
                          <div className="font-bold uppercase text-slate-900">
                            {b.customer_name}
                          </div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {b.customer_phone}
                          </div>
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {formatDateDDMMYYYY(b.booking_date)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">
                          {formatDateDDMMYYYY(b.due_date)}
                        </td>
                        <td className="px-4 py-2.5 text-center font-semibold text-slate-800">
                          {b.total_qty}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                          ₹{formatMoney(b.net_amount)}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono font-bold">
                          {b.balance > 0 ? (
                            <span className="text-amber-700">
                              ₹{formatMoney(b.balance)}
                            </span>
                          ) : (
                            <span className="text-emerald-700">Paid</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5">
                          <button
                            type="button"
                            disabled={busyStatusBillNo === b.bill_no}
                            onClick={() => handleToggleDeliveryStatus(b)}
                            title="Click to toggle Pending / Delivered"
                            className={`inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold transition disabled:opacity-50 ${
                              isDelivered
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                                : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                            }`}
                          >
                            {isDelivered ? (
                              <>
                                <CheckCircle2 className="h-3 w-3" />
                                Delivered
                              </>
                            ) : (
                              <>
                                <Clock className="h-3 w-3" />
                                Pending
                              </>
                            )}
                          </button>
                        </td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => loadBillByNumber(b.bill_no)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-50"
                          >
                            <Eye className="h-3 w-3" />
                            Preview / Print
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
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
