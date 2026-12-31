export interface CartItemInput {
  productId: string;
  name: string;
  nameBn?: string;
  sku: string;
  unit: string;
  qty: number;
  unitPrice: number;
  costPrice: number;
  vatRate: number;
  vatInclusive: boolean;
  itemDiscountPct: number;
  serialNumber?: string;
  expiryDate?: string;
  batchNumber?: string;
}

export interface ComputedCartLine extends CartItemInput {
  lineGross: number;
  lineDiscount: number;
  lineNetBeforeTax: number;
  lineVat: number;
  lineTotal: number;
  lineCogs: number;
}

export interface CartTotals {
  lines: ComputedCartLine[];
  subtotal: number;
  itemDiscountTotal: number;
  orderDiscountTotal: number;
  discountTotal: number;
  vatTotal: number;
  grandTotal: number;
  cogsTotal: number;
}

export type PaymentMethod = 'cash' | 'bkash' | 'nagad' | 'rocket' | 'card' | 'bank';

export interface TenderPayment {
  method: PaymentMethod;
  amount: number;
  reference?: string;
}

export interface JournalLine {
  accountCode: string;
  accountName: string;
  debit: number;
  credit: number;
}

/** Integer-paisa rounding (sign-symmetric) to prevent IEEE-754 floating point drift. */
export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  const sign = value < 0 ? -1 : 1;
  return sign * (Math.round((Math.abs(value) + Number.EPSILON) * 100) / 100);
}

/** Aggregates quantities by unique productId so Firestore transactions never overwrite duplicate SKUs. */
export function aggregateQtyByProduct<T extends { productId: string; qty: number }>(
  items: T[]
): Array<{ productId: string; totalQty: number; firstItem: T }> {
  const map = new Map<string, { productId: string; totalQty: number; firstItem: T }>();
  for (const item of items) {
    if (!item.productId) continue;
    const qty = Number.isFinite(item.qty) ? item.qty : 0;
    const existing = map.get(item.productId);
    if (existing) {
      existing.totalQty = roundMoney(existing.totalQty + qty);
    } else {
      map.set(item.productId, { productId: item.productId, totalQty: roundMoney(qty), firstItem: item });
    }
  }
  return Array.from(map.values());
}

/**
 * Parses EAN-13 weighted/price-embedded scale barcodes commonly used in
 * Bangladesh supermarkets (prefix 20-29: 2-digit prefix + 5-digit PLU + 5-digit value + check digit).
 */
export function parseWeightedBarcode(raw: string): {
  isWeighted: boolean;
  pluCode?: string;
  weightKg?: number;
  embeddedPrice?: number;
} {
  const code = raw.trim();
  if (!/^\d{13}$/.test(code)) {
    return { isWeighted: false };
  }
  const prefix = code.slice(0, 2);
  if (prefix !== '20' && prefix !== '21' && prefix !== '22') {
    return { isWeighted: false };
  }
  const pluCode = code.slice(2, 7);
  const rawValue = Number(code.slice(7, 12));
  if (prefix === '20') {
    return {
      isWeighted: true,
      pluCode,
      weightKg: roundMoney(rawValue / 1000),
    };
  }
  return {
    isWeighted: true,
    pluCode,
    embeddedPrice: roundMoney(rawValue / 100),
  };
}

/**
 * Computes line-level discounts, order-level discount, inclusive/exclusive VAT,
 * COGS, and exact payable grand total.
 */
