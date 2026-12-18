import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  Database,
  HardDrive,
  Info,
  LayoutDashboard,
  LogOut,
  Moon,
  Phone,
  Printer,
  Receipt,
  RefreshCw,
  Search,
  Sun,
  User,
  Users,
  WifiOff,
} from 'lucide-react';
import { BUSINESS_INFO } from './constants';
import { useTheme } from './context/ThemeContext';
import {
  getPendingSyncCount,
  syncPendingBills,
  testConnection,
  type ConnectionStatus,
} from './lib/dataService';
import { CustomersPage } from './pages/CustomersPage';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { NewBillPage } from './pages/NewBillPage';
import { PrintPreviewPage } from './pages/PrintPreviewPage';
import { PublicBillPage } from './pages/PublicBillPage';
import { SettingsPage } from './pages/SettingsPage';
import type { Bill } from './types';
import {
  getAuthSession,
  logoutUser,
  type AllowedUser,
  type AuthSession,
} from './utils/auth';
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

function PosApp({
  currentUser,
  onLogout,
}: {
  currentUser: AllowedUser;
  onLogout: () => void;
}) {
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState<NavTab>('new-bill');
  const [globalSearch, setGlobalSearch] = useState('');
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

  const todayDisplay = (() => {
    const now = new Date();
    const weekday = now.toLocaleDateString('en-US', { weekday: 'short' });
    const day = String(now.getDate()).padStart(2, '0');
    const month = now.toLocaleDateString('en-US', { month: 'short' });
    return `Today, ${weekday} ${day} ${month}`;
  })();

  const handleGlobalSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = globalSearch.trim().replace(/^#/, '');
    if (!trimmed) return;
    if (/^\d{1,6}$/.test(trimmed)) {
      const num = Number(trimmed);
      if (num > 0) {
        setPreviewBillNo(num);
        setPrintToast(null);
        setActiveTab('print-preview');
        setGlobalSearch('');
        return;
      }
    }
    setActiveTab('customers');
    setGlobalSearch('');
  };

  const renderStatusBadge = () => {
    // 1. Syncing in progress
    if (isOnline && isSyncing) {
      return (
        <button
          type="button"
          onClick={() => setActiveTab('settings')}
          className="bento-accent-emerald inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition"
        >
          <RefreshCw className="h-3.5 w-3.5 animate-spin" />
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
          className="bento-accent-amber inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition"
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
          className="bento-accent-emerald inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition"
        >
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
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
        className="bento-accent-amber inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition"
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
    <div className="min-h-screen bg-[#F4F5F7] text-[#111827] transition-colors dark:bg-[#0D0E11] dark:text-[#F9FAFB]">
      {/* Slim Left Vertical Sidebar (Desktop) */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[84px] flex-col border-r border-[var(--border-color)] bg-[var(--bg-surface)] print:hidden md:flex">
        {/* Top-left brand header */}
        <div className="flex min-h-[60px] w-full shrink-0 items-center justify-center border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-2 pt-4 pb-3">
          <img
            src="/logo.png"
            alt="Royal Dry Cleaners"
            className="h-8 w-auto max-w-[64px] object-contain"
          />
        </div>

        {/* Stacked Icon + Label Nav Items */}
        <nav className="flex flex-1 flex-col gap-1.5 px-2 py-3">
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
                className={`flex w-full flex-col items-center justify-center gap-1 rounded-xl px-1 py-2.5 text-[11px] transition-all ${
                  isActive
                    ? 'bg-emerald-500/15 font-bold text-[#15803D] ring-1 ring-emerald-500/30 dark:bg-emerald-500/20 dark:text-[#86EFAC] dark:ring-emerald-400/30'
                    : 'font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-[#9CA3AF] dark:hover:bg-white/5 dark:hover:text-[#F9FAFB]'
                }`}
              >
                <Icon
                  className={`h-[18px] w-[18px] ${
                    isActive
                      ? 'text-[#16A34A] dark:text-[#86EFAC]'
                      : 'text-slate-500 dark:text-[#9CA3AF]'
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
        {/* Minimal 60px Top Header Bar */}
        <header className="sticky top-0 z-30 flex min-h-[60px] items-center justify-between gap-3 border-b border-[var(--border-color)] bg-[var(--bg-surface)] px-4 py-3 print:hidden sm:px-6 md:pl-5">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src="/logo.png"
              alt="RDC"
              className="h-7 w-auto shrink-0 object-contain md:hidden"
            />
            <div className="flex min-w-0 items-baseline gap-x-2.5">
              <h1 className="truncate text-base font-semibold tracking-tight text-slate-900 dark:text-[#F9FAFB]">
                {activeNav.title}
              </h1>
              <span className="hidden truncate text-[11px] font-medium uppercase tracking-wider text-slate-400 dark:text-[#9CA3AF] sm:inline">
                ROYAL DRY CLEANERS
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Global Search Input */}
            <form
              onSubmit={handleGlobalSearchSubmit}
              className="relative hidden md:block"
            >
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Bill # or Customer..."
                className="pos-input h-8 w-44 border border-slate-200 bg-slate-50 pl-8 pr-2.5 text-xs font-medium dark:border-white/10 dark:bg-[#0D0E11] lg:w-52"
              />
            </form>

            {/* Current Date Display */}
            <span className="hidden rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#9CA3AF] xl:inline-flex">
              {todayDisplay}
            </span>

            {/* Quick Sun/Moon Theme Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              title={
                theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'
              }
              aria-label="Toggle color theme"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:bg-[#0D0E11] dark:text-amber-300 dark:hover:bg-white/10"
            >
              {theme === 'dark' ? (
                <Sun className="h-3.5 w-3.5" />
              ) : (
                <Moon className="h-3.5 w-3.5" />
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setShowShopInfo((v) => !v)}
                onBlur={() => setTimeout(() => setShowShopInfo(false), 150)}
                title={`${BUSINESS_INFO.phones[0]} / ${BUSINESS_INFO.phones[1]} • ${BUSINESS_INFO.workingHours}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#9CA3AF] dark:hover:text-white"
              >
                <Info className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#86EFAC]" />
                <span className="hidden sm:inline">Shop Info</span>
              </button>

              {showShopInfo && (
                <div className="absolute right-0 top-full z-40 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-3 text-xs shadow-lg dark:border-white/10 dark:bg-[#17181C]">
                  <p className="font-semibold text-slate-900 dark:text-[#F9FAFB]">
                    {BUSINESS_INFO.name}
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 font-mono text-slate-600 dark:text-[#9CA3AF]">
                    <Phone className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#86EFAC]" />
                    {BUSINESS_INFO.phones[0]} / {BUSINESS_INFO.phones[1]}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-[#9CA3AF]">
                    Hours: {BUSINESS_INFO.workingHours}
                  </p>
                </div>
              )}
            </div>

            {renderStatusBadge()}

            {/* Signed-in Staff Pill + Logout */}
            <div className="inline-flex h-8 items-center gap-1 rounded-full border border-slate-200 bg-slate-50 pl-2.5 pr-1 text-xs font-semibold text-slate-700 dark:border-white/10 dark:bg-[#0D0E11] dark:text-[#F9FAFB]">
              <User className="h-3.5 w-3.5 text-[#16A34A] dark:text-[#86EFAC]" />
              <span className="hidden sm:inline">{currentUser}</span>
              <button
                type="button"
                onClick={onLogout}
                title={`Sign out (${currentUser})`}
                aria-label={`Sign out (${currentUser})`}
                className="ml-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-slate-500 transition hover:bg-rose-100 hover:text-rose-700 dark:text-[#9CA3AF] dark:hover:bg-rose-500/20 dark:hover:text-[#FCA5A5]"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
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
              currentUser={currentUser}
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
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white print:hidden dark:border-white/[0.07] dark:bg-[#17181C] md:hidden">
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
                  ? 'bg-[#ECFDF5] font-bold text-[#15803D] dark:bg-emerald-500/20 dark:text-[#86EFAC]'
                  : 'font-medium text-slate-500 dark:text-[#9CA3AF]'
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

export function App() {
  const publicBillMatch =
    typeof window !== 'undefined'
      ? window.location.pathname.match(/^\/bill\/(\d+)\/?$/i)
      : null;

  const [authSession, setAuthSession] = useState<AuthSession | null>(() =>
    getAuthSession()
  );

  if (publicBillMatch) {
    return <PublicBillPage billNumber={Number(publicBillMatch[1])} />;
  }

  if (!authSession) {
    return (
      <LoginPage onLoginSuccess={(session) => setAuthSession(session)} />
    );
  }

  return (
    <PosApp
      currentUser={authSession.user}
      onLogout={() => {
        logoutUser();
        setAuthSession(null);
      }}
    />
  );
}

export default App;
