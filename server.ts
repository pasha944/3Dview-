import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// ----------------------------------------------------------------------------
// Shared Gemini Client (Server-Side Only)
// ----------------------------------------------------------------------------
function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) return null;
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: { 'User-Agent': 'aistudio-build' },
      timeout: 9000,
    },
  });
}

// ----------------------------------------------------------------------------
// Live FX Rate Cache (6-hour TTL, Dual Free Providers, Zero Fabricated Rates)
// ----------------------------------------------------------------------------
const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const FX_FETCH_TIMEOUT_MS = 6500;

interface CachedRatesPayload {
  base: 'USD';
  rates: Record<string, number>;
  provider: string;
  updatedAt: string;
  fetchedAtMs: number;
}

let fxCache: CachedRatesPayload | null = null;
let fxInFlight: Promise<CachedRatesPayload> | null = null;

async function fetchJsonWithTimeout(url: string): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FX_FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`FX feed responded with HTTP ${res.status}`);
    }
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

function normalizeRatesMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = { USD: 1 };
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    const code = key.trim().toUpperCase();
    if (/^[A-Z]{3}$/.test(code) && typeof val === 'number' && Number.isFinite(val) && val > 0) {
      out[code] = val;
    }
  }
  return out;
}

async function fetchLiveRates(): Promise<CachedRatesPayload> {
  // Primary: frankfurter.dev (central-bank-backed, no API key required)
  let primaryRates: Record<string, number> | null = null;
  let primaryDate = '';
  try {
    const data = (await fetchJsonWithTimeout(
      'https://api.frankfurter.dev/v1/latest?base=USD',
    )) as { rates?: Record<string, number>; date?: string };
    const normalized = normalizeRatesMap(data?.rates);
    if (Object.keys(normalized).length > 5) {
      primaryRates = normalized;
      primaryDate =
        typeof data?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.date)
          ? data.date
          : new Date().toISOString().slice(0, 10);
    }
  } catch (err) {
    console.warn('[fx] frankfurter.dev fetch failed:', err instanceof Error ? err.message : err);
  }

  // Secondary / supplemental: open.er-api.com (160+ ISO currencies, no API key required)
  let fallbackRates: Record<string, number> | null = null;
  let fallbackDate = '';
  try {
    const data = (await fetchJsonWithTimeout(
      'https://open.er-api.com/v6/latest/USD',
    )) as { result?: string; rates?: Record<string, number>; time_last_update_utc?: string };
    if (data?.result === 'success') {
      const normalized = normalizeRatesMap(data.rates);
      if (Object.keys(normalized).length > 5) {
        fallbackRates = normalized;
        if (typeof data.time_last_update_utc === 'string') {
          const parsed = new Date(data.time_last_update_utc);
          fallbackDate = Number.isNaN(parsed.getTime())
            ? new Date().toISOString().slice(0, 10)
            : parsed.toISOString().slice(0, 10);
        } else {
          fallbackDate = new Date().toISOString().slice(0, 10);
        }
      }
    }
  } catch (err) {
    console.warn('[fx] open.er-api.com fetch failed:', err instanceof Error ? err.message : err);
  }

  if (primaryRates && fallbackRates) {
    // Prefer central-bank frankfurter.dev rates, supplemented by open.er-api.com for extra currencies
    return {
      base: 'USD',
      rates: { ...fallbackRates, ...primaryRates, USD: 1 },
      provider: 'frankfurter.dev & open.er-api.com',
      updatedAt: primaryDate || fallbackDate,
      fetchedAtMs: Date.now(),
    };
  }
  if (primaryRates) {
    return {
      base: 'USD',
      rates: primaryRates,
      provider: 'frankfurter.dev',
      updatedAt: primaryDate,
      fetchedAtMs: Date.now(),
    };
  }
  if (fallbackRates) {
    return {
      base: 'USD',
      rates: fallbackRates,
      provider: 'open.er-api.com',
      updatedAt: fallbackDate,
      fetchedAtMs: Date.now(),
    };
  }

  throw new Error('Live exchange rate providers are temporarily unreachable.');
}

async function getCachedRates(forceRefresh = false): Promise<{ payload: CachedRatesPayload; cached: boolean }> {
  const now = Date.now();
  if (!forceRefresh && fxCache && now - fxCache.fetchedAtMs < FX_CACHE_TTL_MS) {
    return { payload: fxCache, cached: true };
  }
  if (!fxInFlight) {
    fxInFlight = fetchLiveRates()
      .then((fresh) => {
        fxCache = fresh;
        return fresh;
      })
      .finally(() => {
        fxInFlight = null;
      });
  }
  const payload = await fxInFlight;
  return { payload, cached: false };
}

// ----------------------------------------------------------------------------
// Signal Sanitization (Zero PII sent to Gemini)
// ----------------------------------------------------------------------------
function sanitizePhonePrefix(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  const match = trimmed.match(/^\+[0-9]{1,4}/);
  return match ? match[0] : '';
}

function sanitizeShortToken(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/[^\w\-/+., ]/g, '').trim().slice(0, maxLen);
}

// ----------------------------------------------------------------------------
// Express App
// ----------------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb' }));

