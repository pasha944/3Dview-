export interface CurrencyPrediction {
  currencyCode: string;
  currencyName: string;
  confidence: 'high' | 'medium' | 'low';
  reason: string;
}

export interface LiveRatesResponse {
  base: 'USD';
  rates: Record<string, number>;
  provider: string;
  updatedAt: string;
  cached: boolean;
}

export interface LockedCurrencyQuote {
  currencyCode: string;
  exchangeRate: number;
  convertedPerNight: number;
  convertedTotal: number;
  baseTotalUsd: number;
  rateSource: string;
  rateDate: string;
  lockedAt: string;
}

export interface CurrencyOption {
  code: string;
  name: string;
}

export const POPULAR_CURRENCIES: CurrencyOption[] = [
  { code: 'USD', name: 'US Dollar' },
  { code: 'INR', name: 'Indian Rupee' },
  { code: 'EUR', name: 'Euro' },
  { code: 'GBP', name: 'British Pound' },
  { code: 'JPY', name: 'Japanese Yen' },
  { code: 'IDR', name: 'Indonesian Rupiah' },
  { code: 'AED', name: 'UAE Dirham' },
  { code: 'SGD', name: 'Singapore Dollar' },
  { code: 'AUD', name: 'Australian Dollar' },
  { code: 'CAD', name: 'Canadian Dollar' },
  { code: 'CHF', name: 'Swiss Franc' },
  { code: 'CNY', name: 'Chinese Yuan' },
  { code: 'HKD', name: 'Hong Kong Dollar' },
  { code: 'KRW', name: 'South Korean Won' },
  { code: 'MYR', name: 'Malaysian Ringgit' },
  { code: 'THB', name: 'Thai Baht' },
  { code: 'SAR', name: 'Saudi Riyal' },
  { code: 'QAR', name: 'Qatari Riyal' },
  { code: 'NZD', name: 'New Zealand Dollar' },
  { code: 'ZAR', name: 'South African Rand' },
  { code: 'BRL', name: 'Brazilian Real' },
  { code: 'MXN', name: 'Mexican Peso' },
  { code: 'SEK', name: 'Swedish Krona' },
  { code: 'NOK', name: 'Norwegian Krone' },
  { code: 'DKK', name: 'Danish Krone' },
  { code: 'PLN', name: 'Polish Zloty' },
  { code: 'TRY', name: 'Turkish Lira' },
  { code: 'PHP', name: 'Philippine Peso' },
  { code: 'LKR', name: 'Sri Lankan Rupee' },
  { code: 'PKR', name: 'Pakistani Rupee' },
];

const ZERO_DECIMAL_CURRENCIES = new Set([
  'JPY',
  'KRW',
  'IDR',
  'VND',
  'CLP',
  'ISK',
  'TWD',
  'HUF',
]);

const PREDICTION_CACHE_KEY = 'pashas_resort_currency_pred_v1';
const RATES_CACHE_KEY = 'pashas_resort_fx_rates_v1';
const CLIENT_RATES_TTL_MS = 60 * 60 * 1000; // 1 hour

/**
 * Extracts only the international dialing prefix (e.g. "+91", "+44", "+1")
 * so full phone numbers are never sent to the AI prediction endpoint.
 */
export function extractPhonePrefix(phone?: string | null): string {
  if (!phone) return '';
  const cleaned = phone.trim().replace(/[^\d+]/g, '');
  if (!cleaned.startsWith('+')) return '';
  // Match well-known 1-3 digit country codes accurately without leaking subscriber digits
  const threeDigit = [
    '+971', '+966', '+974', '+965', '+968', '+973', '+977', '+880', '+852',
    '+886', '+353', '+351', '+358', '+420', '+234', '+254', '+962', '+961',
  ];
  for (const p of threeDigit) {
    if (cleaned.startsWith(p)) return p;
  }
  const twoDigit = [
    '+91', '+44', '+39', '+81', '+62', '+65', '+61', '+49', '+33', '+34',
    '+31', '+41', '+46', '+47', '+45', '+48', '+90', '+82', '+86', '+60',
    '+66', '+63', '+64', '+27', '+55', '+52', '+94', '+92', '+20', '+84',
    '+43', '+32', '+30', '+36',
  ];
  for (const p of twoDigit) {
    if (cleaned.startsWith(p)) return p;
  }
  if (cleaned.startsWith('+1')) return '+1';
  if (cleaned.startsWith('+7')) return '+7';
  const fallback = cleaned.match(/^\+\d{1,3}/);
  return fallback ? fallback[0] : '';
}

