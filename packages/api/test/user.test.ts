import { describe, expect, it } from 'vitest';
import { api } from './helpers/request';
import {
  bearer,
  createUser,
  emailHashOf,
  verifyEmail,
  type User,
} from './helpers/factories';
import {
  gradeOf,
  profileOf,
  softDeleteUser,
  storedContactOf,
  withGradeChangedDuring,
  withRowsLocked,
} from './helpers/db';

/*
 * The member's own profile edit (`UserService.updateMyUserInfo`, the body of
 * `UpdateUserInfoRequest`) and the grade change on the member list
 * (`UserService.updateUserGrade`).
 */

const PROFILE = {
  username: '홍길동',
  aaa_no: '23AAA-12',
  email: 'hong@example.com',
  mobile: '010-1234-5678',
  major: 'Physics',
  col_no: '23',
  profile_url: 'https://bucket.example.com/profile.jpg',
  profile_path: '/profile/old.jpg',
  introduction: 'Hello',
};

const editUnverified = (user: User, body: Record<string, unknown>) =>
  api().patch('/api/user').set('Authorization', bearer(user)).send(body);

/** Edits the profile as the web does, with the email (if any) verified. */
async function edit(user: User, body: Record<string, unknown>) {
  const { email } = body;
  return editUnverified(user, {
    ...body,
    ...(typeof email === 'string' && { emailToken: await verifyEmail(email) }),
  });
}

