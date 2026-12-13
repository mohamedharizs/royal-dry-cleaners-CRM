import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileDown,
  IndianRupee,
  MessageCircle,
  Phone,
  RefreshCw,
  Search,
  User,
  Users,
  X,
} from 'lucide-react';
import { ORDER_STATUSES } from '../constants';
import {
  fetchAllBills,
  fetchAllCustomers,
  sendWhatsAppBillViaEdgeFunction,
  settleBillBalance,
  updateBillStatus,
} from '../lib/dataService';
import type { Bill, Customer, OrderStatus } from '../types';
import {
  formatBillNo,
  formatDateDDMMYYYY,
  formatMoney,
} from '../utils/format';
import { generateA6ReceiptPdf } from '../utils/pdfExport';
import { buildWhatsAppBillUrl } from '../utils/whatsapp';

type FilterPill = 'All' | OrderStatus | 'Pending Balance';

const FILTER_PILLS: FilterPill[] = [
  'All',
  'Received',
  'Processing',
  'Ready',
  'Delivered',
  'Pending Balance',
];

const STATUS_BADGE_STYLES: Record<OrderStatus, string> = {
  Received: 'bg-slate-100 text-slate-800 border-slate-300',
  Processing: 'bg-blue-50 text-blue-800 border-blue-300',
  Ready: 'bg-amber-50 text-amber-800 border-amber-300',
  Delivered: 'bg-emerald-50 text-emerald-800 border-emerald-300',
};