export function getBrowserCurrencySignals(phone?: string | null): {
  phonePrefix: string;
  locale: string;
  timezone: string;
} {
  let locale = '';
  let timezone = '';
  try {
    locale = navigator.language || '';
  } catch {
    locale = '';
  }
  try {
    timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  } catch {
    timezone = '';
  }
  return {
    phonePrefix: extractPhonePrefix(phone),
    locale,
    timezone,
  };
}

function makeSignalCacheKey(signals: { phonePrefix: string; locale: string; timezone: string }): string {
  return `${signals.phonePrefix}|${signals.locale}|${signals.timezone}`;
}

export function readCachedPrediction(signals: {
  phonePrefix: string;
  locale: string;
  timezone: string;
}): CurrencyPrediction | null {
  try {
    const raw = window.sessionStorage.getItem(PREDICTION_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, CurrencyPrediction>;
    const hit = map[makeSignalCacheKey(signals)];
    return hit && /^[A-Z]{3}$/.test(hit.currencyCode) ? hit : null;
  } catch {
    return null;
  }
}

function writeCachedPrediction(
  signals: { phonePrefix: string; locale: string; timezone: string },
  prediction: CurrencyPrediction,
): void {
  try {
    const raw = window.sessionStorage.getItem(PREDICTION_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, CurrencyPrediction>) : {};
    map[makeSignalCacheKey(signals)] = prediction;
    window.sessionStorage.setItem(PREDICTION_CACHE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

const predictionInFlight = new Map<string, Promise<CurrencyPrediction>>();

export async function predictGuestCurrency(signals: {
  phonePrefix: string;
  locale: string;
  timezone: string;
}): Promise<CurrencyPrediction> {
  const cached = readCachedPrediction(signals);
  if (cached) return cached;

  const key = makeSignalCacheKey(signals);
  const existing = predictionInFlight.get(key);
  if (existing) return existing;

  const promise = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 12_000);
    try {
      const res = await fetch('/api/currency/predict', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signals),
        signal: controller.signal,
      });
      const data = (await res.json().catch(() => ({}))) as Partial<CurrencyPrediction> & {
        error?: string;
      };
      if (!res.ok || !data.currencyCode) {
        throw new Error(data.error || 'Unable to predict currency right now.');
      }
      const normalized: CurrencyPrediction = {
        currencyCode: data.currencyCode.toUpperCase(),
        currencyName: data.currencyName || data.currencyCode.toUpperCase(),
        confidence: data.confidence ?? 'medium',
        reason: data.reason || 'Predicted from your phone and device settings',
      };
      writeCachedPrediction(signals, normalized);
      return normalized;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Currency prediction timed out. You can select a currency manually.');
      }
      throw err instanceof Error ? err : new Error('Unable to predict currency right now.');
    } finally {
      window.clearTimeout(timer);
      predictionInFlight.delete(key);
    }
  })();

  predictionInFlight.set(key, promise);
  return promise;
}

interface StoredRates {
  data: LiveRatesResponse;
  storedAt: number;
}

let ratesInFlight: Promise<LiveRatesResponse> | null = null;

export async function fetchLiveExchangeRates(forceRefresh = false): Promise<LiveRatesResponse> {
  if (!forceRefresh) {
    try {
      const raw = window.sessionStorage.getItem(RATES_CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredRates;
        if (parsed?.data?.rates && Date.now() - parsed.storedAt < CLIENT_RATES_TTL_MS) {
          return parsed.data;
        }
      }
    } catch {
      // Ignore cache read error
    }
  }

  if (ratesInFlight && !forceRefresh) return ratesInFlight;

  const task = (async () => {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 9_000);
    try {
      const url = forceRefresh ? '/api/currency/rates?refresh=1' : '/api/currency/rates';
      const res = await fetch(url, { signal: controller.signal });
      const data = (await res.json().catch(() => ({}))) as Partial<LiveRatesResponse> & {
        error?: string;
      };
      if (!res.ok || !data.rates) {
        throw new Error(data.error || 'Live exchange rates are temporarily unavailable.');
      }
      const normalized: LiveRatesResponse = {
        base: 'USD',
        rates: data.rates,
        provider: data.provider || 'live FX feed',
        updatedAt: data.updatedAt || new Date().toISOString().slice(0, 10),
        cached: Boolean(data.cached),
      };
      try {
        window.sessionStorage.setItem(
          RATES_CACHE_KEY,
          JSON.stringify({ data: normalized, storedAt: Date.now() } satisfies StoredRates),
        );
      } catch {
        // Ignore storage errors
      }
      return normalized;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new Error('Exchange rate lookup timed out. You can continue in USD or retry.');
      }
      throw err instanceof Error
        ? err
        : new Error('Live exchange rates are temporarily unavailable.');
    } finally {
      window.clearTimeout(timer);
      ratesInFlight = null;
    }
  })();

  ratesInFlight = task;
  return task;
}

