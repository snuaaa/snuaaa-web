import { randomUUID } from 'crypto';
import { withTransaction, type Transaction } from '../db/transaction';
import {
  AuthorizationError,
  BadRequestError,
  ConflictError,
  NotFoundError,
} from '../errors';
import * as contactViews from '../repositories/contactViewLog.repository';
import * as gradeLogs from '../repositories/gradeLog.repository';
import * as users from '../repositories/user.repository';
import { decrypt, encrypt, hashEmail } from '../utils/encryption';
import { assertMember } from './permissions';
import type { Actor } from './types';

/** A member already has the email. */
export const EMAIL_TAKEN_CODE = 2004;

/** Grades a member can hold. There is no grade 2; 1 is the most privileged. */
export const USER_GRADES = [1, 3, 4, 5, 6, 7, 8, 9] as const;

/**
 * The least privileged grade that may manage members: see the member list
 * with contact details, change grades below their own, fix club numbers and
 * read the grade log. That is 임원진 (토성, 6) and above, so officers can
 * confirm 정회원 and new members themselves; 현 회장 (5) still appoints the
 * 임원진, since nobody may set a grade at or above their own.
 */
export const MEMBER_MANAGER_GRADE = 6;
/** 전 회장 (화성, 4) is not an officer any more, so may not manage members
 *  (the web's `canManageUsers` hides 회원 관리 from them too). */
const FORMER_PRESIDENT_GRADE = 4;

/** Whether a member of `grade` may manage members and change grades. */
export const canChangeGrades = (grade: number) =>
  grade <= MEMBER_MANAGER_GRADE && grade !== FORMER_PRESIDENT_GRADE;

/** The most members one bulk grade change may name. */
export const MAX_BULK_GRADE_CHANGE = 200;

/** A new member's grade, until they give a club number. */
export const NEW_MEMBER_GRADE = 9;
/** A member's grade once they gave a club number. */
export const MEMBER_GRADE = 8;

export const NICKNAME_MAX_LENGTH = 16;

/**
 * The two digits of the generation in a club number (`23AAA-12` or
 * `AAA23-12`), or null when it isn't one.
 */
export function generationOf(clubNumber: string | null | undefined) {
  if (clubNumber && /^[0-9]{2}[Aa]{3}-[0-9]{1,3}$/.test(clubNumber)) {
    return clubNumber.slice(0, 2);
  }
  if (clubNumber && /^[Aa]{3}[0-9]{2}-[0-9]{1,3}$/.test(clubNumber)) {
    return clubNumber.slice(3, 5);
  }
  return null;
}

/**
 * The name shown to other members: the name, after the two digits of the
 * generation when the club number has one.
 */
function nicknameOf(clubNumber: string | null | undefined, name: string) {
  return (generationOf(clubNumber) ?? '') + name;
}

/**
 * Throws 409 (code 2004) when a member other than `exceptUserId` has the
 * email. Holds the email until the transaction ends, so two requests can't
 * both find it free and both take it.
 */
export async function assertEmailFree(
  emailHash: string,
  exceptUserId: number | undefined,
  transaction: Transaction,
) {
  await users.lockEmail(emailHash, transaction);
  if (await users.isEmailTaken(emailHash, exceptUserId, transaction)) {
    throw new ConflictError('email is taken', { code: EMAIL_TAKEN_CODE });
  }
}

export type ProfileInput = Omit<
  users.ProfileFields,
  'nickname' | 'grade' | 'email_hash'
>;

/**
 * Saves the actor's own profile; fields left `undefined` stay. The nickname
 * follows the name and the club number. A new member (grade 9) who gives
 * any club number becomes a member (grade 8); other grades stay. Throws 404
 * when the actor left, 400 when the nickname would be too long, and 409
 * (code 2004) for an email another member has. An unchanged email is always
 * fine, since members from before that check may share one.
 */
export async function updateMyProfile(actor: Actor, input: ProfileInput) {
  const current = await users.findGrade(actor._id);
  if (!current) {
    throw new NotFoundError('id is not correct');
  }
  let nickname: string | undefined;
  if (typeof input.username === 'string') {
    nickname = nicknameOf(input.aaa_no, input.username);
    if (nickname.length > NICKNAME_MAX_LENGTH) {
      throw new BadRequestError('username is too long');
    }
  }
  const previousGrade = current.grade ?? NEW_MEMBER_GRADE;
  const grade =
    previousGrade < NEW_MEMBER_GRADE
      ? previousGrade
      : input.aaa_no
        ? MEMBER_GRADE
        : NEW_MEMBER_GRADE;
  // Undefined leaves the hash as it is, like the email.
  const emailHash =
    input.email === undefined
      ? undefined
      : input.email
        ? hashEmail(input.email)
        : null;
  await withTransaction(async (transaction) => {
    if (
      emailHash &&
      emailHash !== (await users.findEmailHash(actor._id, transaction))
    ) {
      await assertEmailFree(emailHash, actor._id, transaction);
    }
    await users.updateProfile(
      actor._id,
      {
        ...input,
        email: encrypt(input.email),
        email_hash: emailHash,
        mobile: encrypt(input.mobile),
        nickname,
        grade,
      },
      transaction,
    );
    if (grade !== current.grade) {
      await gradeLogs.insertMany(
        [{ user_id: actor._id, from_grade: current.grade, to_grade: grade }],
        { changed_by: actor._id, reason: 'profile' },
        transaction,
      );
    }
  });
}

