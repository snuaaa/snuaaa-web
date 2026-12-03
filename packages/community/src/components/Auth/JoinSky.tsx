import type { CSSProperties } from 'react';

import { BackButton, Button } from '~/components/ui';
import AaaConstellation from '~/components/Layout/AaaConstellation';
import { cn } from '~/lib/utils';
import { gradeAssigner } from '~/utils/gradeAssigner';
import { GradeDot } from './SignupSteps';

// x%, y%, size px, opacity
const STARS: [number, number, number, number][] = [
  [6, 18, 1.5, 0.7],
  [14, 62, 1, 0.4],
  [24, 30, 1, 0.5],
  [33, 80, 1, 0.3],
  [41, 12, 2, 0.8],
  [57, 70, 1, 0.4],
  [66, 22, 1, 0.5],
  [74, 88, 1.5, 0.4],
  [83, 10, 1, 0.6],
  [91, 52, 2, 0.7],
  [97, 26, 1, 0.4],
  [48, 44, 1, 0.3],
];

/** Small stars that twinkle, each on its own beat. */
function TwinklingStars() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      {STARS.map(([x, y, size, opacity], i) => (
        <span
          key={i}
          className="absolute animate-twinkle rounded-full bg-white motion-reduce:animate-none"
          style={
            {
              left: `${x}%`,
              top: `${y}%`,
              width: size,
              height: size,
              opacity,
              '--star-opacity': opacity,
              animationDelay: `${(i * 0.7) % 4}s`,
              animationDuration: `${3 + (i % 3)}s`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function starPoints(x: number, y: number, r: number) {
  return Array.from({ length: 10 }, (_, i) => {
    const radius = i % 2 === 0 ? r : r * 0.42;
    const angle = -Math.PI / 2 + (i * Math.PI) / 5;
    return `${(x + radius * Math.cos(angle)).toFixed(1)},${(y + radius * Math.sin(angle)).toFixed(1)}`;
  }).join(' ');
}

/** 삼태성 (Orion's belt): one star per step, slanting up to the right. */
const BELT: [number, number][] = [
  [28, 34],
  [100, 24],
  [172, 14],
];

/**
 * The steps as the three belt stars: the stars of finished steps are lit and
 * joined, the current one is larger and glows, the rest are faint.
 */
function BeltProgress({ step }: { step: number }) {
  return (
    <svg viewBox="0 0 200 48" className="h-12 w-[200px]" aria-hidden>
      {BELT.slice(1).map(([x, y], i) => {
        const [fromX, fromY] = BELT[i];
        const lit = i + 2 <= step;
        return (
          <line
            key={x}
            x1={fromX}
            y1={fromY}
            x2={x}
            y2={y}
            strokeWidth={1.5}
            strokeLinecap="round"
            strokeDasharray={lit ? undefined : '2 5'}
            className={cn(
              'transition-colors duration-(--duration-slow) ease-night motion-reduce:transition-none',
              lit ? 'stroke-star-300/70' : 'stroke-navy-500',
            )}
          />
        );
      })}
      {BELT.map(([x, y], i) => {
        const n = i + 1;
        const current = n === step;
        const done = n < step;
        return (
          <g
            key={x}
            style={
              current
                ? { filter: 'drop-shadow(0 0 6px var(--color-star-400))' }
                : undefined
            }
          >
            <polygon
              points={starPoints(x, y, current ? 11 : 8)}
              strokeLinejoin="round"
              className={cn(
                'transition-colors duration-(--duration-slow) ease-night motion-reduce:transition-none',
                current || done ? 'fill-star-300' : 'fill-navy-500',
              )}
            />
          </g>
        );
      })}
    </svg>
  );
}

const STEP_NAMES = ['나를 소개해요', '계정을 만들어요', '회비를 내요'];

/**
 * The top of each 신입생 가입 step: a strip of night sky with the back
 * button, the step's name and 삼태성 for the progress (left out without
 * `step`).
 */
export function JoinSkyHeader({
  step,
  onBack,
}: {
  step?: number;
  onBack: () => void;
}) {
  return (
    <div className="relative isolate mb-5 overflow-hidden bg-surface-brand pt-safe-2 pr-5 pb-4 pl-1 text-fg-on-brand md:-mx-8 md:-mt-7 md:mb-5 md:px-8 md:pt-5">
      <TwinklingStars />
      <div className="relative flex items-center justify-between">
        <BackButton
          aria-label="이전"
          onClick={onBack}
          className="text-fg-on-brand md:-ml-3 md:size-9"
        />
        {step && (
          <span className="text-caption font-semibold text-fg-on-brand-muted">
            {step} / {BELT.length}
          </span>
        )}
      </div>
      <div className="relative flex items-end justify-between gap-3 pl-4 md:pl-0">
        <div className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold tracking-wide text-star-300">
            AAA 신입생 가입
          </span>
          {step && (
            <span className="text-label text-fg-on-brand-muted">
              {STEP_NAMES[step - 1]}
            </span>
          )}
        </div>
        {step ? <BeltProgress step={step} /> : <span className="h-12" />}
      </div>
    </div>
  );
}

/**
 * 가입 완료: the AAA constellation draws itself, and the new member's club
 * number is shown like a star's catalog entry.
 */
export function JoinDoneStep({
  nickname,
  grade,
  aaaNo,
  loggedIn,
  onStart,
}: {
  nickname: string;
  grade: number;
  aaaNo: string;
  loggedIn: boolean;
  onStart: () => void;
}) {
  return (
    <div className="flex flex-1 flex-col px-4 pb-safe-7 text-fg-on-brand md:p-0 md:text-fg">
      <div className="flex flex-1 flex-col items-center justify-center gap-5 px-3 text-center md:py-6">
        {/* On desktop the sky beside the card already draws it. */}
        <AaaConstellation
          label="AAA 별자리"
          className="h-36 text-star-300 md:hidden"
          strokeWidth={3}
        />
        <div className="flex flex-col gap-2">
          <h1 className="text-title">밤하늘에 새 별이 떴어요</h1>
          <p className="text-[15px] leading-relaxed text-navy-200 md:text-gray-700">
            {nickname}님, AAA에 온 걸 환영해요.
            <br />
            맑은 밤, 관측에서 만나요.
          </p>
        </div>
        <dl className="grid w-full max-w-[280px] grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-navy-700 bg-navy-900/60 px-4 py-3.5 text-left text-label md:border-border md:bg-bg">
          <dt className="font-normal text-navy-300 md:text-fg-muted">
            가입번호
          </dt>
          <dd className="font-mono font-semibold tracking-wide text-star-300 md:text-fg">
            {aaaNo}
          </dd>
          <dt className="font-normal text-navy-300 md:text-fg-muted">등급</dt>
          <dd className="flex items-center gap-1.5 font-semibold">
            <GradeDot grade={grade} className="size-3" />
            {gradeAssigner(grade)} ({grade}등급)
          </dd>
        </dl>
        <p className="text-caption text-navy-300 md:text-fg-muted">
          동아리방에서 자기소개서 쓰는 것, 잊지 마세요!
        </p>
      </div>
      <Button
        block
        variant="accent"
        onClick={onStart}
        size="lg"
        className="md:bg-primary md:text-white md:hover:bg-primary-hover"
      >
        {loggedIn ? '시작하기' : '로그인하러 가기'}
      </Button>
    </div>
  );
}
