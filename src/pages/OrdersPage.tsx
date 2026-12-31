import { FormEvent, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { Order } from '../types/retail';
import { useI18n } from '../lib/i18n';

interface Props {
  store: RetailStore;
}

export function OrdersPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [showCreate, setShowCreate] = useState(false);
  const [channel, setChannel] = useState<Order['channel']>('facebook');
  const [fulfillmentType, setFulfillmentType] = useState<Order['fulfillmentType']>('courier');
  const [courierProvider, setCourierProvider] = useState<Order['courierProvider']>('pathao');
  const [zone, setZone] = useState<'inside_dhaka' | 'sub_dhaka' | 'outside_dhaka'>('inside_dhaka');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [address, setAddress] = useState('');
  const [selectedProdId, setSelectedProdId] = useState('');
  const [qty, setQty] = useState('1');
  const [deliveryCharge, setDeliveryCharge] = useState('60');
  const [quoteNote, setQuoteNote] = useState('');
  const [note, setNote] = useState('');
  const [trackingDraft, setTrackingDraft] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const fetchCourierQuote = async () => {
    setErrorMsg(null);
    setBusy(true);
    try {
      const prod = store.products.find((p) => p.id === selectedProdId);
      const estCod = prod ? prod.sellingPrice * (Number(qty) || 1) : 1000;
      const res = await fetch('/api/integrations/courier/quote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: courierProvider === 'none' ? 'pathao' : courierProvider,
          zone,
          weightKg: 1,
          codAmount: estCod,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not fetch courier quote.');
      setDeliveryCharge(String(data.totalEstimatedFee));
      setQuoteNote(data.note);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to fetch courier quote.');
    } finally {
      setBusy(false);
    }
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    const prod = store.products.find((p) => p.id === selectedProdId);
    if (!prod) {
      setErrorMsg(
        isBn
          ? 'অর্ডার তৈরির আগে কমপক্ষে একটি পণ্য যোগ করুন।'
          : 'Add at least one product before creating an order.'
      );
      return;
    }
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.createOrder({
        channel,
        fulfillmentType,
        customerName,
        customerPhone,
        address,
        items: [{ productId: prod.id, name: prod.name, qty: Number(qty) || 1, unitPrice: prod.sellingPrice }],
        deliveryCharge: Number(deliveryCharge) || 0,
        courierProvider,
        paymentStatus: 'cod_pending',
        note,
      });
      setShowCreate(false);
      setCustomerName('');
      setCustomerPhone('');
      setAddress('');
      setNote('');
      setQuoteNote('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to create order.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateOrder = async (o: Order, patch: Partial<Pick<Order, 'status' | 'trackingCode'>>) => {
    setErrorMsg(null);
    setBusy(true);
    try {
      await store.updateOrder(o, patch);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to update order.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl p-5 sm:p-6 bg-gradient-to-r from-rose-500 via-pink-500 to-orange-500 text-white shadow-lg shadow-rose-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight">{t('ordersTitle')}</h1>
          <p className="text-sm text-white/90 mt-1">
            {t('ordersSubtitle')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSelectedProdId(store.products[0]?.id || '');
            setShowCreate(true);
          }}
          className="rf-btn-shine flex items-center gap-1.5 px-5 py-2.5 text-xs font-bold rounded-xl bg-white text-rose-600 hover:bg-rose-50 shadow-md shadow-black/10 shrink-0 active:scale-95"
        >
          <Plus className="w-4 h-4" /> {t('newChannelOrder')}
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
                <th className="py-3 px-4 font-medium">{isBn ? 'অর্ডার নং' : 'Order'}</th>
                <th className="py-3 px-4 font-medium">{isBn ? 'চ্যানেল' : 'Channel'}</th>
                <th className="py-3 px-4 font-medium">{isBn ? 'ক্রেতা ও ঠিকানা' : 'Customer & Address'}</th>
                <th className="py-3 px-4 font-medium">{isBn ? 'কুরিয়ার / ট্র্যাকিং' : 'Courier / Tracking'}</th>
                <th className="py-3 px-4 text-right font-medium">{isBn ? 'সিওডি / মোট' : 'COD / Total'}</th>
                <th className="py-3 px-4 font-medium">{t('status')}</th>
                <th className="py-3 px-4 text-right font-medium">{isBn ? 'আপডেট' : 'Update'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {store.orders.map((o) => (
                <tr key={o.id} className="hover:bg-neutral-50 dark:hover:bg-neutral-800/40">
                  <td className="py-3 px-4 font-mono font-semibold">{o.orderNo}</td>
                  <td className="py-3 px-4 capitalize">{o.channel}</td>
                  <td className="py-3 px-4">
                    <div className="font-medium text-neutral-900 dark:text-neutral-100">{o.customerName}</div>
                    <div className="text-neutral-500">{o.customerPhone} · {o.address}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="capitalize font-medium">{o.courierProvider}</div>
                    <div className="flex items-center gap-1 mt-1">
                      <input
                        type="text"
                        placeholder={isBn ? 'ট্র্যাকিং আইডি' : 'Tracking ID'}
                        aria-label={isBn ? `${o.orderNo} এর ট্র্যাকিং আইডি` : `Tracking ID for ${o.orderNo}`}
                        value={trackingDraft[o.id] ?? o.trackingCode}
                        onChange={(e) => setTrackingDraft((prev) => ({ ...prev, [o.id]: e.target.value }))}
                        className="w-28 px-2 py-1 text-[11px] font-mono rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent"
                      />
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateOrder(o, { trackingCode: trackingDraft[o.id] ?? o.trackingCode })}
                        className="px-2.5 py-1 text-[11px] rounded-lg border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50"
                      >
                        {t('save')}
                      </button>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                    {money(o.grandTotal)}
                    <div className="text-[10px] text-neutral-500 capitalize">{o.paymentStatus.replace('_', ' ')}</div>
                  </td>
                  <td className="py-3 px-4 capitalize">{o.status}</td>
                  <td className="py-3 px-4 text-right">
                    <select
                      value={o.status}
                      disabled={busy || o.status === 'cancelled' || o.status === 'delivered' || o.status === 'returned'}
                      aria-label={isBn ? `${o.orderNo} এর অবস্থা পরিবর্তন করুন` : `Update status for ${o.orderNo}`}
                      onChange={(e) => void handleUpdateOrder(o, { status: e.target.value as Order['status'] })}
                      className="px-2 py-1.5 text-[11px] rounded-lg border border-neutral-300 dark:border-neutral-700 bg-transparent disabled:opacity-60"
                    >
                      <option value="pending">{isBn ? 'অপেক্ষমাণ' : 'Pending'}</option>
                      <option value="confirmed">{isBn ? 'নিশ্চিত (সংরক্ষিত)' : 'Confirmed (Reserved)'}</option>
                      <option value="packed">{isBn ? 'প্যাকেটজাত' : 'Packed'}</option>
                      <option value="dispatched">{isBn ? 'পাঠানো হয়েছে' : 'Dispatched'}</option>
                      <option value="delivered">{isBn ? 'পৌঁছে গেছে' : 'Delivered'}</option>
                      <option value="failed">{isBn ? 'পৌঁছায়নি' : 'Failed'}</option>
                      <option value="returned">{isBn ? 'ফেরত এসেছে' : 'Returned (RTM)'}</option>
                      <option value="cancelled">{isBn ? 'বাতিল' : 'Cancelled'}</option>
                    </select>
                  </td>
                </tr>
              ))}
              {store.orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-neutral-400">
                    {isBn
                      ? 'এখনো কোনো অনলাইন অর্ডার নেই। ফেসবুক, ইনস্টাগ্রাম, ওয়েবসাইট বা ফোনের অর্ডার তৈরি করুন।'
                      : 'No omnichannel orders yet. Create a Facebook, Instagram, Website, or Phone order to reserve stock and attach a courier.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4 overflow-y-auto">
          <form onSubmit={handleCreate} className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-lg p-6 space-y-3 text-xs animate-modal-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">{t('newChannelOrder')}</h2>
              <button type="button" onClick={() => setShowCreate(false)} className="p-1.5 text-neutral-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'চ্যানেল' : 'Channel'}</label>
                <select value={channel} onChange={(e) => setChannel(e.target.value as Order['channel'])} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="facebook">{isBn ? 'ফেসবুক পেজ' : 'Facebook Page'}</option>
                  <option value="instagram">{isBn ? 'ইনস্টাগ্রাম' : 'Instagram'}</option>
                  <option value="messenger">{isBn ? 'মেসেঞ্জার' : 'Messenger'}</option>
                  <option value="website">{isBn ? 'ওয়েবসাইট' : 'Website / WooCommerce'}</option>
                  <option value="phone">{isBn ? 'ফোন অর্ডার' : 'Phone Order'}</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'ডেলিভারি ধরন' : 'Fulfillment'}</label>
                <select value={fulfillmentType} onChange={(e) => setFulfillmentType(e.target.value as Order['fulfillmentType'])} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="courier">{isBn ? 'কুরিয়ার ডেলিভারি' : 'Courier Delivery'}</option>
                  <option value="local_delivery">{isBn ? 'নিজস্ব রাইডার' : 'Local Rider'}</option>
                  <option value="click_collect">{isBn ? 'দোকান থেকে সংগ্রহ' : 'Click & Collect'}</option>
                  <option value="ship_from_store">{isBn ? 'স্টোর থেকে শিপমেন্ট' : 'Ship from Store'}</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'ক্রেতার নাম *' : 'Customer Name *'}</label>
                <input required placeholder={isBn ? 'যেমন: তানভীর আহমেদ' : 'e.g. Tanvir Ahmed'} value={customerName} onChange={(e) => setCustomerName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{t('phone')} *</label>
                <input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="01XXXXXXXXX" className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
            </div>
            <div>
              <label className="block text-neutral-500 mb-1">{isBn ? 'ডেলিভারি ঠিকানা *' : 'Delivery Address *'}</label>
              <input required placeholder={isBn ? 'বাসা, রোড, এলাকা ও জেলা' : 'House, road, area & district'} value={address} onChange={(e) => setAddress(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="block text-neutral-500 mb-1">{isBn ? 'পণ্য (স্টক রিজার্ভ হবে)' : 'Product (reserves stock)'}</label>
                <select required value={selectedProdId} onChange={(e) => setSelectedProdId(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  {store.products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {isBn && p.nameBn ? p.nameBn : p.name} ({num(p.stockQty - (p.reservedQty || 0))} {isBn ? 'আছে' : 'avail'})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{t('qty')}</label>
                <input type="number" min="1" placeholder="1" value={qty} onChange={(e) => setQty(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 items-end">
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'কুরিয়ার' : 'Courier'}</label>
                <select value={courierProvider} onChange={(e) => setCourierProvider(e.target.value as Order['courierProvider'])} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="pathao">{isBn ? 'পাঠাও' : 'Pathao'}</option>
                  <option value="steadfast">{isBn ? 'স্টেডফাস্ট' : 'Steadfast'}</option>
                  <option value="redx">{isBn ? 'রেডএক্স' : 'RedX'}</option>
                  <option value="inhouse">{isBn ? 'নিজস্ব' : 'In-house'}</option>
                </select>
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'এলাকা' : 'Zone'}</label>
                <select value={zone} onChange={(e) => setZone(e.target.value as typeof zone)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent">
                  <option value="inside_dhaka">{isBn ? 'ঢাকার ভেতরে' : 'Inside Dhaka'}</option>
                  <option value="sub_dhaka">{isBn ? 'ঢাকার পার্শ্ববর্তী' : 'Sub Dhaka'}</option>
                  <option value="outside_dhaka">{isBn ? 'ঢাকার বাইরে' : 'Outside Dhaka'}</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => void fetchCourierQuote()}
                className="py-2 px-3 rounded-xl border border-[#FF7A1A] text-[#FF7A1A] font-medium"
              >
                {t('estimateFee')}
              </button>
            </div>
            {quoteNote && <div className="text-[11px] text-neutral-500 bg-neutral-50 dark:bg-[#111315] p-2 rounded-lg">{quoteNote}</div>}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-neutral-500 mb-1">{isBn ? 'ডেলিভারি চার্জ (৳)' : 'Delivery Charge (৳)'}</label>
                <input type="number" placeholder="60" value={deliveryCharge} onChange={(e) => setDeliveryCharge(e.target.value)} className="w-full px-3 py-2 font-mono rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
              <div>
                <label className="block text-neutral-500 mb-1">{t('note')}</label>
                <input placeholder={isBn ? 'যেমন: ডেলিভারির আগে কল দিন' : 'e.g. Call before delivery'} value={note} onChange={(e) => setNote(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700 bg-transparent" />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 rounded-xl border border-neutral-300 dark:border-neutral-700">{t('cancel')}</button>
              <button type="submit" disabled={busy} className="px-5 py-2 font-semibold rounded-xl bg-[#FF7A1A] text-white disabled:opacity-50">{t('createReserveOrder')}</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
