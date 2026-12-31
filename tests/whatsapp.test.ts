import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendWhatsAppPhoneToNote,
  buildWhatsAppReceiptText,
  buildWhatsAppUrl,
  extractWhatsAppPhoneFromNote,
  formatWhatsAppDisplayPhone,
  normalizeWhatsAppPhone,
} from '../src/lib/whatsapp';
import { getReceiptFileName } from '../src/lib/receiptImage';
import { Sale } from '../src/types/retail';

test('normalizeWhatsAppPhone handles Bangladesh local, Bangla digits, and international formats', () => {
  assert.equal(normalizeWhatsAppPhone('01712345678'), '8801712345678');
  assert.equal(normalizeWhatsAppPhone('+880 1712-345678'), '8801712345678');
  assert.equal(normalizeWhatsAppPhone('০১৭১২৩৪৫৬৭৮'), '8801712345678');
  assert.equal(normalizeWhatsAppPhone('008801811223344'), '8801811223344');
  assert.equal(normalizeWhatsAppPhone('1911223344'), '8801911223344');
  assert.equal(normalizeWhatsAppPhone('+1 415 555 2671'), '14155552671');
  assert.equal(normalizeWhatsAppPhone('12345'), null);
  assert.equal(normalizeWhatsAppPhone(''), null);
  assert.equal(formatWhatsAppDisplayPhone('8801712345678'), '+880 1712-345678');
});

test('appendWhatsAppPhoneToNote and extractWhatsAppPhoneFromNote round-trip cleanly', () => {
  const note1 = appendWhatsAppPhoneToNote('', '8801712345678');
  assert.equal(note1, 'WA: 8801712345678');
  assert.equal(extractWhatsAppPhoneFromNote(note1), '8801712345678');

  const note2 = appendWhatsAppPhoneToNote('Urgent delivery', '8801812345678');
  assert.equal(note2, 'Urgent delivery | WA: 8801812345678');
  assert.equal(extractWhatsAppPhoneFromNote(note2), '8801812345678');

  const replaced = appendWhatsAppPhoneToNote(note2, '8801912345678');
  assert.equal(replaced, 'Urgent delivery | WA: 8801912345678');
});

test('buildWhatsAppReceiptText and buildWhatsAppUrl format bilingual receipts safely', () => {
  const sale: Sale = {
    id: 'sale_1',
    invoiceNo: 'INV-1001',
    idempotencyKey: 'sale_1',
    branchId: 'br_1',
    shiftId: 'shf_1',
    cashierUid: 'u1',
    cashierName: 'Rahim',
    customerId: '',
    customerName: 'Karim',
    items: [
      {
        productId: 'p1',
        name: 'Miniket Rice',
        nameBn: 'মিনিকেট চাল',
        sku: 'RICE-1',
        unit: 'kg',
        qty: 2,
        unitPrice: 75,
        costPrice: 60,
        vatRate: 0,
        vatInclusive: false,
        itemDiscountPct: 0,
        lineVat: 0,
        lineDiscount: 0,
        lineTotal: 150,
        serialNumber: '',
      },
    ],
    subtotal: 150,
    discountTotal: 0,
    vatTotal: 0,
    grandTotal: 150,
    cogsTotal: 120,
    payments: [{ method: 'cash', amount: 150, reference: '' }],
    paidTotal: 150,
    dueTotal: 0,
    status: 'completed',
    discountApprovedBy: '',
    note: '',
    createdAt: '2026-12-31T00:00:00.000Z',
  };

  const en = buildWhatsAppReceiptText({ sale, tenant: null, lang: 'en' });
  assert.ok(en.includes('INV-1001'));
  assert.ok(en.includes('Miniket Rice'));
  assert.ok(en.includes('150.00'));

  const bn = buildWhatsAppReceiptText({ sale, tenant: null, lang: 'bn' });
  assert.ok(bn.includes('মিনিকেট চাল'));
  assert.ok(bn.includes('১৫০.০০'));

  const url = buildWhatsAppUrl('8801712345678', en);
  assert.ok(url.startsWith('https://wa.me/8801712345678?text='));
  assert.equal(buildWhatsAppUrl('bad', en), '');
});

test('getReceiptFileName sanitizes invoice numbers into safe .jpg filenames', () => {
  assert.equal(getReceiptFileName('INV-1001'), 'Receipt-INV-1001.jpg');
  assert.equal(getReceiptFileName('INV/2026 #01'), 'Receipt-INV_2026__01.jpg');
  assert.equal(getReceiptFileName(''), 'Receipt-receipt.jpg');
});

