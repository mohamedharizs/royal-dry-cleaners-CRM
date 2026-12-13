import { formatBillNo, formatDateDDMMYYYY, formatMoney } from './format';

export function formatWhatsAppPhone(rawPhone: string): string {
  const digits = rawPhone.replace(/\D/g, '').replace(/^0+/, '');
  if (digits.length === 10) {
    return `91${digits}`;
  }
  return digits;
}

export interface WhatsAppBillMessageParams {
  phone: string;
  customerName: string;
  billNo: number;
  totalPieces: number;
  netAmount: number;
  advance: number;
  balance: number;
  dueDate: string; // YYYY-MM-DD
  pdfUrl?: string | null;
}

export function buildWhatsAppBillUrl(params: WhatsAppBillMessageParams): string {
  const formattedPhone = formatWhatsAppPhone(params.phone);
  const lines = [
    `*ROYAL DRY CLEANERS*`,
    `Hello Mrs/Mr ${params.customerName.trim().toUpperCase() || 'Customer'},`,
    `Your laundry bill has been generated:`,
    `• *Bill No:* #${formatBillNo(params.billNo)}`,
    `• *Total Pieces:* ${params.totalPieces}`,
    `• *Net Amount:* ₹${formatMoney(params.netAmount)}`,
    `• *Advance Paid:* ₹${formatMoney(params.advance)}`,
    `• *Balance Due:* ₹${formatMoney(params.balance)}`,
    `• *Due Date:* ${formatDateDDMMYYYY(params.dueDate)}`,
  ];

  if (params.pdfUrl) {
    lines.push(``);
    lines.push(`📄 *Download Receipt PDF:*`);
    lines.push(params.pdfUrl);
  }

  lines.push(``);
  lines.push(`Working Hours: 8 AM TO 9 PM`);
  lines.push(`Thank you for choosing Royal Dry Cleaners!`);

  return `https://wa.me/${formattedPhone}?text=${encodeURIComponent(lines.join('\n'))}`;
}

