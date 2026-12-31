import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Trash2,
  Plus,
  Minus,
  PauseCircle,
  PlayCircle,
  Monitor,
  WifiOff,
  RefreshCw,
  X,
  ShoppingBag,
  MessageCircle,
} from 'lucide-react';
import { RetailStore } from '../hooks/useRetailStore';
import { Product, Sale, Ticket } from '../types/retail';
import {
  CartItemInput,
  PaymentMethod,
  calculateCartTotals,
  isExpiredDate,
  parseWeightedBarcode,
  roundMoney,
  sortProductsFefo,
  validateSplitPayments,
} from '../lib/retailEngine';
import { ReceiptModal } from '../components/ReceiptModal';
import { generateId } from '../lib/firebase';
import { useI18n } from '../lib/i18n';
import {
  WhatsAppSendResult,
  appendWhatsAppPhoneToNote,
  buildWhatsAppReceiptText,
  formatWhatsAppDisplayPhone,
  normalizeWhatsAppPhone,
  sendWhatsAppReceiptViaApi,
} from '../lib/whatsapp';
import { generateReceiptJpgBlob } from '../lib/receiptImage';

interface Props {
  store: RetailStore;
}

const TENDER_METHODS: Array<{ id: PaymentMethod; en: string; bn: string }> = [
  { id: 'cash', en: 'Cash', bn: 'ক্যাশ' },
  { id: 'bkash', en: 'bKash', bn: 'বিকাশ' },
  { id: 'nagad', en: 'Nagad', bn: 'নগদ' },
  { id: 'rocket', en: 'Rocket', bn: 'রকেট' },
  { id: 'card', en: 'Card', bn: 'কার্ড' },
  { id: 'bank', en: 'Bank', bn: 'ব্যাংক' },
];

function categoryTheme(category: string): { card: string; price: string; catText: string } {
  const c = category.toLowerCase();
  if (c.includes('groc') || c.includes('food') || c.includes('rice') || c.includes('oil')) {
    return {
      card: 'from-emerald-50/90 to-white dark:from-emerald-950/30 dark:to-[#0F172A] border-emerald-200/80 dark:border-emerald-900/60 hover:border-emerald-500 hover:shadow-emerald-500/15',
      price: 'text-emerald-700 dark:text-emerald-400',
      catText: 'text-emerald-600 dark:text-emerald-400',
    };
  }
  if (c.includes('pharm') || c.includes('med') || c.includes('health')) {
    return {
      card: 'from-sky-50/90 to-white dark:from-sky-950/30 dark:to-[#0F172A] border-sky-200/80 dark:border-sky-900/60 hover:border-sky-500 hover:shadow-sky-500/15',
      price: 'text-sky-700 dark:text-sky-400',
      catText: 'text-sky-600 dark:text-sky-400',
    };
  }
  if (c.includes('elect') || c.includes('phone') || c.includes('tech') || c.includes('mobile')) {
    return {
      card: 'from-indigo-50/90 to-white dark:from-indigo-950/30 dark:to-[#0F172A] border-indigo-200/80 dark:border-indigo-900/60 hover:border-indigo-500 hover:shadow-indigo-500/15',
      price: 'text-indigo-700 dark:text-indigo-400',
      catText: 'text-indigo-600 dark:text-indigo-400',
    };
  }
  if (c.includes('cloth') || c.includes('apparel') || c.includes('fashion') || c.includes('cosmet')) {
    return {
      card: 'from-rose-50/90 to-white dark:from-rose-950/30 dark:to-[#0F172A] border-rose-200/80 dark:border-rose-900/60 hover:border-rose-500 hover:shadow-rose-500/15',
      price: 'text-rose-700 dark:text-rose-400',
      catText: 'text-rose-600 dark:text-rose-400',
    };
  }
  if (c.includes('hard') || c.includes('tool') || c.includes('paint')) {
    return {
      card: 'from-amber-50/90 to-white dark:from-amber-950/30 dark:to-[#0F172A] border-amber-200/80 dark:border-amber-900/60 hover:border-amber-500 hover:shadow-amber-500/15',
      price: 'text-amber-700 dark:text-amber-400',
      catText: 'text-amber-600 dark:text-amber-400',
    };
  }
  return {
    card: 'from-orange-50/90 to-white dark:from-orange-950/30 dark:to-[#0F172A] border-orange-200/80 dark:border-orange-900/60 hover:border-orange-500 hover:shadow-orange-500/15',
    price: 'text-orange-700 dark:text-orange-400',
    catText: 'text-orange-600 dark:text-orange-400',
  };
}