export function calculateCartTotals(
  items: CartItemInput[],
  orderDiscountPct: number
): CartTotals {
  const safeOrderPct = Math.max(0, Math.min(100, Number.isFinite(orderDiscountPct) ? orderDiscountPct : 0));

  let subtotal = 0;
  let itemDiscountTotal = 0;
  let cogsTotal = 0;

  const baseLines = items.map((item) => {
    const qty = Math.max(0, Number.isFinite(item.qty) ? item.qty : 0);
    const unitPrice = Math.max(0, Number.isFinite(item.unitPrice) ? item.unitPrice : 0);
    const costPrice = Math.max(0, Number.isFinite(item.costPrice) ? item.costPrice : 0);
    const itemPct = Math.max(0, Math.min(100, Number.isFinite(item.itemDiscountPct) ? item.itemDiscountPct : 0));

    const gross = roundMoney(qty * unitPrice);
    const lineItemDisc = roundMoney(gross * (itemPct / 100));
    const afterItemDisc = roundMoney(gross - lineItemDisc);
    const lineCogs = roundMoney(qty * costPrice);

    subtotal = roundMoney(subtotal + gross);
    itemDiscountTotal = roundMoney(itemDiscountTotal + lineItemDisc);
    cogsTotal = roundMoney(cogsTotal + lineCogs);

    return { item, gross, lineItemDisc, afterItemDisc, lineCogs };
  });

  const taxableBaseSum = roundMoney(baseLines.reduce((acc, l) => acc + l.afterItemDisc, 0));
  const orderDiscountTotal = roundMoney(taxableBaseSum * (safeOrderPct / 100));

  let allocatedOrderDisc = 0;
  let vatTotal = 0;
  let grandTotal = 0;

  const lines: ComputedCartLine[] = baseLines.map((entry, idx) => {
    const { item, gross, lineItemDisc, afterItemDisc, lineCogs } = entry;
    const isLast = idx === baseLines.length - 1;
    let lineOrderDisc = 0;
    if (orderDiscountTotal > 0 && taxableBaseSum > 0) {
      if (isLast) {
        lineOrderDisc = roundMoney(orderDiscountTotal - allocatedOrderDisc);
      } else {
        lineOrderDisc = roundMoney(orderDiscountTotal * (afterItemDisc / taxableBaseSum));
        allocatedOrderDisc = roundMoney(allocatedOrderDisc + lineOrderDisc);
      }
    }

    const totalLineDisc = roundMoney(lineItemDisc + lineOrderDisc);
    const discountedAmount = roundMoney(Math.max(0, gross - totalLineDisc));
    const vatRate = Math.max(0, Math.min(100, Number.isFinite(item.vatRate) ? item.vatRate : 0));

    let lineNetBeforeTax = discountedAmount;
    let lineVat = 0;
    let lineTotal = discountedAmount;

    if (vatRate > 0) {
      if (item.vatInclusive) {
        lineNetBeforeTax = roundMoney(discountedAmount / (1 + vatRate / 100));
        lineVat = roundMoney(discountedAmount - lineNetBeforeTax);
        lineTotal = discountedAmount;
      } else {
        lineNetBeforeTax = discountedAmount;
        lineVat = roundMoney(discountedAmount * (vatRate / 100));
        lineTotal = roundMoney(discountedAmount + lineVat);
      }
    }

    vatTotal = roundMoney(vatTotal + lineVat);
    grandTotal = roundMoney(grandTotal + lineTotal);

    return {
      ...item,
      lineGross: gross,
      lineDiscount: totalLineDisc,
      lineNetBeforeTax,
      lineVat,
      lineTotal,
      lineCogs,
    };
  });

  return {
    lines,
    subtotal,
    itemDiscountTotal,
    orderDiscountTotal,
    discountTotal: roundMoney(itemDiscountTotal + orderDiscountTotal),
    vatTotal,
    grandTotal,
    cogsTotal,
  };
}

