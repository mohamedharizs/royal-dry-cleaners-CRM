import type { OrderStatus, ServiceCode } from './types';

export const BUSINESS_INFO = {
  name: 'ROYAL DRY CLEANERS',
  tagline: 'PREMIUM GARMENT CARE • AVADI',
  address:
    'SARASWATI COMPLEX, NEAR SUBIKSHAM MAHAL, GOVARTHANAGIRI, PH ROAD, AVADI, CHENNAI 600071',
  phones: ['6379094144', '9176228372'],
  workingHours: '8 AM TO 9 PM',
  startingBillNo: 1,
} as const;

export const SERVICE_OPTIONS: { code: ServiceCode; label: string; name: string }[] = [
  { code: 'DC', label: 'DRY CLEANING [DC]', name: 'DRY CLEANING' },
  { code: 'WSG', label: 'WASHING [WSG]', name: 'WASHING' },
  { code: 'DRN', label: 'DARNING [DRN]', name: 'DARNING' },
  { code: 'IRN', label: 'IRONING [IRN]', name: 'IRONING' },
  { code: 'DYE', label: 'DYEING [DYE]', name: 'DYEING' },
  { code: 'RP', label: 'ROLLING POLISHING [RP]', name: 'ROLLING POLISHING' },
  { code: 'STRC', label: 'STARCHING [STRC]', name: 'STARCHING' },
];

export const CLOTH_PRESETS: string[] = [
  'SHIRT',
  'PANT',
  'VESHTI',
  'ANGAVASTRAM',
  'SAREE',
  'BLOUSE',
  'CHURIDAR',
  'BED COVER',
  'BED SPREAD (SINGLE)',
  'BED SPREAD (DOUBLE)',
  'CHAIR COVER',
  'CURTAIN',
  'BLANKET',
  'SUIT / BLAZER',
];

export const ORDER_STATUSES: OrderStatus[] = [
  'Received',
  'Processing',
  'Ready',
  'Delivered',
];

export const RECEIPT_CONDITIONS: string[] = [
  'If the receipt is lost, it must be reported to us immediately. Otherwise, the clothes will not be delivered unless ownership is clearly identified.',
  'Compensation for lost items: New clothes – 50% of value; Old clothes – 30% of value.',
  'If any customer fails to take delivery within one month, the clothes will be put up for auction (public or private) without further notice.',
  'The company is not responsible if old clothes are torn during the cleaning process.',
  'The company is not responsible for any personal belongings left inside the clothes.',
  'Delivery is not guaranteed during unforeseen circumstances such as power failure, rain, etc.',
  'No guarantee for the texture and colour fastness of the clothes.',
  'No guarantee for the removal of tough stains.',
];

export const SUPABASE_SETUP_SQL = `-- ROYAL DRY CLEANER - Supabase Database Schema
-- Run this in your Supabase SQL Editor

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text UNIQUE NOT NULL,
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS bills_bill_no_seq START WITH 1 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS bills (
  bill_no integer PRIMARY KEY DEFAULT nextval('bills_bill_no_seq'),
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  booking_date date NOT NULL,
  due_date date NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_qty integer NOT NULL DEFAULT 0,
  sub_total numeric(10,2) NOT NULL DEFAULT 0,
  additional_charges numeric(10,2) NOT NULL DEFAULT 0,
  discount numeric(10,2) NOT NULL DEFAULT 0,
  net_amount numeric(10,2) NOT NULL DEFAULT 0,
  advance numeric(10,2) NOT NULL DEFAULT 0,
  balance numeric(10,2) NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'Received',
  pdf_url text,
  whatsapp_sent boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- If upgrading an existing bills table:
ALTER TABLE bills ADD COLUMN IF NOT EXISTS pdf_url text;
ALTER TABLE bills ADD COLUMN IF NOT EXISTS whatsapp_sent boolean NOT NULL DEFAULT false;

-- Storage bucket for A6 receipt PDFs
INSERT INTO storage.buckets (id, name, public)
VALUES ('bills-pdf', 'bills-pdf', true)
ON CONFLICT (id) DO UPDATE SET public = true;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Public read bills-pdf'
  ) THEN
    CREATE POLICY "Public read bills-pdf" ON storage.objects FOR SELECT USING (bucket_id = 'bills-pdf');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Anon upload bills-pdf'
  ) THEN
    CREATE POLICY "Anon upload bills-pdf" ON storage.objects FOR INSERT WITH CHECK (bucket_id = 'bills-pdf');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'storage' AND tablename = 'objects' AND policyname = 'Anon update bills-pdf'
  ) THEN
    CREATE POLICY "Anon update bills-pdf" ON storage.objects FOR UPDATE USING (bucket_id = 'bills-pdf');
  END IF;
END $$;

ALTER SEQUENCE bills_bill_no_seq OWNED BY bills.bill_no;

CREATE INDEX IF NOT EXISTS idx_customers_phone ON customers(phone);
CREATE INDEX IF NOT EXISTS idx_bills_customer_phone ON bills(customer_phone);
CREATE INDEX IF NOT EXISTS idx_bills_customer_id ON bills(customer_id);
CREATE INDEX IF NOT EXISTS idx_bills_status ON bills(status);

-- Grant table & sequence permissions to anon/authenticated roles (required for sb_publishable_ & anon keys)
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.customers TO anon, authenticated;
GRANT ALL ON TABLE public.bills TO anon, authenticated;
GRANT USAGE, SELECT ON SEQUENCE public.bills_bill_no_seq TO anon, authenticated;

-- Enable Row Level Security (open policy for counter POS with anon/publishable key)
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE bills ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'customers' AND policyname = 'Allow all operations for anon'
  ) THEN
    CREATE POLICY "Allow all operations for anon" ON customers FOR ALL USING (true) WITH CHECK (true);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE tablename = 'bills' AND policyname = 'Allow all operations for anon'
  ) THEN
    CREATE POLICY "Allow all operations for anon" ON bills FOR ALL USING (true) WITH CHECK (true);
  END IF;
END $$;
`;

