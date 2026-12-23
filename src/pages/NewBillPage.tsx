import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  Eye,
  FileDown,
  Lock,
  MessageCircle,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { ClothNameInput } from '../components/ClothNameInput';
import { type ReceiptPreviewData } from '../components/ReceiptCards';
import { ORDER_STATUSES, SERVICE_OPTIONS } from '../constants';
import {
  fetchAllBills,
  fetchAllCustomers,
  getNextBillNo,
  lookupCustomerByPhone,
  saveBill,
  sendWhatsAppBillViaEdgeFunction,
  updateBill,
  uploadBillPdfAndSaveUrl,
} from '../lib/dataService';
import type { Bill, BillItem, Customer, OrderStatus, ServiceCode } from '../types';
import {
  addDaysISO,
  buildPdfFilename,
  formatBillNo,
  formatMoney,
  getTodayISO,
  sanitizePhone,
} from '../utils/format';
import {
  generateA6ReceiptPdf,
  generateA6ReceiptPdfBlob,
} from '../utils/pdfExport';
import { buildWhatsAppBillUrl } from '../utils/whatsapp';

interface FormItemRow {
  id: string;
  serviceCode: ServiceCode;
  clothName: string;
  qty: string;
  rate: string;
}

type PaymentMode = 'Cash' | 'UPI' | 'Card';

const DEFAULT_GARMENTS = [
  // Men's Wear
  'SHIRT', 'T-SHIRT', 'PANT', 'JEANS', 'TROUSERS', 'SHORTS', 'VESHTI', 'DHOTI',
  'LUNGI', 'VEST', 'KURTA', 'PAJAMA', 'KURTA PAJAMA', 'SHERWANI', 'COAT',
  'BLAZER', 'SUIT (2 PCS)', 'SUIT (3 PCS)', 'WAISTCOAT', 'JACKET', 'SWEATER',
  'HOODIE', 'TRACK PANT', 'SAFARI TOP', 'SAFARI BOTTOM', 'TIE', 'MUFFLER',
  // Women's Wear
  'SAREE', 'SAREE PATTU', 'SAREE SILK', 'SAREE COTTON', 'SAREE FANCY',
  'SAREE DESIGNER', 'BLOUSE', 'BLOUSE DESIGNER', 'CHUDIDHAR', 'SALWAR',
  'KAMEEZ', 'KURTI', 'DUPATTA', 'SHAWL', 'LEHENGA', 'CHOLI', 'SKIRT',
  'TOP', 'FROCK', 'GOWN', 'MAXI', 'NIGHTY', 'LEGGINGS', 'PALAZZO',
  'PAAVADAI', 'PAAVADAI PATTU', 'BURKHA', 'HIJAB', 'ABAYA',
  // Kids' Wear
  'KIDS SHIRT', 'KIDS PANT', 'KIDS FROCK', 'KIDS SUIT', 'UNIFORM',
  // Home & Linen
  'BEDSHEET DBL', 'BEDSHEET SNGL', 'BEDCOVER DBL', 'BEDCOVER SNGL',
  'BEDSPREAD SNGL', 'BEDSPREAD DBL', 'BLANKET SINGLE', 'BLANKET DOUBLE',
  'COMFORTER', 'QUILT', 'PILLOW CVR', 'CUSHION COVER',
  'CURTAIN', 'SOFA COVER', 'TABLE CLOTH', 'TOWEL', 'BATHROBE', 'MAT',
  // Accessories & Others
  'CAP', 'SCARF', 'HANDKERCHIEF', 'SHOES', 'SOFT TOY', 'BAG',
];

function createEmptyRow(): FormItemRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    serviceCode: 'DC',
    clothName: '',
    qty: '1',
    rate: '',
  };
}

interface NewBillPageProps {
  editBill?: Bill | null;
  prefillCustomer?: { phone: string; name: string } | null;
  onCancelEdit?: () => void;
  onPreviewBill?: (billNo: number) => void;
  onBillSaved?: () => void;
  onBillSavedAndRedirect?: (billNo: number, isUpdate: boolean) => void;
}

