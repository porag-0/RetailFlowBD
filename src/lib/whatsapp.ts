import { Branch, Sale, Tenant } from '../types/retail';
import { formatBDT, toBanglaDigits } from './retailEngine';
import { auth, formatTimestamp } from './firebase';

const BN_TO_EN_DIGITS: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

export function toAsciiDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BN_TO_EN_DIGITS[ch] ?? ch);
}

/**
 * Normalizes a customer phone number into digits-only E.164 format for WhatsApp.
 * Supports Bangladesh local numbers (01XXXXXXXXX, 1XXXXXXXXX, 8801XXXXXXXXX, +8801XXXXXXXXX)
 * as well as Bangla digits (০১৭...) and general international numbers (8-15 digits).
 */
export function normalizeWhatsAppPhone(raw: string): string | null {
  if (!raw) return null;
  const ascii = toAsciiDigits(raw).trim();
  const digits = ascii.replace(/\D/g, '');
  if (!digits) return null;

  // Strip leading 00 international exit prefix
  let normalized = digits.startsWith('00') ? digits.slice(2) : digits;

  // Bangladesh local mobile: 01XXXXXXXXX (11 digits)
  if (/^01[3-9]\d{8}$/.test(normalized)) {
    return `88${normalized}`;
  }
  // Bangladesh mobile missing leading 0: 1XXXXXXXXX (10 digits)
  if (/^1[3-9]\d{8}$/.test(normalized)) {
    return `880${normalized}`;
  }
  // Already BD E.164: 8801XXXXXXXXX (13 digits)
  if (/^8801[3-9]\d{8}$/.test(normalized)) {
    return normalized;
  }
  // General international E.164 digits (8 to 15 digits, cannot start with 0)
  if (!normalized.startsWith('0') && normalized.length >= 8 && normalized.length <= 15) {
    return normalized;
  }
  return null;
}

export function formatWhatsAppDisplayPhone(digits: string): string {
  if (/^8801[3-9]\d{8}$/.test(digits)) {
    return `+880 ${digits.slice(3, 7)}-${digits.slice(7)}`;
  }
  return `+${digits}`;
}

export function extractWhatsAppPhoneFromNote(note?: string): string {
  if (!note) return '';
  const match = note.match(/WA:\s*(\+?\d{8,15})/i);
  if (!match) return '';
  return normalizeWhatsAppPhone(match[1]) || '';
}

export function appendWhatsAppPhoneToNote(note: string | undefined, phoneDigits: string): string {
  const cleanBase = (note || '').replace(/\s*\|?\s*WA:\s*\+?\d{8,15}/gi, '').trim();
  const tag = `WA: ${phoneDigits}`;
  if (!cleanBase) return tag;
  return `${cleanBase} | ${tag}`.slice(0, 240);
}

