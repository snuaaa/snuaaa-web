import { describe, expect, it } from 'vitest';
import { SendEmailCommand } from '@aws-sdk/client-ses';
import { api } from './helpers/request';
import { sesMock } from './helpers/aws';
import { createUser, verifyEmail } from './helpers/factories';
import {
  ageEmailCodes,
  countUsers,
  emailCodeRows,
  softDeleteUser,
} from './helpers/db';

/*
 * 이메일 인증 on signup: a code mailed to the email, the token the right code
 * gives, and the signup that uses the token up.
 */

const EMAIL = 'hong@example.com';

const sendCode = (email = EMAIL) =>
  api().post('/api/auth/signup/email/code').send({ email });

const verify = (code: string, email = EMAIL) =>
  api().post('/api/auth/signup/email/verify').send({ email, code });

let sequence = 0;
const signUp = (emailToken?: string, email = EMAIL) => {
  sequence += 1;
  return api()
    .post('/api/auth/signup/')
    .send({
      id: `mail${sequence}`,
      password: 'secret1234',
      passwordCf: 'secret1234',
      username: '홍길동',
      email,
      emailToken,
    });
};

/** The code in the last mail. */
function mailedCode() {
  const input = sesMock.commandCalls(SendEmailCommand).at(-1)!.args[0].input;
  return /인증번호는 ([0-9]{6})입니다/.exec(
    input.Message?.Body?.Text?.Data ?? '',
  )![1];
}

const wrongFor = (code: string) => (code === '000000' ? '000001' : '000000');

const sentCount = () => sesMock.commandCalls(SendEmailCommand).length;

describe('POST /api/auth/signup/email/code', () => {
  it('mails a code that verifies the email for a signup', async () => {
    const sent = await sendCode();

    expect(sent.status).toBe(200);
    expect(sent.body).toEqual({ success: true });
    const { input } = sesMock.commandCalls(SendEmailCommand)[0].args[0];
    expect(input.Destination?.ToAddresses).toEqual([EMAIL]);
    expect(input.Source).toBe('no-reply@snuaaa.net');

    const verified = await verify(mailedCode());
    expect(verified.status).toBe(200);
    expect(verified.body).toEqual({
      success: true,
      emailToken: expect.any(String),
    });
    expect((await signUp(verified.body.emailToken)).status).toBe(200);
  });

  it('stores neither the email nor the code nor the token', async () => {
    await sendCode();
    const code = mailedCode();
    const { body } = await verify(code);

    const stored = JSON.stringify(await emailCodeRows());

    expect(stored).not.toContain('hong');
    expect(stored).not.toContain(`"${code}"`);
    expect(stored).not.toContain(body.emailToken);
  });

  it.each(['', 'hong', 'hong@example', 'a b@example.com', 'a@b.com,c@d.com'])(
    'answers 400 for %j and mails nothing',
    async (email) => {
      const response = await sendCode(email);

      expect(response.status).toBe(400);
      expect(response.body.message).toBe('email is not valid');
      expect(sentCount()).toBe(0);
    },
  );

  it('answers 429 within a minute of the last code, for that email only', async () => {
    await sendCode();

    const again = await sendCode('HONG@example.com');
    const other = await sendCode('kim@example.com');

    expect(again.status).toBe(429);
    expect(again.body).toEqual({
      success: false,
      error: 'TOO_MANY_REQUESTS',
      message: 'codes were sent too often',
      code: 2005,
    });
    expect(other.status).toBe(200);
    expect(sentCount()).toBe(2);
  });

  it('sends one code to an email asked for twice at once', async () => {
    const responses = await Promise.all([sendCode(), sendCode()]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 429,
    ]);
    expect(sentCount()).toBe(1);
  });

  it('sends at most 5 codes an hour to an email', async () => {
    for (let i = 0; i < 5; i += 1) {
      expect((await sendCode()).status).toBe(200);
      await ageEmailCodes(2);
    }

    expect((await sendCode()).status).toBe(429);
    await ageEmailCodes(60);
    expect((await sendCode()).status).toBe(200);
  });

  it('may be asked again right away when the mail fails', async () => {
    sesMock.on(SendEmailCommand).rejectsOnce(new Error('SES is down'));

    expect((await sendCode()).status).toBe(500);
    expect((await sendCode()).status).toBe(200);
  });

  it("does not tell that a member has the email, and deletes old codes' rows", async () => {
    await createUser({ email: EMAIL });
    await sendCode('old@example.com');
    await ageEmailCodes(3 * 24 * 60);

    expect((await sendCode()).status).toBe(200);
    expect(await emailCodeRows()).toHaveLength(1);
  });
});