function assertGradeExists(grade: number) {
  if (!Number.isInteger(grade) || !USER_GRADES.includes(grade as never)) {
    throw new BadRequestError('grade is not valid');
  }
}

/**
 * The actor's grade as stored now (the one in the token can be stale).
 * Throws 404 when they left and 403 unless they may manage members.
 */
async function managerGradeOf(actor: Actor, transaction?: Transaction) {
  return assertCanManage(await users.findGrade(actor._id, transaction));
}

/**
 * The manager's grade, from their row read from the database. Throws 404
 * when they left and 403 unless they may manage members.
 */
function assertCanManage(manager: { grade: number | null } | null) {
  if (!manager) {
    throw new NotFoundError('user not found');
  }
  const grade = manager.grade ?? NEW_MEMBER_GRADE;
  if (!canChangeGrades(grade)) {
    throw new AuthorizationError(
      'only grade 1-6, except 4, can manage members',
    );
  }
  return grade;
}

/**
 * Sets the grade of the locked members, after checking the actor may: every
 * member must have a lower grade (a larger number) than the actor, and so
 * must the new grade. Logs the members whose grade changed, as one batch
 * when there are several. Answers how many changed.
 */
async function applyGrade(
  actor: Actor,
  managerGrade: number,
  targets: { user_id: number; grade: number | null }[],
  grade: number,
  transaction: Transaction,
) {
  if (
    targets.some((target) => (target.grade ?? NEW_MEMBER_GRADE) <= managerGrade)
  ) {
    throw new AuthorizationError(
      "can only change members with a lower grade than one's own",
    );
  }
  if (grade <= managerGrade) {
    throw new AuthorizationError("can only set a grade lower than one's own");
  }
  const changes = targets
    .filter((target) => target.grade !== grade)
    .map((target) => ({
      user_id: target.user_id,
      from_grade: target.grade,
      to_grade: grade,
    }));
  await users.setGrades(
    changes.map((change) => change.user_id),
    grade,
    transaction,
  );
  await gradeLogs.insertMany(
    changes,
    {
      changed_by: actor._id,
      reason: 'manual',
      batch_id: changes.length > 1 ? randomUUID() : undefined,
    },
    transaction,
  );
  return changes.length;
}

/**
 * Changes another member's grade. The actor must be grade 1–6 but not 4, the
 * target
 * must currently have a lower grade (a larger number) than the actor, and
 * the new grade must also be lower than the actor's.
 */
export async function changeGrade(
  actor: Actor,
  targetUuid: string,
  grade: number,
) {
  assertGradeExists(grade);
  await withTransaction(async (transaction) => {
    // Locked, so a concurrent change to the manager's or a target's grade
    // can't slip in between the checks and the update.
    const { manager, targets } = await users.lockGradesForChange(
      actor._id,
      [targetUuid],
      transaction,
    );
    const managerGrade = assertCanManage(manager);
    const [target] = targets;
    if (!target) {
      throw new NotFoundError('user not found');
    }
    await applyGrade(actor, managerGrade, [target], grade, transaction);
  });
}

/**
 * Changes the grade of many members at once, by the same rules as
 * `changeGrade`. All or nothing: one unknown member is a 404 and one the
 * actor may not change a 403, and then nobody changes. Answers how many
 * members' grades changed (members already at the grade are left out).
 */
export async function changeGrades(
  actor: Actor,
  targetUuids: string[],
  grade: number,
) {
  assertGradeExists(grade);
  const uuids = [...new Set(targetUuids)];
  if (uuids.length === 0 || uuids.length > MAX_BULK_GRADE_CHANGE) {
    throw new BadRequestError(
      `name 1-${MAX_BULK_GRADE_CHANGE} members at a time`,
    );
  }
  return withTransaction(async (transaction) => {
    const { manager, targets } = await users.lockGradesForChange(
      actor._id,
      uuids,
      transaction,
    );
    const managerGrade = assertCanManage(manager);
    if (targets.length !== uuids.length) {
      throw new NotFoundError('user not found');
    }
    return applyGrade(actor, managerGrade, targets, grade, transaction);
  });
}

/**
 * Sets another member's club number (`aaa_no`), or clears it with null or
 * an empty string, for grade 1–6 but 4. The number must look like `26AAA-001` (or
 * `AAA26-001`) and no other member may have it; the nickname follows its
 * generation. The grade stays: change it separately.
 */
