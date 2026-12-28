const TONES = { accent: 'bg-accent', warning: 'bg-warning' } as const;

/** A bar with the theme's colors; the native `<progress>` cannot be themed everywhere. */
export function Progress({
  value,
  max,
  label,
  tone = 'accent',
  className = '',
}: {
  value: number;
  max: number;
  label: string;
  tone?: keyof typeof TONES;
  className?: string;
}) {
  const shown = Math.min(Math.max(value, 0), max);
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={shown}
      aria-valuemin={0}
      aria-valuemax={max}
      className={`h-2 overflow-hidden rounded-full bg-surface-muted ${className}`}
    >
      <div
        className={`h-full rounded-full ${TONES[tone]}`}
        style={{ width: `${max > 0 ? (shown / max) * 100 : 0}%` }}
      />
    </div>
  );
}
