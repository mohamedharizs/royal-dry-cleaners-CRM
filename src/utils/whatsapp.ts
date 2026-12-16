import type { BillItem } from '../types';
import { formatBillNo, formatDateDDMMYYYY, formatMoney } from './format';

export function formatWhatsAppPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    return `91${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return `91${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits;
  }
  return digits.length >= 10 ? digits : '';
}

export interface WhatsAppBillMessageParams {
  phone: string;
  customerName: string;
  billNo: number;
  bookingDate?: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  items?: BillItem[];
  totalPieces: number;
  netAmount: number;
  advance: number;
  balance: number;
  pdfUrl?: string | null;
}

export function buildWhatsAppBillUrl(params: WhatsAppBillMessageParams): string {
  const formattedPhone = formatWhatsAppPhone(params.phone);
  if (!formattedPhone) return '';

  const customerLabel = params.customerName.trim().toUpperCase() || 'Customer';
  const dateLine = params.bookingDate
    ? `Booking Date: ${formatDateDDMMYYYY(params.bookingDate)} | Due Date: ${formatDateDDMMYYYY(params.dueDate)}`
    : `Due Date: ${formatDateDDMMYYYY(params.dueDate)}`;

  const lines: string[] = [
    `*ROYAL DRY CLEANERS*`,
    `Bill No: #${formatBillNo(params.billNo)}`,
    `Customer: ${customerLabel}`,
    dateLine,
  ];

  if (params.items && params.items.length > 0) {
    lines.push(``);
    for (const item of params.items) {
      lines.push(
        `${item.qty} x ${item.clothName} [${item.serviceCode}] - ₹${formatMoney(item.amount)}`
      );
    }
  }

  lines.push(``);
  lines.push(`Total Pieces: ${params.totalPieces}`);
  lines.push(
    `Net Amount: ₹${formatMoney(params.netAmount)} | Advance: ₹${formatMoney(params.advance)} | Balance Due: ₹${formatMoney(params.balance)}`
  );

  if (params.pdfUrl) {
    lines.push(`Receipt PDF: ${params.pdfUrl}`);
  }

  lines.push(`Thank you for choosing Royal Dry Cleaners!`);

  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

export function openWhatsAppUrl(whatsappUrl: string): void {
  if (!whatsappUrl) return;
  const isMobileOrTablet =
    (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0) ||
    (typeof window !== 'undefined' && window.innerWidth < 1024);

  if (isMobileOrTablet) {
    window.location.href = whatsappUrl;
  } else {
    window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
  }
}
