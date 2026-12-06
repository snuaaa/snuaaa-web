import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';

import AuthLayout from '~/components/Auth/AuthLayout';
import { BackButton } from '~/components/ui';

function Choice({
  to,
  title,
  children,
}: {
  to: '/auth/signup/freshman' | '/auth/signup/member';
  title: string;
  children: ReactNode;
}) {
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-lg border border-border p-4 transition-colors duration-(--duration-quick) ease-night hover:border-primary hover:bg-primary-soft motion-reduce:transition-none"
    >
      <span className="flex flex-1 flex-col gap-1">
        <span className="text-[17px] font-bold text-fg">{title}</span>
        <span className="text-label leading-relaxed font-normal break-keep text-gray-700">
          {children}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-fg-muted" aria-hidden />
    </Link>
  );
}

/**
 * 회원가입: 신입생은 신입생 가입(`/auth/signup/freshman`)으로, 가입번호가 있는 정회원과
 * OB는 기존 회원 가입(`/auth/signup/member`)으로 나눈다.
 */
function SignUpChoice() {
  return (
    <AuthLayout mobile="plain">
      <div className="pt-safe-2 pl-1 md:p-0 md:pb-2">
        <BackButton
          asChild
          aria-label="로그인으로"
          className="md:-ml-3 md:size-9"
        >
          <Link to="/auth/login" />
        </BackButton>
      </div>
      <div className="flex flex-1 flex-col gap-3 px-5 pt-1 pb-8 md:p-0">
        <h1 className="mb-2 text-[22px] leading-snug font-bold tracking-[-0.4px] md:text-title">
          회원가입
        </h1>
        <Choice to="/auth/signup/freshman" title="신입생 가입">
          이번에 새로 들어온 신입생이에요. 회비를 내고 정회원에게 코드를 받으면
          가입번호가 자동으로 정해져요.
        </Choice>
        <Choice to="/auth/signup/member" title="기존 회원 가입 (정회원 · OB)">
          이미 가입번호가 있어요. 가입번호를 직접 입력해서 계정을 만들어요.
        </Choice>
      </div>
    </AuthLayout>
  );
}

export default SignUpChoice;
