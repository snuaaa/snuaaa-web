import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { isAxiosError } from 'axios';

import AuthLayout, { StepHeader } from '~/components/Auth/AuthLayout';
import {
  JoinInfoStep,
  JoinPayStep,
  type JoinInfoValues,
  type JoinPayValues,
} from '~/components/Auth/JoinSteps';
import {
  AccountStep,
  DoneStep,
  type AccountValues,
} from '~/components/Auth/SignupSteps';
import { Button } from '~/components/ui';
import { useJoinInfo } from '~/hooks/queries/useAuthQueries';
import useAuth from '~/hooks/useAuth';
import AuthService, {
  JOIN_ERROR_CODES,
  type Course,
  type JoinedMember,
} from '~/services/AuthService';

type Step = 'info' | 'account' | 'pay' | 'done';
const STEPS: Step[] = ['info', 'account', 'pay'];

const emptyInfo: JoinInfoValues = {
  name: '',
  course: '',
  entranceYear: '',
  major: '',
  emailId: '',
  mobile: '',
};
const emptyAccount: AccountValues = { id: '', password: '', passwordCf: '' };
const emptyPay: JoinPayValues = {
  agreePrivacy: false,
  agreeIntroduction: false,
  code: '',
};

/** What went wrong, and which step to go back to for it. */
function joinError(err: unknown): { message: string; step?: Step } {
  if (!isAxiosError(err) || !err.response) {
    return {
      message: '가입하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.',
    };
  }
  switch (err.response.data?.code) {
    case JOIN_ERROR_CODES.wrongCode:
      return { message: '코드가 맞지 않아요. 정회원에게 다시 확인해 주세요.' };
    case JOIN_ERROR_CODES.idTaken:
      return {
        message:
          '그새 다른 사람이 이 아이디로 가입했어요. 아이디를 바꿔 주세요.',
        step: 'account',
      };
    case JOIN_ERROR_CODES.emailTaken:
      return {
        message:
          '이 SNU 메일로 가입한 회원이 이미 있어요. 임원에게 문의해 주세요.',
      };
    case JOIN_ERROR_CODES.closed:
      return { message: '지금은 신입생 가입을 받지 않아요.' };
    default:
      return { message: '가입하지 못했어요. 입력한 내용을 확인해 주세요.' };
  }
}

/**
 * 신입생 가입: 회원 정보 → 계정 → 회비와 코드 → 가입 완료. The account is
 * made only when a member types the code after seeing the transfer, and
 * the API gives it the next club number of the year.
 */
function Join() {
  const navigate = useNavigate();
  const { authLogin } = useAuth();
  const joinInfo = useJoinInfo();
  const [step, setStep] = useState<Step>('info');
  const [info, setInfo] = useState(emptyInfo);
  const [account, setAccount] = useState(emptyAccount);
  const [pay, setPay] = useState(emptyPay);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [joined, setJoined] = useState<JoinedMember | null>(null);
  const [loggedIn, setLoggedIn] = useState(false);

  const back = () => {
    const index = STEPS.indexOf(step);
    if (index <= 0) navigate({ to: '/auth/login' });
    else setStep(STEPS[index - 1]);
  };

  const submit = async () => {
    setSubmitting(true);
    setError(null);
    try {
      const { data } = await AuthService.join({
        ...info,
        name: info.name.trim(),
        major: info.major.trim(),
        course: info.course as Course,
        ...account,
        ...pay,
      });
      setJoined(data.member);
    } catch (err) {
      console.error(err);
      const { message, step: retryStep } = joinError(err);
      setError(message);
      setSubmitting(false);
      if (retryStep) setStep(retryStep);
      return;
    }
    // Sign the new member in, so 시작하기 goes straight to the site.
    try {
      const { data } = await AuthService.logIn({
        id: account.id,
        password: account.password,
        autoLogin: false,
      });
      authLogin(data.token, data.autoLogin, data.userInfo);
      setLoggedIn(true);
    } catch (err) {
      console.error(err);
    }
    setSubmitting(false);
    setStep('done');
  };

  if (step === 'done' && joined) {
    return (
      <AuthLayout mobile="night">
        <DoneStep
          nickname={joined.nickname}
          grade={joined.grade}
          aaaNo={joined.aaa_no}
          loggedIn={loggedIn}
          onStart={() =>
            navigate({ to: loggedIn ? '/' : '/auth/login', replace: true })
          }
        />
      </AuthLayout>
    );
  }

  if (joinInfo.data && !joinInfo.data.open) {
    return (
      <AuthLayout mobile="plain">
        <StepHeader step={1} total={1} onBack={back} />
        <div className="flex flex-1 flex-col items-center justify-center gap-4 px-5 py-10 text-center">
          <h1 className="text-title">지금은 신입생 가입을 받지 않아요</h1>
          <p className="text-sm text-gray-700">
            가입 기간이 되면 동아리방이나 동아리 소개제에서 안내해 드려요.
          </p>
          <Button asChild variant="secondary">
            <Link to="/auth/login">로그인으로</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout mobile="plain">
      <StepHeader
        step={STEPS.indexOf(step) + 1}
        total={STEPS.length}
        onBack={back}
      />
      {step === 'info' && (
        <JoinInfoStep
          values={info}
          onChange={setInfo}
          onNext={() => setStep('account')}
        />
      )}
      {step === 'account' && (
        <AccountStep
          values={account}
          onChange={setAccount}
          onNext={() => {
            setError(null);
            setStep('pay');
          }}
        />
      )}
      {step === 'pay' && (
        <JoinPayStep
          values={pay}
          onChange={setPay}
          onSubmit={submit}
          submitting={submitting}
          error={error}
          fee={joinInfo.data?.fee ?? null}
          account={joinInfo.data?.account ?? null}
          depositor={`신입 ${info.name.trim()} ${info.entranceYear.slice(2)}`}
        />
      )}
    </AuthLayout>
  );
}

export default Join;
