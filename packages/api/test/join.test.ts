import { afterEach, describe, expect, it } from 'vitest';
import { api } from './helpers/request';
import { createUser } from './helpers/factories';
import { countUsers, joinedMember, softDeleteUser } from './helpers/db';

/*
 * 신입생 가입: the freshman join form (`/join` on the web). The account is
 * created only with the join code, with the next club number of the year.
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
    course: '학부',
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

const join = (body: Record<string, unknown>) =>
  api().post('/api/auth/join').send(body);

const joinCode = process.env.JOIN_CODE;
afterEach(() => {
  process.env.JOIN_CODE = joinCode;
});

describe('GET /api/auth/join', () => {
  it('answers whether joining is open, the fee and the account, without the code', async () => {
    const response = await api().get('/api/auth/join');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      open: true,
      fee: 25000,
      account: '테스트은행 000-00-000000 (예금주 SNUAAA)',
    });
    expect(JSON.stringify(response.body)).not.toContain('3417');
  });

  it('answers closed without a join code on the server', async () => {
    process.env.JOIN_CODE = '';

    const response = await api().get('/api/auth/join');

    expect(response.body.open).toBe(false);
  });
});

describe('POST /api/auth/join', () => {
  it('creates a 해왕성 with the first club number of the year, who can log in', async () => {
    const form = FORM();

    const response = await join(form);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      member: { aaa_no: `${YY}AAA-001`, nickname: `${YY}홍길동`, grade: 8 },
    });
    expect(await joinedMember(form.id)).toEqual({
      username: '홍길동',
      nickname: `${YY}홍길동`,
      aaa_no: `${YY}AAA-001`,
      col_no: YY,
      major: '물리천문학부',
      email: `${form.emailId}@snu.ac.kr`,
      mobile: expect.stringMatching(/^v1:/),
      course: '학부',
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

    const response = await join(FORM());

    expect(response.body.member.aaa_no).toBe(`${YY}AAA-010`);
  });

  it('gives freshmen joining at once different numbers, none skipped', async () => {
    const responses = await Promise.all(
      Array.from({ length: 5 }, () => join(FORM())),
    );

    expect(responses.map((response) => response.status)).toEqual([
      200, 200, 200, 200, 200,
    ]);
    expect(
      responses.map((response) => response.body.member.aaa_no).sort(),
    ).toEqual([1, 2, 3, 4, 5].map((n) => `${YY}AAA-00${n}`));
  });

  it('creates nothing and takes no number with a wrong code', async () => {
    const response = await join({ ...FORM(), code: '0000' });

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: 'BAD_REQUEST',
      message: 'code is not correct',
      code: 2002,
    });
    expect(await countUsers()).toBe(0);
    expect((await join(FORM())).body.member.aaa_no).toBe(`${YY}AAA-001`);
  });

  it('takes the code with spaces around it', async () => {
    expect((await join({ ...FORM(), code: ' 3417 ' })).status).toBe(200);
  });

  it('answers 403 when joining is closed', async () => {
    process.env.JOIN_CODE = '';

    const response = await join(FORM());

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      error: 'FORBIDDEN',
      message: 'joining is closed',
      code: 2001,
    });
    expect(await countUsers()).toBe(0);
  });

  it('reads a two-digit entrance year and a mobile number without dashes', async () => {
    const form = { ...FORM(), entranceYear: '24', mobile: '01098765432' };

    await join(form);

    expect(await joinedMember(form.id)).toMatchObject({ col_no: '24' });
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
    ['course', { course: '박사' }],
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
    const response = await join({ ...FORM(), ...override });

    expect(response.status).toBe(400);
    expect(response.body.message).toBe(`${field} is not valid`);
    expect(await countUsers()).toBe(0);
  });

  it('answers 409 when the login id or the SNU email is taken', async () => {
    const first = FORM();
    await join(first);

    const sameId = await join({ ...FORM(), id: first.id });
    const sameEmail = await join({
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
});