export async function changeClubNumber(
  actor: Actor,
  targetUuid: string,
  aaaNo: string | null,
) {
  const value = aaaNo?.trim() || null;
  const generation = generationOf(value);
  if (value !== null && !generation) {
    throw new BadRequestError('aaa_no is not valid');
  }
  await withTransaction(async (transaction) => {
    await managerGradeOf(actor, transaction);
    await users.lockClubNumbers(transaction);
    const target = await users.lockClubNumberByUuid(targetUuid, transaction);
    if (!target) {
      throw new NotFoundError('user not found');
    }
    if (
      value !== null &&
      (await users.isClubNumberTaken(value, target.user_id, transaction))
    ) {
      throw new ConflictError('aaa_no is already taken');
    }
    // A member without a name keeps their nickname.
    const nickname =
      typeof target.username === 'string'
        ? nicknameOf(value, target.username)
        : undefined;
    if (nickname && nickname.length > NICKNAME_MAX_LENGTH) {
      throw new BadRequestError('username is too long');
    }
    await users.updateProfile(
      target.user_id,
      { aaa_no: value, nickname },
      transaction,
    );
  });
}

const MEMBERS_PER_PAGE = 20;
const SEARCH_RESULT_COUNT = 5;

/** The actor's own info. Throws 404 when they left. */
export async function retrieveMyInfo(actor: Actor) {
  const info = await users.findOwnInfo(actor._id);
  if (!info) {
    throw new NotFoundError('id is not correct');
  }
  return {
    ...info,
    email: decrypt(info.email),
    mobile: decrypt(info.mobile),
  };
}

/** Another member's profile, or null for an unknown member. Members only. */
export async function retrieveMemberProfile(actor: Actor, userUuid: string) {
  assertMember(actor);
  return users.findProfileByUuid(userUuid);
}

export type MemberListQuery = {
  /** A column the list can sort by; anything else sorts by `user_id`. */
  sort?: string;
  /** 'ASC', or anything else for descending. */
  order?: string;
  limit?: number;
  offset?: number;
};

/** A page of the members, and how many there are, for staff (grade 1–6). */
export async function listMembers(actor: Actor, query: MemberListQuery) {
  if (actor.grade > MEMBER_MANAGER_GRADE) {
    throw new AuthorizationError();
  }
  const column =
    query.sort && Object.hasOwn(users.MEMBER_SORT_COLUMNS, query.sort)
      ? (query.sort as users.MemberSort)
      : 'user_id';
  const [count, rows] = await Promise.all([
    users.countAll(),
    users.list(
      { column, ascending: query.order === 'ASC' },
      {
        limit: query.limit ?? MEMBERS_PER_PAGE,
        offset: query.offset ?? 0,
      },
    ),
  ]);
  return { userInfo: rows, count };
}

/** The first few members whose name contains the text. Members only. */
export async function searchMembers(actor: Actor, name: string) {
  assertMember(actor);
  return users.searchByName(name, SEARCH_RESULT_COUNT);
}

export type StaffMemberListQuery = MemberListQuery & users.MemberFilter;

/**
 * A page of the members matching the filter, with their contact details,
 * and how many match, for grade 1–6 but 4 (as stored now).
 */
export async function listMembersForStaff(
  actor: Actor,
  query: StaffMemberListQuery,
) {
  await managerGradeOf(actor);
  const column =
    query.sort && Object.hasOwn(users.MEMBER_SORT_COLUMNS, query.sort)
      ? (query.sort as users.MemberSort)
      : 'user_id';
  const { rows, count } = await users.listForStaff(
    {
      grades: query.grades,
      generation: query.generation,
      hasAaaNo: query.hasAaaNo,
      text: query.text,
    },
    { column, ascending: query.order === 'ASC' },
    { limit: query.limit ?? MEMBERS_PER_PAGE, offset: query.offset ?? 0 },
  );
  return { users: rows, count };
}

/**
 * A page of grade changes, newest first, for grade 1–6 but 4. Only the member's
 * when `userUuid` is given; an unknown member has none.
 */
export async function listGradeLogs(
  actor: Actor,
  query: { userUuid?: string; limit: number; offset: number },
) {
  await managerGradeOf(actor);
  let userId: number | undefined;
  if (query.userUuid !== undefined) {
    const found = await users.findIdByUuid(query.userUuid);
    if (found === null) {
      return { logs: [], count: 0 };
    }
    userId = found;
  }
  const { rows, count } = await gradeLogs.list(
    { userId },
    { limit: query.limit, offset: query.offset },
  );
  return { logs: rows, count };
}

/**
 * A member's mobile number, decrypted, for grade 1–6 but 4, and when the
 * member agreed to share it (null for members who joined before the
 * consent). Every read is recorded in `tb_contact_view_log` before the
 * number is answered, so a number is never shown without a record. Throws
 * 404 for an unknown member.
 */
export async function retrieveContact(actor: Actor, userUuid: string) {
  await managerGradeOf(actor);
  const contact = await users.findContactByUuid(userUuid);
  if (!contact) {
    throw new NotFoundError('user not found');
  }
  await contactViews.insert({
    user_id: contact.user_id,
    viewed_by: actor._id,
  });
  return {
    user_uuid: contact.user_uuid,
    username: contact.username,
    nickname: contact.nickname,
    mobile: decrypt(contact.mobile),
    privacy_agreed_at: contact.privacy_agreed_at,
  };
}
