import { MAX_INTEREST_RATE } from '@finance-tracker/finance-utils';
import type { InterestType } from '@finance-tracker/shared';

// The API stores the annual rate as a fraction (0.18); people type percentages (18).
const MAX_PERCENT = MAX_INTEREST_RATE * 100;

export type ParsedRate = { rate: number | undefined } | { error: string };

/** The value of the percentage input for a stored fraction. */
export function toPercentInput(rate: number | undefined): string {
  return rate === undefined ? '' : String(Number((rate * 100).toFixed(8)));
}

/**
 * Reads a percentage as the fraction to store. If the text is still what
 * `stored` shows, `stored` itself comes back, so that saving an untouched form
 * never counts as a rate change.
 */
export function parsePercent(text: string, stored?: number): ParsedRate {
  if (!text.trim()) return { rate: undefined };
  // A stored rate over the limit still has to be reported
  if (text === toPercentInput(stored) && stored! <= MAX_INTEREST_RATE) {
    return { rate: stored };
  }
  const percent = Number(text);
  if (!Number.isFinite(percent) || percent < 0) {
    return { error: 'Enter a valid interest rate.' };
  }
  if (percent > MAX_PERCENT) {
    return { error: `The annual interest rate cannot exceed ${MAX_PERCENT}%.` };
  }
  return { rate: Number((percent / 100).toFixed(10)) };
}

/**
 * The rate a form sends. Without interest none is sent (its input is disabled);
 * with interest it is required, because the API reads "no rate" as "unchanged".
 */
export function rateToSubmit(
  interestType: InterestType,
  text: string,
  stored?: number,
): ParsedRate {
  if (interestType === 'none') return { rate: undefined };
  if (!text.trim()) return { error: 'Enter the annual interest rate (0 is allowed).' };
  return parsePercent(text, stored);
}