// GET /api/currency/rates
app.get('/api/currency/rates', async (req: Request, res: Response) => {
  const force = req.query.refresh === '1';
  try {
    const { payload, cached } = await getCachedRates(force);
    res.json({
      base: payload.base,
      rates: payload.rates,
      provider: payload.provider,
      updatedAt: payload.updatedAt,
      cached,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unable to fetch live exchange rates.';
    res.status(502).json({
      error: message,
      code: 'FX_UNAVAILABLE',
    });
  }
});

// POST /api/currency/predict
app.post('/api/currency/predict', async (req: Request, res: Response) => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const phonePrefix = sanitizePhonePrefix(body.phonePrefix);
  const locale = sanitizeShortToken(body.locale, 35);
  const timezone = sanitizeShortToken(body.timezone, 64);

  if (!phonePrefix && !locale && !timezone) {
    res.status(400).json({
      error: 'Provide at least one signal (phone prefix, locale, or timezone).',
      code: 'MISSING_SIGNALS',
    });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'AI currency detection is unavailable because GEMINI_API_KEY is not configured.',
      code: 'AI_KEY_MISSING',
    });
    return;
  }

  const signalsPrompt = [
    phonePrefix ? `Phone country dialing prefix: ${phonePrefix}` : 'Phone country dialing prefix: not provided',
    locale ? `Browser locale: ${locale}` : 'Browser locale: not provided',
    timezone ? `IANA timezone: ${timezone}` : 'IANA timezone: not provided',
  ].join('\n');

  try {
    const interaction = await ai.interactions.create(
      {
        model: 'gemini-3.5-flash-lite',
        store: false,
        system_instruction:
          'You predict the most likely local ISO 4217 payment currency for a luxury resort guest based strictly on their phone country dialing prefix, browser locale, and IANA timezone. ' +
          'If signals conflict (for example +91 phone prefix with en-US locale), prioritize the phone dialing prefix first, then the timezone, then the locale region subtag. ' +
          'Be concise: write "reason" in one short friendly phrase under 75 characters explaining which signals matched (for example: "Based on +91 phone prefix & Asia/Kolkata timezone"). ' +
          'Return only the structured JSON.',
        input: signalsPrompt,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              currencyCode: {
                type: 'string',
                description: 'Uppercase 3-letter ISO 4217 currency code, e.g. USD, INR, EUR, GBP, JPY.',
              },
              currencyName: {
                type: 'string',
                description: 'Full English name of the currency, e.g. Indian Rupee.',
              },
              confidence: {
                type: 'string',
                enum: ['high', 'medium', 'low'],
                description: 'Prediction confidence based on agreement across signals.',
              },
              reason: {
                type: 'string',
                description: 'Short plain-language reason under 75 characters.',
              },
            },
            required: ['currencyCode', 'currencyName', 'confidence', 'reason'],
          },
        },
      },
      { maxRetries: 1 },
    );

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({
        error: 'AI did not return a currency prediction. Please select your currency manually.',
        code: 'AI_EMPTY_OUTPUT',
      });
      return;
    }

    const parsed = JSON.parse(rawText) as {
      currencyCode?: unknown;
      currencyName?: unknown;
      confidence?: unknown;
      reason?: unknown;
    };

    const code =
      typeof parsed.currencyCode === 'string'
        ? parsed.currencyCode.trim().toUpperCase()
        : '';
    if (!/^[A-Z]{3}$/.test(code)) {
      res.status(502).json({
        error: 'AI returned an invalid currency code. Please select your currency manually.',
        code: 'AI_INVALID_CODE',
      });
      return;
    }

    const currencyName =
      typeof parsed.currencyName === 'string' && parsed.currencyName.trim()
        ? parsed.currencyName.trim().slice(0, 60)
        : code;
    const confidence =
      parsed.confidence === 'high' || parsed.confidence === 'medium' || parsed.confidence === 'low'
        ? parsed.confidence
        : 'medium';
    const reason =
      typeof parsed.reason === 'string' && parsed.reason.trim()
        ? parsed.reason.trim().slice(0, 120)
        : 'Predicted from your device and phone signals';

    res.json({
      currencyCode: code,
      currencyName,
      confidence,
      reason,
    });
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error('[currency/predict] Gemini error:', errMsg);

    if (errMsg.includes('API_KEY_INVALID') || errMsg.includes('PERMISSION_DENIED') || errMsg.includes('403')) {
      res.status(502).json({
        error: 'AI service credentials need attention in Settings > Secrets. You can still choose a currency manually.',
        code: 'AI_AUTH_ERROR',
      });
      return;
    }
    if (errMsg.includes('RESOURCE_EXHAUSTED') || errMsg.includes('429')) {
      res.status(429).json({
        error: 'AI detection is momentarily rate-limited. Please choose your currency manually or retry in a moment.',
        code: 'AI_RATE_LIMITED',
      });
      return;
    }

    res.status(502).json({
      error: 'Unable to predict currency right now. You can still choose a currency manually.',
      code: 'AI_UPSTREAM_ERROR',
    });
  }
});

// ----------------------------------------------------------------------------
// Vite Middleware (dev) or Static SPA Serving (prod)
// ----------------------------------------------------------------------------
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({ error: 'API route not found.' });
        return;
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(500).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`[server] Pasha's Resort running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
