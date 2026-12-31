import { FormEvent, useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { IndustryMode, Product } from '../types/retail';
import { isExpiredDate, sortProductsFefo } from '../lib/retailEngine';
import { useI18n } from '../lib/i18n';

interface Props {
  store: RetailStore;
}

const EMPTY_FORM = {
  name: '',
  nameBn: '',
  sku: '',
  barcode: '',
  category: 'Grocery',
  industryMode: 'grocery' as IndustryMode,
  unit: 'pcs',
  altUnit: '',
  conversionFactor: '1',
  costPrice: '',
  sellingPrice: '',
  mrp: '',
  vatRate: '5',
  vatInclusive: true,
  stockQty: '0',
  reorderPoint: '10',
  batchNumber: '',
  expiryDate: '',
  manufacturer: '',
  variantLabel: '',
  trackSerial: false,
  warrantyMonths: '0',
  supplierId: '',
};

export function InventoryPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [tab, setTab] = useState<'catalog' | 'fefo' | 'serials' | 'movements'>('catalog');
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState<string | undefined>(undefined);
  const [form, setForm] = useState(EMPTY_FORM);
  const [adjustProd, setAdjustProd] = useState<Product | null>(null);
  const [adjustDelta, setAdjustDelta] = useState('');
  const [adjustNote, setAdjustNote] = useState('Physical stock count correction');
  const [serialProdId, setSerialProdId] = useState('');
  const [serialInput, setSerialInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = store.products.filter(
      (p) =>
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.nameBn.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
    );
    return tab === 'fefo' ? sortProductsFefo(list.filter((p) => p.expiryDate)) : list;
  }, [store.products, search, tab]);

  const totalValuation = useMemo(
    () => store.products.filter((p) => p.active !== false).reduce((s, p) => s + p.stockQty * p.costPrice, 0),
    [store.products]
  );

  const openCreate = () => {
    setEditingId(undefined);
    setForm({ ...EMPTY_FORM, vatRate: String(store.tenant?.vatDefaultRate ?? 5) });
    setShowModal(true);
  };

  const openEdit = (p: Product) => {
    setEditingId(p.id);
    setForm({
      name: p.name,
      nameBn: p.nameBn,
      sku: p.sku,
      barcode: p.barcode,
      category: p.category,
      industryMode: p.industryMode,
      unit: p.unit,
      altUnit: p.altUnit,
      conversionFactor: String(p.conversionFactor),
      costPrice: String(p.costPrice),
      sellingPrice: String(p.sellingPrice),
      mrp: String(p.mrp),
      vatRate: String(p.vatRate),
      vatInclusive: p.vatInclusive,
      stockQty: String(p.stockQty),
      reorderPoint: String(p.reorderPoint),
      batchNumber: p.batchNumber,
      expiryDate: p.expiryDate,
      manufacturer: p.manufacturer,
      variantLabel: p.variantLabel,
      trackSerial: p.trackSerial,
      warrantyMonths: String(p.warrantyMonths),
      supplierId: p.supplierId,
    });
    setShowModal(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.saveProduct({
        id: editingId,
        name: form.name,
        nameBn: form.nameBn,
        sku: form.sku,
        barcode: form.barcode,
        category: form.category,
        industryMode: form.industryMode,
        unit: form.unit,
        altUnit: form.altUnit,
        conversionFactor: Number(form.conversionFactor) || 1,
        costPrice: Number(form.costPrice) || 0,
        sellingPrice: Number(form.sellingPrice) || 0,
        mrp: Number(form.mrp) || Number(form.sellingPrice) || 0,
        vatRate: Number(form.vatRate) || 0,
        vatInclusive: form.vatInclusive,
        stockQty: Number(form.stockQty) || 0,
        reorderPoint: Number(form.reorderPoint) || 0,
        batchNumber: form.batchNumber,
        expiryDate: form.expiryDate,
        manufacturer: form.manufacturer,
        variantLabel: form.variantLabel,
        trackSerial: form.trackSerial,
        warrantyMonths: Number(form.warrantyMonths) || 0,
        supplierId: form.supplierId,
      });
      setShowModal(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save product.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-indigo-500 via-blue-500 to-sky-500 text-white shadow-lg shadow-indigo-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('invTitle')}</h1>
          <p className="text-sm text-white/90 mt-1">
            {num(store.products.length)} {isBn ? 'টি পণ্য' : 'SKUs'} · {t('kpiStockVal')}{' '}
            <span className="font-mono font-bold">{money(totalValuation)}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="rf-btn-shine flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-white text-indigo-700 hover:bg-indigo-50 shadow-md shadow-black/10 shrink-0 active:scale-95"
        >
          <Plus className="w-4 h-4" /> {t('addProduct')}
        </button>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-white/90 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700 rounded-xl text-xs overflow-x-auto shadow-xs">
          {([
            ['catalog', t('tabAllSkus')],
            ['fefo', t('tabFefo')],
            ['serials', t('tabSerials')],
            ['movements', t('tabMovements')],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-lg font-semibold whitespace-nowrap active:scale-95 ${
                tab === id
                  ? 'bg-gradient-to-r from-indigo-500 to-blue-500 text-white shadow-sm shadow-indigo-500/25'
                  : 'text-slate-600 dark:text-slate-300 hover:text-indigo-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {(tab === 'catalog' || tab === 'fefo') && (
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label={isBn ? 'পণ্য খুঁজুন' : 'Search products'}
              placeholder={isBn ? 'নাম, কোড বা বারকোড খুঁজুন...' : 'Search SKU, barcode, name...'}
              className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#181B1F]"
            />
          </div>
        )}
      </div>

      {(tab === 'catalog' || tab === 'fefo') && (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="py-3 px-4 font-medium">{t('productCol')}</th>
                  <th className="py-3 px-4 font-medium">{t('modeBatchCol')}</th>
                  <th className="py-3 px-4 font-medium">{t('expiryCol')}</th>
                  <th className="py-3 px-4 text-right font-medium">{t('costCol')}</th>
                  <th className="py-3 px-4 text-right font-medium">{t('priceCol')}</th>
                  <th className="py-3 px-4 text-right font-medium">{t('vat')} %</th>
                  <th className="py-3 px-4 text-right font-medium">{t('onHandCol')}</th>
                  <th className="py-3 px-4 text-right font-medium">{t('actions')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {filtered.map((p) => {
                  const expired = isExpiredDate(p.expiryDate);
                  return (
                    <tr key={p.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                      <td className="py-3 px-4">
                        <div className="font-medium text-neutral-900 dark:text-neutral-100">
                          {isBn && p.nameBn ? p.nameBn : p.name}
                        </div>
                        <div className="text-xs text-neutral-500 font-mono">
                          {p.sku} · {p.barcode || (isBn ? 'বারকোড নেই' : 'no barcode')}{' '}
                          {p.variantLabel ? `· ${p.variantLabel}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs capitalize text-neutral-600 dark:text-neutral-300">
                        {p.industryMode}
                        {p.batchNumber ? ` · ${p.batchNumber}` : ''}
                      </td>
                      <td className={`py-3 px-4 text-xs font-mono ${expired ? 'text-red-600 font-semibold' : 'text-neutral-500'}`}>
                        {p.expiryDate ? num(p.expiryDate) : '—'}
                        {expired ? ` (${t('expired')})` : ''}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">{money(p.costPrice, true)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold">{money(p.sellingPrice, true)}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-xs">
                        {num(p.vatRate)}% {p.vatInclusive ? (isBn ? 'সহ' : 'incl') : (isBn ? 'ছাড়া' : 'excl')}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums text-xs font-semibold ${p.stockQty <= p.reorderPoint ? 'text-amber-600' : ''}`}>
                        {num(p.stockQty)} {p.unit}
                        {p.reservedQty > 0 && (
                          <div className="text-[10px] text-neutral-400">
                            ({num(p.reservedQty)} {isBn ? 'রিজার্ভ' : 'reserved'})
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustProd(p);
                            setAdjustDelta('');
                          }}
                          className="text-[#FF7A1A] font-medium hover:underline mr-3"
                        >
                          {t('adjustBtn')}
                        </button>
                        <button type="button" onClick={() => openEdit(p)} className="text-neutral-600 dark:text-neutral-300 font-medium hover:underline">
                          {t('edit')}
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-sm text-neutral-400">
                      {isBn ? 'কোনো পণ্য পাওয়া যায়নি।' : 'No products match this view.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'serials' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] flex flex-wrap items-end gap-3 text-xs">
            <div className="min-w-[200px]">
              <label className="block text-neutral-500 mb-1">{isBn ? 'পণ্য নির্বাচন করুন' : 'Select Product'}</label>
              <select
                value={serialProdId}
                onChange={(e) => setSerialProdId(e.target.value)}
                className="w-full px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
              >
                <option value="">{isBn ? 'সিরিয়ালভিত্তিক পণ্য বেছে নিন...' : 'Select serial-tracked product...'}</option>
                {store.products.map((p) => (
                  <option key={p.id} value={p.id}>{isBn && p.nameBn ? p.nameBn : p.name}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[200px]">
              <label className="block text-neutral-500 mb-1">{isBn ? 'আইএমইআই / সিরিয়াল নম্বর' : 'IMEI / Serial Number'}</label>
              <input
                type="text"
                placeholder={isBn ? 'যেমন: 356938035643809' : 'e.g. 356938035643809'}
                value={serialInput}
                onChange={(e) => setSerialInput(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
              />
            </div>
            <button
              type="button"
              disabled={busy || !serialProdId || !serialInput.trim()}
              onClick={async () => {
                const prod = store.products.find((p) => p.id === serialProdId);
                if (!prod || !serialInput.trim()) return;
                setErrorMsg(null);
                setBusy(true);
                try {
                  await store.addSerialNumber(prod, serialInput);
                  setSerialInput('');
                } catch (err) {
                  setErrorMsg(err instanceof Error ? err.message : isBn ? 'সিরিয়াল নম্বর যোগ করা যায়নি।' : 'Failed to register serial number.');
                } finally {
                  setBusy(false);
                }
              }}
              className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50"
            >
              {t('registerImei')}
            </button>
          </div>
          <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                  <th className="py-2.5 px-4">{isBn ? 'আইএমইআই / সিরিয়াল' : 'IMEI / Serial'}</th>
                  <th className="py-2.5 px-4">{t('productCol')}</th>
                  <th className="py-2.5 px-4">{isBn ? 'ওয়ারেন্টি' : 'Warranty'}</th>
                  <th className="py-2.5 px-4">{t('status')}</th>
                  <th className="py-2.5 px-4">{isBn ? 'বিক্রয় সূত্র' : 'Sale Ref'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {store.serials.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 px-4 font-mono font-semibold">{s.serialNumber}</td>
                    <td className="py-2.5 px-4">{s.productName}</td>
                    <td className="py-2.5 px-4">{num(s.warrantyMonths)} {isBn ? 'মাস' : 'months'}</td>
                    <td className="py-2.5 px-4 capitalize">{s.status.replace('_', ' ')}</td>
                    <td className="py-2.5 px-4 font-mono text-neutral-500">{s.saleId || '—'}</td>
                  </tr>
                ))}
                {store.serials.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-neutral-400">
                      {isBn ? 'এখনো কোনো আইএমইআই যোগ করা হয়নি।' : 'No IMEI/serial numbers registered yet.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-2xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#181B1F] overflow-hidden">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-2.5 px-4">{t('productCol')}</th>
                <th className="py-2.5 px-4">{isBn ? 'ধরন' : 'Type'}</th>
                <th className="py-2.5 px-4 text-right">{isBn ? 'পরিবর্তন' : 'Qty Change'}</th>
                <th className="py-2.5 px-4 text-right">{t('costCol')}</th>
                <th className="py-2.5 px-4">{t('note')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.stockMovements.map((m) => (
                <tr key={m.id}>
                  <td className="py-2.5 px-4 font-medium">{m.productName}</td>
                  <td className="py-2.5 px-4 capitalize">{m.type.replace('_', ' ')}</td>
                  <td className={`py-2.5 px-4 text-right font-mono font-semibold ${m.qtyChange < 0 ? 'text-red-600' : 'text-emerald-600'}`}>
                    {m.qtyChange > 0 ? `+${num(m.qtyChange)}` : num(m.qtyChange)}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono">{money(m.unitCost, true)}</td>
                  <td className="py-2.5 px-4 text-neutral-500">{m.note}</td>
                </tr>
              ))}
              {store.stockMovements.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-400">
                    {isBn ? 'এখনো কোনো স্টক মুভমেন্ট নেই।' : 'No inventory movements logged yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create / Edit Product Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <form onSubmit={handleSave} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-2xl p-6 space-y-4 my-8 animate-modal-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">
                {editingId ? (isBn ? 'পণ্য সম্পাদনা করুন' : 'Edit Product') : t('addProduct')}
              </h2>
              <button type="button" onClick={() => setShowModal(false)} className="p-1.5 text-neutral-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'পণ্যের নাম (ইংরেজি) *' : 'Product Name *'}</label>
                <input required placeholder={isBn ? 'যেমন: Miniket Rice 5kg' : 'e.g. Miniket Rice 5kg'} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'বাংলা নাম' : 'Bangla Name (বাংলা নাম)'}</label>
                <input placeholder={isBn ? 'যেমন: মিনিকেট চাল ৫ কেজি' : 'e.g. মিনিকেট চাল ৫ কেজি'} value={form.nameBn} onChange={(e) => setForm({ ...form, nameBn: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'পণ্য কোড (SKU) *' : 'SKU *'}</label>
                <input required placeholder={isBn ? 'যেমন: RICE-001' : 'e.g. RICE-001'} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'বারকোড / EAN-13' : 'Barcode / EAN-13'}</label>
                <input placeholder={isBn ? 'যেমন: 8941100123456' : 'e.g. 8941100123456'} value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'ক্যাটাগরি / ধরন' : 'Category'}</label>
                <input placeholder={isBn ? 'যেমন: মুদি, ওষুধ, পোশাক' : 'e.g. Grocery, Pharmacy'} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'ব্যবসার ধরন' : 'Industry Mode'}</label>
                <select value={form.industryMode} onChange={(e) => setForm({ ...form, industryMode: e.target.value as IndustryMode })} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="standard">{isBn ? 'সাধারণ পণ্য' : 'Standard'}</option>
                  <option value="grocery">{isBn ? 'মুদি (ওজন ও মেয়াদ)' : 'Grocery (Weight/Expiry)'}</option>
                  <option value="pharmacy">{isBn ? 'ওষুধের দোকান (ব্যাচ ও মেয়াদ)' : 'Pharmacy (Batch/FEFO)'}</option>
                  <option value="electronics">{isBn ? 'ইলেকট্রনিক্স (সিরিয়াল ও ওয়ারেন্টি)' : 'Electronics (IMEI/Warranty)'}</option>
                  <option value="clothing">{isBn ? 'কাপড় ও পোশাক (সাইজ ও রঙ)' : 'Clothing (Size/Color)'}</option>
                  <option value="hardware">{isBn ? 'হার্ডওয়্যার (একক রূপান্তর)' : 'Hardware (Unit conversion)'}</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'ক্রয়মূল্য (৳) *' : 'Cost (৳) *'}</label>
                  <input type="number" step="0.01" min="0" required placeholder="0.00" value={form.costPrice} onChange={(e) => setForm({ ...form, costPrice: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'বিক্রয়মূল্য (৳) *' : 'Selling Price (৳) *'}</label>
                  <input type="number" step="0.01" min="0" required placeholder="0.00" value={form.sellingPrice} onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'এমআরপি (৳)' : 'MRP (৳)'}</label>
                  <input type="number" step="0.01" min="0" placeholder={isBn ? 'সর্বোচ্চ খুচরা মূল্য' : 'Max retail price'} value={form.mrp} onChange={(e) => setForm({ ...form, mrp: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:col-span-2">
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'শুরুর মজুদ' : 'Opening Stock'}</label>
                  <input type="number" step="0.01" min="0" placeholder="0" value={form.stockQty} onChange={(e) => setForm({ ...form, stockQty: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'সতর্ক সীমা' : 'Reorder Point'}</label>
                  <input type="number" step="0.01" min="0" placeholder="10" value={form.reorderPoint} onChange={(e) => setForm({ ...form, reorderPoint: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
                <div>
                  <label className="block text-neutral-500 mb-1">{isBn ? 'ভ্যাট %' : 'VAT Rate %'}</label>
                  <input type="number" step="0.5" min="0" max="100" placeholder="5" value={form.vatRate} onChange={(e) => setForm({ ...form, vatRate: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
                </div>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'ব্যাচ নম্বর' : 'Batch Number'}</label>
                <input placeholder={isBn ? 'যেমন: B-2026-01' : 'e.g. B-2026-01'} value={form.batchNumber} onChange={(e) => setForm({ ...form, batchNumber: e.target.value })} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'মেয়াদ উত্তীর্ণের তারিখ' : 'Expiry Date'}</label>
                <input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'সাইজ / রঙ (ঐচ্ছিক)' : 'Variant (Size / Color)'}</label>
                <input placeholder={isBn ? 'যেমন: বড় / লাল' : 'e.g. Large / Red'} value={form.variantLabel} onChange={(e) => setForm({ ...form, variantLabel: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'একক (pcs, kg, strip)' : 'Unit (pcs, kg, strip)'}</label>
                <input placeholder={isBn ? 'যেমন: pcs বা kg' : 'e.g. pcs or kg'} value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.vatInclusive} onChange={(e) => setForm({ ...form, vatInclusive: e.target.checked })} />
                {isBn ? 'দামের সাথে ভ্যাট যুক্ত' : 'Price includes VAT'}
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" checked={form.trackSerial} onChange={(e) => setForm({ ...form, trackSerial: e.target.checked })} />
                {isBn ? 'আইএমইআই / সিরিয়াল ট্র্যাক করুন' : 'Track IMEI / Serial numbers'}
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-5 py-2 text-xs font-semibold rounded-xl bg-[#FF7A1A] hover:bg-[#E5680D] text-white disabled:opacity-50">{t('saveProduct')}</button>
            </div>
          </form>
        </div>
      )}

      {/* Stock Adjustment Modal */}
      {adjustProd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-sm p-6 space-y-3 animate-modal-in">
            <h3 className="font-display text-base font-bold">
              {t('adjustBtn')} · {isBn && adjustProd.nameBn ? adjustProd.nameBn : adjustProd.name}
            </h3>
            <p className="text-xs text-neutral-500">
              {t('onHandCol')}: {num(adjustProd.stockQty)} {adjustProd.unit}
            </p>
            <div className="text-xs">
              <label className="block text-neutral-500 mb-1">{isBn ? 'পরিমাণ বাড়ান বা কমান (+/-)' : 'Quantity Change (+/-)'}</label>
              <input
                type="number"
                step="0.1"
                placeholder={isBn ? 'যেমন: -2 বা +10' : 'e.g. -2 or +10'}
                value={adjustDelta}
                onChange={(e) => setAdjustDelta(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
              />
            </div>
            <div className="text-xs">
              <label className="block text-neutral-500 mb-1">{isBn ? 'সমন্বয়ের কারণ' : 'Reason for Adjustment'}</label>
              <input
                type="text"
                placeholder={isBn ? 'যেমন: নষ্ট পণ্য বা গণনায় ভুল' : 'e.g. Damaged item or stock count correction'}
                value={adjustNote}
                onChange={(e) => setAdjustNote(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAdjustProd(null)} className="px-3 py-2 text-xs rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  const delta = Number(adjustDelta);
                  if (!delta || !Number.isFinite(delta)) {
                    setErrorMsg(isBn ? 'সঠিক পরিমাণ (+/-) লিখুন।' : 'Enter a valid non-zero quantity change.');
                    return;
                  }
                  setErrorMsg(null);
                  setBusy(true);
                  try {
                    await store.adjustStock(adjustProd, delta, 'adjust', adjustNote);
                    setAdjustProd(null);
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Stock adjustment failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50"
              >
                {t('applyAdjustment')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
