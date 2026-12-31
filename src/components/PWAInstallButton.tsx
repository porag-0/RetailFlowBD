import { useEffect, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useI18n } from '../lib/i18n';

interface Props {
  variant?: 'compact' | 'full';
}

interface ApkStatus {
  available: boolean;
  fileName: string;
  sizeBytes: number | null;
  downloadUrl: string | null;
}

export function PWAInstallButton({ variant = 'compact' }: Props) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const { t, lang } = useI18n();
  const isBn = lang === 'bn';
  const [showGuide, setShowGuide] = useState(false);
  const [apkStatus, setApkStatus] = useState<ApkStatus | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/api/app/apk-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ApkStatus | null) => {
        if (active && data) setApkStatus(data);
      })
      .catch(() => {
        if (active) {
          setApkStatus({ available: false, fileName: 'RetailFlow-BD.apk', sizeBytes: null, downloadUrl: null });
        }
      });
    return () => {
      active = false;
    };
  }, []);

  if (isInstalled) {
    return null;
  }

  const apkReady = Boolean(apkStatus?.available && apkStatus.downloadUrl);

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  const appOrigin = typeof window !== 'undefined' ? window.location.origin : '';

  const copyUrl = async () => {
    if (!appOrigin) return;
    try {
      await navigator.clipboard.writeText(appOrigin);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const buttonLabel = apkReady
    ? isBn
      ? 'APK ডাউনলোড'
      : 'Download APK'
    : isIOS
    ? t('installAppIos')
    : t('installApp');

  const apkSizeLabel =
    apkStatus?.sizeBytes && apkStatus.sizeBytes > 0
      ? ` (${(apkStatus.sizeBytes / (1024 * 1024)).toFixed(1)} MB)`
      : '';

  const buttonClass =
    variant === 'full'
      ? 'rf-btn-shine w-full flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FF6B1A] via-orange-500 to-rose-500 px-4 py-2.5 text-sm font-bold text-white shadow-md shadow-orange-500/25 hover:brightness-105 active:scale-[0.98]'
      : 'inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#FF6B1A] to-rose-500 px-3 py-2 text-xs font-bold text-white shadow-sm shadow-orange-500/25 hover:brightness-105 active:scale-95 whitespace-nowrap';

  return (
    <>
      {apkReady && apkStatus?.downloadUrl ? (
        <a
          href={apkStatus.downloadUrl}
          download={apkStatus.fileName}
          className={buttonClass}
          title={`${buttonLabel}${apkSizeLabel}`}
          aria-label={`${buttonLabel}${apkSizeLabel}`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className={variant === 'compact' ? 'hidden sm:inline' : ''}>{buttonLabel}</span>
        </a>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className={buttonClass}
          title={buttonLabel}
          aria-label={buttonLabel}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span className={variant === 'compact' ? 'hidden sm:inline' : ''}>{buttonLabel}</span>
        </button>
      )}

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-sm p-6 space-y-4 animate-modal-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#FF6B1A] to-rose-500 text-white flex items-center justify-center shadow-md shadow-orange-500/25">
                  <Smartphone className="w-5 h-5" />
                </span>
                <div>
                  <h3 className="font-display text-base font-bold text-slate-900 dark:text-white">
                    {t('installGuideTitle')}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {isBn ? 'RetailFlow BD — ওয়েব ও অ্যান্ড্রয়েড অ্যাপ' : 'RetailFlow BD — Web & Android App'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label={t('close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {apkStatus?.available && apkStatus.downloadUrl && (
              <a
                href={apkStatus.downloadUrl}
                download={apkStatus.fileName}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:brightness-105"
              >
                <Download className="w-4 h-4" />
                {isBn ? 'Android APK ডাউনলোড করুন' : 'Download Android APK'}
              </a>
            )}

            {isIOS ? (
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>
                    {isBn ? (
                      <>সাফারিতে নিচের <strong className="inline-flex items-center gap-1">Share <Share className="w-3.5 h-3.5 inline" /></strong> বাটনে ট্যাপ করুন।</>
                    ) : (
                      <>Tap the <strong className="inline-flex items-center gap-1">Share <Share className="w-3.5 h-3.5 inline" /></strong> button in Safari&apos;s toolbar.</>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>
                    {isBn ? (
                      <>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।</>
                    ) : (
                      <>Scroll down and tap <strong>Add to Home Screen</strong>.</>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>
                    {isBn ? (
                      <>উপরের ডানে <strong>Add</strong> ট্যাপ করুন — অ্যাপ হিসেবে চালু হবে!</>
                    ) : (
                      <>Tap <strong>Add</strong> in the top-right corner to install RetailFlow BD.</>
                    )}
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-200">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">1</span>
                  <span>
                    {isBn
                      ? 'প্রয়োজনে নিচের বাটনে ট্যাপ করে অ্যাপটি নতুন ব্রাউজার ট্যাবে খুলুন।'
                      : 'If inside a preview window, open the app directly in a full browser tab.'}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">2</span>
                  <span>
                    {isBn ? (
                      <>ব্রাউজার মেনু (⋮) থেকে <strong>Install app</strong> বা <strong>Add to Home screen</strong> ট্যাপ করুন।</>
                    ) : (
                      <>Open Chrome/Edge menu (⋮) and tap <strong>Install app</strong> or <strong>Add to Home screen</strong>.</>
                    )}
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-orange-100 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">3</span>
                  <span>
                    {isBn
                      ? 'সব ডেটা ওয়েব ও ফোনের মধ্যে তাৎক্ষণিকভাবে সিঙ্ক হবে।'
                      : 'All sales, stock, and ledgers stay synced in real time with the same backend.'}
                  </span>
                </li>
              </ol>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={copyUrl}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? (isBn ? 'কপি হয়েছে' : 'Copied') : (isBn ? 'লিংক কপি' : 'Copy Link')}
              </button>
              <a
                href={appOrigin || '/'}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-orange-300 dark:border-orange-800 bg-orange-50 dark:bg-orange-950/30 py-2 text-xs font-semibold text-orange-700 dark:text-orange-300 hover:bg-orange-100 dark:hover:bg-orange-950/50"
              >
                {isBn ? 'নতুন ট্যাবে খুলুন' : 'Open App Tab'}
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {!apkStatus?.available && (
              <a
                href="https://www.pwabuilder.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 py-2 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                {isBn ? 'PWABuilder দিয়ে সাইনড APK তৈরি করুন' : 'Package Signed Android APK (PWABuilder)'}
                <ExternalLink className="w-3 h-3" />
              </a>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full rounded-xl bg-slate-900 dark:bg-[#FF7A1A] py-2.5 text-sm font-bold text-white active:scale-[0.98]"
            >
              {t('close')}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
