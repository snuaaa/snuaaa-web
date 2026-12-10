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
  mobile: string;
  introduction: string;
  profile?: File;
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
  mobile: string;
  id: string;
  password: string;
  passwordCf: string;
  agreePrivacy: boolean;
  agreeIntroduction: boolean;
  code: string;
  profile?: File;
}

export interface FreshmanMember {
  aaa_no: string;
  nickname: string;
  grade: number;
}

/** Codes `POST auth/signup/freshman` answers with, besides a field's 400. */
export const FRESHMAN_SIGNUP_ERRORS = {
  closed: 2001,
  wrongCode: 2002,
  idTaken: 2003,
  emailTaken: 2004,
} as const;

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
    const formData = new FormData();
    for (const [key, value] of Object.entries(data)) {
      if (value !== undefined) formData.append(key, value);
    }

    return API.post('auth/signup/', formData);
  },

  signUpFreshman: function (data: FreshmanSignupRequest) {
    // A multipart form, for the profile photo; the API reads the flags as text.
    const formData = new FormData();
    for (const [key, value] of Object.entries(data)) {
      if (value === undefined) continue;
      formData.append(key, value instanceof File ? value : String(value));
    }
    return API.post<{ member: FreshmanMember }>(
      'auth/signup/freshman',
      formData,
    );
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
