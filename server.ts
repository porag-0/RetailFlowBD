import express, { NextFunction, Request, Response } from 'express';
import path from 'path';
import fs from 'fs';
import 'dotenv/config';
import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';

const app = express();
app.disable('x-powered-by');
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=()');
  next();
});
app.use(express.json({ limit: '10mb' }));

const PORT = Number(process.env.PORT || 3000);

function loadFirebaseWebApiKey(): string | null {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as { apiKey?: string };
    return typeof raw.apiKey === 'string' && raw.apiKey.length > 10 ? raw.apiKey : null;
  } catch {
    return null;
  }
}

const FIREBASE_WEB_API_KEY = loadFirebaseWebApiKey();

async function verifyFirebaseBearer(req: Request): Promise<{ uid: string; emailVerified: boolean } | null> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const idToken = header.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 4096 || !FIREBASE_WEB_API_KEY) return null;

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_WEB_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!lookupRes.ok) return null;
    const data = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; emailVerified?: boolean }>;
    };
    const user = data.users?.[0];
    if (!user?.localId) return null;
    return { uid: user.localId, emailVerified: Boolean(user.emailVerified) };
  } catch {
    return null;
  }
}

function createRateLimiter(maxPerMinute: number) {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (uid: string): boolean => {
    const now = Date.now();
    if (buckets.size > 500) {
      for (const [key, entry] of buckets.entries()) {
        if (now >= entry.resetAt) buckets.delete(key);
      }
    }
    const existing = buckets.get(uid);
    if (!existing || now >= existing.resetAt) {
      buckets.set(uid, { count: 1, resetAt: now + 60_000 });
      return true;
    }
    if (existing.count >= maxPerMinute) return false;
    existing.count += 1;
    return true;
  };
}

const allowAiRequest = createRateLimiter(20);
const allowWaSend = createRateLimiter(30);

async function requireAuthenticatedUser(req: Request, res: Response, limitFn?: (uid: string) => boolean): Promise<{ uid: string; emailVerified: boolean } | null> {
  const caller = await verifyFirebaseBearer(req);
  if (!caller || !caller.emailVerified) {
    res.status(401).json({ error: 'Authentication required. Sign in with a verified account.' });
    return null;
  }
  if (limitFn && !limitFn(caller.uid)) {
    res.status(429).json({ error: 'Too many requests. Please wait a minute and try again.' });
    return null;
  }
  return caller;
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(ms / 1000)}s.`)), ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: 'retailflow-bd',
    aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    timestamp: new Date().toISOString(),
  });
});

// Versioned OpenAPI 3.1 Specification
app.get('/api/docs/openapi.json', (_req: Request, res: Response) => {
  res.json({
    openapi: '3.1.0',
    info: {
      title: 'RetailFlow BD API',
      version: '1.0.0',
      description: 'Server-side AI intelligence, Bangladesh payment reference validation, and courier adapter endpoints.',
    },
    paths: {
      '/api/health': { get: { summary: 'Service health check' } },
      '/api/ai/assistant': { post: { summary: 'Read-only AI business Q&A grounded in authorized tenant KPI snapshot (requires Firebase Bearer token)' } },
      '/api/ai/forecast': { post: { summary: 'Demand forecast and smart reorder draft recommendations (requires Firebase Bearer token)' } },
      '/api/ai/invoice-ocr': { post: { summary: 'Multimodal supplier invoice extraction for human review (requires Firebase Bearer token)' } },
      '/api/ai/anomalies': { post: { summary: 'Non-accusatory anomaly review alerts & executive summary (requires Firebase Bearer token)' } },
      '/api/integrations/courier/quote': { post: { summary: 'Pathao / Steadfast / RedX delivery charge estimator & booking payload builder' } },
      '/api/integrations/payments/verify-ref': { post: { summary: 'Format validator for bKash / Nagad / Rocket TrxID reconciliation references' } },
      '/api/integrations/whatsapp/status': { get: { summary: 'Checks whether server-side Meta WhatsApp Business Cloud API credentials are configured' } },
      '/api/integrations/whatsapp/send-receipt': { post: { summary: 'Sends a formatted digital receipt to a customer WhatsApp number via Meta Cloud API (requires Firebase Bearer token)' } },
      '/api/app/apk-status': { get: { summary: 'Checks whether a real downloadable Android APK binary or external ANDROID_APK_URL is configured' } },
      '/api/app/download-apk': { get: { summary: 'Downloads the signed RetailFlow-BD.apk binary or redirects to the configured HTTPS ANDROID_APK_URL' } },
    },
  });
});

const assistantSchema = z.object({
  question: z.string().min(2).max(500),
  businessName: z.string().max(120).optional(),
  snapshot: z.record(z.string(), z.unknown()),
});

app.post('/api/ai/assistant', async (req: Request, res: Response) => {
  const caller = await requireAuthenticatedUser(req, res, allowAiRequest);
  if (!caller) return;

  const parsed = assistantSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid request payload', details: parsed.error.flatten() });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }
  try {
    const { question, businessName, snapshot } = parsed.data;
    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: `You are RetailFlow BD's senior retail financial & operations analyst assisting "${businessName || 'this store'}".
