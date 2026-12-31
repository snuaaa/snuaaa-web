import { describe, expect, it } from 'vitest';
import { api } from './helpers/request';
import {
  bearer,
  createUser,
  verifyEmail,
  type User,
} from './helpers/factories';
import {
  encryptPlainEmails,
  encryptPlainMobiles,
} from '../src/db/encryptContacts';
import {
  clearEmailHash,
  contactViewsOf,
  countGradeLogs,
  gradeLogsOf,
  gradeOf,
  profileOf,
  softDeleteUser,
  storedContactOf,
  withFailingWrites,
  withRowsLocked,
} from './helpers/db';

/*
 * Member management for 임원진 (토성, 6) and above: the member list with
 * filters and contact details, bulk grade changes, club number fixes and
 * the grade log, all under `/api/user`.
 */

const FORBIDDEN = {
  success: false,
  error: 'FORBIDDEN',
  message: 'only grade 1-6, except 4, can manage members',
};

describe('GET /api/user/list', () => {
  const list = (actor: User, query: Record<string, string> = {}) =>
    api()
      .get('/api/user/list')
      .query(query)
      .set('Authorization', bearer(actor));

  it.each([
    ['below 임원진', 7],
    ['to 전 회장', 4],
  ])('answers 403 %s', async (_case, grade) => {
    const response = await list(await createUser({ grade }));

    expect(response.status).toBe(403);
    expect(response.body).toEqual(FORBIDDEN);
  });

  it('reads the grade from the database, not the token', async () => {
    const officer = await createUser({ grade: 7 });
    const stale = bearer({ ...officer, grade: 6 });

    const response = await api()
      .get('/api/user/list')
      .set('Authorization', stale);

    expect(response.status).toBe(403);
  });

  it('answers the members without their contact details or those who left', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({
      grade: 8,
      username: '홍길동',
      aaa_no: '26AAA-001',
      mobile: '010-1234-5678',
      major: '물리천문학부',
    });
    await softDeleteUser(await createUser({ grade: 8 }));

    const response = await list(officer, { sort: 'user_id', order: 'ASC' });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.count).toBe(2);
    expect(response.body.users[1]).toMatchObject({
      user_uuid: member.user_uuid,
      id: member.id,
      username: '홍길동',
      aaa_no: '26AAA-001',
      major: '물리천문학부',
      grade: 8,
    });
    for (const key of ['password', 'email', 'mobile']) {
      expect(response.body.users[1]).not.toHaveProperty(key);
    }
  });

  it('filters by grade, generation, club number and text, and counts the matches', async () => {
    const officer = await createUser({ grade: 6, aaa_no: '24AAA-003' });
    const a = await createUser({ grade: 8, aaa_no: '26AAA-001' });
    const b = await createUser({ grade: 8, aaa_no: 'aaa26-2' });
    const c = await createUser({ grade: 7, aaa_no: '26AAA-003' });
    const d = await createUser({ grade: 9, aaa_no: null, username: '김신입' });
    const e = await createUser({
      grade: 9,
      aaa_no: '',
      mobile: '010-9999-1111',
    });

    const uuids = async (query: Record<string, string>) => {
      const response = await list(officer, {
        sort: 'user_id',
        order: 'ASC',
        ...query,
      });
      expect(response.status).toBe(200);
      expect(response.body.count).toBe(response.body.users.length);
      return response.body.users.map((user: User) => user.user_uuid);
    };

    expect(await uuids({ grade: '8' })).toEqual([a.user_uuid, b.user_uuid]);
    expect(await uuids({ grade: '7,9' })).toEqual([
      c.user_uuid,
      d.user_uuid,
      e.user_uuid,
    ]);
    expect(await uuids({ generation: '26' })).toEqual([
      a.user_uuid,
      b.user_uuid,
      c.user_uuid,
    ]);
    expect(await uuids({ generation: '26', grade: '8' })).toEqual([
      a.user_uuid,
      b.user_uuid,
    ]);
    expect(await uuids({ hasAaaNo: 'false' })).toEqual([
      d.user_uuid,
      e.user_uuid,
    ]);
    expect(await uuids({ hasAaaNo: 'true', grade: '6' })).toEqual([
      officer.user_uuid,
    ]);
    expect(await uuids({ q: '신입' })).toEqual([d.user_uuid]);
    // The mobile number is encrypted, so it can't be searched.
    expect(await uuids({ q: '9999' })).toEqual([]);
    expect(await uuids({ q: d.id.toUpperCase() })).toEqual([d.user_uuid]);
    expect(await uuids({ q: '26aaa-00' })).toEqual([a.user_uuid, c.user_uuid]);
  });

  it('reads % and _ in the text literally', async () => {
    const officer = await createUser({ grade: 6 });
    await createUser({ username: 'a_b' });
    await createUser({ username: 'axb' });

    const response = await list(officer, { q: 'a_b' });

    expect(response.body.users.map((user: User) => user.id)).toHaveLength(1);
    expect((await list(officer, { q: '%' })).body.count).toBe(0);
  });

  it('pages with a fixed order, even when the sort column ties', async () => {
    const officer = await createUser({ grade: 6 });
    for (let i = 0; i < 4; i += 1) await createUser({ grade: 8 });

    const page = async (offset: number) =>
      (
        await list(officer, {
          grade: '8',
          sort: 'grade',
          limit: '2',
          offset: String(offset),
        })
      ).body.users.map((user: User) => user.user_uuid);

    const seen = [...(await page(0)), ...(await page(2))];
    expect(new Set(seen).size).toBe(4);
  });

  it.each([
    ['grade', 'eight'],
    ['grade', '8,'],
    ['generation', '2026'],
    ['hasAaaNo', 'yes'],
    ['q', 'x'.repeat(33)],
  ])('answers 400 for %s=%j', async (key, value) => {
    const response = await list(await createUser({ grade: 6 }), {
      [key]: value,
    });

    expect(response.status).toBe(400);
    expect(response.body.error).toBe('BAD_REQUEST');
  });
});

