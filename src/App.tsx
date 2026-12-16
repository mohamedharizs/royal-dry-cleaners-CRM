import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  Database,
  HardDrive,
  Info,
  LayoutDashboard,
  Phone,
  Printer,
  Receipt,
  RefreshCw,
  Users,
  WifiOff,
} from 'lucide-react';
import { BUSINESS_INFO } from './constants';
import {
  getPendingSyncCount,
  syncPendingBills,
  testConnection,
  type ConnectionStatus,
} from './lib/dataService';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { NewBillPage } from './pages/NewBillPage';
import { PrintPreviewPage } from './pages/PrintPreviewPage';
import { SettingsPage } from './pages/SettingsPage';
import type { Bill } from './types';
import { formatBillNo } from './utils/format';

type NavTab =
  | 'new-bill'
  | 'print-preview'
  | 'customers'
  | 'dashboard'
  | 'settings';

const NAV_ITEMS: {
  id: NavTab;
  label: string;
  title: string;
  icon: typeof Receipt;
}[] = [
  {
    id: 'new-bill',
    label: 'New Bill',
    title: 'New Bill',
    icon: Receipt,
  },
  {
    id: 'print-preview',
    label: 'Print',
    title: 'Print Preview',
    icon: Printer,
  },
  {
    id: 'customers',
    label: 'Customers',
    title: 'Customers & Bills',
    icon: Users,
  },
  {
    id: 'dashboard',
    label: 'Dashboard',
    title: 'Business Dashboard',
    icon: LayoutDashboard,
  },
  {
    id: 'settings',
    label: 'Settings',
    title: 'Database & Settings',
    icon: Database,
  },
];

