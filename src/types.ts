export type ServiceCode = 'DC' | 'WSG' | 'DRN' | 'IRN' | 'DYE' | 'RP' | 'STRC';

export type OrderStatus = 'Received' | 'Processing' | 'Ready' | 'Delivered';

export type PaymentMode = 'Cash' | 'UPI' | 'Card';

export interface BillItem {
  id: string;
  serviceCode: ServiceCode;
  clothName: string;
  qty: number;
  rate: number;
  amount: number;
}

export interface Customer {
  id: string;
  phone: string;
  name: string;
  created_at: string;
}

export interface Bill {
  bill_no: number;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  booking_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  items: BillItem[];
  total_qty: number;
  sub_total: number;
  additional_charges: number;
  discount: number;
  net_amount: number;
  advance: number;
  balance: number;
  status: OrderStatus;
  payment_mode?: PaymentMode;
  delivered_at?: string | null;
  pdf_url?: string | null;
  whatsapp_sent?: boolean;
  created_at: string;
}

export interface CustomerLookupResult {
  customer: Customer | null;
  pastBillsCount: number;
}

