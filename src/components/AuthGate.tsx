import { FormEvent, useState } from 'react';
import {
  Moon,
  Sun,
  ArrowRight,
  Store,
  BookOpen,
  CreditCard,
  Package,
  Printer,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { useI18n } from '../lib/i18n';
import { LanguageSwitch } from './LanguageSwitch';
import { PWAInstallButton } from './PWAInstallButton';

interface Props {
  user: User | null;
  dark: boolean;
  onToggleTheme: () => void;
  onSignIn: () => Promise<void>;
  onCreateWorkspace: (input: {
    businessName: string;
    branchName: string;
    binNumber: string;
    phone: string;
    address: string;
    vatDefaultRate: number;
    language: 'en' | 'bn';
  }) => Promise<void>;
  onLogout: () => Promise<void>;
}

export function AuthGate({
  user,
  dark,
  onToggleTheme,
  onSignIn,
  onCreateWorkspace,
  onLogout,
}: Props) {
  const { lang, setLang, t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [businessName, setBusinessName] = useState('');
  const [branchName, setBranchName] = useState(lang === 'bn' ? 'ঢাকা প্রধান শাখা' : 'Dhaka Main Branch');
  const [binNumber, setBinNumber] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState(lang === 'bn' ? 'ঢাকা, বাংলাদেশ' : 'Dhaka, Bangladesh');
  const [vatDefaultRate, setVatDefaultRate] = useState('5');
  const [invoiceLang, setInvoiceLang] = useState<'en' | 'bn'>(lang);

  const handleLogin = async () => {
    setError(null);
    setBusy(true);
    try {
      await onSignIn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleSetup = async (e: FormEvent) => {
    e.preventDefault();
    if (!businessName.trim()) {
      setError(lang === 'bn' ? 'দোকানের নাম লিখুন।' : 'Enter your business name.');
      return;
    }
    setError(null);
    setBusy(true);
    try {
      await onCreateWorkspace({
        businessName,
        branchName,
        binNumber,
        phone,
        address,
        vatDefaultRate: Number(vatDefaultRate) || 0,
        language: invoiceLang,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create workspace.');
    } finally {
      setBusy(false);
    }
  };

  const features = [
    {
      icon: BookOpen,
      title: t('featBooksTitle'),
      desc: t('featBooksDesc'),
      grad: 'from-emerald-500 to-teal-500',
      shadow: 'shadow-emerald-500/25',
    },
    {
      icon: CreditCard,
      title: t('featPayTitle'),
      desc: t('featPayDesc'),
      grad: 'from-[#FF6B1A] to-amber-500',
      shadow: 'shadow-orange-500/25',
    },
    {
      icon: Package,
      title: t('featInvTitle'),
      desc: t('featInvDesc'),
      grad: 'from-indigo-500 to-blue-500',
      shadow: 'shadow-indigo-500/25',
    },
    {
      icon: Printer,
      title: t('featReceiptTitle'),
      desc: t('featReceiptDesc'),
      grad: 'from-rose-500 to-pink-500',
      shadow: 'shadow-rose-500/25',
    },
  ];

  return (
    <div className="min-h-screen bg-white dark:bg-[#0B101B] text-slate-900 dark:text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-4 px-5 lg:px-12 py-4 border-b border-slate-200/70 dark:border-slate-800/70 bg-white/85 dark:bg-[#0F172A]/85 backdrop-blur-md sticky top-0 z-20">
        <div className="flex items-center gap-2.5 shrink-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF6B1A] via-orange-500 to-amber-400 flex items-center justify-center text-white shadow-md shadow-orange-500/30">
            <Store className="w-4 h-4" />
          </div>
          <span className="font-display font-bold text-lg tracking-tight whitespace-nowrap">
            {t('appName')}{' '}
            <span className="bg-gradient-to-r from-[#FF6B1A] to-rose-500 bg-clip-text text-transparent">
              BD
            </span>
          </span>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <PWAInstallButton variant="compact" />
          <LanguageSwitch onSelect={(next) => setInvoiceLang(next)} />
          <button
            type="button"
            onClick={onToggleTheme}
            className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-amber-400 hover:text-amber-500 active:scale-95"
            aria-label={t('toggleTheme')}
          >
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </header>

      <main className="flex-1 grid lg:grid-cols-2 items-stretch">
        <section className="flex flex-col justify-center px-6 lg:px-16 py-12 lg:py-20 rf-hero-mesh border-b lg:border-b-0 lg:border-r border-slate-200/70 dark:border-slate-800/70">
          <div className="max-w-lg space-y-7 animate-page-enter">
            <h1 className="font-display text-3xl lg:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.15] text-balance">
              {t('authHeroTitle')}
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed">
              {t('authHeroDesc')}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
              {features.map((f, i) => {
                const Icon = f.icon;
                return (
                  <div
                    key={i}
                    className="p-4 rounded-2xl bg-white/80 dark:bg-slate-900/70 backdrop-blur-sm border border-white/80 dark:border-slate-800 shadow-sm rf-card-hover flex items-start gap-3"
                  >
                    <div className={`w-9 h-9 rounded-xl bg-gradient-to-br ${f.grad} text-white flex items-center justify-center shrink-0 shadow-md ${f.shadow}`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm text-slate-900 dark:text-white">
                        {f.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-snug">
                        {f.desc}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="flex items-center justify-center px-6 lg:px-16 py-12 rf-canvas">
          {!user ? (
            <div className="w-full max-w-md p-7 rounded-3xl bg-white/95 dark:bg-[#0F172A]/95 border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-slate-200/60 dark:shadow-black/40 space-y-6 animate-modal-in">
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#FF6B1A] via-orange-500 to-rose-500 text-white flex items-center justify-center shadow-lg shadow-orange-500/30">
                <Store className="w-6 h-6" />
              </div>
              <div>
                <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                  {t('signInTitle')}
                </h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
                  {t('signInSub')}
                </p>
              </div>
              {error && (
                <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}
              <button
                type="button"
                disabled={busy}
                onClick={handleLogin}
                className="w-full rf-btn-shine flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-gradient-to-r from-[#FF6B1A] via-orange-500 to-amber-500 hover:brightness-105 disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-orange-500/30 active:scale-[0.98]"
              >
                {busy ? t('connecting') : t('continueGoogle')}
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                {t('authFooter')}
              </p>
            </div>
          ) : (
            <form
              onSubmit={handleSetup}
              className="w-full max-w-md p-7 rounded-3xl bg-white/95 dark:bg-[#0F172A]/95 border border-slate-200/80 dark:border-slate-800 shadow-xl shadow-slate-200/60 dark:shadow-black/40 space-y-4 animate-modal-in"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
                    {t('createBizTitle')}
                  </h2>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    {t('signedInAs')} {user.email}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void onLogout()}
                  className="text-xs font-medium text-rose-600 dark:text-rose-400 hover:underline whitespace-nowrap"
                >
                  {t('signOut')}
                </button>
              </div>

              {error && (
                <div className="p-3 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-sm text-rose-700 dark:text-rose-300">
                  {error}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('bizNameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  placeholder={t('bizNamePlaceholder')}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('primaryBranch')}
                  </label>
                  <input
                    type="text"
                    value={branchName}
                    onChange={(e) => setBranchName(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: ঢাকা প্রধান শাখা' : 'e.g. Dhaka Main Branch'}
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('phone')}
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('binTaxId')}
                  </label>
                  <input
                    type="text"
                    value={binNumber}
                    onChange={(e) => setBinNumber(e.target.value)}
                    placeholder="001234567-0101"
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    {t('defaultVat')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={vatDefaultRate}
                    onChange={(e) => setVatDefaultRate(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: ৫' : 'e.g. 5'}
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('address')}
                </label>
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মিরপুর-১০, ঢাকা' : 'e.g. Mirpur-10, Dhaka'}
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-orange-500/40 focus:border-orange-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t('defaultInvoiceLang')}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => { setInvoiceLang('en'); setLang('en'); }}
                    className={`py-2.5 px-3 rounded-xl text-sm font-semibold border active:scale-[0.98] ${
                      invoiceLang === 'en'
                        ? 'border-transparent bg-gradient-to-r from-[#FF6B1A] to-amber-500 text-white shadow-md shadow-orange-500/25'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => { setInvoiceLang('bn'); setLang('bn'); }}
                    className={`py-2.5 px-3 rounded-xl text-sm font-semibold border active:scale-[0.98] ${
                      invoiceLang === 'bn'
                        ? 'border-transparent bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md shadow-emerald-500/25'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    বাংলা (Bangla)
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={busy}
                className="w-full rf-btn-shine py-3.5 rounded-xl bg-gradient-to-r from-[#FF6B1A] via-orange-500 to-amber-500 hover:brightness-105 disabled:opacity-60 text-white font-semibold text-sm shadow-lg shadow-orange-500/30 active:scale-[0.98] mt-2"
              >
                {busy ? t('settingUp') : t('launchBtn')}
              </button>
            </form>
          )}
        </section>
      </main>
    </div>
  );
}