describe('POST /api/auth/signup/email/verify', () => {
  it('answers 400 (2006) for a wrong code, and stops after 5', async () => {
    await sendCode();
    const code = mailedCode();

    for (let i = 0; i < 5; i += 1) {
      const wrong = await verify(wrongFor(code));
      expect(wrong.status).toBe(400);
      expect(wrong.body.code).toBe(2006);
    }

    const right = await verify(code);
    expect(right.status).toBe(400);
    expect(right.body).toMatchObject({
      message: 'code is expired',
      code: 2007,
    });
  });

  it('answers 400 (2007) without a code sent, and after 10 minutes', async () => {
    expect((await verify('123456')).body.code).toBe(2007);
    await sendCode();
    await ageEmailCodes(11);

    expect((await verify(mailedCode())).body.code).toBe(2007);
  });

  it('takes only the last code', async () => {
    await sendCode();
    const first = mailedCode();
    await ageEmailCodes(2);
    await sendCode();
    const second = mailedCode();

    if (first !== second) {
      expect((await verify(first)).body.code).toBe(2006);
    }
    expect((await verify(second)).status).toBe(200);
  });

  it("does not take another email's code", async () => {
    await sendCode();
    const code = mailedCode();
    await sendCode('kim@example.com');
    if (mailedCode() === code) return;

    expect((await verify(code, 'kim@example.com')).body.code).toBe(2006);
  });

  it('answers 409 (2004) after the right code when a member has the email', async () => {
    await createUser({ email: 'Hong@example.com' });
    await sendCode();

    const response = await verify(mailedCode());

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      message: 'email is taken',
      code: 2004,
    });
  });

  it('gives the email of a member who left', async () => {
    await softDeleteUser(await createUser({ email: EMAIL }));
    await sendCode();

    expect((await verify(mailedCode())).status).toBe(200);
  });
});

describe('POST /api/auth/signup with a verified email', () => {
  it.each([
    ['no token', async () => undefined],
    ['an unknown token', async () => 'x'.repeat(43)],
    ["another email's token", () => verifyEmail('kim@example.com')],
    [
      'a token from over a day ago',
      () => verifyEmail(EMAIL, new Date(Date.now() - 25 * 60 * 60 * 1000)),
    ],
  ])('answers 400 (2008) for %s', async (_case, tokenOf) => {
    const response = await signUp(await tokenOf());

    expect(response.status).toBe(400);
    expect(response.body).toMatchObject({
      message: 'email is not verified',
      code: 2008,
    });
    expect(await countUsers()).toBe(0);
  });

  it('answers 409 when a member took the email since', async () => {
    const token = await verifyEmail(EMAIL);
    await createUser({ email: EMAIL });

    const response = await signUp(token);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe(2004);
  });

  it('creates one account when the same email signs up twice at once', async () => {
    const tokens = [await verifyEmail(EMAIL), await verifyEmail(EMAIL)];

    const responses = await Promise.all(tokens.map((token) => signUp(token)));

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
    expect(await countUsers()).toBe(1);
  });

  it('does not take the token as a login', async () => {
    const token = await verifyEmail(EMAIL);

    const response = await api()
      .get('/api/auth/check')
      .set('Authorization', `Bearer ${token}`);

    expect(response.status).toBe(401);
  });
});