export function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('new-bill');
  const [crmRefreshTrigger, setCrmRefreshTrigger] = useState(0);
  const [editingBill, setEditingBill] = useState<Bill | null>(null);
  const [prefillCustomer, setPrefillCustomer] = useState<{
    phone: string;
    name: string;
  } | null>(null);
  const [previewBillNo, setPreviewBillNo] = useState<number | null>(null);
  const [printToast, setPrintToast] = useState<string | null>(null);
  const [showShopInfo, setShowShopInfo] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine
  );
  const [pendingCount, setPendingCount] = useState<number>(() =>
    getPendingSyncCount()
  );
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [connStatus, setConnStatus] = useState<ConnectionStatus>({
    mode: 'demo',
    connected: false,
    source: 'none',
  });

  const runAutoSync = useCallback(async () => {
    const currentPending = getPendingSyncCount();
    setPendingCount(currentPending);
    if (currentPending === 0 || !navigator.onLine) return;

    setIsSyncing(true);
    try {
      const res = await syncPendingBills((remaining) => {
        setPendingCount(remaining);
      });
      setPendingCount(res.remainingCount);
      if (res.syncedCount > 0) {
        setCrmRefreshTrigger((n) => n + 1);
      }
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const refreshConnection = useCallback(async () => {
    const status = await testConnection();
    setConnStatus(status);
    setPendingCount(getPendingSyncCount());
    if (status.connected) {
      await runAutoSync();
    }
  }, [runAutoSync]);

  useEffect(() => {
    refreshConnection();

    const handleOnline = () => {
      setIsOnline(true);
      refreshConnection();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setPendingCount(getPendingSyncCount());
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [refreshConnection]);

  // Global F2 (New Bill) & F4 (Print Preview) shortcuts
  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        setEditingBill(null);
        setPrefillCustomer(null);
        setPreviewBillNo(null);
        setPrintToast(null);
        setActiveTab('new-bill');
      } else if (e.key === 'F4') {
        e.preventDefault();
        setPreviewBillNo(null);
        setPrintToast(null);
        setActiveTab('print-preview');
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, []);

  // Auto-dismiss print confirmation toast
  useEffect(() => {
    if (!printToast) return;
    const timer = setTimeout(() => setPrintToast(null), 4500);
    return () => clearTimeout(timer);
  }, [printToast]);

  const activeNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const renderStatusBadge = () => {
    // 1. Syncing in progress
    if (isOnline && isSyncing) {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#15803D] transition"
        >
          <RefreshCw className="h-3.5 w-3.5 animate-spin text-[#16A34A]" />
          Online • Syncing {pendingCount} {pendingCount === 1 ? 'bill' : 'bills'}...
        </button>
      );
    }

    // 2. Offline or pending local bills
    if (!isOnline || pendingCount > 0) {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          title="Saved locally and will sync automatically when online"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 transition"
        >
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <WifiOff className="h-3.5 w-3.5" />
          Offline Mode • Saved Locally ({pendingCount} pending)
        </button>
      );
    }

    // 3. Online & Connected
    if (connStatus.connected) {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-[#ECFDF5] px-3 py-1 text-xs font-semibold text-[#15803D] transition"
        >
          <span className="h-2 w-2 rounded-full bg-[#16A34A]" />
          <Cloud className="h-3.5 w-3.5" />
          Online • Synced
        </button>
      );
    }

    // 4. Online but setup needed / demo mode
    return (
      <button
        type="button"
        onClick={() => setActiveTab('settings')}
        title={connStatus.error || 'Demo Mode'}
        className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 transition"
      >
        <span className="h-2 w-2 rounded-full bg-amber-500" />
        {connStatus.mode === 'supabase' ? (
          <>
            <Cloud className="h-3.5 w-3.5" /> Setup Needed
          </>
        ) : (
          <>
            <HardDrive className="h-3.5 w-3.5" /> Demo Mode
          </>
        )}
      </button>
    );
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      {/* Slim Left Vertical Sidebar (Desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[84px] flex-col border-r border-slate-200 bg-white print:hidden md:flex">
        {/* Top-left brand header */}
        <div className="flex h-14 w-full shrink-0 items-center justify-center border-b border-slate-200 bg-white px-2">
          <div className="flex items-center justify-center rounded-xl border border-slate-200/90 bg-white px-2.5 py-1.5 shadow-xs">
            <img
              src="/logo.png"
              alt="Royal Dry Cleaners"
              className="h-8 w-auto max-w-[64px] object-contain mix-blend-multiply"
            />
          </div>
        </div>

        {/* Stacked Icon + Label Nav Items */}
        <nav className="flex flex-1 flex-col gap-1 py-2">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (item.id === 'new-bill') {
                    setEditingBill(null);
                    setPrefillCustomer(null);
                  }
                  if (item.id === 'print-preview') {
                    setPreviewBillNo(null);
                    setPrintToast(null);
                  }
                  setActiveTab(item.id);
                }}
                className={`flex w-full flex-col items-center justify-center gap-1 border-l-[3px] px-1 py-3 text-[11px] transition-colors ${
                  isActive
                    ? 'border-[#16A34A] bg-[#ECFDF5] font-bold text-[#15803D]'
                    : 'border-transparent font-medium text-slate-500 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] ${
                    isActive ? 'text-[#16A34A]' : 'text-slate-500'
                  }`}
                />
                <span className="leading-tight">{item.label}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Content Shell (offset by 84px sidebar on md+) */}
      <div className="flex min-h-screen flex-col pb-16 print:pb-0 print:pl-0 md:pl-[84px] md:pb-0">
        {/* Minimal 56px Top Header Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 print:hidden sm:px-6 md:pl-5">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex shrink-0 items-center justify-center rounded-xl border border-slate-200/90 bg-white px-2 py-1 shadow-xs md:hidden">
              <img
                src="/logo.png"
                alt="RDC"
                className="h-7 w-auto max-w-[56px] object-contain mix-blend-multiply"
              />
            </div>
            <div className="flex min-w-0 items-baseline gap-x-2.5">
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900">
                {activeNav.title}
              </h1>
              <span className="hidden truncate text-[11px] font-medium uppercase tracking-wider text-slate-400 sm:inline">
                ROYAL DRY CLEANERS
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowShopInfo((v) => !v)}
                onBlur={() => setTimeout(() => setShowShopInfo(false), 150)}
                title={`${BUSINESS_INFO.phones[0]} / ${BUSINESS_INFO.phones[1]} • ${BUSINESS_INFO.workingHours}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                <Info className="h-3.5 w-3.5 text-[#16A34A]" />
                <span className="hidden sm:inline">Shop Info</span>
              </button>

              {showShopInfo && (
                <div className="absolute right-0 top-full z-40 mt-2 w-64 rounded-xl border border-slate-200 bg-white p-3 text-xs shadow-lg">
                  <p className="font-semibold text-slate-900">
                    {BUSINESS_INFO.name}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 font-mono text-slate-600">
                    <Phone className="h-3.5 w-3.5 text-[#16A34A]" />
                    {BUSINESS_INFO.phones[0]} / {BUSINESS_INFO.phones[1]}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500">
                    Hours: {BUSINESS_INFO.workingHours}
                  </p>
                </div>
              )}
            </div>

            {renderStatusBadge()}
          </div>
        </header>

        {/* Active Page View */}
        <main className="flex-1">
          {activeTab === 'new-bill' && (
            <NewBillPage
              editBill={editingBill}
              prefillCustomer={prefillCustomer}
              onCancelEdit={() => {
                setEditingBill(null);
                setActiveTab('customers');
              }}
              onPreviewBill={(billNo) => {
                setPreviewBillNo(billNo);
                setPrintToast(null);
                setActiveTab('print-preview');
              }}
              onBillSaved={() => {
                setPendingCount(getPendingSyncCount());
                setCrmRefreshTrigger((n) => n + 1);
              }}
              onBillSavedAndRedirect={(billNo, isUpdate) => {
                setEditingBill(null);
                setPrefillCustomer(null);
                setPreviewBillNo(billNo);
                setPrintToast(
                  `Bill #${formatBillNo(billNo)} ${
                    isUpdate ? 'updated' : 'saved'
                  } • Ready to print`
                );
                setActiveTab('print-preview');
              }}
            />
          )}
          {activeTab === 'print-preview' && (
            <PrintPreviewPage
              initialBillNo={previewBillNo}
              toastMessage={printToast}
              onDismissToast={() => setPrintToast(null)}
              onNewBill={() => {
                setEditingBill(null);
                setPrefillCustomer(null);
                setPreviewBillNo(null);
                setPrintToast(null);
                setActiveTab('new-bill');
              }}
              onEditBill={(bill) => {
                setPrefillCustomer(null);
                setEditingBill(bill);
                setActiveTab('new-bill');
              }}
              onBillUpdated={() => {
                setPendingCount(getPendingSyncCount());
                setCrmRefreshTrigger((n) => n + 1);
              }}
            />
          )}
          {activeTab === 'customers' && (
            <CustomersPage
              refreshTrigger={crmRefreshTrigger}
              onNewBillForCustomer={(customer) => {
                setEditingBill(null);
                setPrefillCustomer({
                  phone: customer.phone,
                  name: customer.name,
                });
                setActiveTab('new-bill');
              }}
              onEditBill={(bill) => {
                setPrefillCustomer(null);
                setEditingBill(bill);
                setActiveTab('new-bill');
              }}
              onPreviewBill={(billNo) => {
                setPreviewBillNo(billNo);
                setPrintToast(null);
                setActiveTab('print-preview');
              }}
              onBillUpdated={() => {
                setPendingCount(getPendingSyncCount());
                setCrmRefreshTrigger((n) => n + 1);
              }}
            />
          )}
          {activeTab === 'dashboard' && (
            <DashboardPage
              refreshTrigger={crmRefreshTrigger}
              onBillUpdated={() => {
                setPendingCount(getPendingSyncCount());
                setCrmRefreshTrigger((n) => n + 1);
              }}
            />
          )}
          {activeTab === 'settings' && (
            <SettingsPage
              status={connStatus}
              onRefreshStatus={refreshConnection}
            />
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white print:hidden md:hidden">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] ${
                isActive
                  ? 'bg-[#ECFDF5] font-bold text-[#15803D]'
                  : 'font-medium text-slate-500'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

export default App;
