# 🧺 Royal Dry Cleaners — Offline-First POS, CRM & Billing System

A fast, keyboard-driven Point-of-Sale (POS), Customer Relationship Management (CRM), and receipt-printing web application built for **Royal Dry Cleaners** (Avadi, Chennai). Designed specifically for high-speed counter operations, unreliable shop internet connections, and precision printing on pre-cut **1/4 A4 (`105mm × 148mm`)** receipt slips.

🔗 **Live App:** [royal-dry-cleaners-crm.vercel.app](https://royal-dry-cleaners-crm.vercel.app)

---

## ✨ Key Features

### ⚡ High-Speed Counter Billing
- **Sequential `Enter`-Key Navigation:** Move smoothly from mobile number to customer name, garment selection, service type, quantity, and rate without touching the mouse.
- **Instant Customer Lookup & Auto-Fill:** Type a 10-digit mobile number to automatically retrieve existing customer profiles and billing history, or search customers by name with real-time autocomplete.
- **Garment & Service Matrix:** Pre-configured dry-cleaning and laundry service codes (`DC` Dry Cleaning, `WSG` Wash & Steam Iron, `DRN` Darning, `IRN` Ironing, `DYE` Dyeing, `RP` Roll Press, `STRC` Starching) with automatic subtotal, discount, advance, and balance calculations.
- **Sequential Bill Numbering:** Automated, conflict-free invoice numbering (`#000001`, `#000002`, ...) across offline and online sessions.

### 🔌 Local-First Architecture & Offline Resilience
- **Zero-Latency Local Storage:** New bills and customer records write immediately to local browser storage (`localStorage` / IndexedDB) so counter billing never stalls on slow or dropped ISP connections.
- **Background Cloud Sync:** Automatically syncs locally queued bills and customer records to **Supabase** when connectivity is restored, with non-blocking timeout fallbacks so Print Preview loads instantaneously both online and offline.
- **Zero-Fee Digital Sharing:** Export clean receipt PDFs or share bill summaries directly via WhatsApp without recurring third-party messaging API costs.

### 🖨️ Precision 1/4 A4 (`105mm × 148mm`) Print Engine
- **Custom CSS Print Layout:** Engineered with exact millimeter (`mm`) `@media print` rules for center-fed laser printers (tested on **Canon LBP2900**), outputting crisp, unclipped `105mm × 148mm` customer receipts and front-and-back shop copies on pre-cut 1/4 A4 slips.

---

## 🛠️ Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS |
| **Backend & Database** | Supabase (PostgreSQL, REST API) |
| **Offline Persistence** | Local-First Browser Storage + Background Sync Queue |
| **Print & PDF Engine** | Custom `@media print` Millimeter Layout (`105mm × 148mm`) |
| **Deployment** | GitHub + Vercel CI/CD |

---

## 🚀 Getting Started

### Prerequisites
- Node.js `18+`
- A Supabase project with `customers` and `bills` tables configured

### Installation & Local Development

```bash
# 1. Clone the repository
git clone [https://github.com/mohamedharizs/royal-dry-cleaners-crm.git](https://github.com/mohamedharizs/royal-dry-cleaners-crm.git)
cd royal-dry-cleaners-crm

# 2. Install dependencies
npm install

# 3. Configure environment variables
cp .env.example .env
# Add your VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY inside .env

# 4. Start the development server
npm run dev
```

---

## 🖨️ Printer Calibration Guide (Canon LBP2900 / 1/4 A4 Slips)

To print 1:1 full-scale receipts onto pre-cut **1/4 A4 (`105mm × 148mm`)** slips using a center-fed laser printer:
1. **Printer Preferences:** Set **Page Size** to `A4` and **Output Size** to `Match Page Size` (`100%` scale).
2. **Browser Print Dialog:** Set **Destination** to `Canon LBP2900`, **Paper size** to `A4`, **Margins** to `None`, and **Scale** to `Default`.
3. **Center Alignment:** The print stylesheet positions `#printable-receipt-area` (`105mm × 144mm`) at `left: 52.5mm` on the `210mm` A4 roller path so it aligns directly over center-fed 1/4 A4 paper guides.

---

## 📸 Screens & Workflow

1. **New Bill (`/`):** Enter customer mobile → auto-fill details → add garments & service codes → press `Enter` → **Save & Print**.
2. **Print Preview (`/print`):** Instant local-first bill lookup by invoice number, `Front Only` or `Front + Back` print toggle, PDF download, and direct thermal/laser print.
3. **Customers & Dashboard:** Searchable customer directory, order status tracking, and daily collection summaries.

---

## 👨‍💻 Author

**Mohamed Hariz S**
- Engineering Development Lead & Full-Stack Builder
- GitHub: [@mohamedharizs](https://github.com/mohamedharizs)