Rules:
- Answer strictly using the provided authorized business snapshot JSON (currency: Bangladeshi Taka ৳ / BDT).
- Never invent sales figures, products, or customer names absent from the snapshot.
- Be concise, structured, and actionable (3-6 bullet points max when listing findings).
- Remind the owner whenever recommending changes that AI is read-only and never modifies books directly.`,
        input: `Authorized business snapshot:\n${JSON.stringify(snapshot)}\n\nOwner question: ${question}`,
        generation_config: { thinking_level: 'low' },
        store: false,
      }),
      30_000,
      'AI assistant request'
    );
    res.json({ answer: interaction.output_text || 'No response generated.' });
  } catch (error) {
    console.error('[AI assistant error]', error instanceof Error ? error.message : error);
    res.status(502).json({ error: 'AI assistant request failed. Please try again.' });
  }
});

const forecastSchema = z.object({
  products: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      stockQty: z.number(),
      reorderPoint: z.number(),
      costPrice: z.number(),
      sellingPrice: z.number(),
      soldQtyRecent: z.number(),
      leadTimeDays: z.number().optional(),
    })
  ).max(60),
});

app.post('/api/ai/forecast', async (req: Request, res: Response) => {
  const caller = await requireAuthenticatedUser(req, res, allowAiRequest);
  if (!caller) return;

  const parsed = forecastSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid inventory payload' });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: 'You are an inventory demand planner for Bangladesh retail stores. Recommend practical reorder quantities with confidence levels and concise rationales based ONLY on the provided SKU data. Return valid JSON matching the schema.',
        input: JSON.stringify(parsed.data.products),
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              summary: { type: 'string' },
              recommendations: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    productId: { type: 'string' },
                    productName: { type: 'string' },
                    suggestedOrderQty: { type: 'integer' },
                    riskLevel: { type: 'string', enum: ['high', 'medium', 'low'] },
                    confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
                    reason: { type: 'string' },
                  },
                  required: ['productId', 'productName', 'suggestedOrderQty', 'riskLevel', 'confidence', 'reason'],
                },
              },
            },
            required: ['summary', 'recommendations'],
          },
        },
        store: false,
      }),
      30_000,
      'Demand forecast'
    );
    const text = interaction.output_text?.trim() || '{"summary":"","recommendations":[]}';
    res.json(safeParseJson(text, { summary: 'No structured forecast returned.', recommendations: [] }));
  } catch (error) {
    console.error('[AI forecast error]', error instanceof Error ? error.message : error);
    res.status(502).json({ error: 'Forecast request failed. Please try again.' });
  }
});

const ocrSchema = z.object({
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  base64Data: z.string().min(20).max(8_000_000),
});

app.post('/api/ai/invoice-ocr', async (req: Request, res: Response) => {
  const caller = await requireAuthenticatedUser(req, res, allowAiRequest);
  if (!caller) return;

  const parsed = ocrSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please upload a valid PNG, JPEG, or WebP invoice image.' });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: 'Extract supplier invoice details accurately for human review before creating a Purchase Order. Leave unknown fields empty or 0. Never invent line items not visible on the image.',
        input: [
          { type: 'image', mime_type: parsed.data.mimeType, data: parsed.data.base64Data },
          { type: 'text', text: 'Extract supplier name, invoice number, invoice date, line items (name, qty, unitCost), taxTotal, and grandTotal.' },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              supplierName: { type: 'string' },
              invoiceNumber: { type: 'string' },
              invoiceDate: { type: 'string' },
              taxTotal: { type: 'number' },
              grandTotal: { type: 'number' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    qty: { type: 'number' },
                    unitCost: { type: 'number' },
                  },
                  required: ['name', 'qty', 'unitCost'],
                },
              },
            },
            required: ['supplierName', 'invoiceNumber', 'taxTotal', 'grandTotal', 'items'],
          },
        },
        store: false,
      }),
      35_000,
      'Invoice OCR'
    );
    const text = interaction.output_text?.trim() || '{"supplierName":"","invoiceNumber":"","taxTotal":0,"grandTotal":0,"items":[]}';
    res.json(safeParseJson(text, { supplierName: '', invoiceNumber: '', taxTotal: 0, grandTotal: 0, items: [] }));
  } catch (error) {
    console.error('[AI invoice-ocr error]', error instanceof Error ? error.message : error);
    res.status(502).json({ error: 'Invoice OCR failed. Please try a clearer image.' });
  }
});

const anomalySchema = z.object({
  periodLabel: z.string().max(40),
  metrics: z.record(z.string(), z.unknown()),
});

app.post('/api/ai/anomalies', async (req: Request, res: Response) => {
  const caller = await requireAuthenticatedUser(req, res, allowAiRequest);
  if (!caller) return;

  const parsed = anomalySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid metrics payload' });
    return;
  }
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
    return;
  }
  try {
    const interaction = await withTimeout(
      ai.interactions.create({
        model: 'gemini-helium',
        system_instruction: 'Generate an objective executive retail summary and non-accusatory review alerts for anomalies (unusual discounts, refunds, cash variances, stockout risks, overdue receivables). Always frame alerts as items to verify, never accusations.',
        input: `Period: ${parsed.data.periodLabel}\nMetrics:\n${JSON.stringify(parsed.data.metrics)}`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              executiveSummary: { type: 'string' },
              alerts: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    severity: { type: 'string', enum: ['info', 'review', 'urgent'] },
                    detail: { type: 'string' },
                  },
                  required: ['title', 'severity', 'detail'],
                },
              },
              recommendedActions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['executiveSummary', 'alerts', 'recommendedActions'],
          },
        },
        store: false,
      }),
      30_000,
      'Anomaly report'
    );
    const text = interaction.output_text?.trim() || '{"executiveSummary":"","alerts":[],"recommendedActions":[]}';
    res.json(safeParseJson(text, { executiveSummary: 'No structured report returned.', alerts: [], recommendedActions: [] }));
  } catch (error) {
    console.error('[AI anomalies error]', error instanceof Error ? error.message : error);
    res.status(502).json({ error: 'Report generation failed. Please try again.' });
  }
});

// BD Courier Adapter Estimator (honestly discloses manual mode when merchant API credentials are absent)
const courierQuoteSchema = z.object({
  provider: z.enum(['pathao', 'steadfast', 'redx', 'inhouse']),
  zone: z.enum(['inside_dhaka', 'sub_dhaka', 'outside_dhaka']),
  weightKg: z.number().min(0.1).max(50),
  codAmount: z.number().min(0),
});

app.post('/api/integrations/courier/quote', (req: Request, res: Response) => {
  const parsed = courierQuoteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid courier quote parameters' });
    return;
  }
  const { provider, zone, weightKg, codAmount } = parsed.data;
  const baseRates: Record<string, Record<string, number>> = {
    pathao: { inside_dhaka: 60, sub_dhaka: 100, outside_dhaka: 120 },
    steadfast: { inside_dhaka: 60, sub_dhaka: 100, outside_dhaka: 120 },
    redx: { inside_dhaka: 60, sub_dhaka: 100, outside_dhaka: 130 },
    inhouse: { inside_dhaka: 50, sub_dhaka: 80, outside_dhaka: 150 },
  };
  const extraKg = Math.max(0, Math.ceil(weightKg - 1));
  const deliveryFee = baseRates[provider][zone] + extraKg * 20;
  const codCharge = zone === 'inside_dhaka' ? 0 : Math.round(codAmount * 0.01);
  const liveCredsPresent =
    (provider === 'pathao' && Boolean(process.env.PATHAO_API_KEY)) ||
    (provider === 'steadfast' && Boolean(process.env.STEADFAST_API_KEY)) ||
    (provider === 'redx' && Boolean(process.env.REDX_API_KEY));

  res.json({
    provider,
    zone,
    deliveryFee,
    codCharge,
    totalEstimatedFee: deliveryFee + codCharge,
    mode: liveCredsPresent ? 'live_api_configured' : 'manual_booking_mode',
    note: liveCredsPresent
      ? 'Merchant API credentials detected.'
      : 'No live courier API key configured — using standard published BD zone tariff estimate. Save tracking code manually after booking.',
  });
});

// BD MFS Transaction Reference Validator (format verification only; never simulates settlement)
const mfsRefSchema = z.object({
  method: z.enum(['bkash', 'nagad', 'rocket']),
  trxId: z.string().trim().min(4).max(40),
});

app.post('/api/integrations/payments/verify-ref', (req: Request, res: Response) => {
  const parsed = mfsRefSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid transaction reference input' });
    return;
  }
  const { method, trxId } = parsed.data;
  const patterns: Record<string, RegExp> = {
    bkash: /^[A-Z0-9]{8,12}$/i,
    nagad: /^[A-Z0-9]{8,12}$/i,
    rocket: /^[0-9A-Z]{8,16}$/i,
  };
  const formatValid = patterns[method].test(trxId);
  res.json({
    method,
    trxId: trxId.toUpperCase(),
    formatValid,
    settlementStatus: formatValid ? 'manual_reconciliation_required' : 'invalid_format',
    note: formatValid
      ? `Valid ${method.toUpperCase()} TrxID format. Reconcile against merchant SMS/statement until live gateway credentials are connected.`
      : `Transaction ID format does not match typical ${method.toUpperCase()} reference rules.`,
  });
});

// --- Meta WhatsApp Business Cloud API Receipt Delivery ---

const BN_DIGIT_MAP: Record<string, string> = {
  '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
  '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9',
};

function normalizeServerWhatsAppPhone(raw: string): string | null {
  const ascii = raw.replace(/[০-৯]/g, (c) => BN_DIGIT_MAP[c] ?? c).trim();
  let digits = ascii.replace(/\D/g, '');
  if (!digits) return null;
  if (digits.startsWith('00')) digits = digits.slice(2);
  if (/^01[3-9]\d{8}$/.test(digits)) return `88${digits}`;
  if (/^1[3-9]\d{8}$/.test(digits)) return `880${digits}`;
  if (/^8801[3-9]\d{8}$/.test(digits)) return digits;
  if (!digits.startsWith('0') && digits.length >= 8 && digits.length <= 15) return digits;
  return null;
}

function getWhatsAppConfig() {
  const token = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const rawVersion = (process.env.WHATSAPP_GRAPH_VERSION || 'v21.0').trim();
  const graphVersion = /^v\d{2}\.\d+$/.test(rawVersion) ? rawVersion : 'v21.0';
  const phoneIdValid = /^\d{8,20}$/.test(phoneNumberId);
  const missing: string[] = [];
  if (!token) missing.push('WHATSAPP_ACCESS_TOKEN');
  if (!phoneNumberId || !phoneIdValid) missing.push('WHATSAPP_PHONE_NUMBER_ID');
  return {
    configured: Boolean(token && phoneIdValid),
    missing,
    token,
    phoneNumberId,
    graphVersion,
  };
}

app.get('/api/integrations/whatsapp/status', (_req: Request, res: Response) => {
  const cfg = getWhatsAppConfig();
  res.json({ configured: cfg.configured, missing: cfg.missing });
});

const whatsappReceiptSchema = z.object({
  to: z.string().trim().min(8).max(24),
  message: z.string().trim().min(4).max(3800),
  caption: z.string().trim().max(1000).optional(),
  imageBase64: z.string().max(6_500_000).optional(),
  invoiceNo: z.string().trim().max(64).optional(),
});

function parseValidJpegBuffer(rawBase64: string): Buffer | null {
  const stripped = rawBase64.replace(/^data:image\/jpeg;base64,/i, '').trim();
  if (!stripped) return null;
  const buf = Buffer.from(stripped, 'base64');
  // Verify JPEG magic bytes (FF D8 FF) and sensible bounds (1 KB - 4.5 MB)
  if (buf.length < 1024 || buf.length > 4.5 * 1024 * 1024) return null;
  if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) return null;
  return buf;
}

app.post('/api/integrations/whatsapp/send-receipt', async (req: Request, res: Response) => {
  const caller = await verifyFirebaseBearer(req);
  if (!caller || !caller.emailVerified) {
    res.status(401).json({ ok: false, mode: 'error', error: 'Sign in with a verified account to send WhatsApp receipts.' });
    return;
  }

  if (!allowWaSend(caller.uid)) {
    res.status(429).json({ ok: false, mode: 'error', error: 'Too many WhatsApp receipt requests. Please wait a minute.' });
    return;
  }

  const parsed = whatsappReceiptSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ ok: false, mode: 'error', error: 'Invalid WhatsApp receipt payload.' });
    return;
  }

  const normalizedTo = normalizeServerWhatsAppPhone(parsed.data.to);
  if (!normalizedTo) {
    res.status(400).json({ ok: false, mode: 'error', error: 'Invalid customer WhatsApp phone number.' });
    return;
  }

  let jpegBuffer: Buffer | null = null;
  if (parsed.data.imageBase64) {
    jpegBuffer = parseValidJpegBuffer(parsed.data.imageBase64);
    if (!jpegBuffer) {
      res.status(400).json({ ok: false, mode: 'error', error: 'Invalid receipt JPG image data.' });
      return;
    }
  }

  const cfg = getWhatsAppConfig();
  if (!cfg.configured) {
    res.json({
      ok: false,
      mode: 'not_configured',
      to: normalizedTo,
      missing: cfg.missing,
      note: `Missing ${cfg.missing.join(' and ')} in Settings > Secrets. Add your Meta WhatsApp Business Cloud API credentials for automatic background JPG delivery, or use Share JPG / Download JPG right now.`,
    });
    return;
  }

  try {
    let mediaId = '';
    if (jpegBuffer) {
      const safeFile = `${(parsed.data.invoiceNo || 'receipt').replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`;
      const formData = new FormData();
      formData.append('messaging_product', 'whatsapp');
      formData.append('type', 'image/jpeg');
      formData.append('file', new Blob([new Uint8Array(jpegBuffer)], { type: 'image/jpeg' }), safeFile);

      const mediaEndpoint = `https://graph.facebook.com/${cfg.graphVersion}/${cfg.phoneNumberId}/media`;
      const mediaRes = await fetch(mediaEndpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.token}`,
        },
        body: formData,
        signal: AbortSignal.timeout(25_000),
      });
      const mediaPayload = (await mediaRes.json()) as { id?: string; error?: { message?: string } };
      if (!mediaRes.ok || !mediaPayload.id) {
        res.status(502).json({
          ok: false,
          mode: 'error',
          to: normalizedTo,
          error: mediaPayload.error?.message || `WhatsApp media upload returned ${mediaRes.status}`,
        });
        return;
      }
      mediaId = mediaPayload.id;
    }

    const endpoint = `https://graph.facebook.com/${cfg.graphVersion}/${cfg.phoneNumberId}/messages`;
    const messageBody = mediaId
      ? {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizedTo,
          type: 'image',
          image: {
            id: mediaId,
            caption: (parsed.data.caption || `Receipt ${parsed.data.invoiceNo || ''}`).slice(0, 1000),
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: normalizedTo,
          type: 'text',
          text: {
            preview_url: false,
            body: parsed.data.message,
          },
        };

    const metaRes = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfg.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(messageBody),
      signal: AbortSignal.timeout(20_000),
    });

    const payload = (await metaRes.json()) as {
      messages?: Array<{ id?: string }>;
      error?: { message?: string };
    };

    if (!metaRes.ok) {
      res.status(502).json({
        ok: false,
        mode: 'error',
        to: normalizedTo,
        error: payload.error?.message || `WhatsApp Cloud API returned ${metaRes.status}`,
      });
      return;
    }

    res.json({
      ok: true,
      mode: 'sent',
      format: mediaId ? 'image' : 'text',
      to: normalizedTo,
      mediaId: mediaId || undefined,
      messageId: payload.messages?.[0]?.id || '',
    });
  } catch (err) {
    res.status(502).json({
      ok: false,
      mode: 'error',
      to: normalizedTo,
      error: err instanceof Error ? err.message : 'Failed to reach WhatsApp Cloud API.',
    });
  }
});

