import React, { useEffect, useState } from 'react';
import { CheckCircle2, Clock, FileDown, Printer, RefreshCw } from 'lucide-react';
import {
  ReceiptBackCard,
  ReceiptFrontCard,
  type ReceiptPreviewData,
} from '../components/ReceiptCards';
import { BUSINESS_INFO } from '../constants';
import { fetchBillByNo } from '../lib/dataService';
import type { Bill } from '../types';
import { formatBillNo } from '../utils/format';
import { generateA6ReceiptPdf } from '../utils/pdfExport';

interface PublicBillPageProps {
  billNumber: number;
}

/**
 * Read-only public receipt view served at /bill/:billNumber.
 * Renders the exact 105mm x 148mm A6 receipt with Download PDF and Print actions.
 */
export const PublicBillPage: React.FC<PublicBillPageProps> = ({
  billNumber,
}) => {
  const [bill, setBill] = useState<Bill | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string>('');
  const [downloading, setDownloading] = useState<boolean>(false);

  useEffect(() => {
    let active = true;

    async function load() {
      if (!Number.isFinite(billNumber) || billNumber <= 0) {
        if (active) {
          setError('Invalid bill number.');
          setLoading(false);
        }
        return;
      }

      setLoading(true);
      setError('');
      try {
        const found = await fetchBillByNo(billNumber);
        if (!active) return;
        if (!found) {
          setError(`Bill #${formatBillNo(billNumber)} was not found.`);
          setBill(null);
        } else {
          setBill(found);
        }
      } catch {
        if (active) {
          setError('Unable to load receipt right now. Please try again.');
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void load();
    return () => {
      active = false;
    };
  }, [billNumber]);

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

  const handlePrint = () => {
    if (!bill) return;
    window.print();
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 print:min-h-0 print:bg-white dark:bg-[#0D0E11] dark:text-[#F9FAFB]">
      {/* Read-only Header (hidden when printing) */}
      <header className="border-b border-slate-200 bg-white/95 backdrop-blur print:hidden dark:border-white/10 dark:bg-[#17181C]/95">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <img
              src="/logo.png"
              alt={BUSINESS_INFO.name}
              className="h-8 w-auto object-contain"
            />
            <div>
              <h1 className="text-sm font-extrabold tracking-tight text-slate-900 dark:text-[#F9FAFB]">
                {BUSINESS_INFO.name}
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                Digital Receipt{' '}
                {Number.isFinite(billNumber) && billNumber > 0
                  ? `#${formatBillNo(billNumber)}`
                  : ''}
              </p>
            </div>
          </div>

          {bill && (
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                  bill.status === 'Delivered'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#86EFAC]'
                    : 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-300/30 dark:bg-amber-400/15 dark:text-[#FDE047]'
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
              </span>

              <button
                type="button"
                disabled={downloading}
                onClick={handleDownloadPdf}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
              >
                <FileDown className="h-3.5 w-3.5" />
                {downloading ? 'Generating...' : 'Download PDF'}
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 text-xs font-bold text-white shadow-sm hover:bg-[#15803D]"
              >
                <Printer className="h-3.5 w-3.5" />
                Print
              </button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-4xl p-4 print:m-0 print:max-w-none print:p-0 sm:p-6">
        {loading ? (
          <div className="bento-card flex items-center justify-center gap-2 p-10 text-sm font-semibold text-slate-600 print:hidden dark:text-[#9CA3AF]">
            <RefreshCw className="h-4 w-4 animate-spin text-[#16A34A] dark:text-[#86EFAC]" />
            Loading Bill #{formatBillNo(billNumber)}...
          </div>
        ) : error || !previewData ? (
          <div className="bento-card mx-auto max-w-md p-8 text-center print:hidden">
            <p className="text-sm font-bold text-rose-600 dark:text-[#FCA5A5]">
              {error || 'Receipt not found.'}
            </p>
            <p className="mt-2 text-xs text-slate-500 dark:text-[#9CA3AF]">
              Please verify the bill link or contact {BUSINESS_INFO.name} at{' '}
              {BUSINESS_INFO.phones[0]}.
            </p>
          </div>
        ) : (
          <div className="bento-card p-5 print:m-0 print:border-none print:bg-white print:p-0">
            <div className="flex flex-wrap items-start justify-center gap-6 print:m-0 print:block print:p-0">
              <div className="rdc-print-sheet rdc-print-sheet--break flex flex-col items-center">
                <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden dark:text-[#9CA3AF]">
                  Receipt (105mm × 148mm)
                </span>
                <div
                  id="printable-receipt-area"
                  className="bg-white shadow-sm ring-1 ring-slate-300 print:shadow-none print:ring-0"
                >
                  <ReceiptFrontCard data={previewData} />
                </div>
              </div>

              <div className="rdc-print-sheet flex flex-col items-center">
                <span className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500 print:hidden dark:text-[#9CA3AF]">
                  Terms &amp; Conditions (105mm × 148mm)
                </span>
                <div className="rdc-print-box bg-white shadow-sm ring-1 ring-slate-300 print:shadow-none print:ring-0">
                  <ReceiptBackCard />
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

