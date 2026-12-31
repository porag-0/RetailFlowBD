import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import { Send, Upload } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { auth } from '../lib/firebase';
import { computeAccountingStatements } from '../lib/retailEngine';
import { useI18n } from '../lib/i18n';

interface Props {
  store: RetailStore;
}

interface ForecastRec {
  productId: string;
  productName: string;
  suggestedOrderQty: number;
  riskLevel: 'high' | 'medium' | 'low';
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

interface OcrResult {
  supplierName: string;
  invoiceNumber: string;
  invoiceDate?: string;
  taxTotal: number;
  grandTotal: number;
  items: Array<{ name: string; qty: number; unitCost: number }>;
}

interface AnomalyResult {
  executiveSummary: string;
  alerts: Array<{ title: string; severity: 'info' | 'review' | 'urgent'; detail: string }>;
  recommendedActions: string[];
}

export function AiAssistantPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [tab, setTab] = useState<'chat' | 'forecast' | 'ocr' | 'anomalies'>('chat');
  const [question, setQuestion] = useState('');
  const [chatHistory, setChatHistory] = useState<Array<{ q: string; a: string }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [forecastSummary, setForecastSummary] = useState('');
  const [forecastRecs, setForecastRecs] = useState<ForecastRec[]>([]);
  const [ocrData, setOcrData] = useState<OcrResult | null>(null);
  const [anomalyData, setAnomalyData] = useState<AnomalyResult | null>(null);

