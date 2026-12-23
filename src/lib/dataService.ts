import type { SupabaseClient } from '@supabase/supabase-js';
import { BUSINESS_INFO } from '../constants';
import type {
  Bill,
  BillItem,
  Customer,
  CustomerLookupResult,
  OrderStatus,
  PaymentMode,
} from '../types';
import { formatBillNo, formatDateDDMMYYYY, formatMoney } from '../utils/format';
import { generateA6ReceiptPdfBlob } from '../utils/pdfExport';
import { getSupabaseClient, getSupabaseCredentials } from './supabase';

const LS_CUSTOMERS_KEY = 'rdc_demo_customers';
const LS_BILLS_KEY = 'rdc_demo_bills';
const LS_PENDING_SYNC_KEY = 'rdc_pending_sync_queue';
const LS_PAYMENT_MODES_KEY = 'rdc_payment_modes';
const LS_PRE_DELIVERY_BALANCES_KEY = 'rdc_pre_delivery_balances';

interface PreDeliverySnapshot {
  advance: number;
  balance: number;
}

function readPreDeliveryMap(): Record<string, PreDeliverySnapshot> {
  try {
    const raw = window.localStorage.getItem(LS_PRE_DELIVERY_BALANCES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, PreDeliverySnapshot>) : {};
  } catch {
    return {};
  }
}

function savePreDeliverySnapshot(
  billNo: number,
  advance: number,
  balance: number
): void {
  try {
    const map = readPreDeliveryMap();
    if (!map[String(billNo)]) {
      map[String(billNo)] = { advance, balance };
      window.localStorage.setItem(
        LS_PRE_DELIVERY_BALANCES_KEY,
        JSON.stringify(map)
      );
    }
  } catch {
    // ignore storage errors
  }
}

function popPreDeliverySnapshot(billNo: number): PreDeliverySnapshot | null {
  try {
    const map = readPreDeliveryMap();
    const snap = map[String(billNo)] || null;
    if (snap) {
      delete map[String(billNo)];
      window.localStorage.setItem(
        LS_PRE_DELIVERY_BALANCES_KEY,
        JSON.stringify(map)
      );
    }
    return snap;
  } catch {
    return null;
  }
}

function readPaymentModesMap(): Record<string, PaymentMode> {
  try {
    const raw = window.localStorage.getItem(LS_PAYMENT_MODES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, PaymentMode>) : {};
  } catch {
    return {};
  }
}