export function buildWhatsAppReceiptText(params: {
  sale: Sale;
  tenant: Tenant | null;
  branch?: Branch;
  lang: 'en' | 'bn';
}): string {
  const { sale, tenant, branch, lang } = params;
  const isBn = lang === 'bn';
  const fmt = (n: number) => (isBn ? `৳${toBanglaDigits(n.toFixed(2))}` : formatBDT(n, true));
  const num = (v: string | number) => (isBn ? toBanglaDigits(v) : String(v));

  const storeName = branch?.receiptHeader || tenant?.name || 'RetailFlow BD';
  const address = branch?.address || tenant?.address || '';
  const lines: string[] = [];

  lines.push(`*${storeName}*`);
  if (address) lines.push(address);
  if (tenant?.phone) lines.push(`${isBn ? 'ফোন' : 'Tel'}: ${tenant.phone}`);
  if (tenant?.binNumber) lines.push(`BIN: ${tenant.binNumber}`);
  lines.push('------------------------');
  lines.push(`${isBn ? 'ইনভয়েস' : 'Invoice'}: *${sale.invoiceNo}*`);
  lines.push(`${isBn ? 'তারিখ' : 'Date'}: ${formatTimestamp(sale.createdAt)}`);
  lines.push(`${isBn ? 'ক্রেতা' : 'Customer'}: ${sale.customerName || (isBn ? 'সাধারণ ক্রেতা' : 'Walk-in')}`);
  lines.push('------------------------');

  for (const item of sale.items) {
    const label = isBn && item.nameBn ? item.nameBn : item.name;
    lines.push(`${label}`);
    lines.push(`  ${num(item.qty)} ${item.unit} × ${fmt(item.unitPrice)} = ${fmt(item.lineTotal)}`);
  }

  lines.push('------------------------');
  lines.push(`${isBn ? 'উপ-মোট' : 'Subtotal'}: ${fmt(sale.subtotal)}`);
  if (sale.discountTotal > 0) {
    lines.push(`${isBn ? 'ছাড়' : 'Discount'}: -${fmt(sale.discountTotal)}`);
  }
  if (sale.vatTotal > 0) {
    lines.push(`${isBn ? 'ভ্যাট' : 'VAT'}: ${fmt(sale.vatTotal)}`);
  }
  lines.push(`*${isBn ? 'সর্বমোট' : 'Grand Total'}: ${fmt(sale.grandTotal)}*`);

  if (sale.payments.length > 0) {
    const summary = sale.payments.map((p) => `${p.method.toUpperCase()} ${fmt(p.amount)}`).join(', ');
    lines.push(`${isBn ? 'পরিশোধ' : 'Paid'}: ${summary}`);
  }
  if (sale.dueTotal > 0) {
    lines.push(`${isBn ? 'বাকি (খাতা)' : 'Due (Baki)'}: ${fmt(sale.dueTotal)}`);
  }

  lines.push('------------------------');
  lines.push(branch?.receiptFooter || (isBn ? 'ধন্যবাদ, আবার আসবেন।' : 'Thank you for shopping with us!'));

  return lines.join('\n');
}

export function buildWhatsAppUrl(phoneDigits: string, text: string): string {
  const safeDigits = phoneDigits.replace(/\D/g, '');
  if (safeDigits.length < 8 || safeDigits.length > 15) return '';
  return `https://wa.me/${safeDigits}?text=${encodeURIComponent(text)}`;
}

export type WhatsAppSendResult = {
  ok: boolean;
  mode: 'sent' | 'not_configured' | 'error';
  format?: 'image' | 'text';
  to?: string;
  messageId?: string;
  mediaId?: string;
  note?: string;
  missing?: string[];
  error?: string;
};

export async function fetchWhatsAppStatus(): Promise<{ configured: boolean; missing?: string[] }> {
  try {
    const res = await fetch('/api/integrations/whatsapp/status');
    if (!res.ok) return { configured: false };
    const data = (await res.json()) as { configured?: boolean; missing?: string[] };
    return { configured: Boolean(data.configured), missing: data.missing };
  } catch {
    return { configured: false };
  }
}

export async function sendWhatsAppReceiptViaApi(params: {
  phone: string;
  message: string;
  caption?: string;
  imageBase64?: string;
  invoiceNo?: string;
}): Promise<WhatsAppSendResult> {
  const normalized = normalizeWhatsAppPhone(params.phone);
  if (!normalized) {
    return { ok: false, mode: 'error', error: 'Invalid WhatsApp phone number.' };
  }
  try {
    const idToken = await auth.currentUser?.getIdToken();
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) {
      headers.Authorization = `Bearer ${idToken}`;
    }
    const res = await fetch('/api/integrations/whatsapp/send-receipt', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        to: normalized,
        message: params.message,
        caption: params.caption,
        imageBase64: params.imageBase64,
        invoiceNo: params.invoiceNo,
      }),
    });
    const rawText = await res.text();
    let data: WhatsAppSendResult;
    try {
      data = JSON.parse(rawText) as WhatsAppSendResult;
    } catch {
      return {
        ok: false,
        mode: 'error',
        to: normalized,
        error: `Unexpected server response (${res.status})`,
      };
    }
    if (!res.ok && data.mode !== 'not_configured') {
      return {
        ok: false,
        mode: 'error',
        to: normalized,
        error: data.error || `Request failed (${res.status})`,
      };
    }
    return { ...data, to: data.to || normalized };
  } catch (err) {
    return {
      ok: false,
      mode: 'error',
      to: normalized,
      error: err instanceof Error ? err.message : 'Network error',
    };
  }
}
