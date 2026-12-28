const COLORS = {
  light: { bg: '#1F5C45', stroke: '#FFFFFF', dot: '#C7843A' },
  dark: { bg: '#8C86FF', stroke: '#0E0D1A', dot: '#BEF264' },
} as const;

/** At this size and below the lines are thicker, or they blur. */
const SMALL = 60;

/** The Rumbo mark: a starting point, a slight dip and a climb that ends in an arrow. */
export function RumboLogo({
  variant,
  size,
  square = false,
}: {
  variant: keyof typeof COLORS;
  size: number;
  square?: boolean;
}) {
  const { bg, stroke, dot } = COLORS[variant];
  const strokeWidth = size <= SMALL ? 6.5 : 5;
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
    >
      <rect width="64" height="64" rx={square ? 0 : 15} fill={bg} />
      <path
        d="M14 46 L26 33 L34 40 L47 19"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M37 18 L48 17 L49 28"
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="14" cy="46" r={size <= SMALL ? 5.5 : 4} fill={dot} />
    </svg>
  );
}

/** Mark and name, in the variant of the color scheme. */
export function RumboBrand({ size = 28 }: { size?: number }) {
  return (
    <span className="flex items-center gap-2">
      <span className="dark:hidden">
        <RumboLogo variant="light" size={size} />
      </span>
      <span className="hidden dark:block">
        <RumboLogo variant="dark" size={size} />
      </span>
      <span className="font-display text-lg font-semibold tracking-tight text-foreground">
        Rumbo
      </span>
    </span>
  );
}