// --- Android APK Download & Status ---
const APK_FILENAME = 'RetailFlow-BD.apk';
const MIN_REAL_APK_BYTES = 100 * 1024;

function resolveAndroidApk(): {
  available: boolean;
  source: 'local' | 'external' | 'none';
  localPath?: string;
  sizeBytes?: number;
  externalUrl?: string;
} {
  const candidates = [
    path.resolve(process.cwd(), 'public', 'downloads', APK_FILENAME),
    path.resolve(process.cwd(), 'dist', 'downloads', APK_FILENAME),
  ];
  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const stat = fs.statSync(filePath);
        if (stat.isFile() && stat.size >= MIN_REAL_APK_BYTES) {
          return { available: true, source: 'local', localPath: filePath, sizeBytes: stat.size };
        }
      }
    } catch {
      // Ignore unreadable candidate path
    }
  }

  const rawExternal = (process.env.ANDROID_APK_URL || '').trim();
  if (rawExternal) {
    try {
      const parsedUrl = new URL(rawExternal);
      if (parsedUrl.protocol === 'https:') {
        return { available: true, source: 'external', externalUrl: parsedUrl.toString() };
      }
    } catch {
      // Ignore invalid URL
    }
  }

  return { available: false, source: 'none' };
}

app.get('/api/app/apk-status', (_req: Request, res: Response) => {
  const apk = resolveAndroidApk();
  res.json({
    available: apk.available,
    source: apk.source,
    fileName: APK_FILENAME,
    sizeBytes: apk.sizeBytes ?? null,
    downloadUrl: apk.available ? '/api/app/download-apk' : null,
  });
});

