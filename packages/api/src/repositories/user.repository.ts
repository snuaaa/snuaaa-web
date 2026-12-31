import {
  and,
  asc,
  count,
  desc,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  like,
  ne,
  or,
  sql,
  type SQL,
} from 'drizzle-orm';
import { database, type Executor } from '../db/client';
import { statsLogin, user } from '../db/schema';

/** The author fields a content's detail shows (Sequelize's BASE_USER_FIELDS). */
export const authorJson = {
  user_id: user.user_id,
  user_uuid: user.user_uuid,
  nickname: user.nickname,
  introduction: user.introduction,
  grade: user.grade,
  level: user.level,
  profile_path: user.profile_path,
  profile_url: user.profile_url,
  deleted_at: user.deleted_at,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The id of the (not deleted) user with the uuid, or null. */
export async function findIdByUuid(
  userUuid: string,
  executor: Executor = database,
) {
  if (!UUID.test(userUuid)) {
    return null;
  }
  const [row] = await executor
    .select({ user_id: user.user_id })
    .from(user)
    .where(and(eq(user.user_uuid, userUuid), isNull(user.deleted_at)));
  return row?.user_id ?? null;
}

/** The (not deleted) user's grade, or null. */
export async function findGrade(userId: number, executor: Executor = database) {
  const [row] = await executor
    .select({ user_id: user.user_id, grade: user.grade })
    .from(user)
    .where(and(eq(user.user_id, userId), isNull(user.deleted_at)));
  return row ?? null;
}

/**
 * Locks the rows of a grade change, the manager's and the targets', in one
 * query in `user_id` order so two changes can't deadlock, and answers their
 * grades. Users who left and malformed uuids are left out.
 */
export async function lockGradesForChange(
  managerId: number,
  targetUuids: string[],
  executor: Executor,
) {
  // PostgreSQL answers uuids in lowercase, whatever case was asked.
  const valid = targetUuids
    .filter((userUuid) => UUID.test(userUuid))
    .map((userUuid) => userUuid.toLowerCase());
  const rows = await executor
    .select({
      user_id: user.user_id,
      user_uuid: user.user_uuid,
      grade: user.grade,
    })
    .from(user)
    .where(
      and(
        valid.length > 0
          ? or(eq(user.user_id, managerId), inArray(user.user_uuid, valid))
          : eq(user.user_id, managerId),
        isNull(user.deleted_at),
      ),
    )
    .orderBy(asc(user.user_id))
    .for('update');
  return {
    manager: rows.find((row) => row.user_id === managerId) ?? null,
    targets: rows.filter(
      (row) => row.user_uuid !== null && valid.includes(row.user_uuid),
    ),
  };
}

/** The (not deleted) user's name and grade, or null. */
export async function findNameAndGrade(
  userId: number,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({
      user_id: user.user_id,
      username: user.username,
      grade: user.grade,
    })
    .from(user)
    .where(and(eq(user.user_id, userId), isNull(user.deleted_at)));
  return row ?? null;
}

/** The (not deleted) user with the uuid, with their name and grade, or null. */
export async function findNameAndGradeByUuid(
  userUuid: string,
  executor: Executor = database,
) {
  if (!UUID.test(userUuid)) {
    return null;
  }
  const [row] = await executor
    .select({
      user_id: user.user_id,
      username: user.username,
      grade: user.grade,
    })
    .from(user)
    .where(and(eq(user.user_uuid, userUuid), isNull(user.deleted_at)));
  return row ?? null;
}

/** How many (not deleted) members of the grade have the name. */
export async function countByNameAndGrade(
  username: string,
  grade: number,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({ count: count() })
    .from(user)
    .where(
      and(
        eq(user.username, username),
        eq(user.grade, grade),
        isNull(user.deleted_at),
      ),
    );
  return row?.count ?? 0;
}

/** Moves every member of grade `from` to grade `to`; answers their ids. */
export async function changeGradeOfAll(
  from: number,
  to: number,
  executor: Executor = database,
) {
  const rows = await executor
    .update(user)
    .set({ grade: to, updated_at: new Date() })
    .where(eq(user.grade, from))
    .returning({ user_id: user.user_id });
  return rows.map((row) => row.user_id);
}

/** Sets the grade of every user with the ids. */
export async function setGrades(
  userIds: number[],
  grade: number,
  executor: Executor = database,
) {
  if (userIds.length === 0) {
    return;
  }
  await executor
    .update(user)
    .set({ grade, updated_at: new Date() })
    .where(inArray(user.user_id, userIds));
}

/**
 * The (not deleted) user with the uuid, with their name and club number,
 * locked for update, or null.
 */
export async function lockClubNumberByUuid(
  userUuid: string,
  executor: Executor,
) {
  if (!UUID.test(userUuid)) {
    return null;
  }
  const [row] = await executor
    .select({
      user_id: user.user_id,
      username: user.username,
      nickname: user.nickname,
      aaa_no: user.aaa_no,
    })
    .from(user)
    .where(and(eq(user.user_uuid, userUuid), isNull(user.deleted_at)))
    .for('update');
  return row ?? null;
}

/**
 * Whether another (not deleted) member has the club number, ignoring case.
 */
export async function isClubNumberTaken(
  aaaNo: string,
  exceptUserId: number,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({ user_id: user.user_id })
    .from(user)
    .where(
      and(
        sql`upper(${user.aaa_no}) = upper(${aaaNo})`,
        ne(user.user_id, exceptUserId),
        isNull(user.deleted_at),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/**
 * Takes a transaction-level lock that serializes club number changes, so
 * two requests can't both find a number free and both take it.
 */
export async function lockClubNumbers(executor: Executor) {
  await executor.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext('tb_user.aaa_no'))`,
  );
}

export type ProfileFields = Partial<
  Pick<
    typeof user.$inferInsert,
    | 'username'
    | 'nickname'
    | 'aaa_no'
    | 'col_no'
    | 'major'
    | 'email'
    | 'email_hash'
    | 'mobile'
    | 'introduction'
    | 'grade'
    | 'profile_path'
    | 'profile_url'
  >
>;

/** Updates the given profile fields; fields left `undefined` stay. */
export async function updateProfile(
  userId: number,
  fields: ProfileFields,
  executor: Executor = database,
) {
  await executor
    .update(user)
    .set({ ...fields, updated_at: new Date() })
    .where(eq(user.user_id, userId));
}

/** The (not deleted) user's own info, with their contact details, or null. */
export async function findOwnInfo(
  userId: number,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({
      user_id: user.user_id,
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      aaa_no: user.aaa_no,
      user_uuid: user.user_uuid,
      col_no: user.col_no,
      major: user.major,
      email: user.email,
      mobile: user.mobile,
      introduction: user.introduction,
      grade: user.grade,
      level: user.level,
      profile_path: user.profile_path,
      profile_url: user.profile_url,
      login_at: user.login_at,
    })
    .from(user)
    .where(and(eq(user.user_id, userId), isNull(user.deleted_at)));
  return row ?? null;
}

/**
 * The (not deleted) user's profile page, without their contact details, or
 * null.
 */
export async function findProfileByUuid(
  userUuid: string,
  executor: Executor = database,
) {
  if (!UUID.test(userUuid)) {
    return null;
  }
  const [row] = await executor
    .select({
      user_id: user.user_id,
      user_uuid: user.user_uuid,
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      aaa_no: user.aaa_no,
      col_no: user.col_no,
      major: user.major,
      introduction: user.introduction,
      grade: user.grade,
      level: user.level,
      profile_path: user.profile_path,
      profile_url: user.profile_url,
    })
    .from(user)
    .where(and(eq(user.user_uuid, userUuid), isNull(user.deleted_at)));
  return row ?? null;
}

/** The columns the member list can sort by. */
export const MEMBER_SORT_COLUMNS = {
  user_id: user.user_id,
  id: user.id,
  nickname: user.nickname,
  aaa_no: user.aaa_no,
  grade: user.grade,
  created_at: user.created_at,
  login_at: user.login_at,
};

export type MemberSort = keyof typeof MEMBER_SORT_COLUMNS;

/** A page of the (not deleted) members, for the staff's member list. */
export async function list(
  sort: { column: MemberSort; ascending: boolean },
  page: { limit: number; offset: number },
  executor: Executor = database,
) {
  const column = MEMBER_SORT_COLUMNS[sort.column];
  return executor
    .select({
      user_uuid: user.user_uuid,
      id: user.id,
      username: user.username,
      nickname: user.nickname,
      aaa_no: user.aaa_no,
      grade: user.grade,
      level: user.level,
      login_at: user.login_at,
      created_at: user.created_at,
    })
    .from(user)
    .where(isNull(user.deleted_at))
    .orderBy(sort.ascending ? asc(column) : desc(column))
    .limit(page.limit)
    .offset(page.offset);
}

export type MemberFilter = {
  /** Only these grades. */
  grades?: number[];
  /** The two digits of the generation in the club number (`26`). */
  generation?: string;
  /** Only members with (true) or without (false) a club number. */
  hasAaaNo?: boolean;
  /** Text in the name, nickname, login id or club number (not the encrypted mobile). */
  text?: string;
};

/** `LIKE` text that matches `text` literally. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, '\\$&');

function memberConditions(filter: MemberFilter) {
  const conditions: (SQL | undefined)[] = [isNull(user.deleted_at)];
  if (filter.grades?.length) {
    conditions.push(inArray(user.grade, filter.grades));
  }
  if (filter.generation) {
    // Both forms `generationOf` reads: 26AAA-1 and AAA26-1.
    conditions.push(
      or(
        ilike(user.aaa_no, `${filter.generation}AAA-%`),
        ilike(user.aaa_no, `AAA${filter.generation}-%`),
      ),
    );
  }
  if (filter.hasAaaNo === true) {
    conditions.push(and(isNotNull(user.aaa_no), ne(user.aaa_no, '')));
  } else if (filter.hasAaaNo === false) {
    conditions.push(or(isNull(user.aaa_no), eq(user.aaa_no, '')));
  }
  if (filter.text) {
    const pattern = `%${escapeLike(filter.text)}%`;
    conditions.push(
      or(
        ilike(user.username, pattern),
        ilike(user.nickname, pattern),
        ilike(user.id, pattern),
        ilike(user.aaa_no, pattern),
      ),
    );
  }
  return and(...conditions);
}

/**
 * A page of the (not deleted) members matching the filter, and how many
 * match. For staff only; contact details are left out (see `findContact`).
 */
export async function listForStaff(
  filter: MemberFilter,
  sort: { column: MemberSort; ascending: boolean },
  page: { limit: number; offset: number },
  executor: Executor = database,
) {
  const where = memberConditions(filter);
  const column = MEMBER_SORT_COLUMNS[sort.column];
  const [rows, [total]] = await Promise.all([
    executor
      .select({
        user_uuid: user.user_uuid,
        id: user.id,
        username: user.username,
        nickname: user.nickname,
        aaa_no: user.aaa_no,
        col_no: user.col_no,
        major: user.major,
        grade: user.grade,
        level: user.level,
        profile_url: user.profile_url,
        profile_path: user.profile_path,
        login_at: user.login_at,
        created_at: user.created_at,
      })
      .from(user)
      .where(where)
      // user_id breaks ties, so pages don't overlap.
      .orderBy(
        sort.ascending ? asc(column) : desc(column),
        sort.ascending ? asc(user.user_id) : desc(user.user_id),
      )
      .limit(page.limit)
      .offset(page.offset),
    executor.select({ count: count() }).from(user).where(where),
  ]);
  return { rows, count: total.count };
}

/** How many (not deleted) members there are. */
export async function countAll(executor: Executor = database) {
  const [row] = await executor
    .select({ count: count() })
    .from(user)
    .where(isNull(user.deleted_at));
  return row.count;
}

/** The first (not deleted) members whose name contains the text. */
export async function searchByName(
  text: string,
  limit: number,
  executor: Executor = database,
) {
  return executor
    .select({
      user_uuid: user.user_uuid,
      username: user.username,
      nickname: user.nickname,
      profile_path: user.profile_path,
    })
    .from(user)
    .where(and(like(user.username, `%${text}%`), isNull(user.deleted_at)))
    .orderBy(asc(user.user_id))
    .limit(limit);
}

/** The (not deleted) user's password hash, or null when they left. */
export async function findPasswordHash(
  userId: number,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({ password: user.password })
    .from(user)
    .where(and(eq(user.user_id, userId), isNull(user.deleted_at)));
  return row ?? null;
}

/** Stores a new password hash. */
export async function updatePassword(
  userId: number,
  passwordHash: string,
  executor: Executor = database,
) {
  await executor
    .update(user)
    .set({ password: passwordHash, updated_at: new Date() })
    .where(eq(user.user_id, userId));
}

/**
 * Marks the user as left, unless they already left, and clears their
 * contact details (mobile and email), which a left member doesn't need.
 */
export async function softDelete(
  userId: number,
  executor: Executor = database,
) {
  await executor
    .update(user)
    .set({
      deleted_at: new Date(),
      mobile: null,
      email: null,
      email_hash: null,
    })
    .where(and(eq(user.user_id, userId), isNull(user.deleted_at)));
}

/**
 * The (not deleted) member's contact details as stored (the mobile number
 * encrypted), and when they agreed to share them, or null.
 */
export async function findContactByUuid(
  userUuid: string,
  executor: Executor = database,
) {
  if (!UUID.test(userUuid)) {
    return null;
  }
  const [row] = await executor
    .select({
      user_id: user.user_id,
      user_uuid: user.user_uuid,
      username: user.username,
      nickname: user.nickname,
      mobile: user.mobile,
      privacy_agreed_at: user.privacy_agreed_at,
    })
    .from(user)
    .where(and(eq(user.user_uuid, userUuid), isNull(user.deleted_at)));
  return row ?? null;
}

/** Up to `limit` users whose mobile number is still plain text. */
export async function listPlainMobiles(
  limit: number,
  executor: Executor = database,
) {
  return executor
    .select({ user_id: user.user_id, mobile: user.mobile })
    .from(user)
    .where(
      and(
        isNotNull(user.mobile),
        ne(user.mobile, ''),
        sql`${user.mobile} NOT LIKE 'v1:%'`,
      ),
    )
    .orderBy(asc(user.user_id))
    .limit(limit);
}

/** Replaces the stored mobile number, unless it changed since it was read. */
export async function replaceMobile(
  userId: number,
  from: string,
  to: string,
  executor: Executor = database,
) {
  await executor
    .update(user)
    .set({ mobile: to })
    .where(and(eq(user.user_id, userId), eq(user.mobile, from)));
}

/** Up to `limit` emails still stored as plain text. */
export async function listPlainEmails(
  limit: number,
  executor: Executor = database,
) {
  return executor
    .select({ user_id: user.user_id, email: user.email })
    .from(user)
    .where(
      and(
        isNotNull(user.email),
        ne(user.email, ''),
        sql`${user.email} NOT LIKE 'v1:%'`,
      ),
    )
    .orderBy(asc(user.user_id))
    .limit(limit);
}

/** Replaces the stored email, unless it changed since it was read. */
export async function replaceEmail(
  userId: number,
  from: string,
  to: { email: string; email_hash: string },
  executor: Executor = database,
) {
  await executor
    .update(user)
    .set(to)
    .where(and(eq(user.user_id, userId), eq(user.email, from)));
}

/** The login ids of the (not deleted) members with the name and email. */
export async function listLoginIdsByNameAndEmail(
  name: string,
  emailHash: string,
  executor: Executor = database,
) {
  const rows = await executor
    .select({ id: user.id })
    .from(user)
    .where(
      and(
        eq(user.username, name),
        eq(user.email_hash, emailHash),
        isNull(user.deleted_at),
      ),
    )
    .orderBy(asc(user.user_id));
  return rows.map((row) => row.id);
}

/**
 * The (not deleted) member with the login id, with the name and email a
 * password reminder checks, or null. Locks the row until the transaction
 * ends.
 */
export async function findByLoginIdForUpdate(
  loginId: string,
  executor: Executor,
) {
  const [row] = await executor
    .select({
      user_id: user.user_id,
      username: user.username,
      email: user.email,
    })
    .from(user)
    .where(and(eq(user.id, loginId), isNull(user.deleted_at)))
    .limit(1)
    .for('update');
  return row ?? null;
}

/**
 * The (not deleted) member with the login id, with their password hash and
 * the fields the login answers, or null.
 */
export async function findForLogin(
  loginId: string,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({
      user_id: user.user_id,
      user_uuid: user.user_uuid,
      id: user.id,
      password: user.password,
      username: user.username,
      nickname: user.nickname,
      grade: user.grade,
      level: user.level,
      email: user.email,
      profile_path: user.profile_path,
      login_at: user.login_at,
    })
    .from(user)
    .where(and(eq(user.id, loginId), isNull(user.deleted_at)))
    .orderBy(asc(user.user_id))
    .limit(1);
  return row ?? null;
}

/**
 * Records a login: sets `login_at` (leaving `updated_at`, since the profile
 * didn't change) and adds a `tb_stats_login` row.
 */
export async function recordLogin(
  userId: number,
  at: Date,
  executor: Executor = database,
) {
  await executor
    .update(user)
    .set({ login_at: at })
    .where(eq(user.user_id, userId));
  await executor.insert(statsLogin).values({ user_id: userId, login_at: at });
}

/** Whether a (not deleted) member has the login id. */
export async function isLoginIdTaken(
  loginId: string,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({ user_id: user.user_id })
    .from(user)
    .where(and(eq(user.id, loginId), isNull(user.deleted_at)))
    .limit(1);
  return Boolean(row);
}

/**
 * The largest sequence number among the club numbers of the generation
 * (`26AAA-007` and `AAA26-7` both count), members who left included so a
 * number is never given twice; 0 when there is none.
 */
export async function maxClubNumberSequence(
  generation: string,
  executor: Executor = database,
) {
  const pattern = `^(${generation}AAA|AAA${generation})-[0-9]+$`;
  const [row] = await executor
    .select({
      max: sql<
        number | null
      >`max(substring(${user.aaa_no} from '-([0-9]+)$')::integer)`,
    })
    .from(user)
    .where(sql`${user.aaa_no} ~* ${pattern}`);
  return Number(row?.max ?? 0);
}

/** Whether a (not deleted) member, other than `exceptUserId`, has the email. */
export async function isEmailTaken(
  emailHash: string,
  exceptUserId?: number,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({ user_id: user.user_id })
    .from(user)
    .where(
      and(
        eq(user.email_hash, emailHash),
        exceptUserId === undefined ? undefined : ne(user.user_id, exceptUserId),
        isNull(user.deleted_at),
      ),
    )
    .limit(1);
  return row !== undefined;
}

/** The hash of the user's email, or null when they have none. */
export async function findEmailHash(
  userId: number,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({ email_hash: user.email_hash })
    .from(user)
    .where(eq(user.user_id, userId));
  return row?.email_hash ?? null;
}

/**
 * Takes a transaction-level lock on the email, so two requests can't both
 * find it free and both take it, or answer its code at once.
 */
export async function lockEmail(emailHash: string, executor: Executor) {
  await executor.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext(${`tb_user.email:${emailHash}`}))`,
  );
}

export type NewUser = Omit<
  typeof user.$inferInsert,
  'user_id' | 'created_at' | 'updated_at' | 'deleted_at' | 'login_at'
>;

/** Creates a member. */
export async function create(fields: NewUser, executor: Executor = database) {
  const now = new Date();
  await executor
    .insert(user)
    .values({ ...fields, created_at: now, updated_at: now });
}
