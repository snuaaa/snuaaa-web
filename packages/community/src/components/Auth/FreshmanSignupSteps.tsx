import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

import { Button, Field, Input } from '~/components/ui';
import { cn } from '~/lib/utils';
import {
  CLUB_ACCOUNT_NUMBER,
  CLUB_BANK,
  FRESHMAN_FEE,
} from '~/constants/signup';
import { CheckRow, GuideStep, Numbered, StepBody } from './SignupSteps';
import { EmailVerification } from './EmailVerification';
import { MOBILE_PATTERN, NAME_PATTERN } from './signupRules';

/*
 * 신입생 가입 (`/auth/signup/freshman`): 가입 안내와 동의 (`GuideStep`) →
 * 계정 (`AccountStep`) → 회원 정보 → 회비와 코드. The API gives the club number.
 */

export const SNU_EMAIL_DOMAIN = '@snu.ac.kr';
const ENTRANCE_YEAR_PATTERN = /^[0-9]{4}$/;
const EMAIL_ID_PATTERN = /^[A-Za-z0-9._%+-]{1,54}$/;

export type FreshmanInfoValues = {
  name: string;
  entranceYear: string;
  major: string;
  emailId: string;
  /** Set once the SNU email is verified; changing the email clears it. */
  emailToken: string;
  mobile: string;
};

export type FreshmanPayValues = {
  agreeIntroduction: boolean;
  code: string;
};

/** 1 / 4: 가입 안내와 개인정보 동의. */
export function FreshmanGuideStep({
  agreed,
  onAgree,
  onNext,
}: {
  agreed: boolean;
  onAgree: (agreed: boolean) => void;
  onNext: () => void;
}) {
  return (
    <GuideStep
      title="신입생 가입 안내"
      consentItems="이름, 입학년도, 학과, SNU 메일, 휴대폰 번호, 아이디"
      agreed={agreed}
      onAgree={onAgree}
      onNext={onNext}
    >
      <Numbered n={1} title="실명으로 가입해 주세요">
        실명이 아니면 탈퇴 처리될 수 있어요.
      </Numbered>
      <Numbered n={2} title="회비를 내면 정회원이 코드를 입력해 줘요">
        마지막 단계에서 회비 {FRESHMAN_FEE.toLocaleString('ko-KR')}원을 동아리
        계좌로 보내고, 이체 화면을 정회원에게 보여 주세요.
      </Numbered>
      <Numbered n={3} title="가입한 뒤 자기소개서를 써 주세요">
        동아리방에서 종이 자기소개서를 써 주세요.
      </Numbered>
    </GuideStep>
  );
}