/** Validates split tenders + credit due (Bakir Khata) against grandTotal and credit limit. */
export function validateSplitPayments(
  payments: TenderPayment[],
  grandTotal: number,
  options: { allowCredit: boolean; creditLimit?: number; currentDue?: number }
): {
  valid: boolean;
  paidTotal: number;
  dueTotal: number;
  changeDue: number;
  error?: string;
} {
  if (grandTotal < 0) {
    return { valid: false, paidTotal: 0, dueTotal: 0, changeDue: 0, error: 'Total cannot be negative.' };
  }
  const cleanPaid = roundMoney(
    payments.reduce((sum, p) => sum + Math.max(0, Number.isFinite(p.amount) ? p.amount : 0), 0)
  );
  const diff = roundMoney(grandTotal - cleanPaid);
  if (diff <= 0) {
    return {
      valid: true,
      paidTotal: grandTotal,
      dueTotal: 0,
      changeDue: roundMoney(Math.abs(diff)),
    };
  }
  if (!options.allowCredit) {
    return {
      valid: false,
      paidTotal: cleanPaid,
      dueTotal: diff,
      changeDue: 0,
      error: `Payment is short by ৳${diff.toFixed(2)}. Select a customer for credit (Baki) or add tender.`,
    };
  }
  const nextDue = roundMoney((options.currentDue ?? 0) + diff);
  const limit = options.creditLimit ?? 0;
  if (limit > 0 && nextDue > limit) {
    return {
      valid: false,
      paidTotal: cleanPaid,
      dueTotal: diff,
      changeDue: 0,
      error: `Credit limit exceeded. Limit: ৳${limit.toFixed(2)}, projected due: ৳${nextDue.toFixed(2)}.`,
    };
  }
  return {
    valid: true,
    paidTotal: cleanPaid,
    dueTotal: diff,
    changeDue: 0,
  };
}

export const PAYMENT_ACCOUNT_MAP: Record<PaymentMethod, { code: string; name: string }> = {
  cash: { code: '1010', name: 'Cash in Hand' },
  bkash: { code: '1020', name: 'bKash Merchant Wallet' },
  nagad: { code: '1030', name: 'Nagad Merchant Wallet' },
  rocket: { code: '1040', name: 'Rocket Wallet' },
  bank: { code: '1050', name: 'Bank Operating Account' },
  card: { code: '1055', name: 'Card / POS Settlement' },
};

export function assertBalancedJournal(lines: JournalLine[]): {
  totalDebit: number;
  totalCredit: number;
  lines: JournalLine[];
} {
  const cleaned = lines
    .map((l) => ({
      ...l,
      debit: roundMoney(Math.max(0, l.debit)),
      credit: roundMoney(Math.max(0, l.credit)),
    }))
    .filter((l) => l.debit > 0 || l.credit > 0);

  const totalDebit = roundMoney(cleaned.reduce((s, l) => s + l.debit, 0));
  const totalCredit = roundMoney(cleaned.reduce((s, l) => s + l.credit, 0));

  if (Math.abs(totalDebit - totalCredit) > 0.005) {
    throw new Error(`Unbalanced journal entry: debit=${totalDebit.toFixed(2)}, credit=${totalCredit.toFixed(2)}`);
  }
  return { totalDebit, totalCredit, lines: cleaned };
}

/** Builds balanced double-entry journal for a completed POS sale. */
export function buildSaleJournalLines(params: {
  payments: TenderPayment[];
  grandTotal: number;
  dueTotal: number;
  vatTotal: number;
  cogsTotal: number;
}): { totalDebit: number; totalCredit: number; lines: JournalLine[] } {
  const lines: JournalLine[] = [];
  let remainingToApply = params.grandTotal;

  for (const p of params.payments) {
    if (p.amount <= 0 || remainingToApply <= 0) continue;
    const applied = roundMoney(Math.min(p.amount, remainingToApply));
    remainingToApply = roundMoney(remainingToApply - applied);
    const acc = PAYMENT_ACCOUNT_MAP[p.method];
    lines.push({ accountCode: acc.code, accountName: acc.name, debit: applied, credit: 0 });
  }

  if (params.dueTotal > 0) {
    lines.push({ accountCode: '1100', accountName: 'Accounts Receivable (Bakir Khata)', debit: roundMoney(params.dueTotal), credit: 0 });
  }

  const netRevenue = roundMoney(params.grandTotal - params.vatTotal);
  if (netRevenue > 0) {
    lines.push({ accountCode: '4010', accountName: 'Sales Revenue', debit: 0, credit: netRevenue });
  }
  if (params.vatTotal > 0) {
    lines.push({ accountCode: '2100', accountName: 'VAT Payable', debit: 0, credit: roundMoney(params.vatTotal) });
  }
  if (params.cogsTotal > 0) {
    lines.push({ accountCode: '5010', accountName: 'Cost of Goods Sold', debit: roundMoney(params.cogsTotal), credit: 0 });
    lines.push({ accountCode: '1200', accountName: 'Merchandise Inventory', debit: 0, credit: roundMoney(params.cogsTotal) });
  }

  return assertBalancedJournal(lines);
}