  const getAuthHeaders = async (): Promise<Record<string, string>> => {
    const token = await auth.currentUser?.getIdToken();
    if (!token) {
      throw new Error(isBn ? 'অনুগ্রহ করে পুনরায় সাইন ইন করুন।' : 'Session expired. Please sign in again.');
    }
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    };
  };

  const parseJsonSafe = async (res: Response): Promise<Record<string, unknown>> => {
    const text = await res.text();
    try {
      return JSON.parse(text) as Record<string, unknown>;
    } catch {
      return { error: res.ok ? 'Unexpected non-JSON response.' : `Server error (${res.status}).` };
    }
  };

  const snapshot = useMemo(() => {
    const s = computeAccountingStatements(store.journals);
    const soldByProduct = new Map<string, number>();
    for (const sale of store.sales) {
      if (sale.status === 'refunded') continue;
      for (const item of sale.items) {
        soldByProduct.set(item.productId, (soldByProduct.get(item.productId) || 0) + item.qty);
      }
    }
    return {
      businessName: store.tenant?.name,
      branches: store.branches.length,
      netSalesBDT: s.netSales,
      grossProfitBDT: s.grossProfit,
      operatingExpensesBDT: s.operatingExpenses,
      netProfitBDT: s.netProfit,
      inventoryCostValuationBDT: store.products
        .filter((p) => p.active !== false)
        .reduce((sum, p) => sum + p.stockQty * p.costPrice, 0),
      totalCustomerDuesBDT: store.customers.reduce((sum, c) => sum + c.balanceDue, 0),
      totalSupplierPayablesBDT: store.suppliers.reduce((sum, x) => sum + x.balancePayable, 0),
      lowStockProducts: store.products
        .filter((p) => p.active !== false && p.stockQty <= p.reorderPoint)
        .map((p) => ({ name: p.name, stockQty: p.stockQty, reorderPoint: p.reorderPoint })),
      overdueCustomers: store.customers
        .filter((c) => c.balanceDue > 0)
        .map((c) => ({ name: c.name, balanceDue: c.balanceDue, creditLimit: c.creditLimit })),
      topProductsByUnitsSold: store.products
        .map((p) => ({ name: p.name, soldQty: soldByProduct.get(p.id) || 0, margin: p.sellingPrice - p.costPrice }))
        .sort((a, b) => b.soldQty - a.soldQty)
        .slice(0, 8),
      totalInvoices: store.sales.length,
      totalRefunds: store.returns.length,
      shiftVariances: store.shifts.filter((sh) => sh.status === 'closed').map((sh) => sh.variance),
    };
  }, [store]);

  const askAssistant = async (e: FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setError(null);
    setBusy(true);
    try {
      const promptQuestion = isBn
        ? `${question} (অনুগ্রহ করে সহজ বাংলায় সংক্ষেপে উত্তর দিন।)`
        : question;
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/assistant', {
        method: 'POST',
        headers,
        body: JSON.stringify({ question: promptQuestion, businessName: store.tenant?.name, snapshot }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'Assistant request failed.'));
      setChatHistory((prev) => [{ q: question, a: String(data.answer || '') }, ...prev]);
      setQuestion('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed.');
    } finally {
      setBusy(false);
    }
  };

  const runForecast = async () => {
    setError(null);
    setBusy(true);
    try {
      const soldMap = new Map<string, number>();
      store.sales.forEach((sa) => {
        if (sa.status === 'refunded') return;
        sa.items.forEach((it) => soldMap.set(it.productId, (soldMap.get(it.productId) || 0) + it.qty));
      });
      const payload = store.products
        .filter((p) => p.active !== false)
        .slice(0, 40)
        .map((p) => ({
          id: p.id,
          name: p.name,
          stockQty: p.stockQty,
          reorderPoint: p.reorderPoint,
          costPrice: p.costPrice,
          sellingPrice: p.sellingPrice,
          soldQtyRecent: soldMap.get(p.id) || 0,
          leadTimeDays: 3,
        }));
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/forecast', {
        method: 'POST',
        headers,
        body: JSON.stringify({ products: payload }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'Forecast failed.'));
      setForecastSummary(String(data.summary || ''));
      setForecastRecs(Array.isArray(data.recommendations) ? (data.recommendations as ForecastRec[]) : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Forecast failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleInvoiceUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError(isBn ? 'PNG, JPEG বা WebP ছবি আপলোড করুন।' : 'Upload a PNG, JPEG, or WebP image.');
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError(isBn ? 'ছবির আকার ৪ MB-এর কম হতে হবে।' : 'Invoice image must be smaller than 4 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => {
      setError(isBn ? 'ছবিটি পড়া যায়নি।' : 'Could not read the selected image file.');
    };
    reader.onload = async () => {
      setError(null);
      setNotice(null);
      setBusy(true);
      try {
        const dataUrl = String(reader.result);
        const base64Data = dataUrl.split(',')[1] || '';
        const headers = await getAuthHeaders();
        const res = await fetch('/api/ai/invoice-ocr', {
          method: 'POST',
          headers,
          body: JSON.stringify({ mimeType: file.type, base64Data }),
        });
        const data = await parseJsonSafe(res);
        if (!res.ok) throw new Error(String(data.error || 'Invoice OCR failed.'));
        setOcrData(data as unknown as OcrResult);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Invoice OCR failed.');
      } finally {
        setBusy(false);
      }
    };
    reader.readAsDataURL(file);
  };

  const runAnomalies = async () => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const headers = await getAuthHeaders();
      const res = await fetch('/api/ai/anomalies', {
        method: 'POST',
        headers,
        body: JSON.stringify({ periodLabel: 'Current Snapshot', metrics: snapshot }),
      });
      const data = await parseJsonSafe(res);
      if (!res.ok) throw new Error(String(data.error || 'Report failed.'));
      setAnomalyData(data as unknown as AnomalyResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Report failed.');
    } finally {
      setBusy(false);
    }
  };

  const saveDraftPoFromRec = async (rec: ForecastRec) => {
    const prod = store.products.find((p) => p.id === rec.productId);
    const supp = store.suppliers[0];
    if (!prod || !supp) {
      setError(isBn ? 'ড্রাফট PO তৈরি করতে কমপক্ষে একজন সরবরাহকারী যোগ করুন।' : 'Add at least one supplier before saving a draft PO.');
      return;
    }
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await store.createPurchaseOrder({
        supplierId: supp.id,
        supplierName: supp.company || supp.name,
        items: [{
          productId: prod.id,
          name: prod.name,
          orderedQty: Math.max(1, rec.suggestedOrderQty),
          receivedQty: 0,
          unitCost: prod.costPrice,
          vatRate: prod.vatRate,
        }],
        landedCost: 0,
        expectedDate: '',
        status: 'draft',
        note: `Created from AI reorder draft (${rec.confidence} confidence)`,
      });
      setNotice(isBn ? `"${prod.name}"-এর ড্রাফট PO সংরক্ষিত হয়েছে।` : `Draft PO saved for "${prod.name}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save draft purchase order.');
    } finally {
      setBusy(false);
    }
  };

  const presets = isBn
    ? [
        'আমার মোট বিক্রয় ও লাভ কত?',
        'কোন ক্রেতাদের কাছে সবচেয়ে বেশি বাকি আছে?',
        'কোন পণ্যগুলো এখনই রিস্টক করা দরকার?',
      ]
    : [
        'What are my sales and gross profit?',
        'Which customers have overdue Bakir Khata dues?',
        'Which items need immediate restocking?',
      ];

  return (
    <div className="space-y-5">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-fuchsia-600 via-purple-600 to-indigo-600 text-white shadow-lg shadow-fuchsia-500/20">
        <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('aiTitle')}</h1>
        <p className="text-sm text-white/90 mt-1">
          {t('aiSubtitle')}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-1 p-1 bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs w-fit shadow-xs">
        {([
          ['chat', t('tabAiChat')],
          ['forecast', t('tabAiForecast')],
          ['ocr', t('tabAiOcr')],
          ['anomalies', t('tabAiAnomalies')],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`px-3.5 py-2 rounded-lg font-semibold whitespace-nowrap active:scale-95 ${
              tab === id
                ? 'bg-gradient-to-r from-fuchsia-500 to-indigo-600 text-white shadow-sm shadow-fuchsia-500/25'
                : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-700 dark:text-emerald-300">
          {notice}
        </div>
      )}

      {tab === 'chat' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-indigo-200/70 dark:border-indigo-900/50 bg-white/95 dark:bg-[#0F172A]/95 p-5 space-y-4 shadow-sm">
            <form onSubmit={askAssistant} className="space-y-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                {isBn ? 'আপনার ব্যবসা নিয়ে প্রশ্ন লিখুন' : 'Ask a question about your business'}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={question}
                  onChange={(e) => setQuestion(e.target.value)}
                  aria-label={isBn ? 'ব্যবসা সম্পর্কিত প্রশ্ন' : 'Question about your business'}
                  placeholder={isBn ? 'যেমন: কোন পণ্যগুলো দ্রুত শেষ হয়ে যাচ্ছে?' : "Ask e.g. 'Which products are running low?' or 'How much cash is tied up in stock?'"}
                  className="flex-1 px-4 py-3 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent focus:outline-none focus:ring-2 focus:ring-fuchsia-500/35 focus:border-fuchsia-500"
                />
                <button
                  type="submit"
                  disabled={busy}
                  className="rf-btn-shine flex items-center justify-center gap-1.5 px-6 py-3 text-xs font-bold rounded-xl bg-gradient-to-r from-fuchsia-500 to-indigo-600 hover:brightness-105 disabled:opacity-60 text-white shadow-md shadow-fuchsia-500/25 shrink-0 active:scale-95"
                >
                  <Send className="w-3.5 h-3.5" /> {busy ? (isBn ? 'ভাবছি...' : 'Thinking...') : t('askBtn')}
                </button>
              </div>
            </form>
            <div className="flex flex-wrap gap-2 text-xs">
              {presets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setQuestion(preset)}
                  className="px-3 py-1.5 rounded-xl border border-neutral-200 dark:border-neutral-700 hover:bg-neutral-50 dark:hover:bg-neutral-800 text-neutral-600 dark:text-neutral-300"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {chatHistory.map((item, idx) => (
              <div key={idx} className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] p-4 space-y-2">
                <div className="text-xs font-semibold text-neutral-500">{isBn ? 'প্রশ্ন:' : 'Q:'} {item.q}</div>
                <div className="text-sm whitespace-pre-wrap leading-relaxed text-neutral-800 dark:text-neutral-200">{item.a}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'forecast' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-medium">
              {isBn
                ? 'বর্তমান স্টক ও বিক্রয়ের গতির ভিত্তিতে রি-অর্ডার পরামর্শ তৈরি করুন'
                : 'Generate smart reorder recommendations from current stock & velocity'}
            </div>
            <button
              type="button"
              disabled={busy || store.products.length === 0}
              onClick={() => void runForecast()}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50"
            >
              {busy ? (isBn ? 'বিশ্লেষণ চলছে...' : 'Analyzing...') : t('runForecastBtn')}
            </button>
          </div>
          {forecastSummary && <p className="text-sm text-neutral-600 dark:text-neutral-300">{forecastSummary}</p>}
          {forecastRecs.length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                    <th className="py-2">{t('productCol')}</th>
                    <th className="py-2 text-right">{isBn ? 'সুপারিশকৃত পরিমাণ' : 'Suggest Qty'}</th>
                    <th className="py-2">{isBn ? 'ঝুঁকি / নিশ্চিততা' : 'Risk / Confidence'}</th>
                    <th className="py-2">{isBn ? 'কারণ' : 'Reason'}</th>
                    <th className="py-2 text-right">{isBn ? 'অনুমোদন' : 'Approval'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {forecastRecs.map((rec, i) => (
                    <tr key={i}>
                      <td className="py-2.5 font-medium">{rec.productName}</td>
                      <td className="py-2.5 text-right font-mono font-semibold">{num(rec.suggestedOrderQty)}</td>
                      <td className="py-2.5 capitalize">{rec.riskLevel} · {rec.confidence}</td>
                      <td className="py-2.5 text-neutral-500">{rec.reason}</td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void saveDraftPoFromRec(rec)}
                          className="px-2.5 py-1 rounded-lg border border-[#FF7A1A] text-[#FF7A1A] font-medium"
                        >
                          {isBn ? 'ড্রাফট PO' : 'Draft PO'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'ocr' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-sm font-semibold">{t('tabAiOcr')}</h2>
              <p className="text-xs text-neutral-500 mt-0.5">
                {isBn
                  ? 'সরবরাহকারীর চালানের ছবি আপলোড করলে স্বয়ংক্রিয়ভাবে পণ্যের তালিকা বের করে দেখাবে।'
                  : 'Upload a photo or scan of a supplier bill to extract line items for human review.'}
              </p>
            </div>
            <label className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-xl bg-[#FF7A1A] text-white shrink-0 ${busy ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}>
              <Upload className="w-3.5 h-3.5" />
              {busy ? (isBn ? 'পড়া হচ্ছে...' : 'Reading invoice...') : t('uploadInvoiceBtn')}
              <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={handleInvoiceUpload} className="hidden" />
            </label>
          </div>
          {ocrData && (
            <div className="space-y-3 border-t border-neutral-200 dark:border-neutral-800 pt-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div><span className="text-neutral-500 block">{isBn ? 'সরবরাহকারী' : 'Supplier'}</span><span className="font-semibold">{ocrData.supplierName || '—'}</span></div>
                <div><span className="text-neutral-500 block">{isBn ? 'চালান নং' : 'Invoice #'}</span><span className="font-mono font-semibold">{ocrData.invoiceNumber || '—'}</span></div>
                <div><span className="text-neutral-500 block">{t('vat')}</span><span className="font-mono font-semibold">{money(ocrData.taxTotal || 0, true)}</span></div>
                <div><span className="text-neutral-500 block">{t('grandTotal')}</span><span className="font-mono font-semibold">{money(ocrData.grandTotal || 0, true)}</span></div>
              </div>
              <table className="w-full">
                <thead>
                  <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                    <th className="py-2">{isBn ? 'পণ্য' : 'Extracted Item'}</th>
                    <th className="py-2 text-right">{t('qty')}</th>
                    <th className="py-2 text-right">{t('costCol')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {ocrData.items.map((it, idx) => (
                    <tr key={idx}>
                      <td className="py-2">{it.name}</td>
                      <td className="py-2 text-right font-mono">{num(it.qty)}</td>
                      <td className="py-2 text-right font-mono">{money(it.unitCost, true)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tab === 'anomalies' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm font-medium">
              {isBn ? 'সতর্কতা ও ব্যবসার সারসংক্ষেপ প্রতিবেদন' : 'Review Alerts & Automated Executive Summary'}
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void runAnomalies()}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50"
            >
              {busy ? (isBn ? 'তৈরি হচ্ছে...' : 'Generating...') : t('generateReportBtn')}
            </button>
          </div>
          {anomalyData && (
            <div className="space-y-4 text-sm">
              <p className="text-neutral-700 dark:text-neutral-300 leading-relaxed">{anomalyData.executiveSummary}</p>
              <div className="space-y-2">
                {anomalyData.alerts.map((al, i) => (
                  <div key={i} className="p-3 rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#111315] text-xs">
                    <div className="font-semibold capitalize">{al.severity}: {al.title}</div>
                    <div className="text-neutral-600 dark:text-neutral-400 mt-0.5">{al.detail}</div>
                  </div>
                ))}
              </div>
              <ul className="list-disc pl-5 text-xs space-y-1 text-neutral-600 dark:text-neutral-300">
                {anomalyData.recommendedActions.map((act, i) => <li key={i}>{act}</li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
