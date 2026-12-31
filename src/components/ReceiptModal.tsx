import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, ExternalLink, Image as ImageIcon, Loader2, MessageCircle, Printer, Send, Share2, X } from 'lucide-react';
import { Branch, Sale, Tenant } from '../types/retail';
import { formatBDT, toBanglaDigits } from '../lib/retailEngine';
import { formatTimestamp } from '../lib/firebase';
import { useI18n } from '../lib/i18n';
import {
  WhatsAppSendResult,
  buildWhatsAppReceiptText,
  buildWhatsAppUrl,
  extractWhatsAppPhoneFromNote,
  formatWhatsAppDisplayPhone,
  normalizeWhatsAppPhone,
  sendWhatsAppReceiptViaApi,
} from '../lib/whatsapp';
import {
  canShareReceiptFile,
  downloadReceiptJpg,
  generateReceiptJpgBlob,
  shareReceiptJpg,
} from '../lib/receiptImage';

interface Props {
  sale: Sale;
  tenant: Tenant | null;
  branch?: Branch;
  customerPhone?: string;
  initialWaResult?: WhatsAppSendResult | null;
  initialWaSending?: boolean;
  onClose: () => void;
}

export function ReceiptModal({
  sale,
  tenant,
  branch,
  customerPhone,
  initialWaResult = null,
  initialWaSending = false,
  onClose,
}: Props) {
  const { lang: appLang, t } = useI18n();
  const [paper, setPaper] = useState<'80' | '58' | 'a4'>('80');
  const [lang, setLang] = useState<'en' | 'bn'>(appLang || tenant?.language || 'en');
  const [waPhone, setWaPhone] = useState(
    () => customerPhone || extractWhatsAppPhoneFromNote(sale.note) || ''
  );
  const [waSending, setWaSending] = useState(initialWaSending);
  const [waResult, setWaResult] = useState<WhatsAppSendResult | null>(initialWaResult);
  const [copied, setCopied] = useState(false);
  const [jpgBusy, setJpgBusy] = useState(false);
  const [jpgNote, setJpgNote] = useState('');
  const isBn = lang === 'bn';
  const canShareJpg = useMemo(() => canShareReceiptFile(), []);

  useEffect(() => {
    setWaPhone(customerPhone || extractWhatsAppPhoneFromNote(sale.note) || '');
  }, [sale.id, sale.note, customerPhone]);

  useEffect(() => {
    setWaSending(initialWaSending);
  }, [initialWaSending]);

  useEffect(() => {
    setWaResult(initialWaResult);
  }, [initialWaResult, sale.id]);

  const fmt = (n: number) => (isBn ? `৳${toBanglaDigits(n.toFixed(2))}` : formatBDT(n, true));
  const normalizedPhone = useMemo(() => normalizeWhatsAppPhone(waPhone), [waPhone]);
  const receiptText = useMemo(
    () => buildWhatsAppReceiptText({ sale, tenant, branch, lang }),
    [sale, tenant, branch, lang]
  );
  const receiptCaption = useMemo(() => {
    const storeName = branch?.receiptHeader || tenant?.name || 'RetailFlow BD';
    return isBn
      ? `${storeName} — রসিদ ${sale.invoiceNo} | মোট: ${fmt(sale.grandTotal)}`
      : `${storeName} — Receipt ${sale.invoiceNo} | Total: ${fmt(sale.grandTotal)}`;
  }, [branch?.receiptHeader, tenant?.name, sale.invoiceNo, sale.grandTotal, isBn]);
  const waUrl = useMemo(
    () => (normalizedPhone ? buildWhatsAppUrl(normalizedPhone, receiptText) : ''),
    [normalizedPhone, receiptText]
  );

  const handleSendViaApi = async () => {
    if (!normalizedPhone) return;
    setWaSending(true);
    setWaResult(null);
    setJpgNote('');
    try {
      const jpgAsset = await generateReceiptJpgBlob({ sale, tenant, branch, lang, paper });
      const result = await sendWhatsAppReceiptViaApi({
        phone: normalizedPhone,
        message: receiptText,
        caption: receiptCaption,
        imageBase64: jpgAsset.base64,
        invoiceNo: sale.invoiceNo,
      });
      setWaResult(result);
    } catch (err) {
      setWaResult({
        ok: false,
        mode: 'error',
        to: normalizedPhone,
        error: err instanceof Error ? err.message : 'Failed to generate receipt JPG.',
      });
    } finally {
      setWaSending(false);
    }
  };

  const handleDownloadJpg = async () => {
    setJpgBusy(true);
    setJpgNote('');
    try {
      const fileName = await downloadReceiptJpg({ sale, tenant, branch, lang, paper });
      setJpgNote(isBn ? `রসিদের ছবি ডাউনলোড হয়েছে: ${fileName}` : `Saved ${fileName}`);
    } catch (err) {
      setJpgNote(err instanceof Error ? err.message : 'Failed to save JPG.');
    } finally {
      setJpgBusy(false);
    }
  };

  const handleShareJpg = async () => {
    setJpgBusy(true);
    setJpgNote('');
    try {
      const status = await shareReceiptJpg({ sale, tenant, branch, lang, paper, caption: receiptCaption });
      if (status === 'unsupported') {
        await downloadReceiptJpg({ sale, tenant, branch, lang, paper });
        setJpgNote(
          isBn
            ? 'এই ব্রাউজারে সরাসরি ছবি শেয়ার করা যায় না — ছবিটি ডাউনলোড হয়েছে, হোয়াটসঅ্যাপে পাঠান।'
            : 'Direct file share not supported on this browser — JPG downloaded so you can attach it in WhatsApp.'
        );
      }
    } catch (err) {
      setJpgNote(err instanceof Error ? err.message : 'Failed to share JPG.');
    } finally {
      setJpgBusy(false);
    }
  };

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
      <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-modal-in">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800 no-print">
          <div className="flex items-center gap-3">
            <h2 className="font-semibold text-sm text-neutral-900 dark:text-neutral-100">
              {isBn ? 'রসিদ দেখুন' : 'Receipt Preview'}
            </h2>
            <div className="flex items-center gap-1 p-0.5 bg-neutral-100 dark:bg-neutral-800 rounded-md text-xs">
              {(['58', '80', 'a4'] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPaper(p)}
                  className={`px-2 py-1 rounded ${
                    paper === p
                      ? 'bg-white dark:bg-neutral-700 text-neutral-900 dark:text-neutral-100 font-medium'
                      : 'text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200'
                  }`}
                >
                  {p === 'a4' ? 'A4' : `${p}mm`}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setLang(isBn ? 'en' : 'bn')}
              className="px-2 py-1 text-xs font-medium border border-neutral-200 dark:border-neutral-700 rounded hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-700 dark:text-neutral-200"
            >
              {isBn ? 'English' : 'বাংলা'}
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            aria-label="Close receipt preview"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 bg-neutral-50 dark:bg-[#111315] flex justify-center max-h-[68vh] overflow-y-auto">
          <div
            id="printable-receipt"
            className={`bg-white text-neutral-900 border border-neutral-200 font-mono text-xs leading-relaxed p-4 w-full ${
              paper === '58'
                ? 'max-w-[230px] print-58'
                : paper === 'a4'
                ? 'max-w-full print-a4'
                : 'max-w-[310px]'
            }`}
          >
            <div className="text-center border-b border-dashed border-neutral-300 pb-3 mb-3">
              <div className="font-display font-bold text-base text-neutral-900">
                {branch?.receiptHeader || tenant?.name || 'RetailFlow BD'}
              </div>
              <div className="text-[11px] text-neutral-600">{branch?.address || tenant?.address}</div>
              {tenant?.phone && <div className="text-[11px] text-neutral-600">{isBn ? 'ফোন' : 'Tel'}: {tenant.phone}</div>}
              {tenant?.binNumber && (
                <div className="text-[11px] font-semibold mt-0.5">
                  BIN: {tenant.binNumber}
                </div>
              )}
            </div>

            <div className="space-y-0.5 text-[11px] border-b border-dashed border-neutral-300 pb-2 mb-2">
              <div className="flex justify-between">
                <span>{isBn ? 'ইনভয়েস:' : 'Invoice:'}</span>
                <span className="font-semibold">{sale.invoiceNo}</span>
              </div>
              <div className="flex justify-between">
                <span>{isBn ? 'তারিখ:' : 'Date:'}</span>
                <span>{formatTimestamp(sale.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span>{isBn ? 'ক্যাশিয়ার:' : 'Cashier:'}</span>
                <span>{sale.cashierName}</span>
              </div>
              <div className="flex justify-between">
                <span>{isBn ? 'ক্রেতা:' : 'Customer:'}</span>
                <span>{sale.customerName || (isBn ? 'সাধারণ ক্রেতা' : 'Walk-in')}</span>
              </div>
            </div>

            <table className="w-full text-[11px] mb-2">
              <thead>
                <tr className="border-b border-neutral-300 text-left">
                  <th className="py-1 font-semibold">{isBn ? 'পণ্য' : 'Item'}</th>
                  <th className="py-1 text-right font-semibold">{isBn ? 'পরিমাণ' : 'Qty'}</th>
                  <th className="py-1 text-right font-semibold">{isBn ? 'মোট' : 'Total'}</th>
                </tr>
              </thead>
              <tbody>
                {sale.items.map((item, idx) => (
                  <tr key={`${item.productId}_${idx}`} className="border-b border-dotted border-neutral-200">
                    <td className="py-1 pr-2">
                      <div>{isBn && item.nameBn ? item.nameBn : item.name}</div>
                      {item.serialNumber && (
                        <div className="text-[10px] text-neutral-500">IMEI: {item.serialNumber}</div>
                      )}
                    </td>
                    <td className="py-1 text-right tabular-nums whitespace-nowrap">
                      {isBn ? toBanglaDigits(item.qty) : item.qty}
                    </td>
                    <td className="py-1 text-right tabular-nums whitespace-nowrap">
                      {fmt(item.lineTotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1 text-[11px] border-t border-dashed border-neutral-300 pt-2">
              <div className="flex justify-between">
                <span>{isBn ? 'উপ-মোট' : 'Subtotal'}</span>
                <span className="tabular-nums">{fmt(sale.subtotal)}</span>
              </div>
              {sale.discountTotal > 0 && (
                <div className="flex justify-between">
                  <span>{isBn ? 'ছাড়' : 'Discount'}</span>
                  <span className="tabular-nums">-{fmt(sale.discountTotal)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span>{isBn ? 'ভ্যাট' : 'VAT'}</span>
                <span className="tabular-nums">{fmt(sale.vatTotal)}</span>
              </div>
              <div className="flex justify-between text-sm font-bold border-t border-neutral-300 pt-1.5 mt-1">
                <span>{isBn ? 'সর্বমোট' : 'Grand Total'}</span>
                <span className="tabular-nums">{fmt(sale.grandTotal)}</span>
              </div>
              {sale.payments.map((p, i) => (
                <div key={i} className="flex justify-between text-neutral-600">
                  <span className="uppercase">{p.method}</span>
                  <span className="tabular-nums">{fmt(p.amount)}</span>
                </div>
              ))}
              {sale.dueTotal > 0 && (
                <div className="flex justify-between font-semibold text-neutral-900">
                  <span>{isBn ? 'বাকি (খাতা)' : 'Due (Baki)'}</span>
                  <span className="tabular-nums">{fmt(sale.dueTotal)}</span>
                </div>
              )}
            </div>

            <div className="text-center border-t border-dashed border-neutral-300 mt-3 pt-2 text-[10px] text-neutral-600">
              {branch?.receiptFooter || (isBn ? 'ধন্যবাদ, আবার আসবেন।' : 'Thank you for shopping with us!')}
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-emerald-200/70 dark:border-emerald-900/50 bg-emerald-50/70 dark:bg-emerald-950/25 space-y-2.5 no-print">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-800 dark:text-emerald-300">
              <MessageCircle className="w-4 h-4" />
              {t('waPhoneLabel')}
            </div>
            {waSending && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <Loader2 className="w-3 h-3 animate-spin" />
                {t('waSending')}
              </span>
            )}
            {!waSending && waResult?.ok && waResult.mode === 'sent' && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                <Check className="w-3.5 h-3.5" />
                {waResult.format === 'image'
                  ? isBn ? 'রসিদের ছবি পাঠানো হয়েছে' : 'Receipt JPG sent'
                  : t('waSentOk')}{' '}
                ({waResult.to ? formatWhatsAppDisplayPhone(waResult.to) : ''})
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="tel"
              value={waPhone}
              onChange={(e) => setWaPhone(e.target.value)}
              placeholder={t('waPhonePlaceholder')}
              aria-label={t('waPhoneLabel')}
              className="flex-1 min-w-[160px] px-3 py-2 text-xs font-mono rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            />
            <button
              type="button"
              disabled={!normalizedPhone || waSending}
              onClick={() => void handleSendViaApi()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 text-white shadow-sm active:scale-95"
            >
              {waSending ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              {isBn ? 'ছবি পাঠান (স্বয়ংক্রিয়)' : 'Send JPG (API)'}
            </button>
            <button
              type="button"
              disabled={jpgBusy}
              onClick={() => void handleShareJpg()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl bg-[#25D366] hover:bg-[#1EB958] disabled:opacity-45 text-white shadow-sm active:scale-95"
            >
              {canShareJpg ? <Share2 className="w-3.5 h-3.5" /> : <ImageIcon className="w-3.5 h-3.5" />}
              {isBn ? 'রসিদের ছবি শেয়ার' : 'Share JPG'}
            </button>
            {waUrl && (
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-95"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                {isBn ? 'হোয়াটসঅ্যাপ চ্যাট' : 'Chat'}
              </a>
            )}
            <button
              type="button"
              onClick={() => void handleCopyText()}
              className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-semibold rounded-xl border border-emerald-300 dark:border-emerald-800 bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 active:scale-95"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? t('waCopied') : t('waCopyBtn')}
            </button>
          </div>

          {jpgNote && (
            <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-200">{jpgNote}</p>
          )}
          {waPhone.trim().length > 0 && !normalizedPhone && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{t('waInvalidPhone')}</p>
          )}
          {!waSending && waResult?.mode === 'not_configured' && (
            <p className="text-[11px] text-amber-800 dark:text-amber-300">
              {waResult.note || t('waNotConfigured')}
            </p>
          )}
          {!waSending && waResult?.mode === 'error' && waResult.error && (
            <p className="text-[11px] text-rose-600 dark:text-rose-400">{waResult.error}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 px-5 py-3 border-t border-neutral-200 dark:border-neutral-800 no-print">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-neutral-700 dark:text-neutral-300 border border-neutral-200 dark:border-neutral-700 rounded-lg hover:bg-neutral-50 dark:hover:bg-neutral-800"
          >
            {isBn ? 'বন্ধ করুন' : 'Close'}
          </button>
          <button
            type="button"
            disabled={jpgBusy}
            onClick={() => void handleDownloadJpg()}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-emerald-800 dark:text-emerald-200 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/50 rounded-lg disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            {isBn ? 'ছবি ডাউনলোড' : 'Download JPG'}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#FF7A1A] hover:bg-[#E5680D] rounded-lg"
          >
            <Printer className="w-3.5 h-3.5" />
            {isBn ? 'প্রিন্ট করুন' : 'Print Receipt'}
          </button>
        </div>
      </div>
    </div>
  );
}
