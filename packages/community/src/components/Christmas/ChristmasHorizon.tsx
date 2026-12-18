import { useChristmas } from '~/hooks/useChristmas';
import { cn } from '~/lib/utils';

/** [x, height] of each pine on the 400-wide horizon; the tall one is decorated. */
const PINES: [number, number][] = [
  [8, 22],
  [22, 30],
  [34, 18],
  [58, 26],
  [74, 34],
  [90, 20],
  [112, 28],
  [130, 18],
  [150, 24],
  [176, 20],
  [196, 26],
  [244, 22],
  [262, 30],
  [280, 18],
  [300, 26],
  [318, 34],
  [336, 22],
  [356, 28],
  [374, 18],
  [392, 26],
];
const TREE_X = 220;
const ORNAMENTS: [x: number, y: number, color: string][] = [
  [216, 30, 'fill-xmas-red'],
  [225, 24, 'fill-xmas-gold'],
  [212, 40, 'fill-xmas-blue'],
  [229, 36, 'fill-xmas-green'],
  [220, 46, 'fill-xmas-gold'],
  [208, 50, 'fill-xmas-red'],
  [233, 49, 'fill-xmas-blue'],
];

function pine(x: number, h: number) {
  const w = h * 0.42;
  return `M${x} ${60 - h - 12} L${x + w} ${60 - 12} L${x - w} ${60 - 12} Z`;
}

/**
 * A snowy hill of pines, with one decorated tree, along the bottom of the
 * home sky during the 크리스마스 테마. The drift is the page color, so the
 * sky seems to end in snow.
 */
export default function ChristmasHorizon({
  className,
}: {
  className?: string;
}) {
  const { active } = useChristmas();
  if (!active) return null;
  return (
    <div
      aria-hidden
      data-testid="christmas-horizon"
      className={cn('pointer-events-none relative h-14 md:h-20', className)}
    >
      {/* The hill repeats sideways at its own aspect, centered on the tree. */}
      <div className="absolute inset-0 flex justify-center overflow-x-clip">
        {[-2, -1, 0, 1, 2].map((copy) => (
          <Hill key={copy} decorated={copy === 0} />
        ))}
      </div>
    </div>
  );
}

function Hill({ decorated }: { decorated: boolean }) {
  return (
    <svg
      viewBox="0 0 440 60"
      className="-mx-px h-full w-auto shrink-0 overflow-visible"
    >
      {PINES.map(([x, h]) => (
        <path key={x} d={pine(x, h)} className="fill-navy-950/80" />
      ))}
      {decorated && (
        <>
          {/* The 동아리 tree, with a star on top. */}
          <path d={pine(TREE_X, 50)} className="fill-xmas-green" />
          <path d={pine(TREE_X, 50)} className="fill-navy-950/35" />
          {ORNAMENTS.map(([x, y, color]) => (
            <circle
              key={`${x}-${y}`}
              cx={x}
              cy={y}
              r="1.8"
              className={cn(color, 'animate-bulb motion-reduce:animate-none')}
              style={{ animationDelay: `${-(x % 5) * 0.4}s` }}
            />
          ))}
          <path
            d="M220 -6 L222 -1 L227 -1 L223 2 L224.5 7 L220 4 L215.5 7 L217 2 L213 -1 L218 -1 Z"
            className="fill-xmas-gold"
            style={{ filter: 'drop-shadow(0 0 4px var(--color-xmas-gold))' }}
          />
        </>
      )}
      <path
        d="M0 50 Q60 42 130 48 T260 46 T440 50 L440 60 L0 60 Z"
        className="fill-bg"
      />
    </svg>
  );
}
