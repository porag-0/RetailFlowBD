import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Smartphone } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { PWAInstallButton } from './PWAInstallButton';

interface ApkStatus {
  available: boolean;
  source: 'local' | 'external' | 'none';
  fileName: string;
  sizeBytes: number | null;
  downloadUrl: string | null;
}

function formatMb(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AndroidApkCard() {
  const { lang, t } = useI18n();
  const isBn = lang === 'bn';
  const [status, setStatus] = useState<ApkStatus | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/app/apk-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ApkStatus | null) => {
        if (active && data) setStatus(data);
      })
      .catch(() => {
        if (active) {
          setStatus({ available: false, source: 'none', fileName: 'RetailFlow-BD.apk', sizeBytes: null, downloadUrl: null });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const copyAppUrl = async () => {
    if (!appOrigin) return;
    try {
      await navigator.clipboard.writeText(appOrigin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  return (
    <div className="rounded-2xl border border-orange-200/80 dark:border-orange-900/50 bg-gradient-to-r from-orange-50/80 via-white to-rose-50/50 dark:from-orange-950/25 dark:via-[#0F172A] dark:to-rose-950/15 p-5 space-y-4 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF6B1A] to-rose-500 text-white flex items-center justify-center shadow-sm">
              <Smartphone className="w-4 h-4" />
            </span>
            <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
              {t('appInstallCardTitle')}
            </h2>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 max-w-2xl">
            {t('appInstallCardDesc')}
          </p>
          <p className="text-[11px] text-orange-800/80 dark:text-orange-200/80 max-w-2xl">
            {isBn
              ? 'ওয়েব ও অ্যান্ড্রয়েড APK একই ব্যাকএন্ড এবং রিয়েল-টাইম ডেটাবেসে সংযুক্ত থাকে — সব বিক্রি, স্টক ও হিসাব তাৎক্ষণিকভাবে সিঙ্ক হয়।'
              : 'Web and Android APK share the exact same backend and real-time database — every sale, stock update, and ledger entry syncs instantly across devices.'}
          </p>
        </div>
        <div className="shrink-0 w-full sm:w-44">
          <PWAInstallButton variant="full" />
        </div>
      </div>

      {/* Direct Android APK Section */}
      <div className="pt-3 border-t border-orange-200/70 dark:border-orange-900/40 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {status?.available && status.downloadUrl ? (
          <>
            <div className="text-xs text-emerald-800 dark:text-emerald-200 space-y-0.5">
              <div className="font-semibold">
                {isBn
                  ? `অ্যান্ড্রয়েড APK ডাউনলোডের জন্য প্রস্তুত${status.sizeBytes ? ` (${formatMb(status.sizeBytes)})` : ''}`
                  : `Signed Android APK ready to download${status.sizeBytes ? ` (${formatMb(status.sizeBytes)})` : ''}`}
              </div>
              <div className="text-[11px] opacity-80">
                {isBn
                  ? 'ফোনে ডাউনলোড করে ফাইলটি ওপেন করুন এবং প্রয়োজনে "Install unknown apps" অনুমতি দিন।'
                  : 'Download on your Android phone, open the file, and allow "Install unknown apps" when prompted.'}
              </div>
            </div>
            <a
              href={status.downloadUrl}
              download={status.fileName}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-gradient-to-r from-emerald-600 to-teal-600 text-white hover:brightness-105 active:scale-[0.99] shadow-sm whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              {isBn ? 'Android APK ডাউনলোড করুন' : 'Download Android APK'}
            </a>
          </>
        ) : (
          <>
            <div className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
              <div className="font-semibold">
                {status === null
                  ? isBn ? 'APK অবস্থা যাচাই করা হচ্ছে...' : 'Checking Android APK status...'
                  : isBn
                  ? 'APK ডাউনলোড স্লট প্রস্তুত — সাইনড APK এখনও আপলোড করা হয়নি'
                  : 'Direct APK download endpoint is live — signed APK not uploaded yet'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {isBn
                  ? 'PWABuilder-এ এই URL দিয়ে সাইনড APK তৈরি করে public/downloads/RetailFlow-BD.apk-এ রাখুন অথবা ANDROID_APK_URL সেট করুন (বিস্তারিত: docs/ANDROID_APK_GUIDE.md)।'
                  : 'Build your signed APK via PWABuilder or GitHub Actions, then place it at public/downloads/RetailFlow-BD.apk or set ANDROID_APK_URL in Secrets (guide: docs/ANDROID_APK_GUIDE.md).'}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={copyAppUrl}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-orange-300 dark:border-orange-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 hover:bg-orange-50 dark:hover:bg-orange-950/40 whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied
                  ? isBn ? 'কপি হয়েছে' : 'Copied URL'
                  : isBn ? 'লাইভ URL কপি' : 'Copy Live URL'}
              </button>
              <a
                href="https://www.pwabuilder.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 dark:bg-[#FF7A1A] text-white hover:opacity-95 whitespace-nowrap"
              >
                {isBn ? 'PWABuilder-এ APK তৈরি করুন' : 'Generate APK (PWABuilder)'}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