function saveBillPaymentMode(billNo: number, mode?: PaymentMode): void {
  if (!mode) return;
  try {
    const map = readPaymentModesMap();
    map[String(billNo)] = mode;
    window.localStorage.setItem(LS_PAYMENT_MODES_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export interface ConnectionStatus {
  mode: 'supabase' | 'demo';
  connected: boolean;
  source: 'env' | 'localStorage' | 'none';
  error?: string;
}

export interface SaveBillInput {
  customerName: string;
  customerPhone: string;
  updateExistingCustomerName: boolean;
  bookingDate: string;
  dueDate: string;
  items: BillItem[];
  totalQty: number;
  subTotal: number;
  additionalCharges: number;
  discount: number;
  netAmount: number;
  advance: number;
  balance: number;
  paymentMode?: PaymentMode;
  status?: OrderStatus;
}

export interface PendingSyncItem {
  id: string;
  type?: 'create' | 'update' | 'status';
  billNo?: number;
  localBillNo: number;
  input?: SaveBillInput;
  status?: OrderStatus;
  advance?: number;
  balance?: number;
  createdAt: string;
}

function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}

function readLocalCustomers(): Customer[] {
  try {
    const raw = window.localStorage.getItem(LS_CUSTOMERS_KEY);
    return raw ? (JSON.parse(raw) as Customer[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCustomers(customers: Customer[]): void {
  window.localStorage.setItem(LS_CUSTOMERS_KEY, JSON.stringify(customers));
}

function applyDeliveredSettlement(bill: Bill): Bill {
  if (bill.status === 'Delivered' && (bill.balance > 0 || bill.advance < bill.net_amount)) {
    return {
      ...bill,
      advance: bill.net_amount,
      balance: 0,
      payment_mode: bill.payment_mode || 'Cash',
    };
  }
  return {
    ...bill,
    payment_mode: bill.payment_mode || 'Cash',
  };
}

function readLocalBills(): Bill[] {
  try {
    const raw = window.localStorage.getItem(LS_BILLS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Bill[];
    return parsed.map((b) => applyDeliveredSettlement(b));
  } catch {
    return [];
  }
}

function writeLocalBills(bills: Bill[]): void {
  window.localStorage.setItem(LS_BILLS_KEY, JSON.stringify(bills));
}

export function readPendingSyncQueue(): PendingSyncItem[] {
  try {
    const raw = window.localStorage.getItem(LS_PENDING_SYNC_KEY);
    return raw ? (JSON.parse(raw) as PendingSyncItem[]) : [];
  } catch {
    return [];
  }
}

function writePendingSyncQueue(queue: PendingSyncItem[]): void {
  window.localStorage.setItem(LS_PENDING_SYNC_KEY, JSON.stringify(queue));
}

export function getPendingSyncCount(): number {
  return readPendingSyncQueue().length;
}

function generateUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeBillRow(row: Record<string, unknown>): Bill {
  const billNo = Number(row.bill_no);
  const paymentModes = readPaymentModesMap();
  const rowMode = row.payment_mode as PaymentMode | undefined;
  const status = (row.status as OrderStatus) || 'Received';
  const netAmount = Number(row.net_amount || 0);
  const rawAdvance = Number(row.advance || 0);
  const rawBalance = Number(row.balance || 0);

  return applyDeliveredSettlement({
    bill_no: billNo,
    customer_id: String(row.customer_id || ''),
    customer_name: String(row.customer_name || ''),
    customer_phone: String(row.customer_phone || ''),
    booking_date: String(row.booking_date || ''),
    due_date: String(row.due_date || ''),
    items: Array.isArray(row.items) ? (row.items as BillItem[]) : [],
    total_qty: Number(row.total_qty || 0),
    sub_total: Number(row.sub_total || 0),
    additional_charges: Number(row.additional_charges || 0),
    discount: Number(row.discount || 0),
    net_amount: netAmount,
    advance: rawAdvance,
    balance: rawBalance,
    status,
    payment_mode: rowMode || paymentModes[String(billNo)] || 'Cash',
    pdf_url: row.pdf_url ? String(row.pdf_url) : null,
    whatsapp_sent: Boolean(row.whatsapp_sent),
    created_at: String(row.created_at || ''),
  });
}

export async function testConnection(): Promise<ConnectionStatus> {
  const creds = getSupabaseCredentials();
  const client = getSupabaseClient();

  if (!client) {
    return {
      mode: 'demo',
      connected: false,
      source: creds.source,
    };
  }

  if (!isBrowserOnline()) {
    return {
      mode: 'supabase',
      connected: false,
      source: creds.source,
      error: 'Browser is offline',
    };
  }

  try {
    const { error: custErr } = await client
      .from('customers')
      .select('id')
      .limit(1);
    if (custErr) {
      return {
        mode: 'supabase',
        connected: false,
        source: creds.source,
        error: custErr.hint ? `${custErr.message} (${custErr.hint})` : custErr.message,
      };
    }

    const { error: billErr } = await client
      .from('bills')
      .select('bill_no')
      .limit(1);
    if (billErr) {
      return {
        mode: 'supabase',
        connected: false,
        source: creds.source,
        error: billErr.hint ? `${billErr.message} (${billErr.hint})` : billErr.message,
      };
    }

    return {
      mode: 'supabase',
      connected: true,
      source: creds.source,
    };
  } catch (err) {
    return {
      mode: 'supabase',
      connected: false,
      source: creds.source,
      error: err instanceof Error ? err.message : 'Unknown connection error',
    };
  }
}

export async function getNextBillNo(): Promise<number> {
  const localBills = readLocalBills();
  const localNext =
    localBills.length === 0
      ? BUSINESS_INFO.startingBillNo
      : Math.max(
          BUSINESS_INFO.startingBillNo,
          Math.max(...localBills.map((b) => Number(b.bill_no))) + 1
        );

  const client = getSupabaseClient();
  if (client && isBrowserOnline()) {
    try {
      const { data, error } = await client
        .from('bills')
        .select('bill_no')
        .order('bill_no', { ascending: false })
        .limit(1);
      if (!error && data) {
        const sbNext =
          data.length === 0
            ? BUSINESS_INFO.startingBillNo
            : Math.max(BUSINESS_INFO.startingBillNo, Number(data[0].bill_no) + 1);
        return Math.max(sbNext, localNext);
      }
    } catch {
      // Fallback to local cache
    }
  }

  return localNext;
}

export async function lookupCustomerByPhone(
  phone: string
): Promise<CustomerLookupResult> {
  const cleanPhone = phone.replace(/\D/g, '');
  if (!cleanPhone) {
    return { customer: null, pastBillsCount: 0 };
  }

  const client = getSupabaseClient();
  if (client && isBrowserOnline()) {
    try {
      const { data: customerData, error: custErr } = await client
        .from('customers')
        .select('*')
        .eq('phone', cleanPhone)
        .maybeSingle();

      if (!custErr && customerData) {
        const { count } = await client
          .from('bills')
          .select('bill_no', { count: 'exact', head: true })
          .eq('customer_phone', cleanPhone);

        return {
          customer: customerData as Customer,
          pastBillsCount: count ?? 0,
        };
      }
      if (!custErr) {
        return { customer: null, pastBillsCount: 0 };
      }
    } catch {
      // Fallback to local cache
    }
  }

  const customers = readLocalCustomers();
  const found = customers.find((c) => c.phone === cleanPhone) || null;
  if (!found) {
    return { customer: null, pastBillsCount: 0 };
  }
  const bills = readLocalBills();
  const count = bills.filter((b) => b.customer_phone === cleanPhone).length;
  return { customer: found, pastBillsCount: count };
}

async function saveBillToSupabase(
  client: SupabaseClient,
  input: SaveBillInput
): Promise<Bill> {
  return insertOrUpdateCustomerAndBill(client, input);
}

async function resolveCustomerIdForInput(
  client: SupabaseClient,
  input: SaveBillInput
): Promise<{ customerId: string; finalCustomerName: string; cleanPhone: string }> {
  const cleanPhone = input.customerPhone.replace(/\D/g, '');
  const cleanName = input.customerName.trim().toUpperCase();

  const { data: existingCust, error: findErr } = await client
    .from('customers')
    .select('*')
    .eq('phone', cleanPhone)
    .maybeSingle();

  if (findErr) throw findErr;

  let customerId: string;
  let finalCustomerName = cleanName;

  if (!existingCust) {
    const { data: createdCust, error: createErr } = await client
      .from('customers')
      .insert({ phone: cleanPhone, name: cleanName })
      .select()
      .single();
    if (createErr) throw createErr;
    customerId = createdCust.id;
  } else {
    customerId = existingCust.id;
    if (
      input.updateExistingCustomerName &&
      cleanName &&
      cleanName !== existingCust.name
    ) {
      const { error: updErr } = await client
        .from('customers')
        .update({ name: cleanName })
        .eq('id', customerId);
      if (updErr) throw updErr;
    } else if (!input.updateExistingCustomerName) {
      finalCustomerName = existingCust.name;
    }
  }

  return { customerId, finalCustomerName, cleanPhone };
}

async function insertOrUpdateCustomerAndBill(
  client: SupabaseClient,
  input: SaveBillInput
): Promise<Bill> {
  const { customerId, finalCustomerName, cleanPhone } =
    await resolveCustomerIdForInput(client, input);

  const { data: createdBill, error: billErr } = await client
    .from('bills')
    .insert({
      customer_id: customerId,
      customer_name: finalCustomerName,
      customer_phone: cleanPhone,
      booking_date: input.bookingDate,
      due_date: input.dueDate,
      items: input.items,
      total_qty: input.totalQty,
      sub_total: input.subTotal,
      additional_charges: input.additionalCharges,
      discount: input.discount,
      net_amount: input.netAmount,
      advance: input.advance,
      balance: input.balance,
      status: 'Received',
    })
    .select()
    .single();

  if (billErr) throw billErr;
  return normalizeBillRow(createdBill);
}

async function updateBillInSupabase(
  client: SupabaseClient,
  billNo: number,
  input: SaveBillInput
): Promise<Bill> {
  const { customerId, finalCustomerName, cleanPhone } =
    await resolveCustomerIdForInput(client, {
      ...input,
      updateExistingCustomerName: true,
    });

  const isDelivered = input.status === 'Delivered';
  const effectiveAdvance = isDelivered ? input.netAmount : input.advance;
  const effectiveBalance = isDelivered ? 0 : input.balance;

  const { data: updatedBill, error: billErr } = await client
    .from('bills')
    .update({
      customer_id: customerId,
      customer_name: finalCustomerName,
      customer_phone: cleanPhone,
      booking_date: input.bookingDate,
      due_date: input.dueDate,
      items: input.items,
      total_qty: input.totalQty,
      sub_total: input.subTotal,
      additional_charges: input.additionalCharges,
      discount: input.discount,
      net_amount: input.netAmount,
      advance: effectiveAdvance,
      balance: effectiveBalance,
      ...(input.status ? { status: input.status } : {}),
    })
    .eq('bill_no', billNo)
    .select()
    .single();

  if (billErr) throw billErr;
  return normalizeBillRow(updatedBill);
}

function saveBillLocally(
  input: SaveBillInput,
  queueForSync: boolean
): Bill {
  const cleanPhone = input.customerPhone.replace(/\D/g, '');
  const cleanName = input.customerName.trim().toUpperCase();

  const customers = readLocalCustomers();
  let cust = customers.find((c) => c.phone === cleanPhone);
  let finalName = cleanName;

  if (!cust) {
    cust = {
      id: generateUuid(),
      phone: cleanPhone,
      name: cleanName,
      created_at: new Date().toISOString(),
    };
    customers.unshift(cust);
    writeLocalCustomers(customers);
  } else if (
    input.updateExistingCustomerName &&
    cleanName &&
    cleanName !== cust.name
  ) {
    cust.name = cleanName;
    writeLocalCustomers(customers);
  } else {
    finalName = cust.name;
  }

  const bills = readLocalBills();
  const nextNo =
    bills.length === 0
      ? BUSINESS_INFO.startingBillNo
      : Math.max(
          BUSINESS_INFO.startingBillNo,
          Math.max(...bills.map((b) => b.bill_no)) + 1
        );

  const newBill: Bill = {
    bill_no: nextNo,
    customer_id: cust.id,
    customer_name: finalName,
    customer_phone: cleanPhone,
    booking_date: input.bookingDate,
    due_date: input.dueDate,
    items: input.items,
    total_qty: input.totalQty,
    sub_total: input.subTotal,
    additional_charges: input.additionalCharges,
    discount: input.discount,
    net_amount: input.netAmount,
    advance: input.advance,
    balance: input.balance,
    status: 'Received',
    payment_mode: input.paymentMode || 'Cash',
    pdf_url: null,
    whatsapp_sent: false,
    created_at: new Date().toISOString(),
  };

  bills.unshift(newBill);
  writeLocalBills(bills);
  saveBillPaymentMode(newBill.bill_no, newBill.payment_mode);

  if (queueForSync) {
    const queue = readPendingSyncQueue();
    queue.push({
      id: generateUuid(),
      localBillNo: newBill.bill_no,
      input,
      createdAt: newBill.created_at,
    });
    writePendingSyncQueue(queue);
  }

  return newBill;
}

export async function saveBill(input: SaveBillInput): Promise<{
  bill: Bill;
  mode: 'supabase' | 'offline' | 'demo';
  queuedOffline: boolean;
}> {
  const client = getSupabaseClient();

  if (client && isBrowserOnline()) {
    try {
      const bill = await saveBillToSupabase(client, input);
      saveBillPaymentMode(bill.bill_no, input.paymentMode);
      bill.payment_mode = input.paymentMode || bill.payment_mode || 'Cash';
      // Update local cache with newly saved customer & bill
      const cachedBills = readLocalBills();
      writeLocalBills([
        bill,
        ...cachedBills.filter((b) => b.bill_no !== bill.bill_no),
      ]);
      const cachedCusts = readLocalCustomers();
      if (!cachedCusts.some((c) => c.phone === bill.customer_phone)) {
        writeLocalCustomers([
          {
            id: bill.customer_id,
            phone: bill.customer_phone,
            name: bill.customer_name,
            created_at: bill.created_at,
          },
          ...cachedCusts,
        ]);
      }
      return { bill, mode: 'supabase', queuedOffline: false };
    } catch (err) {
      console.warn('Supabase save failed, saving offline to sync queue:', err);
      const offlineBill = saveBillLocally(input, true);
      return { bill: offlineBill, mode: 'offline', queuedOffline: true };
    }
  }

  // If Supabase client exists (configured) but browser is offline, queue for sync!
  const shouldQueue = Boolean(client);
  const localBill = saveBillLocally(input, shouldQueue);
  return {
    bill: localBill,
    mode: shouldQueue ? 'offline' : 'demo',
    queuedOffline: shouldQueue,
  };
}

export async function fetchAllCustomers(): Promise<Customer[]> {
  const client = getSupabaseClient();
  if (client && isBrowserOnline()) {
    try {
      const { data, error } = await client
        .from('customers')
        .select('*')
        .order('created_at', { ascending: false });
      if (!error && data) {
        const list = data as Customer[];
        writeLocalCustomers(list);
        return list;
      }
    } catch {
      // fallback to local cache
    }
  }
  return readLocalCustomers().sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );
}

export async function fetchBillByNo(billNo: number): Promise<Bill | null> {
  if (!Number.isFinite(billNo) || billNo <= 0) return null;
  const client = getSupabaseClient();
  if (client && isBrowserOnline()) {
    try {
      const { data, error } = await client
        .from('bills')
        .select('*')
        .eq('bill_no', billNo)
        .maybeSingle();
      if (!error && data) {
        const bill = normalizeBillRow(data as Record<string, unknown>);
        const cached = readLocalBills();
        writeLocalBills([
          bill,
          ...cached.filter((b) => b.bill_no !== bill.bill_no),
        ]);
        return bill;
      }
    } catch {
      // fallback to local cache
    }
  }
  return readLocalBills().find((b) => b.bill_no === billNo) || null;
}

function updateBillLocally(
  billNo: number,
  input: SaveBillInput,
  queueForSync: boolean
): Bill {
  const cleanPhone = input.customerPhone.replace(/\D/g, '');
  const cleanName = input.customerName.trim().toUpperCase();

  const customers = readLocalCustomers();
  let cust = customers.find((c) => c.phone === cleanPhone);
  let finalName = cleanName;
  if (!cust) {
    cust = {
      id: generateUuid(),
      phone: cleanPhone,
      name: cleanName,
      created_at: new Date().toISOString(),
    };
    customers.unshift(cust);
    writeLocalCustomers(customers);
  } else if (cleanName && cleanName !== cust.name) {
    cust.name = cleanName;
    writeLocalCustomers(customers);
  } else if (!cleanName) {
    finalName = cust.name;
  }

  const bills = readLocalBills();
  const idx = bills.findIndex((b) => b.bill_no === billNo);
  const existing = idx !== -1 ? bills[idx] : null;
  const resolvedStatus = input.status || existing?.status || 'Received';
  const isDelivered = resolvedStatus === 'Delivered';

  const updatedBill: Bill = {
    bill_no: billNo,
    customer_id: cust.id,
    customer_name: finalName,
    customer_phone: cleanPhone,
    booking_date: input.bookingDate,
    due_date: input.dueDate,
    items: input.items,
    total_qty: input.totalQty,
    sub_total: input.subTotal,
    additional_charges: input.additionalCharges,
    discount: input.discount,
    net_amount: input.netAmount,
    advance: isDelivered ? input.netAmount : input.advance,
    balance: isDelivered ? 0 : input.balance,
    status: resolvedStatus,
    payment_mode: input.paymentMode || existing?.payment_mode || 'Cash',
    pdf_url: existing?.pdf_url ?? null,
    whatsapp_sent: existing?.whatsapp_sent ?? false,
    created_at: existing?.created_at || new Date().toISOString(),
  };

  if (idx !== -1) {
    bills[idx] = updatedBill;
  } else {
    bills.unshift(updatedBill);
  }
  writeLocalBills(bills);
  saveBillPaymentMode(billNo, updatedBill.payment_mode);

  if (queueForSync) {
    const queue = readPendingSyncQueue().filter(
      (q) => !(q.type === 'update' && q.billNo === billNo)
    );
    queue.push({
      id: generateUuid(),
      type: 'update',
      billNo,
      localBillNo: billNo,
      input,
      createdAt: new Date().toISOString(),
    });
    writePendingSyncQueue(queue);
  }

  return updatedBill;
}

export async function updateBill(
  billNo: number,
  input: SaveBillInput
): Promise<{
  bill: Bill;
  mode: 'supabase' | 'offline' | 'demo';
  queuedOffline: boolean;
}> {
  const client = getSupabaseClient();

  if (client && isBrowserOnline()) {
    try {
      const bill = await updateBillInSupabase(client, billNo, input);
      saveBillPaymentMode(bill.bill_no, input.paymentMode);
      bill.payment_mode = input.paymentMode || bill.payment_mode || 'Cash';
      const cachedBills = readLocalBills();
      writeLocalBills([
        bill,
        ...cachedBills.filter((b) => b.bill_no !== bill.bill_no),
      ]);
      const cachedCusts = readLocalCustomers();
      const idx = cachedCusts.findIndex((c) => c.phone === bill.customer_phone);
      if (idx === -1) {
        writeLocalCustomers([
          {
            id: bill.customer_id,
            phone: bill.customer_phone,
            name: bill.customer_name,
            created_at: bill.created_at,
          },
          ...cachedCusts,
        ]);
      } else if (cachedCusts[idx].name !== bill.customer_name) {
        cachedCusts[idx] = { ...cachedCusts[idx], name: bill.customer_name };
        writeLocalCustomers(cachedCusts);
      }
      return { bill, mode: 'supabase', queuedOffline: false };
    } catch (err) {
      console.warn('Supabase update failed, saving offline to sync queue:', err);
      const offlineBill = updateBillLocally(billNo, input, true);
      return { bill: offlineBill, mode: 'offline', queuedOffline: true };
    }
  }

  const shouldQueue = Boolean(client);
  const localBill = updateBillLocally(billNo, input, shouldQueue);
  return {
    bill: localBill,
    mode: shouldQueue ? 'offline' : 'demo',
    queuedOffline: shouldQueue,
  };
}

export async function fetchAllBills(): Promise<Bill[]> {
  const client = getSupabaseClient();
  if (client && isBrowserOnline()) {
    try {
      const { data, error } = await client
        .from('bills')
        .select('*')
        .order('bill_no', { ascending: false });
      if (!error && data) {
        const rawRows = data as Record<string, unknown>[];
        const list = rawRows.map((r) => normalizeBillRow(r));
        // Heal any already-delivered bills in Supabase that still have balance > 0
        for (const r of rawRows) {
          if (r.status === 'Delivered' && Number(r.balance || 0) > 0) {
            const billNo = Number(r.bill_no);
            const net = Number(r.net_amount || 0);
            void client
              .from('bills')
              .update({ advance: net, balance: 0 })
              .eq('bill_no', billNo);
          }
        }
        writeLocalBills(list);
        return list;
      }
    } catch {
      // fallback to local cache
    }
  }
  return readLocalBills().sort((a, b) => b.bill_no - a.bill_no);
}

export async function updateBillStatus(
  billNo: number,
  status: OrderStatus
): Promise<Bill | null> {
  const client = getSupabaseClient();
  const localBills = readLocalBills();
  const localBill = localBills.find((b) => b.bill_no === billNo) || null;

  let nextAdvance: number | undefined;
  let nextBalance: number | undefined;
  let deliveredAt: string | null | undefined;

  if (client && isBrowserOnline()) {
    try {
      const { data: existing, error: fetchErr } = await client
        .from('bills')
        .select('status, net_amount, advance, balance')
        .eq('bill_no', billNo)
        .single();

      if (!fetchErr && existing) {
        const prevStatus = (existing.status as OrderStatus) || 'Received';
        const net = Number(existing.net_amount || 0);
        const prevAdv = Number(existing.advance || 0);
        const prevBal = Number(existing.balance || 0);

        if (status === 'Delivered') {
          if (prevStatus !== 'Delivered') {
            savePreDeliverySnapshot(billNo, prevAdv, prevBal);
          }
          nextAdvance = net;
          nextBalance = 0;
          deliveredAt = new Date().toISOString();
        } else if (prevStatus === 'Delivered') {
          const snap = popPreDeliverySnapshot(billNo);
          if (snap) {
            nextAdvance = snap.advance;
            nextBalance = Math.max(0, net - snap.advance);
          } else {
            nextAdvance = prevAdv;
            nextBalance = Math.max(0, net - prevAdv);
          }
          deliveredAt = null;
        }

        const updatePayload: Record<string, unknown> = { status };
        if (nextAdvance !== undefined && nextBalance !== undefined) {
          updatePayload.advance = nextAdvance;
          updatePayload.balance = nextBalance;
        }

        const { data, error } = await client
          .from('bills')
          .update(updatePayload)
          .eq('bill_no', billNo)
          .select()
          .single();

        if (!error && data) {
          const updated = normalizeBillRow(data as Record<string, unknown>);
          updated.delivered_at = deliveredAt ?? null;
          const cached = readLocalBills();
          writeLocalBills(
            cached.map((b) => (b.bill_no === billNo ? updated : b))
          );
          return updated;
        }
      }
    } catch {
      // fallback to local + offline queue
    }
  }

  if (!localBill) return null;

  const net = localBill.net_amount;
  if (status === 'Delivered') {
    if (localBill.status !== 'Delivered') {
      savePreDeliverySnapshot(billNo, localBill.advance, localBill.balance);
    }
    nextAdvance = net;
    nextBalance = 0;
    deliveredAt = new Date().toISOString();
  } else if (localBill.status === 'Delivered') {
    const snap = popPreDeliverySnapshot(billNo);
    if (snap) {
      nextAdvance = snap.advance;
      nextBalance = Math.max(0, net - snap.advance);
    } else {
      nextAdvance = localBill.advance;
      nextBalance = Math.max(0, net - localBill.advance);
    }
    deliveredAt = null;
  } else {
    nextAdvance = localBill.advance;
    nextBalance = localBill.balance;
    deliveredAt = localBill.delivered_at ?? null;
  }

  const updatedLocal: Bill = {
    ...localBill,
    status,
    advance: nextAdvance,
    balance: nextBalance,
    delivered_at: deliveredAt,
  };

  writeLocalBills(
    localBills.map((b) => (b.bill_no === billNo ? updatedLocal : b))
  );

  if (client) {
    const queue = readPendingSyncQueue().filter(
      (q) => !(q.type === 'status' && q.billNo === billNo)
    );
    queue.push({
      id: generateUuid(),
      type: 'status',
      billNo,
      localBillNo: billNo,
      status,
      advance: nextAdvance,
      balance: nextBalance,
      createdAt: new Date().toISOString(),
    });
    writePendingSyncQueue(queue);
  }

  return updatedLocal;
}

export async function settleBillBalance(billNo: number): Promise<Bill | null> {
  const client = getSupabaseClient();
  if (client && isBrowserOnline()) {
    try {
      const { data: existing, error: fetchErr } = await client
        .from('bills')
        .select('net_amount')
        .eq('bill_no', billNo)
        .single();
      if (!fetchErr && existing) {
        const net = Number(existing.net_amount || 0);
        const { data, error } = await client
          .from('bills')
          .update({ advance: net, balance: 0 })
          .eq('bill_no', billNo)
          .select()
          .single();
        if (!error && data) {
          const updated = normalizeBillRow(data as Record<string, unknown>);
          const cached = readLocalBills();
          writeLocalBills(
            cached.map((b) => (b.bill_no === billNo ? updated : b))
          );
          return updated;
        }
      }
    } catch {
      // fallback
    }
  }

  const bills = readLocalBills();
  const idx = bills.findIndex((b) => b.bill_no === billNo);
  if (idx === -1) return null;
  const net = bills[idx].net_amount;
  bills[idx] = { ...bills[idx], advance: net, balance: 0 };
  writeLocalBills(bills);
  return bills[idx];
}

export function clearDemoData(): void {
  window.localStorage.removeItem(LS_CUSTOMERS_KEY);
  window.localStorage.removeItem(LS_BILLS_KEY);
  window.localStorage.removeItem(LS_PENDING_SYNC_KEY);
}

export async function uploadBillPdfAndSaveUrl(
  billNo: number,
  blob: Blob,
  filename: string
): Promise<{ pdfUrl: string | null; error?: string }> {
  const client = getSupabaseClient();
  if (!client || !isBrowserOnline()) {
    return { pdfUrl: null, error: 'Offline or Supabase not configured' };
  }

  try {
    const storagePath = `receipts/${filename}`;
    const { error: uploadErr } = await client.storage
      .from('bills-pdf')
      .upload(storagePath, blob, {
        contentType: 'application/pdf',
        upsert: true,
      });

    if (uploadErr) {
      return { pdfUrl: null, error: uploadErr.message };
    }

    const { data: pubData } = client.storage
      .from('bills-pdf')
      .getPublicUrl(storagePath);

    const pdfUrl = pubData?.publicUrl || null;
    if (pdfUrl) {
      const { error: updErr } = await client
        .from('bills')
        .update({ pdf_url: pdfUrl })
        .eq('bill_no', billNo);

      if (updErr) {
        return { pdfUrl, error: updErr.message };
      }
    }

    return { pdfUrl };
  } catch (err) {
    return {
      pdfUrl: null,
      error: err instanceof Error ? err.message : 'PDF upload failed',
    };
  }
}

export async function sendWhatsAppBillViaEdgeFunction(params: {
  billNo: number;
  phone: string;
  customerName: string;
  totalPieces: number;
  netAmount: number;
  balance: number;
  dueDate: string;
  pdfUrl: string;
  filename?: string;
}): Promise<{ sent: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client || !isBrowserOnline()) {
    return { sent: false, error: 'Offline or Supabase not configured' };
  }

  try {
    const { data, error } = await client.functions.invoke('send-whatsapp-bill', {
      body: {
        phone: params.phone,
        customerName: params.customerName,
        billNo: formatBillNo(params.billNo),
        totalPieces: params.totalPieces,
        netAmount: formatMoney(params.netAmount),
        balance: formatMoney(params.balance),
        dueDate: formatDateDDMMYYYY(params.dueDate),
        pdfUrl: params.pdfUrl,
        filename: params.filename,
      },
    });

    if (error) {
      return { sent: false, error: error.message };
    }

    if (!data?.success) {
      return {
        sent: false,
        error: data?.error || 'WhatsApp API did not return success',
      };
    }

    await client
      .from('bills')
      .update({ whatsapp_sent: true })
      .eq('bill_no', params.billNo);

    return { sent: true };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Failed to invoke Edge Function',
    };
  }
}

let syncInProgress = false;

export async function syncPendingBills(
  onProgress?: (remaining: number) => void
): Promise<{ syncedCount: number; remainingCount: number; error?: string }> {
  const client = getSupabaseClient();
  const queue = readPendingSyncQueue();
  if (syncInProgress || !client || !isBrowserOnline() || queue.length === 0) {
    return { syncedCount: 0, remainingCount: queue.length };
  }

  syncInProgress = true;
  let syncedCount = 0;

  try {
    for (const item of queue) {
      try {
        if (item.type === 'status' && item.billNo && item.status) {
          const statusPayload: Record<string, unknown> = { status: item.status };
          if (item.advance !== undefined && item.balance !== undefined) {
            statusPayload.advance = item.advance;
            statusPayload.balance = item.balance;
          }
          const { data, error } = await client
            .from('bills')
            .update(statusPayload)
            .eq('bill_no', item.billNo)
            .select()
            .single();
          if (error) throw error;
          const syncedStatusBill = normalizeBillRow(data as Record<string, unknown>);
          const remainingQueue = readPendingSyncQueue().filter(
            (q) => q.id !== item.id
          );
          writePendingSyncQueue(remainingQueue);
          const cachedBills = readLocalBills().map((b) =>
            b.bill_no === syncedStatusBill.bill_no ? syncedStatusBill : b
          );
          writeLocalBills(cachedBills);
          syncedCount += 1;
          onProgress?.(remainingQueue.length);
          continue;
        }

        if (!item.input) {
          const remainingQueue = readPendingSyncQueue().filter(
            (q) => q.id !== item.id
          );
          writePendingSyncQueue(remainingQueue);
          continue;
        }

        const syncedBill =
          item.type === 'update' && item.billNo
            ? await updateBillInSupabase(client, item.billNo, item.input)
            : await saveBillToSupabase(client, item.input);

        // Generate 2-page A6 PDF and upload to Supabase Storage
        const { blob, filename } = await generateA6ReceiptPdfBlob({
          billNo: syncedBill.bill_no,
          customerName: syncedBill.customer_name,
          customerPhone: syncedBill.customer_phone,
          bookingDate: syncedBill.booking_date,
          dueDate: syncedBill.due_date,
          items: syncedBill.items,
          totalQty: syncedBill.total_qty,
          subTotal: syncedBill.sub_total,
          additionalCharges: syncedBill.additional_charges,
          discount: syncedBill.discount,
          netAmount: syncedBill.net_amount,
          advance: syncedBill.advance,
          balance: syncedBill.balance,
        });

        await uploadBillPdfAndSaveUrl(syncedBill.bill_no, blob, filename);

        // Remove this item from pending sync queue
        const remainingQueue = readPendingSyncQueue().filter(
          (q) => q.id !== item.id
        );
        writePendingSyncQueue(remainingQueue);

        // Update local bills cache (replace local temporary bill if needed)
        const cachedBills = readLocalBills().filter(
          (b) => b.bill_no !== item.localBillNo && b.bill_no !== syncedBill.bill_no
        );
        writeLocalBills([syncedBill, ...cachedBills]);

        syncedCount += 1;
        onProgress?.(remainingQueue.length);
      } catch (err) {
        return {
          syncedCount,
          remainingCount: readPendingSyncQueue().length,
          error: err instanceof Error ? err.message : 'Sync interrupted',
        };
      }
    }

    if (syncedCount > 0) {
      await Promise.all([fetchAllCustomers(), fetchAllBills()]);
    }

    return { syncedCount, remainingCount: readPendingSyncQueue().length };
  } finally {
    syncInProgress = false;
  }
}
