import { useState } from 'react';
import { Link, useNavigate } from '@tanstack/react-router';
import { isAxiosError } from 'axios';

import AuthLayout from '~/components/Auth/AuthLayout';
import {
  FreshmanGuideStep,
  FreshmanInfoStep,
  FreshmanPayStep,
  type FreshmanInfoValues,
  type FreshmanPayValues,
} from '~/components/Auth/FreshmanSignupSteps';
import {
  SignupFlow,
  SignupHeader,
  type SignedUp,
} from '~/components/Auth/SignupFlow';
import { AccountStep, type AccountValues } from '~/components/Auth/SignupSteps';
import { Button } from '~/components/ui';
import { useFreshmanSignupStatus } from '~/hooks/queries/useAuthQueries';
import useSignUp from '~/hooks/useSignUp';
import AuthService, { FRESHMAN_SIGNUP_ERRORS } from '~/services/AuthService';

type Step = 'guide' | 'account' | 'info' | 'pay';
const STEPS: { key: Step; name: string }[] = [
  { key: 'guide', name: '가입 안내' },
  { key: 'account', name: '계정' },
  { key: 'info', name: '회원 정보' },
  { key: 'pay', name: '회비' },
];
const LABEL = '신입생 가입';

const emptyInfo: FreshmanInfoValues = {
  name: '',
  entranceYear: '',
  major: '',
  emailId: '',
  mobile: '',
};
const emptyAccount: AccountValues = { id: '', password: '', passwordCf: '' };
const emptyPay: FreshmanPayValues = {
  agreeIntroduction: false,
  code: '',
};

/** Why the signup failed, in words for the freshman. */
function failure(err: unknown) {
  if (!isAxiosError(err) || !err.response) {
    return '가입하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  }
  switch (err.response.data?.code) {
    case FRESHMAN_SIGNUP_ERRORS.wrongCode:
      return '코드가 맞지 않아요. 정회원에게 다시 확인해 주세요.';
    case FRESHMAN_SIGNUP_ERRORS.idTaken:
      return '그새 다른 사람이 이 아이디로 가입했어요. 아이디를 바꿔 주세요.';
    case FRESHMAN_SIGNUP_ERRORS.emailTaken:
      return '이 SNU 메일로 가입한 회원이 이미 있어요. 임원에게 문의해 주세요.';
    case FRESHMAN_SIGNUP_ERRORS.tooManyWrongCodes:
      return '코드가 여러 번 틀려서 잠시 가입을 받지 않아요. 10분 뒤에 다시 시도해 주세요.';
    case FRESHMAN_SIGNUP_ERRORS.closed:
      return '지금은 신입생 가입을 받지 않아요.';
    default:
      return '가입하지 못했어요. 입력한 내용을 확인해 주세요.';
  }
}

/**
 * 신입생 가입 (`/auth/signup/freshman`, the QR code in the club room): 가입
 * 안내와 동의 → 계정 → 회원 정보 → 회비와 코드. The account is made only when a member types
 * the code after seeing the transfer, and the API gives it the next club
 * number of the year.
 */
function SignUpFreshman() {
  const navigate = useNavigate();
  const status = useFreshmanSignupStatus();
  const { signUp, submitting, error, setError, loggedIn } = useSignUp();
  const [step, setStep] = useState<Step>('guide');
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [account, setAccount] = useState(emptyAccount);
  const [info, setInfo] = useState(emptyInfo);
  const [pay, setPay] = useState(emptyPay);
  const [done, setDone] = useState<SignedUp | null>(null);

  const submit = async () => {
    const result = await signUp(
      () =>
        AuthService.signUpFreshman({
          ...info,
          name: info.name.trim(),
          major: info.major.trim(),
          ...account,
          ...pay,
          agreePrivacy,
        }),
      account,
      (err) => {
        // Someone took the id since the account step: go back to change it.
        if (
          isAxiosError(err) &&
          err.response?.data?.code === FRESHMAN_SIGNUP_ERRORS.idTaken
        ) {
          setStep('account');
        }
        return failure(err);
      },
    );
    if (result) {
      const { member } = result.data;
      setDone({
        nickname: member.nickname,
        grade: member.grade,
        aaaNo: member.aaa_no,
      });
    }
  };

  if (!done && status.data && !status.data.open) {
    return (
      <AuthLayout mobile="plain">
        <SignupHeader
          label={LABEL}
          stepNames={STEPS.map(({ name }) => name)}
          onBack={() => navigate({ to: '/auth/signup' })}
        />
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
    <SignupFlow
      label={LABEL}
      steps={STEPS}
      step={step}
      onStep={setStep}
      done={done}
      doneNote="동아리방에서 자기소개서를 써 주세요."
      loggedIn={loggedIn}
    >
      {step === 'guide' && (
        <FreshmanGuideStep
          agreed={agreePrivacy}
          onAgree={setAgreePrivacy}
          onNext={() => setStep('account')}
        />
      )}
      {step === 'account' && (
        <AccountStep
          values={account}
          onChange={setAccount}
          onNext={() => setStep('info')}
        />
      )}
      {step === 'info' && (
        <FreshmanInfoStep
          values={info}
          onChange={setInfo}
          onNext={() => {
            setError(null);
            setStep('pay');
          }}
        />
      )}
      {step === 'pay' && (
        <FreshmanPayStep
          values={pay}
          onChange={setPay}
          onSubmit={submit}
          submitting={submitting}
          error={error}
          depositor={`신입 ${info.name.trim()} ${info.entranceYear.slice(2)}`}
        />
      )}
    </SignupFlow>
  );
}

export default SignUpFreshman;
