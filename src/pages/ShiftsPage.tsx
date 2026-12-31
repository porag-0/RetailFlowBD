import { useState } from 'react';
import { Printer, RotateCcw, X } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { PaymentMethod } from '../lib/retailEngine';
import { formatTimestamp } from '../lib/firebase';
import { Sale } from '../types/retail';
import { ReceiptModal } from '../components/ReceiptModal';
import { useI18n } from '../lib/i18n';
import { extractWhatsAppPhoneFromNote } from '../lib/whatsapp';

interface Props {
  store: RetailStore;
}

export function ShiftsPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [openingCash, setOpeningCash] = useState('2000');
  const [cashMoveAmt, setCashMoveAmt] = useState('');
  const [cashMoveNote, setCashMoveNote] = useState('');
  const [countedCash, setCountedCash] = useState('');
  const [closeNote, setCloseNote] = useState('');
  const [printSale, setPrintSale] = useState<Sale | null>(null);
  const [returnSale, setReturnSale] = useState<Sale | null>(null);
  const [retReason, setRetReason] = useState('Customer returned item');
  const [retMethod, setRetMethod] = useState<PaymentMethod | 'store_credit'>('cash');
  const [retRestock, setRetRestock] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleOpen = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.openShift(Number(openingCash) || 0, 'Opened shift');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to open shift.');
    } finally {
      setBusy(false);
    }
  };

  const handleCashMove = async (kind: 'in' | 'out') => {
    const amt = Number(cashMoveAmt);
    if (!(amt > 0) || !store.activeShift) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.adjustShiftCash(store.activeShift, kind, amt, cashMoveNote);
      setCashMoveAmt('');
      setCashMoveNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to adjust shift cash.');
    } finally {
      setBusy(false);
    }
  };

  const handleClose = async () => {
    if (!store.activeShift) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.closeShift(store.activeShift, Number(countedCash) || 0, closeNote);
      setCountedCash('');
      setCloseNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to close shift.');
    } finally {
      setBusy(false);
    }
  };

  const handleReturn = async () => {
    if (!returnSale) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.processReturn({
        sale: returnSale,
        reason: retReason,
        refundMethod: retMethod,
        restock: retRestock,
        refundAmount: returnSale.grandTotal,
      });
      setReturnSale(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Refund failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-sky-500 via-blue-500 to-indigo-600 text-white shadow-lg shadow-sky-500/20">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('shiftsTitle')}</h1>
        <p className="text-sm text-white/90 mt-1">
          {t('shiftsSubtitle')}
        </p>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Active Shift Card */}
      <div className="rounded-2xl border border-sky-200/70 dark:border-sky-900/50 bg-gradient-to-br from-sky-50/70 via-white to-white dark:from-sky-950/25 dark:via-[#0F172A] dark:to-[#0F172A] p-5 shadow-sm">
        {!store.activeShift ? (
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-semibold">{t('noOpenShiftTitle')}</h2>
              <p className="text-xs text-neutral-500 mt-1">
                {t('noOpenShiftDesc')}
              </p>
            </div>
            <div className="flex items-end gap-2">
              <div>
                <label className="block text-xs text-neutral-500 mb-1">{t('openingFloat')}</label>
                <input
                  type="number"
                  min="0"
                  placeholder={isBn ? 'যেমন: 2000' : 'e.g. 2000'}
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  className="w-36 px-3 py-2.5 text-sm font-mono tabular-nums rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
                />
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOpen()}
                className="rf-btn-shine px-5 py-2.5 text-sm font-bold rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 hover:brightness-105 text-white shadow-md shadow-sky-500/25 active:scale-95"
              >
                {t('openShiftBtn')}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <div className="text-xs text-neutral-500">{t('openingCash')}</div>
                <div className="font-mono tabular-nums text-xl font-semibold mt-0.5">
                  {money(store.activeShift.openingCash, true)}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t('cashInOut')}</div>
                <div className="font-mono tabular-nums text-xl font-semibold mt-0.5">
                  +{money(store.activeShift.cashIn)} / -{money(store.activeShift.cashOut)}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t('expectedCash')}</div>
                <div className="font-mono tabular-nums text-xl font-semibold text-[#FF7A1A] mt-0.5">
                  {money(store.activeShift.expectedCash, true)}
                </div>
              </div>
              <div>
                <div className="text-xs text-neutral-500">{t('cashier')}</div>
                <div className="text-sm font-semibold mt-1">{store.activeShift.cashierName}</div>
              </div>
            </div>

            <div className="grid md:grid-cols-2 gap-4 pt-4 border-t border-neutral-200 dark:border-neutral-800 text-xs">
              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'টাকার পরিমাণ (৳)' : 'Amount (৳)'}</label>
                  <input
                    type="number"
                    min="0.01"
                    placeholder={isBn ? 'যেমন: 500' : 'e.g. 500'}
                    value={cashMoveAmt}
                    onChange={(e) => setCashMoveAmt(e.target.value)}
                    className="w-28 px-3 py-2 text-xs font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
                  />
                </div>
                <div className="flex-1 min-w-[140px]">
                  <label className="block text-neutral-500 mb-1">{isBn ? 'জমা/উত্তোলনের কারণ' : 'Reason'}</label>
                  <input
                    type="text"
                    placeholder={isBn ? 'যেমন: চা / ব্যাংক জমা' : 'e.g. Tea / Bank drop'}
                    value={cashMoveNote}
                    onChange={(e) => setCashMoveNote(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCashMove('in')}
                  className="px-3 py-2 text-xs font-medium rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50"
                >
                  {t('cashInBtn')}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCashMove('out')}
                  className="px-3 py-2 text-xs font-medium rounded-xl border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 disabled:opacity-50"
                >
                  {t('cashOutBtn')}
                </button>
              </div>

              <div className="flex flex-wrap items-end gap-2">
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'গণনা করা ক্যাশ (৳)' : 'Counted Cash (৳)'}</label>
                  <input
                    type="number"
                    min="0"
                    placeholder={isBn ? 'ড্রয়ারের টাকা' : 'Cash in drawer'}
                    value={countedCash}
                    onChange={(e) => setCountedCash(e.target.value)}
                    className="w-36 px-3 py-2 text-xs font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
                  />
                </div>
                <div className="flex-1 min-w-[120px]">
                  <label className="block text-neutral-500 mb-1">{isBn ? 'সমাপনী নোট' : 'Closing Note'}</label>
                  <input
                    type="text"
                    placeholder={isBn ? 'ঐচ্ছিক মন্তব্য' : 'Optional note'}
                    value={closeNote}
                    onChange={(e) => setCloseNote(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
                  />
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleClose()}
                  className="px-4 py-2 text-xs font-semibold rounded-xl bg-neutral-900 dark:bg-[#FF7A1A] text-white"
                >
                  {t('closeShiftBtn')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Invoices & Refund Actions */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-sky-50/80 to-indigo-50/40 dark:from-sky-950/25 dark:to-indigo-950/15 font-display text-sm font-bold">
          {t('salesHistoryTitle')}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-2.5 px-4 font-medium">{t('invoiceCol')}</th>
                <th className="py-2.5 px-4 font-medium">{t('date')}</th>
                <th className="py-2.5 px-4 font-medium">{t('customerCol')}</th>
                <th className="py-2.5 px-4 font-medium">{t('status')}</th>
                <th className="py-2.5 px-4 text-right font-medium">{t('total')}</th>
                <th className="py-2.5 px-4 text-right font-medium">{t('due')}</th>
                <th className="py-2.5 px-4 text-right font-medium">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.sales.map((s) => (
                <tr key={s.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <td className="py-2.5 px-4 font-mono text-xs font-semibold">{s.invoiceNo}</td>
                  <td className="py-2.5 px-4 text-xs text-neutral-500">{num(formatTimestamp(s.createdAt))}</td>
                  <td className="py-2.5 px-4 text-xs">{s.customerName || (isBn ? 'সাধারণ ক্রেতা' : 'Walk-in')}</td>
                  <td className="py-2.5 px-4 text-xs capitalize">{s.status.replace('_', ' ')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs font-semibold">
                    {money(s.grandTotal, true)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums text-xs text-amber-600">
                    {s.dueTotal > 0 ? money(s.dueTotal, true) : '—'}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => setPrintSale(s)}
                      className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 mr-1"
                    >
                      <Printer className="w-3.5 h-3.5" /> {t('receiptBtn')}
                    </button>
                    {s.status === 'completed' && (
                      <button
                        type="button"
                        onClick={() => setReturnSale(s)}
                        className="inline-flex items-center gap-1 text-xs px-2.5 py-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> {t('refundBtn')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {store.sales.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-neutral-400">
                    {isBn ? 'এখনো কোনো ইনভয়েস নেই।' : 'No invoices recorded yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Closed Shifts History */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-indigo-50/80 to-slate-50/40 dark:from-indigo-950/25 dark:to-slate-900/20 font-display text-sm font-bold">
          {t('shiftLogTitle')}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-2.5 px-4 font-medium">{t('cashier')}</th>
                <th className="py-2.5 px-4 font-medium">{isBn ? 'শুরুর সময়' : 'Opened'}</th>
                <th className="py-2.5 px-4 font-medium">{t('status')}</th>
                <th className="py-2.5 px-4 text-right font-medium">{t('expectedCol')}</th>
                <th className="py-2.5 px-4 text-right font-medium">{t('countedCol')}</th>
                <th className="py-2.5 px-4 text-right font-medium">{t('varianceCol')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.shifts.map((sh) => (
                <tr key={sh.id}>
                  <td className="py-2.5 px-4 font-medium">{sh.cashierName}</td>
                  <td className="py-2.5 px-4 text-neutral-500">{num(formatTimestamp(sh.openedAt))}</td>
                  <td className="py-2.5 px-4">{sh.status === 'open' ? t('open') : t('closed')}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{money(sh.expectedCash, true)}</td>
                  <td className="py-2.5 px-4 text-right font-mono tabular-nums">{sh.status === 'closed' ? money(sh.countedCash, true) : '—'}</td>
                  <td className={`py-2.5 px-4 text-right font-mono tabular-nums font-semibold ${sh.variance < 0 ? 'text-red-600' : ''}`}>
                    {sh.status === 'closed' ? money(sh.variance, true) : '—'}
                  </td>
                </tr>
              ))}
              {store.shifts.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-neutral-400">
                    {isBn ? 'এখনো কোনো শিফট রেকর্ড নেই।' : 'No shifts recorded yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {printSale && (
        <ReceiptModal
          sale={printSale}
          tenant={store.tenant}
          branch={store.branches.find((b) => b.id === printSale.branchId)}
          customerPhone={
            extractWhatsAppPhoneFromNote(printSale.note) ||
            store.customers.find((c) => c.id === printSale.customerId)?.phone ||
            ''
          }
          onClose={() => setPrintSale(null)}
        />
      )}

      {returnSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-4 animate-modal-in">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">{t('processRefund')} · {returnSale.invoiceNo}</h3>
              <button type="button" onClick={() => setReturnSale(null)} className="p-1.5 text-neutral-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm">
              {isBn ? 'মোট রিফান্ড:' : 'Refund total:'}{' '}
              <span className="font-mono font-bold">{money(returnSale.grandTotal, true)}</span>
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">{isBn ? 'কারণ' : 'Reason'}</label>
              <input
                type="text"
                placeholder={isBn ? 'যেমন: পণ্য নষ্ট বা ভুল আইটেম' : 'e.g. Damaged or wrong item'}
                value={retReason}
                onChange={(e) => setRetReason(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
              />
            </div>
            <div>
              <label className="block text-xs text-neutral-500 mb-1">{isBn ? 'রিফান্ড মাধ্যম' : 'Refund Method'}</label>
              <select
                value={retMethod}
                onChange={(e) => setRetMethod(e.target.value as PaymentMethod | 'store_credit')}
                className="w-full px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
              >
                <option value="cash">{isBn ? 'নগদ টাকা' : 'Cash'}</option>
                <option value="bkash">{isBn ? 'বিকাশ' : 'bKash'}</option>
                <option value="nagad">{isBn ? 'নগদ অ্যাপ' : 'Nagad'}</option>
                <option value="bank">{isBn ? 'ব্যাংক' : 'Bank'}</option>
                <option value="store_credit">{isBn ? 'বাকির খাতায় সমন্বয়' : 'Store Credit (Bakir Khata)'}</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs">
              <input type="checkbox" checked={retRestock} onChange={(e) => setRetRestock(e.target.checked)} />
              {t('restockCheckbox')}
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReturnSale(null)} className="px-4 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700">
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleReturn()}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-red-600 hover:bg-red-700 text-white"
              >
                {t('confirmRefund')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
