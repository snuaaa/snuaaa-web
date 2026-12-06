import { useEffect, useState, type ReactNode } from 'react';
import { Camera } from 'lucide-react';

import { Button, Field, Input, Textarea } from '~/components/ui';
import { cn } from '~/lib/utils';
import {
  AAA_NO_PATTERN,
  EMAIL_PATTERN,
  GRADE_GUIDE,
  MOBILE_PATTERN,
  NAME_PATTERN,
  SCHOOL_NO_PATTERN,
} from './signupRules';
import { GradeDot, PrivacyConsent, StepBody } from './SignupSteps';

/*
 * 기존 회원 가입 (정회원 · OB, `/auth/signup/member`): 가입 안내 → 계정
 * (`AccountStep`) → 회원 정보. The member types their own club number.
 */

export type MemberInfoValues = {
  username: string;
  email: string;
  mobile: string;
  schoolNum: string;
  major: string;
  aaaNum: string;
  introduction: string;
  profile?: File;
  /** 개인정보 수집·이용 동의, required to sign up. */
  agreePrivacy: boolean;
};

function Numbered({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="flex gap-3">
      <span className="flex size-[26px] shrink-0 items-center justify-center rounded-md bg-info-soft text-label text-navy-700">
        {n}
      </span>
      <div className="flex flex-col gap-1">
        <p className="text-[15px] font-bold">{title}</p>
        <p className="text-label leading-relaxed font-normal text-gray-700">
          {children}
        </p>
      </div>
    </div>
  );
}

/** 1 / 3: 가입 안내. */
export function MemberGuideStep({ onNext }: { onNext: () => void }) {
  return (
    <StepBody
      title={
        <>
          AAA에 오신 걸
          <br className="md:hidden" /> 환영해요
        </>
      }
      footer={
        <Button block size="lg" onClick={onNext}>
          확인했어요
        </Button>
      }
    >
      <p className="-mt-2 text-sm leading-relaxed text-gray-700">
        회원들의 개인정보 보호와 원활한 활동을 위해 가입 전에 꼭 읽어 주세요.
      </p>
      <Numbered n={1} title="실명으로 가입해 주세요">
        실명이 아니면 탈퇴 처리될 수 있어요.
      </Numbered>
      <Numbered n={2} title="등급에 따라 쓸 수 있는 기능이 달라요">
        가입번호 양식이 맞으면 해왕성(8등급), 없으면 명왕성(9등급)으로 가입돼요.
        가입번호는 양식만 확인해요.
      </Numbered>
      <ul className="ml-[38px] flex flex-col rounded-lg bg-bg px-3.5 py-1.5">
        {GRADE_GUIDE.map(({ grade, name, role }) => (
          <li key={grade} className="flex items-center gap-2.5 py-[5px]">
            <GradeDot grade={grade} />
            <span className="w-16 shrink-0 text-label">
              {grade} {name}
            </span>
            <span className="text-caption text-gray-700">{role}</span>
          </li>
        ))}
      </ul>
      <Numbered n={3} title="학번 · 학과 · 전화번호는 꼭 입력해 주세요">
        신원 확인에 쓰여요. 입력하지 않으면 9등급으로 조정돼요.
      </Numbered>
      <p className="rounded-lg border border-border px-3.5 py-3 text-label leading-relaxed font-normal text-gray-700">
        회원인데 가입번호 양식을 모르거나 등급 조정이 필요하면{' '}
        <a href="mailto:snuaaa@gmail.com" className="text-navy-700 underline">
          snuaaa@gmail.com
        </a>
        으로 문의해 주세요.
      </p>
    </StepBody>
  );
}

