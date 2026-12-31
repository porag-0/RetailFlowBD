import { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ShoppingCart,
  Clock,
  Package,
  Truck,
  Users,
  Factory,
  BookOpen,
  Sparkles,
  Settings,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
  RefreshCw,
  Store,
} from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthGate } from './components/AuthGate';
import { LanguageSwitch } from './components/LanguageSwitch';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { useRetailStore } from './hooks/useRetailStore';
import { LanguageProvider, TranslationKey, useI18n } from './lib/i18n';
import { AppRoute } from './types/retail';
import { DashboardPage } from './pages/DashboardPage';
import { PosPage } from './pages/PosPage';
import { ShiftsPage } from './pages/ShiftsPage';
import { InventoryPage } from './pages/InventoryPage';
import { OrdersPage } from './pages/OrdersPage';
import { CustomersPage } from './pages/CustomersPage';
import { SuppliersPage } from './pages/SuppliersPage';
import { AccountingPage } from './pages/AccountingPage';
import { AiAssistantPage } from './pages/AiAssistantPage';
import { SettingsPage } from './pages/SettingsPage';

const NAV_ITEMS: Array<{
  id: AppRoute;
  labelKey: TranslationKey;
  icon: typeof LayoutDashboard;
  group: 'sales' | 'ops' | 'finance';
  activeGrad: string;
  activeShadow: string;
  iconTint: string;
}> = [
  {
    id: 'dashboard',
    labelKey: 'navDashboard',
    icon: LayoutDashboard,
    group: 'sales',
    activeGrad: 'from-[#FF6B1A] to-[#F59E0B]',
    activeShadow: 'shadow-orange-500/30',
    iconTint: 'text-orange-500 dark:text-orange-400',
  },
  {
    id: 'pos',
    labelKey: 'navPos',
    icon: ShoppingCart,
    group: 'sales',
    activeGrad: 'from-emerald-500 to-teal-500',
    activeShadow: 'shadow-emerald-500/30',
    iconTint: 'text-emerald-500 dark:text-emerald-400',
  },
  {
    id: 'shifts',
    labelKey: 'navShifts',
    icon: Clock,
    group: 'sales',
    activeGrad: 'from-sky-500 to-blue-600',
    activeShadow: 'shadow-sky-500/30',
    iconTint: 'text-sky-500 dark:text-sky-400',
  },
  {
    id: 'orders',
    labelKey: 'navOrders',
    icon: Truck,
    group: 'sales',
    activeGrad: 'from-rose-500 to-pink-500',
    activeShadow: 'shadow-rose-500/30',
    iconTint: 'text-rose-500 dark:text-rose-400',
  },
  {
    id: 'inventory',
    labelKey: 'navInventory',
    icon: Package,
    group: 'ops',
    activeGrad: 'from-indigo-500 to-blue-500',
    activeShadow: 'shadow-indigo-500/30',
    iconTint: 'text-indigo-500 dark:text-indigo-400',
  },
  {
    id: 'customers',
    labelKey: 'navCustomers',
    icon: Users,
    group: 'ops',
    activeGrad: 'from-amber-500 to-orange-500',
    activeShadow: 'shadow-amber-500/30',
    iconTint: 'text-amber-500 dark:text-amber-400',
  },
  {
    id: 'suppliers',
    labelKey: 'navSuppliers',
    icon: Factory,
    group: 'ops',
    activeGrad: 'from-cyan-500 to-teal-500',
    activeShadow: 'shadow-cyan-500/30',
    iconTint: 'text-cyan-500 dark:text-cyan-400',
  },
  {
    id: 'accounting',
    labelKey: 'navAccounting',
    icon: BookOpen,
    group: 'finance',
    activeGrad: 'from-teal-500 to-emerald-600',
    activeShadow: 'shadow-teal-500/30',
    iconTint: 'text-teal-500 dark:text-teal-400',
  },
  {
    id: 'ai',
    labelKey: 'navAi',
    icon: Sparkles,
    group: 'finance',
    activeGrad: 'from-fuchsia-500 to-indigo-600',
    activeShadow: 'shadow-fuchsia-500/30',
    iconTint: 'text-fuchsia-500 dark:text-fuchsia-400',
  },
  {
    id: 'settings',
    labelKey: 'navSettings',
    icon: Settings,
    group: 'finance',
    activeGrad: 'from-slate-700 to-slate-900 dark:from-slate-500 dark:to-slate-700',
    activeShadow: 'shadow-slate-500/25',
    iconTint: 'text-slate-500 dark:text-slate-400',
  },
];

const MOBILE_PRIMARY: AppRoute[] = ['dashboard', 'pos', 'inventory', 'customers'];

const VALID_ROUTES = new Set<AppRoute>(NAV_ITEMS.map((item) => item.id));

function readInitialRoute(): AppRoute {
  if (typeof window === 'undefined') return 'dashboard';
  const param = new URLSearchParams(window.location.search).get('tab') as AppRoute | null;
  if (param && VALID_ROUTES.has(param)) return param;
  return 'dashboard';
}

