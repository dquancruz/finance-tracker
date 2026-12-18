import { Injectable, Logger } from '@nestjs/common';
import type { ExchangeRates } from '@finance-tracker/finance-utils';
import type { RatesStatus } from '@finance-tracker/shared';

const RATES_API_URL = 'https://open.er-api.com/v6/latest/USD';
export const RATES_SOURCE = 'open.er-api.com';
const CACHE_TTL_MS = 60 * 60 * 1000;
/** After a failure: soon enough to recover, not on every request. */
const RETRY_TTL_MS = 5 * 60 * 1000;

const FALLBACK_RATES: ExchangeRates = {
  USD: 1,
  EUR: 0.86,
  GBP: 0.79,
  CAD: 1.36,
  AUD: 1.54,
  MXN: 18.5,
  GTQ: 7.63,
  JPY: 149,
  CHF: 0.88,
  INR: 83.5,
  BRL: 5.05,
};

interface RatesApiResponse {
  result: string;
  rates?: ExchangeRates;
  time_last_update_unix?: number;
}

/** USD-relative rates and where they come from. */
export interface RatesSnapshot {
  rates: ExchangeRates;
  source: string;
  /** When the source published them; `null` for the fixed table. */
  asOf: Date | null;
  status: RatesStatus;
}

@Injectable()
export class ExchangeRatesService {
  private readonly logger = new Logger(ExchangeRatesService.name);
  private snapshot: RatesSnapshot = {
    rates: { ...FALLBACK_RATES },
    source: 'built-in table',
    asOf: null,
    status: 'fallback',
  };
  /** The last rates the source really gave. */
  private lastLive: RatesSnapshot | null = null;
  private validUntil = 0;

  /** Rates with their source, date and whether they are live. */
  async getSnapshot(): Promise<RatesSnapshot> {
    if (Date.now() < this.validUntil) return this.snapshot;

    try {
      const response = await fetch(RATES_API_URL, { cache: 'no-store' });
      if (!response.ok) throw new Error(`Rates API ${response.status}`);
      const body = (await response.json()) as RatesApiResponse;
      if (body.result !== 'success' || !body.rates) {
        throw new Error('Rates API returned an invalid payload');
      }
      this.lastLive = {
        rates: { USD: 1, ...body.rates },
        source: RATES_SOURCE,
        asOf: body.time_last_update_unix
          ? new Date(body.time_last_update_unix * 1000)
          : new Date(),
        status: 'live',
      };
      this.snapshot = this.lastLive;
      this.validUntil = Date.now() + CACHE_TTL_MS;
    } catch (error) {
      this.logger.warn(
        `Exchange rate source failed: ${error instanceof Error ? error.message : error}`,
      );
      this.snapshot = this.lastLive
        ? { ...this.lastLive, status: 'stale' }
        : {
            rates: { ...FALLBACK_RATES },
            source: 'built-in table',
            asOf: null,
            status: 'fallback',
          };
      this.validUntil = Date.now() + RETRY_TTL_MS;
    }
    return this.snapshot;
  }

  /** Returns USD-relative rates (1 USD = rates[code]). */
  async getRates(): Promise<ExchangeRates> {
    return (await this.getSnapshot()).rates;
  }
}
