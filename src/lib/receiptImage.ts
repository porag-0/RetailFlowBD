import { Branch, Sale, Tenant } from '../types/retail';
import { formatBDT, toBanglaDigits } from './retailEngine';
import { formatTimestamp } from './firebase';

export interface ReceiptImageParams {
  sale: Sale;
  tenant: Tenant | null;
  branch?: Branch;
  lang: 'en' | 'bn';
  paper?: '58' | '80' | 'a4';
}

export interface ReceiptJpgAsset {
  blob: Blob;
  dataUrl: string;
  base64: string;
  fileName: string;
  file: File;
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const safe = (text || '').trim();
  if (!safe) return [];
  const words = safe.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      // Hard-break very long unbroken words (e.g. long serial/IMEI/URL)
      if (ctx.measureText(word).width > maxWidth) {
        let chunk = '';
        for (const ch of word) {
          if (ctx.measureText(chunk + ch).width <= maxWidth) {
            chunk += ch;
          } else {
            if (chunk) lines.push(chunk);
            chunk = ch;
          }
        }
        current = chunk;
      } else {
        current = word;
      }
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function getReceiptFileName(invoiceNo: string): string {
  const safe = (invoiceNo || 'receipt').replace(/[^a-zA-Z0-9_-]/g, '_');
  return `Receipt-${safe}.jpg`;
}

/**
 * Renders the printed RetailFlow BD thermal/A4 receipt directly onto an HTML5 Canvas
 * so it works reliably with Tailwind CSS v4 (no oklch crashes), renders Bangla + English
 * cleanly, and produces a crisp white-background JPEG suitable for WhatsApp delivery.
 */
export async function renderReceiptCanvas(params: ReceiptImageParams): Promise<HTMLCanvasElement> {
  const { sale, tenant, branch, lang, paper = '80' } = params;
  const isBn = lang === 'bn';
  const fmt = (n: number) => (isBn ? `৳${toBanglaDigits(n.toFixed(2))}` : formatBDT(n, true));
  const num = (v: string | number) => (isBn ? toBanglaDigits(v) : String(v));

  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // Proceed with available system fonts
    }
  }

  const scale = 2;
  const width = paper === '58' ? 300 : paper === 'a4' ? 560 : 380;
  const padX = paper === '58' ? 18 : 26;
  const padY = 26;
  const contentWidth = width - padX * 2;
  const textFont = isBn
    ? '"Hind Siliguri", "DM Sans", sans-serif'
    : '"JetBrains Mono", "DM Sans", ui-monospace, monospace';
  const titleFont = isBn
    ? '"Hind Siliguri", "Plus Jakarta Sans", sans-serif'
    : '"Plus Jakarta Sans", "DM Sans", sans-serif';

  const storeName = branch?.receiptHeader || tenant?.name || 'RetailFlow BD';
  const address = branch?.address || tenant?.address || '';
  const phone = tenant?.phone || '';
  const binNumber = tenant?.binNumber || '';
  const footer =
    branch?.receiptFooter ||
    (isBn ? 'ধন্যবাদ, আবার আসবেন।' : 'Thank you for shopping with us!');
  const customerLabel = sale.customerName || (isBn ? 'সাধারণ ক্রেতা' : 'Walk-in');

  // Measure height on a scratch canvas first so there is zero clipping or wasted whitespace
  const measureCanvas = document.createElement('canvas');
  const mctx = measureCanvas.getContext('2d')!;

  const measureWrapped = (text: string, font: string, maxW: number, lineH: number) => {
    mctx.font = font;
    const lines = wrapText(mctx, text, maxW);
    return { lines, height: lines.length * lineH };
  };

  const nameColWidth = contentWidth - (paper === '58' ? 105 : 135);
  const qtyColX = width - padX - (paper === '58' ? 66 : 86);
  const totalColX = width - padX;

  let y = padY;
  // Store header
  const storeBlock = measureWrapped(storeName, `700 ${paper === '58' ? 17 : 20}px ${titleFont}`, contentWidth, 24);
  y += storeBlock.height + 4;
  const addrBlock = address ? measureWrapped(address, `400 12px ${textFont}`, contentWidth, 17) : { lines: [], height: 0 };
  y += addrBlock.height;
  if (phone) y += 17;
  if (binNumber) y += 18;
  y += 22; // dashed divider spacing

  // Meta rows (Invoice, Date, Cashier, Customer)
  y += 4 * 19 + 18;

  // Table header
  y += 24;

  // Items
  const preparedItems = sale.items.map((item) => {
    const label = isBn && item.nameBn ? item.nameBn : item.name;
    const nameBlock = measureWrapped(label, `500 12px ${textFont}`, nameColWidth, 16);
    const serialLines = item.serialNumber
      ? measureWrapped(`IMEI: ${item.serialNumber}`, `400 10.5px ${textFont}`, nameColWidth, 14).lines
      : [];
    const blockH = Math.max(20, nameBlock.height + serialLines.length * 14 + 8);
    return {
      item,
      nameLines: nameBlock.lines,
      serialLines,
      blockH,
    };
  });
  for (const pi of preparedItems) y += pi.blockH;

  y += 18; // dashed divider

  // Totals
  y += 20; // subtotal
  if (sale.discountTotal > 0) y += 20;
  y += 20; // VAT
  y += 34; // grand total band
  y += sale.payments.length * 19;
  if (sale.dueTotal > 0) y += 22;

  y += 22; // footer divider
  const footerBlock = measureWrapped(footer, `500 11.5px ${textFont}`, contentWidth, 16);
  y += footerBlock.height + 16; // small brand line + bottom padding
  y += padY;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = Math.ceil(y) * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);

  // Crisp pure white thermal receipt background (JPEG has no alpha)
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, Math.ceil(y));

  // Subtle top brand accent bar
  ctx.fillStyle = '#FF6B1A';
  ctx.fillRect(0, 0, width, 5);

  // Helpers
  const drawDashedLine = (lineY: number) => {
    ctx.save();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(padX, lineY);
    ctx.lineTo(width - padX, lineY);
    ctx.stroke();
    ctx.restore();
  };

  const drawRow = (label: string, value: string, rowY: number, opts?: { bold?: boolean; color?: string; size?: number }) => {
    const size = opts?.size ?? 12;
    ctx.font = `${opts?.bold ? '700' : '400'} ${size}px ${textFont}`;
    ctx.fillStyle = opts?.color ?? '#1E293B';
    ctx.textAlign = 'left';
    ctx.fillText(label, padX, rowY);
    ctx.textAlign = 'right';
    ctx.fillText(value, totalColX, rowY);
  };

  let curY = padY + 16;
  // Store Header
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 ${paper === '58' ? 17 : 20}px ${titleFont}`;
  for (const line of storeBlock.lines) {
    ctx.fillText(line, width / 2, curY);
    curY += 24;
  }
  curY -= 4;

  ctx.fillStyle = '#475569';
  ctx.font = `400 12px ${textFont}`;
  for (const line of addrBlock.lines) {
    ctx.fillText(line, width / 2, curY);
    curY += 17;
  }
  if (phone) {
    ctx.fillText(`${isBn ? 'ফোন' : 'Tel'}: ${phone}`, width / 2, curY);
    curY += 17;
  }
  if (binNumber) {
    ctx.fillStyle = '#0F172A';
    ctx.font = `600 11.5px ${textFont}`;
    ctx.fillText(`BIN: ${binNumber}`, width / 2, curY);
    curY += 18;
  }

  drawDashedLine(curY);
  curY += 20;

  // Meta rows
  drawRow(isBn ? 'ইনভয়েস:' : 'Invoice:', sale.invoiceNo, curY, { bold: true, color: '#0F172A', size: 11.5 });
  curY += 19;
  drawRow(isBn ? 'তারিখ:' : 'Date:', formatTimestamp(sale.createdAt), curY, { color: '#334155', size: 11.5 });
  curY += 19;
  drawRow(isBn ? 'ক্যাশিয়ার:' : 'Cashier:', sale.cashierName || '-', curY, { color: '#334155', size: 11.5 });
  curY += 19;
  drawRow(isBn ? 'ক্রেতা:' : 'Customer:', customerLabel, curY, { color: '#334155', size: 11.5 });
  curY += 12;

  drawDashedLine(curY);
  curY += 18;

  // Table header
  ctx.font = `700 11.5px ${textFont}`;
  ctx.fillStyle = '#0F172A';
  ctx.textAlign = 'left';
  ctx.fillText(isBn ? 'পণ্য' : 'Item', padX, curY);
  ctx.textAlign = 'right';
  ctx.fillText(isBn ? 'পরিমাণ' : 'Qty', qtyColX, curY);
  ctx.fillText(isBn ? 'মোট' : 'Total', totalColX, curY);
  curY += 6;
  ctx.strokeStyle = '#94A3B8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(padX, curY);
  ctx.lineTo(totalColX, curY);
  ctx.stroke();
  curY += 16;

  // Items
  for (const pi of preparedItems) {
    const startY = curY;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#0F172A';
    ctx.font = `500 12px ${textFont}`;
    for (const line of pi.nameLines) {
      ctx.fillText(line, padX, curY);
      curY += 16;
    }
    if (pi.serialLines.length > 0) {
      ctx.fillStyle = '#64748B';
      ctx.font = `400 10.5px ${textFont}`;
      for (const sLine of pi.serialLines) {
        ctx.fillText(sLine, padX, curY);
        curY += 14;
      }
    }

    ctx.textAlign = 'right';
    ctx.fillStyle = '#1E293B';
    ctx.font = `400 12px ${textFont}`;
    ctx.fillText(num(pi.item.qty), qtyColX, startY);
    ctx.font = `600 12px ${textFont}`;
    ctx.fillText(fmt(pi.item.lineTotal), totalColX, startY);

    curY = Math.max(curY + 2, startY + pi.blockH - 6);
    ctx.save();
    ctx.strokeStyle = '#E2E8F0';
    ctx.setLineDash([2, 3]);
    ctx.beginPath();
    ctx.moveTo(padX, curY - 4);
    ctx.lineTo(totalColX, curY - 4);
    ctx.stroke();
    ctx.restore();
    curY += 6;
  }

  curY += 4;
  drawDashedLine(curY);
  curY += 20;

  // Totals
  drawRow(isBn ? 'উপ-মোট' : 'Subtotal', fmt(sale.subtotal), curY, { size: 12 });
  curY += 20;
  if (sale.discountTotal > 0) {
    drawRow(isBn ? 'ছাড়' : 'Discount', `-${fmt(sale.discountTotal)}`, curY, { color: '#DC2626', size: 12 });
    curY += 20;
  }
  drawRow(isBn ? 'ভ্যাট' : 'VAT', fmt(sale.vatTotal), curY, { size: 12 });
  curY += 12;

  ctx.strokeStyle = '#0F172A';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(padX, curY);
  ctx.lineTo(totalColX, curY);
  ctx.stroke();
  curY += 22;

  drawRow(isBn ? 'সর্বমোট' : 'Grand Total', fmt(sale.grandTotal), curY, {
    bold: true,
    color: '#0F172A',
    size: 15,
  });
  curY += 22;

  for (const p of sale.payments) {
    drawRow(p.method.toUpperCase(), fmt(p.amount), curY, { color: '#475569', size: 11.5 });
    curY += 19;
  }
  if (sale.dueTotal > 0) {
    drawRow(isBn ? 'বাকি (খাতা)' : 'Due (Baki)', fmt(sale.dueTotal), curY, {
      bold: true,
      color: '#B45309',
      size: 12,
    });
    curY += 22;
  }

  curY += 4;
  drawDashedLine(curY);
  curY += 18;

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = `500 11.5px ${textFont}`;
  for (const line of footerBlock.lines) {
    ctx.fillText(line, width / 2, curY);
    curY += 16;
  }
  ctx.fillStyle = '#94A3B8';
  ctx.font = `400 10px ${textFont}`;
  ctx.fillText('RetailFlow BD', width / 2, curY + 4);

  return canvas;
}

export async function generateReceiptJpgBlob(params: ReceiptImageParams): Promise<ReceiptJpgAsset> {
  const canvas = await renderReceiptCanvas(params);
  const fileName = getReceiptFileName(params.sale.invoiceNo);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Failed to generate receipt JPG image.'));
      },
      'image/jpeg',
      0.92
    );
  });

  const file = new File([blob], fileName, { type: 'image/jpeg' });
  return { blob, dataUrl, base64, fileName, file };
}

export async function downloadReceiptJpg(params: ReceiptImageParams): Promise<string> {
  const asset = await generateReceiptJpgBlob(params);
  const url = URL.createObjectURL(asset.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = asset.fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return asset.fileName;
}

export function canShareReceiptFile(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return false;
  if (typeof navigator.canShare !== 'function') return false;
  try {
    const testFile = new File(['x'], 'test.jpg', { type: 'image/jpeg' });
    return navigator.canShare({ files: [testFile] });
  } catch {
    return false;
  }
}

export async function shareReceiptJpg(params: ReceiptImageParams & { caption?: string }): Promise<'shared' | 'cancelled' | 'unsupported'> {
  if (!canShareReceiptFile()) return 'unsupported';
  const asset = await generateReceiptJpgBlob(params);
  try {
    await navigator.share({
      title: `Receipt ${params.sale.invoiceNo}`,
      text: params.caption || `${params.branch?.receiptHeader || params.tenant?.name || 'RetailFlow BD'} — ${params.sale.invoiceNo}`,
      files: [asset.file],
    });
    return 'shared';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'cancelled';
    }
    throw err;
  }
}