function RetailFlowShell() {
  const store = useRetailStore();
  const { lang, t, money } = useI18n();
  const [route, setRoute] = useState<AppRoute>(readInitialRoute);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [dark, setDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('retailflow_theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (dark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('retailflow_theme', dark ? 'dark' : 'light');
    } catch {
      // Ignore
    }
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', dark ? '#0F172A' : '#FF6B1A');
    }
  }, [dark]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (url.searchParams.get('tab') !== route) {
      url.searchParams.set('tab', route);
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  }, [route]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handlePopState = () => {
      setRoute(readInitialRoute());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handleLanguageSelect = (next: 'en' | 'bn') => {
    if (store.tenant && (store.member?.role === 'owner' || store.member?.role === 'manager')) {
      void store.updateTenantSettings({ language: next }).catch(() => {
        // Keep local language switch instant even if offline
      });
    }
  };

  if (!store.authReady) {
    return (
      <div className="min-h-screen flex flex-col gap-3 items-center justify-center rf-canvas text-sm text-slate-600 dark:text-slate-300">
        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FF6B1A] to-[#F59E0B] flex items-center justify-center text-white shadow-lg shadow-orange-500/30 animate-float-slow">
          <Store className="w-6 h-6" />
        </div>
        <span className="font-medium">{t('loadingApp')}</span>
      </div>
    );
  }

  if (!store.user || !store.tenant) {
    return (
      <AuthGate
        user={store.user}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
        onSignIn={store.signInWithGoogle}
        onCreateWorkspace={store.createWorkspace}
        onLogout={store.logout}
      />
    );
  }

  const activeNav = NAV_ITEMS.find((n) => n.id === route)!;
  const ActiveIcon = activeNav.icon;
  const groups: Array<{ id: 'sales' | 'ops' | 'finance'; title: string }> = [
    { id: 'sales', title: lang === 'bn' ? 'বিক্রয়' : 'Sales' },
    { id: 'ops', title: lang === 'bn' ? 'পরিচালনা' : 'Operations' },
    { id: 'finance', title: lang === 'bn' ? 'হিসাব ও সেটিংস' : 'Finance & Setup' },
  ];

  return (
    <div className="min-h-screen rf-canvas text-slate-900 dark:text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-[#0F172A]/85 backdrop-blur-md no-print sticky top-0 h-screen">
        <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-200/70 dark:border-slate-800/70">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF6B1A] via-orange-500 to-amber-400 flex items-center justify-center text-white shadow-md shadow-orange-500/30 shrink-0">
            <Store className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-base tracking-tight whitespace-nowrap">
            {t('appName')}{' '}
            <span className="bg-gradient-to-r from-[#FF6B1A] to-rose-500 bg-clip-text text-transparent">
              BD
            </span>
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-5 overflow-y-auto">
          {groups.map((grp) => (
            <div key={grp.id} className="space-y-1">
              <div className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                {grp.title}
              </div>
              {NAV_ITEMS.filter((item) => item.group === grp.id).map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setRoute(item.id)}
                    className={`group w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium whitespace-nowrap active:scale-[0.98] ${
                      active
                        ? `bg-gradient-to-r ${item.activeGrad} text-white shadow-md ${item.activeShadow}`
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100/90 dark:hover:bg-slate-800/70 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                        active ? 'bg-white/20 text-white' : `bg-slate-100 dark:bg-slate-800/80 ${item.iconTint}`
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="truncate">{t(item.labelKey)}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-3.5 border-t border-slate-200/70 dark:border-slate-800/70 space-y-3 text-xs">
          {store.activeShift && (
            <button
              type="button"
              onClick={() => setRoute('shifts')}
              className="w-full text-left p-3 rounded-xl bg-gradient-to-br from-emerald-500/10 via-teal-500/10 to-sky-500/10 border border-emerald-200/80 dark:border-emerald-800/60 hover:border-emerald-400 rf-card-hover"
            >
              <div className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                {t('shiftOpenLabel')}
              </div>
              <div className="font-mono tabular-nums font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                {money(store.activeShift.expectedCash)}
              </div>
            </button>
          )}
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="min-w-0">
              <div className="font-semibold truncate text-slate-900 dark:text-white">
                {store.member?.displayName || store.user.email}
              </div>
              <div className="text-slate-500 dark:text-slate-400 truncate">
                {store.tenant.name}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void store.logout()}
              className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
              aria-label={t('signOut')}
              title={t('signOut')}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[84vw] bg-white dark:bg-[#0F172A] flex flex-col border-r border-slate-200 dark:border-slate-800 shadow-2xl animate-drawer-in">
            <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF6B1A] to-amber-400 flex items-center justify-center text-white shadow-md shadow-orange-500/25">
                  <Store className="w-4 h-4" />
                </div>
                <span className="font-display font-bold text-base">
                  {t('appName')}{' '}
                  <span className="bg-gradient-to-r from-[#FF6B1A] to-rose-500 bg-clip-text text-transparent">
                    BD
                  </span>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={t('close')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = route === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setRoute(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium active:scale-[0.98] ${
                      active
                        ? `bg-gradient-to-r ${item.activeGrad} text-white shadow-md ${item.activeShadow}`
                        : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? 'bg-white/20 text-white' : `bg-slate-100 dark:bg-slate-800 ${item.iconTint}`
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    {t(item.labelKey)}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
              <PWAInstallButton variant="full" />
              <button
                type="button"
                onClick={() => void store.logout()}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40"
              >
                <LogOut className="w-4 h-4" />
                {t('signOut')}
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="min-h-16 pt-[env(safe-area-inset-top)] shrink-0 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/80 dark:bg-[#0F172A]/80 backdrop-blur-md flex items-center justify-between gap-3 px-4 lg:px-6 no-print sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-95"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className={`hidden sm:flex w-8 h-8 rounded-lg bg-gradient-to-br ${activeNav.activeGrad} text-white items-center justify-center shadow-sm ${activeNav.activeShadow} shrink-0`}>
              <ActiveIcon className="w-4 h-4" />
            </div>
            <div className="text-sm font-medium text-slate-500 dark:text-slate-400 truncate">
              <span className="hidden md:inline">{store.tenant.name} <span className="mx-1.5">/</span></span>
              <span className="text-slate-900 dark:text-white font-semibold">{t(activeNav.labelKey)}</span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {store.branches.length > 0 && (
              <select
                value={store.activeBranchId}
                onChange={(e) => store.setActiveBranchId(e.target.value)}
                aria-label={lang === 'bn' ? 'সক্রিয় শাখা নির্বাচন করুন' : 'Select active branch'}
                title={lang === 'bn' ? 'সক্রিয় শাখা নির্বাচন করুন' : 'Select active branch'}
                className="hidden md:block text-xs font-medium px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
              >
                {store.branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
            <PWAInstallButton variant="compact" />
            <LanguageSwitch onSelect={handleLanguageSelect} />
            <button
              type="button"
              onClick={() => void store.refresh()}
              className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-800/90 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 text-slate-600 dark:text-slate-300 active:scale-95"
              aria-label={t('refresh')}
              title={t('refresh')}
            >
              <RefreshCw className={`w-4 h-4 ${store.loadingData ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setDark((d) => !d)}
              className="p-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/90 dark:bg-slate-800/90 hover:border-amber-400 hover:text-amber-500 text-slate-600 dark:text-slate-300 active:scale-95"
              aria-label={t('toggleTheme')}
              title={t('toggleTheme')}
            >
              {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {store.errorBanner && (
          <div className="mx-4 lg:mx-6 mt-4 p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/50 text-xs font-medium text-rose-700 dark:text-rose-200 flex items-center justify-between shadow-sm animate-page-enter">
            <span>{store.errorBanner}</span>
            <button type="button" onClick={() => store.setErrorBanner(null)} className="ml-3 underline whitespace-nowrap">
              {t('dismiss')}
            </button>
          </div>
        )}

        <main key={route} className="flex-1 p-4 lg:p-6 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-8 max-w-[1440px] w-full mx-auto animate-page-enter">
          {route === 'dashboard' && <DashboardPage store={store} onNavigate={setRoute} />}
          {route === 'pos' && <PosPage store={store} />}
          {route === 'shifts' && <ShiftsPage store={store} />}
          {route === 'inventory' && <InventoryPage store={store} />}
          {route === 'orders' && <OrdersPage store={store} />}
          {route === 'customers' && <CustomersPage store={store} />}
          {route === 'suppliers' && <SuppliersPage store={store} />}
          {route === 'accounting' && <AccountingPage store={store} />}
          {route === 'ai' && <AiAssistantPage store={store} />}
          {route === 'settings' && <SettingsPage store={store} />}
        </main>

        {/* Compact Frosted Mobile Bottom Quick Navigation */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 min-h-16 pb-[env(safe-area-inset-bottom)] pt-1 bg-white/90 dark:bg-[#0F172A]/90 backdrop-blur-md border-t border-slate-200/80 dark:border-slate-800/80 grid grid-cols-5 px-1 no-print">
          {MOBILE_PRIMARY.map((id) => {
            const item = NAV_ITEMS.find((n) => n.id === id)!;
            const Icon = item.icon;
            const active = route === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setRoute(id)}
                className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold active:scale-95"
              >
                <span
                  className={`w-10 h-7 rounded-xl flex items-center justify-center transition-all ${
                    active
                      ? `bg-gradient-to-r ${item.activeGrad} text-white shadow-sm ${item.activeShadow}`
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Icon className="w-4 h-4" />
                </span>
                <span className={`truncate max-w-[66px] ${active ? 'text-slate-900 dark:text-white' : 'text-slate-500 dark:text-slate-400'}`}>
                  {t(item.labelKey)}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500 dark:text-slate-400 active:scale-95"
          >
            <span className="w-10 h-7 rounded-xl flex items-center justify-center">
              <Menu className="w-4 h-4" />
            </span>
            <span>{t('more')}</span>
          </button>
        </nav>
      </div>
      <OfflineIndicator />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <RetailFlowShell />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
