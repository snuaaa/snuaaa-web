import { useState } from 'react';
import { Check, Copy } from 'lucide-react';

import { Button, Chip, Field, Input } from '~/components/ui';
import { cn } from '~/lib/utils';
import { COURSES, type Course } from '~/services/AuthService';
import { StepBody } from './SignupSteps';
import { MOBILE_PATTERN, NAME_PATTERN } from './signupRules';

export const SNU_EMAIL_DOMAIN = '@snu.ac.kr';
const ENTRANCE_YEAR_PATTERN = /^[0-9]{4}$/;
const EMAIL_ID_PATTERN = /^[A-Za-z0-9._%+-]{1,54}$/;

export type JoinInfoValues = {
  name: string;
  course: Course | '';
  entranceYear: string;
  major: string;
  emailId: string;
  mobile: string;
};

export type JoinPayValues = {
  agreePrivacy: boolean;
  agreeIntroduction: boolean;
  code: string;
};

/** 1 / 3: 이름, 과정, 입학년도, 학과, SNU 메일, 휴대폰. */
export function JoinInfoStep({
  values,
  onChange,
  onNext,
}: {
  values: JoinInfoValues;
  onChange: (values: JoinInfoValues) => void;
  onNext: () => void;
}) {
  const [submitted, setSubmitted] = useState(false);
  const set = (patch: Partial<JoinInfoValues>) =>
    onChange({ ...values, ...patch });
  const errors = {
    name: !NAME_PATTERN.test(values.name.trim())
      ? '실명을 한글 2~6자 또는 영문 2~20자로 입력해 주세요'
      : undefined,
    course: !values.course ? '과정을 골라 주세요' : undefined,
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
    if (Object.values(errors).some(Boolean)) return;
    onNext();
  };

  return (
    <StepBody
      title={
        <>
          AAA 신입생 가입을
          <br className="md:hidden" /> 환영해요
        </>
      }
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
      <div className="flex flex-col gap-1.5">
        <p id="join-course" className="text-label text-fg">
          과정
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        </p>
        <div
          role="radiogroup"
          aria-labelledby="join-course"
          className="flex gap-2"
        >
          {COURSES.map((course) => (
            <Chip
              key={course}
              role="radio"
              aria-checked={values.course === course}
              selected={values.course === course}
              onClick={() => set({ course })}
            >
              {course === '기타' ? '기타 (교환·교류 등)' : course}
            </Chip>
          ))}
        </div>
        {shown('course') && (
          <p className="text-caption leading-snug text-danger">
            {shown('course')}
          </p>
        )}
      </div>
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
              set({ emailId: e.target.value.trim().replace(/@.*$/, '') })
            }
          />
          <span className="shrink-0 text-sm text-gray-700">
            {SNU_EMAIL_DOMAIN}
          </span>
        </div>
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
    </StepBody>
  );
}

function CheckRow({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: string;
}) {
  return (
    <label className="flex items-center gap-2 text-sm">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-primary"
      />
      {children}
    </label>
  );
}

/** A value with a button that copies it, e.g. the account number. */
function CopyRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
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
 * 3 / 3: the consents, then (once both are checked) the fee and the club
 * account, and the code a member types after seeing the transfer.
 */
export function JoinPayStep({
  values,
  onChange,
  onSubmit,
  submitting,
  error,
  fee,
  account,
  depositor,
}: {
  values: JoinPayValues;
  onChange: (values: JoinPayValues) => void;
  onSubmit: () => void;
  submitting: boolean;
  error: string | null;
  fee: number | null;
  account: string | null;
  /** The name to send the fee under, e.g. 신입 홍길동 26. */
  depositor: string;
}) {
  const [submitted, setSubmitted] = useState(false);
  const set = (patch: Partial<JoinPayValues>) =>
    onChange({ ...values, ...patch });
  const agreed = values.agreePrivacy && values.agreeIntroduction;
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
        <p className="text-label">개인정보 수집·이용 동의 (필수)</p>
        <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption leading-normal text-gray-700">
          <dt className="text-fg-muted">항목</dt>
          <dd>이름, 과정, 입학년도, 학과, SNU 메일, 휴대폰 번호, 아이디</dd>
          <dt className="text-fg-muted">목적</dt>
          <dd>회원 확인과 동아리 활동 연락</dd>
          <dt className="text-fg-muted">열람</dt>
          <dd>휴대폰 번호는 임원진(토성 이상)만 볼 수 있어요</dd>
          <dt className="text-fg-muted">보관</dt>
          <dd>
            휴대폰 번호는 암호화해서 보관하고, 탈퇴하면 연락처를 바로 지워요
          </dd>
        </dl>
        <p className="text-caption leading-normal text-fg-muted">
          동의하지 않을 수 있지만, 그러면 가입할 수 없어요.
        </p>
        <CheckRow
          checked={values.agreePrivacy}
          onChange={(agreePrivacy) => set({ agreePrivacy })}
        >
          위 내용에 동의해요
        </CheckRow>
      </div>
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
          회비{' '}
          <strong>
            {fee
              ? `${fee.toLocaleString('ko-KR')}원`
              : '금액은 임원에게 물어봐 주세요'}
          </strong>
          을 아래 계좌로 보내 주세요.
        </p>
        {account ? (
          <CopyRow label="동아리 계좌" value={account} />
        ) : (
          <p className="text-label font-normal text-gray-700">
            계좌는 임원에게 물어봐 주세요.
          </p>
        )}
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
