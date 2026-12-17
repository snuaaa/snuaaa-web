import { useChristmas } from '~/hooks/useChristmas';
import { cn } from '~/lib/utils';

const BULBS = [
  'fill-xmas-red',
  'fill-xmas-gold',
  'fill-xmas-green',
  'fill-xmas-blue',
] as const;
/** Enough 40px segments for the widest page; the rest is clipped. */
const SEGMENTS = 64;

/**
 * 꼬마전구 hanging from the bottom edge of a header during the 크리스마스
 * 테마. The parent must be `relative`; the lights hang below it.
 */
export default function ChristmasLights({ className }: { className?: string }) {
  const { active } = useChristmas();
  if (!active) return null;
  return (
    <div
      aria-hidden
      data-testid="christmas-lights"
      className={cn(
        'pointer-events-none absolute inset-x-0 top-full z-10 flex h-4 overflow-hidden',
        className,
      )}
    >
      {Array.from({ length: SEGMENTS }, (_, i) => (
        <svg
          key={i}
          viewBox="0 0 40 16"
          className="h-4 w-10 shrink-0 overflow-visible"
        >
          <path
            d="M0 1 Q20 9 40 1"
            fill="none"
            strokeWidth="1"
            className="stroke-navy-700"
          />
          <rect
            x="18.5"
            y="4"
            width="3"
            height="3"
            rx="0.5"
            className="fill-navy-500"
          />
          <ellipse
            cx="20"
            cy="10.5"
            rx="2.8"
            ry="4"
            className={cn(
              BULBS[i % BULBS.length],
              'animate-bulb motion-reduce:animate-none',
            )}
            style={{
              animationDelay: `${-((i * 7) % 11) * 0.3}s`,
              filter: 'drop-shadow(0 0 3px currentColor)',
            }}
          />
        </svg>
      ))}
    </div>
  );
}
