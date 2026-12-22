import { and, desc, eq, gt, lt, sql } from 'drizzle-orm';
import { database, type Executor } from '../db/client';
import { emailVerification } from '../db/schema';

/** When codes were sent to the email since the time, newest first. */
export async function listSentSince(
  emailHash: string,
  since: Date,
  executor: Executor = database,
) {
  const rows = await executor
    .select({ created_at: emailVerification.created_at })
    .from(emailVerification)
    .where(
      and(
        eq(emailVerification.email_hash, emailHash),
        gt(emailVerification.created_at, since),
      ),
    )
    .orderBy(desc(emailVerification.id));
  return rows.map((row) => row.created_at);
}

/** Records a code about to be sent; answers its id. */
export async function insert(
  fields: { email_hash: string; code_hash: string; created_at: Date },
  executor: Executor = database,
) {
  const [row] = await executor
    .insert(emailVerification)
    .values(fields)
    .returning({ id: emailVerification.id });
  return row.id;
}

/** Deletes the code, e.g. when its mail couldn't be sent. */
export async function remove(id: number, executor: Executor = database) {
  await executor.delete(emailVerification).where(eq(emailVerification.id, id));
}

/** Deletes the codes sent before the time. */
export async function removeSentBefore(
  before: Date,
  executor: Executor = database,
) {
  await executor
    .delete(emailVerification)
    .where(lt(emailVerification.created_at, before));
}

/** The last code sent to the email, or null. */
export async function findLatest(
  emailHash: string,
  executor: Executor = database,
) {
  const [row] = await executor
    .select({
      id: emailVerification.id,
      code_hash: emailVerification.code_hash,
      wrong_attempts: emailVerification.wrong_attempts,
      created_at: emailVerification.created_at,
    })
    .from(emailVerification)
    .where(eq(emailVerification.email_hash, emailHash))
    .orderBy(desc(emailVerification.id))
    .limit(1);
  return row ?? null;
}

/** Counts a wrong answer to the code. */
export async function countWrongAttempt(
  id: number,
  executor: Executor = database,
) {
  await executor
    .update(emailVerification)
    .set({ wrong_attempts: sql`${emailVerification.wrong_attempts} + 1` })
    .where(eq(emailVerification.id, id));
}

/** Marks the code as answered right, with the token given for it. */
export async function markVerified(
  id: number,
  tokenHash: string,
  at: Date,
  executor: Executor = database,
) {
  await executor
    .update(emailVerification)
    .set({ token_hash: tokenHash, verified_at: at })
    .where(eq(emailVerification.id, id));
}

/**
 * Uses up the token given for the email after the time; answers whether
 * there was one.
 */
export async function consume(
  emailHash: string,
  tokenHash: string,
  verifiedAfter: Date,
  executor: Executor = database,
) {
  const rows = await executor
    .delete(emailVerification)
    .where(
      and(
        eq(emailVerification.email_hash, emailHash),
        eq(emailVerification.token_hash, tokenHash),
        gt(emailVerification.verified_at, verifiedAfter),
      ),
    )
    .returning({ id: emailVerification.id });
  return rows.length > 0;
}
