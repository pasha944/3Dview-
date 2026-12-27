import { useMemo } from 'react';
import {
  AlertCircle,
  Globe,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import {
  buildCurrencyOptions,
  convertUsdAmount,
  formatCurrencyAmount,
  formatUnitRate,
  getCurrencyDisplayName,
  type CurrencyPrediction,
  type LiveRatesResponse,
} from '../../services/currencyService';

interface CheckoutCurrencyPanelProps {
  nights: number;
  pricePerNightUsd: number;
  selectedCurrency: string;
  onSelectCurrency: (code: string) => void;
  prediction: CurrencyPrediction | null;
  predictionLoading: boolean;
  predictionError: string | null;
  isManualOverride: boolean;
  ratesData: LiveRatesResponse | null;
  ratesLoading: boolean;
  ratesError: string | null;
  onRetry: () => void;
  hasPhoneSignal: boolean;
  onEditParty?: () => void;
}

export function CheckoutCurrencyPanel({
  nights,
  pricePerNightUsd,
  selectedCurrency,
  onSelectCurrency,
  prediction,
  predictionLoading,
  predictionError,
  isManualOverride,
  ratesData,
  ratesLoading,
  ratesError,
  onRetry,
  hasPhoneSignal,
  onEditParty,
}: CheckoutCurrencyPanelProps) {
  const baseTotalUsd = nights * pricePerNightUsd;

  const currencyOptions = useMemo(
    () => buildCurrencyOptions(ratesData?.rates ?? null),
    [ratesData],
  );

  const upperCode = selectedCurrency.toUpperCase();
  const isUsd = upperCode === 'USD';
  const liveRate = isUsd ? 1 : (ratesData?.rates?.[upperCode] ?? null);
  const rateUnavailable = !isUsd && !ratesLoading && liveRate === null;

  const convertedPerNight =
    liveRate !== null ? convertUsdAmount(pricePerNightUsd, liveRate, upperCode) : null;
  const convertedTotal =
    liveRate !== null ? convertUsdAmount(baseTotalUsd, liveRate, upperCode) : null;

  const selectedName = getCurrencyDisplayName(upperCode, ratesData?.rates);
  const isShowingPredicted =
    !isManualOverride &&
    prediction !== null &&
    prediction.currencyCode.toUpperCase() === upperCode;

  return (
    <div className="space-y-3.5 rounded-sm border border-[#c5a15b]/35 bg-[#0b231f]/90 p-4 sm:p-5">
      {/* Header row: Label + manual currency selector */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.16em] text-[#c5a15b]">
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              Pay at resort estimate
            </span>
            {predictionLoading && (
              <span className="inline-flex items-center gap-1 text-[11px] text-[#c8bba7]">
                <Loader2 className="h-3 w-3 animate-spin text-[#c5a15b]" aria-hidden="true" />
                Detecting currency…
              </span>
            )}
          </div>

          {isShowingPredicted && prediction && (
            <p className="flex flex-wrap items-center gap-1.5 text-xs text-[#f3efe5]/90">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#c5a15b]" aria-hidden="true" />
              <span>
                Predicted for you:{' '}
                <strong className="font-semibold text-[#f3efe5]">
                  {prediction.currencyCode} ({prediction.currencyName})
                </strong>
              </span>
            </p>
          )}

          {isShowingPredicted && prediction?.reason && (
            <p className="text-[11px] text-[#c8bba7]/85">{prediction.reason}</p>
          )}

          {isManualOverride && (
            <p className="text-[11px] text-[#c8bba7]">
              Manual selection: {upperCode} ({selectedName})
            </p>
          )}

          {!predictionLoading && !prediction && !predictionError && !isManualOverride && (
            <p className="text-[11px] text-[#c8bba7]">
              Showing base resort currency (USD).{' '}
              {!hasPhoneSignal && onEditParty && (
                <>
                  <button
                    type="button"
                    onClick={onEditParty}
                    className="text-[#c5a15b] underline underline-offset-4 hover:text-[#f3efe5]"
                  >
                    Add phone number
                  </button>{' '}
                  for country-code detection.
                </>
              )}
            </p>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs text-[#c8bba7]">
          <span className="sr-only">Choose checkout currency</span>
          <select
            value={upperCode}
            onChange={(e) => onSelectCurrency(e.target.value)}
            aria-label="Choose checkout currency"
            className="rounded-sm border border-[#f3efe5]/22 bg-[#0f302b] px-2.5 py-1.5 text-xs font-medium text-[#f3efe5] focus:border-[#c5a15b] focus:outline-none"
          >
            {currencyOptions.map((opt) => (
              <option key={opt.code} value={opt.code}>
                {opt.code} — {opt.name}
              </option>
            ))}
            {!currencyOptions.some((o) => o.code === upperCode) && (
              <option value={upperCode}>
                {upperCode} — {selectedName}
              </option>
            )}
          </select>
        </label>
      </div>

      {/* Totals breakdown */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-[#f3efe5]/10 pt-3.5">
        <div className="space-y-0.5 text-xs text-[#c8bba7]">
          <p className="tabular-nums">
            Base rate: {nights} {nights === 1 ? 'night' : 'nights'} ×{' '}
            {formatCurrencyAmount(pricePerNightUsd, 'USD')} ={' '}
            <span className="font-medium text-[#f3efe5]">
              {formatCurrencyAmount(baseTotalUsd, 'USD')} USD
            </span>
          </p>

          {ratesLoading && !isUsd && (
            <p className="flex items-center gap-1.5 text-[11px] text-[#c8bba7]">
              <Loader2 className="h-3 w-3 animate-spin text-[#c5a15b]" aria-hidden="true" />
              Fetching live exchange rate…
            </p>
          )}

          {!isUsd && liveRate !== null && ratesData && (
            <p className="text-[11px] tabular-nums text-[#c8bba7]/85">
              Live rate: 1 USD = {formatUnitRate(liveRate)} {upperCode} ·{' '}
              {formatCurrencyAmount(convertedPerNight ?? 0, upperCode)}/night ({ratesData.provider},{' '}
              {ratesData.updatedAt})
            </p>
          )}

          {isUsd && (
            <p className="text-[11px] text-[#c8bba7]/85">
              Quoted in base USD — no exchange conversion applied.
            </p>
          )}
        </div>

        <div className="text-right">
          <p className="text-[10px] uppercase tracking-[0.14em] text-[#c8bba7]">
            {isUsd ? 'Due at check-in' : 'Locked estimate'}
          </p>
          {convertedTotal !== null ? (
            <p className="font-display text-2xl font-bold tabular-nums text-[#f3efe5]">
              {isUsd ? '' : '≈ '}
              {formatCurrencyAmount(convertedTotal, upperCode)}
              {!isUsd && (
                <span className="ml-1.5 font-sans text-xs font-medium tracking-wide text-[#c5a15b]">
                  {upperCode}
                </span>
              )}
            </p>
          ) : (
            <p className="font-display text-xl font-bold tabular-nums text-[#f3efe5]">
              {formatCurrencyAmount(baseTotalUsd, 'USD')}
              <span className="ml-1 font-sans text-xs font-medium text-[#c8bba7]">USD</span>
            </p>
          )}
        </div>
      </div>

      {/* Honest error states with retry */}
      {(predictionError || ratesError || rateUnavailable) && (
        <div className="flex flex-wrap items-start justify-between gap-2 rounded-sm border border-amber-400/35 bg-amber-950/35 px-3 py-2 text-[11px] text-amber-100">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
            <span>
              {ratesError
                ? `${ratesError} You can proceed in base USD or retry.`
                : rateUnavailable
                  ? `No live FX rate is currently available for ${upperCode}. You can pick another currency or proceed in base USD.`
                  : predictionError}
            </span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1 font-medium text-amber-200 underline underline-offset-4 hover:text-[#f3efe5]"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {/* Pay-at-resort policy note */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#f3efe5]/10 pt-2.5 text-[11px] text-[#c8bba7]">
        <p className="flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-300" aria-hidden="true" />
          <span>
            No card charged today. This estimate is locked on your confirmation receipt and settled
            at check-in.
          </span>
        </p>
        {!hasPhoneSignal && prediction && onEditParty && (
          <button
            type="button"
            onClick={onEditParty}
            className="text-[#c5a15b] underline underline-offset-4 hover:text-[#f3efe5]"
          >
            Add phone for sharper detection
          </button>
        )}
      </div>
    </div>
  );
}
