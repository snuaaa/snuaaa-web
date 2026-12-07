import bcrypt from 'bcryptjs';
import { createHash, randomUUID, timingSafeEqual } from 'crypto';
import { withTransaction } from '../db/transaction';
import {
  AuthorizationError,
  BadRequestError,
  ConflictError,
  TooManyRequestsError,
} from '../errors';
import * as users from '../repositories/user.repository';
import { encrypt } from '../utils/encryption';
import { MEMBER_GRADE, NICKNAME_MAX_LENGTH } from './user.service';

/*
 * 신입생 가입 (`/auth/signup/freshman`): a freshman fills in the form, pays the fee to
 * the club account, and a member who checked the transfer types the signup
 * code on their phone. Only then is the account created, as 해왕성 (8) with
 * the next club number of the year, so a freshman who pays and leaves (or
 * never pays) takes no number and leaves no account.
 *
 * The code is set on the server in `FRESHMAN_SIGNUP_CODE` (freshman signup is closed without
 * it). The fee and the club account are written in the web
 * (`constants/signup.ts`).
 */

/** 신입생 가입 is closed (no `FRESHMAN_SIGNUP_CODE`). */
export const FRESHMAN_SIGNUP_CLOSED_CODE = 2001;
/** The signup code is wrong. */
export const WRONG_SIGNUP_CODE = 2002;
/** The login id is taken. */
export const LOGIN_ID_TAKEN_CODE = 2003;
/** A member already has the email. */
export const EMAIL_TAKEN_CODE = 2004;
/** Too many wrong codes lately: 신입생 가입 waits for a while. */
export const TOO_MANY_WRONG_CODES_CODE = 2005;

/**
 * Wrong codes allowed in `WRONG_CODE_WINDOW_MS` before 신입생 가입 stops
 * taking codes from anyone until the oldest falls out of the window. The
 * signup is public and the code may be short, so this keeps guessing it
 * slow. It counts all clients together because the API can't yet tell
 * clients apart behind the proxy (#154).
 */
export const MAX_WRONG_CODES = 10;
export const WRONG_CODE_WINDOW_MS = 10 * 60 * 1000;
/** When each recent wrong code came in, in milliseconds. */
let wrongCodeTimes: number[] = [];

/** Throws 429 while too many wrong codes came in lately. */
function assertCodeAttemptsLeft(now: number) {
  wrongCodeTimes = wrongCodeTimes.filter(
    (time) => now - time < WRONG_CODE_WINDOW_MS,
  );
  if (wrongCodeTimes.length >= MAX_WRONG_CODES) {
    throw new TooManyRequestsError('too many wrong codes', {
      code: TOO_MANY_WRONG_CODES_CODE,
    });
  }
}

export const SNU_EMAIL_DOMAIN = 'snu.ac.kr';

// The same rules as the web's signup form (`signupRules.ts`).
const NAME = /^[가-힣]{2,6}$|^[A-Za-z ]{2,20}$/;
const LOGIN_ID = /^[A-Za-z0-9]{4,12}$/;
const PASSWORD = /^(?=.*[A-Za-z])(?=.*[0-9])[A-Za-z0-9^()@$!%*#?&]{8,20}$/;
const MOBILE = /^(01[0-9])-?([0-9]{3,4})-?([0-9]{4})$/;
/** 입학년도, as 2026 or 26. */
const ENTRANCE_YEAR = /^(?:[0-9]{2})?([0-9]{2})$/;
/** The part of an SNU email before the `@`. */
const EMAIL_LOCAL = /^[A-Za-z0-9._%+-]{1,54}$/;
const MAJOR_MAX_LENGTH = 32;
const HASH_ROUNDS = 8;

/** Whether 신입생 가입 is open, for the signup form. */
export function freshmanSignupStatus() {
  return { open: Boolean(process.env.FRESHMAN_SIGNUP_CODE) };
}

/** Compares in constant time, so the answer time says nothing of the code. */
function isJoinCode(code: string, expected: string) {
  const digest = (text: string) => createHash('sha256').update(text).digest();
  return timingSafeEqual(digest(code.trim()), digest(expected));
}

/** The last two digits of the year now in Korea, e.g. '26'. */
export function currentGeneration(now = new Date()) {
  return new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Seoul',
    year: '2-digit',
  }).format(now);
}

