import { FormEvent, useMemo, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import {
  DEFAULT_CHART_OF_ACCOUNTS,
  computeAccountingStatements,
} from '../lib/retailEngine';
import { formatTimestamp } from '../lib/firebase';
import { useI18n } from '../lib/i18n';

interface Props {
  store: RetailStore;
}

export function AccountingPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [tab, setTab] = useState<'statements' | 'trial' | 'journals'>('statements');
  const [showExpense, setShowExpense] = useState(false);
  const [expenseCode, setExpenseCode] = useState('5100');
  const [paidFromCode, setPaidFromCode] = useState('1010');
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const s = useMemo(() => computeAccountingStatements(store.journals), [store.journals]);

  const handlePostExpense = async (e: FormEvent) => {
    e.preventDefault();
    const val = Number(amount);
    if (!(val > 0)) return;
    const dr = DEFAULT_CHART_OF_ACCOUNTS.find((a) => a.code === expenseCode)!;
    const cr = DEFAULT_CHART_OF_ACCOUNTS.find((a) => a.code === paidFromCode)!;
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.postManualJournal({
        referenceType: 'expense',
        memo: memo || `${dr.name} paid from ${cr.name}`,
        lines: [
          { accountCode: dr.code, accountName: dr.name, debit: val, credit: 0 },
          { accountCode: cr.code, accountName: cr.name, debit: 0, credit: val },
        ],
      });
      setShowExpense(false);
      setAmount('');
      setMemo('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to post journal entry.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-teal-500 via-emerald-500 to-green-600 text-white shadow-lg shadow-emerald-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('accTitle')}</h1>
          <p className="text-sm text-white/90 mt-1">
            {isBn ? 'ডাবল-এন্ট্রি খাতা' : 'Immutable double-entry ledger'} · {t('tbVariance')}:{' '}
            <span className="font-mono font-bold">
              {money(s.difference, true)}
            </span>
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowExpense(true)}
          className="rf-btn-shine flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-white text-emerald-700 hover:bg-emerald-50 shadow-md shadow-black/10 shrink-0 active:scale-95"
        >
          <Plus className="w-4 h-4" /> {t('recordExpenseBtn')}
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="flex items-center gap-1 p-1 bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs w-fit overflow-x-auto shadow-xs">
        {([
          ['statements', t('tabStatements')],
          ['trial', t('tabTrial')],
          ['journals', `${t('tabJournals')} (${num(store.journals.length)})`],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg font-semibold whitespace-nowrap active:scale-95 ${
              tab === id
                ? 'bg-gradient-to-r from-teal-500 to-emerald-600 text-white shadow-sm shadow-emerald-500/25'
                : 'text-slate-600 dark:text-slate-300 hover:text-emerald-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'statements' && (
        <div className="grid lg:grid-cols-2 gap-5">
          {/* Profit & Loss */}
          <div className="rounded-2xl border border-emerald-200/70 dark:border-emerald-900/50 bg-gradient-to-br from-emerald-50/70 via-white to-white dark:from-emerald-950/25 dark:via-[#0F172A] dark:to-[#0F172A] p-6 space-y-2.5 text-sm shadow-sm rf-card-hover">
            <h2 className="font-display text-base font-bold pb-2 border-b border-neutral-200 dark:border-neutral-800">
              {t('plTitle')}
            </h2>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">{isBn ? 'মোট বিক্রয় আয়' : 'Sales Revenue'}</span>
              <span className="font-mono tabular-nums">{money(s.revenue, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">{isBn ? 'বাদ: বিক্রয় রিটার্ন' : 'Less: Sales Returns'}</span>
              <span className="font-mono tabular-nums text-red-600">-{money(s.returns, true)}</span>
            </div>
            <div className="flex justify-between font-semibold border-t border-neutral-100 dark:border-neutral-800 pt-2">
              <span>{t('kpiNetSales')}</span>
              <span className="font-mono tabular-nums">{money(s.netSales, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">{isBn ? 'বিক্রীত পণ্যের ক্রয়মূল্য (COGS)' : 'Cost of Goods Sold (COGS)'}</span>
              <span className="font-mono tabular-nums">-{money(s.cogs, true)}</span>
            </div>
            <div className="flex justify-between font-semibold border-t border-neutral-100 dark:border-neutral-800 pt-2">
              <span>{t('kpiGrossProfit')}</span>
              <span className="font-mono tabular-nums">{money(s.grossProfit, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">{isBn ? 'দোকান ও পরিচালন খরচ' : 'Operating Expenses'}</span>
              <span className="font-mono tabular-nums">-{money(s.operatingExpenses, true)}</span>
            </div>
            <div className="flex justify-between text-base font-bold border-t border-neutral-200 dark:border-neutral-700 pt-2.5">
              <span>{t('netProfitLabel')}</span>
              <span className={`font-mono tabular-nums ${s.netProfit >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                {money(s.netProfit, true)}
              </span>
            </div>
          </div>

          {/* Balance Sheet */}
          <div className="rounded-2xl border border-sky-200/70 dark:border-sky-900/50 bg-gradient-to-br from-sky-50/70 via-white to-white dark:from-sky-950/25 dark:via-[#0F172A] dark:to-[#0F172A] p-6 space-y-2.5 text-sm shadow-sm rf-card-hover">
            <h2 className="font-display text-base font-bold pb-2 border-b border-neutral-200 dark:border-neutral-800">
              {t('bsTitle')}
            </h2>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                {isBn ? 'মোট সম্পদ (ক্যাশ, বিকাশ, নগদ, বাকি, স্টক)' : 'Total Assets (Cash, bKash, Nagad, AR, Stock)'}
              </span>
              <span className="font-mono tabular-nums font-semibold">{money(s.totalAssets, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                {isBn ? 'মোট দায় (সরবরাহকারী দেনা, ভ্যাট)' : 'Total Liabilities (AP, VAT Payable)'}
              </span>
              <span className="font-mono tabular-nums">{money(s.totalLiabilities, true)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-neutral-600 dark:text-neutral-400">
                {isBn ? 'মোট মূলধন ও নিট লাভ' : 'Total Equity (Capital + Net Profit)'}
              </span>
              <span className="font-mono tabular-nums">{money(s.totalEquity, true)}</span>
            </div>
            <div className="flex justify-between text-base font-bold border-t border-neutral-200 dark:border-neutral-700 pt-2.5">
              <span>{isBn ? 'দায় + মূলধন' : 'Liabilities + Equity'}</span>
              <span className="font-mono tabular-nums">{money(s.totalLiabilities + s.totalEquity, true)}</span>
            </div>
            <div className="text-xs text-neutral-500 pt-2">
              {isBn ? 'হিসাব সমীকরণ:' : 'Accounting Equation Check:'}{' '}
              {Math.abs(s.totalAssets - (s.totalLiabilities + s.totalEquity)) < 0.05
                ? isBn ? 'সঠিক ও মিল রয়েছে' : 'Balanced'
                : isBn ? 'এন্ট্রি পর্যালোচনা করুন' : 'Review entries'}
            </div>
          </div>
        </div>
      )}

      {tab === 'trial' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="py-3 px-4">{isBn ? 'কোড' : 'Code'}</th>
                  <th className="py-3 px-4">{isBn ? 'অ্যাকাউন্টের নাম' : 'Account Name'}</th>
                  <th className="py-3 px-4">{isBn ? 'ধরন' : 'Type'}</th>
                  <th className="py-3 px-4 text-right">{isBn ? 'ডেবিট (৳)' : 'Debit (৳)'}</th>
                  <th className="py-3 px-4 text-right">{isBn ? 'ক্রেডিট (৳)' : 'Credit (৳)'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {s.trialBalance.map((row) => (
                  <tr key={row.code}>
                    <td className="py-2.5 px-4 font-mono">{row.code}</td>
                    <td className="py-2.5 px-4 font-medium">{row.name}</td>
                    <td className="py-2.5 px-4 capitalize text-neutral-500">{row.type}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.debit > 0 ? money(row.debit, true) : '—'}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums">{row.credit > 0 ? money(row.credit, true) : '—'}</td>
                  </tr>
                ))}
                <tr className="font-bold bg-neutral-50 dark:bg-[#111315]">
                  <td colSpan={3} className="py-3 px-4">{t('total')}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{money(s.totalDebit, true)}</td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums">{money(s.totalCredit, true)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'journals' && (
        <div className="space-y-3">
          {store.journals.map((j) => (
            <div key={j.id} className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] p-4 space-y-2 text-xs">
              <div className="flex flex-wrap justify-between gap-2">
                <div>
                  <span className="font-mono font-semibold">{j.entryNo}</span>
                  <span className="text-neutral-500"> · {j.referenceType} · {num(formatTimestamp(j.postedAt))}</span>
                </div>
                <div className="font-mono tabular-nums font-semibold">
                  Dr {money(j.totalDebit, true)} = Cr {money(j.totalCredit, true)}
                </div>
              </div>
              <div className="text-neutral-600 dark:text-neutral-400">{j.memo}</div>
              <div className="grid sm:grid-cols-2 gap-1 pt-1 border-t border-neutral-100 dark:border-neutral-800 font-mono text-[11px]">
                {j.lines.map((l, idx) => (
                  <div key={idx} className="flex justify-between pr-2">
                    <span>{l.accountCode} {l.accountName}</span>
                    <span>{l.debit > 0 ? `Dr ${money(l.debit, true)}` : `Cr ${money(l.credit, true)}`}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
          {store.journals.length === 0 && (
            <div className="p-8 text-center text-sm text-neutral-400 rounded-2xl border border-dashed border-neutral-300 dark:border-neutral-700">
              {isBn ? 'এখনো কোনো জার্নাল এন্ট্রি নেই।' : 'No journal entries posted yet.'}
            </div>
          )}
        </div>
      )}

      {showExpense && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handlePostExpense} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-3 text-xs animate-modal-in">
            <div className="flex justify-between">
              <h3 className="font-display text-base font-bold">{t('recordExpenseBtn')}</h3>
              <button type="button" onClick={() => setShowExpense(false)}><X className="w-4 h-4" /></button>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'খরচের খাত (ডেবিট)' : 'Expense Account (Debit)'}</label>
              <select value={expenseCode} onChange={(e) => setExpenseCode(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                {DEFAULT_CHART_OF_ACCOUNTS.filter((a) => a.type === 'expense').map((a) => (
                  <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'পরিশোধের মাধ্যম (ক্রেডিট)' : 'Paid From (Credit)'}</label>
              <select value={paidFromCode} onChange={(e) => setPaidFromCode(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                {DEFAULT_CHART_OF_ACCOUNTS.filter((a) => a.code.startsWith('10')).map((a) => (
                  <option key={a.code} value={a.code}>{a.code} — {a.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'টাকার পরিমাণ (৳) *' : 'Amount (৳) *'}</label>
              <input required type="number" step="0.01" min="0.01" placeholder={isBn ? 'যেমন: 1500' : 'e.g. 1500'} value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2.5 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'খরচের বিবরণ *' : 'Expense Memo / Note *'}</label>
              <input required placeholder={isBn ? 'যেমন: ডিসেম্বরের বিদ্যুৎ বিল' : 'e.g. Shop electricity bill Dec'} value={memo} onChange={(e) => setMemo(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowExpense(false)} className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-5 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50">{t('postJournalBtn')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
