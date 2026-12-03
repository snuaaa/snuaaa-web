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
