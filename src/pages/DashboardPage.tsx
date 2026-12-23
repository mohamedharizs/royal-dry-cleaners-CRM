import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileDown,
  IndianRupee,
  Package,
  PieChart,
  RefreshCw,
  Shirt,
  ShoppingBag,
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
  Received:
    'bg-slate-100 text-slate-700 border-slate-200 dark:bg-white/10 dark:text-slate-200 dark:border-white/15',
  Processing:
    'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-500/15 dark:text-[#7DD3FC] dark:border-sky-400/25',
  Ready:
    'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-400/15 dark:text-[#FDE047] dark:border-amber-300/25',
  Delivered:
    'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-[#86EFAC] dark:border-emerald-400/25',
};

const SERVICE_META: {
  code: ServiceCode;
  label: string;
  color: string;
}[] = [
  { code: 'DC', label: 'Dry Cleaning', color: '#3B82F6' },
  { code: 'IRN', label: 'Ironing', color: '#86EFAC' },
  { code: 'WSG', label: 'Wash & Steam', color: '#7DD3FC' },
  { code: 'DRN', label: 'Darning', color: '#FDE047' },
  { code: 'DYE', label: 'Dyeing', color: '#FCA5A5' },
  { code: 'RP', label: 'Roll Press', color: '#C4B5FD' },
  { code: 'STRC', label: 'Starch', color: '#FDBA74' },
];

function getMonthBoundsISO(isoToday: string): {
  from: string;
  to: string;
  label: string;
} {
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
    label: `This Month (${monthName})`,
  };
}

