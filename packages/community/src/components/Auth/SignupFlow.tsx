import type { CSSProperties, ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';

import AuthLayout from '~/components/Auth/AuthLayout';
import { BackButton, Button } from '~/components/ui';
import AaaConstellation from '~/components/Layout/AaaConstellation';
import { cn } from '~/lib/utils';
import { gradeAssigner } from '~/utils/gradeAssigner';
import { GradeDot } from './SignupSteps';

/*
 * What both signups share around their steps: the night-sky header with
 * 삼태성 for the progress, and the done screen (signing the new member in is `hooks/useSignUp`).
 * 신입생 가입 (`pages/SignUpFreshman.tsx`) and 기존 회원 가입
 * (`pages/SignUpMember.tsx`) pass their own label, step names and steps.
 */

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

/**
 * One star per step, evenly spaced on a line slanting up to the right, like
 * 삼태성 (Orion's belt) for three steps.
 */
function beltStars(count: number): [number, number][] {
  return Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 0 : i / (count - 1);
    return [28 + t * 144, 34 - t * 20];
  });
}

/**
 * The steps as belt stars: the stars of finished steps are lit and
 * joined, the current one is larger and glows, the rest are faint.
 */
function BeltProgress({ step, total }: { step: number; total: number }) {
  const belt = beltStars(total);
  return (
    <svg viewBox="0 0 200 48" className="h-12 w-[200px]" aria-hidden>
      {belt.slice(1).map(([x, y], i) => {
        const [fromX, fromY] = belt[i];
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
      {belt.map(([x, y], i) => {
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

/**
 * The top of each signup step: a strip of night sky with the back button,
 * which signup this is, the step's name and the stars for the progress.
 */
function SignupHeader({
  label,
  stepNames,
  step,
  onBack,
}: {
  label: string;
  stepNames: string[];
  step: number;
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
        <span className="text-caption font-semibold text-fg-on-brand-muted">
          {step} / {stepNames.length}
        </span>
      </div>
      <div className="relative flex items-end justify-between gap-3 pl-4 md:pl-0">
        <div className="flex flex-col gap-0.5">
          <span className="text-caption font-semibold tracking-wide text-star-300">
            {label}
          </span>
          <span className="text-label text-fg-on-brand-muted">
            {stepNames[step - 1]}
          </span>
        </div>
        <BeltProgress step={step} total={stepNames.length} />
      </div>
    </div>
  );
}

export type SignedUp = {
  nickname: string;
  grade: number;
  /** The club number, when the member has one. */
  aaaNo?: string;
};

/**
 * 가입 완료: the AAA constellation draws itself (on mobile), then the new
 * member's club number and grade. The signup asks only what it needs, so a
 * signed-in member is pointed to 프로필 for the photo and the introduction.
 */
function SignupDone({
  member,
  note,
  loggedIn,
}: {
  member: SignedUp;
  note?: string;
  loggedIn: boolean;
}) {
  const navigate = useNavigate();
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
          <h1 className="text-title">가입이 끝났어요</h1>
          <p className="text-[15px] leading-relaxed text-navy-200 md:text-gray-700">
            {member.nickname}님, 환영해요.
          </p>
        </div>
        <dl className="grid w-full max-w-[280px] grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-lg border border-navy-700 bg-navy-900/60 px-4 py-3.5 text-left text-label md:border-border md:bg-bg">
          {member.aaaNo && (
            <>
              <dt className="font-normal text-navy-300 md:text-fg-muted">
                가입번호
              </dt>
              <dd className="font-mono font-semibold tracking-wide text-star-300 md:text-fg">
                {member.aaaNo}
              </dd>
            </>
          )}
          <dt className="font-normal text-navy-300 md:text-fg-muted">등급</dt>
          <dd className="flex items-center gap-1.5 font-semibold">
            <GradeDot grade={member.grade} className="size-3" />
            {gradeAssigner(member.grade)} ({member.grade}등급)
          </dd>
        </dl>
        {note && (
          <p className="text-caption text-navy-300 md:text-fg-muted">{note}</p>
        )}
        {loggedIn && (
          <p className="text-caption text-navy-300 md:text-fg-muted">
            프로필 사진과 자기소개는 프로필에서 채울 수 있어요.
          </p>
        )}
      </div>
      <div className="flex flex-col gap-2">
        <Button
          block
          variant="accent"
          onClick={() =>
            navigate({ to: loggedIn ? '/' : '/auth/login', replace: true })
          }
          size="lg"
          className="md:bg-primary md:text-white md:hover:bg-primary-hover"
        >
          {loggedIn ? '시작하기' : '로그인하러 가기'}
        </Button>
        {loggedIn && (
          <Button
            block
            variant="ghost"
            onClick={() =>
              navigate({
                to: '/mypage/$view',
                params: { view: 'profile' },
                replace: true,
              })
            }
            size="lg"
            className="text-star-300 hover:bg-navy-800 md:text-navy-700 md:hover:bg-primary-soft"
          >
            프로필 채우기
          </Button>
        )}
      </div>
    </div>
  );
}

/**
 * One signup: the header and the current step, or the done screen once
 * `done` is set. The first step's back goes to the signup choice.
 */
export function SignupFlow<Step extends string>({
  label,
  steps,
  step,
  onStep,
  done,
  doneNote,
  loggedIn,
  children,
}: {
  label: string;
  /** Each step's key and the name the header shows for it. */
  steps: { key: Step; name: string }[];
  step: Step;
  onStep: (step: Step) => void;
  done: SignedUp | null;
  doneNote?: string;
  loggedIn: boolean;
  children: ReactNode;
}) {
  const navigate = useNavigate();
  if (done) {
    return (
      <AuthLayout mobile="night">
        <SignupDone member={done} note={doneNote} loggedIn={loggedIn} />
      </AuthLayout>
    );
  }
  const index = steps.findIndex(({ key }) => key === step);
  const back = () => {
    if (index <= 0) navigate({ to: '/auth/signup' });
    else onStep(steps[index - 1].key);
  };
  return (
    <AuthLayout mobile="plain">
      <SignupHeader
        label={label}
        stepNames={steps.map(({ name }) => name)}
        step={index + 1}
        onBack={back}
      />
      {children}
    </AuthLayout>
  );
}
