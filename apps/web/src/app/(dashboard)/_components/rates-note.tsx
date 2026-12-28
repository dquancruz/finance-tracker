import type { IRatesInfo } from '@finance-tracker/shared';
import { formatDay, formatRate } from '@/lib/analytics-format';

function warning(rates: IRatesInfo): string | null {
  if (rates.status === 'stale' && rates.asOf) {
    return `The exchange-rate source is not responding: these rates are from ${formatDay(rates.asOf)}.`;
  }
  if (rates.status === 'fallback') {
    return 'The exchange-rate source could not be reached: these are approximate fixed rates.';
  }
  return null;
}

/** Which rates turned the amounts in other currencies into the display one. */
export function RatesNote({ rates }: { rates: IRatesInfo }) {
  if (rates.used.length === 0) return null;
  const note = warning(rates);
  const when = rates.asOf ? formatDay(rates.asOf) : 'approximate';

  return (
    <section
      aria-label='Exchange rates used'
      className='mt-3 text-xs text-muted-foreground'
    >
      <p>
        Converted at{' '}
        {rates.used.map((used, index) => (
          <span key={used.from}>
            {index > 0 && '; '}
            <span className='tabular-nums'>
              {used.from} → {used.to} at {formatRate(used.rate)}
            </span>
          </span>
        ))}
        , {when} ({rates.source}).
      </p>
      {note && (
        <p
          role='status'
          className='mt-2 rounded-lg border border-warning/40 bg-warning-muted px-3 py-2 text-sm text-warning'
        >
          {note}
        </p>
      )}
    </section>
  );
}
