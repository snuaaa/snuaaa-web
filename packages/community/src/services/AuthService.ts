import { API } from './index';
import { User } from './types';

export interface SingUpRequest {
  id: string;
  password: string;
  passwordCf: string;
  aaaNum: string;
  username: string;
  schoolNum: string;
  major: string;
  email: string;
  /** What `verifyEmailCode` answered for the email. */
  emailToken: string;
  mobile: string;
  /** 'true' once the member agreed to 개인정보 수집·이용. */
  agreePrivacy: 'true' | 'false';
}

/** 신입생 가입 (`POST auth/signup/freshman`). The account is made only with the right code. */
export interface FreshmanSignupRequest {
  name: string;
  /** 입학년도, e.g. 2026. */
  entranceYear: string;
  major: string;
  /** The part of the SNU email before `@snu.ac.kr`. */
  emailId: string;
  /** What `verifyEmailCode` answered for the SNU email. */
  emailToken: string;
  mobile: string;
  id: string;
  password: string;
  passwordCf: string;
  agreePrivacy: boolean;
  agreeIntroduction: boolean;
  code: string;
}

export interface FreshmanMember {
  aaa_no: string;
  nickname: string;
  grade: number;
}

/** Codes the signups and the email check answer with, besides a field's 400. */
export const SIGNUP_ERRORS = {
  closed: 2001,
  wrongCode: 2002,
  idTaken: 2003,
  emailTaken: 2004,
  emailCodeLimit: 2005,
  wrongEmailCode: 2006,
  emailCodeExpired: 2007,
  emailNotVerified: 2008,
} as const;

export interface VerifyEmailCodeRequest {
  email: string;
  /** The 6 digits from the mail. */
  code: string;
}

export interface DuplicateCheckRequest {
  check_id: string;
}

export interface LogInRequest {
  id: string;
  password: string;
  /** Keeps the token cookie after the browser closes. */
  autoLogin?: boolean;
}

export interface Auth {
  userInfo: User;
  autoLogin: boolean;
  token: string;
}

type GuestUser = Pick<
  User,
  'user_id' | 'user_uuid' | 'grade' | 'level' | 'profile_path' | 'nickname'
>;

type CheckTokenResponse = Auth;

type LogInResponse = Auth;

type GuestLogInResponse = {
  userInfo: GuestUser;
  autoLogin: false;
  token: string;
};

const AuthService = {
  checkToken: function () {
    return API.get<CheckTokenResponse>('auth/check');
  },

  signUp: function (data: SingUpRequest) {
    return API.post('auth/signup/', data);
  },

  signUpFreshman: function (data: FreshmanSignupRequest) {
    return API.post<{ member: FreshmanMember }>('auth/signup/freshman', data);
  },

  /** Mails a code to check that the email is theirs. */
  sendEmailCode: function (data: { email: string }) {
    return API.post('auth/signup/email/code', data);
  },

  /** Answers the token a signup sends with the verified email. */
  verifyEmailCode: function (data: VerifyEmailCodeRequest) {
    return API.post<{ emailToken: string }>('auth/signup/email/verify', data);
  },

  duplicateCheck: function (data: DuplicateCheckRequest) {
    return API.post('auth/signup/dupcheck', data);
  },

  logIn: function (data: LogInRequest) {
    return API.post<LogInResponse>('auth/login/', data);
  },

  guestLogIn: function () {
    return API.get<GuestLogInResponse>('auth/login/guest');
  },
};

export default AuthService;
