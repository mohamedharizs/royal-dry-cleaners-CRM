import type { BillItem, OrderStatus } from '../types';
import { formatBillNo, formatMoney } from './format';

const FALLBACK_PUBLIC_ORIGIN = 'https://royal-dry-cleaners-crm.vercel.app';

export function formatWhatsAppPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits || /^0+$/.test(digits)) return '';

  let normalized = '';
  if (digits.length === 10) {
    normalized = `91${digits}`;
  } else if (digits.length === 11 && digits.startsWith('0')) {
    normalized = `91${digits.slice(1)}`;
  } else if (digits.length === 12 && digits.startsWith('91')) {
    normalized = digits;
  } else if (digits.length >= 10) {
    normalized = digits;
  }

  if (!normalized || /^910+$/.test(normalized)) {
    return '';
  }

  return normalized;
}

export function buildPublicBillUrl(billNo: number): string {
  const formatted = formatBillNo(billNo);
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : FALLBACK_PUBLIC_ORIGIN;
  return `${origin}/bill/${formatted}`;
}

export interface WhatsAppBillMessageParams {
  phone: string;
  customerName: string;
  billNo: number;
  bookingDate?: string; // YYYY-MM-DD
  dueDate?: string; // YYYY-MM-DD
  items?: BillItem[];
  totalPieces: number;
  netAmount: number;
  advance: number;
  balance: number;
  deliveryStatus?: OrderStatus;
  billUrl?: string | null;
  pdfUrl?: string | null;
}

export function buildWhatsAppBillUrl(params: WhatsAppBillMessageParams): string {
  const formattedPhone = formatWhatsAppPhone(params.phone);
  if (!formattedPhone) return '';

  const customerLabel = params.customerName.trim().toUpperCase() || 'Customer';
  const statusSuffix = params.deliveryStatus ? ` (${params.deliveryStatus})` : '';
  const billLink =
    params.billUrl?.trim() ||
    params.pdfUrl?.trim() ||
    buildPublicBillUrl(params.billNo);

  const lines: string[] = [
    `*ROYAL DRY CLEANERS*`,
    `Bill No: #${formatBillNo(params.billNo)}`,
    `Customer: ${customerLabel}`,
    `Total Pieces: ${params.totalPieces} | Net Amount: ₹${formatMoney(params.netAmount)}`,
    `Advance: ₹${formatMoney(params.advance)} | Balance: ₹${formatMoney(params.balance)}${statusSuffix}`,
    `View / Download Bill: ${billLink}`,
  ];

  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function openWhatsAppUrl(whatsappUrl: string): void {
  if (!whatsappUrl) return;
  const isMobileOrTablet =
    typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0;

  if (isMobileOrTablet) {
    window.location.href = whatsappUrl;
  } else {
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }
}