describe('PATCH /api/user', () => {
  it('saves the profile, with the generation from the club number in the nickname', async () => {
    const user = await createUser({ grade: 8 });

    const response = await edit(user, PROFILE);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
    expect(await profileOf(user)).toEqual({
      username: '홍길동',
      nickname: '23홍길동',
      aaa_no: '23AAA-12',
      col_no: '23',
      major: 'Physics',
      email: expect.stringMatching(/^v1:/),
      mobile: expect.stringMatching(/^v1:/),
      introduction: 'Hello',
      grade: 8,
      level: 0,
      profile_path: '/profile/old.jpg',
      profile_url: 'https://bucket.example.com/profile.jpg',
    });
  });

  it('stores the mobile number encrypted, and answers it decrypted to the member', async () => {
    const user = await createUser({ grade: 8 });

    await edit(user, PROFILE);
    const own = await api()
      .get('/api/userinfo')
      .set('Authorization', bearer(user));

    expect((await profileOf(user)).mobile).not.toContain('5678');
    expect(own.body.userInfo.mobile).toBe('010-1234-5678');
  });

  it('stores the email encrypted, and answers it decrypted to the member', async () => {
    const user = await createUser({ grade: 8 });

    await edit(user, PROFILE);
    const own = await api()
      .get('/api/userinfo')
      .set('Authorization', bearer(user));

    expect(await storedContactOf(user)).toMatchObject({
      email: expect.stringMatching(/^v1:/),
      email_hash: emailHashOf('hong@example.com'),
    });
    expect(own.body.userInfo.email).toBe('hong@example.com');
  });

  it("answers 409 for another member's email, whatever its case, and saves nothing", async () => {
    await createUser({ email: 'hong@example.com' });
    const user = await createUser({ grade: 8 });
    const before = await profileOf(user);

    const response = await edit(user, {
      ...PROFILE,
      email: 'Hong@Example.com',
    });

    expect(response.status).toBe(409);
    expect(response.body).toMatchObject({
      message: 'email is taken',
      code: 2004,
    });
    expect(await profileOf(user)).toEqual(before);
  });

  it('saves the other fields of a member whose email was already shared, without verifying it', async () => {
    await createUser({ email: 'hong@example.com' });
    const user = await createUser({ grade: 8, email: 'hong@example.com' });

    const response = await editUnverified(user, {
      ...PROFILE,
      email: 'Hong@example.com',
    });

    expect(response.status).toBe(200);
    expect(await profileOf(user)).toMatchObject({ major: 'Physics' });
  });

  it.each([
    ['no token', async () => undefined],
    ["another email's token", () => verifyEmail('kim@example.com')],
    [
      'a token from over a day ago',
      () =>
        verifyEmail(PROFILE.email, new Date(Date.now() - 25 * 60 * 60 * 1000)),
    ],
  ])(
    'answers 400 (2008) for a new email with %s, and saves nothing',
    async (_case, tokenOf) => {
      const user = await createUser({ grade: 8 });
      const before = await profileOf(user);

      const response = await editUnverified(user, {
        ...PROFILE,
        emailToken: await tokenOf(),
      });

      expect(response.status).toBe(400);
      expect(response.body).toMatchObject({
        message: 'email is not verified',
        code: 2008,
      });
      expect(await profileOf(user)).toEqual(before);
    },
  );

  it('uses the token up', async () => {
    const user = await createUser({ grade: 8 });
    const emailToken = await verifyEmail(PROFILE.email);

    const first = await editUnverified(user, { ...PROFILE, emailToken });
    await edit(user, { email: 'other@example.com' });
    const second = await editUnverified(user, { ...PROFILE, emailToken });

    expect(first.status).toBe(200);
    expect(second.status).toBe(400);
    expect(second.body.code).toBe(2008);
  });

  it('gives an email to only one of two members who take it at once', async () => {
    const users = [await createUser(), await createUser()];

    const responses = await Promise.all(
      users.map((user) => edit(user, { email: 'new@example.com' })),
    );

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
  });

  it('frees the email it clears', async () => {
    const user = await createUser({ email: 'hong@example.com' });
    const other = await createUser();

    await edit(user, { email: null });

    expect(await storedContactOf(user)).toMatchObject({
      email: null,
      email_hash: null,
    });
    expect((await edit(other, { email: 'hong@example.com' })).status).toBe(200);
  });

  it('keeps an empty mobile number empty', async () => {
    const user = await createUser({ grade: 8 });

    await edit(user, { mobile: '' });

    expect((await profileOf(user)).mobile).toBe('');
  });

  it.each([
    ['AAA23-1', '23홍길동'],
    ['hello', '홍길동'],
    ['', '홍길동'],
  ])(
    'reads the club number %j into the nickname %j',
    async (aaaNo, nickname) => {
      const user = await createUser({ grade: 8 });

      await edit(user, { ...PROFILE, aaa_no: aaaNo });

      expect(await profileOf(user)).toMatchObject({ aaa_no: aaaNo, nickname });
    },
  );

  it.each([
    ['a new member with a club number', 9, '23AAA-12', 8],
    // The web checks the club number's format before it sends it.
    ['a new member with any club number', 9, 'hello', 8],
    ['a new member without a club number', 9, '', 9],
    ['a member without a club number', 8, '', 8],
    ['staff', 6, '', 6],
  ])('sets the grade of %s', async (_case, grade, aaaNo, expected) => {
    const user = await createUser({ grade });

    await edit(user, { ...PROFILE, aaa_no: aaaNo });

    expect(await gradeOf(user)).toBe(expected);
  });

  it('leaves out the fields the body leaves out, and clears the ones it sends as null', async () => {
    const user = await createUser({ grade: 9 });
    const before = await profileOf(user);

    await edit(user, { introduction: 'Only this', profile_url: null });

    expect(await profileOf(user)).toEqual({
      ...before,
      introduction: 'Only this',
      profile_url: null,
    });
  });

  it('sets only the profile photo, keeping the grade, as the web does right after signup', async () => {
    const user = await createUser({ grade: 8, aaa_no: '26AAA-001' });
    const before = await profileOf(user);
    const url = 'https://bucket.example.com/image/profile/20261211/new';

    await edit(user, { profile_url: url, profile_path: url });

    expect(await profileOf(user)).toEqual({
      ...before,
      profile_url: url,
      profile_path: url,
    });
  });

  it('takes a number as the college number', async () => {
    const user = await createUser();

    await edit(user, { ...PROFILE, col_no: 23 });

    expect((await profileOf(user)).col_no).toBe('23');
  });

  it('answers 404 for a member who left', async () => {
    const user = await createUser();
    await softDeleteUser(user);

    const response = await edit(user, PROFILE);

    expect(response.status).toBe(404);
    expect(response.body).toEqual({
      success: false,
      error: 'NOT_FOUND',
      message: 'id is not correct',
    });
  });
});

