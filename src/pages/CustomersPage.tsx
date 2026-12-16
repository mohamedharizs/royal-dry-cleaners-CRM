import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Edit3,
  Eye,
  FileSearch,
  Phone,
  Plus,
  RefreshCw,
  Search,
  User,
  X,
} from 'lucide-react';
import { ORDER_STATUSES } from '../constants';
import {
  fetchAllBills,
  fetchAllCustomers,
  fetchBillByNo,
  updateBillStatus,
} from '../lib/dataService';
import type { Bill, Customer, OrderStatus } from '../types';
import {
  formatBillNo,
  formatDateDDMMYYYY,
  formatMoney,
  sanitizePhone,
} from '../utils/format';
import { NewBillPage } from './NewBillPage';

type PageMode = 'search-customer' | 'edit-bill';

const STATUS_BADGE_STYLES: Record<OrderStatus, string> = {
  Received:
    'bg-slate-100 text-slate-800 border-slate-300 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
  Processing:
    'bg-sky-50 text-sky-800 border-sky-300 dark:bg-sky-500/15 dark:text-[#7DD3FC] dark:border-sky-400/25',
  Ready:
    'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-400/15 dark:text-[#FDE047] dark:border-amber-300/25',
  Delivered:
    'bg-emerald-50 text-emerald-800 border-emerald-300 dark:bg-emerald-500/15 dark:text-[#86EFAC] dark:border-emerald-400/25',
};

interface CustomersPageProps {
  refreshTrigger?: number;
  onNewBillForCustomer?: (customer: { phone: string; name: string }) => void;
  onEditBill?: (bill: Bill) => void;
  onPreviewBill?: (billNo: number) => void;
  onBillUpdated?: () => void;
}

