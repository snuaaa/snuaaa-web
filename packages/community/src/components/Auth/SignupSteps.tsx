import { useEffect, useId, useState, type ReactNode } from 'react';
import { isAxiosError } from 'axios';
import { Camera } from 'lucide-react';

import { Button, Field, Input } from '~/components/ui';
import { cn } from '~/lib/utils';
import AuthService from '~/services/AuthService';
import { GRADE_DOTS, ID_PATTERN, PASSWORD_PATTERN } from './signupRules';

/*
 * The parts both signups share: 신입생 가입 (`FreshmanSignupSteps`) and
 * 기존 회원 가입 (`MemberSignupSteps`).
 */

export type AccountValues = {
  id: string;
  password: string;
  passwordCf: string;
};
/** The step's body, then its button: pinned to the bottom on mobile. */
export function StepBody({
  title,
  children,
  footer,
}: {
  title: ReactNode;
  children: ReactNode;
  footer: ReactNode;
}) {
  return (
    <>
      <div className="flex flex-1 flex-col gap-[18px] px-5 pt-1 pb-8 md:gap-4 md:p-0 md:pb-5">
        <h1 className="text-[22px] leading-snug font-bold tracking-[-0.4px] md:text-title">
          {title}
        </h1>
        {children}
      </div>
      <div className="sticky bottom-0 border-t border-gray-100 bg-surface px-4 pt-3 pb-safe-7 md:static md:border-0 md:p-0">
        {footer}
      </div>
    </>
  );
}

export function GradeDot({
  grade,
  className,
}: {
  grade: number;
  className?: string;
}) {
  return (
    <span
      className={cn(
        'size-[18px] shrink-0 rounded-full',
        GRADE_DOTS[grade],
        className,
      )}
      aria-hidden
    />
  );
}

type IdCheck = 'idle' | 'checking' | 'ok' | 'taken' | 'failed';

/** 아이디 and 비밀번호, the same step in both signups. */
export function AccountStep({
  values,
  onChange,
  onNext,
}: {
  values: AccountValues;
  onChange: (values: AccountValues) => void;
  onNext: () => void;
}) {
  // Each result belongs to the id it checked, so a late answer for an
  // earlier id never counts for the one typed now.
  const [check, setCheck] = useState<{ id: string; status: IdCheck }>({
    id: '',
    status: 'idle',
  });
  const idCheck = check.id === values.id ? check.status : 'idle';
  const [touched, setTouched] = useState<
    Partial<Record<keyof AccountValues, boolean>>
  >({});
  const [submitted, setSubmitted] = useState(false);

  const idValid = ID_PATTERN.test(values.id);
  const passwordValid = PASSWORD_PATTERN.test(values.password);
  const confirmValid = values.passwordCf === values.password && passwordValid;

  const checkId = async () => {
    if (!idValid) return false;
    const { id } = values;
    setCheck({ id, status: 'checking' });
    try {
      await AuthService.duplicateCheck({ check_id: id });
      setCheck({ id, status: 'ok' });
      return true;
    } catch (err) {
      // 409 means taken; anything else (network, 500) is worth a retry.
      const taken = isAxiosError(err) && err.response?.status === 409;
      setCheck({ id, status: taken ? 'taken' : 'failed' });
      return false;
    }
  };

  const next = async () => {
    setSubmitted(true);
    if (!idValid || !passwordValid || !confirmValid) return;
    if (idCheck === 'ok' || (await checkId())) onNext();
  };

  const show = (key: keyof AccountValues) => submitted || touched[key];
  const idError = !show('id')
    ? undefined
    : !values.id
      ? '아이디를 입력해 주세요'
      : !idValid
        ? '영문, 숫자 4~12자로 입력해 주세요'
        : idCheck === 'taken'
          ? '이미 쓰고 있는 아이디예요'
          : idCheck === 'failed'
            ? '아이디를 확인하지 못했어요. 다시 시도해 주세요'
            : undefined;

  return (
    <StepBody
      title="로그인에 쓸 계정을 만들어요"
      footer={
        <Button block onClick={next} loading={idCheck === 'checking'} size="lg">
          다음
        </Button>
      }
    >
      <Field
        label="아이디"
        required
        error={idError}
        hint={
          idCheck === 'ok' ? (
            <span className="text-success">사용할 수 있는 아이디예요</span>
          ) : (
            '영문, 숫자 4~12자'
          )
        }
      >
        <Input
          autoComplete="username"
          autoCapitalize="none"
          value={values.id}
          onChange={(e) => onChange({ ...values, id: e.target.value.trim() })}
          onBlur={() => {
            setTouched((prev) => ({ ...prev, id: true }));
            if (idValid && idCheck === 'idle') checkId();
          }}
          className={cn(idCheck === 'ok' && 'border-success')}
        />
      </Field>
      <Field
        label="비밀번호"
        required
        hint="8~20자, 영문과 숫자를 섞어 주세요"
        error={
          show('password') && !passwordValid
            ? '8~20자, 영문과 숫자를 섞어 주세요'
            : undefined
        }
      >
        <Input
          type="password"
          autoComplete="new-password"
          value={values.password}
          onChange={(e) => onChange({ ...values, password: e.target.value })}
          onBlur={() => setTouched((prev) => ({ ...prev, password: true }))}
        />
      </Field>
      <Field
        label="비밀번호 확인"
        required
        error={
          show('passwordCf') && values.passwordCf !== values.password
            ? '비밀번호가 일치하지 않아요'
            : undefined
        }
      >
        <Input
          type="password"
          autoComplete="new-password"
          value={values.passwordCf}
          onChange={(e) => onChange({ ...values, passwordCf: e.target.value })}
          onBlur={() => setTouched((prev) => ({ ...prev, passwordCf: true }))}
        />
      </Field>
    </StepBody>
  );
}