export type FreshmanSignupInput = {
  name: string;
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
};

/** Throws 400 with the field's name unless the form is valid; answers it cleaned. */
function validate(input: FreshmanSignupInput) {
  const fail = (field: string) => {
    throw new BadRequestError(`${field} is not valid`);
  };
  const name = input.name.trim();
  if (!NAME.test(name)) fail('name');
  const entrance = ENTRANCE_YEAR.exec(input.entranceYear.trim());
  if (!entrance) fail('entranceYear');
  const major = input.major.trim();
  if (!major || major.length > MAJOR_MAX_LENGTH) fail('major');
  const emailId = input.emailId.trim();
  if (!EMAIL_LOCAL.test(emailId)) fail('emailId');
  const mobile = MOBILE.exec(input.mobile.trim());
  if (!mobile) fail('mobile');
  if (!LOGIN_ID.test(input.id)) fail('id');
  if (!PASSWORD.test(input.password)) fail('password');
  if (input.password !== input.passwordCf) fail('passwordCf');
  if (input.agreePrivacy !== true) fail('agreePrivacy');
  if (input.agreeIntroduction !== true) fail('agreeIntroduction');
  return {
    name,
    colNo: entrance![1],
    major,
    email: `${emailId}@${SNU_EMAIL_DOMAIN}`,
    mobile: `${mobile![1]}-${mobile![2]}-${mobile![3]}`,
  };
}

/**
 * Creates the freshman's account once the signup code is right, as 해왕성 with
 * the next club number of this year (`26AAA-001`, `26AAA-002`, ...).
 * Numbers are taken under the club number lock, from the largest given so
 * far (members who left included), so two freshmen signing up at once get two
 * numbers and none is skipped. Answers the number and the nickname.
 *
 * Throws 403 when freshman signup is closed, 400 for an invalid field or a wrong
 * code (code 2002), 429 after too many wrong codes (code 2005), and 409 when
 * the login id or the email is taken.
 */
export async function signUpFreshman(
  input: FreshmanSignupInput,
  now = new Date(),
) {
  const expected = process.env.FRESHMAN_SIGNUP_CODE;
  if (!expected) {
    throw new AuthorizationError('freshman signup is closed', {
      code: FRESHMAN_SIGNUP_CLOSED_CODE,
    });
  }
  assertCodeAttemptsLeft(Date.now());
  const fields = validate(input);
  if (!isJoinCode(input.code, expected)) {
    wrongCodeTimes.push(Date.now());
    throw new BadRequestError('code is not correct', {
      code: WRONG_SIGNUP_CODE,
    });
  }
  const generation = currentGeneration(now);
  const nickname = generation + fields.name;
  if (nickname.length > NICKNAME_MAX_LENGTH) {
    throw new BadRequestError('name is not valid');
  }
  // Hash before the transaction: it is the slow part.
  const passwordHash = await bcrypt.hash(input.password, HASH_ROUNDS);

  return withTransaction(async (transaction) => {
    await users.lockClubNumbers(transaction);
    if (await users.isLoginIdTaken(input.id, transaction)) {
      throw new ConflictError('id is taken', { code: LOGIN_ID_TAKEN_CODE });
    }
    if (await users.isEmailTaken(fields.email, transaction)) {
      throw new ConflictError('email is taken', { code: EMAIL_TAKEN_CODE });
    }
    const sequence =
      (await users.maxClubNumberSequence(generation, transaction)) + 1;
    const aaaNo = `${generation}AAA-${String(sequence).padStart(3, '0')}`;
    await users.create(
      {
        user_uuid: randomUUID(),
        id: input.id,
        password: passwordHash,
        username: fields.name,
        nickname,
        aaa_no: aaaNo,
        col_no: fields.colNo,
        major: fields.major,
        email: fields.email,
        mobile: encrypt(fields.mobile),
        privacy_agreed_at: now,
        grade: MEMBER_GRADE,
        level: 0,
      },
      transaction,
    );
    return { aaa_no: aaaNo, nickname, grade: MEMBER_GRADE };
  });
}
