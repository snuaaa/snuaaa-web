import { createHash, randomBytes, randomInt, timingSafeEqual } from 'crypto';
import { withTransaction, type Transaction } from '../db/transaction';
import {
  BadRequestError,
  ConflictError,
  TooManyRequestsError,
} from '../errors';
import * as verifications from '../repositories/emailVerification.repository';
import * as users from '../repositories/user.repository';
import { hashEmail, hashEmailCode } from '../utils/encryption';
import { sendMail } from '../utils/mail';

/*
 * 이메일 인증 on signup and when a member changes their email: `sendEmailCode`
 * mails a 6-digit code, `verifyEmailCode` answers a token for the right one,
 * and the signup or the profile edit uses the token up (`claimVerifiedEmail`)
 * while it saves the email. The token is a random string, not a JWT, so it
 * can never pass as a login.
 */

/** A member already has the email. */
export const EMAIL_TAKEN_CODE = 2004;
/** Codes were sent to the email too often; wait before the next. */
export const EMAIL_CODE_LIMIT_CODE = 2005;
/** The code from the mail is wrong. */
export const WRONG_EMAIL_CODE = 2006;
/** The code expired or was answered wrong too often; send a new one. */
export const EMAIL_CODE_EXPIRED_CODE = 2007;
/** The new email isn't verified (or was too long ago). */
export const EMAIL_NOT_VERIFIED_CODE = 2008;

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const EMAIL =
  /^[^\s@,;:<>()"\\[\]]+@[^\s@,;:<>()"\\[\]]+\.[^\s@,;:<>()"\\[\]]+$/;
const EMAIL_MAX_LENGTH = 64;

const CODE_LIFETIME_MINUTES = 10;
const MAX_WRONG_ATTEMPTS = 5;
/** Between two codes to one email. The web counts down the same time. */
const SEND_INTERVAL = MINUTE;
const MAX_CODES_PER_HOUR = 5;
/** Long enough to pay the fee and find a member after verifying. */
const TOKEN_LIFETIME = 24 * HOUR;
/** Longer than a code and its token live. */
const KEEP_FOR = 2 * 24 * HOUR;

const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/** The email without spaces around it. Throws 400 unless it is valid. */
export function parseEmail(email: string | null | undefined) {
  const trimmed = email?.trim() ?? '';
  if (!EMAIL.test(trimmed) || trimmed.length > EMAIL_MAX_LENGTH) {
    throw new BadRequestError('email is not valid');
  }
  return trimmed;
}

/**
 * Mails a new code to the email; earlier codes stop working. Whether a
 * member has the email is only told after the right code (see
 * `verifyEmailCode`), so nobody can look up who is a member here. Throws
 * 429 (code 2005) within a minute of the last code and after 5 in an hour.
 */
export async function sendEmailCode(input: string) {
  const email = parseEmail(input);
  const emailHash = hashEmail(email);
  const code = String(randomInt(1_000_000)).padStart(6, '0');
  const id = await withTransaction(async (transaction) => {
    await users.lockEmail(emailHash, transaction);
    const now = new Date();
    const sent = await verifications.listSentSince(
      emailHash,
      new Date(now.getTime() - HOUR),
      transaction,
    );
    if (
      sent.length >= MAX_CODES_PER_HOUR ||
      (sent.length > 0 && now.getTime() - sent[0].getTime() < SEND_INTERVAL)
    ) {
      throw new TooManyRequestsError('codes were sent too often', {
        code: EMAIL_CODE_LIMIT_CODE,
      });
    }
    await verifications.removeSentBefore(
      new Date(now.getTime() - KEEP_FOR),
      transaction,
    );
    return verifications.insert(
      {
        email_hash: emailHash,
        code_hash: hashEmailCode(email, code),
        created_at: now,
      },
      transaction,
    );
  });
  try {
    await sendMail({
      to: email,
      subject: '[SNUAAA] 이메일 인증번호를 알려드립니다.',
      text:
        `인증번호는 ${code}입니다.\n` +
        `${CODE_LIFETIME_MINUTES}분 안에 인증번호를 요청한 화면에 입력해 주세요.\n\n` +
        '직접 요청하지 않으셨다면 이 메일을 무시해 주세요.',
    });
  } catch (error) {
    // Nothing arrived, so they may ask again right away.
    await verifications.remove(id);
    throw error;
  }
}

/**
 * Checks the code mailed to the email and answers the token that saving the
 * email needs. Throws 400 for a wrong (code 2006) or expired (2007) code,
 * and 409 (2004) when a member already has the email.
 */
export async function verifyEmailCode(input: string, code: string) {
  const email = parseEmail(input);
  const emailHash = hashEmail(email);
  const token = randomBytes(32).toString('base64url');
  // The transaction answers the failure instead of throwing it, so the
  // wrong attempt it counted is kept.
  const failure = await withTransaction(async (transaction) => {
    await users.lockEmail(emailHash, transaction);
    const now = new Date();
    const latest = await verifications.findLatest(emailHash, transaction);
    if (
      !latest ||
      latest.wrong_attempts >= MAX_WRONG_ATTEMPTS ||
      now.getTime() - latest.created_at.getTime() >
        CODE_LIFETIME_MINUTES * MINUTE
    ) {
      return new BadRequestError('code is expired', {
        code: EMAIL_CODE_EXPIRED_CODE,
      });
    }
    const matches = timingSafeEqual(
      Buffer.from(latest.code_hash),
      Buffer.from(hashEmailCode(email, code.trim())),
    );
    if (!matches) {
      await verifications.countWrongAttempt(latest.id, transaction);
      return new BadRequestError('code is not correct', {
        code: WRONG_EMAIL_CODE,
      });
    }
    if (await users.isEmailTaken(emailHash, undefined, transaction)) {
      return new ConflictError('email is taken', { code: EMAIL_TAKEN_CODE });
    }
    await verifications.markVerified(
      latest.id,
      hashToken(token),
      now,
      transaction,
    );
    return null;
  });
  if (failure) {
    throw failure;
  }
  return token;
}

/**
 * Throws 409 (code 2004) when a member has the email. Holds the email until
 * the transaction ends, so two requests can't both find it free and both
 * take it.
 */
async function assertEmailFree(emailHash: string, transaction: Transaction) {
  await users.lockEmail(emailHash, transaction);
  if (await users.isEmailTaken(emailHash, undefined, transaction)) {
    throw new ConflictError('email is taken', { code: EMAIL_TAKEN_CODE });
  }
}

/**
 * Lets a signup or a profile edit take the email: throws 409 (code 2004) when
 * a member has it, and 400 (2008) unless the token was given for it in the
 * last day. The token is used up when the transaction commits, so a request
 * that fails can be sent again with it.
 */
export async function claimVerifiedEmail(
  email: string,
  token: string | undefined,
  transaction: Transaction,
) {
  const emailHash = hashEmail(email);
  await assertEmailFree(emailHash, transaction);
  const verified =
    Boolean(token) &&
    (await verifications.consume(
      emailHash,
      hashToken(token!),
      new Date(Date.now() - TOKEN_LIFETIME),
      transaction,
    ));
  if (!verified) {
    throw new BadRequestError('email is not verified', {
      code: EMAIL_NOT_VERIFIED_CODE,
    });
  }
}
