import { Sparkles } from 'lucide-react';
import { useChristmas } from '~/hooks/useChristmas';
import { cn } from '~/lib/utils';

function message(daysLeft: number) {
  if (daysLeft > 0) return `크리스마스까지 D-${daysLeft}`;
  if (daysLeft === 0) return '오늘은 크리스마스예요';
  return '따뜻한 연말 보내세요';
}

/** The home sky's one line for the 크리스마스 테마, on the navy band. */
export default function ChristmasGreeting({
  className,
}: {
  className?: string;
}) {
  const { active, daysLeft } = useChristmas();
  if (!active) return null;
  return (
    <p
      className={cn(
        'flex items-center gap-2 text-caption text-fg-on-brand-muted',
        className,
      )}
    >
      <Sparkles className="size-4 text-star-300" aria-hidden />
      <span className="font-semibold text-star-200">
        {daysLeft >= 0 ? 'Merry Christmas' : 'Happy Holidays'}
      </span>
      <span aria-hidden>·</span>
      <span>{message(daysLeft)}</span>
    </p>
  );
}
