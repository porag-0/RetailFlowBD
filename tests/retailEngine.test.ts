import assert from 'node:assert/strict';
import test from 'node:test';
import {
  roundMoney,
  aggregateQtyByProduct,
  assertBalancedJournal,
  calculateCartTotals,
  validateSplitPayments,
  buildSaleJournalLines,
  buildReturnJournalLines,
  buildDuePaymentJournalLines,
  buildPurchaseReceiveJournalLines,
  computeAccountingStatements,
  computeWeightedAverageCost,
  computeShiftExpectedCash,
  parseWeightedBarcode,
  isExpiredDate,
  sortProductsFefo,
} from '../src/lib/retailEngine';
import { SAMPLE_CUSTOMERS, SAMPLE_PRODUCTS, SAMPLE_SUPPLIERS } from '../src/lib/sampleData';

test('parseWeightedBarcode parses EAN-13 scale weight and embedded price barcodes', () => {
  const weightScan = parseWeightedBarcode('2012345015007');
  assert.equal(weightScan.isWeighted, true);
  assert.equal(weightScan.pluCode, '12345');
  assert.equal(weightScan.weightKg, 1.5);

  const priceScan = parseWeightedBarcode('2100456025009');
  assert.equal(priceScan.isWeighted, true);
  assert.equal(priceScan.embeddedPrice, 25);

  const standard = parseWeightedBarcode('8941234567890');
  assert.equal(standard.isWeighted, false);
});

test('calculateCartTotals handles item discount, order discount, exclusive and inclusive VAT', () => {
  const totals = calculateCartTotals(
    [
      {
        productId: 'p1',
        name: 'Miniket Rice 5kg',
        sku: 'RICE-5',
        unit: 'bag',
        qty: 2,
        unitPrice: 400,
        costPrice: 320,
        vatRate: 5,
        vatInclusive: false,
        itemDiscountPct: 10,
      },
      {
        productId: 'p2',
        name: 'Napa Extra',
        sku: 'MED-01',
        unit: 'strip',
        qty: 1,
        unitPrice: 105,
        costPrice: 80,
        vatRate: 5,
        vatInclusive: true,
        itemDiscountPct: 0,
      },
    ],
    0
  );
  // Line 1: 800 - 10% = 720, +5% VAT = 36 => 756
  // Line 2: 105 inclusive 5% => net 100, VAT 5 => 105
  assert.equal(totals.subtotal, 905);
  assert.equal(totals.discountTotal, 80);
  assert.equal(totals.vatTotal, 41);
  assert.equal(totals.grandTotal, 861);
  assert.equal(totals.cogsTotal, 720);
});

test('validateSplitPayments blocks underpayment without credit and enforces credit limit', () => {
  const failNoCredit = validateSplitPayments(
    [{ method: 'cash', amount: 300 }],
    500,
    { allowCredit: false }
  );
  assert.equal(failNoCredit.valid, false);

  const failLimit = validateSplitPayments(
    [{ method: 'bkash', amount: 200 }],
    1000,
    { allowCredit: true, creditLimit: 1000, currentDue: 400 }
  );
  assert.equal(failLimit.valid, false);

  const okSplit = validateSplitPayments(
    [{ method: 'cash', amount: 300 }, { method: 'bkash', amount: 500 }],
    1000,
    { allowCredit: true, creditLimit: 2000, currentDue: 400 }
  );
  assert.equal(okSplit.valid, true);
  assert.equal(okSplit.paidTotal, 800);
  assert.equal(okSplit.dueTotal, 200);
});

test('double-entry journals remain strictly balanced and Trial Balance diff equals 0', () => {
  const saleJ = buildSaleJournalLines({
    payments: [
      { method: 'cash', amount: 500 },
      { method: 'nagad', amount: 300 },
    ],
    grandTotal: 1050,
    dueTotal: 250,
    vatTotal: 50,
    cogsTotal: 600,
  });
  assert.equal(saleJ.totalDebit, saleJ.totalCredit);

  const recvJ = buildPurchaseReceiveJournalLines({ inventoryValue: 2000, inputVat: 100 });
  assert.equal(recvJ.totalDebit, recvJ.totalCredit);

  const dueJ = buildDuePaymentJournalLines({ partyType: 'customer', amount: 150, method: 'bkash' });
  assert.equal(dueJ.totalDebit, dueJ.totalCredit);

  const retJ = buildReturnJournalLines({ refundAmount: 105, refundMethod: 'cash', restockCogs: 60 });
  assert.equal(retJ.totalDebit, retJ.totalCredit);

  const statements = computeAccountingStatements([saleJ, recvJ, dueJ, retJ]);
  assert.equal(statements.difference, 0);
  assert.equal(statements.revenue, 1000);
  assert.equal(statements.returns, 105);
  assert.equal(statements.cogs, 540);
  assert.equal(statements.grossProfit, 355);
  assert.equal(statements.totalAssets, Number((statements.totalLiabilities + statements.totalEquity).toFixed(2)));
});

