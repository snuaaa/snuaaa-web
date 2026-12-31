import { useState } from 'react';
import { isAxiosError } from 'axios';

import {
  MemberGuideStep,
  MemberInfoStep,
  type MemberInfoValues,
} from '~/components/Auth/MemberSignupSteps';
import { SignupFlow, type SignedUp } from '~/components/Auth/SignupFlow';
import { AccountStep, type AccountValues } from '~/components/Auth/SignupSteps';
import { AAA_NO_PATTERN, nicknameFor } from '~/components/Auth/signupRules';
import useSignUp from '~/hooks/useSignUp';
import AuthService, { SIGNUP_ERRORS } from '~/services/AuthService';

type Step = 'guide' | 'account' | 'info';
const STEPS: { key: Step; name: string }[] = [
  { key: 'guide', name: '가입 안내' },
  { key: 'account', name: '계정' },
  { key: 'info', name: '회원 정보' },
];

const emptyAccount: AccountValues = { id: '', password: '', passwordCf: '' };
const emptyInfo: MemberInfoValues = {
  username: '',
  email: '',
  emailToken: '',
  mobile: '',
  schoolNum: '',
  major: '',
  aaaNum: '',
};

/**
 * Why the signup failed. The API answers a taken id with a 500 (the unique
 * constraint), so ask the duplicate check again to tell that case apart:
 * someone may have taken the id since the account step.
 */
async function failure(err: unknown, id: string) {
  if (isAxiosError(err) && !err.response) {
    return '가입하지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.';
  }
  const code = isAxiosError(err) ? err.response?.data?.code : undefined;
  if (code === SIGNUP_ERRORS.emailTaken) {
    return '이 이메일로 가입한 회원이 이미 있어요. 로그인 화면의 계정 찾기로 아이디를 확인해 주세요.';
  }
  if (code === SIGNUP_ERRORS.emailNotVerified) {
    return '이메일 인증이 만료됐어요. 다시 인증해 주세요.';
  }
  try {
    await AuthService.duplicateCheck({ check_id: id });
  } catch (dupErr) {
    if (isAxiosError(dupErr) && dupErr.response?.status === 409) {
      return '그새 다른 사람이 이 아이디로 가입했어요. 이전 단계에서 아이디를 바꿔 주세요.';
    }
  }
  return '가입하지 못했어요. 입력한 내용을 확인하고 다시 시도해 주세요.';
}

/**
 * 기존 회원 가입 (정회원 · OB, `/auth/signup/member`): 가입 안내와 동의 → 계정 →
 * 회원 정보. The member types their own club number.
 */
function SignUpMember() {
  const { signUp, submitting, error, loggedIn } = useSignUp();
  const [step, setStep] = useState<Step>('guide');
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [account, setAccount] = useState(emptyAccount);
  const [info, setInfo] = useState(emptyInfo);
  const [done, setDone] = useState<SignedUp | null>(null);

  const submit = async () => {
    const aaaNum = info.aaaNum.trim();
    const result = await signUp(
      async () => {
        await AuthService.signUp({
          ...account,
          ...info,
          username: info.username.trim(),
          email: info.email.trim(),
          aaaNum,
          agreePrivacy: agreePrivacy ? 'true' : 'false',
        });
        return true;
      },
      account,
      (err) => {
        // The token is no use any more: ask to verify again.
        if (
          isAxiosError(err) &&
          err.response?.data?.code === SIGNUP_ERRORS.emailNotVerified
        ) {
          setInfo((prev) => ({ ...prev, emailToken: '' }));
        }
        return failure(err, account.id);
      },
    );
    if (result) {
      setDone({
        nickname: nicknameFor(info.username.trim(), aaaNum),
        aaaNo: AAA_NO_PATTERN.test(aaaNum) ? aaaNum : undefined,
      });
    }
  };

  return (
    <SignupFlow
      label="기존 회원 가입"
      steps={STEPS}
      step={step}
      onStep={setStep}
      done={done}
      loggedIn={loggedIn}
    >
      {step === 'guide' && (
        <MemberGuideStep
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
        <MemberInfoStep
          values={info}
          onChange={setInfo}
          onSubmit={submit}
          submitting={submitting}
          error={error}
        />
      )}
    </SignupFlow>
  );
}

export default SignUpMember;