/** Builds balanced reversal journal for a sale return / refund, reversing VAT Payable proportionally when provided. */
export function buildReturnJournalLines(params: {
  refundAmount: number;
  refundMethod: PaymentMethod | 'store_credit';
  restockCogs: number;
  vatReversal?: number;
}): { totalDebit: number; totalCredit: number; lines: JournalLine[] } {
  const creditAcc =
    params.refundMethod === 'store_credit'
      ? { code: '1100', name: 'Accounts Receivable (Bakir Khata)' }
      : PAYMENT_ACCOUNT_MAP[params.refundMethod];

  const safeRefund = roundMoney(Math.max(0, params.refundAmount));
  const safeVat = roundMoney(Math.min(safeRefund, Math.max(0, params.vatReversal ?? 0)));
  const netReturn = roundMoney(safeRefund - safeVat);

  const lines: JournalLine[] = [];
  if (netReturn > 0) {
    lines.push({ accountCode: '4020', accountName: 'Sales Returns & Allowances', debit: netReturn, credit: 0 });
  }
  if (safeVat > 0) {
    lines.push({ accountCode: '2100', accountName: 'VAT Payable', debit: safeVat, credit: 0 });
  }
  lines.push({ accountCode: creditAcc.code, accountName: creditAcc.name, debit: 0, credit: safeRefund });

  if (params.restockCogs > 0) {
    lines.push({ accountCode: '1200', accountName: 'Merchandise Inventory', debit: roundMoney(params.restockCogs), credit: 0 });
    lines.push({ accountCode: '5010', accountName: 'Cost of Goods Sold', debit: 0, credit: roundMoney(params.restockCogs) });
  }
  return assertBalancedJournal(lines);
}

/** Builds balanced journal for customer due collection or supplier payment. */
export function buildDuePaymentJournalLines(params: {
  partyType: 'customer' | 'supplier';
  amount: number;
  method: PaymentMethod;
}): { totalDebit: number; totalCredit: number; lines: JournalLine[] } {
  const cashAcc = PAYMENT_ACCOUNT_MAP[params.method];
  if (params.partyType === 'customer') {
    return assertBalancedJournal([
      { accountCode: cashAcc.code, accountName: cashAcc.name, debit: roundMoney(params.amount), credit: 0 },
      { accountCode: '1100', accountName: 'Accounts Receivable (Bakir Khata)', debit: 0, credit: roundMoney(params.amount) },
    ]);
  }
  return assertBalancedJournal([
    { accountCode: '2010', accountName: 'Accounts Payable (Suppliers)', debit: roundMoney(params.amount), credit: 0 },
    { accountCode: cashAcc.code, accountName: cashAcc.name, debit: 0, credit: roundMoney(params.amount) },
  ]);
}

/** Builds balanced journal for receiving inventory via Purchase Order. */
export function buildPurchaseReceiveJournalLines(params: {
  inventoryValue: number;
  inputVat: number;
}): { totalDebit: number; totalCredit: number; lines: JournalLine[] } {
  const totalPayable = roundMoney(params.inventoryValue + params.inputVat);
  const lines: JournalLine[] = [
    { accountCode: '1200', accountName: 'Merchandise Inventory', debit: roundMoney(params.inventoryValue), credit: 0 },
  ];
  if (params.inputVat > 0) {
    lines.push({ accountCode: '1300', accountName: 'Input VAT Receivable', debit: roundMoney(params.inputVat), credit: 0 });
  }
  lines.push({ accountCode: '2010', accountName: 'Accounts Payable (Suppliers)', debit: 0, credit: totalPayable });
  return assertBalancedJournal(lines);
}