export function Numbered({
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

/** A checkbox with its label, for the consents. */
export function CheckRow({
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

/**
 * 개인정보 수집·이용 동의. 임원진 may read the mobile number to reach the
 * member; the API stores it encrypted and clears it on leaving.
 */
export function PrivacyConsent({
  items,
  checked,
  onChange,
  error,
}: {
  /** What the signup collects, e.g. 이름, 휴대폰 번호. */
  items: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-border p-3.5">
      <p className="text-label">개인정보 수집·이용 동의 (필수)</p>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-caption leading-normal text-gray-700">
        <dt className="text-fg-muted">항목</dt>
        <dd>{items}</dd>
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
      <CheckRow checked={checked} onChange={onChange}>
        위 내용에 동의해요
      </CheckRow>
      {error && (
        <p role="alert" className="text-label font-normal text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * 1: 가입 안내 and 개인정보 수집·이용 동의, the first step of both signups.
 * The button stays off until the consent is checked.
 */
export function GuideStep({
  title,
  children,
  consentItems,
  agreed,
  onAgree,
  onNext,
}: {
  title: ReactNode;
  /** The guide for this signup. */
  children: ReactNode;
  /** What this signup collects, for the consent. */
  consentItems: string;
  agreed: boolean;
  onAgree: (agreed: boolean) => void;
  onNext: () => void;
}) {
  return (
    <StepBody
      title={title}
      footer={
        <Button block size="lg" disabled={!agreed} onClick={onNext}>
          동의하고 다음
        </Button>
      }
    >
      {children}
      <PrivacyConsent
        items={consentItems}
        checked={agreed}
        onChange={onAgree}
      />
    </StepBody>
  );
}

/** 프로필 사진 (선택): a round preview and a button to pick a photo. */
export function ProfilePhotoPicker({
  photo,
  onChange,
}: {
  photo?: File;
  onChange: (photo: File) => void;
}) {
  const inputId = useId();
  const [preview, setPreview] = useState<string>();

  useEffect(() => {
    if (!photo) return setPreview(undefined);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  return (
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
        htmlFor={inputId}
        className="flex h-10 cursor-pointer items-center rounded-md border border-gray-300 px-3.5 text-sm font-semibold hover:bg-gray-50"
      >
        {preview ? '다른 사진 고르기' : '프로필 사진 선택'}
      </label>
      <input
        id={inputId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onChange(file);
          e.target.value = '';
        }}
      />
    </div>
  );
}
