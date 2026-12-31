import { FormEvent, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { PaymentMethod } from '../lib/retailEngine';
import { Supplier } from '../types/retail';
import { useI18n } from '../lib/i18n';

interface Props {
  store: RetailStore;
}

export function SuppliersPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [showAddSupp, setShowAddSupp] = useState(false);
  const [showCreatePo, setShowCreatePo] = useState(false);
  const [paySupp, setPaySupp] = useState<Supplier | null>(null);
  const [payAmt, setPayAmt] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('bank');
  const [payRef, setPayRef] = useState('');

  const [suppName, setSuppName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [leadTimeDays, setLeadTimeDays] = useState('3');

  const [poSuppId, setPoSuppId] = useState('');
  const [poProdId, setPoProdId] = useState('');
  const [poQty, setPoQty] = useState('20');
  const [poCost, setPoCost] = useState('100');
  const [poLanded, setPoLanded] = useState('0');
  const [poDate, setPoDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const totalPayable = store.suppliers.reduce((s, x) => s + (x.balancePayable || 0), 0);

  const handleAddSupp = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.saveSupplier({
        name: suppName,
        company,
        phone,
        email: '',
        address,
        leadTimeDays: Number(leadTimeDays) || 2,
        note: '',
      });
      setShowAddSupp(false);
      setSuppName('');
      setCompany('');
      setPhone('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save supplier.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreatePo = async (e: FormEvent) => {
    e.preventDefault();
    const supp = store.suppliers.find((s) => s.id === poSuppId);
    const prod = store.products.find((p) => p.id === poProdId);
    if (!supp || !prod) return;
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.createPurchaseOrder({
        supplierId: supp.id,
        supplierName: supp.company || supp.name,
        items: [
          {
            productId: prod.id,
            name: prod.name,
            orderedQty: Number(poQty) || 1,
            receivedQty: 0,
            unitCost: Number(poCost) || prod.costPrice,
            vatRate: prod.vatRate,
          },
        ],
        landedCost: Number(poLanded) || 0,
        expectedDate: poDate,
        status: 'ordered',
      });
      setShowCreatePo(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create purchase order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-cyan-500 via-teal-500 to-emerald-500 text-white shadow-lg shadow-cyan-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('suppliersTitle')}</h1>
          <p className="text-sm text-white/90 mt-1">
            {num(store.suppliers.length)} {isBn ? 'জন সরবরাহকারী' : 'suppliers'} · {isBn ? 'মোট দেনা' : 'Total payable'}{' '}
            <span className="font-mono font-bold">{money(totalPayable, true)}</span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowAddSupp(true)}
            className="px-4 py-2.5 text-xs font-semibold border border-white/35 bg-white/15 hover:bg-white/25 backdrop-blur-sm text-white rounded-xl active:scale-95"
          >
            {t('addSupplier')}
          </button>
          <button
            type="button"
            onClick={() => {
              setPoSuppId(store.suppliers[0]?.id || '');
              const firstProd = store.products[0];
              setPoProdId(firstProd?.id || '');
              setPoCost(firstProd ? String(firstProd.costPrice) : '0');
              setShowCreatePo(true);
            }}
            className="rf-btn-shine flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-white text-teal-700 hover:bg-teal-50 shadow-md shadow-black/10 active:scale-95"
          >
            <Plus className="w-4 h-4" /> {t('newPo')}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 text-xs font-medium text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}

      {/* Suppliers Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-cyan-50/80 to-teal-50/40 dark:from-cyan-950/25 dark:to-teal-950/15 font-display text-sm font-bold">
          {t('supplierDirTitle')}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-3 px-4">{isBn ? 'প্রতিষ্ঠান / প্রতিনিধি' : 'Company / Contact'}</th>
                <th className="py-3 px-4">{t('phone')}</th>
                <th className="py-3 px-4 text-right">{isBn ? 'ডেলিভারি সময়' : 'Lead Time'}</th>
                <th className="py-3 px-4 text-right">{isBn ? 'প্রদেয় দেনা' : 'Payable'}</th>
                <th className="py-3 px-4 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.suppliers.map((s) => (
                <tr key={s.id}>
                  <td className="py-3 px-4">
                    <div className="font-medium">{s.company || s.name}</div>
                    <div className="text-neutral-500">{s.name} · {s.address}</div>
                  </td>
                  <td className="py-3 px-4 font-mono">{s.phone}</td>
                  <td className="py-3 px-4 text-right">{num(s.leadTimeDays)} {isBn ? 'দিন' : 'days'}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold">{money(s.balancePayable, true)}</td>
                  <td className="py-3 px-4 text-right">
                    {s.balancePayable > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setPaySupp(s);
                          setPayAmt(String(s.balancePayable));
                        }}
                        className="px-3 py-1.5 rounded-lg bg-neutral-900 dark:bg-[#FF7A1A] text-white font-medium"
                      >
                        {t('payDueBtn')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {store.suppliers.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-neutral-400">
                    {isBn ? 'এখনো কোনো সরবরাহকারী যোগ করা হয়নি।' : 'No suppliers added yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Purchase Orders Table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-teal-50/80 to-emerald-50/40 dark:from-teal-950/25 dark:to-emerald-950/15 font-display text-sm font-bold">
          {t('poTableTitle')}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-500 border-b border-neutral-200 dark:border-neutral-800">
                <th className="py-3 px-4">{isBn ? 'PO নম্বর' : 'PO Number'}</th>
                <th className="py-3 px-4">{isBn ? 'সরবরাহকারী' : 'Supplier'}</th>
                <th className="py-3 px-4">{isBn ? 'পণ্য' : 'Items'}</th>
                <th className="py-3 px-4 text-right">{isBn ? 'অতিরিক্ত খরচ' : 'Landed Cost'}</th>
                <th className="py-3 px-4 text-right">{t('total')}</th>
                <th className="py-3 px-4">{t('status')}</th>
                <th className="py-3 px-4 text-right">{t('actions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.purchaseOrders.map((po) => (
                <tr key={po.id}>
                  <td className="py-3 px-4 font-mono font-semibold">{po.poNumber}</td>
                  <td className="py-3 px-4">{po.supplierName}</td>
                  <td className="py-3 px-4">{po.items.map((i) => `${i.name} (×${num(i.orderedQty)})`).join(', ')}</td>
                  <td className="py-3 px-4 text-right font-mono">{money(po.landedCost, true)}</td>
                  <td className="py-3 px-4 text-right font-mono font-semibold">{money(po.grandTotal, true)}</td>
                  <td className="py-3 px-4 capitalize">{po.status}</td>
                  <td className="py-3 px-4 text-right">
                    {(po.status === 'ordered' || po.status === 'draft') && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setErrorMsg(null);
                          setBusy(true);
                          try {
                            await store.receivePurchaseOrder(po);
                          } catch (err) {
                            setErrorMsg(err instanceof Error ? err.message : 'Failed to receive purchase order.');
                          } finally {
                            setBusy(false);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FF7A1A] text-white font-semibold disabled:opacity-50"
                      >
                        {t('receiveStockBtn')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {store.purchaseOrders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-neutral-400">
                    {isBn ? 'এখনো কোনো ক্রয় আদেশ নেই।' : 'No purchase orders created yet.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showAddSupp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleAddSupp} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-3 text-xs animate-modal-in">
            <div className="flex justify-between">
              <h3 className="font-display text-base font-bold">{t('addSupplier').replace('+ ', '')}</h3>
              <button type="button" onClick={() => setShowAddSupp(false)}><X className="w-4 h-4" /></button>
            </div>
            <input required placeholder={isBn ? 'কোম্পানির নাম *' : 'Company Name *'} value={company} onChange={(e) => setCompany(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <input required placeholder={isBn ? 'প্রতিনিধির নাম *' : 'Contact Person *'} value={suppName} onChange={(e) => setSuppName(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <input required placeholder={isBn ? 'মোবাইল নম্বর *' : 'Phone *'} value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <input placeholder={t('address')} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <input type="number" placeholder={isBn ? 'ডেলিভারি সময় (দিন)' : 'Lead Time (days)'} value={leadTimeDays} onChange={(e) => setLeadTimeDays(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowAddSupp(false)} className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button type="submit" className="px-5 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white">{t('save')}</button>
            </div>
          </form>
        </div>
      )}

      {showCreatePo && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <form onSubmit={handleCreatePo} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-3 text-xs animate-modal-in">
            <div className="flex justify-between">
              <h3 className="font-display text-base font-bold">{t('newPo')}</h3>
              <button type="button" onClick={() => setShowCreatePo(false)}><X className="w-4 h-4" /></button>
            </div>
            <select required value={poSuppId} onChange={(e) => setPoSuppId(e.target.value)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
              {store.suppliers.map((s) => <option key={s.id} value={s.id}>{s.company || s.name}</option>)}
            </select>
            <select required value={poProdId} onChange={(e) => {
              setPoProdId(e.target.value);
              const pr = store.products.find((p) => p.id === e.target.value);
              if (pr) setPoCost(String(pr.costPrice));
            }} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
              {store.products.map((p) => <option key={p.id} value={p.id}>{isBn && p.nameBn ? p.nameBn : p.name}</option>)}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <input type="number" min="1" placeholder={t('qty')} value={poQty} onChange={(e) => setPoQty(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              <input type="number" step="0.01" placeholder={t('costCol')} value={poCost} onChange={(e) => setPoCost(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              <input type="number" step="0.01" placeholder={isBn ? 'ভাড়া/খরচ' : 'Landed Cost'} value={poLanded} onChange={(e) => setPoLanded(e.target.value)} className="px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <input type="date" value={poDate} onChange={(e) => setPoDate(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreatePo(false)} className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button type="submit" className="px-5 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white">{t('newPo')}</button>
            </div>
          </form>
        </div>
      )}

      {paySupp && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-sm p-6 space-y-3 text-xs animate-modal-in">
            <h3 className="font-display text-base font-bold">{t('payDueBtn')} · {paySupp.company || paySupp.name}</h3>
            <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className="w-full px-3 py-2.5 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
              <option value="bank">{isBn ? 'ব্যাংক ট্রান্সফার' : 'Bank Transfer'}</option>
              <option value="bkash">{isBn ? 'বিকাশ' : 'bKash'}</option>
              <option value="nagad">{isBn ? 'নগদ' : 'Nagad'}</option>
              <option value="cash">{isBn ? 'ক্যাশ' : 'Cash'}</option>
            </select>
            <input type="number" step="0.01" value={payAmt} onChange={(e) => setPayAmt(e.target.value)} className="w-full px-3 py-2.5 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <input placeholder={isBn ? 'চেক / TrxID রেফারেন্স' : 'Reference / Cheque / TrxID'} value={payRef} onChange={(e) => setPayRef(e.target.value)} className="w-full px-3 py-2.5 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setPaySupp(null)} className="px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setErrorMsg(null);
                  setBusy(true);
                  try {
                    await store.recordDuePayment({
                      partyType: 'supplier',
                      partyId: paySupp.id,
                      partyName: paySupp.company || paySupp.name,
                      amount: Number(payAmt) || 0,
                      method: payMethod,
                      reference: payRef,
                      note: 'Supplier payable settlement',
                    });
                    setPaySupp(null);
                  } catch (err) {
                    setErrorMsg(err instanceof Error ? err.message : 'Payment failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50"
              >
                {isBn ? 'পরিশোধ নিশ্চিত করুন' : 'Post Payment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