interface CustomersPageProps {
  refreshTrigger?: number;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({
  refreshTrigger = 0,
}) => {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [activeFilter, setActiveFilter] = useState<FilterPill>('All');
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [busyBillNo, setBusyBillNo] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [c, b] = await Promise.all([fetchAllCustomers(), fetchAllBills()]);
      setCustomers(c);
      setBills(b);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTrigger]);

  // Compute customer aggregates from bills
  const customerStats = useMemo(() => {
    const map = new Map<
      string,
      {
        customer: Customer;
        visits: number;
        lifetimeSpend: number;
        pendingBalance: number;
      }
    >();

    for (const c of customers) {
      map.set(c.phone, {
        customer: c,
        visits: 0,
        lifetimeSpend: 0,
        pendingBalance: 0,
      });
    }

    for (const b of bills) {
      const existing = map.get(b.customer_phone);
      if (existing) {
        existing.visits += 1;
        existing.lifetimeSpend += b.net_amount;
        existing.pendingBalance += b.balance;
      } else {
        map.set(b.customer_phone, {
          customer: {
            id: b.customer_id || b.customer_phone,
            phone: b.customer_phone,
            name: b.customer_name,
            created_at: b.created_at,
          },
          visits: 1,
          lifetimeSpend: b.net_amount,
          pendingBalance: b.balance,
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => b.visits - a.visits);
  }, [customers, bills]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    if (!q) return customerStats;

    // Also match customers who have a matching bill_no
    const matchingPhonesFromBills = new Set(
      bills
        .filter((b) => formatBillNo(b.bill_no).includes(q) || String(b.bill_no).includes(q))
        .map((b) => b.customer_phone)
    );

    return customerStats.filter(
      ({ customer }) =>
        customer.name.toLowerCase().includes(q) ||
        customer.phone.includes(q) ||
        matchingPhonesFromBills.has(customer.phone)
    );
  }, [customerStats, bills, searchQuery]);

  const selectedCustomerProfile = useMemo(() => {
    if (!selectedPhone) return null;
    return customerStats.find((s) => s.customer.phone === selectedPhone) || null;
  }, [customerStats, selectedPhone]);

  const filteredBills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase().replace(/^#/, '');
    return bills.filter((bill) => {
      if (selectedPhone && bill.customer_phone !== selectedPhone) {
        return false;
      }
      if (activeFilter === 'Pending Balance') {
        if (bill.balance <= 0) return false;
      } else if (activeFilter !== 'All') {
        if (bill.status !== activeFilter) return false;
      }
      if (q) {
        const billStr = formatBillNo(bill.bill_no).toLowerCase();
        const matches =
          bill.customer_name.toLowerCase().includes(q) ||
          bill.customer_phone.toLowerCase().includes(q) ||
          billStr.includes(q) ||
          String(bill.bill_no).includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [bills, selectedPhone, activeFilter, searchQuery]);

  const handleStatusChange = async (billNo: number, newStatus: OrderStatus) => {
    setBusyBillNo(billNo);
    try {
      const updated = await updateBillStatus(billNo, newStatus);
      if (updated) {
        setBills((prev) =>
          prev.map((b) => (b.bill_no === billNo ? updated : b))
        );
      }
    } finally {
      setBusyBillNo(null);
    }
  };

  const handleSettleBalance = async (billNo: number) => {
    setBusyBillNo(billNo);
    try {
      const updated = await settleBillBalance(billNo);
      if (updated) {
        setBills((prev) =>
          prev.map((b) => (b.bill_no === billNo ? updated : b))
        );
      }
    } finally {
      setBusyBillNo(null);
    }
  };

  const handleDownloadPdf = async (bill: Bill) => {
    setBusyBillNo(bill.bill_no);
    try {
      await generateA6ReceiptPdf({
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
      });
    } finally {
      setBusyBillNo(null);
    }
  };

  const handleRetryWhatsApp = async (bill: Bill) => {
    if (!bill.pdf_url) return;
    setBusyBillNo(bill.bill_no);
    try {
      const res = await sendWhatsAppBillViaEdgeFunction({
        billNo: bill.bill_no,
        phone: bill.customer_phone,
        customerName: bill.customer_name,
        totalPieces: bill.total_qty,
        netAmount: bill.net_amount,
        balance: bill.balance,
        dueDate: bill.due_date,
        pdfUrl: bill.pdf_url,
      });
      if (res.sent) {
        setBills((prev) =>
          prev.map((b) =>
            b.bill_no === bill.bill_no ? { ...b, whatsapp_sent: true } : b
          )
        );
      }
    } finally {
      setBusyBillNo(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-6">
      {/* Unified Search & Filter Bar */}
      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by Customer Name, 10-digit Mobile, or Bill No (e.g. 000001)..."
              className="pos-input w-full rounded-lg border border-slate-300 bg-white py-2.5 pl-10 pr-10 text-sm font-medium text-slate-900 placeholder:text-slate-400"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {FILTER_PILLS.map((pill) => (
              <button
                key={pill}
                type="button"
                onClick={() => setActiveFilter(pill)}
                className={`rounded-lg px-3 py-2 text-xs font-bold transition-colors ${
                  activeFilter === pill
                    ? 'bg-[#14532d] text-white shadow-sm'
                    : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {pill}
              </button>
            ))}
            <button
              type="button"
              onClick={loadData}
              className="ml-1 inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              title="Refresh"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* LEFT: CUSTOMER DIRECTORY */}
        <div className="lg:col-span-4">
          <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="mb-3 flex items-center justify-between border-b border-slate-100 pb-2.5">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-slate-700" />
                <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-900">
                  Customers ({filteredCustomers.length})
                </h3>
              </div>
              {selectedPhone && (
                <button
                  type="button"
                  onClick={() => setSelectedPhone(null)}
                  className="text-xs font-bold text-blue-700 hover:underline"
                >
                  Show All Bills
                </button>
              )}
            </div>

            {filteredCustomers.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No customers found. Create a new bill to add customers automatically.
              </p>
            ) : (
              <div className="max-h-[600px] space-y-2 overflow-y-auto pr-1">
                {filteredCustomers.map(({ customer, visits, lifetimeSpend, pendingBalance }) => {
                  const isSelected = selectedPhone === customer.phone;
                  return (
                    <button
                      key={customer.phone}
                      type="button"
                      onClick={() =>
                        setSelectedPhone(isSelected ? null : customer.phone)
                      }
                      className={`w-full rounded-lg border p-3 text-left transition ${
                        isSelected
                          ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-extrabold uppercase">
                            {customer.name}
                          </div>
                          <div
                            className={`mt-0.5 flex items-center gap-1 font-mono text-xs ${
                              isSelected ? 'text-slate-300' : 'text-slate-500'
                            }`}
                          >
                            <Phone className="h-3 w-3" />
                            {customer.phone}
                          </div>
                        </div>
                        <div className="text-right">
                          <span
                            className={`inline-block rounded px-2 py-0.5 text-[11px] font-bold ${
                              isSelected
                                ? 'bg-slate-800 text-slate-200'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {visits} {visits === 1 ? 'bill' : 'bills'}
                          </span>
                        </div>
                      </div>

                      <div
                        className={`mt-2 flex items-center justify-between border-t pt-2 text-xs ${
                          isSelected ? 'border-slate-700' : 'border-slate-100'
                        }`}
                      >
                        <span>Spend: ₹{formatMoney(lifetimeSpend)}</span>
                        {pendingBalance > 0 ? (
                          <span
                            className={`font-bold ${
                              isSelected ? 'text-amber-300' : 'text-amber-700'
                            }`}
                          >
                            Due: ₹{formatMoney(pendingBalance)}
                          </span>
                        ) : (
                          <span
                            className={`font-semibold ${
                              isSelected ? 'text-emerald-300' : 'text-emerald-700'
                            }`}
                          >
                            Settled
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: SELECTED CUSTOMER PROFILE + BILL HISTORY */}
        <div className="space-y-4 lg:col-span-8">
          {selectedCustomerProfile && (
            <div className="rounded-xl border border-slate-300 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-full bg-slate-900 text-white">
                    <User className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-extrabold uppercase text-slate-900">
                      {selectedCustomerProfile.customer.name}
                    </h3>
                    <p className="font-mono text-sm font-semibold text-slate-600">
                      {selectedCustomerProfile.customer.phone}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2">
                    <span className="block text-[10px] font-bold uppercase text-slate-500">
                      Total Visits
                    </span>
                    <span className="text-base font-black text-slate-900">
                      {selectedCustomerProfile.visits}
                    </span>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2">
                    <span className="block text-[10px] font-bold uppercase text-slate-500">
                      Lifetime Spend
                    </span>
                    <span className="text-base font-black text-slate-900">
                      ₹{formatMoney(selectedCustomerProfile.lifetimeSpend)}
                    </span>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2">
                    <span className="block text-[10px] font-bold uppercase text-amber-800">
                      Pending Balance
                    </span>
                    <span className="text-base font-black text-amber-950">
                      ₹{formatMoney(selectedCustomerProfile.pendingBalance)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bills List */}
          <div className="space-y-3">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-extrabold uppercase tracking-wide text-slate-700">
                {selectedCustomerProfile
                  ? `Bills for ${selectedCustomerProfile.customer.name}`
                  : 'All Bills'}{' '}
                ({filteredBills.length})
              </h3>
            </div>

            {filteredBills.length === 0 ? (
              <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
                No bills match the current search or filter.
              </div>
            ) : (
              filteredBills.map((bill) => (
                <div
                  key={bill.bill_no}
                  className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300"
                >
                  <div className="flex flex-col gap-3 border-b border-slate-100 pb-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="rounded-lg bg-slate-900 px-2.5 py-1 font-mono text-xs font-black text-white">
                        #{formatBillNo(bill.bill_no)}
                      </span>
                      <div>
                        <span className="text-sm font-extrabold uppercase text-slate-900">
                          {bill.customer_name}
                        </span>
                        <span className="ml-2 font-mono text-xs font-semibold text-slate-500">
                          {bill.customer_phone}
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-md border px-2.5 py-1 text-xs font-bold ${
                          STATUS_BADGE_STYLES[bill.status]
                        }`}
                      >
                        {bill.status}
                      </span>

                      <select
                        value={bill.status}
                        disabled={busyBillNo === bill.bill_no}
                        onChange={(e) =>
                          handleStatusChange(
                            bill.bill_no,
                            e.target.value as OrderStatus
                          )
                        }
                        aria-label={`Update status for bill ${bill.bill_no}`}
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-800"
                      >
                        {ORDER_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {/* Dates & Items Summary */}
                  <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-12">
                    <div className="sm:col-span-7">
                      <div className="mb-1.5 flex flex-wrap gap-4 text-xs text-slate-600">
                        <span>
                          <strong>Booking:</strong>{' '}
                          {formatDateDDMMYYYY(bill.booking_date)}
                        </span>
                        <span>
                          <strong>Due:</strong>{' '}
                          {formatDateDDMMYYYY(bill.due_date)}
                        </span>
                        <span>
                          <strong>Pieces:</strong> {bill.total_qty}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {bill.items.map((item, idx) => (
                          <span
                            key={item.id || idx}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-800"
                          >
                            {item.qty}× {item.clothName}{' '}
                            <span className="font-extrabold text-slate-900">
                              [{item.serviceCode}]
                            </span>
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Financials & Actions */}
                    <div className="flex flex-col justify-between gap-2 sm:col-span-5 sm:items-end">
                      <div className="flex flex-wrap gap-3 text-xs sm:justify-end">
                        <span>
                          Net:{' '}
                          <strong className="text-slate-900">
                            ₹{formatMoney(bill.net_amount)}
                          </strong>
                        </span>
                        <span>
                          Adv:{' '}
                          <strong className="text-slate-700">
                            ₹{formatMoney(bill.advance)}
                          </strong>
                        </span>
                        <span>
                          Bal:{' '}
                          <strong
                            className={
                              bill.balance > 0
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                            }
                          >
                            ₹{formatMoney(bill.balance)}
                          </strong>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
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
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#14532d] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#114224]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          Send WhatsApp
                        </button>

                        {bill.whatsapp_sent ? (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 border border-emerald-200">
                            WhatsApp Sent ✓
                          </span>
                        ) : (
                          bill.pdf_url && (
                            <button
                              type="button"
                              disabled={busyBillNo === bill.bill_no}
                              onClick={() => handleRetryWhatsApp(bill)}
                              className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-xs font-bold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              Retry WhatsApp Send
                            </button>
                          )
                        )}

                        {bill.balance > 0 ? (
                          <button
                            type="button"
                            disabled={busyBillNo === bill.bill_no}
                            onClick={() => handleSettleBalance(bill.bill_no)}
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
                          >
                            <IndianRupee className="h-3.5 w-3.5" />
                            Settle Balance
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Paid
                          </span>
                        )}

                        <button
                          type="button"
                          disabled={busyBillNo === bill.bill_no}
                          onClick={() => handleDownloadPdf(bill)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                        >
                          <FileDown className="h-3.5 w-3.5" />
                          Download A6 PDF
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