/** 3 / 4: 이름, 입학년도, 학과, SNU 메일, 휴대폰. */
export function FreshmanInfoStep({
  values,
  onChange,
  onNext,
}: {
  values: FreshmanInfoValues;
  onChange: (values: FreshmanInfoValues) => void;
  onNext: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const set = (patch: Partial<FreshmanInfoValues>) =>
    onChange({ ...values, ...patch });
  const errors = {
    name: !NAME_PATTERN.test(values.name.trim())
      ? '실명을 한글 2~6자 또는 영문 2~20자로 입력해 주세요'
      : undefined,
    entranceYear: !ENTRANCE_YEAR_PATTERN.test(values.entranceYear)
      ? '입학년도 네 자리를 입력해 주세요 (예: 2026)'
      : undefined,
    major: !values.major.trim() ? '학과를 입력해 주세요' : undefined,
    emailId: !EMAIL_ID_PATTERN.test(values.emailId)
      ? '@ 앞부분만 입력해 주세요'
      : undefined,
    mobile: !MOBILE_PATTERN.test(values.mobile)
      ? '010-0000-0000 형식으로 입력해 주세요'
      : undefined,
  };
  const shown = (key: keyof typeof errors) =>
    submitted ? errors[key] : undefined;

  const next = () => {
    setSubmitted(true);
    if (Object.values(errors).some(Boolean) || !values.emailToken) return;
    onNext();
  };

  return (
    <StepBody
      title="회원 정보를 알려 주세요"
      footer={
        <Button block onClick={next} size="lg">
          다음
        </Button>
      }
    >
      <Field
        label="이름"
        required
        hint="실명으로 입력해 주세요"
        error={shown('name')}
      >
        <Input
          autoComplete="name"
          value={values.name}
          onChange={(e) => set({ name: e.target.value })}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="입학년도" required error={shown('entranceYear')}>
          <Input
            inputMode="numeric"
            placeholder="예: 2026"
            maxLength={4}
            value={values.entranceYear}
            onChange={(e) => set({ entranceYear: e.target.value.trim() })}
          />
        </Field>
        <Field label="학과" required error={shown('major')}>
          <Input
            placeholder="예: 물리천문학부"
            value={values.major}
            onChange={(e) => set({ major: e.target.value })}
          />
        </Field>
      </div>
      <Field label="SNU 메일" required error={shown('emailId')}>
        <div className="flex items-center gap-2">
          <Input
            autoComplete="username"
            autoCapitalize="none"
            placeholder="mysnu 아이디"
            value={values.emailId}
            onChange={(e) =>
              set({
                emailId: e.target.value.trim().replace(/@.*$/, ''),
                emailToken: '',
              })
            }
          />
          <span className="shrink-0 text-sm text-gray-700">
            {SNU_EMAIL_DOMAIN}
          </span>
        </div>
      </Field>
      <EmailVerification
        email={values.emailId + SNU_EMAIL_DOMAIN}
        valid={!errors.emailId}
        verified={Boolean(values.emailToken)}
        onVerified={(emailToken) => set({ emailToken })}
        required={submitted}
      />
      <Field label="휴대폰" required error={shown('mobile')}>
        <Input
          type="tel"
          autoComplete="tel"
          placeholder="010-0000-0000"
          value={values.mobile}
          onChange={(e) => set({ mobile: e.target.value.trim() })}
        />
      </Field>
    </StepBody>
  );
}

/** A value with a button that copies it, e.g. the account number. */
function CopyRow({
  label,
  value,
  copyValue = value,
}: {
  label: string;
  value: string;
  /** What the button copies, when not the shown text. */
  copyValue?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(copyValue);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="flex min-w-0 flex-col">
        <span className="text-caption text-fg-muted">{label}</span>
        <span className="text-[15px] font-bold break-all">{value}</span>
      </div>
      <button
        type="button"
        onClick={copy}
        aria-label={`${label} 복사`}
        className="flex size-9 shrink-0 items-center justify-center rounded-md border border-border text-gray-700 hover:bg-gray-50"
      >
        {copied ? (
          <Check className="size-4" aria-hidden />
        ) : (
          <Copy className="size-4" aria-hidden />
        )}
      </button>
    </div>
  );
}

/**
 * 4 / 4: the promise to write the 자기소개서, then (once checked) the fee
 * and the club account, and the code a member types after seeing the
 * transfer.
 */
export function FreshmanPayStep({
  values,
  onChange,
  onSubmit,
  submitting,
  error,
  depositor,
}: {
  values: FreshmanPayValues;
  onChange: (values: FreshmanPayValues) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  /** The name to send the fee under, e.g. 신입 홍길동 26. */
  depositor: string;
}) {
  const [submitted, setSubmitted] = useState(false);
  const set = (patch: Partial<FreshmanPayValues>) =>
    onChange({ ...values, ...patch });
  const agreed = values.agreeIntroduction;
  const codeError =
    submitted && !values.code.trim() ? '코드를 입력해 주세요' : undefined;

  const submit = () => {
    setSubmitted(true);
    if (!agreed || !values.code.trim()) return;
    onSubmit();
  };

  return (
    <StepBody
      title="회비를 내고 가입을 마쳐요"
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
          <Button
            block
            onClick={submit}
            loading={submitting}
            disabled={!agreed}
            size="lg"
          >
            확인
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-2 rounded-lg border border-border p-3.5">
        <p className="text-label">자기소개서 작성 (필수)</p>
        <p className="text-caption leading-normal text-gray-700">
          가입한 뒤 동아리방에서 종이 자기소개서를 꼭 써 주세요.
        </p>
        <CheckRow
          checked={values.agreeIntroduction}
          onChange={(agreeIntroduction) => set({ agreeIntroduction })}
        >
          가입 후 자기소개서를 쓸게요
        </CheckRow>
      </div>

      <div
        className={cn(
          'flex flex-col gap-3 rounded-lg bg-bg p-3.5',
          !agreed && 'hidden',
        )}
      >
        <p className="text-[15px] leading-relaxed">
          회비 <strong>{FRESHMAN_FEE.toLocaleString('ko-KR')}원</strong>을 아래
          계좌로 보내 주세요.
        </p>
        <CopyRow
          label="동아리 계좌"
          value={`${CLUB_BANK} ${CLUB_ACCOUNT_NUMBER}`}
          copyValue={CLUB_ACCOUNT_NUMBER}
        />
        <CopyRow label="보내는 분 이름" value={depositor} />
        <p className="text-caption leading-normal text-gray-700">
          이체한 화면을 동아리 정회원에게 보여 주면, 정회원이 아래에 코드를
          입력해 줘요.
        </p>
        <Field label="코드" required error={codeError}>
          <Input
            type="password"
            inputMode="numeric"
            autoComplete="off"
            value={values.code}
            onChange={(e) => set({ code: e.target.value })}
          />
        </Field>
      </div>
    </StepBody>
  );
}
