import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileDown,
  Flame,
  IndianRupee,
  Package,
  RefreshCw,
  Shirt,
  ShoppingBag,
  Sparkles,
  Users,
} from 'lucide-react';
import { ORDER_STATUSES } from '../constants';
import { fetchAllBills, updateBillStatus } from '../lib/dataService';
import type { Bill, OrderStatus, PaymentMode, ServiceCode } from '../types';
import {
  addDaysISO,
  formatBillNo,
  formatDateDDMMYYYY,
  formatMoney,
  getTodayISO,
} from '../utils/format';
import { generateA6ReceiptPdf } from '../utils/pdfExport';

type DatePreset = 'today' | 'week' | 'month' | 'last30' | 'all' | 'custom';

const STATUS_COLORS: Record<OrderStatus, string> = {
  Received: 'bg-slate-100 text-slate-700 border-slate-200',
  Processing: 'bg-blue-50 text-blue-700 border-blue-200',
  Ready: 'bg-amber-50 text-amber-700 border-amber-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

const OTHER_SERVICES: { code: ServiceCode; label: string }[] = [
  { code: 'WSG', label: 'Wash & Steam [WSG]' },
  { code: 'DRN', label: 'Darning [DRN]' },
  { code: 'DYE', label: 'Dyeing [DYE]' },
  { code: 'RP', label: 'Roll Press [RP]' },
  { code: 'STRC', label: 'Starch [STRC]' },
];

function getMonthBoundsISO(isoToday: string): { from: string; to: string; label: string } {
  const [y, m] = isoToday.split('-').map(Number);
  const firstDay = `${y}-${String(m).padStart(2, '0')}-01`;
  const lastDate = new Date(y, m, 0);
  const lastDay = `${y}-${String(m).padStart(2, '0')}-${String(
    lastDate.getDate()
  ).padStart(2, '0')}`;
  const monthName = lastDate.toLocaleString('en-US', { month: 'short' });
  return {
    from: firstDay,
    to: lastDay,
    label: `This Month (01 ${monthName} – ${String(lastDate.getDate()).padStart(
      2,
      '0'
    )} ${monthName} ${y})`,
  };
}

function getWeekStartISO(isoToday: string): string {
  const [y, m, d] = isoToday.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayOfWeek = dt.getDay(); // 0=Sun, 1=Mon
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dt.setDate(dt.getDate() + diffToMon);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

interface DashboardPageProps {
  refreshTrigger?: number;
  onBillUpdated?: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  refreshTrigger = 0,
  onBillUpdated,
}) => {
  const today = getTodayISO();
  const monthBounds = useMemo(() => getMonthBoundsISO(today), [today]);

  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);

  const [preset, setPreset] = useState<DatePreset>('month');
  const [fromDate, setFromDate] = useState<string>(monthBounds.from);
  const [toDate, setToDate] = useState<string>(monthBounds.to);
  const [statusFilter, setStatusFilter] = useState<OrderStatus | null>(null);
  const [busyBillNo, setBusyBillNo] = useState<number | null>(null);

  const loadBills = useCallback(async () => {
    setLoading(true);
    try {
      const data = await fetchAllBills();
      setBills(data);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadBills();
  }, [loadBills, refreshTrigger]);

  const applyPreset = (next: Exclude<DatePreset, 'custom'>) => {
    setPreset(next);
    if (next === 'today') {
      setFromDate(today);
      setToDate(today);
    } else if (next === 'week') {
      setFromDate(getWeekStartISO(today));
      setToDate(today);
    } else if (next === 'month') {
      setFromDate(monthBounds.from);
      setToDate(monthBounds.to);
    } else if (next === 'last30') {
      setFromDate(addDaysISO(today, -29));
      setToDate(today);
    } else {
      setFromDate('');
      setToDate('');
    }
  };

  const filteredBills = useMemo(() => {
    if (preset === 'all' || (!fromDate && !toDate)) return bills;
    return bills.filter((b) => {
      if (fromDate && b.booking_date < fromDate) return false;
      if (toDate && b.booking_date > toDate) return false;
      return true;
    });
  }, [bills, preset, fromDate, toDate]);

  const displayedBills = useMemo(() => {
    if (!statusFilter) return filteredBills;
    return filteredBills.filter((b) => b.status === statusFilter);
  }, [filteredBills, statusFilter]);

  const handleCycleStatus = async (bill: Bill) => {
    const idx = ORDER_STATUSES.indexOf(bill.status);
    const nextStatus = ORDER_STATUSES[(idx + 1) % ORDER_STATUSES.length];
    setBusyBillNo(bill.bill_no);
    try {
      const updated = await updateBillStatus(bill.bill_no, nextStatus);
      if (updated) {
        setBills((prev) =>
          prev.map((b) => (b.bill_no === bill.bill_no ? updated : b))
        );
        onBillUpdated?.();
      }
    } finally {
      setBusyBillNo(null);
    }
  };

  // Urgent due today / overdue deliveries across all active (non-delivered) bills
  const urgentDeliveries = useMemo(() => {
    const urgent = bills
      .filter((b) => b.status !== 'Delivered' && b.due_date <= today)
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
    const overdueCount = urgent.filter((b) => b.due_date < today).length;
    const dueTodayCount = urgent.filter((b) => b.due_date === today).length;
    return { list: urgent, overdueCount, dueTodayCount };
  }, [bills, today]);

  const analytics = useMemo(() => {
    let totalRevenue = 0;
    let totalCollected = 0;
    let totalPendingBalance = 0;
    let pendingBillsCount = 0;
    let totalPieces = 0;

    const paymentSplit: Record<PaymentMode, number> = {
      Cash: 0,
      UPI: 0,
      Card: 0,
    };

    const statusCounts: Record<OrderStatus, number> = {
      Received: 0,
      Processing: 0,
      Ready: 0,
      Delivered: 0,
    };

    const serviceStats: Record<ServiceCode, { qty: number; amount: number }> = {
      DC: { qty: 0, amount: 0 },
      IRN: { qty: 0, amount: 0 },
      WSG: { qty: 0, amount: 0 },
      DRN: { qty: 0, amount: 0 },
      DYE: { qty: 0, amount: 0 },
      RP: { qty: 0, amount: 0 },
      STRC: { qty: 0, amount: 0 },
    };

    const garmentMap = new Map<string, { qty: number; amount: number }>();
    const customerMap = new Map<
      string,
      { name: string; phone: string; orders: number; revenue: number }
    >();

    let parsedItemPieces = 0;

    for (const b of filteredBills) {
      const effectiveCollected =
        b.status === 'Delivered' ? b.net_amount : b.advance;
      const effectiveBalance = b.status === 'Delivered' ? 0 : b.balance;

      totalRevenue += b.net_amount;
      totalCollected += effectiveCollected;
      totalPendingBalance += effectiveBalance;
      if (effectiveBalance > 0) pendingBillsCount += 1;
      totalPieces += b.total_qty;

      const mode: PaymentMode = b.payment_mode || 'Cash';
      paymentSplit[mode] = (paymentSplit[mode] || 0) + effectiveCollected;

      statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;

      const existingCust = customerMap.get(b.customer_phone);
      if (existingCust) {
        existingCust.orders += 1;
        existingCust.revenue += b.net_amount;
      } else {
        customerMap.set(b.customer_phone, {
          name: b.customer_name,
          phone: b.customer_phone,
          orders: 1,
          revenue: b.net_amount,
        });
      }

      for (const item of b.items) {
        const qty = Number(item.qty || 0);
        const amt = Number(item.amount || 0);
        parsedItemPieces += qty;

        if (serviceStats[item.serviceCode]) {
          serviceStats[item.serviceCode].qty += qty;
          serviceStats[item.serviceCode].amount += amt;
        }

        const clothKey = (item.clothName || 'OTHER').trim().toUpperCase();
        const prevGarment = garmentMap.get(clothKey);
        if (prevGarment) {
          prevGarment.qty += qty;
          prevGarment.amount += amt;
        } else {
          garmentMap.set(clothKey, { qty, amount: amt });
        }
      }
    }

    const avgOrderValue =
      filteredBills.length > 0 ? totalRevenue / filteredBills.length : 0;

    const shareDenominator = parsedItemPieces > 0 ? parsedItemPieces : totalPieces;
    const dcShare =
      shareDenominator > 0
        ? Math.round((serviceStats.DC.qty / shareDenominator) * 100)
        : 0;
    const irnShare =
      shareDenominator > 0
        ? Math.round((serviceStats.IRN.qty / shareDenominator) * 100)
        : 0;

    const topGarments = Array.from(garmentMap.entries())
      .map(([name, stats]) => ({ name, ...stats }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 5);

    const topCustomers = Array.from(customerMap.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return {
      billsCount: filteredBills.length,
      totalRevenue,
      totalCollected,
      totalPendingBalance,
      pendingBillsCount,
      totalPieces,
      avgOrderValue,
      paymentSplit,
      statusCounts,
      serviceStats,
      dcShare,
      irnShare,
      topGarments,
      topCustomers,
    };
  }, [filteredBills]);

  const rangeSubtitle = useMemo(() => {
    if (preset === 'all' || (!fromDate && !toDate)) {
      return `Showing all-time performance (${analytics.billsCount} ${
        analytics.billsCount === 1 ? 'bill' : 'bills'
      })`;
    }
    const fromLabel = fromDate ? formatDateDDMMYYYY(fromDate) : 'Start';
    const toLabel = toDate ? formatDateDDMMYYYY(toDate) : 'Today';
    return `Showing performance from ${fromLabel} to ${toLabel}`;
  }, [preset, fromDate, toDate, analytics.billsCount]);

  const handleDownloadCsv = () => {
    const headers = [
      'Bill No',
      'Booking Date',
      'Due Date',
      'Customer Name',
      'Customer Phone',
      'Pieces',
      'Sub Total',
      'Additional Charges',
      'Discount',
      'Net Amount',
      'Collected (Advance)',
      'Balance Due',
      'Payment Mode',
      'Status',
    ];
    const rows = filteredBills.map((b) => [
      `#${formatBillNo(b.bill_no)}`,
      formatDateDDMMYYYY(b.booking_date),
      formatDateDDMMYYYY(b.due_date),
      `"${(b.customer_name || '').replace(/"/g, '""')}"`,
      b.customer_phone,
      b.total_qty,
      b.sub_total.toFixed(2),
      b.additional_charges.toFixed(2),
      b.discount.toFixed(2),
      b.net_amount.toFixed(2),
      b.advance.toFixed(2),
      b.balance.toFixed(2),
      b.payment_mode || 'Cash',
      b.status,
    ]);

    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `RDC_Report_${fromDate || 'ALL'}_to_${toDate || 'ALL'}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      {/* Header + Interactive Date Range Filter Bar */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-extrabold text-slate-900">
              Business Analytics &amp; Operations
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500">
              <Calendar className="h-3.5 w-3.5 text-[#16A34A]" />
              {rangeSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Preset Pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Today' },
                  { id: 'week', label: 'This Week' },
                  { id: 'month', label: monthBounds.label },
                  { id: 'last30', label: 'Last 30 Days' },
                  { id: 'all', label: 'All Time' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-bold transition ${
                    preset === p.id
                      ? 'bg-[#16A34A] text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Custom From / To Pickers */}
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                aria-label="From Date"
                onChange={(e) => {
                  setPreset('custom');
                  setFromDate(e.target.value);
                }}
                className="pos-input h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
              />
              <span className="text-xs font-bold text-slate-400">to</span>
              <input
                type="date"
                value={toDate}
                aria-label="To Date"
                onChange={(e) => {
                  setPreset('custom');
                  setToDate(e.target.value);
                }}
                className="pos-input h-8 rounded-md border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={filteredBills.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-emerald-300 bg-[#ECFDF5] px-3 text-xs font-bold text-[#15803D] hover:bg-emerald-100 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Download CSV Report
            </button>

            <button
              type="button"
              onClick={loadBills}
              className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh Stats
            </button>
          </div>
        </div>
      </div>

      {/* Urgent Due Today / Overdue Deliveries Alert Strip */}
      {urgentDeliveries.list.length > 0 && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-700" />
              <div>
                <p className="text-xs font-extrabold sm:text-sm">
                  Urgent Deliveries: {urgentDeliveries.list.length} active{' '}
                  {urgentDeliveries.list.length === 1 ? 'bill' : 'bills'} due on or
                  before {formatDateDDMMYYYY(today)}
                </p>
                <p className="text-[11px] font-medium text-amber-800">
                  {urgentDeliveries.overdueCount} overdue •{' '}
                  {urgentDeliveries.dueTodayCount} due today (not yet marked
                  Delivered)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {urgentDeliveries.list.slice(0, 6).map((b) => (
                <span
                  key={b.bill_no}
                  className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 font-mono text-[11px] font-bold text-amber-900"
                >
                  #{formatBillNo(b.bill_no)} · {b.customer_name.split(' ')[0]} (
                  {formatDateDDMMYYYY(b.due_date)})
                </span>
              ))}
              {urgentDeliveries.list.length > 6 && (
                <span className="inline-flex items-center rounded-md bg-amber-200/70 px-2 py-1 text-[11px] font-bold text-amber-900">
                  +{urgentDeliveries.list.length - 6} more
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Enhanced Financial & Cash-Book Summary Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Billed Revenue
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50 text-[#16A34A]">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            ₹{formatMoney(analytics.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {analytics.billsCount}{' '}
            {analytics.billsCount === 1 ? 'bill' : 'bills'} in range
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-[#ECFDF5]/60 p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#15803D]">
              Amount Collected / Received
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-[#16A34A] text-white">
              <CheckCircle2 className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-[#14532D]">
            ₹{formatMoney(analytics.totalCollected)}
          </p>
          <div className="mt-1.5 flex flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] font-semibold text-emerald-900">
            <span>Cash: ₹{formatMoney(analytics.paymentSplit.Cash)}</span>
            <span>UPI: ₹{formatMoney(analytics.paymentSplit.UPI)}</span>
            <span>Card: ₹{formatMoney(analytics.paymentSplit.Card)}</span>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Pending Balance Due
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">
            ₹{formatMoney(analytics.totalPendingBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {analytics.pendingBillsCount} unpaid / partial{' '}
            {analytics.pendingBillsCount === 1 ? 'bill' : 'bills'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Garments &amp; Avg Order
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-blue-600">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {analytics.totalPieces} pcs
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Avg Order Value: <strong>₹{formatMoney(analytics.avgOrderValue)}</strong>
          </p>
        </div>
      </div>

      {/* Service-Wise Garment Count & Revenue Cards */}
      <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
            Service Breakdown (DC, IRN &amp; Other Services)
          </h3>
          <span className="text-[11px] font-medium text-slate-500">
            Parsed across all line items in selected date range
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* Dry Cleaning (DC) Highlight Card */}
          <div className="rounded-xl border border-emerald-200 bg-gradient-to-br from-[#ECFDF5] to-white p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#16A34A] text-white">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wide text-[#15803D]">
                    Dry Cleaning [DC]
                  </span>
                  <p className="text-[11px] text-slate-600">
                    Dry Cleaning Clothes Received
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-[#15803D]">
                {analytics.dcShare}% of pieces
              </span>
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-3xl font-black text-slate-900">
                {analytics.serviceStats.DC.qty} pcs
              </span>
              <span className="text-lg font-extrabold text-[#15803D]">
                ₹{formatMoney(analytics.serviceStats.DC.amount)}
              </span>
            </div>
          </div>

          {/* Ironing / Steam Press (IRN) Highlight Card */}
          <div className="rounded-xl border border-blue-200 bg-gradient-to-br from-blue-50/70 to-white p-4">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600 text-white">
                  <Flame className="h-5 w-5" />
                </div>
                <div>
                  <span className="text-xs font-extrabold uppercase tracking-wide text-blue-800">
                    Ironing / Steam Press [IRN]
                  </span>
                  <p className="text-[11px] text-slate-600">
                    Ironing Clothes Received
                  </p>
                </div>
              </div>
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-extrabold text-blue-800">
                {analytics.irnShare}% of pieces
              </span>
            </div>

            <div className="mt-4 flex items-baseline justify-between">
              <span className="text-3xl font-black text-slate-900">
                {analytics.serviceStats.IRN.qty} pcs
              </span>
              <span className="text-lg font-extrabold text-blue-800">
                ₹{formatMoney(analytics.serviceStats.IRN.amount)}
              </span>
            </div>
          </div>
        </div>

        {/* Other Services Breakdown Table */}
        <div className="overflow-x-auto rounded-lg border border-slate-200">
          <table className="w-full border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500">
                <th className="px-4 py-2.5">Other Service</th>
                <th className="px-4 py-2.5 text-right">Garment Count (pcs)</th>
                <th className="px-4 py-2.5 text-right">Billed Amount (₹)</th>
                <th className="px-4 py-2.5 text-right">Avg Rate / Piece (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {OTHER_SERVICES.map(({ code, label }) => {
                const st = analytics.serviceStats[code];
                const avgRate = st.qty > 0 ? st.amount / st.qty : 0;
                return (
                  <tr key={code} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-bold text-slate-800">
                      {label}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-slate-900">
                      {st.qty} pcs
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                      ₹{formatMoney(st.amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right text-slate-600">
                      ₹{formatMoney(avgRate)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Order Status Pipeline */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Order Status Pipeline (Click to filter)
          </h3>
          {statusFilter && (
            <button
              type="button"
              onClick={() => setStatusFilter(null)}
              className="text-xs font-semibold text-[#16A34A] hover:underline"
            >
              Showing: {statusFilter} • Clear Filter
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ORDER_STATUSES.map((status) => {
            const isSelected = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === status ? null : status))
                }
                className={`flex items-center justify-between rounded-lg border px-3.5 py-2.5 text-left transition ${
                  isSelected
                    ? 'border-[#16A34A] bg-[#ECFDF5] ring-2 ring-emerald-500/15'
                    : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-100/70'
                }`}
              >
                <span
                  className={`text-xs font-semibold ${
                    isSelected ? 'text-[#15803D]' : 'text-slate-700'
                  }`}
                >
                  {status}
                </span>
                <span
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-xs font-bold ${STATUS_COLORS[status]}`}
                >
                  {analytics.statusCounts[status]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Operational Insights: Top 5 Garments & Top Customers */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Shirt className="h-4 w-4 text-[#16A34A]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Top 5 Most Booked Garments
            </h3>
          </div>
          {analytics.topGarments.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No garments in this date range.
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.topGarments.map((g, idx) => (
                <div
                  key={g.name}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded bg-slate-200 text-[10px] font-extrabold text-slate-700">
                      {idx + 1}
                    </span>
                    <span className="font-bold uppercase text-slate-900">
                      {g.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="font-extrabold text-[#15803D]">
                      {g.qty} pcs
                    </span>
                    <span className="w-20 text-right font-semibold text-slate-600">
                      ₹{formatMoney(g.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5">
            <Users className="h-4 w-4 text-[#16A34A]" />
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700">
              Top Customers by Revenue
            </h3>
          </div>
          {analytics.topCustomers.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              No customer orders in this date range.
            </p>
          ) : (
            <div className="space-y-2">
              {analytics.topCustomers.map((c, idx) => (
                <div
                  key={c.phone}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-5 w-5 items-center justify-center rounded bg-emerald-100 text-[10px] font-extrabold text-[#15803D]">
                      {idx + 1}
                    </span>
                    <div>
                      <span className="font-bold uppercase text-slate-900">
                        {c.name}
                      </span>
                      <span className="ml-2 font-mono text-[11px] text-slate-500">
                        {c.phone}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-bold text-slate-700">
                      {c.orders} {c.orders === 1 ? 'bill' : 'bills'}
                    </span>
                    <span className="w-20 text-right font-extrabold text-slate-900">
                      ₹{formatMoney(c.revenue)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Filtered Bills Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#16A34A]" />
            <h3 className="text-sm font-bold text-slate-900">
              Bills in Selected Range
              {statusFilter ? ` (${statusFilter})` : ''}
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Showing latest {Math.min(15, displayedBills.length)} of{' '}
            {displayedBills.length}
          </span>
        </div>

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
                <th className="px-4 py-2.5">Status (Click to cycle)</th>
                <th className="px-4 py-2.5 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {displayedBills.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No bills found matching the current filters.
                  </td>
                </tr>
              ) : (
                displayedBills.slice(0, 15).map((bill) => (
                  <tr key={bill.bill_no} className="hover:bg-slate-50/70">
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900">
                      #{formatBillNo(bill.bill_no)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold uppercase text-slate-900">
                        {bill.customer_name}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {bill.customer_phone}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {formatDateDDMMYYYY(bill.booking_date)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {formatDateDDMMYYYY(bill.due_date)}
                    </td>
                    <td className="px-4 py-2.5 text-center font-semibold text-slate-800">
                      {bill.total_qty}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900">
                      ₹{formatMoney(bill.net_amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">
                      {bill.balance > 0 ? (
                        <span className="text-amber-700">
                          ₹{formatMoney(bill.balance)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-sans text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        disabled={busyBillNo === bill.bill_no}
                        onClick={() => handleCycleStatus(bill)}
                        title="Click to cycle status (Received → Processing → Ready → Delivered)"
                        className={`inline-block cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition hover:opacity-80 disabled:opacity-50 ${STATUS_COLORS[bill.status]}`}
                      >
                        {bill.status}
                      </button>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() =>
                          generateA6ReceiptPdf({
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
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-[6px] border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <FileDown className="h-3 w-3" /> PDF
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
