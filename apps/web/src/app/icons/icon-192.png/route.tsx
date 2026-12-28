import { ImageResponse } from 'next/og';
import { AppIconMark } from '@/lib/app-icon';

export const runtime = 'edge';

export function GET() {
  const size = 192;
  return new ImageResponse(<AppIconMark size={size} fullBleed />, {
    width: size,
    height: size,
  });
}
