export function formatBillNo(billNo: number): string {
  return String(billNo).padStart(6, '0');
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysISO(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return getTodayISO();
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + days);
  const yy = date.getFullYear();
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatDateDDMMYYYY(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatMoney(amount: number): string {
  const num = Number(amount) || 0;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPlainNumber(amount: number): string {
  const num = Number(amount) || 0;
  return Number.isInteger(num) ? String(num) : num.toFixed(2);
}

export function sanitizePhone(input: string): string {
  return input.replace(/\D/g, '').slice(0, 10);
}

export function buildPdfFilename(customerName: string, billNo: number): string {
  const cleanName = (customerName || 'CUSTOMER')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '_')
    .replace(/[^A-Z0-9_]/g, '');
  return `RDC_${cleanName || 'CUSTOMER'}_${formatBillNo(billNo)}.pdf`;
}