/** Weighted average costing including landed cost allocation. */
export function computeWeightedAverageCost(
  oldQty: number,
  oldCost: number,
  recvQty: number,
  recvUnitCost: number,
  landedCostShare = 0
): number {
  const safeOldQty = Math.max(0, oldQty);
  const safeRecvQty = Math.max(0, recvQty);
  const totalQty = safeOldQty + safeRecvQty;
  if (totalQty <= 0) return roundMoney(recvUnitCost);
  const totalValue = safeOldQty * oldCost + safeRecvQty * recvUnitCost + landedCostShare;
  return roundMoney(totalValue / totalQty);
}

export function isExpiredDate(expiryDate?: string, referenceDate?: Date): boolean {
  if (!expiryDate) return false;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return false;
  const today = referenceDate ? new Date(referenceDate) : new Date();
  today.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  return parsed < today;
}

export function daysUntilExpiry(expiryDate?: string): number | null {
  if (!expiryDate) return null;
  const parsed = new Date(expiryDate);
  if (Number.isNaN(parsed.getTime())) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  parsed.setHours(0, 0, 0, 0);
  return Math.ceil((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function sortProductsFefo<T extends { expiryDate?: string; name: string }>(products: T[]): T[] {
  return [...products].sort((a, b) => {
    if (!a.expiryDate && !b.expiryDate) return a.name.localeCompare(b.name);
    if (!a.expiryDate) return 1;
    if (!b.expiryDate) return -1;
    return a.expiryDate.localeCompare(b.expiryDate);
  });
}

export function computeShiftExpectedCash(params: {
  openingCash: number;
  cashSales: number;
  cashRefunds: number;
  cashIn: number;
  cashOut: number;
}): number {
  return roundMoney(
    params.openingCash + params.cashSales - params.cashRefunds + params.cashIn - params.cashOut
  );
}

export interface TrialBalanceRow {
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
  debit: number;
  credit: number;
}

export const DEFAULT_CHART_OF_ACCOUNTS: Array<{
  code: string;
  name: string;
  type: 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';
}> = [
  { code: '1010', name: 'Cash in Hand', type: 'asset' },
  { code: '1020', name: 'bKash Merchant Wallet', type: 'asset' },
  { code: '1030', name: 'Nagad Merchant Wallet', type: 'asset' },
  { code: '1040', name: 'Rocket Wallet', type: 'asset' },
  { code: '1050', name: 'Bank Operating Account', type: 'asset' },
  { code: '1055', name: 'Card / POS Settlement', type: 'asset' },
  { code: '1100', name: 'Accounts Receivable (Bakir Khata)', type: 'asset' },
  { code: '1200', name: 'Merchandise Inventory', type: 'asset' },
  { code: '1300', name: 'Input VAT Receivable', type: 'asset' },
  { code: '2010', name: 'Accounts Payable (Suppliers)', type: 'liability' },
  { code: '2100', name: 'VAT Payable', type: 'liability' },
  { code: '3010', name: "Owner's Equity", type: 'equity' },
  { code: '4010', name: 'Sales Revenue', type: 'revenue' },
  { code: '4020', name: 'Sales Returns & Allowances', type: 'revenue' },
  { code: '5010', name: 'Cost of Goods Sold', type: 'expense' },
  { code: '5100', name: 'Operating Expenses', type: 'expense' },
  { code: '5200', name: 'Rent & Utilities', type: 'expense' },
  { code: '5300', name: 'Salaries & Commissions', type: 'expense' },
];

export function computeAccountingStatements(
  journals: Array<{ lines: JournalLine[] }>
): {
  trialBalance: TrialBalanceRow[];
  totalDebit: number;
  totalCredit: number;
  difference: number;
  revenue: number;
  returns: number;
  netSales: number;
  cogs: number;
  grossProfit: number;
  operatingExpenses: number;
  netProfit: number;
  totalAssets: number;
  totalLiabilities: number;
  totalEquity: number;
} {
  const balances = new Map<string, { code: string; name: string; type: TrialBalanceRow['type']; net: number }>();

  for (const acc of DEFAULT_CHART_OF_ACCOUNTS) {
    balances.set(acc.code, { code: acc.code, name: acc.name, type: acc.type, net: 0 });
  }

  for (const j of journals) {
    for (const line of j.lines ?? []) {
      const existing = balances.get(line.accountCode) ?? {
        code: line.accountCode,
        name: line.accountName,
        type: inferAccountType(line.accountCode),
        net: 0,
      };
      // Normal debit balance: asset/expense (+Dr -Cr). Normal credit: liability/equity/revenue (-Dr +Cr)
      if (existing.type === 'asset' || existing.type === 'expense') {
        existing.net = roundMoney(existing.net + line.debit - line.credit);
      } else {
        existing.net = roundMoney(existing.net + line.credit - line.debit);
      }
      balances.set(line.accountCode, existing);
    }
  }

  const trialBalance: TrialBalanceRow[] = [];
  let totalDebit = 0;
  let totalCredit = 0;
  let revenue = 0;
  let returns = 0;
  let cogs = 0;
  let operatingExpenses = 0;
  let totalAssets = 0;
  let totalLiabilities = 0;
  let equityBase = 0;

  for (const b of Array.from(balances.values()).sort((a, b) => a.code.localeCompare(b.code))) {
    if (Math.abs(b.net) < 0.005) continue;
    let debit = 0;
    let credit = 0;
    if (b.type === 'asset' || b.type === 'expense') {
      if (b.net >= 0) debit = b.net;
      else credit = Math.abs(b.net);
    } else {
      if (b.net >= 0) credit = b.net;
      else debit = Math.abs(b.net);
    }
    totalDebit = roundMoney(totalDebit + debit);
    totalCredit = roundMoney(totalCredit + credit);
    trialBalance.push({ code: b.code, name: b.name, type: b.type, debit, credit });

    if (b.code === '4010') revenue = roundMoney(revenue + b.net);
    else if (b.code === '4020') returns = roundMoney(returns + Math.abs(b.net));
    else if (b.type === 'revenue') revenue = roundMoney(revenue + b.net);
    else if (b.code === '5010') cogs = roundMoney(cogs + b.net);
    else if (b.type === 'expense') operatingExpenses = roundMoney(operatingExpenses + b.net);
    else if (b.type === 'asset') totalAssets = roundMoney(totalAssets + b.net);
    else if (b.type === 'liability') totalLiabilities = roundMoney(totalLiabilities + b.net);
    else if (b.type === 'equity') equityBase = roundMoney(equityBase + b.net);
  }

  const netSales = roundMoney(revenue - returns);
  const grossProfit = roundMoney(netSales - cogs);
  const netProfit = roundMoney(grossProfit - operatingExpenses);
  const totalEquity = roundMoney(equityBase + netProfit);

  return {
    trialBalance,
    totalDebit,
    totalCredit,
    difference: roundMoney(totalDebit - totalCredit),
    revenue,
    returns,
    netSales,
    cogs,
    grossProfit,
    operatingExpenses,
    netProfit,
    totalAssets,
    totalLiabilities,
    totalEquity,
  };
}

function inferAccountType(code: string): TrialBalanceRow['type'] {
  if (code.startsWith('1')) return 'asset';
  if (code.startsWith('2')) return 'liability';
  if (code.startsWith('3')) return 'equity';
  if (code.startsWith('4')) return 'revenue';
  return 'expense';
}

export function formatBDT(amount: number, showDecimals = false): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `৳${safe.toLocaleString('en-BD', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function toBanglaDigits(input: string | number): string {
  const map: Record<string, string> = {
    '0': '০',
    '1': '১',
    '2': '২',
    '3': '৩',
    '4': '৪',
    '5': '৫',
    '6': '৬',
    '7': '৭',
    '8': '৮',
    '9': '৯',
  };
  return String(input).replace(/[0-9]/g, (d) => map[d] ?? d);
}
