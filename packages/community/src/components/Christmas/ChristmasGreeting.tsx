import { Gift } from 'lucide-react';
import { useChristmas } from '~/hooks/useChristmas';
import { cn } from '~/lib/utils';

function message(daysLeft: number) {
  if (daysLeft > 0) return `크리스마스까지 D-${daysLeft}`;
  if (daysLeft === 0) return '오늘은 크리스마스!';
  return '따뜻한 연말 보내세요';
}

/** The home sky's greeting for the 크리스마스 테마, on the navy band. */
export default function ChristmasGreeting({
  className,
}: {
  className?: string;
}) {
  const { active, daysLeft } = useChristmas();
  if (!active) return null;
  return (
    <div
      className={cn('flex flex-wrap items-center gap-x-3 gap-y-1', className)}
    >
      <p className="[font-family:Georgia,'Times_New_Roman',serif] text-title italic text-xmas-gold [text-shadow:0_0_12px_rgb(255_207_74/0.55)] md:text-display">
        {daysLeft >= 0 ? 'Merry Christmas' : 'Happy Holidays'}
      </p>
      <span className="inline-flex items-center gap-1.5 rounded-full bg-xmas-red px-2.5 py-1 text-caption font-semibold text-white">
        <Gift className="size-3.5" aria-hidden />
        {message(daysLeft)}
      </span>
    </div>
  );
}