function getWeekStartISO(isoToday: string): string {
  const [y, m, d] = isoToday.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const dayOfWeek = dt.getDay();
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  dt.setDate(dt.getDate() + diffToMon);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

interface DashboardPageProps {
  currentUser?: string;
  refreshTrigger?: number;
  onBillUpdated?: () => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  currentUser,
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
    const base =
      preset === 'all' || (!fromDate && !toDate)
        ? bills
        : bills.filter((b) => {
            if (fromDate && b.booking_date < fromDate) return false;
            if (toDate && b.booking_date > toDate) return false;
            return true;
          });
    return [...base].sort((a, b) => b.bill_no - a.bill_no);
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

    const dailyRevenueMap = new Map<string, { revenue: number; count: number }>();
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

      const dayPrev = dailyRevenueMap.get(b.booking_date);
      if (dayPrev) {
        dayPrev.revenue += b.net_amount;
        dayPrev.count += 1;
      } else {
        dailyRevenueMap.set(b.booking_date, {
          revenue: b.net_amount,
          count: 1,
        });
      }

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

        const serviceKey = String(item.serviceCode || '')
          .trim()
          .toUpperCase() as ServiceCode;
        if (serviceStats[serviceKey]) {
          serviceStats[serviceKey].qty += qty;
          serviceStats[serviceKey].amount += amt;
        }

        const clothKey = (item.clothName || 'OTHER').trim().toUpperCase() || 'OTHER';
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

    const collectionRate =
      totalRevenue > 0 ? Math.round((totalCollected / totalRevenue) * 100) : 100;

    const chartDays = Array.from(dailyRevenueMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-8)
      .map(([date, stats]) => ({
        date,
        shortLabel: formatDateDDMMYYYY(date).slice(0, 5),
        revenue: stats.revenue,
        count: stats.count,
      }));

    const maxDayRevenue = Math.max(1, ...chartDays.map((d) => d.revenue));

    const totalServiceQty = Object.values(serviceStats).reduce(
      (s, v) => s + v.qty,
      0
    );

    const donutSegments = SERVICE_META.map((meta) => {
      const st = serviceStats[meta.code];
      const pct =
        totalServiceQty > 0 ? Math.round((st.qty / totalServiceQty) * 100) : 0;
      return {
        ...meta,
        qty: st.qty,
        amount: st.amount,
        pct,
      };
    });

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
      parsedItemPieces,
      avgOrderValue,
      collectionRate,
      paymentSplit,
      statusCounts,
      serviceStats,
      chartDays,
      maxDayRevenue,
      totalServiceQty,
      donutSegments,
      topGarments,
      topCustomers,
    };
  }, [filteredBills]);

  const rangeSubtitle = useMemo(() => {
    if (preset === 'all' || (!fromDate && !toDate)) {
      return `All-time performance (${analytics.billsCount} ${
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
      (b.status === 'Delivered' ? b.net_amount : b.advance).toFixed(2),
      (b.status === 'Delivered' ? 0 : b.balance).toFixed(2),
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

  // Compute SVG donut stroke segments
  const donutRadius = 42;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const donutArcs = useMemo(() => {
    if (analytics.totalServiceQty === 0) return [];
    let accumulated = 0;
    return analytics.donutSegments
      .filter((s) => s.qty > 0)
      .map((s) => {
        const fraction = s.qty / analytics.totalServiceQty;
        const dashLength = fraction * donutCircumference;
        const offset = -accumulated * donutCircumference;
        accumulated += fraction;
        return {
          ...s,
          dashArray: `${dashLength} ${donutCircumference}`,
          dashOffset: offset,
        };
      });
  }, [analytics.donutSegments, analytics.totalServiceQty, donutCircumference]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      {/* Greeting Header + Date Range Filter Bar */}
      <div className="bento-card p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div>
            <h2 className="text-lg font-extrabold tracking-tight text-slate-900 dark:text-[#F9FAFB]">
              Hello, {currentUser || 'Royal Dry Cleaners'}!
            </h2>
            <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-[#9CA3AF]">
              <Calendar className="h-3.5 w-3.5 text-[#3B82F6] dark:text-[#7DD3FC]" />
              {rangeSubtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
                  className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${
                    preset === p.id
                      ? 'bg-[#3B82F6] text-white shadow-sm'
                      : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#9CA3AF] dark:hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="date"
                value={fromDate}
                aria-label="From Date"
                onChange={(e) => {
                  setPreset('custom');
                  setFromDate(e.target.value);
                }}
                className="pos-input h-8 rounded-lg border px-2 text-xs font-semibold"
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
                className="pos-input h-8 rounded-lg border px-2 text-xs font-semibold"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={filteredBills.length === 0}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-emerald-300 bg-emerald-50 px-3 text-xs font-bold text-[#15803D] hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#86EFAC]"
            >
              <Download className="h-3.5 w-3.5" />
              CSV Report
            </button>

            <button
              type="button"
              onClick={loadBills}
              className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>
      </div>

      {/* Urgent Due Today / Overdue Deliveries Alert Strip */}
      {urgentDeliveries.list.length > 0 && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 dark:border-amber-400/25 dark:bg-amber-400/10 dark:text-[#FDE047]">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600 dark:text-[#FDE047]" />
              <div>
                <p className="text-xs font-extrabold sm:text-sm">
                  Urgent Deliveries: {urgentDeliveries.list.length} active{' '}
                  {urgentDeliveries.list.length === 1 ? 'bill' : 'bills'} due on or
                  before {formatDateDDMMYYYY(today)}
                </p>
                <p className="text-[11px] font-medium opacity-80">
                  {urgentDeliveries.overdueCount} overdue •{' '}
                  {urgentDeliveries.dueTodayCount} due today (not yet marked
                  Delivered)
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {urgentDeliveries.list.slice(0, 5).map((b) => (
                <span
                  key={b.bill_no}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300/70 bg-white/80 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-950 dark:border-amber-300/25 dark:bg-[#17181C] dark:text-[#FDE047]"
                >
                  #{formatBillNo(b.bill_no)} · {b.customer_name.split(' ')[0]} (
                  {formatDateDDMMYYYY(b.due_date)})
                </span>
              ))}
              {urgentDeliveries.list.length > 5 && (
                <span className="inline-flex items-center rounded-full bg-amber-200/70 px-2.5 py-0.5 text-[11px] font-bold dark:bg-amber-400/20">
                  +{urgentDeliveries.list.length - 5} more
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* BENTO ROW 1: 2x2 KPI Bento Grid (Left) + Revenue Bar Chart (Right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: 2x2 KPI Bento Grid */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
          {/* Spotlight Primary Card (Always crisp White with dark typography & royal blue badge) */}
          <div className="relative flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-[#111827] shadow-sm">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Total Billed Revenue
                </span>
                <p className="mt-2 font-mono text-3xl font-extrabold tracking-tight text-[#111827]">
                  ₹{formatMoney(analytics.totalRevenue)}
                </p>
              </div>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#3B82F6] text-white shadow-sm">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="font-medium text-slate-500">
                {analytics.billsCount}{' '}
                {analytics.billsCount === 1 ? 'bill' : 'bills'} in range
              </span>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#3B82F6]">
                Avg ₹{formatMoney(analytics.avgOrderValue)}
              </span>
            </div>
          </div>

          {/* Card 2: Amount Collected (Mint Green Accent) */}
          <div className="bento-card flex flex-col justify-between p-5">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-[#86EFAC]">
                  Amount Collected
                </span>
                <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                  ₹{formatMoney(analytics.totalCollected)}
                </p>
              </div>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-emerald-800 dark:bg-emerald-500/20 dark:text-[#86EFAC]">
                {analytics.collectionRate}%
              </span>
            </div>
            <div className="mt-4 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[11px] font-semibold text-slate-500 dark:text-[#9CA3AF]">
              <span>Cash ₹{formatMoney(analytics.paymentSplit.Cash)}</span>
              <span>UPI ₹{formatMoney(analytics.paymentSplit.UPI)}</span>
              <span>Card ₹{formatMoney(analytics.paymentSplit.Card)}</span>
            </div>
          </div>

          {/* Card 3: Pending Balance Due (Warm Amber / Coral Accent) */}
          <div className="bento-card flex flex-col justify-between p-5">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-[#FDE047]">
                  Pending Balance Due
                </span>
                <p className="mt-2 font-mono text-2xl font-extrabold text-amber-700 dark:text-[#FCA5A5]">
                  ₹{formatMoney(analytics.totalPendingBalance)}
                </p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-rose-500/20 dark:text-[#FCA5A5]">
                <Clock className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#9CA3AF]">
                Unpaid / partial bills
              </span>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-amber-900 dark:bg-amber-400/20 dark:text-[#FDE047]">
                {analytics.pendingBillsCount}{' '}
                {analytics.pendingBillsCount === 1 ? 'bill' : 'bills'}
              </span>
            </div>
          </div>

          {/* Card 4: Total Garments (Sky Blue Accent) */}
          <div className="bento-card flex flex-col justify-between p-5">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-sky-700 dark:text-[#7DD3FC]">
                  Total Garments
                </span>
                <p className="mt-2 font-mono text-2xl font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                  {analytics.totalPieces} pcs
                </p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-100 text-sky-700 dark:bg-sky-500/20 dark:text-[#7DD3FC]">
                <Package className="h-4 w-4" />
              </span>
            </div>
            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="text-slate-500 dark:text-[#9CA3AF]">
                Dry Cleaning + Ironing
              </span>
              <span className="rounded-full bg-sky-100 px-2.5 py-0.5 font-mono text-[11px] font-bold text-sky-800 dark:bg-sky-500/20 dark:text-[#7DD3FC]">
                DC {analytics.serviceStats.DC.qty} · IRN{' '}
                {analytics.serviceStats.IRN.qty}
              </span>
            </div>
          </div>
        </div>

        {/* Right: Interactive Revenue Bar Chart Card */}
        <div className="bento-card flex flex-col justify-between p-5 lg:col-span-6">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-[#3B82F6] dark:bg-blue-500/20 dark:text-[#7DD3FC]">
                <BarChart3 className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F9FAFB]">
                  Daily Revenue Trend
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                  Billed revenue across recent booking dates in range
                </p>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-700 dark:bg-white/10 dark:text-[#F9FAFB]">
              <IndianRupee className="h-3 w-3" />
              {formatMoney(analytics.totalRevenue)}
            </span>
          </div>

          {analytics.chartDays.length === 0 ? (
            <div className="flex h-44 items-center justify-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500 dark:border-white/10 dark:text-[#9CA3AF]">
              No booking data in the selected date range.
            </div>
          ) : (
            <div className="flex h-48 items-end justify-between gap-2.5 pt-6">
              {analytics.chartDays.map((d) => {
                const heightPct = Math.max(
                  8,
                  Math.round((d.revenue / analytics.maxDayRevenue) * 100)
                );
                return (
                  <div
                    key={d.date}
                    className="group flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                    title={`${formatDateDDMMYYYY(d.date)}: ₹${formatMoney(
                      d.revenue
                    )} (${d.count} ${d.count === 1 ? 'bill' : 'bills'})`}
                  >
                    <span className="font-mono text-[10px] font-bold text-slate-500 opacity-0 transition group-hover:opacity-100 dark:text-[#7DD3FC]">
                      ₹{Math.round(d.revenue)}
                    </span>
                    <div className="flex w-full flex-1 items-end justify-center">
                      <div
                        style={{ height: `${heightPct}%` }}
                        className="w-full max-w-[38px] rounded-t-lg bg-gradient-to-t from-[#3B82F6] to-[#7DD3FC] transition-all group-hover:brightness-110"
                      />
                    </div>
                    <span className="font-mono text-[10px] font-semibold text-slate-500 dark:text-[#9CA3AF]">
                      {d.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* BENTO ROW 2: Active Orders & Customers (Left) + Service Breakdown Donut (Right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: Order Status Pipeline + Top Garments & Customers */}
        <div className="space-y-4 lg:col-span-7">
          {/* Order Status Pipeline */}
          <div className="bento-card p-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-[#9CA3AF]">
                Active Orders Pipeline (Click to filter)
              </h3>
              {statusFilter && (
                <button
                  type="button"
                  onClick={() => setStatusFilter(null)}
                  className="text-xs font-bold text-[#3B82F6] hover:underline dark:text-[#7DD3FC]"
                >
                  Showing: {statusFilter} • Clear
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
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-left transition ${
                      isSelected
                        ? 'border-[#3B82F6] bg-blue-50/70 ring-2 ring-blue-500/20 dark:border-[#7DD3FC] dark:bg-blue-500/15'
                        : 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/70 dark:border-white/10 dark:bg-[#0D0E11] dark:hover:bg-white/5'
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-700 dark:text-[#F9FAFB]">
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

          {/* Top 5 Garments & Top Customers Split */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="bento-card p-4">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5 dark:border-white/10">
                <Shirt className="h-4 w-4 text-[#3B82F6] dark:text-[#7DD3FC]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#F9FAFB]">
                  Top 5 Garments
                </h3>
              </div>
              {analytics.topGarments.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-[#9CA3AF]">
                  No garments in range.
                </p>
              ) : (
                <div className="space-y-2">
                  {analytics.topGarments.map((g, idx) => (
                    <div
                      key={g.name}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs dark:border-white/[0.06] dark:bg-[#0D0E11]"
                    >
                      <div className="flex items-center gap-2">
                        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-slate-200 text-[10px] font-extrabold text-slate-700 dark:bg-white/10 dark:text-[#F9FAFB]">
                          {idx + 1}
                        </span>
                        <span className="font-bold uppercase text-slate-900 dark:text-[#F9FAFB]">
                          {g.name}
                        </span>
                      </div>
                      <span className="font-mono font-extrabold text-emerald-700 dark:text-[#86EFAC]">
                        {g.qty} pcs
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bento-card p-4">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-100 pb-2.5 dark:border-white/10">
                <Users className="h-4 w-4 text-emerald-600 dark:text-[#86EFAC]" />
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-[#F9FAFB]">
                  Top Customers
                </h3>
              </div>
              {analytics.topCustomers.length === 0 ? (
                <p className="py-6 text-center text-xs text-slate-500 dark:text-[#9CA3AF]">
                  No orders in range.
                </p>
              ) : (
                <div className="space-y-2">
                  {analytics.topCustomers.map((c, idx) => (
                    <div
                      key={c.phone}
                      className="flex items-center justify-between rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs dark:border-white/[0.06] dark:bg-[#0D0E11]"
                    >
                      <div className="min-w-0">
                        <span className="mr-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md bg-emerald-100 text-[10px] font-extrabold text-emerald-800 dark:bg-emerald-500/20 dark:text-[#86EFAC]">
                          {idx + 1}
                        </span>
                        <span className="truncate font-bold uppercase text-slate-900 dark:text-[#F9FAFB]">
                          {c.name}
                        </span>
                      </div>
                      <span className="font-mono font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                        ₹{formatMoney(c.revenue)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right: Service Breakdown Donut Chart */}
        <div className="bento-card flex flex-col justify-between p-5 lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 dark:bg-emerald-500/20 dark:text-[#86EFAC]">
                <PieChart className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-[#F9FAFB]">
                  Service Breakdown
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                  DC, IRN, WSG, DRN, DYE, RP &amp; STRC
                </p>
              </div>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-1 font-mono text-[11px] font-bold text-slate-700 dark:bg-white/10 dark:text-[#F9FAFB]">
              {analytics.totalServiceQty} pcs
            </span>
          </div>

          <div className="flex flex-col items-center gap-5 sm:flex-row">
            {/* SVG Donut */}
            <div className="relative flex h-36 w-36 shrink-0 items-center justify-center">
              <svg viewBox="0 0 110 110" className="h-full w-full -rotate-90">
                <circle
                  cx="55"
                  cy="55"
                  r={donutRadius}
                  fill="transparent"
                  stroke="currentColor"
                  strokeWidth="14"
                  className="text-slate-100 dark:text-white/10"
                />
                {donutArcs.map((arc) => (
                  <circle
                    key={arc.code}
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="transparent"
                    stroke={arc.color}
                    strokeWidth="14"
                    strokeDasharray={arc.dashArray}
                    strokeDashoffset={arc.dashOffset}
                  />
                ))}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-lg font-extrabold text-slate-900 dark:text-[#F9FAFB]">
                  {analytics.totalServiceQty}
                </span>
                <span className="text-[10px] font-semibold uppercase text-slate-500 dark:text-[#9CA3AF]">
                  Pieces
                </span>
              </div>
            </div>

            {/* Color-Coded Legend */}
            <div className="w-full flex-1 space-y-1.5">
              {analytics.donutSegments.map((seg) => (
                <div
                  key={seg.code}
                  className="flex items-center justify-between text-xs"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-semibold text-slate-700 dark:text-[#F9FAFB]">
                      {seg.label}
                    </span>
                    <span className="font-mono text-[10px] text-slate-400">
                      [{seg.code}]
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-mono text-[11px]">
                    <span className="font-bold text-slate-900 dark:text-[#F9FAFB]">
                      {seg.qty} pcs
                    </span>
                    <span className="w-16 text-right text-slate-500 dark:text-[#9CA3AF]">
                      ₹{formatMoney(seg.amount)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Filtered Bills Table */}
      <div className="bento-card overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-white/[0.07]">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#3B82F6] dark:text-[#7DD3FC]" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-[#F9FAFB]">
              Bills in Selected Range
              {statusFilter ? ` (${statusFilter})` : ''}
            </h3>
          </div>
          <span className="text-xs text-slate-500 dark:text-[#9CA3AF]">
            Showing latest {Math.min(15, displayedBills.length)} of{' '}
            {displayedBills.length}
          </span>
        </div>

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
                <th className="px-4 py-2.5">Status (Click to cycle)</th>
                <th className="px-4 py-2.5 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06]">
              {displayedBills.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-xs text-slate-500 dark:text-[#9CA3AF]"
                  >
                    No bills found matching the current filters.
                  </td>
                </tr>
              ) : (
                displayedBills.slice(0, 15).map((bill) => (
                  <tr
                    key={bill.bill_no}
                    className="hover:bg-slate-50/70 dark:hover:bg-white/[0.03]"
                  >
                    <td className="px-4 py-2.5 font-mono font-bold text-slate-900 dark:text-[#F9FAFB]">
                      #{formatBillNo(bill.bill_no)}
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold uppercase text-slate-900 dark:text-[#F9FAFB]">
                        {bill.customer_name}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                        {bill.customer_phone}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-[#9CA3AF]">
                      {formatDateDDMMYYYY(bill.booking_date)}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600 dark:text-[#9CA3AF]">
                      {formatDateDDMMYYYY(bill.due_date)}
                    </td>
                    <td className="px-4 py-2.5 text-center font-mono font-semibold text-slate-800 dark:text-[#F9FAFB]">
                      {bill.total_qty}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-slate-900 dark:text-[#F9FAFB]">
                      ₹{formatMoney(bill.net_amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold">
                      {bill.balance > 0 ? (
                        <span className="text-amber-700 dark:text-[#FCA5A5]">
                          ₹{formatMoney(bill.balance)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 font-sans text-emerald-700 dark:text-[#86EFAC]">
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
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB] dark:hover:bg-white/10"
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
