import { useMemo, useState } from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import {
  ArrowRight,
  AlertTriangle,
  ShoppingCart,
  PackagePlus,
  Wallet,
  Truck,
  TrendingUp,
  Banknote,
  Users,
  Boxes,
} from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { AppRoute } from '../types/retail';
import {
  computeAccountingStatements,
  daysUntilExpiry,
  isExpiredDate,
} from '../lib/retailEngine';
import { useI18n } from '../lib/i18n';

interface Props {
  store: RetailStore;
  onNavigate: (route: AppRoute) => void;
}

const CHART_COLORS = ['#FF6B1A', '#10B981', '#6366F1', '#F43F5E', '#0EA5E9', '#F59E0B'];

export function DashboardPage({ store, onNavigate }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';
  const [seeding, setSeeding] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  const handleLoadSample = async () => {
    setSeedError(null);
    setSeeding(true);
    try {
      await store.loadSampleData();
    } catch (err) {
      setSeedError(err instanceof Error ? err.message : isBn ? 'নমুনা ডেটা লোড করা যায়নি।' : 'Failed to load sample data.');
    } finally {
      setSeeding(false);
    }
  };

  const statements = useMemo(() => computeAccountingStatements(store.journals), [store.journals]);

  const totalReceivables = useMemo(
    () => store.customers.reduce((s, c) => s + (c.balanceDue || 0), 0),
    [store.customers]
  );

  const inventoryValue = useMemo(
    () => store.products.filter((p) => p.active !== false).reduce((s, p) => s + p.stockQty * p.costPrice, 0),
    [store.products]
  );

  const lowStockItems = useMemo(
    () => store.products.filter((p) => p.active !== false && p.stockQty <= p.reorderPoint),
    [store.products]
  );

  const expiringItems = useMemo(
    () =>
      store.products.filter((p) => {
        if (p.active === false) return false;
        const days = daysUntilExpiry(p.expiryDate);
        return days !== null && days <= 90;
      }),
    [store.products]
  );

  const paymentLabel = (method: string) => {
    const m = method.toLowerCase();
    if (!isBn) return m.toUpperCase();
    if (m === 'cash') return 'ক্যাশ';
    if (m === 'bkash') return 'বিকাশ';
    if (m === 'nagad') return 'নগদ';
    if (m === 'rocket') return 'রকেট';
    if (m === 'card') return 'কার্ড';
    if (m === 'bank') return 'ব্যাংক';
    if (m.includes('baki')) return 'বাকি';
    return method.toUpperCase();
  };

  const paymentMix = useMemo(() => {
    const map = new Map<string, number>();
    for (const sale of store.sales) {
      if (sale.status === 'refunded') continue;
      for (const p of sale.payments) {
        map.set(p.method, (map.get(p.method) || 0) + p.amount);
      }
      if (sale.dueTotal > 0) {
        map.set('baki (due)', (map.get('baki (due)') || 0) + sale.dueTotal);
      }
    }
    return Array.from(map.entries()).map(([name, value]) => ({
      name: paymentLabel(name),
      value: Math.round(value),
    }));
  }, [store.sales, isBn]);

  const dailySalesChart = useMemo(() => {
    const buckets = new Map<string, { label: string; sales: number }>();
    for (const sale of store.sales) {
      if (sale.status === 'refunded') continue;
      let d = new Date();
      if (sale.createdAt && typeof sale.createdAt === 'object' && 'toDate' in sale.createdAt) {
        d = (sale.createdAt as { toDate: () => Date }).toDate();
      } else if (typeof sale.createdAt === 'string') {
        const parsed = new Date(sale.createdAt);
        if (!Number.isNaN(parsed.getTime())) d = parsed;
      }
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = d.toLocaleDateString(isBn ? 'bn-BD' : 'en-GB', { day: '2-digit', month: 'short' });
      const prev = buckets.get(key);
      if (prev) {
        prev.sales += sale.grandTotal;
      } else {
        buckets.set(key, { label, sales: sale.grandTotal });
      }
    }
    return Array.from(buckets.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-7)
      .map(([, val]) => ({ date: val.label, sales: Math.round(val.sales) }));
  }, [store.sales, isBn]);

  const hasData = store.products.length > 0 || store.sales.length > 0;
  const marginPct = statements.netSales > 0
    ? ((statements.grossProfit / statements.netSales) * 100).toFixed(1)
    : '0.0';

  const quickActions: Array<{
    label: string;
    desc: string;
    icon: typeof ShoppingCart;
    route: AppRoute;
    grad: string;
    softBg: string;
    borderHover: string;
    shadow: string;
  }> = [
    {
      label: t('qaNewSale'),
      desc: isBn ? 'দ্রুত বিল ও রসিদ' : 'Fast checkout & receipt',
      icon: ShoppingCart,
      route: 'pos',
      grad: 'from-emerald-500 to-teal-500',
      softBg: 'from-emerald-50 to-teal-50/50 dark:from-emerald-950/35 dark:to-teal-950/20',
      borderHover: 'hover:border-emerald-400',
      shadow: 'shadow-emerald-500/25',
    },
    {
      label: t('qaAddProduct'),
      desc: isBn ? 'স্টক ও বারকোড' : 'Manage SKUs & stock',
      icon: PackagePlus,
      route: 'inventory',
      grad: 'from-indigo-500 to-blue-500',
      softBg: 'from-indigo-50 to-sky-50/50 dark:from-indigo-950/35 dark:to-sky-950/20',
      borderHover: 'hover:border-indigo-400',
      shadow: 'shadow-indigo-500/25',
    },
    {
      label: t('qaCollectDue'),
      desc: isBn ? 'ডিজিটাল বাকির খাতা' : 'Customer ledger',
      icon: Wallet,
      route: 'customers',
      grad: 'from-amber-500 to-orange-500',
      softBg: 'from-amber-50 to-orange-50/50 dark:from-amber-950/35 dark:to-orange-950/20',
      borderHover: 'hover:border-amber-400',
      shadow: 'shadow-amber-500/25',
    },
    {
      label: t('qaNewOrder'),
      desc: isBn ? 'অনলাইন ও কুরিয়ার' : 'Social & COD courier',
      icon: Truck,
      route: 'orders',
      grad: 'from-rose-500 to-pink-500',
      softBg: 'from-rose-50 to-pink-50/50 dark:from-rose-950/35 dark:to-pink-950/20',
      borderHover: 'hover:border-rose-400',
      shadow: 'shadow-rose-500/25',
    },
  ];

  const kpis = [
    {
      label: t('kpiNetSales'),
      value: money(statements.netSales),
      sub: `${num(store.sales.length)} ${t('kpiInvoices')}`,
      icon: Banknote,
      grad: 'from-[#FF6B1A] to-amber-500',
      cardBg: 'from-orange-50/90 via-white to-white dark:from-orange-950/30 dark:via-[#0F172A] dark:to-[#0F172A]',
      border: 'border-orange-200/70 dark:border-orange-900/50',
      glow: 'hover:shadow-lg hover:shadow-orange-500/15',
    },
    {
      label: t('kpiGrossProfit'),
      value: money(statements.grossProfit),
      sub: `${t('kpiMargin')} ${num(marginPct)}%`,
      icon: TrendingUp,
      grad: 'from-emerald-500 to-teal-500',
      cardBg: 'from-emerald-50/90 via-white to-white dark:from-emerald-950/30 dark:via-[#0F172A] dark:to-[#0F172A]',
      border: 'border-emerald-200/70 dark:border-emerald-900/50',
      glow: 'hover:shadow-lg hover:shadow-emerald-500/15',
    },
    {
      label: t('kpiReceivable'),
      value: money(totalReceivables),
      sub: `${num(store.customers.filter((c) => c.balanceDue > 0).length)} ${t('kpiCustomersDue')}`,
      icon: Users,
      grad: 'from-amber-500 to-rose-500',
      cardBg: 'from-amber-50/90 via-white to-white dark:from-amber-950/30 dark:via-[#0F172A] dark:to-[#0F172A]',
      border: 'border-amber-200/70 dark:border-amber-900/50',
      glow: 'hover:shadow-lg hover:shadow-amber-500/15',
    },
    {
      label: t('kpiStockVal'),
      value: money(inventoryValue),
      sub: `${num(lowStockItems.length)} ${t('kpiLowStock')} · ${num(expiringItems.length)} ${t('kpiExpiringSoon')}`,
      icon: Boxes,
      grad: 'from-indigo-500 to-sky-500',
      cardBg: 'from-indigo-50/90 via-white to-white dark:from-indigo-950/30 dark:via-[#0F172A] dark:to-[#0F172A]',
      border: 'border-indigo-200/70 dark:border-indigo-900/50',
      glow: 'hover:shadow-lg hover:shadow-indigo-500/15',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Vibrant Welcome Banner */}
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-[#FF6B1A] via-orange-500 to-rose-500 text-white shadow-xl shadow-orange-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute -right-12 -top-12 w-48 h-48 rounded-full bg-white/15 blur-2xl pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute left-1/3 -bottom-16 w-48 h-48 rounded-full bg-amber-300/25 blur-2xl pointer-events-none"
        />
        <div className="relative z-10">
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
            {t('dashTitle')}
          </h1>
          <p className="text-sm text-white/90 mt-1">
            {store.tenant?.name} · {t('dashSubtitle')}
          </p>
        </div>
        <div className="relative z-10 flex flex-wrap items-center gap-2.5 shrink-0">
          {!store.tenant?.seeded && store.products.length === 0 && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleLoadSample()}
              className="px-4 py-2.5 text-xs font-semibold rounded-xl bg-white/20 hover:bg-white/30 backdrop-blur-sm border border-white/30 text-white whitespace-nowrap active:scale-95 disabled:opacity-50"
            >
              {t('loadSampleData')}
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('pos')}
            className="rf-btn-shine flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-white text-[#E8590C] hover:bg-orange-50 shadow-lg shadow-black/10 whitespace-nowrap active:scale-95"
          >
            {t('openPos')}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {seedError && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {seedError}
        </div>
      )}

      {/* Vibrant Quick Actions */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {quickActions.map((qa, idx) => {
          const Icon = qa.icon;
          return (
            <button
              key={qa.route}
              type="button"
              onClick={() => onNavigate(qa.route)}
              className={`group text-left p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-gradient-to-br ${qa.softBg} ${qa.borderHover} flex items-center gap-3.5 rf-card-hover hover:shadow-md animate-page-enter stagger-${idx + 1}`}
            >
              <div
                className={`w-11 h-11 rounded-xl bg-gradient-to-br ${qa.grad} text-white flex items-center justify-center shrink-0 shadow-md ${qa.shadow} transition-transform group-hover:scale-110`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                  {qa.label}
                </div>
                <div className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                  {qa.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Colorful KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`p-5 rounded-2xl border ${kpi.border} bg-gradient-to-br ${kpi.cardBg} rf-card-hover ${kpi.glow} animate-page-enter stagger-${idx + 1}`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {kpi.label}
                </div>
                <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${kpi.grad} text-white flex items-center justify-center shadow-sm shrink-0`}>
                  <Icon className="w-4 h-4" />
                </div>
              </div>
              <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-3">
                {kpi.value}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                {kpi.sub}
              </div>
            </div>
          );
        })}
      </div>

      {!hasData ? (
        <div className="p-10 rounded-3xl border-2 border-dashed border-orange-300/80 dark:border-orange-800/70 text-center space-y-4 bg-white/90 dark:bg-[#0F172A]/90 shadow-sm">
          <h2 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            {t('emptyDashTitle')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
            {t('emptyDashDesc')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleLoadSample()}
              className="rf-btn-shine px-5 py-2.5 text-sm font-semibold rounded-xl bg-gradient-to-r from-[#FF6B1A] to-amber-500 text-white shadow-md shadow-orange-500/25 active:scale-95 disabled:opacity-50"
            >
              {t('loadSampleData')}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="px-5 py-2.5 text-sm font-semibold border border-indigo-300 dark:border-indigo-700 text-indigo-700 dark:text-indigo-300 rounded-xl hover:bg-indigo-50 dark:hover:bg-indigo-950/40 active:scale-95"
            >
              {t('addFirstProduct')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid lg:grid-cols-3 gap-5">
          {/* Sales by Date */}
          <div className="lg:col-span-2 p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                {t('salesTrendTitle')}
              </h2>
              <span className="text-xs text-slate-500 font-mono">
                {t('tbVariance')}: {money(statements.difference, true)}
              </span>
            </div>
            <div className="h-64 w-full">
              {dailySalesChart.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={dailySalesChart}>
                    <defs>
                      <linearGradient id="rfSalesBar" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF6B1A" />
                        <stop offset="55%" stopColor="#F59E0B" />
                        <stop offset="100%" stopColor="#FB7185" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(100,116,139,0.18)" />
                    <XAxis dataKey="date" tick={{ fontSize: 12 }} stroke="#64748B" />
                    <YAxis tick={{ fontSize: 12 }} stroke="#64748B" />
                    <Tooltip
                      formatter={(val: unknown) => [money(Number(val)), isBn ? 'বিক্রয়' : 'Sales']}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid rgba(255,107,26,0.25)',
                        boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="sales" fill="url(#rfSalesBar)" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400">
                  {t('noChartDataYet')}
                </div>
              )}
            </div>
          </div>

          {/* Payment Tender Mix */}
          <div className="p-5 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 shadow-sm">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white mb-4">
              {t('paymentMixTitle')}
            </h2>
            <div className="h-48 w-full">
              {paymentMix.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={paymentMix}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={52}
                      outerRadius={80}
                      paddingAngle={3}
                    >
                      {paymentMix.map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) => money(Number(val))}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm text-slate-400 text-center">
                  {t('noPaymentMixYet')}
                </div>
              )}
            </div>
            <div className="space-y-2 mt-3">
              {paymentMix.map((entry, idx) => (
                <div key={entry.name} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300 font-medium">
                    <span
                      className="w-3 h-3 rounded"
                      style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                    />
                    {entry.name}
                  </span>
                  <span className="font-mono tabular-nums font-bold">{money(entry.value)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Alerts & Recent Activity */}
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-amber-50/80 to-rose-50/40 dark:from-amber-950/25 dark:to-rose-950/15">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {t('watchlistTitle')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('inventory')}
              className="text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
            >
              {t('manageInventory')}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {[...expiringItems.filter((p) => isExpiredDate(p.expiryDate)), ...lowStockItems].slice(0, 6).map((p) => {
              const expired = isExpiredDate(p.expiryDate);
              return (
                <div
                  key={`${p.id}_${expired ? 'exp' : 'low'}`}
                  className="flex items-center justify-between px-5 py-3 text-sm hover:bg-amber-50/40 dark:hover:bg-slate-800/50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white truncate">
                      {isBn && p.nameBn ? p.nameBn : p.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {p.sku} · {p.category}
                      {p.expiryDate ? ` · ${isBn ? 'মেয়াদ' : 'Exp'} ${num(p.expiryDate)}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0 ml-4">
                    {expired ? (
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 dark:text-rose-400">
                        <AlertTriangle className="w-3.5 h-3.5" /> {t('expired')}
                      </span>
                    ) : (
                      <span className="font-mono tabular-nums text-xs font-bold text-amber-600 dark:text-amber-400">
                        {num(p.stockQty)} / {num(p.reorderPoint)} {p.unit}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
            {lowStockItems.length === 0 && expiringItems.length === 0 && (
              <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('noStockAlerts')}
              </div>
            )}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-emerald-50/80 to-sky-50/40 dark:from-emerald-950/25 dark:to-sky-950/15">
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {t('recentInvoicesTitle')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('shifts')}
              className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline"
            >
              {t('shiftsAndReturnsLink')}
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
            {store.sales.slice(0, 6).map((sale) => (
              <div
                key={sale.id}
                className="flex items-center justify-between px-5 py-3 text-sm hover:bg-emerald-50/40 dark:hover:bg-slate-800/50 transition-colors"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                    {sale.invoiceNo}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {sale.customerName || (isBn ? 'সাধারণ ক্রেতা' : 'Walk-in')} · {num(sale.items.length)} {isBn ? 'টি পণ্য' : 'items'} · {sale.status}
                  </div>
                </div>
                <div className="text-right font-mono tabular-nums shrink-0 ml-4">
                  <div className="text-sm font-bold text-emerald-700 dark:text-emerald-400">{money(sale.grandTotal)}</div>
                  {sale.dueTotal > 0 && (
                    <div className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                      {t('due')} {money(sale.dueTotal)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {store.sales.length === 0 && (
              <div className="px-5 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
                {t('noSalesYet')}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