describe('PATCH /api/user/grade', () => {
  const changeAll = (actor: User, body: Record<string, unknown>) =>
    api()
      .patch('/api/user/grade')
      .set('Authorization', bearer(actor))
      .send(body);

  it('lets 임원진 confirm many 정회원 at once, as one logged batch', async () => {
    const officer = await createUser({ grade: 6 });
    const members = [
      await createUser({ grade: 8 }),
      await createUser({ grade: 8 }),
      await createUser({ grade: 9 }),
    ];

    const response = await changeAll(officer, {
      user_uuids: members.map((member) => member.user_uuid),
      grade: 7,
    });

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, changed: 3 });
    const logs = await Promise.all(members.map(gradeLogsOf));
    expect(logs.map((rows) => rows.length)).toEqual([1, 1, 1]);
    expect(logs[2][0]).toEqual({
      changed_by: officer.user_id,
      from_grade: 9,
      to_grade: 7,
      reason: 'manual',
      batch_id: expect.any(String),
    });
    expect(new Set(logs.map((rows) => rows[0].batch_id)).size).toBe(1);
    for (const member of members) expect(await gradeOf(member)).toBe(7);
  });

  it('leaves out members already at the grade, and repeated uuids', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({ grade: 8 });
    const already = await createUser({ grade: 7 });

    const response = await changeAll(officer, {
      user_uuids: [member.user_uuid, already.user_uuid, member.user_uuid],
      grade: 7,
    });

    expect(response.body).toEqual({ success: true, changed: 1 });
    expect(await gradeLogsOf(already)).toEqual([]);
    // A change of one member is not a batch.
    expect((await gradeLogsOf(member))[0].batch_id).toBeNull();
  });

  it('changes nobody when one member may not be changed', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({ grade: 8 });
    const peer = await createUser({ grade: 6 });

    const response = await changeAll(officer, {
      user_uuids: [member.user_uuid, peer.user_uuid],
      grade: 7,
    });

    expect(response.status).toBe(403);
    expect(response.body).toEqual({
      success: false,
      error: 'FORBIDDEN',
      message: "can only change members with a lower grade than one's own",
    });
    expect(await gradeOf(member)).toBe(8);
    expect(await countGradeLogs()).toBe(0);
  });

  it('changes nobody when one member is unknown or left', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({ grade: 8 });
    const leaver = await createUser({ grade: 8 });
    await softDeleteUser(leaver);

    const responses = [
      await changeAll(officer, {
        user_uuids: [member.user_uuid, leaver.user_uuid],
        grade: 7,
      }),
      await changeAll(officer, {
        user_uuids: [member.user_uuid, 'nope'],
        grade: 7,
      }),
    ];

    expect(responses.map((response) => response.status)).toEqual([404, 404]);
    expect(await gradeOf(member)).toBe(8);
  });

  it.each([
    ['a regular member', 7, { grade: 8 }],
    ['임원진, to their own grade', 6, { grade: 6 }],
  ])('rejects %s with 403', async (_case, actorGrade, body) => {
    const actor = await createUser({ grade: actorGrade });
    const member = await createUser({ grade: 9 });

    const response = await changeAll(actor, {
      user_uuids: [member.user_uuid],
      ...body,
    });

    expect(response.status).toBe(403);
    expect(await gradeOf(member)).toBe(9);
  });

  it.each([
    [
      'no members',
      { user_uuids: [], grade: 7 },
      'name 1-200 members at a time',
    ],
    [
      'too many members',
      {
        user_uuids: Array.from(
          { length: 201 },
          (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
        ),
        grade: 7,
      },
      'name 1-200 members at a time',
    ],
    [
      'a grade that does not exist',
      { user_uuids: ['x'], grade: 2 },
      'grade is not valid',
    ],
    ['no grade', { user_uuids: ['x'] }, 'grade is not valid'],
  ])('answers 400 for %s', async (_case, body, message) => {
    const response = await changeAll(await createUser({ grade: 1 }), body);

    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      success: false,
      error: 'BAD_REQUEST',
      message,
    });
  });

  it('answers 400 without a uuid list', async () => {
    const response = await changeAll(await createUser({ grade: 1 }), {
      grade: 7,
    });

    expect(response.status).toBe(400);
  });

  it('rolls the grades back when the log cannot be written', async () => {
    const officer = await createUser({ grade: 6 });
    const members = [
      await createUser({ grade: 8 }),
      await createUser({ grade: 8 }),
    ];

    const response = await withFailingWrites('tb_grade_log', 'INSERT', () =>
      changeAll(officer, {
        user_uuids: members.map((member) => member.user_uuid),
        grade: 7,
      }),
    );

    expect(response.status).toBe(500);
    for (const member of members) expect(await gradeOf(member)).toBe(8);
  });

  it('waits for a member locked by another request', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({ grade: 8 });

    let settled = false;
    let pending: Promise<{ status: number }> | undefined;
    await withRowsLocked('tb_user', { user_id: member.user_id }, async () => {
      pending = changeAll(officer, {
        user_uuids: [member.user_uuid],
        grade: 7,
      }).then((response) => {
        settled = true;
        return response;
      });
      await new Promise((resolve) => setTimeout(resolve, 300));
      expect(settled).toBe(false);
    });

    expect((await pending)?.status).toBe(200);
    expect(await gradeOf(member)).toBe(7);
  });
});

