import { useId } from 'react';
import { useChristmas } from '~/hooks/useChristmas';
import { cn } from '~/lib/utils';

/** A bulb every 40px; the colors repeat every four bulbs (160px). */
const BULBS: [x: number, color: string][] = [
  [20, 'text-xmas-red'],
  [60, 'text-xmas-gold'],
  [100, 'text-xmas-green'],
  [140, 'text-xmas-blue'],
];

function Bulbs({ id, bulbs }: { id: string; bulbs: typeof BULBS }) {
  return (
    <svg className="absolute inset-0 size-full">
      <defs>
        <pattern id={id} width="160" height="16" patternUnits="userSpaceOnUse">
          {bulbs.map(([x, color]) => (
            <g key={x} className={cn(color, 'fill-current')}>
              <circle cx={x} cy="10.5" r="6" opacity="0.25" />
              <ellipse cx={x} cy="10.5" rx="2.8" ry="4" />
            </g>
          ))}
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}

/**
 * 꼬마전구 hanging from the bottom edge of a header during the 크리스마스
 * 테마. The parent must be `relative`; the lights hang below it.
 *
 * The wire is drawn once, and the bulbs are two layers that blink in turn by
 * opacity alone, so the browser only recomposites them. Blinking inside an
 * SVG would repaint the whole string every frame, which made the snow stutter
 * on phones while the header was on screen.
 */
export default function ChristmasLights({ className }: { className?: string }) {
  const { active } = useChristmas();
  const id = useId().replace(/:/g, '');
  if (!active) return null;
  return (
    <div
      aria-hidden
      data-testid="christmas-lights"
      className={cn(
        'pointer-events-none absolute inset-x-0 top-full z-10 h-4 overflow-hidden',
        className,
      )}
    >
      <svg className="absolute inset-0 size-full">
        <defs>
          <pattern
            id={`${id}-wire`}
            width="40"
            height="16"
            patternUnits="userSpaceOnUse"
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
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill={`url(#${id}-wire)`} />
      </svg>
      <div className="absolute inset-0 animate-bulb will-change-[opacity] motion-reduce:animate-none">
        <Bulbs id={`${id}-a`} bulbs={[BULBS[0], BULBS[2]]} />
      </div>
      <div className="absolute inset-0 animate-bulb will-change-[opacity] [animation-delay:-1.6s] motion-reduce:animate-none">
        <Bulbs id={`${id}-b`} bulbs={[BULBS[1], BULBS[3]]} />
      </div>
    </div>
  );
}