export function PosPage({ store }: Props) {
  const { lang, t, money, num } = useI18n();
  const isBn = lang === 'bn';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [cart, setCart] = useState<CartItemInput[]>([]);
  const [orderDiscountPct, setOrderDiscountPct] = useState(0);
  const [customerId, setCustomerId] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [autoSendWa, setAutoSendWa] = useState<boolean>(() => {
    try {
      return localStorage.getItem('retailflow_wa_autosend') !== 'false';
    } catch {
      return true;
    }
  });
  const [toast, setToast] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showTickets, setShowTickets] = useState(false);
  const [showDisplay, setShowDisplay] = useState(false);
  const [tenders, setTenders] = useState<Array<{ method: PaymentMethod; amount: string; reference: string }>>([
    { method: 'cash', amount: '', reference: '' },
  ]);
  const [submitting, setSubmitting] = useState(false);
  const [completedSale, setCompletedSale] = useState<Sale | null>(null);
  const [lastSalePhone, setLastSalePhone] = useState('');
  const [lastWaResult, setLastWaResult] = useState<WhatsAppSendResult | null>(null);
  const [lastWaSending, setLastWaSending] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const cartRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const selectedCustomer = useMemo(
    () => store.customers.find((c) => c.id === customerId) || null,
    [store.customers, customerId]
  );

  const normalizedCustomerPhone = useMemo(
    () => normalizeWhatsAppPhone(customerPhone),
    [customerPhone]
  );

  useEffect(() => {
    try {
      localStorage.setItem('retailflow_wa_autosend', String(autoSendWa));
    } catch {
      // Ignore storage failures
    }
  }, [autoSendWa]);

  const categories = useMemo(() => {
    const set = new Set<string>(['All']);
    store.products.forEach((p) => set.add(p.category));
    return Array.from(set);
  }, [store.products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = store.products.filter((p) => {
      if (p.active === false) return false;
      if (categoryFilter !== 'All' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameBn.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.barcode.toLowerCase().includes(q)
      );
    });
    return sortProductsFefo(list);
  }, [store.products, categoryFilter, search]);

  const totals = useMemo(
    () => calculateCartTotals(cart, orderDiscountPct),
    [cart, orderDiscountPct]
  );

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('retailflow_customer_display');
    ch.postMessage({
      businessName: store.tenant?.name || 'RetailFlow BD',
      items: totals.lines,
      subtotal: totals.subtotal,
      discountTotal: totals.discountTotal,
      vatTotal: totals.vatTotal,
      grandTotal: totals.grandTotal,
    });
    return () => ch.close();
  }, [totals, store.tenant?.name]);

  const notify = (kind: 'ok' | 'err', text: string) => {
    setToast({ kind, text });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, 3500);
  };

  const displayName = (p: { name: string; nameBn?: string }) =>
    isBn && p.nameBn ? p.nameBn : p.name;

  const addProductToCart = (product: Product, qtyToAdd = 1, forcedSerial = '') => {
    if (isExpiredDate(product.expiryDate)) {
      notify(
        'err',
        isBn
          ? `মেয়াদোত্তীর্ণ: ${displayName(product)} (${product.expiryDate})`
          : `Blocked: ${product.name} batch ${product.batchNumber || ''} expired (${product.expiryDate}).`
      );
      return;
    }
    const available = roundMoney(product.stockQty - (product.reservedQty || 0));
    if (available <= 0) {
      notify('err', isBn ? `${displayName(product)} স্টকে নেই।` : `${product.name} is out of stock.`);
      return;
    }
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === product.id && (!forcedSerial || i.serialNumber === forcedSerial));
      if (idx >= 0 && !product.trackSerial) {
        const nextQty = roundMoney(prev[idx].qty + qtyToAdd);
        if (nextQty > available) {
          notify(
            'err',
            isBn
              ? `${displayName(product)} মাত্র ${num(available)} ${product.unit} আছে।`
              : `Only ${available} ${product.unit} available for ${product.name}.`
          );
          return prev;
        }
        return prev.map((it, i) => (i === idx ? { ...it, qty: nextQty } : it));
      }
      let serialToUse = forcedSerial;
      if (product.trackSerial && !serialToUse) {
        const taken = new Set(prev.filter((i) => i.productId === product.id).map((i) => i.serialNumber));
        const free = store.serials.find(
          (s) => s.productId === product.id && s.status === 'in_stock' && !taken.has(s.serialNumber)
        );
        if (free) serialToUse = free.serialNumber;
      }
      return [
        ...prev,
        {
          productId: product.id,
          name: product.name,
          nameBn: product.nameBn,
          sku: product.sku,
          unit: product.unit,
          qty: Math.min(qtyToAdd, available),
          unitPrice: product.sellingPrice,
          costPrice: product.costPrice,
          vatRate: product.vatRate,
          vatInclusive: product.vatInclusive,
          itemDiscountPct: 0,
          serialNumber: serialToUse,
          expiryDate: product.expiryDate,
          batchNumber: product.batchNumber,
        },
      ];
    });
  };

  const handleBarcodeSubmit = (raw: string) => {
    const code = raw.trim();
    if (!code) return;
    const weighted = parseWeightedBarcode(code);
    if (weighted.isWeighted && weighted.pluCode) {
      const match = store.products.find(
        (p) => p.sku === weighted.pluCode || p.barcode.includes(weighted.pluCode!)
      );
      if (match) {
        const qty = weighted.weightKg ?? (weighted.embeddedPrice && match.sellingPrice > 0 ? roundMoney(weighted.embeddedPrice / match.sellingPrice) : 1);
        addProductToCart(match, qty);
        setSearch('');
        notify(
          'ok',
          isBn
            ? `যোগ হয়েছে: ${displayName(match)} (${num(qty)} ${match.unit})`
            : `Added weighted ${match.name} (${qty} ${match.unit}).`
        );
        return;
      }
    }
    const exact = store.products.find((p) => p.barcode === code || p.sku.toLowerCase() === code.toLowerCase());
    if (exact) {
      addProductToCart(exact, 1);
      setSearch('');
      return;
    }
    const imeiMatch = store.serials.find((s) => s.serialNumber === code && s.status === 'in_stock');
    if (imeiMatch) {
      const prod = store.products.find((p) => p.id === imeiMatch.productId);
      if (prod) {
        addProductToCart(prod, 1, imeiMatch.serialNumber);
        setSearch('');
        notify('ok', isBn ? `যোগ হয়েছে: ${displayName(prod)}` : `Added ${prod.name} (IMEI: ${imeiMatch.serialNumber})`);
      }
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const modalOpen = showCheckout || showTickets || showDisplay || Boolean(completedSale);
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (!modalOpen && e.key === 'F4' && cart.length > 0) {
        e.preventDefault();
        void handleHoldTicket();
      } else if (!modalOpen && e.key === 'F9' && cart.length > 0) {
        e.preventDefault();
        openCheckoutModal();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const openCheckoutModal = () => {
    if (cart.length === 0) return;
    setTenders([{ method: 'cash', amount: totals.grandTotal.toFixed(2), reference: '' }]);
    setShowCheckout(true);
  };

  const applyQuickCash = (amount: number) => {
    setTenders([{ method: 'cash', amount: amount.toFixed(2), reference: '' }]);
  };

  const handleHoldTicket = async () => {
    if (cart.length === 0) return;
    const label = selectedCustomer
      ? selectedCustomer.name
      : `${isBn ? 'টিকেট' : 'Ticket'} ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    try {
      await store.holdTicket({
        label,
        customerId,
        customerName: selectedCustomer?.name || '',
        items: cart.map((i) => ({
          productId: i.productId,
          name: i.name,
          nameBn: i.nameBn || '',
          sku: i.sku,
          unit: i.unit,
          qty: i.qty,
          unitPrice: i.unitPrice,
          costPrice: i.costPrice,
          vatRate: i.vatRate,
          vatInclusive: i.vatInclusive,
          itemDiscountPct: i.itemDiscountPct,
          serialNumber: i.serialNumber || '',
        })),
        discountPercent: orderDiscountPct,
      });
      setCart([]);
      setOrderDiscountPct(0);
      setCustomerId('');
      notify('ok', isBn ? `হোল্ড করা হয়েছে: "${label}"` : `Held "${label}".`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : isBn ? 'টিকেট হোল্ড করা যায়নি।' : 'Failed to hold ticket.');
    }
  };

  const resumeTicket = async (tk: Ticket) => {
    try {
      await store.deleteTicket(tk.id);
      setCart(tk.items);
      setCustomerId(tk.customerId || '');
      const found = store.customers.find((c) => c.id === tk.customerId);
      setCustomerPhone(found?.phone || '');
      setOrderDiscountPct(tk.discountPercent || 0);
      setShowTickets(false);
      notify('ok', isBn ? `পুনরায় চালু হয়েছে: "${tk.label}"` : `Resumed "${tk.label}".`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : isBn ? 'টিকেট চালু করা যায়নি।' : 'Failed to resume ticket.');
    }
  };

  const paymentValidation = useMemo(() => {
    const clean = tenders
      .map((row) => ({ method: row.method, amount: Number(row.amount) || 0, reference: row.reference }))
      .filter((row) => row.amount > 0);
    return validateSplitPayments(clean, totals.grandTotal, {
      allowCredit: Boolean(selectedCustomer),
      creditLimit: selectedCustomer?.creditLimit || 0,
      currentDue: selectedCustomer?.balanceDue || 0,
    });
  }, [tenders, totals.grandTotal, selectedCustomer]);

  const handleConfirmSale = async () => {
    if (!paymentValidation.valid) {
      notify('err', paymentValidation.error || (isBn ? 'টাকার পরিমাণ যাচাই করুন।' : 'Check tender amounts.'));
      return;
    }
    setSubmitting(true);
    try {
      const cleanPayments = tenders
        .map((row) => ({
          method: row.method,
          amount: roundMoney(Number(row.amount) || 0),
          reference: row.reference.trim(),
        }))
        .filter((row) => row.amount > 0);

      const targetWaPhone = normalizeWhatsAppPhone(customerPhone) || '';
      const saleNote = targetWaPhone ? appendWhatsAppPhoneToNote('', targetWaPhone) : '';

      const sale = await store.completeSale({
        idempotencyKey: generateId('sale'),
        branchId: store.activeBranchId,
        shiftId: store.activeShift?.id || '',
        customerId,
        customerName: selectedCustomer?.name || (isBn ? 'সাধারণ ক্রেতা' : 'Walk-in Customer'),
        items: totals.lines.map((l) => ({
          productId: l.productId,
          name: l.name,
          nameBn: l.nameBn || '',
          sku: l.sku,
          unit: l.unit,
          qty: l.qty,
          unitPrice: l.unitPrice,
          costPrice: l.costPrice,
          vatRate: l.vatRate,
          vatInclusive: l.vatInclusive,
          itemDiscountPct: l.itemDiscountPct,
          lineVat: l.lineVat,
          lineDiscount: l.lineDiscount,
          lineTotal: l.lineTotal,
          serialNumber: l.serialNumber || '',
        })),
        subtotal: totals.subtotal,
        discountTotal: totals.discountTotal,
        vatTotal: totals.vatTotal,
        grandTotal: totals.grandTotal,
        cogsTotal: totals.cogsTotal,
        payments: cleanPayments,
        paidTotal: paymentValidation.paidTotal,
        dueTotal: paymentValidation.dueTotal,
        discountApprovedBy: orderDiscountPct > 10 ? (store.member?.displayName || 'Manager') : '',
        note: saleNote,
      });

      const activeBranch = store.branches.find((b) => b.id === store.activeBranchId);
      setCart([]);
      setOrderDiscountPct(0);
      setCustomerId('');
      setCustomerPhone('');
      setShowCheckout(false);
      setLastSalePhone(targetWaPhone);
      setLastWaResult(null);
      setCompletedSale(sale);

      if (autoSendWa && targetWaPhone && store.isOnline) {
        setLastWaSending(true);
        const receiptText = buildWhatsAppReceiptText({
          sale,
          tenant: store.tenant,
          branch: activeBranch,
          lang,
        });
        const storeName = activeBranch?.receiptHeader || store.tenant?.name || 'RetailFlow BD';
        const caption = isBn
          ? `${storeName} — রসিদ ${sale.invoiceNo} | মোট: ${money(sale.grandTotal)}`
          : `${storeName} — Receipt ${sale.invoiceNo} | Total: ${money(sale.grandTotal)}`;
        void (async () => {
          try {
            const jpgAsset = await generateReceiptJpgBlob({
              sale,
              tenant: store.tenant,
              branch: activeBranch,
              lang,
              paper: '80',
            });
            const waRes = await sendWhatsAppReceiptViaApi({
              phone: targetWaPhone,
              message: receiptText,
              caption,
              imageBase64: jpgAsset.base64,
              invoiceNo: sale.invoiceNo,
            });
            setLastWaResult(waRes);
            if (waRes.ok && waRes.mode === 'sent') {
              notify(
                'ok',
                isBn
                  ? `রসিদ JPG হোয়াটসঅ্যাপে পাঠানো হয়েছে (${formatWhatsAppDisplayPhone(targetWaPhone)})`
                  : `Receipt JPG sent to WhatsApp (${formatWhatsAppDisplayPhone(targetWaPhone)})`
              );
            } else if (waRes.mode === 'not_configured') {
              notify('ok', waRes.note || t('waNotConfigured'));
            } else if (waRes.error) {
              notify('err', waRes.error);
            }
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Failed to generate receipt JPG.';
            setLastWaResult({ ok: false, mode: 'error', to: targetWaPhone, error: msg });
            notify('err', msg);
          } finally {
            setLastWaSending(false);
          }
        })();
      } else {
        setLastWaSending(false);
        notify(
          'ok',
          store.isOnline
            ? isBn
              ? `বিল সম্পন্ন: ${sale.invoiceNo}`
              : `Completed ${sale.invoiceNo}`
            : isBn
            ? `অফলাইনে সংরক্ষিত: ${sale.invoiceNo}`
            : `Saved offline: ${sale.invoiceNo}`
        );
      }
    } catch (err) {
      notify('err', err instanceof Error ? err.message : isBn ? 'বিল সম্পন্ন হয়নি।' : 'Checkout failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
            {t('posTitle')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t('posHint')} ·{' '}
            {store.activeShift
              ? `${t('shiftOpenLabel')} (${money(store.activeShift.expectedCash)})`
              : t('noShiftOpen')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {!store.isOnline && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300 px-3 py-2 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30">
              <WifiOff className="w-3.5 h-3.5" /> {t('offlineMode')}
            </span>
          )}
          {store.offlineQueue.length > 0 && store.isOnline && (
            <button
              type="button"
              onClick={() =>
                void store
                  .syncOfflineQueue()
                  .then((r) =>
                    notify('ok', isBn ? `${num(r.synced)} টি অফলাইন বিল সিঙ্ক হয়েছে।` : `Synced ${r.synced} offline sales.`)
                  )
                  .catch((err) =>
                    notify('err', err instanceof Error ? err.message : isBn ? 'অফলাইন বিল সিঙ্ক ব্যর্থ হয়েছে।' : 'Failed to sync offline sales.')
                  )
              }
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-xl border border-orange-400 text-orange-600 dark:text-orange-400 bg-orange-50 dark:bg-orange-950/30 active:scale-95"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              {isBn ? `সিঙ্ক (${num(store.offlineQueue.length)})` : `Sync ${store.offlineQueue.length} queued`}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowDisplay(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-indigo-200 dark:border-indigo-800 bg-indigo-50/70 dark:bg-indigo-950/30 text-indigo-700 dark:text-indigo-300 hover:border-indigo-400 active:scale-95"
          >
            <Monitor className="w-3.5 h-3.5" />
            {t('customerDisplay')}
          </button>
          <button
            type="button"
            onClick={() => setShowTickets(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50/70 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 hover:border-amber-400 active:scale-95"
          >
            <PlayCircle className="w-3.5 h-3.5" />
            {t('openTickets')} ({num(store.tickets.length)})
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`px-4 py-3 rounded-xl text-sm font-semibold border shadow-sm animate-page-enter ${
            toast.kind === 'ok'
              ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-emerald-200'
              : 'border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-200'
          }`}
        >
          {toast.text}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Product Catalog Grid */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleBarcodeSubmit(search);
                }
              }}
              placeholder={t('posSearchPlaceholder')}
              aria-label={isBn ? 'পণ্য খুঁজুন বা বারকোড স্ক্যান করুন' : 'Search products or scan barcode'}
              className="w-full pl-10 pr-4 py-3 text-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#0F172A]/95 shadow-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/35 focus:border-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl whitespace-nowrap shrink-0 active:scale-95 ${
                  categoryFilter === cat
                    ? 'bg-gradient-to-r from-[#FF6B1A] to-amber-500 text-white shadow-md shadow-orange-500/25'
                    : 'bg-white/90 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-orange-300'
                }`}
              >
                {cat === 'All' ? t('all') : cat}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredProducts.map((p) => {
              const expired = isExpiredDate(p.expiryDate);
              const avail = roundMoney(p.stockQty - (p.reservedQty || 0));
              const theme = categoryTheme(p.category);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductToCart(p, 1)}
                  className={`text-left p-4 rounded-2xl border bg-gradient-to-br flex flex-col justify-between min-h-[126px] rf-card-hover hover:shadow-lg ${
                    expired
                      ? 'from-rose-50 to-white dark:from-rose-950/30 dark:to-[#0F172A] border-rose-300 dark:border-rose-900 opacity-75'
                      : theme.card
                  }`}
                >
                  <div>
                    <div className={`text-[11px] font-semibold truncate ${expired ? 'text-rose-600' : theme.catText}`}>
                      {p.category} · {p.sku}
                    </div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white mt-1 line-clamp-2 leading-snug">
                      {displayName(p)}
                    </div>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 mt-3 pt-2.5 border-t border-slate-200/60 dark:border-slate-800/80">
                    <span className={`font-mono tabular-nums text-sm font-extrabold ${expired ? 'text-rose-600' : theme.price}`}>
                      {money(p.sellingPrice)}
                    </span>
                    <span
                      className={`font-mono tabular-nums text-[11px] ${
                        expired
                          ? 'text-rose-600 font-bold'
                          : avail <= p.reorderPoint
                          ? 'text-amber-600 font-bold'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {expired ? t('expired') : `${num(avail)} ${p.unit}`}
                    </span>
                  </div>
                </button>
              );
            })}
            {filteredProducts.length === 0 && (
              <div className="col-span-full py-12 px-4 text-center text-sm text-slate-500 dark:text-slate-400 border-2 border-dashed border-slate-300 dark:border-slate-700 rounded-2xl bg-white/80 dark:bg-[#0F172A]/80">
                {t('noMatchingProducts')}
              </div>
            )}
          </div>
        </div>

        {/* Cart & Checkout Column */}
        <div
          ref={cartRef}
          className="lg:col-span-5 xl:col-span-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-[#0F172A]/95 shadow-lg shadow-slate-200/50 dark:shadow-black/30 flex flex-col lg:sticky lg:top-20"
        >
          <div className="p-4 border-b border-slate-200/70 dark:border-slate-800/70 bg-gradient-to-r from-emerald-50/80 via-teal-50/50 to-white dark:from-emerald-950/30 dark:via-teal-950/15 dark:to-transparent rounded-t-2xl space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-emerald-500 to-teal-500 text-white flex items-center justify-center shadow-sm">
                  <ShoppingBag className="w-3.5 h-3.5" />
                </span>
                {t('currentBill')} ({num(cart.length)})
              </h2>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCart([])}
                  className="text-xs font-semibold text-rose-500 hover:text-rose-700"
                >
                  {t('clear')}
                </button>
              )}
            </div>
            <select
              value={customerId}
              onChange={(e) => {
                const nextId = e.target.value;
                setCustomerId(nextId);
                const found = store.customers.find((c) => c.id === nextId);
                setCustomerPhone(found?.phone || '');
              }}
              aria-label={isBn ? 'ক্রেতা নির্বাচন করুন' : 'Select customer'}
              className="w-full px-3 py-2.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
            >
              <option value="">{t('walkIn')}</option>
              {store.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} · {c.phone} ({t('due')}: {money(c.balanceDue)})
                </option>
              ))}
            </select>
            <div className="space-y-1.5">
              <div className="relative">
                <MessageCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder={t('waPhonePlaceholder')}
                  aria-label={t('waPhoneLabel')}
                  className="w-full pl-8 pr-3 py-2 text-xs font-mono rounded-xl border border-emerald-200/80 dark:border-emerald-800/70 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
                />
              </div>
              <label className="flex items-center gap-2 text-[11px] text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSendWa}
                  onChange={(e) => setAutoSendWa(e.target.checked)}
                  className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>{t('waAutoSend')}</span>
              </label>
              {customerPhone.trim().length > 0 && !normalizedCustomerPhone && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{t('waInvalidPhone')}</p>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[340px] overflow-y-auto">
            {cart.map((item, idx) => (
              <div key={`${item.productId}_${idx}`} className="p-3.5 space-y-2.5 hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                      {displayName(item)}
                    </div>
                    <div className="text-[11px] text-slate-500 font-mono">
                      {money(item.unitPrice)}/{item.unit}
                      {item.vatRate > 0 ? ` · ${t('vat')} ${num(item.vatRate)}%` : ''}
                      {item.serialNumber ? ` · IMEI ${item.serialNumber}` : ''}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCart((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30 rounded-lg"
                    aria-label={isBn ? 'পণ্য বাদ দিন' : 'Remove item'}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCart((prev) =>
                          prev
                            .map((it, i) => (i === idx ? { ...it, qty: roundMoney(it.qty - 1) } : it))
                            .filter((it) => it.qty > 0)
                        )
                      }
                      className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:text-rose-500 active:scale-90"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={item.qty}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        if (!(val > 0) || !Number.isFinite(val)) return;
                        const prod = store.products.find((p) => p.id === item.productId);
                        if (prod) {
                          const totalAvail = roundMoney(prod.stockQty - (prod.reservedQty || 0));
                          const otherQty = roundMoney(cart.reduce((s, it, i) => (i !== idx && it.productId === item.productId ? s + it.qty : s), 0));
                          const maxForLine = roundMoney(Math.max(0, totalAvail - otherQty));
                          if (val > maxForLine) {
                            notify('err', isBn ? `সর্বোচ্চ মজুদ আছে ${num(maxForLine)} ${item.unit}` : `Max available stock is ${maxForLine} ${item.unit}.`);
                            setCart((prev) => prev.map((it, i) => (i === idx ? { ...it, qty: maxForLine || it.qty } : it)));
                            return;
                          }
                        }
                        setCart((prev) => prev.map((it, i) => (i === idx ? { ...it, qty: val } : it)));
                      }}
                      aria-label={isBn ? `${displayName(item)} এর পরিমাণ` : `Quantity for ${item.name}`}
                      title={isBn ? 'পণ্যের পরিমাণ' : 'Item quantity'}
                      className="w-14 text-center text-xs font-mono font-bold tabular-nums py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const prod = store.products.find((p) => p.id === item.productId);
                        if (prod) {
                          const totalAvail = roundMoney(prod.stockQty - (prod.reservedQty || 0));
                          const usedQty = roundMoney(cart.reduce((s, it) => (it.productId === item.productId ? s + it.qty : s), 0));
                          if (usedQty + 1 > totalAvail) {
                            notify('err', isBn ? `আর স্টক নেই (মোট ${num(totalAvail)} ${item.unit})` : `Only ${totalAvail} ${item.unit} available in stock.`);
                            return;
                          }
                        }
                        setCart((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, qty: roundMoney(it.qty + 1) } : it))
                        );
                      }}
                      className="w-8 h-8 flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-500 hover:text-emerald-600 active:scale-90"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={item.itemDiscountPct}
                      onChange={(e) => {
                        const val = Math.max(0, Math.min(100, Number(e.target.value) || 0));
                        setCart((prev) => prev.map((it, i) => (i === idx ? { ...it, itemDiscountPct: val } : it)));
                      }}
                      aria-label={isBn ? `${displayName(item)} এর ছাড় শতাংশ` : `Discount percent for ${item.name}`}
                      className="w-12 text-right text-[11px] font-mono py-1.5 px-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
                      title={isBn ? 'এই পণ্যে ছাড় (%)' : 'Item discount (%)'}
                    />
                    <span className="text-[11px] text-slate-400">%</span>
                    <span className="font-mono tabular-nums text-sm font-bold text-emerald-700 dark:text-emerald-400 min-w-[68px] text-right">
                      {money(totals.lines[idx]?.lineTotal ?? 0)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
            {cart.length === 0 && (
              <div className="p-10 text-center text-sm text-slate-400">
                {t('emptyCart')}
              </div>
            )}
          </div>

          <div className="p-4 border-t border-slate-200/70 dark:border-slate-800/70 space-y-2.5 text-sm">
            <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
              <span>{t('orderDiscountPct')}</span>
              <input
                type="number"
                min="0"
                max="100"
                value={orderDiscountPct}
                onChange={(e) => setOrderDiscountPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))}
                aria-label={t('orderDiscountPct')}
                placeholder="0"
                className="w-16 text-right font-mono text-xs px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent"
              />
            </div>
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{t('subtotal')}</span>
              <span className="font-mono tabular-nums">{money(totals.subtotal, true)}</span>
            </div>
            {totals.discountTotal > 0 && (
              <div className="flex justify-between text-rose-600 dark:text-rose-400">
                <span>{t('discountsLabel')}</span>
                <span className="font-mono tabular-nums">-{money(totals.discountTotal, true)}</span>
              </div>
            )}
            <div className="flex justify-between text-slate-600 dark:text-slate-400">
              <span>{t('vat')}</span>
              <span className="font-mono tabular-nums">{money(totals.vatTotal, true)}</span>
            </div>
            <div className="flex justify-between text-lg font-extrabold text-slate-900 dark:text-white pt-2.5 border-t border-slate-200 dark:border-slate-800">
              <span>{t('total')}</span>
              <span className="font-mono tabular-nums text-[#FF6B1A]">{money(totals.grandTotal, true)}</span>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => void handleHoldTicket()}
                className="col-span-1 flex items-center justify-center gap-1.5 py-3 px-2 text-xs font-semibold rounded-xl border border-amber-300 dark:border-amber-700 text-amber-700 dark:text-amber-300 disabled:opacity-40 hover:bg-amber-50 dark:hover:bg-amber-950/30 active:scale-95"
              >
                <PauseCircle className="w-3.5 h-3.5" />
                {t('holdBtn')}
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={openCheckoutModal}
                className="rf-btn-shine col-span-2 py-3 px-4 text-sm font-bold rounded-xl bg-gradient-to-r from-[#FF6B1A] via-orange-500 to-amber-500 hover:brightness-105 disabled:opacity-40 text-white shadow-lg shadow-orange-500/30 active:scale-[0.98]"
              >
                {t('chargeBtn')}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Responsive Mobile Floating Checkout Bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-[4.5rem] inset-x-3 z-20 animate-page-enter">
          <div className="p-2.5 pl-4 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-800 dark:from-[#FF6B1A] dark:to-amber-500 text-white shadow-xl flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => cartRef.current?.scrollIntoView({ behavior: 'smooth' })}
              className="text-left min-w-0"
            >
              <div className="text-[11px] text-white/80">
                {num(cart.length)} {isBn ? 'টি পণ্য' : 'items'}
              </div>
              <div className="font-mono font-bold text-base tabular-nums truncate">
                {money(totals.grandTotal, true)}
              </div>
            </button>
            <button
              type="button"
              onClick={openCheckoutModal}
              className="px-5 py-2.5 rounded-xl bg-[#FF6B1A] dark:bg-white text-white dark:text-[#E8590C] font-bold text-xs shadow-md active:scale-95 shrink-0"
            >
              {t('chargeBtn')}
            </button>
          </div>
        </div>
      )}

      {/* Split / Partial / Credit Payment Modal */}
      {showCheckout && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-4 animate-modal-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold">{t('splitPayTitle')}</h2>
              <button type="button" onClick={() => setShowCheckout(false)} className="p-1.5 text-slate-500 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-between items-baseline p-4 rounded-2xl bg-gradient-to-r from-orange-50 to-amber-50 dark:from-orange-950/40 dark:to-amber-950/30 border border-orange-200/70 dark:border-orange-900/50">
              <span className="text-xs font-semibold text-orange-700 dark:text-orange-300">{t('grandTotal')}</span>
              <span className="font-mono tabular-nums text-2xl font-extrabold text-[#FF6B1A]">{money(totals.grandTotal, true)}</span>
            </div>

            {/* Quick Cash Buttons */}
            <div className="grid grid-cols-4 gap-2">
              <button
                type="button"
                onClick={() => applyQuickCash(totals.grandTotal)}
                className="py-2 text-xs font-bold rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 active:scale-95"
              >
                {t('exactAmount')}
              </button>
              {[500, 1000, 2000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => applyQuickCash(amt)}
                  className="py-2 text-xs font-mono font-bold rounded-xl border border-slate-200 dark:border-slate-700 hover:border-orange-400 hover:text-orange-600 active:scale-95"
                >
                  {money(amt)}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="grid grid-cols-12 gap-2 px-1 text-[11px] font-medium text-slate-500">
                <span className="col-span-4">{isBn ? 'পরিশোধের মাধ্যম' : 'Method'}</span>
                <span className="col-span-4">{isBn ? 'টাকার পরিমাণ (৳)' : 'Amount (৳)'}</span>
                <span className="col-span-4">{isBn ? 'লেনদেন নং (TrxID)' : 'TrxID (optional)'}</span>
              </div>
              {tenders.map((row, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <select
                    value={row.method}
                    aria-label={isBn ? 'পরিশোধের মাধ্যম' : 'Payment method'}
                    onChange={(e) =>
                      setTenders((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, method: e.target.value as PaymentMethod } : item))
                      )
                    }
                    className="col-span-4 px-2.5 py-2.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  >
                    {TENDER_METHODS.map((m) => (
                      <option key={m.id} value={m.id}>{isBn ? m.bn : m.en}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    aria-label={isBn ? 'টাকার পরিমাণ' : 'Payment amount'}
                    placeholder={isBn ? 'টাকা' : 'Amount'}
                    value={row.amount}
                    onChange={(e) =>
                      setTenders((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, amount: e.target.value } : item))
                      )
                    }
                    className="col-span-4 px-2.5 py-2.5 text-xs font-mono tabular-nums rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <input
                    type="text"
                    aria-label={isBn ? 'লেনদেন নং (TrxID)' : 'Transaction ID'}
                    placeholder={isBn ? 'TrxID' : 'TrxID'}
                    value={row.reference}
                    onChange={(e) =>
                      setTenders((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, reference: e.target.value } : item))
                      )
                    }
                    className="col-span-3 px-2 py-2.5 text-xs font-mono rounded-xl border border-slate-300 dark:border-slate-700 bg-transparent"
                  />
                  <button
                    type="button"
                    aria-label={isBn ? 'সারিটি বাদ দিন' : 'Remove payment row'}
                    onClick={() => setTenders((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev))}
                    className="col-span-1 text-slate-400 hover:text-rose-500 flex justify-center"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setTenders((prev) => [...prev, { method: 'bkash', amount: '', reference: '' }])}
                className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline pt-1"
              >
                {t('addPaymentMethod')}
              </button>
            </div>

            <div className="p-3 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/25 space-y-1.5">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300">
                <MessageCircle className="w-3.5 h-3.5" />
                {t('waPhoneLabel')}
              </label>
              <input
                type="tel"
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder={t('waPhonePlaceholder')}
                className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
              <label className="flex items-center gap-2 text-[11px] text-emerald-800 dark:text-emerald-200 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={autoSendWa}
                  onChange={(e) => setAutoSendWa(e.target.checked)}
                  className="rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
                />
                <span>{t('waAutoSend')}</span>
              </label>
              {customerPhone.trim().length > 0 && !normalizedCustomerPhone && (
                <p className="text-[11px] text-rose-600 dark:text-rose-400">{t('waInvalidPhone')}</p>
              )}
            </div>

            <div className="space-y-1.5 text-xs border-t border-slate-200 dark:border-slate-800 pt-3">
              <div className="flex justify-between">
                <span className="text-slate-500">{t('paid')}</span>
                <span className="font-mono tabular-nums font-semibold">{money(paymentValidation.paidTotal, true)}</span>
              </div>
              {paymentValidation.dueTotal > 0 && (
                <div className="flex justify-between text-amber-600 dark:text-amber-400 font-bold">
                  <span>{t('postedToBaki')}</span>
                  <span className="font-mono tabular-nums">{money(paymentValidation.dueTotal, true)}</span>
                </div>
              )}
              {paymentValidation.changeDue > 0 && (
                <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-bold">
                  <span>{t('changeDue')}</span>
                  <span className="font-mono tabular-nums">{money(paymentValidation.changeDue, true)}</span>
                </div>
              )}
              {!paymentValidation.valid && (
                <div className="text-rose-600 dark:text-rose-400 pt-1">{paymentValidation.error}</div>
              )}
            </div>

            <div className="flex gap-2 justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowCheckout(false)}
                className="px-4 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                disabled={submitting || !paymentValidation.valid}
                onClick={() => void handleConfirmSale()}
                className="rf-btn-shine px-5 py-2.5 text-xs font-bold rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:brightness-105 disabled:opacity-50 text-white shadow-lg shadow-emerald-500/25 active:scale-95"
              >
                {submitting ? t('processing') : t('completeAndPrint')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Open / Suspended Tickets Modal */}
      {showTickets && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4">
          <div className="bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-3xl shadow-2xl w-full max-w-md p-6 space-y-3 animate-modal-in">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">{t('heldTicketsTitle')}</h2>
              <button type="button" onClick={() => setShowTickets(false)} className="p-1.5 text-slate-500 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto">
              {store.tickets.map((tk) => (
                <div key={tk.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-semibold">{tk.label}</div>
                    <div className="text-xs text-slate-500">
                      {num(tk.items.length)} {isBn ? 'টি পণ্য' : 'items'}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void resumeTicket(tk)}
                      className="px-3.5 py-1.5 text-xs font-bold bg-gradient-to-r from-[#FF6B1A] to-amber-500 text-white rounded-xl shadow-sm active:scale-95"
                    >
                      {t('resume')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void store.deleteTicket(tk.id).catch((err) =>
                          notify('err', err instanceof Error ? err.message : isBn ? 'টিকেট মুছে ফেলা যায়নি।' : 'Failed to delete ticket.')
                        )
                      }
                      className="p-1.5 text-slate-400 hover:text-rose-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
              {store.tickets.length === 0 && (
                <div className="py-8 text-center text-sm text-slate-500">{t('noHeldTickets')}</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Customer-Facing Display Preview Modal */}
      {showDisplay && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-6">
          <div className="rf-hero-mesh dark bg-[#0F172A] text-white border border-slate-700/80 rounded-3xl shadow-2xl w-full max-w-2xl p-8 space-y-6 animate-modal-in">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs text-amber-300 font-semibold">{t('customerDisplay')}</div>
                <div className="font-display text-2xl font-extrabold mt-0.5">{store.tenant?.name}</div>
              </div>
              <button
                type="button"
                onClick={() => setShowDisplay(false)}
                className="px-4 py-2 text-xs font-semibold border border-white/20 bg-white/10 rounded-xl hover:bg-white/20"
              >
                {t('close')}
              </button>
            </div>
            <div className="divide-y divide-white/10 max-h-64 overflow-y-auto">
              {totals.lines.map((l, i) => (
                <div key={i} className="py-2.5 flex justify-between text-sm">
                  <span>
                    {displayName(l)} <span className="text-slate-300">× {num(l.qty)}</span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold">{money(l.lineTotal, true)}</span>
                </div>
              ))}
              {totals.lines.length === 0 && (
                <div className="py-10 text-center text-slate-300">{t('welcomeDisplay')}</div>
              )}
            </div>
            <div className="border-t border-white/15 pt-4 flex items-end justify-between">
              <div className="text-xs text-slate-300 space-y-0.5">
                <div>{t('vat')}: {money(totals.vatTotal, true)}</div>
                <div>{t('discount')}: {money(totals.discountTotal, true)}</div>
              </div>
              <div className="text-right">
                <div className="text-xs text-amber-300">{t('amountPayable')}</div>
                <div className="font-mono tabular-nums text-4xl font-extrabold bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400 bg-clip-text text-transparent">
                  {money(totals.grandTotal, true)}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {completedSale && (
        <ReceiptModal
          sale={completedSale}
          tenant={store.tenant}
          branch={store.branches.find((b) => b.id === store.activeBranchId)}
          customerPhone={lastSalePhone}
          initialWaResult={lastWaResult}
          initialWaSending={lastWaSending}
          onClose={() => {
            setCompletedSale(null);
            setLastWaResult(null);
            setLastWaSending(false);
          }}
        />
      )}
    </div>
  );
}