app.get('/api/app/download-apk', (_req: Request, res: Response) => {
  const apk = resolveAndroidApk();
  if (apk.source === 'local' && apk.localPath) {
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', `attachment; filename="${APK_FILENAME}"`);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(apk.localPath);
    return;
  }
  if (apk.source === 'external' && apk.externalUrl) {
    res.redirect(302, apk.externalUrl);
    return;
  }
  res.status(404).json({
    error: 'No signed Android APK has been uploaded yet.',
    instructions: 'Place your signed APK at public/downloads/RetailFlow-BD.apk or set ANDROID_APK_URL (https://...) in Settings > Secrets. See docs/ANDROID_APK_GUIDE.md.',
  });
});

// Return clean JSON error responses for malformed JSON bodies and oversized payloads
app.use((err: Error & { status?: number; type?: string }, _req: Request, res: Response, _next: NextFunction) => {
  if (err.type === 'entity.too.large' || err.status === 413) {
    res.status(413).json({ error: 'Request payload is too large.' });
    return;
  }
  if (err instanceof SyntaxError && err.status === 400) {
    res.status(400).json({ error: 'Invalid JSON request body.' });
    return;
  }
  console.error('[Unhandled server error]', err.message);
  res.status(500).json({ error: 'Internal server error.' });
});

