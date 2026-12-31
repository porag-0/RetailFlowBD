import { FormEvent, useState } from 'react';
import { Plus, Phone, X } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { Customer } from '../types/retail';
import { PaymentMethod } from '../lib/retailEngine';
import { formatTimestamp } from '../lib/firebase';
import { useI18n } from '../lib/i18n';

interface Props {
  store: RetailStore;
}

export function CustomersPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [segment, setSegment] = useState<Customer['segment']>('regular');
  const [tier, setTier] = useState<Customer['tier']>('bronze');
  const [creditLimit, setCreditLimit] = useState('10000');
  const [consent, setConsent] = useState(true);
  const [note, setNote] = useState('');

  const [collectCust, setCollectCust] = useState<Customer | null>(null);
  const [collectAmt, setCollectAmt] = useState('');
  const [collectMethod, setCollectMethod] = useState<PaymentMethod>('bkash');
  const [collectRef, setCollectRef] = useState('');
  const [refCheckMsg, setRefCheckMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalDue = store.customers.reduce((s, c) => s + (c.balanceDue || 0), 0);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.saveCustomer({
        name,
        phone,
        email,
        segment,
        tier,
        creditLimit: Number(creditLimit) || 0,
        marketingConsent: consent,
        note,
      });
      setShowAdd(false);
      setName('');
      setPhone('');
      setEmail('');
      setNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save customer.');
    } finally {
      setBusy(false);
    }
  };

  const verifyTrxFormat = async () => {
    if (!collectRef.trim() || !['bkash', 'nagad', 'rocket'].includes(collectMethod)) return;
    setRefCheckMsg(null);
    try {
      const res = await fetch('/api/integrations/payments/verify-ref', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ method: collectMethod, trxId: collectRef }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not validate TrxID.');
      setRefCheckMsg(data.note || null);
    } catch (err) {
      setRefCheckMsg(err instanceof Error ? err.message : 'Validation request failed.');
    }
  };

  const handleCollect = async () => {
    if (!collectCust || !(Number(collectAmt) > 0)) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.recordDuePayment({
        partyType: 'customer',
        partyId: collectCust.id,
        partyName: collectCust.name,
        amount: Number(collectAmt),
        method: collectMethod,
        reference: collectRef,
        note: 'Bakir Khata due collection',
      });
      setCollectCust(null);
      setCollectAmt('');
      setCollectRef('');
      setRefCheckMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-white shadow-lg shadow-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('customersTitle')}</h1>
          <p className="text-sm text-white/90 mt-1">
            {num(store.customers.length)} {isBn ? 'জন ক্রেতা' : 'customers'} · {isBn ? 'মোট পাওনা বাকি' : 'Total receivable due'}{' '}
            <span className="font-mono font-bold">{money(totalDue, true)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="rf-btn-shine flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-white text-amber-700 hover:bg-amber-50 shadow-md shadow-black/10 shrink-0 active:scale-95"
        >
          <Plus className="w-4 h-4" /> {t('addCustomer')}
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-3 px-4 font-medium">{t('customerCol')}</th>
                <th className="py-3 px-4 font-medium">{isBn ? 'ধরন / স্তর' : 'Segment / Tier'}</th>
                <th className="py-3 px-4 text-right font-medium">{isBn ? 'পয়েন্ট' : 'Loyalty Pts'}</th>
                <th className="py-3 px-4 text-right font-medium">{isBn ? 'মোট কেনাকাটা' : 'Lifetime Value'}</th>
                <th className="py-3 px-4 text-right font-medium">{isBn ? 'বাকির সীমা' : 'Credit Limit'}</th>
                <th className="py-3 px-4 text-right font-medium">{t('due')}</th>
                <th className="py-3 px-4 text-right font-medium">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.customers.map((c) => (
                <tr key={c.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <td className="py-3 px-4">
                    <div className="font-medium text-neutral-900 dark:text-neutral-100">{c.name}</div>
                    <div className="text-neutral-500">{c.phone}{c.email ? ` · ${c.email}` : ''}</div>
                  </td>
                  <td className="py-3 px-4 capitalize text-neutral-600 dark:text-neutral-300">
                    {c.segment} · {c.tier}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{num(c.loyaltyPoints)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{money(c.lifetimeValue)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{money(c.creditLimit)}</td>
                  <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${c.balanceDue > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-neutral-500'}`}>
                    {money(c.balanceDue, true)}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {c.phone && (
                      <a
                        href={`tel:${c.phone}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg hover:bg-neutral-100 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300 mr-1"
                      >
                        <Phone className="w-3 h-3" /> {t('callBtn')}
                      </a>
                    )}
                    {c.balanceDue > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCollectCust(c);
                          setCollectAmt(String(c.balanceDue));
                          setRefCheckMsg(null);
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FF7A1A] text-white font-semibold"
                      >
                        {t('collectDueBtn')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {store.customers.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-sm text-neutral-400">
                    {isBn ? 'এখনো কোনো ক্রেতা যোগ করা হয়নি।' : 'No customers yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bakir Khata Timeline */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-amber-50/80 to-orange-50/40 dark:from-amber-950/25 dark:to-orange-950/15 font-display text-sm font-bold">
          {t('recentLedgerTitle')}
        </div>
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
          {store.ledgerEntries.slice(0, 12).map((l) => (
            <div key={l.id} className="flex items-center justify-between px-5 py-3 text-xs">
              <div>
                <span className="font-medium">{l.partyName}</span>
                <span className="text-neutral-500"> · {l.partyType} · {l.method} · {l.reference} · {num(formatTimestamp(l.createdAt))}</span>
              </div>
              <span className={`font-mono tabular-nums font-semibold ${l.direction === 'debit' ? 'text-amber-600' : 'text-emerald-600'}`}>
                {l.direction === 'debit' ? '+' : '-'}{money(l.amount, true)}
              </span>
            </div>
          ))}
          {store.ledgerEntries.length === 0 && (
            <div className="py-6 text-center text-xs text-neutral-400">
              {isBn ? 'এখনো কোনো বাকি বা আদায়ের হিসাব নেই।' : 'No Bakir Khata movements yet.'}
            </div>
          )}
        </div>
      </div>

      {showAdd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleSave} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-3 text-xs animate-modal-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">{t('addCustomer')}</h2>
              <button type="button" onClick={() => setShowAdd(false)} className="p-1.5 text-neutral-500"><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'ক্রেতার পূর্ণ নাম *' : 'Full Name *'}</label>
              <input required placeholder={isBn ? 'যেমন: মো. করিম হোসেন' : 'e.g. Md. Karim Hossain'} value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'মোবাইল নম্বর *' : 'Mobile Number *'}</label>
              <input required placeholder={isBn ? 'যেমন: 017XXXXXXXX' : 'e.g. 017XXXXXXXX'} value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'ইমেইল (ঐচ্ছিক)' : 'Email (optional)'}</label>
              <input type="email" placeholder={isBn ? 'যেমন: karim@example.com' : 'e.g. karim@example.com'} value={email} onChange={(e) => setEmail(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'ক্রেতার ধরন' : 'Segment'}</label>
                <select value={segment} onChange={(e) => setSegment(e.target.value as Customer['segment'])} className="w-full px-2 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="regular">{isBn ? 'নিয়মিত' : 'Regular'}</option>
                  <option value="vip">{isBn ? 'ভিআইপি' : 'VIP'}</option>
                  <option value="wholesale">{isBn ? 'পাইকারি' : 'Wholesale'}</option>
                  <option value="online">{isBn ? 'অনলাইন' : 'Online'}</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'স্তর' : 'Tier'}</label>
                <select value={tier} onChange={(e) => setTier(e.target.value as Customer['tier'])} className="w-full px-2 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="bronze">{isBn ? 'ব্রোঞ্জ' : 'Bronze'}</option>
                  <option value="silver">{isBn ? 'সিলভার' : 'Silver'}</option>
                  <option value="gold">{isBn ? 'গোল্ড' : 'Gold'}</option>
                  <option value="platinum">{isBn ? 'প্ল্যাটিনাম' : 'Platinum'}</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'বাকির সীমা (৳)' : 'Credit Limit (৳)'}</label>
                <input type="number" placeholder="10000" value={creditLimit} onChange={(e) => setCreditLimit(e.target.value)} className="w-full px-2 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
            </div>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
              {isBn ? 'বাকির তাগাদা SMS/WhatsApp পাঠানোর সম্মতি আছে' : 'Customer consented to SMS/WhatsApp due reminders'}
            </label>
            <div>
              <label className="block text-neutral-500 mb-1">{t('note')}</label>
              <input placeholder={isBn ? 'যেমন: ঠিকানা বা বিশেষ তথ্য' : 'e.g. Address or special note'} value={note} onChange={(e) => setNote(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-5 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      {collectCust && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-3 text-xs animate-modal-in">
            <h3 className="font-display text-base font-bold">{t('collectDueBtn')} · {collectCust.name}</h3>
            <p className="text-neutral-500">
              {isBn ? 'বর্তমান বাকি:' : 'Current due:'}{' '}
              <span className="font-mono font-semibold text-amber-600">{money(collectCust.balanceDue, true)}</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'আদায়ের মাধ্যম' : 'Payment Method'}</label>
                <select value={collectMethod} onChange={(e) => setCollectMethod(e.target.value as PaymentMethod)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="bkash">{isBn ? 'বিকাশ' : 'bKash'}</option>
                  <option value="nagad">{isBn ? 'নগদ অ্যাপ' : 'Nagad'}</option>
                  <option value="rocket">{isBn ? 'রকেট' : 'Rocket'}</option>
                  <option value="cash">{isBn ? 'নগদ টাকা' : 'Cash'}</option>
                  <option value="bank">{isBn ? 'ব্যাংক' : 'Bank'}</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'আদায়ের পরিমাণ (৳)' : 'Amount Received (৳)'}</label>
                <input type="number" step="0.01" min="0.01" placeholder={isBn ? 'টাকার পরিমাণ' : 'Amount'} value={collectAmt} onChange={(e) => setCollectAmt(e.target.value)} className="w-full px-3 py-2.5 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'লেনদেন নং (TrxID) / রেফারেন্স' : 'TrxID / Reference'}</label>
              <div className="flex gap-2">
                <input placeholder={isBn ? 'যেমন: AB12CD34EF' : 'e.g. AB12CD34EF'} value={collectRef} onChange={(e) => setCollectRef(e.target.value)} className="flex-1 px-3 py-2.5 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                {['bkash', 'nagad', 'rocket'].includes(collectMethod) && (
                  <button type="button" onClick={() => void verifyTrxFormat()} className="px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">
                    {isBn ? 'যাচাই করুন' : 'Check Format'}
                  </button>
                )}
              </div>
            </div>
            {refCheckMsg && <div className="p-2.5 rounded-xl bg-neutral-50 dark:bg-[#111315] text-neutral-600 dark:text-neutral-300">{refCheckMsg}</div>}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCollectCust(null)} className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button type="button" disabled={busy} onClick={() => void handleCollect()} className="px-5 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50">{t('postReceiptJournal')}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