describe('PATCH /api/user/:user_uuid/grade logging', () => {
  it('logs a single change without a batch', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({ grade: 9 });

    await api()
      .patch(`/api/user/${member.user_uuid}/grade`)
      .set('Authorization', bearer(officer))
      .send({ grade: 8 });

    expect(await gradeLogsOf(member)).toEqual([
      {
        changed_by: officer.user_id,
        from_grade: 9,
        to_grade: 8,
        reason: 'manual',
        batch_id: null,
      },
    ]);
  });

  it('logs a new member who gives a club number on their profile', async () => {
    const member = await createUser({ grade: 9 });

    await api()
      .patch('/api/user')
      .set('Authorization', bearer(member))
      .send({ aaa_no: '26AAA-001' });

    expect(await gradeLogsOf(member)).toEqual([
      {
        changed_by: member.user_id,
        from_grade: 9,
        to_grade: 8,
        reason: 'profile',
        batch_id: null,
      },
    ]);
  });

  it('logs nothing when a profile edit keeps the grade', async () => {
    const member = await createUser({ grade: 8 });

    await api()
      .patch('/api/user')
      .set('Authorization', bearer(member))
      .send({ introduction: 'hi' });

    expect(await countGradeLogs()).toBe(0);
  });
});

describe('PATCH /api/user/:user_uuid/aaa-no', () => {
  const setNumber = (actor: User, target: User, aaaNo: unknown) =>
    api()
      .patch(`/api/user/${target.user_uuid}/aaa-no`)
      .set('Authorization', bearer(actor))
      .send({ aaa_no: aaaNo });

  it('lets 임원진 fix a club number, with the nickname following it', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({
      grade: 8,
      username: '홍길동',
      nickname: '25홍길동',
      aaa_no: '25AAA-010',
    });

    const response = await setNumber(officer, member, ' 26AAA-001 ');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true });
    expect(await profileOf(member)).toMatchObject({
      aaa_no: '26AAA-001',
      nickname: '26홍길동',
      grade: 8,
    });
  });

  it('lets 임원진 fix the number of a member of a higher grade', async () => {
    const officer = await createUser({ grade: 6 });
    const president = await createUser({ grade: 5, username: '회장' });

    const response = await setNumber(officer, president, '26AAA-002');

    expect(response.status).toBe(200);
    expect((await profileOf(president)).aaa_no).toBe('26AAA-002');
  });

  it.each([null, ''])('clears the number with %j', async (value) => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({
      grade: 8,
      username: '홍길동',
      aaa_no: '26AAA-001',
    });

    await setNumber(officer, member, value);

    expect(await profileOf(member)).toMatchObject({
      aaa_no: null,
      nickname: '홍길동',
      grade: 8,
    });
  });

  it('answers 409 when another member has the number, in any case', async () => {
    const officer = await createUser({ grade: 6 });
    await createUser({ aaa_no: '26AAA-001' });
    const member = await createUser({ grade: 8, aaa_no: '26AAA-009' });

    const response = await setNumber(officer, member, '26aaa-001');

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: 'CONFLICT',
      message: 'aaa_no is already taken',
    });
    expect((await profileOf(member)).aaa_no).toBe('26AAA-009');
  });

  it('frees the number of a member who left, and keeps a member’s own', async () => {
    const officer = await createUser({ grade: 6 });
    const leaver = await createUser({ aaa_no: '26AAA-001' });
    await softDeleteUser(leaver);
    const member = await createUser({ grade: 8, aaa_no: '26AAA-002' });

    expect((await setNumber(officer, member, '26AAA-002')).status).toBe(200);
    expect((await setNumber(officer, member, '26AAA-001')).status).toBe(200);
  });

  it.each(['26AAA', 'hello', '2026AAA-1', 'x'.repeat(17), 26])(
    'answers 400 for %j',
    async (value) => {
      const officer = await createUser({ grade: 6 });
      const member = await createUser({ grade: 8 });

      const response = await setNumber(officer, member, value);

      expect(response.status).toBe(400);
      expect(response.body.error).toBe('BAD_REQUEST');
    },
  );

  it('answers 403 below 임원진 and 404 for an unknown member', async () => {
    const member = await createUser({ grade: 8 });
    const leaver = await createUser({ grade: 8 });
    await softDeleteUser(leaver);
    const officer = await createUser({ grade: 6 });

    expect(
      (await setNumber(await createUser({ grade: 7 }), member, '26AAA-001'))
        .body,
    ).toEqual(FORBIDDEN);
    expect((await setNumber(officer, leaver, '26AAA-001')).status).toBe(404);
    const unknown = await api()
      .patch('/api/user/nope/aaa-no')
      .set('Authorization', bearer(officer))
      .send({ aaa_no: '26AAA-001' });
    expect(unknown.status).toBe(404);
  });

  it('gives a number to only one of two members asking at once', async () => {
    const officer = await createUser({ grade: 6 });
    const a = await createUser({ grade: 8 });
    const b = await createUser({ grade: 8 });

    const responses = await Promise.all([
      setNumber(officer, a, '26AAA-001'),
      setNumber(officer, b, '26AAA-001'),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      200, 409,
    ]);
  });
});