// Serve Digital Asset Links in both dev and production modes for full-screen TWA verification
app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
  const candidates = [
    path.resolve(process.cwd(), 'dist', '.well-known', 'assetlinks.json'),
    path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json'),
  ];
  const found = candidates.find((p) => fs.existsSync(p));
  if (found) {
    res.type('application/json').sendFile(found);
  } else {
    res.status(404).json({ error: 'Digital Asset Links not configured yet.' });
  }
});

// Return clean JSON 404 for unmatched /api routes instead of SPA HTML fallback
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Vite middleware (dev) or static dist serving (production)
async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: disableHmr
        ? [
            {
              name: 'disable-hmr-ws-client',
              enforce: 'post',
              transform(code: string, id: string) {
                const normalizedId = id.replace(/\\/g, '/');
                if (!normalizedId.includes('/vite/dist/client/client.mjs')) return null;
                const patched = code
                  .replace(
                    'transport.connect(createHMRHandler(handleMessage));',
                    '/* HMR WebSocket disabled in proxy preview */'
                  )
                  .replace(
                    'wsTransport.send(data);',
                    '/* HMR WebSocket disabled in proxy preview */'
                  )
                  .replace(
                    'else throw new SendBeforeConnectError("send was called before connect");',
                    'else return;'
                  );
                return patched === code ? null : { code: patched, map: null };
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`RetailFlow BD server running on http://localhost:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`Received ${signal}, shutting down RetailFlow BD server...`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 5000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
