import { useChristmas } from '~/hooks/useChristmas';
import { cn } from '~/lib/utils';

/** A small Santa hat for the header's profile circle during the 크리스마스 테마. */
export default function SantaHat({ className }: { className?: string }) {
  const { active } = useChristmas();
  if (!active) return null;
  return (
    <svg
      viewBox="0 0 24 20"
      aria-hidden
      data-testid="santa-hat"
      className={cn('pointer-events-none absolute', className)}
    >
      <path
        d="M3 15 C5 7 10 2 16 3 C19 3.5 21 6 21.5 9 L19 9.5 C18 7 16.5 6.5 15.5 7 C17 10 18 13 18.5 15 Z"
        className="fill-danger"
      />
      <rect
        x="1.5"
        y="14"
        width="18.5"
        height="4.5"
        rx="2.25"
        className="fill-white"
      />
      <circle cx="21" cy="10" r="2.5" className="fill-white" />
    </svg>
  );
}
