import { useEffect, useState } from 'react';
import { isAxiosError } from 'axios';
import { CircleCheck } from 'lucide-react';

import { Button, Field, Input } from '~/components/ui';
import AuthService, { SIGNUP_ERRORS } from '~/services/AuthService';

/** The API sends one code a minute to an email. */
const RESEND_SECONDS = 60;
const CODE_PATTERN = /^[0-9]{6}$/;

function failure(err: unknown, takenMessage: string) {
  if (!isAxiosError(err) || !err.response) {
    return '인터넷 연결을 확인하고 다시 시도해 주세요.';
  }
  switch (err.response.data?.code) {
    case SIGNUP_ERRORS.emailTaken:
      return takenMessage;
    case SIGNUP_ERRORS.emailCodeLimit:
      return '인증번호를 너무 자주 요청했어요. 잠시 후 다시 시도해 주세요.';
    case SIGNUP_ERRORS.wrongEmailCode:
      return '인증번호가 맞지 않아요. 메일을 다시 확인해 주세요.';
    case SIGNUP_ERRORS.emailCodeExpired:
      return '인증번호가 만료됐어요. 인증번호를 다시 받아 주세요.';
    default:
      return '이메일을 인증하지 못했어요. 잠시 후 다시 시도해 주세요.';
  }
}

/**
 * 이메일 인증, below the email field of both signups and 프로필: mails a 6-digit
 * code and trades it for the token sent along with the email. A code belongs to the email
 * it was sent to, so changing the email starts over.
 */
export function EmailVerification({
  email,
  valid,
  verified,
  onVerified,
  required,
  takenMessage = '이미 가입한 이메일이에요. 로그인 화면의 계정 찾기로 아이디를 확인해 주세요.',
}: {
  email: string;
  /** Whether the email is well-formed, so a code can be sent. */
  valid: boolean;
  verified: boolean;
  onVerified: (emailToken: string) => void;
  /** Says to verify the email, after the step was submitted without it. */
  required: boolean;
  /** Shown when another member has the email. */
  takenMessage?: string;
}) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'sending' | 'verifying' | null>(null);
  const [error, setError] = useState<{ email: string; text: string } | null>(
    null,
  );
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  if (verified) {
    return (
      <p
        role="status"
        className="-mt-2 flex items-center gap-1.5 text-label font-normal text-success"
      >
        <CircleCheck className="size-4" aria-hidden />
        이메일을 인증했어요
      </p>
    );
  }

  const sent = sentTo !== null && sentTo === email;
  const message =
    error?.email === email
      ? error.text
      : required && valid
        ? '이메일을 인증해 주세요'
        : undefined;

  const send = async () => {
    setBusy('sending');
    setError(null);
    try {
      await AuthService.sendEmailCode({ email });
      setSentTo(email);
      setCode('');
      setWait(RESEND_SECONDS);
    } catch (err) {
      console.error(err);
      setError({ email, text: failure(err, takenMessage) });
    } finally {
      setBusy(null);
    }
  };

  const verify = async () => {
    if (!CODE_PATTERN.test(code)) {
      setError({ email, text: '메일로 받은 숫자 6자리를 입력해 주세요.' });
      return;
    }
    setBusy('verifying');
    setError(null);
    try {
      const { data } = await AuthService.verifyEmailCode({ email, code });
      onVerified(data.emailToken);
    } catch (err) {
      console.error(err);
      setError({ email, text: failure(err, takenMessage) });
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="-mt-1.5 flex flex-col gap-3">
      {sent && (
        <Field label="인증번호" required error={message}>
          {/* Not the field's hint: an error would hide it. */}
          <p className="text-caption leading-snug text-fg-muted">
            {`${email}로 보낸 숫자 6자리를 10분 안에 입력해 주세요. 메일이 안 보이면 스팸함도 확인해 주세요.`}
          </p>
          <div className="flex gap-2">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => {
                if (e.key !== 'Enter') return;
                e.preventDefault(); // Not the form around it.
                if (!busy) verify();
              }}
            />
            <Button
              onClick={verify}
              loading={busy === 'verifying'}
              disabled={busy !== null}
            >
              인증하기
            </Button>
          </div>
        </Field>
      )}
      {!sent && message && (
        <p role="alert" className="text-caption leading-snug text-danger">
          {message}
        </p>
      )}
      <Button
        variant="secondary"
        block
        onClick={send}
        loading={busy === 'sending'}
        disabled={!valid || busy !== null || (sent && wait > 0)}
      >
        {!sent
          ? '인증번호 받기'
          : wait > 0
            ? `인증번호 다시 받기 (${wait}초)`
            : '인증번호 다시 받기'}
      </Button>
    </div>
  );
}