describe('GET /api/user/grade-logs', () => {
  const logs = (actor: User, query: Record<string, string> = {}) =>
    api()
      .get('/api/user/grade-logs')
      .query(query)
      .set('Authorization', bearer(actor));

  it('answers the changes newest first, with the member and who changed it', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({ grade: 9 });
    const other = await createUser({ grade: 9 });
    const change = (target: User, grade: number) =>
      api()
        .patch(`/api/user/${target.user_uuid}/grade`)
        .set('Authorization', bearer(officer))
        .send({ grade });
    await change(member, 8);
    await change(other, 8);
    await change(member, 7);

    const all = await logs(officer);
    const own = await logs(officer, { user_uuid: member.user_uuid });

    expect(all.status).toBe(200);
    expect(all.body.count).toBe(3);
    expect(own.body.count).toBe(2);
    expect(own.body.logs).toEqual([
      {
        id: expect.any(Number),
        user: {
          user_uuid: member.user_uuid,
          nickname: member.nickname,
          username: expect.any(String),
        },
        changed_by: {
          user_uuid: officer.user_uuid,
          nickname: officer.nickname,
          username: expect.any(String),
        },
        from_grade: 8,
        to_grade: 7,
        reason: 'manual',
        batch_id: null,
        created_at: expect.any(String),
      },
      expect.objectContaining({ from_grade: 9, to_grade: 8 }),
    ]);
  });

  it('answers no changes for an unknown member', async () => {
    const response = await logs(await createUser({ grade: 6 }), {
      user_uuid: 'nope',
    });

    expect(response.body).toEqual({ success: true, logs: [], count: 0 });
  });

  it('answers 403 below 임원진', async () => {
    const response = await logs(await createUser({ grade: 7 }));

    expect(response.status).toBe(403);
    expect(response.body).toEqual(FORBIDDEN);
  });
});