describe('PATCH /api/user/:user_uuid/grade', () => {
  const change = (actor: User, uuid: string, body: Record<string, unknown>) =>
    api()
      .patch(`/api/user/${uuid}/grade`)
      .set('Authorization', bearer(actor))
      .send(body);

  it('takes the grade as a string too', async () => {
    const manager = await createUser({ grade: 1 });
    const member = await createUser({ grade: 9 });

    const response = await change(manager, member.user_uuid, { grade: '8' });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
    expect(await gradeOf(member)).toBe(8);
  });

  it('answers 400 without a grade and 404 for an unknown member', async () => {
    const manager = await createUser({ grade: 1 });
    const member = await createUser({ grade: 9 });
    const leaver = await createUser({ grade: 9 });
    await softDeleteUser(leaver);

    const responses = [
      await change(manager, member.user_uuid, {}),
      await change(manager, '00000000-0000-4000-8000-000000000000', {
        grade: 8,
      }),
      await change(manager, leaver.user_uuid, { grade: 8 }),
    ];

    expect(responses.map((response) => response.body)).toEqual([
      { success: false, error: 'BAD_REQUEST', message: 'grade is not valid' },
      { success: false, error: 'NOT_FOUND', message: 'user not found' },
      { success: false, error: 'NOT_FOUND', message: 'user not found' },
    ]);
  });
});

describe('member edits after the move', () => {
  it('answers 400 for a field longer than its column, and saves nothing', async () => {
    const user = await createUser();
    const before = await profileOf(user);

    const responses = [
      await edit(user, { ...PROFILE, username: 'x'.repeat(17) }),
      await edit(user, { ...PROFILE, email: `${'x'.repeat(60)}@example.com` }),
      // The generation makes the nickname 2 characters longer.
      await edit(user, { ...PROFILE, username: 'x'.repeat(15) }),
    ];

    expect(responses.map((response) => response.status)).toEqual([
      400, 400, 400,
    ]);
    expect(responses.map((response) => response.body.error)).toEqual([
      'BAD_REQUEST',
      'BAD_REQUEST',
      'BAD_REQUEST',
    ]);
    expect(await profileOf(user)).toEqual(before);
  });

  it('keeps the nickname when the body has no name', async () => {
    const user = await createUser({ grade: 9 });

    await edit(user, { aaa_no: '23AAA-12' });

    expect(await profileOf(user)).toMatchObject({
      nickname: user.nickname,
      aaa_no: '23AAA-12',
    });
  });

  it('answers 404 for a malformed member uuid', async () => {
    const response = await api()
      .patch('/api/user/nope/grade')
      .set('Authorization', bearer(await createUser({ grade: 1 })))
      .send({ grade: 8 });

    expect(response.status).toBe(404);
  });

  it('finds the member by an uppercase uuid', async () => {
    const member = await createUser({ grade: 9 });

    const response = await api()
      .patch(`/api/user/${member.user_uuid.toUpperCase()}/grade`)
      .set('Authorization', bearer(await createUser({ grade: 1 })))
      .send({ grade: 8 });

    expect(response.status).toBe(200);
    expect(await gradeOf(member)).toBe(8);
  });

  it('no longer serves the profile photo migration', async () => {
    const response = await api()
      .post('/api/user/migrate')
      .set('Authorization', bearer(await createUser({ grade: 1 })));

    expect(response.status).toBe(404);
  });
});

describe('PATCH /api/user/:user_uuid/grade after the move', () => {
  it("waits for a change to the manager's own grade before deciding", async () => {
    const manager = await createUser({ grade: 3 });
    const member = await createUser({ grade: 9 });

    // Another request holds the manager's row, e.g. while demoting them.
    const response = await withRowsLocked(
      'tb_user',
      { user_id: manager.user_id },
      () =>
        api()
          .patch(`/api/user/${member.user_uuid}/grade`)
          .set('Authorization', bearer(manager))
          .send({ grade: 8 }),
    );

    // The lock timeout ends the wait; nothing was changed.
    expect(response.status).toBe(500);
    expect(await gradeOf(member)).toBe(9);
  });
  it.each([
    [
      'one member',
      (member: User) => ({
        path: `/api/user/${member.user_uuid}/grade`,
        body: { grade: 8 },
      }),
    ],
    [
      'many members',
      (member: User) => ({
        path: '/api/user/grade',
        body: { user_uuids: [member.user_uuid], grade: 8 },
      }),
    ],
  ])(
    'refuses a change of %s when the manager is demoted meanwhile',
    async (_case, request) => {
      const manager = await createUser({ grade: 3 });
      const member = await createUser({ grade: 9 });
      const { path, body } = request(member);

      const response = await withGradeChangedDuring(manager, 9, () =>
        api().patch(path).set('Authorization', bearer(manager)).send(body),
      );

      expect(response.status).toBe(403);
      expect(await gradeOf(member)).toBe(9);
    },
  );
});
