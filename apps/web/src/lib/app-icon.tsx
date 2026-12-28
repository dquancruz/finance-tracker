import { RumboLogo } from '@/components/rumbo-logo';

/**
 * Shared visual for every generated app icon (favicon, apple touch icon,
 * PWA manifest icons). Rendered through `next/og`'s `ImageResponse` (Satori),
 * which only supports a subset of CSS and SVG: fixed colors, no Tailwind and
 * no CSS variables. An icon cannot follow the color scheme, so it is always
 * the light variant.
 *
 * `fullBleed` leaves the corners square, for icons that the system crops.
 */
export function AppIconMark({
  size,
  fullBleed = false,
}: {
  size: number;
  fullBleed?: boolean;
}) {
  return <RumboLogo variant="light" size={size} square={fullBleed} />;
}