describe('GET /api/user/:user_uuid/contact', () => {
  const contact = (actor: User, uuid: string) =>
    api().get(`/api/user/${uuid}/contact`).set('Authorization', bearer(actor));

  /** A member who signed up (mobile encrypted) and agreed to share it. */
  async function signedUpMember() {
    const form = {
      id: 'newbie',
      password: 'secret12',
      passwordCf: 'secret12',
      username: '홍길동',
      email: 'hong@example.com',
      emailToken: await verifyEmail('hong@example.com'),
      mobile: '010-1234-5678',
      agreePrivacy: 'true',
    };
    const response = await api().post('/api/auth/signup').send(form);
    expect(response.status).toBe(200);
    const login = await api()
      .post('/api/auth/login')
      .send({ id: 'newbie', password: 'secret12' });
    return login.body.userInfo as User;
  }

  it('answers the mobile number decrypted to 임원진', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await signedUpMember();

    const response = await contact(officer, member.user_uuid);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      contact: {
        user_uuid: member.user_uuid,
        username: '홍길동',
        nickname: '홍길동',
        mobile: '010-1234-5678',
        privacy_agreed_at: expect.any(String),
      },
    });
  });

  it('answers a member of any grade, and one who joined before the consent', async () => {
    const officer = await createUser({ grade: 6 });
    const president = await createUser({ grade: 5, mobile: '010-5555-0000' });

    const response = await contact(officer, president.user_uuid);

    expect(response.body.contact).toMatchObject({
      mobile: '010-5555-0000',
      privacy_agreed_at: null,
    });
  });

  it.each([
    ['below 임원진', 7],
    ['to 전 회장', 4],
  ])('answers 403 %s', async (_case, grade) => {
    const member = await createUser();

    const response = await contact(
      await createUser({ grade }),
      member.user_uuid,
    );

    expect(response.status).toBe(403);
    expect(response.body).toEqual(FORBIDDEN);
  });

  it('answers 404 for a member who left or does not exist', async () => {
    const officer = await createUser({ grade: 6 });
    const leaver = await createUser();
    await softDeleteUser(leaver);

    expect((await contact(officer, leaver.user_uuid)).status).toBe(404);
    expect((await contact(officer, 'nope')).status).toBe(404);
    expect(await contactViewsOf(leaver)).toEqual([]);
  });

  it('records who read the number, each time', async () => {
    const officer = await createUser({ grade: 6 });
    const president = await createUser({ grade: 5 });
    const member = await createUser({ mobile: '010-1234-5678' });

    await contact(officer, member.user_uuid);
    await contact(president, member.user_uuid);
    await contact(officer, member.user_uuid);

    expect(
      (await contactViewsOf(member)).map((view) => view.viewed_by),
    ).toEqual([officer.user_id, president.user_id, officer.user_id]);
  });

  it('records nothing when the reader may not see the number', async () => {
    const member = await createUser({ mobile: '010-1234-5678' });

    await contact(await createUser({ grade: 7 }), member.user_uuid);
    await contact(await createUser({ grade: 4 }), member.user_uuid);

    expect(await contactViewsOf(member)).toEqual([]);
  });

  it('answers 500 without the number when the read cannot be recorded', async () => {
    const officer = await createUser({ grade: 6 });
    const member = await createUser({ mobile: '010-1234-5678' });

    const response = await withFailingWrites(
      'tb_contact_view_log',
      'INSERT',
      () => contact(officer, member.user_uuid),
    );

    expect(response.status).toBe(500);
    expect(JSON.stringify(response.body)).not.toContain('010-1234-5678');
  });
});

