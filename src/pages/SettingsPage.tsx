import { FormEvent, useEffect, useState } from 'react';
import { Download, ExternalLink, MessageCircle } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { formatTimestamp } from '../lib/firebase';
import { useI18n } from '../lib/i18n';
import { fetchWhatsAppStatus } from '../lib/whatsapp';
import { AndroidApkCard } from '../components/AndroidApkCard';

interface Props {
  store: RetailStore;
}

export function SettingsPage({ store }: Props) {
  const { lang, setLang, t, num } = useI18n();
  const isBn = lang === 'bn';

  const [name, setName] = useState(store.tenant?.name || '');
  const [binNumber, setBinNumber] = useState(store.tenant?.binNumber || '');
  const [phone, setPhone] = useState(store.tenant?.phone || '');
  const [address, setAddress] = useState(store.tenant?.address || '');
  const [vatDefaultRate, setVatDefaultRate] = useState(String(store.tenant?.vatDefaultRate ?? 5));
  const [language, setLanguage] = useState<'en' | 'bn'>(lang || store.tenant?.language || 'en');
  const [savedMsg, setSavedMsg] = useState('');

  const [brName, setBrName] = useState('');
  const [brCode, setBrCode] = useState('');
  const [brAddress, setBrAddress] = useState('');
  const [brPhone, setBrPhone] = useState('');
  const [waConfigured, setWaConfigured] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void fetchWhatsAppStatus().then((r) => setWaConfigured(r.configured));
  }, []);

  useEffect(() => {
    if (!store.tenant) return;
    setName(store.tenant.name || '');
    setBinNumber(store.tenant.binNumber || '');
    setPhone(store.tenant.phone || '');
    setAddress(store.tenant.address || '');
    setVatDefaultRate(String(store.tenant.vatDefaultRate ?? 5));
    setLanguage(store.tenant.language || lang || 'en');
  }, [store.tenant]);

  const handleSaveOrg = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      setLang(language);
      await store.updateTenantSettings({
        name,
        binNumber,
        phone,
        address,
        vatDefaultRate: Number(vatDefaultRate) || 0,
        language,
      });
      setSavedMsg(isBn ? 'ব্যবসার তথ্য সংরক্ষিত হয়েছে।' : 'Business settings saved.');
      window.setTimeout(() => setSavedMsg(''), 3000);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save business settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddBranch = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.saveBranch({ name: brName, code: brCode, address: brAddress, phone: brPhone });
      setBrName('');
      setBrCode('');
      setBrAddress('');
      setBrPhone('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not add branch.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-slate-800 via-slate-700 to-indigo-700 text-white shadow-lg shadow-slate-700/20">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('settingsTitle')}</h1>
        <p className="text-sm text-white/90 mt-1">
          {isBn
            ? 'বিআইএন/ভ্যাট, শাখা, প্ল্যান লিমিট, ব্যাকআপ, এপিআই এবং অডিট লগ পরিচালনা করুন'
            : 'Configure BIN/VAT, branches, SaaS plan limits, data backups, API documentation, and audit logs'}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-2 gap-5">
        <form onSubmit={handleSaveOrg} className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 p-5 space-y-3 text-xs shadow-sm">
          <h2 className="font-display text-sm font-semibold">{t('orgProfileTitle')}</h2>
          <div>
            <label className="block text-neutral-500 mb-1">{isBn ? 'প্রতিষ্ঠানের নাম' : 'Business Name'}</label>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder={isBn ? 'যেমন: রহমান স্টোর' : 'e.g. Rahman Store'} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'বিআইএন / ট্যাক্স আইডি' : 'BIN / Tax ID'}</label>
              <input value={binNumber} onChange={(e) => setBinNumber(e.target.value)} placeholder="001234567-0101" className="w-full px-3 py-2.5 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'ডিফল্ট ভ্যাট হার (%)' : 'Default VAT Rate (%)'}</label>
              <input type="number" step="0.5" min="0" max="100" value={vatDefaultRate} onChange={(e) => setVatDefaultRate(e.target.value)} placeholder="5" className="w-full px-3 py-2.5 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-neutral-500 mb-1">{t('phone')}</label>
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="017XXXXXXXX" className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'ভাষা (অ্যাপ ও রসিদ)' : 'Language (App & Receipts)'}</label>
              <select
                value={language}
                onChange={(e) => {
                  const next = e.target.value as 'en' | 'bn';
                  setLanguage(next);
                  setLang(next);
                }}
                className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
              >
                <option value="en">English (UI &amp; Receipts)</option>
                <option value="bn">বাংলা (ইন্টারফেস ও রসিদ)</option>
              </select>
            </div>
          </div>
          <div>
            <label className="block text-neutral-500 mb-1">{t('address')}</label>
            <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder={isBn ? 'দোকানের পূর্ণ ঠিকানা' : 'Full store address'} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div className="flex items-center justify-between pt-2">
            <span className="text-emerald-600 font-medium">{savedMsg}</span>
            <button type="submit" disabled={busy} className="px-4 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50">{t('saveProfileBtn')}</button>
          </div>
        </form>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 p-5 space-y-4 text-xs shadow-sm">
          <h2 className="font-display text-sm font-semibold">{t('planBackupTitle')}</h2>
          <div className="space-y-1.5 text-neutral-600 dark:text-neutral-300">
            <div className="flex justify-between"><span>{isBn ? 'প্ল্যান' : 'Plan Tier'}</span><span className="font-semibold capitalize">{store.tenant?.planId}</span></div>
            <div className="flex justify-between"><span>{isBn ? 'শাখা' : 'Branches'}</span><span className="font-mono">{num(store.branches.length)} / {num(store.tenant?.maxBranches ?? 0)}</span></div>
            <div className="flex justify-between"><span>{isBn ? 'ব্যবহারকারী' : 'Users'}</span><span className="font-mono">{num(store.members.length)} / {num(store.tenant?.maxUsers ?? 0)}</span></div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2 border-t border-neutral-200 dark:border-neutral-800">
            <button
              type="button"
              onClick={store.exportTenantBackup}
              className="inline-flex items-center gap-1.5 px-3 py-2 font-medium rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <Download className="w-3.5 h-3.5" /> {t('exportBackupBtn')}
            </button>
            <a
              href="/api/docs/openapi.json"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 font-medium rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <ExternalLink className="w-3.5 h-3.5" /> OpenAPI Spec
            </a>
            {!store.tenant?.seeded && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setErrorMsg(null);
                  setBusy(true);
                  try {
                    await store.loadSampleData();
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Failed to load sample data.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50"
              >
                {t('loadSampleData')}
              </button>
            )}
          </div>
          <p className="text-[11px] text-neutral-500">
            {isBn
              ? 'অডিট ও রোডম্যাপ নথি docs/ ফোল্ডারে সংরক্ষিত আছে।'
              : 'Audit documents are saved under docs/ (ARCHITECTURE_AUDIT.md, COMPETITIVE_GAP_ANALYSIS.md, PRODUCT_UPGRADE_ROADMAP.md).'}
          </p>
        </div>
      </div>

      {/* Install App & Android APK Card */}
      <AndroidApkCard />

      {/* WhatsApp Auto-Receipt Status */}
      <div className="rounded-2xl border border-emerald-200/80 dark:border-emerald-900/50 bg-gradient-to-r from-emerald-50/75 via-white to-teal-50/50 dark:from-emerald-950/25 dark:via-[#0F172A] dark:to-teal-950/15 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-sm">
              <MessageCircle className="w-4 h-4" />
            </span>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {t('waSettingsTitle')}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
            {waConfigured
              ? isBn
                ? 'পিওএস-এ ক্রেতার নম্বর দিয়ে বিল সম্পন্ন করলেই রসিদ স্বয়ংক্রিয়ভাবে ব্যাকগ্রাউন্ডে হোয়াটসঅ্যাপে চলে যাবে।'
                : 'When a cashier enters a customer phone number at checkout, receipts are automatically sent in the background via Meta WhatsApp Business Cloud API.'
              : isBn
              ? 'স্বয়ংক্রিয় ব্যাকগ্রাউন্ড মেসেজের জন্য Settings → Secrets-এ WHATSAPP_ACCESS_TOKEN এবং WHATSAPP_PHONE_NUMBER_ID যোগ করুন। এর আগ পর্যন্ত ওয়ান-ক্লিক হোয়াটসঅ্যাপ লিংক চালু থাকবে।'
              : 'To send silently in the background, add WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID in Settings → Secrets. Until then, cashiers can send receipts in one click from the receipt preview.'}
          </p>
        </div>
        <div className={`shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold border ${
          waConfigured
            ? 'border-emerald-300 dark:border-emerald-700 bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-200'
            : 'border-amber-300 dark:border-amber-700 bg-amber-100/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200'
        }`}>
          {waConfigured === null ? '...' : waConfigured ? t('waStatusConnected') : t('waStatusManual')}
        </div>
      </div>

      {/* Branches */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] p-5 space-y-4">
        <h2 className="font-display text-sm font-semibold">{t('branchesTitle')}</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          {store.branches.map((b) => (
            <div key={b.id} className="p-3.5 rounded-xl border border-neutral-200 dark:border-neutral-800">
              <div className="font-semibold">{b.name}</div>
              <div className="font-mono text-neutral-500">{b.code}</div>
              <div className="text-neutral-500 mt-1">{b.address}</div>
            </div>
          ))}
        </div>
        <form onSubmit={handleAddBranch} className="grid sm:grid-cols-5 gap-2 items-end text-xs pt-3 border-t border-neutral-200 dark:border-neutral-800">
          <div>
            <label className="block text-neutral-500 mb-1">{isBn ? 'শাখার নাম *' : 'Branch Name *'}</label>
            <input required placeholder={isBn ? 'যেমন: উত্তরা শাখা' : 'e.g. Uttara Branch'} value={brName} onChange={(e) => setBrName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div>
            <label className="block text-neutral-500 mb-1">{isBn ? 'শাখার কোড *' : 'Branch Code *'}</label>
            <input required placeholder="DHK-02" value={brCode} onChange={(e) => setBrCode(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div>
            <label className="block text-neutral-500 mb-1">{t('address')}</label>
            <input placeholder={isBn ? 'শাখার ঠিকানা' : 'Branch address'} value={brAddress} onChange={(e) => setBrAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <div>
            <label className="block text-neutral-500 mb-1">{t('phone')}</label>
            <input placeholder="017XXXXXXXX" value={brPhone} onChange={(e) => setBrPhone(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
          </div>
          <button type="submit" disabled={busy} className="px-4 py-2 font-semibold rounded-xl bg-neutral-900 dark:bg-[#FF7A1A] text-white h-[38px] disabled:opacity-50">{t('addBranchBtn')}</button>
        </form>
      </div>

      {/* Team Members */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 font-display text-sm font-semibold">
          {t('employeesTitle')}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-3 px-4">{isBn ? 'নাম' : 'Name'}</th>
                <th className="py-3 px-4">{isBn ? 'ইমেইল' : 'Email'}</th>
                <th className="py-3 px-4">{isBn ? 'দায়িত্ব' : 'Role'}</th>
                <th className="py-3 px-4 text-right">{isBn ? 'কমিশন %' : 'Commission %'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.members.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 font-medium">{m.displayName}</td>
                  <td className="py-2.5 px-4 text-neutral-500">{m.email}</td>
                  <td className="py-2.5 px-4 capitalize">{m.role.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 text-right font-mono">{num(m.commissionRate)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Audit Log */}
      <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 font-display text-sm font-semibold">
          {t('auditLogTitle')}
        </div>
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-64 overflow-y-auto text-xs">
          {store.auditLogs.map((l) => (
            <div key={l.id} className="px-5 py-2.5 flex justify-between gap-4">
              <div>
                <span className="font-semibold">{l.action.replace(/_/g, ' ')}</span>
                <span className="text-neutral-500"> · {l.summary}</span>
              </div>
              <div className="text-neutral-400 whitespace-nowrap">{l.actorName} · {num(formatTimestamp(l.createdAt))}</div>
            </div>
          ))}
          {store.auditLogs.length === 0 && (
            <div className="py-6 text-center text-neutral-400">
              {isBn ? 'এখনো কোনো কার্যক্রম লগ হয়নি।' : 'No sensitive actions logged yet.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