test('computeWeightedAverageCost incorporates landed cost share accurately', () => {
  const avg = computeWeightedAverageCost(10, 100, 10, 120, 100);
  // (1000 + 1200 + 100) / 20 = 115
  assert.equal(avg, 115);
});

test('FEFO sorting and expiry blocking work for pharmacy batches', () => {
  const past = isExpiredDate('2024-01-01', new Date('2026-12-31'));
  assert.equal(past, true);
  const future = isExpiredDate('2027-06-01', new Date('2026-12-31'));
  assert.equal(future, false);

  const sorted = sortProductsFefo([
    { name: 'Late', expiryDate: '2028-01-01' },
    { name: 'NoExpiry' },
    { name: 'Soon', expiryDate: '2027-02-01' },
  ]);
  assert.equal(sorted[0].name, 'Soon');
  assert.equal(sorted[1].name, 'Late');
  assert.equal(sorted[2].name, 'NoExpiry');
});

test('computeShiftExpectedCash calculates drawer balance accurately', () => {
  const expected = computeShiftExpectedCash({
    openingCash: 2000,
    cashSales: 5450,
    cashRefunds: 250,
    cashIn: 500,
    cashOut: 700,
  });
  assert.equal(expected, 7000);
});

test('roundMoney rounds positive and negative half-paisa values symmetrically', () => {
  assert.equal(roundMoney(1.005), 1.01);
  assert.equal(roundMoney(-1.005), -1.01);
  assert.equal(roundMoney(Number.NaN), 0);
  assert.equal(roundMoney(Number.POSITIVE_INFINITY), 0);
});

test('aggregateQtyByProduct combines duplicate productId lines cleanly', () => {
  const aggregated = aggregateQtyByProduct([
    { productId: 'p_imei', qty: 1, serialNumber: 'IMEI-1' },
    { productId: 'p_rice', qty: 2.5 },
    { productId: 'p_imei', qty: 1, serialNumber: 'IMEI-2' },
    { productId: 'p_rice', qty: 1.25 },
  ]);
  assert.equal(aggregated.length, 2);
  const imeiEntry = aggregated.find((x) => x.productId === 'p_imei');
  const riceEntry = aggregated.find((x) => x.productId === 'p_rice');
  assert.equal(imeiEntry?.totalQty, 2);
  assert.equal(riceEntry?.totalQty, 3.75);
});

test('buildReturnJournalLines reverses VAT Payable proportionally and balances Trial Balance', () => {
  const saleJ = buildSaleJournalLines({
    payments: [{ method: 'cash', amount: 1050 }],
    grandTotal: 1050,
    dueTotal: 0,
    vatTotal: 50,
    cogsTotal: 600,
  });
  const retJ = buildReturnJournalLines({
    refundAmount: 1050,
    refundMethod: 'cash',
    restockCogs: 600,
    vatReversal: 50,
  });
  assert.equal(retJ.totalDebit, retJ.totalCredit);
  const statements = computeAccountingStatements([saleJ, retJ]);
  assert.equal(statements.difference, 0);
  assert.equal(statements.netSales, 0);
  assert.equal(statements.cogs, 0);
  assert.equal(statements.netProfit, 0);
  const vatRow = statements.trialBalance.find((r) => r.code === '2100');
  assert.equal(vatRow, undefined);
});

test('opening balance computed from sample data reconciles exactly with inventory, AR, and AP', () => {
  const inv = roundMoney(SAMPLE_PRODUCTS.reduce((s, p) => s + p.stockQty * p.costPrice, 0));
  const ar = roundMoney(SAMPLE_CUSTOMERS.reduce((s, c) => s + c.balanceDue, 0));
  const ap = roundMoney(SAMPLE_SUPPLIERS.reduce((s, x) => s + x.balancePayable, 0));
  const eq = roundMoney(inv + ar - ap);
  assert.equal(inv, 142962);
  assert.equal(ar, 3250);
  assert.equal(ap, 12400);
  const jrn = assertBalancedJournal([
    { accountCode: '1200', accountName: 'Merchandise Inventory', debit: inv, credit: 0 },
    { accountCode: '1100', accountName: 'Accounts Receivable (Bakir Khata)', debit: ar, credit: 0 },
    { accountCode: '2010', accountName: 'Accounts Payable (Suppliers)', debit: 0, credit: ap },
    { accountCode: '3010', accountName: "Owner's Equity", debit: 0, credit: eq },
  ]);
  assert.equal(jrn.totalDebit, jrn.totalCredit);
  const stmt = computeAccountingStatements([jrn]);
  assert.equal(stmt.difference, 0);
  assert.equal(stmt.totalAssets, roundMoney(stmt.totalLiabilities + stmt.totalEquity));
});