export function getCurrencyFractionDigits(currencyCode: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currencyCode.toUpperCase()) ? 0 : 2;
}

export function convertUsdAmount(amountUsd: number, rate: number, currencyCode: string): number {
  const digits = getCurrencyFractionDigits(currencyCode);
  const raw = amountUsd * rate;
  const factor = 10 ** digits;
  return Math.round(raw * factor) / factor;
}

export function formatCurrencyAmount(
  amount: number,
  currencyCode: string,
  options?: { compact?: boolean },
): string {
  const code = currencyCode.toUpperCase();
  const digits = getCurrencyFractionDigits(code);
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency: code,
      minimumFractionDigits: digits === 0 || options?.compact ? 0 : 2,
      maximumFractionDigits: digits,
    }).format(amount);
  } catch {
    return `${code} ${amount.toLocaleString(undefined, {
      minimumFractionDigits: digits === 0 || options?.compact ? 0 : 2,
      maximumFractionDigits: digits,
    })}`;
  }
}

export function formatUnitRate(rate: number): string {
  if (rate >= 100) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(2);
  return rate.toFixed(4);
}

export function getCurrencyDisplayName(code: string, availableRates?: Record<string, number>): string {
  const upper = code.toUpperCase();
  const known = POPULAR_CURRENCIES.find((c) => c.code === upper);
  if (known) return known.name;
  try {
    if (typeof Intl.DisplayNames === 'function') {
      const display = new Intl.DisplayNames(undefined, { type: 'currency' }).of(upper);
      if (display) return display;
    }
  } catch {
    // Fallback below
  }
  return availableRates && upper in availableRates ? upper : upper;
}

export function buildCurrencyOptions(rates: Record<string, number> | null): CurrencyOption[] {
  const map = new Map<string, CurrencyOption>();
  for (const item of POPULAR_CURRENCIES) {
    if (!rates || item.code === 'USD' || item.code in rates) {
      map.set(item.code, item);
    }
  }
  if (rates) {
    for (const code of Object.keys(rates).sort()) {
      if (!map.has(code) && /^[A-Z]{3}$/.test(code)) {
        map.set(code, { code, name: getCurrencyDisplayName(code, rates) });
      }
    }
  }
  return Array.from(map.values());
}

/**
 * Formats a concise, single-line pay-at-resort currency lock summary safe for
 * storing inside Firestore's 500-char `specialRequests` field without altering rules.
 */
export function formatLockedQuoteNote(quote: LockedCurrencyQuote): string {
  if (quote.currencyCode.toUpperCase() === 'USD') {
    return `Pay at resort: ${formatCurrencyAmount(quote.baseTotalUsd, 'USD')} USD (locked)`;
  }
  const formatted = formatCurrencyAmount(quote.convertedTotal, quote.currencyCode);
  return `Pay at resort: ≈ ${formatted} ${quote.currencyCode} (1 USD = ${formatUnitRate(
    quote.exchangeRate,
  )} ${quote.currencyCode}, ${quote.rateDate})`;
}

/**
 * Extracts the pay-at-resort locked estimate line from a booking's specialRequests string,
 * if present, so "My bookings" can highlight it cleanly.
 */
export function extractLockedQuoteFromRequests(specialRequests?: string): {
  quoteLine: string | null;
  remainingRequests: string;
} {
  if (!specialRequests) return { quoteLine: null, remainingRequests: '' };
  const parts = specialRequests.split(/\s*\|\s*/);
  let quoteLine: string | null = null;
  const rest: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!quoteLine && trimmed.startsWith('Pay at resort:')) {
      quoteLine = trimmed;
    } else if (trimmed) {
      rest.push(trimmed);
    }
  }
  return { quoteLine, remainingRequests: rest.join(' | ') };
}
