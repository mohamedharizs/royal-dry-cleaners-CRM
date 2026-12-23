import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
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
  Search,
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
  uploadBillPdfAndSaveUrl,
} from '../lib/dataService';
import type { Bill } from '../types';
import { formatBillNo, formatDateDDMMYYYY, formatMoney } from '../utils/format';
import {
  generateA6ReceiptPdf,
  generateA6ReceiptPdfBlob,
} from '../utils/pdfExport';
import {
  buildPublicBillUrl,
  buildWhatsAppBillUrl,
  formatWhatsAppPhone,
  openWhatsAppUrl,
} from '../utils/whatsapp';

type PrintPagesMode = 'front' | 'both';
type ListFilter = 'all' | 'pending' | 'delivered';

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
  const [listSearch, setListSearch] = useState<string>('');
  const [listFilter, setListFilter] = useState<ListFilter>('all');
  const [loadingList, setLoadingList] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(Boolean(initialBillNo));
  const [lookupError, setLookupError] = useState<string>('');
  const [downloading, setDownloading] = useState<boolean>(false);
  const [sharing, setSharing] = useState<boolean>(false);
  const [busyStatusBillNo, setBusyStatusBillNo] = useState<number | null>(null);
  const [printMode, setPrintMode] = useState<PrintPagesMode>('front');
  const [errorToast, setErrorToast] = useState<string | null>(null);

  useEffect(() => {
    if (!errorToast) return;
    const timer = window.setTimeout(() => setErrorToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [errorToast]);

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

  const summaryCounts = useMemo(() => {
    let pendingCount = 0;
    let deliveredCount = 0;
    let balanceDue = 0;
    for (const b of sortedBillsList) {
      if (b.status === 'Delivered') {
        deliveredCount += 1;
      } else {
        pendingCount += 1;
        balanceDue += b.balance;
      }
    }
    return {
      total: sortedBillsList.length,
      pendingCount,
      deliveredCount,
      balanceDue,
    };
  }, [sortedBillsList]);

  const visibleBills = useMemo(() => {
    const q = listSearch.trim().toLowerCase().replace(/^#/, '');
    return sortedBillsList.filter((b) => {
      if (listFilter === 'pending' && b.status === 'Delivered') return false;
      if (listFilter === 'delivered' && b.status !== 'Delivered') return false;
      if (q) {
        const matches =
          formatBillNo(b.bill_no).includes(q) ||
          String(b.bill_no).includes(q) ||
          b.customer_name.toLowerCase().includes(q) ||
          b.customer_phone.includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [sortedBillsList, listFilter, listSearch]);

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

  const handleDownloadPdf = async () => {
    if (!previewData) return;
    setDownloading(true);
    try {
      await generateA6ReceiptPdf(previewData);
    } finally {
      setDownloading(false);
    }
  };

  const handleShareWhatsApp = async () => {
    if (!bill || !previewData) return;

    if (!formatWhatsAppPhone(bill.customer_phone)) {
      setErrorToast('Valid customer phone number required to open WhatsApp');
      return;
    }

    setErrorToast(null);
    setLookupError('');

    if (bill.pdf_url) {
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
        deliveryStatus: bill.status,
        pdfUrl: bill.pdf_url,
      });
      openWhatsAppUrl(whatsappUrl);
      return;
    }

    const isMobileOrTablet =
      typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;
    const popup = !isMobileOrTablet ? window.open('', '_blank') : null;
    if (popup) {
      popup.opener = null;
    }

    setSharing(true);
    try {
      const { blob, filename } = await generateA6ReceiptPdfBlob(previewData);
      const { pdfUrl } = await uploadBillPdfAndSaveUrl(
        bill.bill_no,
        blob,
        filename
      );

      if (pdfUrl) {
        setBill((prev) =>
          prev && prev.bill_no === bill.bill_no
            ? { ...prev, pdf_url: pdfUrl }
            : prev
        );
        setBillsList((prev) =>
          prev.map((b) =>
            b.bill_no === bill.bill_no ? { ...b, pdf_url: pdfUrl } : b
          )
        );
      }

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
        deliveryStatus: bill.status,
        pdfUrl,
        billUrl: pdfUrl ? null : buildPublicBillUrl(bill.bill_no),
      });

      if (popup && !popup.closed) {
        popup.location.href = whatsappUrl;
      } else {
        openWhatsAppUrl(whatsappUrl);
      }
    } catch {
      if (popup && !popup.closed) {
        popup.close();
      }
      setErrorToast('Unable to prepare receipt PDF for WhatsApp.');
    } finally {
      setSharing(false);
    }
  };

  return (
    <div className="rdc-print-page-root mx-auto max-w-6xl p-4 print:m-0 print:max-w-none print:p-0 sm:p-6">
      {/* Top-Right Confirmation Toast */}
      {toastMessage && (
        <div className="fixed right-4 top-16 z-50 flex items-center gap-2.5 rounded-xl border border-emerald-300 bg-[#ECFDF5] px-4 py-2.5 text-xs font-bold text-[#14532D] shadow-lg print:hidden dark:border-emerald-400/30 dark:bg-[#17181C] dark:text-[#86EFAC]">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A] dark:text-[#86EFAC]" />
          <span>{toastMessage}</span>
          {onDismissToast && (
            <button
              type="button"
              onClick={onDismissToast}
              className="ml-1 rounded p-0.5 text-emerald-700 hover:bg-emerald-200/60 dark:text-[#86EFAC] dark:hover:bg-white/10"
              aria-label="Dismiss notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Top-Right Error Toast */}
      {errorToast && (
        <div
          role="alert"
          className="fixed right-4 top-16 z-50 flex items-center gap-2.5 rounded-xl border border-rose-300 bg-rose-50 px-4 py-2.5 text-xs font-bold text-rose-800 shadow-lg print:hidden dark:border-rose-400/30 dark:bg-[#17181C] dark:text-[#FCA5A5]"
        >
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-[#FCA5A5]" />
          <span>{errorToast}</span>
          <button
            type="button"
            onClick={() => setErrorToast(null)}
            className="ml-1 rounded p-0.5 text-rose-700 hover:bg-rose-200/60 dark:text-[#FCA5A5] dark:hover:bg-white/10"
            aria-label="Dismiss error notification"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Top Control Bar (hidden when printing) */}
      <div className="bento-card mb-5 p-4 print:hidden">
        <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          {/* Bill No Search + View */}
          <form
            onSubmit={handleViewSubmit}
            className="flex flex-wrap items-center gap-2"
          >
            <label className="text-xs font-bold text-slate-700 dark:text-[#F9FAFB]">
              Bill No
            </label>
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
                className="pos-input h-9 w-full border pl-7 pr-3 font-mono text-xs font-bold"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 disabled:opacity-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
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
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
                >
                  <List className="h-3.5 w-3.5" />
                  All Bills
                </button>
                <div className="ml-1 hidden items-center gap-2 text-xs text-slate-600 dark:text-[#9CA3AF] sm:flex">
                  <span className="font-bold uppercase text-slate-900 dark:text-[#F9FAFB]">
                    {bill.customer_name}
                  </span>
                  <span>•</span>
                  <span className="font-mono">{bill.customer_phone}</span>
                  <span>•</span>
                  <span>Booked {formatDateDDMMYYYY(bill.booking_date)}</span>
                  <span>•</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-[#F9FAFB]">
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
                className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition disabled:opacity-50 ${
                  bill.status === 'Delivered'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#86EFAC]'
                    : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-300/30 dark:bg-amber-400/15 dark:text-[#FDE047]'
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

            <div className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-white/10 dark:bg-[#0D0E11]">
              <button
                type="button"
                onClick={() => setPrintMode('front')}
                className={`h-8 rounded-md px-2.5 text-xs font-bold transition ${
                  printMode === 'front'
                    ? 'bg-white text-[#15803D] shadow-sm dark:bg-[#17181C] dark:text-[#86EFAC]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-white'
                }`}
              >
                Front Only (Default)
              </button>
              <button
                type="button"
                onClick={() => setPrintMode('both')}
                className={`h-8 rounded-md px-2.5 text-xs font-bold transition ${
                  printMode === 'both'
                    ? 'bg-white text-[#15803D] shadow-sm dark:bg-[#17181C] dark:text-[#86EFAC]'
                    : 'text-slate-600 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:text-white'
                }`}
              >
                Front + Back
              </button>
            </div>

            {bill && onEditBill && (
              <button
                type="button"
                onClick={() => onEditBill(bill)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-bold text-amber-900 hover:bg-amber-100 dark:border-amber-300/30 dark:bg-amber-400/15 dark:text-[#FDE047]"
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
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
            >
              <FileDown className="h-3.5 w-3.5" />
              {downloading ? 'Generating...' : 'Download PDF'}
            </button>

            <button
              type="button"
              disabled={!bill || sharing}
              onClick={handleShareWhatsApp}
              title="Upload receipt PDF and open customer's WhatsApp chat"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-300 bg-[#ECFDF5] px-3 text-xs font-bold text-[#15803D] hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#86EFAC]"
            >
              <Share2 className="h-3.5 w-3.5" />
              {sharing ? 'Preparing...' : 'Share Bill'}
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
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 text-xs font-bold text-slate-800 hover:bg-slate-100 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" />
                New Bill (F2)
              </button>
            )}
          </div>
        </div>

        {lookupError && (
          <p className="mt-2.5 text-xs font-semibold text-rose-600 dark:text-[#FCA5A5]">
            {lookupError}
          </p>
        )}
      </div>

      {/* Report Canvas OR 4 Pastel Summary Cards + Newest-First Bills Table */}
      {loading ? (
        <div className="bento-card flex items-center gap-2 p-8 text-sm font-semibold text-slate-600 print:hidden dark:text-[#9CA3AF]">
          <RefreshCw className="h-4 w-4 animate-spin text-[#16A34A] dark:text-[#86EFAC]" />
          Loading Bill #{billNoInput || '...'}...
        </div>
      ) : !previewData ? (
        <div className="space-y-5 print:hidden">
          {/* 4 Pastel Summary Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="bento-card p-4">
              <span className="inline-block rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-bold text-sky-800 dark:bg-sky-500/20 dark:text-[#7DD3FC]">
                All Bills
              </span>
              <p className="mt-2.5 font-mono text-2xl font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                {summaryCounts.total}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                Sorted newest first
              </p>
            </div>

            <div className="bento-card p-4">
              <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-[#FDE047]">
                Pending Delivery
              </span>
              <p className="mt-2.5 font-mono text-2xl font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                {summaryCounts.pendingCount}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                Awaiting pickup
              </p>
            </div>

            <div className="bento-card p-4">
              <span className="inline-block rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-500/20 dark:text-[#FCA5A5]">
                Balance Due
              </span>
              <p className="mt-2.5 font-mono text-2xl font-extrabold text-rose-700 dark:text-[#FCA5A5]">
                ₹{formatMoney(summaryCounts.balanceDue)}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                Pending collections
              </p>
            </div>

            <div className="bento-card p-4">
              <span className="inline-block rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-[#86EFAC]">
                Delivered Orders
              </span>
              <p className="mt-2.5 font-mono text-2xl font-extrabold text-emerald-700 dark:text-[#86EFAC]">
                {summaryCounts.deliveredCount}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                Settled &amp; handed over
              </p>
            </div>
          </div>

          {/* Search + Filter Bar & Newest-First Table */}
          <div className="bento-card overflow-hidden">
            <div className="flex flex-col gap-3 border-b border-slate-200 px-4 py-3 dark:border-white/[0.07] sm:flex-row sm:items-center sm:justify-between">
              <div className="relative flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Filter by Bill #, Name, Phone..."
                  className="pos-input h-8 w-full border pl-8 pr-3 text-xs font-medium"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'pending', label: 'Pending' },
                    { id: 'delivered', label: 'Delivered' },
                  ] as const
                ).map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setListFilter(pill.id)}
                    className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                      listFilter === pill.id
                        ? 'bg-[#3B82F6] text-white'
                        : 'border border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#9CA3AF]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={loadBillsList}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB]"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${loadingList ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
              </div>
            </div>

            {visibleBills.length === 0 ? (
              <div className="p-12 text-center">
                <Printer className="mx-auto mb-2.5 h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-bold text-slate-700 dark:text-[#F9FAFB]">
                  No bills match your filter
                </p>
                <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                  Create a bill in New Bill (F2) or adjust the search/filter above.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:border-white/[0.07] dark:bg-[#0D0E11] dark:text-[#9CA3AF]">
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
                  <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                    {visibleBills.map((b) => {
                      const isDelivered = b.status === 'Delivered';
                      return (
                        <tr
                          key={b.bill_no}
                          className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                        >
                          <td className="px-4 py-2.5 font-mono font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                            #{formatBillNo(b.bill_no)}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-bold uppercase text-slate-900 dark:text-[#F9FAFB]">
                              {b.customer_name}
                            </div>
                            <div className="font-mono text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                              {b.customer_phone}
                            </div>
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-[#9CA3AF]">
                            {formatDateDDMMYYYY(b.booking_date)}
                          </td>
                          <td className="px-4 py-2.5 text-slate-600 dark:text-[#9CA3AF]">
                            {formatDateDDMMYYYY(b.due_date)}
                          </td>
                          <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-800 dark:text-[#F9FAFB]">
                            {b.total_qty}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-[#F9FAFB]">
                            ₹{formatMoney(b.net_amount)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-mono font-bold">
                            {b.balance > 0 ? (
                              <span className="text-amber-700 dark:text-[#FCA5A5]">
                                ₹{formatMoney(b.balance)}
                              </span>
                            ) : (
                              <span className="font-sans text-emerald-700 dark:text-[#86EFAC]">
                                Paid
                              </span>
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
                                  ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#86EFAC]'
                                  : 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-300/30 dark:bg-amber-400/15 dark:text-[#FDE047]'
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
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {onEditBill && (
                                <button
                                  type="button"
                                  onClick={() => onEditBill(b)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-800 hover:bg-amber-100 dark:border-amber-300/30 dark:bg-amber-400/15 dark:text-[#FDE047] dark:hover:bg-amber-400/25"
                                  title={`Edit Bill #${formatBillNo(b.bill_no)}`}
                                >
                                  <Edit3 className="h-3 w-3" />
                                  Edit
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => loadBillByNumber(b.bill_no)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
                              >
                                <Eye className="h-3 w-3" />
                                Preview / Print
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bento-card p-5 print:m-0 print:border-none print:bg-white print:p-0">
          <div className="flex flex-wrap items-start justify-center gap-6 print:m-0 print:block print:p-0">
            <div
              className={`rdc-print-sheet flex flex-col items-center ${
                printMode === 'both' ? 'rdc-print-sheet--break' : ''
              }`}
            >
              <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden dark:text-[#9CA3AF]">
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
                <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden dark:text-[#9CA3AF]">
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
