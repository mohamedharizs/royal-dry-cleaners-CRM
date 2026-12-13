import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  FileDown,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import { ORDER_STATUSES } from '../constants';
import { fetchAllBills } from '../lib/dataService';
import type { Bill, OrderStatus } from '../types';
import {
  formatBillNo,
  formatDateDDMMYYYY,
  formatMoney,
  getTodayISO,
} from '../utils/format';
import { generateA6ReceiptPdf } from '../utils/pdfExport';

const STATUS_COLORS: Record<OrderStatus, string> = {
  Received: 'bg-slate-100 text-slate-700 border-slate-200',
  Processing: 'bg-blue-50 text-blue-700 border-blue-200',
  Ready: 'bg-amber-50 text-amber-700 border-amber-200',
  Delivered: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export const DashboardPage: React.FC = () => {
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const today = getTodayISO();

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
  }, [loadBills]);

  const metrics = useMemo(() => {
    const todaysBills = bills.filter((b) => b.booking_date === today);
    const todayRevenue = todaysBills.reduce((s, b) => s + b.net_amount, 0);
    const todayPieces = todaysBills.reduce((s, b) => s + b.total_qty, 0);
    const totalRevenue = bills.reduce((s, b) => s + b.net_amount, 0);
    const totalPendingBalance = bills.reduce((s, b) => s + b.balance, 0);
    const pendingCount = bills.filter((b) => b.balance > 0).length;

    const statusCounts: Record<OrderStatus, number> = {
      Received: 0,
      Processing: 0,
      Ready: 0,
      Delivered: 0,
    };
    for (const b of bills) {
      statusCounts[b.status] = (statusCounts[b.status] || 0) + 1;
    }

    return {
      todayOrders: todaysBills.length,
      todayRevenue,
      todayPieces,
      totalOrders: bills.length,
      totalRevenue,
      totalPendingBalance,
      pendingCount,
      statusCounts,
    };
  }, [bills, today]);

  return (
    <div className="mx-auto max-w-[1440px] space-y-5 p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Daily Operations Overview
          </h2>
          <p className="text-xs text-slate-500">
            Real-time revenue, garment volume, and pending collections for{' '}
            {formatDateDDMMYYYY(today)}
          </p>
        </div>
        <button
          type="button"
          onClick={loadBills}
          className="inline-flex items-center gap-1.5 rounded-[6px] border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Stats
        </button>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Today&apos;s Revenue
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50 text-[#16A34A]">
              <IndianRupee className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            ₹{formatMoney(metrics.todayRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.todayOrders} {metrics.todayOrders === 1 ? 'order' : 'orders'} booked today
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Today&apos;s Garments
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-50 text-blue-600">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            {metrics.todayPieces} pcs
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Total lifetime orders: {metrics.totalOrders}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Pending Balances
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-amber-50 text-amber-600">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-amber-700">
            ₹{formatMoney(metrics.totalPendingBalance)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Across {metrics.pendingCount} unpaid{' '}
            {metrics.pendingCount === 1 ? 'bill' : 'bills'}
          </p>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              Total Lifetime Revenue
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-emerald-50 text-[#15803D]">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl font-extrabold text-slate-900">
            ₹{formatMoney(metrics.totalRevenue)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {metrics.statusCounts.Ready} ready for pickup
          </p>
        </div>
      </div>

      {/* Order Pipeline */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-slate-500">
          Order Status Pipeline
        </h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {ORDER_STATUSES.map((status) => (
            <div
              key={status}
              className="flex items-center justify-between rounded-md border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
            >
              <span className="text-xs font-semibold text-slate-700">{status}</span>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-bold ${STATUS_COLORS[status]}`}
              >
                {metrics.statusCounts[status]}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Recent Bills Table */}
      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4 text-[#16A34A]" />
            <h3 className="text-sm font-bold text-slate-900">Recent Bills</h3>
          </div>
          <span className="text-xs text-slate-500">
            Showing latest {Math.min(10, bills.length)} of {bills.length}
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
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Receipt</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {bills.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="px-4 py-8 text-center text-xs text-slate-500"
                  >
                    No bills recorded yet. Create your first bill in New Bill.
                  </td>
                </tr>
              ) : (
                bills.slice(0, 10).map((bill) => (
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
                    <td className="px-4 py-2.5 text-right font-bold text-slate-900">
                      ₹{formatMoney(bill.net_amount)}
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold">
                      {bill.balance > 0 ? (
                        <span className="text-amber-700">
                          ₹{formatMoney(bill.balance)}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Paid
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-block rounded-full border px-2 py-0.5 text-[11px] font-semibold ${STATUS_COLORS[bill.status]}`}
                      >
                        {bill.status}
                      </span>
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