export const NewBillPage: React.FC<NewBillPageProps> = ({
  editBill = null,
  prefillCustomer = null,
  onCancelEdit,
  onPreviewBill,
  onBillSaved,
  onBillSavedAndRedirect,
}) => {
  const isEditMode = Boolean(editBill);
  const today = getTodayISO();

  const [billNo, setBillNo] = useState<number>(1);
  const [customerPhone, setCustomerPhone] = useState<string>('');
  const [customerName, setCustomerName] = useState<string>('');
  const [existingCustomer, setExistingCustomer] = useState<Customer | null>(null);
  const [pastBillsCount, setPastBillsCount] = useState<number>(0);
  const [editNameEnabled, setEditNameEnabled] = useState<boolean>(false);
  const [lookingUpCustomer, setLookingUpCustomer] = useState<boolean>(false);
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [activeDropdown, setActiveDropdown] = useState<'phone' | 'name' | null>(null);
  const [dropdownHighlight, setDropdownHighlight] = useState<number>(-1);

  const [bookingDate, setBookingDate] = useState<string>(today);
  const [dueDate, setDueDate] = useState<string>(addDaysISO(today, 5));

  const [rows, setRows] = useState<FormItemRow[]>([createEmptyRow()]);
  const [additionalCharges, setAdditionalCharges] = useState<string>('0');
  const [discount, setDiscount] = useState<string>('0');
  const [advance, setAdvance] = useState<string>('0');
  const [paymentMode, setPaymentMode] = useState<PaymentMode>('Cash');
  const [deliveryStatus, setDeliveryStatus] = useState<OrderStatus>('Received');
  const [savedGarments, setSavedGarments] = useState<string[]>([]);

  const [saving, setSaving] = useState<boolean>(false);
  const [retryingWa, setRetryingWa] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [savedBanner, setSavedBanner] = useState<{
    bill: Bill;
    filename: string;
    mode: 'supabase' | 'offline' | 'demo';
    pdfUrl: string | null;
    whatsappSent: boolean;
    whatsappError?: string;
    isUpdate?: boolean;
  } | null>(null);

  // Refs for keyboard-first Enter navigation
  const phoneRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const dueDateRef = useRef<HTMLInputElement>(null);
  const additionalChargesRef = useRef<HTMLInputElement>(null);
  const discountRef = useRef<HTMLInputElement>(null);
  const advanceRef = useRef<HTMLInputElement>(null);
  const paymentModeRef = useRef<HTMLSelectElement>(null);
  const saveButtonRef = useRef<HTMLButtonElement>(null);

  const clothRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const serviceRefs = useRef<Map<string, HTMLSelectElement>>(new Map());
  const qtyRefs = useRef<Map<string, HTMLInputElement>>(new Map());
  const rateRefs = useRef<Map<string, HTMLInputElement>>(new Map());

  const loadNextBillNo = useCallback(async () => {
    const next = await getNextBillNo();
    setBillNo(next);
  }, []);

  const loadCustomersList = useCallback(async () => {
    const list = await fetchAllCustomers();
    setAllCustomers(list);
  }, []);

  const loadSavedGarments = useCallback(async () => {
    try {
      const bills = await fetchAllBills();
      const unique = new Set<string>();
      for (const b of bills) {
        for (const item of b.items) {
          const name = (item.clothName || '').trim().toUpperCase();
          if (name) unique.add(name);
        }
      }
      setSavedGarments(Array.from(unique));
    } catch {
      // ignore fetch errors for autocomplete
    }
  }, []);

  const mergedGarments = useMemo(() => {
    const seen = new Set<string>();
    const merged: string[] = [];
    for (const g of [...DEFAULT_GARMENTS, ...savedGarments]) {
      const clean = g.trim().toUpperCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        merged.push(clean);
      }
    }
    return merged;
  }, [savedGarments]);

  const performCustomerLookup = useCallback(async (phoneValue: string) => {
    const clean = sanitizePhone(phoneValue);
    if (clean.length < 10) {
      if (clean.length === 0) {
        setExistingCustomer(null);
        setPastBillsCount(0);
        setEditNameEnabled(false);
      }
      return;
    }

    setLookingUpCustomer(true);
    try {
      const res = await lookupCustomerByPhone(clean);
      if (res.customer) {
        setExistingCustomer(res.customer);
        setPastBillsCount(res.pastBillsCount);
        setCustomerName(res.customer.name);
        setEditNameEnabled(false);
      } else {
        setExistingCustomer(null);
        setPastBillsCount(0);
        setEditNameEnabled(false);
      }
    } finally {
      setLookingUpCustomer(false);
    }
  }, []);

  useEffect(() => {
    loadCustomersList();
    loadSavedGarments();
    if (editBill) {
      setBillNo(editBill.bill_no);
      setCustomerPhone(editBill.customer_phone);
      setCustomerName(editBill.customer_name);
      setExistingCustomer(null);
      setPastBillsCount(0);
      setEditNameEnabled(true);
      setBookingDate(editBill.booking_date || today);
      setDueDate(editBill.due_date || addDaysISO(today, 5));
      setRows(
        editBill.items.length > 0
          ? editBill.items.map((item) => ({
              id: item.id || `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
              serviceCode: item.serviceCode,
              clothName: item.clothName,
              qty: String(item.qty),
              rate: String(item.rate),
            }))
          : [createEmptyRow()]
      );
      setAdditionalCharges(String(editBill.additional_charges ?? 0));
      setDiscount(String(editBill.discount ?? 0));
      setAdvance(String(editBill.advance ?? 0));
      setPaymentMode(editBill.payment_mode || 'Cash');
      setDeliveryStatus(editBill.status || 'Received');
      setSavedBanner(null);
      setErrorMsg('');
      return;
    }

    if (prefillCustomer) {
      loadNextBillNo();
      setCustomerPhone(prefillCustomer.phone);
      setCustomerName(prefillCustomer.name);
      setDeliveryStatus('Received');
      performCustomerLookup(prefillCustomer.phone);
      setSavedBanner(null);
      setErrorMsg('');
      return;
    }

    loadNextBillNo();
    setDeliveryStatus('Received');
    phoneRef.current?.focus();
  }, [editBill, prefillCustomer, loadNextBillNo, loadCustomersList, loadSavedGarments, performCustomerLookup, today]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const clean = sanitizePhone(e.target.value);
    setCustomerPhone(clean);
    setErrorMsg('');
    setActiveDropdown(clean.length > 0 ? 'phone' : null);
    setDropdownHighlight(-1);
    if (clean.length === 10) {
      performCustomerLookup(clean);
    } else {
      setExistingCustomer(null);
      setPastBillsCount(0);
      setEditNameEnabled(false);
    }
  };

  const handlePhoneBlur = () => {
    setActiveDropdown((prev) => (prev === 'phone' ? null : prev));
    setDropdownHighlight(-1);
    if (customerPhone.length >= 10) {
      performCustomerLookup(customerPhone);
    }
  };

  const filterMatchingCustomers = useCallback(
    (query: string): Customer[] => {
      const q = query.trim().toLowerCase();
      if (!q) return [];
      return allCustomers
        .filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q)
        )
        .slice(0, 8);
    },
    [allCustomers]
  );

  const phoneMatches = useMemo(
    () =>
      activeDropdown === 'phone'
        ? filterMatchingCustomers(customerPhone)
        : [],
    [activeDropdown, customerPhone, filterMatchingCustomers]
  );

  const nameMatches = useMemo(
    () =>
      activeDropdown === 'name' && !(existingCustomer && !editNameEnabled)
        ? filterMatchingCustomers(customerName)
        : [],
    [
      activeDropdown,
      customerName,
      existingCustomer,
      editNameEnabled,
      filterMatchingCustomers,
    ]
  );

  const focusNext = (el: HTMLElement | null | undefined) => {
    if (!el) return;
    el.focus();
    if (el instanceof HTMLInputElement && el.type !== 'date') {
      el.select();
    }
  };

  const handleEnterMove = (
    e: React.KeyboardEvent,
    nextEl: HTMLElement | null | undefined
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      focusNext(nextEl);
    }
  };

  const handleSelectSuggestedCustomer = async (cust: Customer) => {
    setCustomerPhone(cust.phone);
    setCustomerName(cust.name);
    setExistingCustomer(cust);
    setEditNameEnabled(false);
    setActiveDropdown(null);
    setDropdownHighlight(-1);
    setErrorMsg('');

    const firstRowId = rows[0]?.id;
    setTimeout(() => {
      focusNext(firstRowId ? clothRefs.current.get(firstRowId) : null);
    }, 0);

    const res = await lookupCustomerByPhone(cust.phone);
    if (res.customer) {
      setExistingCustomer(res.customer);
      setPastBillsCount(res.pastBillsCount);
    }
  };

  const handleBookingDateChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setBookingDate(val);
    if (val) {
      setDueDate(addDaysISO(val, 5));
    }
  };

  const updateRow = (id: string, patch: Partial<FormItemRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
    setErrorMsg('');
  };

  const addRow = (): string => {
    const newRow = createEmptyRow();
    setRows((prev) => [...prev, newRow]);
    return newRow.id;
  };

  const removeRow = (id: string) => {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : prev));
  };

  const computedItems: BillItem[] = useMemo(() => {
    return rows.map((r) => {
      const qty = Math.max(0, Number(r.qty) || 0);
      const rate = Math.max(0, Number(r.rate) || 0);
      return {
        id: r.id,
        serviceCode: r.serviceCode,
        clothName: r.clothName.trim().toUpperCase(),
        qty,
        rate,
        amount: qty * rate,
      };
    });
  }, [rows]);

  const totals = useMemo(() => {
    const totalQty = computedItems.reduce((sum, item) => sum + item.qty, 0);
    const subTotal = computedItems.reduce((sum, item) => sum + item.amount, 0);
    const addl = Math.max(0, Number(additionalCharges) || 0);
    const disc = Math.max(0, Number(discount) || 0);
    const netAmount = Math.max(0, subTotal + addl - disc);
    const isDelivered = deliveryStatus === 'Delivered';
    const adv = isDelivered ? netAmount : Math.max(0, Number(advance) || 0);
    const balance = isDelivered ? 0 : Math.max(0, netAmount - adv);

    return {
      totalQty,
      subTotal,
      additionalCharges: addl,
      discount: disc,
      netAmount,
      advance: adv,
      balance,
    };
  }, [computedItems, additionalCharges, discount, advance, deliveryStatus]);

  const previewData: ReceiptPreviewData = useMemo(
    () => ({
      billNo: savedBanner ? savedBanner.bill.bill_no : billNo,
      customerName: customerName.trim(),
      customerPhone,
      bookingDate,
      dueDate,
      items: computedItems,
      ...totals,
    }),
    [
      savedBanner,
      billNo,
      customerName,
      customerPhone,
      bookingDate,
      dueDate,
      computedItems,
      totals,
    ]
  );

  const resetForNextBill = async () => {
    setCustomerPhone('');
    setCustomerName('');
    setExistingCustomer(null);
    setPastBillsCount(0);
    setEditNameEnabled(false);
    const nowToday = getTodayISO();
    setBookingDate(nowToday);
    setDueDate(addDaysISO(nowToday, 5));
    setRows([createEmptyRow()]);
    setAdditionalCharges('0');
    setDiscount('0');
    setAdvance('0');
    setPaymentMode('Cash');
    setDeliveryStatus('Received');
    setErrorMsg('');
    setSavedBanner(null);
    await loadNextBillNo();
    setTimeout(() => phoneRef.current?.focus(), 0);
  };

  const handleSaveAndPdf = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (customerPhone.length !== 10) {
      setErrorMsg('Please enter a valid 10-digit Customer Phone.');
      phoneRef.current?.focus();
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg('Please enter Customer Name.');
      nameRef.current?.focus();
      return;
    }

    const validItems = computedItems.filter(
      (item) => item.clothName !== '' && item.qty > 0
    );
    if (validItems.length === 0) {
      setErrorMsg('Please add at least one garment item with Qty > 0.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        customerName: customerName.trim(),
        customerPhone,
        updateExistingCustomerName: isEditMode ? true : editNameEnabled,
        bookingDate,
        dueDate,
        items: validItems,
        totalQty: totals.totalQty,
        subTotal: totals.subTotal,
        additionalCharges: totals.additionalCharges,
        discount: totals.discount,
        netAmount: totals.netAmount,
        advance: totals.advance,
        balance: totals.balance,
        paymentMode,
        status: isEditMode ? deliveryStatus : 'Received',
      };

      const { bill, mode } =
        isEditMode && editBill
          ? await updateBill(editBill.bill_no, payload)
          : await saveBill(payload);

      const pdfData: ReceiptPreviewData = {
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
      };

      const filename = buildPdfFilename(bill.customer_name, bill.bill_no);
      let pdfUrl: string | null = null;
      let whatsappSent = false;
      let whatsappError: string | undefined;

      if (mode === 'supabase') {
        const { blob } = await generateA6ReceiptPdfBlob(pdfData);
        const uploadRes = await uploadBillPdfAndSaveUrl(
          bill.bill_no,
          blob,
          filename
        );
        pdfUrl = uploadRes.pdfUrl;
        if (uploadRes.error && !pdfUrl) {
          whatsappError = `PDF upload failed: ${uploadRes.error}`;
        } else if (pdfUrl && !isEditMode) {
          const waRes = await sendWhatsAppBillViaEdgeFunction({
            billNo: bill.bill_no,
            phone: bill.customer_phone,
            customerName: bill.customer_name,
            totalPieces: bill.total_qty,
            netAmount: bill.net_amount,
            balance: bill.balance,
            dueDate: bill.due_date,
            pdfUrl,
            filename,
          });
          whatsappSent = waRes.sent;
          whatsappError = waRes.error;
        }

        if (!isEditMode) {
          const waUrl = buildWhatsAppBillUrl({
            phone: bill.customer_phone,
            customerName: bill.customer_name,
            billNo: bill.bill_no,
            totalPieces: bill.total_qty,
            netAmount: bill.net_amount,
            advance: bill.advance,
            balance: bill.balance,
            dueDate: bill.due_date,
            pdfUrl,
          });
          window.open(waUrl, '_blank', 'noopener,noreferrer');
        }
      } else if (mode === 'offline') {
        whatsappError =
          'Offline Mode: Bill & PDF saved locally and queued for automatic Supabase sync when internet returns.';
      } else {
        whatsappError =
          'Demo Mode: Connect Supabase to upload PDF & send via Edge Function.';
      }

      setSavedBanner({
        bill: { ...bill, pdf_url: pdfUrl, whatsapp_sent: whatsappSent },
        filename,
        mode,
        pdfUrl,
        whatsappSent,
        whatsappError,
        isUpdate: isEditMode,
      });
      setBillNo(isEditMode ? bill.bill_no : bill.bill_no + 1);
      loadCustomersList();
      loadSavedGarments();
      onBillSaved?.();
      onBillSavedAndRedirect?.(bill.bill_no, isEditMode);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Failed to save bill and generate PDF.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleRetryWhatsApp = async () => {
    if (!savedBanner) return;
    setRetryingWa(true);
    try {
      let pdfUrl = savedBanner.pdfUrl;
      if (!pdfUrl) {
        const { blob, filename } = await generateA6ReceiptPdfBlob(previewData);
        const uploadRes = await uploadBillPdfAndSaveUrl(
          savedBanner.bill.bill_no,
          blob,
          filename
        );
        pdfUrl = uploadRes.pdfUrl;
        if (!pdfUrl) {
          setSavedBanner((prev) =>
            prev
              ? {
                  ...prev,
                  whatsappError: uploadRes.error || 'PDF upload failed',
                }
              : prev
          );
          return;
        }
      }

      const waRes = await sendWhatsAppBillViaEdgeFunction({
        billNo: savedBanner.bill.bill_no,
        phone: savedBanner.bill.customer_phone,
        customerName: savedBanner.bill.customer_name,
        totalPieces: savedBanner.bill.total_qty,
        netAmount: savedBanner.bill.net_amount,
        balance: savedBanner.bill.balance,
        dueDate: savedBanner.bill.due_date,
        pdfUrl,
        filename: savedBanner.filename,
      });

      setSavedBanner((prev) =>
        prev
          ? {
              ...prev,
              pdfUrl,
              whatsappSent: waRes.sent,
              whatsappError: waRes.error,
            }
          : prev
      );
      if (waRes.sent) {
        onBillSaved?.();
      }
    } finally {
      setRetryingWa(false);
    }
  };

  const handleWhatsAppShare = () => {
    const phone = sanitizePhone(customerPhone);
    if (phone.length !== 10) {
      setErrorMsg('Enter a 10-digit Customer Phone to share via WhatsApp.');
      return;
    }
    const activeBillNo = savedBanner ? savedBanner.bill.bill_no : billNo;
    const url = buildWhatsAppBillUrl({
      phone,
      customerName: customerName.trim(),
      billNo: activeBillNo,
      totalPieces: totals.totalQty,
      netAmount: totals.netAmount,
      advance: totals.advance,
      balance: totals.balance,
      dueDate,
      pdfUrl: savedBanner?.pdfUrl ?? null,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="mx-auto max-w-5xl p-4 sm:p-6">
      {/* Edit Mode Banner */}
      {isEditMode && editBill && (
        <div className="bento-accent-amber mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Edit3 className="h-4 w-4 shrink-0" />
            <div>
              <p className="text-xs font-extrabold sm:text-sm">
                Editing Bill #{formatBillNo(editBill.bill_no)}
              </p>
              <p className="text-[11px] font-medium opacity-85">
                Original Bill No is locked. Saving will update this existing bill without creating a duplicate.
              </p>
            </div>
          </div>
          {onCancelEdit && (
            <button
              type="button"
              onClick={onCancelEdit}
              className="rounded-lg border border-[var(--accent-amber-border)] bg-[var(--bg-surface)] px-3 py-1.5 text-xs font-bold text-[var(--accent-amber-text)] hover:opacity-90"
            >
              Cancel Edit
            </button>
          )}
        </div>
      )}

      {/* Saved / Updated Success Banner */}
      {savedBanner && (
        <div className="bento-accent-emerald mb-4 flex flex-col gap-3 rounded-xl p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16A34A]" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-bold sm:text-sm">
                  Bill #{formatBillNo(savedBanner.bill.bill_no)}{' '}
                  {savedBanner.isUpdate ? 'updated' : 'saved'} (
                  {savedBanner.mode === 'supabase'
                    ? 'Online • Synced'
                    : savedBanner.mode === 'offline'
                      ? 'Offline • Queued'
                      : 'Demo Mode'}
                  ) — <span className="font-mono">{savedBanner.filename}</span>
                </p>
                {savedBanner.whatsappSent && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#16A34A] px-2.5 py-0.5 text-[11px] font-bold text-white">
                    WhatsApp Sent ✓
                  </span>
                )}
              </div>
              {savedBanner.whatsappError && !savedBanner.whatsappSent && (
                <p className="mt-0.5 text-xs font-medium text-amber-800">
                  {savedBanner.whatsappError}
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onPreviewBill && (
              <button
                type="button"
                onClick={() => onPreviewBill(savedBanner.bill.bill_no)}
                className="inline-flex items-center gap-1.5 rounded-[6px] border border-emerald-300 bg-white px-3.5 py-1.5 text-xs font-bold text-[#15803D] hover:bg-emerald-50"
              >
                <Eye className="h-3.5 w-3.5" />
                {savedBanner.isUpdate
                  ? 'Preview / Print Updated Bill'
                  : 'Preview / Print'}
              </button>
            )}
            {!savedBanner.whatsappSent && savedBanner.mode === 'supabase' && (
              <button
                type="button"
                disabled={retryingWa}
                onClick={handleRetryWhatsApp}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50"
              >
                <RotateCcw className={`h-3.5 w-3.5 ${retryingWa ? 'animate-spin' : ''}`} />
                {retryingWa ? 'Sending...' : 'Retry WhatsApp'}
              </button>
            )}
            {!savedBanner.isUpdate && (
              <button
                type="button"
                onClick={resetForNextBill}
                className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#16A34A] px-3.5 py-1.5 text-xs font-bold text-white hover:bg-[#15803D]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Next Bill
              </button>
            )}
          </div>
        </div>
      )}

      <form
        onSubmit={handleSaveAndPdf}
        className="bento-card overflow-hidden"
      >
          {/* SECTION 1: PLACE NEW ORDER (Customer & Booking) */}
          <div className="p-5">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold text-slate-900 dark:text-[#F9FAFB]">
                {isEditMode ? 'Edit Order' : 'Place New Order'}
              </h2>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                  isEditMode
                    ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-300/30 dark:bg-amber-400/15 dark:text-[#FDE047]'
                    : 'border-emerald-200 bg-[#ECFDF5] text-[#15803D] dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-[#86EFAC]'
                }`}
              >
                {isEditMode && <Lock className="h-3 w-3" />}
                Bill No:{' '}
                <span className="font-mono font-extrabold">
                  #{formatBillNo(savedBanner ? savedBanner.bill.bill_no : billNo)}
                </span>
              </span>
            </div>

            <div className="grid grid-cols-1 gap-x-6 gap-y-3.5 md:grid-cols-2">
              {/* Customer Phone */}
              <div className="relative flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
                <label className="w-32 shrink-0 pt-2.5 text-xs font-semibold text-slate-700">
                  Customer Phone <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex-1">
                  <input
                    ref={phoneRef}
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={customerPhone}
                    onChange={handlePhoneChange}
                    onFocus={() => {
                      if (customerPhone.trim()) setActiveDropdown('phone');
                    }}
                    onBlur={handlePhoneBlur}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowDown' && phoneMatches.length > 0) {
                        e.preventDefault();
                        setActiveDropdown('phone');
                        setDropdownHighlight((prev) =>
                          prev < phoneMatches.length - 1 ? prev + 1 : 0
                        );
                        return;
                      }
                      if (e.key === 'ArrowUp' && phoneMatches.length > 0) {
                        e.preventDefault();
                        setActiveDropdown('phone');
                        setDropdownHighlight((prev) =>
                          prev > 0 ? prev - 1 : phoneMatches.length - 1
                        );
                        return;
                      }
                      if (e.key === 'Escape') {
                        setActiveDropdown(null);
                        setDropdownHighlight(-1);
                        return;
                      }
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        if (
                          activeDropdown === 'phone' &&
                          dropdownHighlight >= 0 &&
                          phoneMatches[dropdownHighlight]
                        ) {
                          handleSelectSuggestedCustomer(phoneMatches[dropdownHighlight]);
                          return;
                        }
                        setActiveDropdown(null);
                        setDropdownHighlight(-1);
                        if (existingCustomer && !editNameEnabled) {
                          const firstRowId = rows[0]?.id;
                          focusNext(firstRowId ? clothRefs.current.get(firstRowId) : null);
                        } else {
                          focusNext(nameRef.current);
                        }
                      }
                    }}
                    placeholder="10-digit mobile"
                    autoFocus
                    className="pos-input h-10 w-full px-3 font-mono text-sm font-bold placeholder:font-sans placeholder:text-xs placeholder:font-normal"
                  />
                  {activeDropdown === 'phone' && phoneMatches.length > 0 && (
                    <ul className="absolute left-0 right-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] py-1 shadow-lg">
                      {phoneMatches.map((cust, idx) => (
                        <li key={cust.id || cust.phone}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSuggestedCustomer(cust);
                            }}
                            className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                              idx === dropdownHighlight
                                ? 'bg-[#16A34A] text-white'
                                : 'text-slate-800 hover:bg-emerald-50'
                            }`}
                          >
                            <span className="font-bold uppercase">{cust.name}</span>
                            <span
                              className={`font-mono font-semibold ${
                                idx === dropdownHighlight
                                  ? 'text-emerald-100'
                                  : 'text-slate-500'
                              }`}
                            >
                              {cust.phone}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {lookingUpCustomer && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Checking customer...
                    </p>
                  )}
                  {existingCustomer && !lookingUpCustomer && (
                    <div className="bento-accent-emerald mt-1.5 inline-flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-semibold">
                      <UserCheck className="h-3 w-3" />
                      Existing Customer • {pastBillsCount} past{' '}
                      {pastBillsCount === 1 ? 'bill' : 'bills'}
                    </div>
                  )}
                </div>
              </div>

              {/* Customer Name */}
              <div className="relative flex flex-col gap-1 sm:flex-row sm:items-start sm:gap-3">
                <label className="w-32 shrink-0 pt-2.5 text-xs font-semibold text-slate-700">
                  Customer Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative flex-1">
                  <div className="relative flex items-center">
                    <input
                      ref={nameRef}
                      type="text"
                      value={customerName}
                      readOnly={Boolean(existingCustomer && !editNameEnabled)}
                      onChange={(e) => {
                        const val = e.target.value.toUpperCase();
                        setCustomerName(val);
                        setErrorMsg('');
                        setActiveDropdown(val.trim().length > 0 ? 'name' : null);
                        setDropdownHighlight(-1);
                      }}
                      onFocus={() => {
                        if (
                          customerName.trim() &&
                          !(existingCustomer && !editNameEnabled)
                        ) {
                          setActiveDropdown('name');
                        }
                      }}
                      onBlur={() => {
                        setActiveDropdown((prev) => (prev === 'name' ? null : prev));
                        setDropdownHighlight(-1);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'ArrowDown' && nameMatches.length > 0) {
                          e.preventDefault();
                          setActiveDropdown('name');
                          setDropdownHighlight((prev) =>
                            prev < nameMatches.length - 1 ? prev + 1 : 0
                          );
                          return;
                        }
                        if (e.key === 'ArrowUp' && nameMatches.length > 0) {
                          e.preventDefault();
                          setActiveDropdown('name');
                          setDropdownHighlight((prev) =>
                            prev > 0 ? prev - 1 : nameMatches.length - 1
                          );
                          return;
                        }
                        if (e.key === 'Escape') {
                          setActiveDropdown(null);
                          setDropdownHighlight(-1);
                          return;
                        }
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (
                            activeDropdown === 'name' &&
                            dropdownHighlight >= 0 &&
                            nameMatches[dropdownHighlight]
                          ) {
                            handleSelectSuggestedCustomer(nameMatches[dropdownHighlight]);
                            return;
                          }
                          setActiveDropdown(null);
                          setDropdownHighlight(-1);
                          const firstRowId = rows[0]?.id;
                          focusNext(
                            firstRowId ? clothRefs.current.get(firstRowId) : null
                          );
                        }
                      }}
                      placeholder="Full name"
                      className={`pos-input h-10 w-full px-3 text-sm font-bold uppercase placeholder:normal-case placeholder:text-xs placeholder:font-normal ${
                        existingCustomer && !editNameEnabled
                          ? 'cursor-not-allowed pr-20 opacity-85'
                          : 'pr-3'
                      }`}
                    />
                    {existingCustomer && (
                      <button
                        type="button"
                        onClick={() => setEditNameEnabled((v) => !v)}
                        className={`absolute right-1.5 inline-flex items-center gap-1 rounded px-2 py-1 text-[10px] font-bold transition-colors ${
                          editNameEnabled
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                        }`}
                      >
                        {editNameEnabled ? (
                          <>
                            <Lock className="h-2.5 w-2.5" /> Editing
                          </>
                        ) : (
                          <>
                            <Edit3 className="h-2.5 w-2.5" /> Edit
                          </>
                        )}
                      </button>
                    )}
                  </div>
                  {activeDropdown === 'name' && nameMatches.length > 0 && (
                    <ul className="absolute left-0 right-0 z-40 mt-1 max-h-60 overflow-y-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-surface)] py-1 shadow-lg">
                      {nameMatches.map((cust, idx) => (
                        <li key={cust.id || cust.phone}>
                          <button
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectSuggestedCustomer(cust);
                            }}
                            className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-xs transition-colors ${
                              idx === dropdownHighlight
                                ? 'bg-[#16A34A] text-white'
                                : 'text-[var(--text-primary)] hover:bg-[var(--accent-emerald-bg)]'
                            }`}
                          >
                            <span className="font-bold uppercase">{cust.name}</span>
                            <span
                              className={`font-mono font-semibold ${
                                idx === dropdownHighlight
                                  ? 'text-emerald-100'
                                  : 'text-[var(--text-muted)]'
                              }`}
                            >
                              {cust.phone}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Booking Date */}
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                <label className="w-32 shrink-0 text-xs font-semibold text-slate-700">
                  Booking Date
                </label>
                <input
                  type="date"
                  value={bookingDate}
                  onChange={handleBookingDateChange}
                  onKeyDown={(e) => handleEnterMove(e, dueDateRef.current)}
                  className="pos-input h-10 flex-1 px-3 text-xs font-semibold"
                />
              </div>

              {/* Due Date */}
              <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
                <label className="w-32 shrink-0 text-xs font-semibold text-slate-700">
                  Due Date
                </label>
                <input
                  ref={dueDateRef}
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  onKeyDown={(e) => handleEnterMove(e, saveButtonRef.current)}
                  className="pos-input h-10 flex-1 px-3 text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          <hr className="border-t border-[#E2E8F0]" />

          {/* SECTION 2: ORDER DETAILS (Spreadsheet-Style Table) */}
          <div className="p-5">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                Order Details
              </h3>
              <span className="text-xs font-medium text-[var(--text-muted)]">
                Press{' '}
                <kbd className="rounded border border-[var(--border-color)] bg-[var(--bg-readonly)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                  Enter
                </kbd>{' '}
                to advance fields
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-[var(--border-color)] bg-[var(--bg-elevated)]">
              <table className="w-full min-w-[580px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[var(--border-color)] bg-[var(--bg-readonly)] text-[11px] font-bold text-[var(--text-secondary)]">
                    <th className="w-[34%] px-2.5 py-2.5">
                      <span className="text-rose-500">*</span> Garment / Product
                    </th>
                    <th className="w-[26%] px-2.5 py-2.5">
                      <span className="text-rose-500">*</span> Service Type
                    </th>
                    <th className="w-[11%] px-2.5 py-2.5 text-center">
                      <span className="text-rose-500">*</span> Qty
                    </th>
                    <th className="w-[14%] px-2.5 py-2.5 text-right">
                      Unit Rate (₹)
                    </th>
                    <th className="w-[12%] px-2.5 py-2.5 text-right">
                      Amount (₹)
                    </th>
                    <th className="w-[3%] px-2 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-color)]">
                  {rows.map((row, index) => {
                    const rowAmt =
                      Math.max(0, Number(row.qty) || 0) *
                      Math.max(0, Number(row.rate) || 0);
                    return (
                      <tr key={row.id} className="bg-[var(--bg-elevated)]">
                        {/* Garment / Product */}
                        <td className="p-1.5">
                          <ClothNameInput
                            value={row.clothName}
                            onChange={(val) => updateRow(row.id, { clothName: val })}
                            suggestions={mergedGarments}
                            placeholder="Shirt, Saree..."
                            inputRef={(el) => {
                              if (el) clothRefs.current.set(row.id, el);
                              else clothRefs.current.delete(row.id);
                            }}
                            onEnterKey={(isEmpty) => {
                              if (isEmpty) {
                                focusNext(advanceRef.current);
                              } else {
                                focusNext(serviceRefs.current.get(row.id));
                              }
                            }}
                          />
                        </td>

                        {/* Service Type */}
                        <td className="p-1.5">
                          <select
                            ref={(el) => {
                              if (el) serviceRefs.current.set(row.id, el);
                              else serviceRefs.current.delete(row.id);
                            }}
                            value={row.serviceCode}
                            onChange={(e) =>
                              updateRow(row.id, {
                                serviceCode: e.target.value as ServiceCode,
                              })
                            }
                            onKeyDown={(e) =>
                              handleEnterMove(e, qtyRefs.current.get(row.id))
                            }
                            className="pos-input h-10 w-full px-2.5 text-xs font-semibold"
                          >
                            {SERVICE_OPTIONS.map((opt) => (
                              <option key={opt.code} value={opt.code}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                        </td>

                        {/* Qty */}
                        <td className="p-1.5">
                          <input
                            ref={(el) => {
                              if (el) qtyRefs.current.set(row.id, el);
                              else qtyRefs.current.delete(row.id);
                            }}
                            type="number"
                            min={1}
                            value={row.qty}
                            onChange={(e) => updateRow(row.id, { qty: e.target.value })}
                            onKeyDown={(e) =>
                              handleEnterMove(e, rateRefs.current.get(row.id))
                            }
                            className="pos-input h-10 w-full px-2 text-center text-xs font-bold"
                          />
                        </td>

                        {/* Unit Rate (₹) */}
                        <td className="p-1.5">
                          <div className="flex h-10 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] focus-within:border-[#16A34A] focus-within:ring-2 focus-within:ring-emerald-500/20">
                            <input
                              ref={(el) => {
                                if (el) rateRefs.current.set(row.id, el);
                                else rateRefs.current.delete(row.id);
                              }}
                              type="number"
                              min={0}
                              step="any"
                              value={row.rate}
                              onChange={(e) =>
                                updateRow(row.id, { rate: e.target.value })
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  const isLast = index === rows.length - 1;
                                  if (isLast) {
                                    if (row.clothName.trim() !== '') {
                                      const newId = addRow();
                                      setTimeout(() => {
                                        focusNext(clothRefs.current.get(newId));
                                      }, 0);
                                    } else {
                                      focusNext(advanceRef.current);
                                    }
                                  } else {
                                    const nextRowId = rows[index + 1]?.id;
                                    focusNext(
                                      nextRowId
                                        ? clothRefs.current.get(nextRowId)
                                        : null
                                    );
                                  }
                                }
                              }}
                              placeholder="0"
                              className="w-full bg-transparent px-2 text-right font-mono text-xs font-bold text-[var(--text-primary)] focus:outline-none"
                            />
                            <span className="flex items-center border-l border-[var(--border-color)] bg-[var(--bg-readonly)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">
                              ₹
                            </span>
                          </div>
                        </td>

                        {/* Amount (₹) */}
                        <td className="p-1.5">
                          <div className="bento-readonly flex h-10 overflow-hidden rounded-lg">
                            <div className="flex flex-1 items-center justify-end px-2 font-mono text-xs font-bold text-[var(--text-primary)]">
                              {rowAmt}
                            </div>
                            <span className="flex items-center border-l border-[var(--border-color)] bg-[var(--bg-readonly)] px-2 text-[11px] font-semibold text-[var(--text-muted)]">
                              ₹
                            </span>
                          </div>
                        </td>

                        {/* Delete Icon */}
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            tabIndex={-1}
                            disabled={rows.length === 1}
                            onClick={() => removeRow(row.id)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                            title="Delete row"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <button
              type="button"
              onClick={() => {
                const newId = addRow();
                setTimeout(() => focusNext(clothRefs.current.get(newId)), 0);
              }}
              className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-bold text-[#16A34A] hover:text-[#15803D]"
            >
              <Plus className="h-4 w-4" />
              Add New
            </button>
          </div>

          <hr className="border-t border-[#E2E8F0]" />

          {/* SECTION 3: CHARGES & PAYMENT GRID */}
          <div className="p-5">
            <h3 className="mb-4 text-sm font-bold text-[var(--text-primary)]">
              Charges
            </h3>

            <div className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
              {/* LEFT COLUMN: Read-only Totals */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Total Pieces
                  </span>
                  <div className="bento-readonly flex h-10 w-44 items-center justify-end rounded-lg px-3 font-mono text-sm font-bold">
                    {totals.totalQty} pcs
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-semibold text-[var(--text-secondary)]">
                    Subtotal (₹)
                  </span>
                  <div className="bento-readonly flex h-10 w-44 overflow-hidden rounded-lg">
                    <div className="flex flex-1 items-center justify-end px-3 font-mono text-sm font-bold">
                      {formatMoney(totals.subTotal)}
                    </div>
                    <span className="flex items-center border-l border-[var(--border-color)] px-2.5 text-xs font-semibold text-[var(--text-muted)]">
                      ₹
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-extrabold text-[var(--text-primary)]">
                    Net Amount (₹)
                  </span>
                  <div className="bento-accent-emerald flex h-10 w-44 overflow-hidden rounded-lg">
                    <div className="flex flex-1 items-center justify-end px-3 font-mono text-sm font-extrabold">
                      {formatMoney(totals.netAmount)}
                    </div>
                    <span className="flex items-center border-l border-[var(--accent-emerald-border)] px-2.5 text-xs font-bold">
                      ₹
                    </span>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Editable Inputs */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Additional Charges (₹)
                  </label>
                  <div className="flex h-10 w-44 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] focus-within:border-[#16A34A] focus-within:ring-2 focus-within:ring-emerald-500/20">
                    <input
                      ref={additionalChargesRef}
                      type="number"
                      min={0}
                      step="any"
                      value={additionalCharges}
                      onChange={(e) => setAdditionalCharges(e.target.value)}
                      onKeyDown={(e) => handleEnterMove(e, discountRef.current)}
                      className="w-full bg-transparent px-3 text-right font-mono text-sm font-bold text-[var(--text-primary)] focus:outline-none"
                    />
                    <span className="flex items-center border-l border-[var(--border-color)] bg-[var(--bg-readonly)] px-2.5 text-xs font-semibold text-[var(--text-muted)]">
                      ₹
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Discount (₹)
                  </label>
                  <div className="flex h-10 w-44 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] focus-within:border-[#16A34A] focus-within:ring-2 focus-within:ring-emerald-500/20">
                    <input
                      ref={discountRef}
                      type="number"
                      min={0}
                      step="any"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      onKeyDown={(e) => handleEnterMove(e, advanceRef.current)}
                      className="w-full bg-transparent px-3 text-right font-mono text-sm font-bold text-[var(--text-primary)] focus:outline-none"
                    />
                    <span className="flex items-center border-l border-[var(--border-color)] bg-[var(--bg-readonly)] px-2.5 text-xs font-semibold text-[var(--text-muted)]">
                      ₹
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Advance Paid (₹)
                  </label>
                  <div className="flex h-10 w-44 overflow-hidden rounded-lg border border-[var(--border-color)] bg-[var(--bg-input)] focus-within:border-[#16A34A] focus-within:ring-2 focus-within:ring-emerald-500/20">
                    <input
                      ref={advanceRef}
                      type="number"
                      min={0}
                      step="any"
                      value={deliveryStatus === 'Delivered' ? String(totals.netAmount) : advance}
                      disabled={deliveryStatus === 'Delivered'}
                      onChange={(e) => setAdvance(e.target.value)}
                      onKeyDown={(e) => handleEnterMove(e, paymentModeRef.current)}
                      className="w-full bg-transparent px-3 text-right font-mono text-sm font-bold text-[var(--text-primary)] focus:outline-none"
                    />
                    <span className="flex items-center border-l border-[var(--border-color)] bg-[var(--bg-readonly)] px-2.5 text-xs font-semibold text-[var(--text-muted)]">
                      ₹
                    </span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label className="text-xs font-semibold text-[var(--text-secondary)]">
                    Payment Mode
                  </label>
                  <select
                    ref={paymentModeRef}
                    value={paymentMode}
                    onChange={(e) => setPaymentMode(e.target.value as PaymentMode)}
                    onKeyDown={(e) => handleEnterMove(e, dueDateRef.current)}
                    className="pos-input h-10 w-44 px-3 text-xs font-bold"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Card">Card</option>
                  </select>
                </div>

                {isEditMode && (
                  <div className="flex items-center justify-between gap-4">
                    <label className="text-xs font-semibold text-[var(--text-secondary)]">
                      Delivery Status
                    </label>
                    <select
                      value={deliveryStatus}
                      onChange={(e) => {
                        const nextStatus = e.target.value as OrderStatus;
                        setDeliveryStatus(nextStatus);
                        if (nextStatus === 'Delivered') {
                          setAdvance(String(totals.netAmount));
                        }
                      }}
                      className="pos-input h-10 w-44 px-3 text-xs font-bold"
                    >
                      {ORDER_STATUSES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="flex items-center justify-between gap-4">
                  <span className="text-xs font-extrabold text-[var(--accent-amber-text)]">
                    Balance Due (₹)
                  </span>
                  <div className="bento-accent-amber flex h-10 w-44 overflow-hidden rounded-lg">
                    <div className="flex flex-1 items-center justify-end px-3 font-mono text-sm font-extrabold">
                      {formatMoney(totals.balance)}
                    </div>
                    <span className="flex items-center border-l border-[var(--accent-amber-border)] px-2.5 text-xs font-bold">
                      ₹
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <hr className="border-t border-[var(--border-color)]" />

          {/* SECTION 4: SETTLEMENT & DELIVERY ACTIONS */}
          <div className="bg-[var(--bg-elevated)] p-5">
            {errorMsg && (
              <div className="mb-3 rounded-[6px] border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col gap-2.5 sm:flex-row">
              <button
                ref={saveButtonRef}
                type="submit"
                disabled={saving}
                className="flex flex-1 items-center justify-center gap-2 rounded-[6px] bg-[#16A34A] px-5 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#15803D] focus:outline-none focus:ring-4 focus:ring-emerald-500/30 disabled:opacity-50"
              >
                <Save className="h-4 w-4" />
                {saving
                  ? isEditMode
                    ? 'Updating Bill...'
                    : 'Saving Bill...'
                  : isEditMode
                    ? 'Update Bill'
                    : 'Save Bill'}
              </button>

              <button
                type="button"
                onClick={() => generateA6ReceiptPdf(previewData)}
                className="bento-elevated inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-xs font-bold transition hover:opacity-90"
              >
                <FileDown className="h-4 w-4" />
                Download PDF
              </button>

              <button
                type="button"
                onClick={handleWhatsAppShare}
                className="bento-accent-emerald inline-flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-xs font-bold transition hover:opacity-90"
              >
                <MessageCircle className="h-4 w-4" />
                Share WhatsApp
              </button>
            </div>
          </div>
        </form>
    </div>
  );
};