export const CustomersPage: React.FC<CustomersPageProps> = ({
  refreshTrigger = 0,
  onNewBillForCustomer,
  onEditBill,
  onPreviewBill,
  onBillUpdated,
}) => {
  const [mode, setMode] = useState<PageMode>('search-customer');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  // Option 1: Search Customer by Mobile Number
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [showSuggestions, setShowSuggestions] = useState<boolean>(false);
  const [highlightIdx, setHighlightIdx] = useState<number>(-1);
  const [selectedPhone, setSelectedPhone] = useState<string | null>(null);
  const [searchMessage, setSearchMessage] = useState<string>('');
  const [busyBillNo, setBusyBillNo] = useState<number | null>(null);
  const phoneSearchRef = useRef<HTMLInputElement>(null);

  // Option 2: Edit Bill by Bill Number
  const [billNoInput, setBillNoInput] = useState<string>('');
  const [loadingBill, setLoadingBill] = useState<boolean>(false);
  const [billLookupError, setBillLookupError] = useState<string>('');
  const [loadedEditBill, setLoadedEditBill] = useState<Bill | null>(null);
  const billNoRef = useRef<HTMLInputElement>(null);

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

  // Auto-focus active mode input
  useEffect(() => {
    if (mode === 'search-customer') {
      setTimeout(() => phoneSearchRef.current?.focus(), 0);
    } else {
      setTimeout(() => billNoRef.current?.focus(), 0);
    }
  }, [mode]);

  // Build customer index from customers + bills
  const customerIndex = useMemo(() => {
    const map = new Map<
      string,
      {
        customer: Customer;
        totalOrders: number;
        totalSpent: number;
        pendingBalance: number;
      }
    >();

    for (const c of customers) {
      map.set(c.phone, {
        customer: c,
        totalOrders: 0,
        totalSpent: 0,
        pendingBalance: 0,
      });
    }

    for (const b of bills) {
      const existing = map.get(b.customer_phone);
      if (existing) {
        existing.totalOrders += 1;
        existing.totalSpent += b.net_amount;
        existing.pendingBalance += b.balance;
      } else {
        map.set(b.customer_phone, {
          customer: {
            id: b.customer_id || b.customer_phone,
            phone: b.customer_phone,
            name: b.customer_name,
            created_at: b.created_at,
          },
          totalOrders: 1,
          totalSpent: b.net_amount,
          pendingBalance: b.balance,
        });
      }
    }

    return Array.from(map.values());
  }, [customers, bills]);

  const phoneSuggestions = useMemo(() => {
    const raw = phoneInput.trim().toLowerCase();
    if (!raw) return [];
    const digits = sanitizePhone(phoneInput);
    return customerIndex
      .filter(
        (entry) =>
          entry.customer.name.toLowerCase().includes(raw) ||
          (digits.length > 0 && entry.customer.phone.includes(digits))
      )
      .slice(0, 10);
  }, [customerIndex, phoneInput]);

  const selectedCustomerSummary = useMemo(() => {
    if (!selectedPhone) return null;
    return (
      customerIndex.find((entry) => entry.customer.phone === selectedPhone) ||
      null
    );
  }, [customerIndex, selectedPhone]);

  const customerBills = useMemo(() => {
    if (!selectedPhone) return [];
    return bills
      .filter((b) => b.customer_phone === selectedPhone)
      .sort((a, b) => b.bill_no - a.bill_no);
  }, [bills, selectedPhone]);

  const selectCustomerByPhone = (phone: string) => {
    setPhoneInput(phone);
    setSelectedPhone(phone);
    setShowSuggestions(false);
    setHighlightIdx(-1);
    setSearchMessage('');
  };

  const handlePhoneSearchSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const raw = phoneInput.trim().toLowerCase();
    const digits = sanitizePhone(phoneInput);
    if (!raw) {
      setSelectedPhone(null);
      setSearchMessage('Enter a customer name or mobile number to search.');
      return;
    }

    const exact = customerIndex.find(
      (entry) =>
        (digits.length > 0 && entry.customer.phone === digits) ||
        entry.customer.name.toLowerCase() === raw
    );
    if (exact) {
      selectCustomerByPhone(exact.customer.phone);
      return;
    }

    if (phoneSuggestions.length === 1) {
      selectCustomerByPhone(phoneSuggestions[0].customer.phone);
      return;
    }

    if (phoneSuggestions.length > 1) {
      setSelectedPhone(null);
      setShowSuggestions(true);
      setSearchMessage('');
      return;
    }

    setSelectedPhone(null);
    setShowSuggestions(false);
    setSearchMessage(`No customer found matching "${phoneInput.trim()}".`);
  };

  const handleStatusChange = async (billNo: number, newStatus: OrderStatus) => {
    setBusyBillNo(billNo);
    try {
      const updated = await updateBillStatus(billNo, newStatus);
      if (updated) {
        setBills((prev) =>
          prev.map((b) => (b.bill_no === billNo ? updated : b))
        );
        onBillUpdated?.();
      }
    } finally {
      setBusyBillNo(null);
    }
  };

  const handleBillNoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
    setBillNoInput(digitsOnly);
    setBillLookupError('');
  };

  const handleBillNoBlur = () => {
    const num = Number(billNoInput);
    if (billNoInput && Number.isFinite(num) && num > 0) {
      setBillNoInput(formatBillNo(num));
    }
  };

  const handleLoadBill = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const num = Number(billNoInput);
    if (!billNoInput || !Number.isFinite(num) || num <= 0) {
      setBillLookupError('Please enter a valid Bill No (e.g. 1 or 000001).');
      billNoRef.current?.focus();
      return;
    }

    const padded = formatBillNo(num);
    setBillNoInput(padded);
    setBillLookupError('');
    setLoadingBill(true);

    try {
      const found = await fetchBillByNo(num);
      if (!found) {
        setLoadedEditBill(null);
        setBillLookupError(
          `Bill #${padded} was not found in Supabase or local cache.`
        );
        return;
      }
      setLoadedEditBill(found);
    } finally {
      setLoadingBill(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] px-3 py-4 sm:px-6">
      {/* Top Mode Switcher */}
      <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => setMode('search-customer')}
          className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
            mode === 'search-customer'
              ? 'border-[#16A34A] bg-[#ECFDF5] shadow-sm dark:border-emerald-400/40 dark:bg-emerald-500/15'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.07] dark:bg-[#17181C] dark:hover:bg-white/[0.03]'
          }`}
        >
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              mode === 'search-customer'
                ? 'bg-[#16A34A] text-white'
                : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-[#9CA3AF]'
            }`}
          >
            <Phone className="h-5 w-5" />
          </div>
          <div>
            <div
              className={`text-sm font-extrabold ${
                mode === 'search-customer'
                  ? 'text-[#14532D] dark:text-[#86EFAC]'
                  : 'text-slate-900 dark:text-[#F9FAFB]'
              }`}
            >
              Option 1: Search Customer by Name or Mobile
            </div>
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
              Filter by customer name or mobile number to view summary &amp; bills
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setMode('edit-bill')}
          className={`flex items-center gap-3.5 rounded-2xl border p-4 text-left transition ${
            mode === 'edit-bill'
              ? 'border-[#16A34A] bg-[#ECFDF5] shadow-sm dark:border-emerald-400/40 dark:bg-emerald-500/15'
              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 dark:border-white/[0.07] dark:bg-[#17181C] dark:hover:bg-white/[0.03]'
          }`}
        >
          <div
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              mode === 'edit-bill'
                ? 'bg-[#16A34A] text-white'
                : 'bg-slate-100 text-slate-600 dark:bg-white/10 dark:text-[#9CA3AF]'
            }`}
          >
            <FileSearch className="h-5 w-5" />
          </div>
          <div>
            <div
              className={`text-sm font-extrabold ${
                mode === 'edit-bill'
                  ? 'text-[#14532D] dark:text-[#86EFAC]'
                  : 'text-slate-900 dark:text-[#F9FAFB]'
              }`}
            >
              Option 2: Edit Bill by Bill Number
            </div>
            <p className="text-xs text-slate-500 dark:text-[#9CA3AF]">
              Load any bill by Bill No (e.g. 000001) and edit all details
            </p>
          </div>
        </button>
      </div>

      {/* OPTION 1: SEARCH CUSTOMER BY MOBILE NUMBER */}
      {mode === 'search-customer' && (
        <div className="space-y-5">
          {/* Search Card */}
          <div className="bento-card p-4 sm:p-5">
            <form
              onSubmit={handlePhoneSearchSubmit}
              className="flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={phoneSearchRef}
                  type="text"
                  value={phoneInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    const digits = sanitizePhone(val);
                    setPhoneInput(val);
                    setSearchMessage('');
                    setShowSuggestions(val.trim().length > 0);
                    setHighlightIdx(-1);
                    if (digits.length === 10 && val.trim() === digits) {
                      const exact = customerIndex.find(
                        (entry) => entry.customer.phone === digits
                      );
                      if (exact) {
                        selectCustomerByPhone(exact.customer.phone);
                      }
                    } else if (val.trim().length === 0) {
                      setSelectedPhone(null);
                    }
                  }}
                  onFocus={() => {
                    if (phoneInput.length > 0) setShowSuggestions(true);
                  }}
                  onBlur={() => {
                    setTimeout(() => setShowSuggestions(false), 150);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowDown' && phoneSuggestions.length > 0) {
                      e.preventDefault();
                      setShowSuggestions(true);
                      setHighlightIdx((prev) =>
                        prev < phoneSuggestions.length - 1 ? prev + 1 : 0
                      );
                      return;
                    }
                    if (e.key === 'ArrowUp' && phoneSuggestions.length > 0) {
                      e.preventDefault();
                      setShowSuggestions(true);
                      setHighlightIdx((prev) =>
                        prev > 0 ? prev - 1 : phoneSuggestions.length - 1
                      );
                      return;
                    }
                    if (e.key === 'Escape') {
                      setShowSuggestions(false);
                      setHighlightIdx(-1);
                      return;
                    }
                    if (
                      e.key === 'Enter' &&
                      showSuggestions &&
                      highlightIdx >= 0 &&
                      phoneSuggestions[highlightIdx]
                    ) {
                      e.preventDefault();
                      selectCustomerByPhone(
                        phoneSuggestions[highlightIdx].customer.phone
                      );
                    }
                  }}
                  placeholder="Search by Customer Name or 10-digit Mobile Number..."
                  className="pos-input w-full py-2.5 pl-10 pr-10 text-sm font-semibold"
                />
                {phoneInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhoneInput('');
                      setSelectedPhone(null);
                      setSearchMessage('');
                      setShowSuggestions(false);
                      phoneSearchRef.current?.focus();
                    }}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}

                {/* Live Type-Ahead Suggestions */}
                {showSuggestions && phoneSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg dark:border-white/10 dark:bg-[#17181C]">
                    {phoneSuggestions.map((entry, idx) => (
                      <button
                        key={entry.customer.phone}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          selectCustomerByPhone(entry.customer.phone);
                        }}
                        className={`flex w-full items-center justify-between border-b border-slate-100 px-3.5 py-2.5 text-left text-xs last:border-b-0 dark:border-white/[0.06] ${
                          idx === highlightIdx
                            ? 'bg-[#ECFDF5] text-[#14532D] dark:bg-emerald-500/20 dark:text-[#86EFAC]'
                            : 'hover:bg-slate-50 dark:hover:bg-white/5'
                        }`}
                      >
                        <div>
                          <span className="font-mono font-bold text-slate-900 dark:text-[#F9FAFB]">
                            {entry.customer.phone}
                          </span>
                          <span className="ml-2 font-bold uppercase text-slate-700 dark:text-[#9CA3AF]">
                            {entry.customer.name}
                          </span>
                        </div>
                        <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-white/10 dark:text-[#9CA3AF]">
                          {entry.totalOrders}{' '}
                          {entry.totalOrders === 1 ? 'bill' : 'bills'}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-1.5 rounded-[6px] bg-[#16A34A] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#15803D]"
                >
                  <Search className="h-3.5 w-3.5" />
                  Search
                </button>
                <button
                  type="button"
                  onClick={loadData}
                  className="bento-elevated inline-flex items-center gap-1 rounded-lg px-3 py-2.5 text-xs font-bold hover:opacity-90"
                  title="Refresh"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                  />
                  Refresh
                </button>
              </div>
            </form>

            {searchMessage && (
              <p className="mt-3 text-xs font-semibold text-amber-700">
                {searchMessage}
              </p>
            )}
          </div>

          {/* Empty Prompt (No Full List Rendered by Default) */}
          {!selectedCustomerSummary && !searchMessage && (
            <div className="bento-card border-dashed p-10 text-center">
              <Phone className="mx-auto mb-2.5 h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-bold text-slate-700 dark:text-[#F9FAFB]">
                Search a customer by name or mobile number
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                Type a name or digits above to see live suggestions or press Enter to view
                all previous bills for that customer.
              </p>
            </div>
          )}

          {/* Customer Summary Header + Bills Table */}
          {selectedCustomerSummary && (
            <>
              <div className="bento-card p-4 sm:p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="flex items-center gap-3.5">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#16A34A] text-white">
                      <User className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="text-lg font-extrabold uppercase text-slate-900 dark:text-[#F9FAFB]">
                        {selectedCustomerSummary.customer.name}
                      </h3>
                      <p className="font-mono text-sm font-semibold text-slate-600 dark:text-[#9CA3AF]">
                        {selectedCustomerSummary.customer.phone}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-white/10 dark:bg-[#0D0E11]">
                      <span className="block text-[10px] font-bold uppercase text-slate-500 dark:text-[#9CA3AF]">
                        Total Orders
                      </span>
                      <span className="font-mono text-base font-black text-slate-900 dark:text-[#F9FAFB]">
                        {selectedCustomerSummary.totalOrders}
                      </span>
                    </div>
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 dark:border-white/10 dark:bg-[#0D0E11]">
                      <span className="block text-[10px] font-bold uppercase text-slate-500 dark:text-[#9CA3AF]">
                        Total Spent
                      </span>
                      <span className="font-mono text-base font-black text-slate-900 dark:text-[#F9FAFB]">
                        ₹{formatMoney(selectedCustomerSummary.totalSpent)}
                      </span>
                    </div>
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 dark:border-amber-300/25 dark:bg-amber-400/15">
                      <span className="block text-[10px] font-bold uppercase text-amber-800 dark:text-[#FDE047]">
                        Pending Balance
                      </span>
                      <span className="font-mono text-base font-black text-amber-950 dark:text-[#FDE047]">
                        ₹{formatMoney(selectedCustomerSummary.pendingBalance)}
                      </span>
                    </div>
                    {onNewBillForCustomer && (
                      <button
                        type="button"
                        onClick={() =>
                          onNewBillForCustomer({
                            phone: selectedCustomerSummary.customer.phone,
                            name: selectedCustomerSummary.customer.name,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#16A34A] px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-[#15803D]"
                      >
                        <Plus className="h-4 w-4" />
                        New Bill for Customer
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Customer's Previous Bills Table */}
              <div className="bento-card overflow-hidden">
                <div className="border-b border-slate-200 bg-slate-50 px-4 py-3 dark:border-white/[0.07] dark:bg-[#0D0E11]">
                  <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#F9FAFB]">
                    Previous Bills ({customerBills.length})
                  </h4>
                </div>

                {customerBills.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-[#9CA3AF]">
                    No bills recorded for this customer yet.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] border-collapse text-left text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase text-slate-500 dark:border-white/[0.07] dark:bg-[#0D0E11] dark:text-[#9CA3AF]">
                          <th className="px-4 py-3">Bill No</th>
                          <th className="px-4 py-3">Booking Date</th>
                          <th className="px-4 py-3">Due Date</th>
                          <th className="px-4 py-3">Items Summary</th>
                          <th className="px-4 py-3 text-right">Net Amount</th>
                          <th className="px-4 py-3 text-right">Paid</th>
                          <th className="px-4 py-3 text-right">Balance Due</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
                        {customerBills.map((bill) => (
                          <tr
                            key={bill.bill_no}
                            className="hover:bg-slate-50/80 dark:hover:bg-white/[0.03]"
                          >
                            <td className="px-4 py-3 font-mono font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                              #{formatBillNo(bill.bill_no)}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-[#9CA3AF]">
                              {formatDateDDMMYYYY(bill.booking_date)}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-[#9CA3AF]">
                              {formatDateDDMMYYYY(bill.due_date)}
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex max-w-xs flex-wrap gap-1">
                                {bill.items.map((item, idx) => (
                                  <span
                                    key={item.id || idx}
                                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#9CA3AF]"
                                  >
                                    {item.qty}× {item.clothName} [{item.serviceCode}]
                                  </span>
                                ))}
                              </div>
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-bold text-slate-900 dark:text-[#F9FAFB]">
                              ₹{formatMoney(bill.net_amount)}
                            </td>
                            <td className="px-4 py-3 text-right font-mono font-semibold text-slate-700 dark:text-[#9CA3AF]">
                              ₹{formatMoney(bill.advance)}
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono font-bold ${
                                bill.balance > 0
                                  ? 'text-amber-700 dark:text-[#FCA5A5]'
                                  : 'text-emerald-700 dark:text-[#86EFAC]'
                              }`}
                            >
                              ₹{formatMoney(bill.balance)}
                            </td>
                            <td className="px-4 py-3">
                              <select
                                value={bill.status}
                                disabled={busyBillNo === bill.bill_no}
                                onChange={(e) =>
                                  handleStatusChange(
                                    bill.bill_no,
                                    e.target.value as OrderStatus
                                  )
                                }
                                aria-label={`Status for bill ${bill.bill_no}`}
                                className={`rounded-md border px-2 py-1 text-[11px] font-bold ${
                                  STATUS_BADGE_STYLES[bill.status]
                                }`}
                              >
                                {ORDER_STATUSES.map((st) => (
                                  <option key={st} value={st}>
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (onEditBill) {
                                      onEditBill(bill);
                                    } else {
                                      setBillNoInput(formatBillNo(bill.bill_no));
                                      setLoadedEditBill(bill);
                                      setMode('edit-bill');
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 rounded-[6px] border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] font-bold text-amber-900 hover:bg-amber-100"
                                >
                                  <Edit3 className="h-3 w-3" />
                                  Edit Bill
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onPreviewBill?.(bill.bill_no)}
                                  className="bento-elevated inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold hover:opacity-90"
                                >
                                  <Eye className="h-3 w-3" />
                                  Preview / Print
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* OPTION 2: EDIT BILL BY BILL NUMBER */}
      {mode === 'edit-bill' && (
        <div className="space-y-4">
          <div className="bento-card p-4 sm:p-5">
            <form
              onSubmit={handleLoadBill}
              className="flex flex-col gap-3 sm:flex-row sm:items-center"
            >
              <div className="flex-1">
                <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-[#F9FAFB]">
                  Bill No (accepts 1 or 000001)
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-slate-400">
                      #
                    </span>
                    <input
                      ref={billNoRef}
                      type="text"
                      inputMode="numeric"
                      value={billNoInput}
                      onChange={handleBillNoChange}
                      onBlur={handleBillNoBlur}
                      placeholder="000001"
                      className="pos-input w-full border py-2.5 pl-8 pr-4 font-mono text-sm font-bold"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loadingBill}
                    className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#16A34A] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#15803D] disabled:opacity-50"
                  >
                    <FileSearch className="h-3.5 w-3.5" />
                    {loadingBill ? 'Loading...' : 'Load Bill'}
                  </button>
                </div>
              </div>
            </form>

            {billLookupError && (
              <p className="mt-3 text-xs font-semibold text-rose-700">
                {billLookupError}
              </p>
            )}
          </div>

          {!loadedEditBill ? (
            <div className="bento-card border-dashed p-10 text-center">
              <FileSearch className="mx-auto mb-2.5 h-8 w-8 text-slate-300 dark:text-slate-600" />
              <p className="text-sm font-bold text-slate-700 dark:text-[#F9FAFB]">
                Enter a Bill Number to load and edit
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-[#9CA3AF]">
                Works both online with Supabase and offline with local cache.
              </p>
            </div>
          ) : (
            <div className="-mx-4 sm:-mx-6">
              <NewBillPage
                editBill={loadedEditBill}
                onCancelEdit={() => setLoadedEditBill(null)}
                onPreviewBill={onPreviewBill}
                onBillSaved={() => {
                  loadData();
                  onBillUpdated?.();
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
};
