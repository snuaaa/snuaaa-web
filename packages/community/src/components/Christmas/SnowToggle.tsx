import { Snowflake } from 'lucide-react';
import {
  useChristmas,
  usePrefersReducedMotion,
  useSnowSetting,
} from '~/hooks/useChristmas';
import { cn } from '~/lib/utils';

/** Turns the 크리스마스 snow on and off, beside the 관측 모드 toggle. */
export default function SnowToggle({ className }: { className?: string }) {
  const { active } = useChristmas();
  const { on, toggle } = useSnowSetting();
  const reducedMotion = usePrefersReducedMotion();
  // No snow falls for them anyway, so there is nothing to switch.
  if (!active || reducedMotion) return null;
  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={on}
      aria-label="눈 내리기"
      title={on ? '눈 그치게 하기' : '눈 내리게 하기'}
      className={cn(
        'flex size-11 shrink-0 items-center justify-center rounded-full text-fg-on-brand-muted transition-colors hover:text-fg-on-brand motion-reduce:transition-none',
        on && 'text-fg-on-brand',
        className,
      )}
    >
      <Snowflake className="size-5" aria-hidden />
    </button>
  );
}