describe('encryptPlainMobiles', () => {
  it('encrypts the numbers stored before encryption, once', async () => {
    const officer = await createUser({ grade: 6 });
    const legacy = await createUser({ mobile: '010-1111-2222' });
    const empty = await createUser({ mobile: '' });

    expect(await encryptPlainMobiles()).toBe(2);
    const stored = (await storedContactOf(legacy)).mobile;
    expect(stored).toMatch(/^v1:/);
    expect(stored).not.toContain('2222');
    expect((await storedContactOf(empty)).mobile).toBe('');

    expect(await encryptPlainMobiles()).toBe(0);
    expect((await storedContactOf(legacy)).mobile).toBe(stored);
    const response = await api()
      .get(`/api/user/${legacy.user_uuid}/contact`)
      .set('Authorization', bearer(officer));
    expect(response.body.contact.mobile).toBe('010-1111-2222');
  });
});

describe('encryptPlainEmails', () => {
  it('encrypts and hashes the emails stored before encryption, once', async () => {
    const legacy = await createUser({
      username: '홍길동',
      email: 'Hong@example.com',
    });
    const empty = await createUser({ email: '' });
    await clearEmailHash(legacy);

    expect(await encryptPlainEmails()).toBe(1);
    const stored = await storedContactOf(legacy);
    expect(stored.email).toMatch(/^v1:/);
    expect(stored.email_hash).toMatch(/^[0-9a-f]{64}$/);
    expect((await storedContactOf(empty)).email).toBe('');

    expect(await encryptPlainEmails()).toBe(0);
    expect(await storedContactOf(legacy)).toEqual(stored);
    const own = await api()
      .get('/api/userinfo')
      .set('Authorization', bearer(legacy));
    expect(own.body.userInfo.email).toBe('Hong@example.com');
    const found = await api()
      .post('/api/userinfo/find/id')
      .send({ name: '홍길동', email: 'hong@example.com' });
    expect(found.status).toBe(200);
  });
});
