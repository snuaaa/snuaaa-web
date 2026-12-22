import { Hono, type Context } from 'hono';
import { setCookie } from 'hono/cookie';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { requireAuth, type AuthEnvironment } from '../auth';
import { validationHook } from '../errors';
import {
  assertLoginIdFree,
  checkSession,
  guestSession,
  logIn,
  signUp,
} from '../../services/auth.service';
import {
  sendEmailCode,
  verifyEmailCode,
} from '../../services/emailVerification.service';
import { signUpFreshman } from '../../services/freshmanSignup.service';

/** Sets the token cookie the web reads, like Express's `res.cookie`. */
function setTokenCookie(context: Context, token: string) {
  setCookie(context, 'token', token, { path: '/' });
}

// The service checks the id and password, so a wrong one is a 401.
const loginBody = z.object({
  id: z.unknown().optional(),
  password: z.unknown().optional(),
  autoLogin: z.unknown().optional(),
});

const text = (maxLength?: number) =>
  (maxLength === undefined ? z.string() : z.string().max(maxLength)).optional();

// The service checks the id and the passwords, with the messages the web
// knows; the other fields must fit their columns.
const signUpFields = z.object({
  id: text(),
  password: text(),
  passwordCf: text(),
  username: text(16),
  aaaNum: text(16),
  schoolNum: text(8),
  major: text(32),
  email: text(64),
  /** The token `/signup/email/verify` answered for the email. */
  emailToken: text(64),
  mobile: text(16),
  introduction: text(),
  /** 'true' when the member agreed that 임원진 may read their mobile. */
  agreePrivacy: text(),
});

// The service checks each field, so a missing one is a 400 with its name.
const freshmanSignupBody = z.object({
  name: z.string().default(''),
  entranceYear: z.string().default(''),
  major: z.string().default(''),
  emailId: z.string().default(''),
  /** The token `/signup/email/verify` answered for the SNU email. */
  emailToken: z.string().max(64).default(''),
  mobile: z.string().default(''),
  id: z.string().default(''),
  password: z.string().default(''),
  passwordCf: z.string().default(''),
  agreePrivacy: z.boolean().default(false),
  agreeIntroduction: z.boolean().default(false),
  code: z.string().max(64).default(''),
});

const emailCodeBody = z.object({ email: z.string().max(64).default('') });

const emailVerifyBody = emailCodeBody.extend({
  code: z.string().max(16).default(''),
});

const duplicateCheckBody = z.object({ check_id: z.unknown().optional() });

/**
 * `/api/auth/...`: logging in (as a member or a guest), renewing the
 * session, signing up, 신입생 가입 (`/signup/freshman`), and checking the email
 * of either signup with a mailed code (`/signup/email/...`). Only `/check` needs a token.
 */
export const authRoutes = new Hono<AuthEnvironment>()
  .post(
    '/signup/freshman',
    zValidator('json', freshmanSignupBody, validationHook),
    async (context) =>
      context.json({
        success: true,
        member: await signUpFreshman(context.req.valid('json')),
      }),
  )
  .post(
    '/signup/email/code',
    zValidator('json', emailCodeBody, validationHook),
    async (context) => {
      await sendEmailCode(context.req.valid('json').email);
      return context.json({ success: true });
    },
  )
  .post(
    '/signup/email/verify',
    zValidator('json', emailVerifyBody, validationHook),
    async (context) => {
      const { email, code } = context.req.valid('json');
      return context.json({
        success: true,
        emailToken: await verifyEmailCode(email, code),
      });
    },
  )
  .get('/check', requireAuth, async (context) =>
    context.json({
      success: true,
      ...(await checkSession(context.get('actor'))),
    }),
  )
  .post(
    '/login',
    zValidator('json', loginBody, validationHook),
    async (context) => {
      const { id, password, autoLogin } = context.req.valid('json');
      const session = await logIn(id, password, Boolean(autoLogin));
      setTokenCookie(context, session.token);
      // The typo is the contract; the web does not read this field.
      return context.json({ sucess: true, ...session });
    },
  )
  .get('/login/guest', async (context) => {
    const session = await guestSession();
    setTokenCookie(context, session.token);
    return context.json({ sucess: true, ...session });
  })
  .post(
    '/signup',
    // The web uploads the profile photo after signing in
    // (`/upload/image`, then `PATCH /user`).
    zValidator('json', signUpFields, validationHook),
    async (context) => {
      await signUp(context.req.valid('json'));
      return context.json({ success: true });
    },
  )
  .post(
    '/signup/dupcheck',
    zValidator('json', duplicateCheckBody, validationHook),
    async (context) => {
      await assertLoginIdFree(context.req.valid('json').check_id);
      return context.json({ success: true });
    },
  );