/** 3 / 3: 회원 정보, then 가입하기. */
export function MemberInfoStep({
  values,
  onChange,
  onSubmit,
  submitting,
  error,
}: {
  values: MemberInfoValues;
  onChange: (values: MemberInfoValues) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
}) {
  const [submitted, setSubmitted] = useState(false);
  const [preview, setPreview] = useState<string>();

  useEffect(() => {
    if (!values.profile) return setPreview(undefined);
    const url = URL.createObjectURL(values.profile);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [values.profile]);

  const set = (patch: Partial<MemberInfoValues>) =>
    onChange({ ...values, ...patch });
  const errors = {
    username: !values.username
      ? '이름을 입력해 주세요'
      : !NAME_PATTERN.test(values.username)
        ? '한글 2~6자 또는 영문 2~20자로 입력해 주세요'
        : undefined,
    email: !values.email
      ? '이메일을 입력해 주세요'
      : !EMAIL_PATTERN.test(values.email)
        ? '이메일 형식이 맞지 않아요'
        : undefined,
    mobile: !values.mobile
      ? '휴대폰 번호를 입력해 주세요'
      : !MOBILE_PATTERN.test(values.mobile)
        ? '010-0000-0000 형식으로 입력해 주세요'
        : undefined,
    schoolNum:
      values.schoolNum && !SCHOOL_NO_PATTERN.test(values.schoolNum)
        ? '두 자리 숫자로 입력해 주세요 (예: 24)'
        : undefined,
    agreePrivacy: values.agreePrivacy
      ? undefined
      : '개인정보 수집·이용에 동의해야 가입할 수 있어요',
  };
  const shown = (key: keyof typeof errors) =>
    submitted ? errors[key] : undefined;
  const aaaValid = AAA_NO_PATTERN.test(values.aaaNum);

  const submit = () => {
    setSubmitted(true);
    if (Object.values(errors).some(Boolean)) return;
    onSubmit();
  };

  return (
    <StepBody
      title="회원 정보를 알려 주세요"
      footer={
        <>
          {error && (
            <p
              role="alert"
              className="mb-2.5 text-label font-normal text-danger"
            >
              {error}
            </p>
          )}
          <Button block onClick={submit} loading={submitting} size="lg">
            가입하기
          </Button>
        </>
      }
    >
      <Field
        label="이름"
        required
        hint="실명, 한글 2~6자 또는 영문 2~20자"
        error={shown('username')}
      >
        <Input
          autoComplete="name"
          value={values.username}
          onChange={(e) => set({ username: e.target.value })}
        />
      </Field>
      <Field
        label="이메일"
        required
        hint="아이디·비밀번호를 찾을 때 쓰여요"
        error={shown('email')}
      >
        <Input
          type="email"
          autoComplete="email"
          placeholder="example@snu.ac.kr"
          value={values.email}
          onChange={(e) => set({ email: e.target.value.trim() })}
        />
      </Field>
      <Field label="휴대폰" required error={shown('mobile')}>
        <Input
          type="tel"
          autoComplete="tel"
          placeholder="010-0000-0000"
          value={values.mobile}
          onChange={(e) => set({ mobile: e.target.value.trim() })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="학번" error={shown('schoolNum')}>
          <Input
            inputMode="numeric"
            placeholder="예: 24"
            value={values.schoolNum}
            onChange={(e) => set({ schoolNum: e.target.value.trim() })}
          />
        </Field>
        <Field label="학과">
          <Input
            placeholder="예: 물리천문학부"
            value={values.major}
            onChange={(e) => set({ major: e.target.value })}
          />
        </Field>
      </div>
      <div className="flex flex-col gap-2 rounded-lg bg-bg p-3.5">
        <Field label="동아리 가입번호">
          <Input
            placeholder="동아리 회원만 입력 (예: 24AAA-12)"
            value={values.aaaNum}
            onChange={(e) => set({ aaaNum: e.target.value.trim() })}
          />
        </Field>
        {[8, 9].map((grade) => {
          const active = values.aaaNum ? (aaaValid ? 8 : 9) === grade : false;
          return (
            <p
              key={grade}
              className={cn(
                'flex items-center gap-2 text-caption leading-normal',
                active ? 'font-semibold text-fg' : 'text-gray-700',
              )}
            >
              <GradeDot grade={grade} className="size-3.5" />
              {grade === 8
                ? '양식이 맞으면 해왕성(8등급)으로 가입돼요'
                : values.aaaNum
                  ? '양식이 맞지 않으면 명왕성(9등급)으로 가입돼요'
                  : '비워 두면 명왕성(9등급)으로 가입돼요'}
            </p>
          );
        })}
      </div>
      <div className="h-px bg-gray-100" />
      <p className="text-label text-fg-muted">
        선택 입력 · 나중에 프로필에서 바꿀 수 있어요
      </p>
      <div className="flex items-center gap-3.5">
        <span className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 text-gray-400">
          {preview ? (
            <img
              src={preview}
              alt="고른 프로필 사진"
              className="size-full object-cover"
            />
          ) : (
            <Camera className="size-6" strokeWidth={1.8} aria-hidden />
          )}
        </span>
        <label
          htmlFor="signup-profile"
          className="flex h-10 cursor-pointer items-center rounded-md border border-gray-300 px-3.5 text-sm font-semibold hover:bg-gray-50"
        >
          {preview ? '다른 사진 고르기' : '프로필 사진 선택'}
        </label>
        <input
          id="signup-profile"
          type="file"
          accept="image/*"
          className="sr-only"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) set({ profile: file });
            e.target.value = '';
          }}
        />
      </div>
      <Field label="자기소개">
        <Textarea
          rows={3}
          placeholder="관심 있는 천체, 관측 경험 등"
          value={values.introduction}
          onChange={(e) => set({ introduction: e.target.value })}
        />
      </Field>
      <PrivacyConsent
        items="이름, 이메일, 휴대폰 번호, 학번, 학과, 아이디"
        checked={values.agreePrivacy}
        onChange={(agreePrivacy) => set({ agreePrivacy })}
        error={shown('agreePrivacy')}
      />
    </StepBody>
  );
}
