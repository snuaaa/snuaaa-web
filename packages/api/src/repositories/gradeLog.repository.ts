import { aliasedTable, count, desc, eq } from 'drizzle-orm';
import { database, type Executor } from '../db/client';
import { gradeLog, user, type GradeChangeReason } from '../db/schema';

export type GradeChange = {
  user_id: number;
  from_grade: number | null;
  to_grade: number;
};

/** Records grade changes made together, with the same reason and batch. */
export async function insertMany(
  changes: GradeChange[],
  by: {
    changed_by: number | null;
    reason: GradeChangeReason;
    batch_id?: string;
  },
  executor: Executor = database,
) {
  if (changes.length === 0) {
    return;
  }
  await executor.insert(gradeLog).values(
    changes.map((change) => ({
      ...change,
      changed_by: by.changed_by,
      reason: by.reason,
      batch_id: by.batch_id ?? null,
    })),
  );
}

const member = aliasedTable(user, 'member');
const changer = aliasedTable(user, 'changer');

/**
 * A page of grade changes, newest first, with the member and who changed
 * it (null when no member did, or the row is gone). Only the member's when
 * `userId` is given.
 */
export async function list(
  filter: { userId?: number },
  page: { limit: number; offset: number },
  executor: Executor = database,
) {
  const where =
    filter.userId === undefined
      ? undefined
      : eq(gradeLog.user_id, filter.userId);
  const [rows, [total]] = await Promise.all([
    executor
      .select({
        id: gradeLog.id,
        user: {
          user_uuid: member.user_uuid,
          nickname: member.nickname,
          username: member.username,
        },
        changed_by: {
          user_uuid: changer.user_uuid,
          nickname: changer.nickname,
          username: changer.username,
        },
        from_grade: gradeLog.from_grade,
        to_grade: gradeLog.to_grade,
        reason: gradeLog.reason,
        batch_id: gradeLog.batch_id,
        created_at: gradeLog.created_at,
      })
      .from(gradeLog)
      .innerJoin(member, eq(member.user_id, gradeLog.user_id))
      .leftJoin(changer, eq(changer.user_id, gradeLog.changed_by))
      .where(where)
      .orderBy(desc(gradeLog.created_at), desc(gradeLog.id))
      .limit(page.limit)
      .offset(page.offset),
    executor.select({ count: count() }).from(gradeLog).where(where),
  ]);
  return { rows, count: total.count };
}
