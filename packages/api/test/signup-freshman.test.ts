import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './helpers/request';
import { createUser } from './helpers/factories';
import { countUsers, signedUpMember, softDeleteUser } from './helpers/db';

/*
 * 신입생 가입: the freshman signup (`/auth/signup/freshman` on the web). The account is
 * created only with the signup code, with the next club number of the year.
 */

/** The last two digits of this year in Korea, as the API numbers members. */
const YY = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Seoul',
  year: '2-digit',
}).format(new Date());

let sequence = 0;
const FORM = () => {
  sequence += 1;
  return {
    name: '홍길동',
    entranceYear: `20${YY}`,
    major: '물리천문학부',
    emailId: `hong${sequence}`,
    mobile: '010-1234-5678',
    id: `fresh${sequence}`,
    password: 'secret1234',
    passwordCf: 'secret1234',
    agreePrivacy: true,
    agreeIntroduction: true,
    code: '3417',
  };
};

const signUp = (body: Record<string, unknown>) =>
  api().post('/api/auth/signup/freshman').send(body);

const signupCode = process.env.FRESHMAN_SIGNUP_CODE;
afterEach(() => {
  process.env.FRESHMAN_SIGNUP_CODE = signupCode;
});

describe('GET /api/auth/signup/freshman', () => {
  it('answers whether 신입생 가입 is open, without the code', async () => {
    const response = await api().get('/api/auth/signup/freshman');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, open: true });
    expect(JSON.stringify(response.body)).not.toContain('3417');
  });

  it('answers closed without a signup code on the server', async () => {
    process.env.FRESHMAN_SIGNUP_CODE = '';

    const response = await api().get('/api/auth/signup/freshman');

    expect(response.body.open).toBe(false);
  });
});

describe('POST /api/auth/signup/freshman', () => {
  it('creates a 해왕성 with the first club number of the year, who can log in', async () => {
    const form = FORM();

    const response = await signUp(form);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      member: { aaa_no: `${YY}AAA-001`, nickname: `${YY}홍길동`, grade: 8 },
    });
    expect(await signedUpMember(form.id)).toEqual({
      username: '홍길동',
      nickname: `${YY}홍길동`,
      aaa_no: `${YY}AAA-001`,
      col_no: YY,
      major: '물리천문학부',
      email: `${form.emailId}@snu.ac.kr`,
      mobile: expect.stringMatching(/^v1:/),
      grade: 8,
      level: 0,
      privacy_agreed_at: expect.any(Date),
    });
    const login = await api()
      .post('/api/auth/login')
      .send({ id: form.id, password: form.password });
    expect(login.status).toBe(200);
    const own = await api()
      .get('/api/userinfo')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(own.body.userInfo.mobile).toBe('010-1234-5678');
  });

  it('continues after the largest number of the year, left members and both forms included', async () => {
    await createUser({ aaa_no: `${YY}AAA-001` });
    const left = await createUser({ aaa_no: `${YY}AAA-009` });
    await softDeleteUser(left);
    await createUser({ aaa_no: `aaa${YY}-7` });
    await createUser({ aaa_no: '99AAA-500' });

    const response = await signUp(FORM());

    expect(response.body.member.aaa_no).toBe(`${YY}AAA-010`);
  });

  it('gives freshmen signing up at once different numbers, none skipped', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => signUp(FORM())),
    );

    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200, 200, 200,
    ]);
    expect(
      responses.map((response) => response.body.member.aaa_no).sort(),
    ).toEqual([1, 2, 3, 4, 5].map((n) => `${YY}AAA-00${n}`));
  });

  it('creates nothing and takes no number with a wrong code', async () => {
    const response = await signUp({ ...FORM(), code: '0000' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: 'BAD_REQUEST',
      message: 'code is not correct',
      code: 2002,
    });
    expect(await countUsers()).toBe(0);
    expect((await signUp(FORM())).body.member.aaa_no).toBe(`${YY}AAA-001`);
  });

  it('takes the code with spaces around it', async () => {
    expect((await signUp({ ...FORM(), code: ' 3417 ' })).status).toBe(200);
  });

  it('answers 403 when freshman signup is closed', async () => {
    process.env.FRESHMAN_SIGNUP_CODE = '';

    const response = await signUp(FORM());

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      error: 'FORBIDDEN',
      message: 'freshman signup is closed',
      code: 2001,
    });
    expect(await countUsers()).toBe(0);
  });

  it('reads a two-digit entrance year and a mobile number without dashes', async () => {
    const form = { ...FORM(), entranceYear: '24', mobile: '01098765432' };

    await signUp(form);

    expect(await signedUpMember(form.id)).toMatchObject({ col_no: '24' });
    const login = await api()
      .post('/api/auth/login')
      .send({ id: form.id, password: form.password });
    const own = await api()
      .get('/api/userinfo')
      .set('Authorization', `Bearer ${login.body.token}`);
    expect(own.body.userInfo.mobile).toBe('010-9876-5432');
  });

  it.each([
    ['name', { name: '' }],
    ['name', { name: '홍길동길동길동' }],
    ['entranceYear', { entranceYear: '202' }],
    ['major', { major: ' ' }],
    ['emailId', { emailId: 'hong@snu.ac.kr' }],
    ['mobile', { mobile: '02-123-4567' }],
    ['id', { id: 'ab' }],
    ['password', { password: 'short1', passwordCf: 'short1' }],
    ['passwordCf', { passwordCf: 'other1234' }],
    ['agreePrivacy', { agreePrivacy: false }],
    ['agreeIntroduction', { agreeIntroduction: undefined }],
  ])('answers 400 for an invalid %s', async (field, override) => {
    const response = await signUp({ ...FORM(), ...override });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(`${field} is not valid`);
    expect(await countUsers()).toBe(0);
  });

  it('answers 409 when the login id or the SNU email is taken', async () => {
    const first = FORM();
    await signUp(first);

    const sameId = await signUp({ ...FORM(), id: first.id });
    const sameEmail = await signUp({
      ...FORM(),
      emailId: first.emailId.toUpperCase(),
    });

    expect(sameId.status).toBe(409);
    expect(sameId.body).toMatchObject({ message: 'id is taken', code: 2003 });
    expect(sameEmail.status).toBe(409);
    expect(sameEmail.body).toMatchObject({
      message: 'email is taken',
      code: 2004,
    });
    expect(await countUsers()).toBe(1);
  });

  // Last in the file: it moves the clock, so earlier wrong codes don't count.
  it('stops taking codes for 10 minutes after 10 wrong ones', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      vi.setSystemTime(Date.now() + 24 * 60 * 60 * 1000);
      for (let attempt = 0; attempt < 10; attempt += 1) {
        expect((await signUp({ ...FORM(), code: '0000' })).status).toBe(400);
      }

      const locked = await signUp(FORM());
      expect(locked.status).toBe(429);
      expect(locked.body).toEqual({
        success: false,
        error: 'TOO_MANY_REQUESTS',
        message: 'too many wrong codes',
        code: 2005,
      });
      expect(await countUsers()).toBe(0);

      vi.setSystemTime(Date.now() + 10 * 60 * 1000);
      expect((await signUp(FORM())).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});
