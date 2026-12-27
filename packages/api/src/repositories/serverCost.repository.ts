import {
  aliasedTable,
  and,
  desc,
  eq,
  inArray,
  isNull,
  ne,
  sql,
} from 'drizzle-orm';
import { database, type Executor } from '../db/client';
import { serverCost, serverCostSettlement, user } from '../db/schema';

/** Every month's cost, newest first. */
export async function findAll(executor: Executor = database) {
  return executor.select().from(serverCost).orderBy(desc(serverCost.month));
}

const requester = aliasedTable(user, 'requester');
const confirmer = aliasedTable(user, 'confirmer');

/** Every settlement, newest first, with who requested and confirmed it. */
export async function findSettlements(executor: Executor = database) {
  return executor
    .select({
      id: serverCostSettlement.id,
      generation: serverCostSettlement.generation,
      requested_by: {
        user_uuid: requester.user_uuid,
        username: requester.username,
      },
      requested_at: serverCostSettlement.requested_at,
      confirmed_by: {
        user_uuid: confirmer.user_uuid,
        username: confirmer.username,
      },
      confirmed_at: serverCostSettlement.confirmed_at,
    })
    .from(serverCostSettlement)
    .leftJoin(
      requester,
      eq(requester.user_id, serverCostSettlement.requested_by),
    )
    .leftJoin(
      confirmer,
      eq(confirmer.user_id, serverCostSettlement.confirmed_by),
    )
    .orderBy(desc(serverCostSettlement.id));
}

/** Adds the month's cost, or corrects its amount while it is unsettled.
 *  Returns how many rows changed (0 or 1). */
export async function saveUnsettled(
  month: string,
  amount: number,
  executor: Executor = database,
) {
  const rows = await executor
    .insert(serverCost)
    .values({ month, amount })
    .onConflictDoUpdate({
      target: serverCost.month,
      set: { amount },
      setWhere: and(
        isNull(serverCost.settlement_id),
        ne(serverCost.amount, amount),
      ),
    })
    .returning({ month: serverCost.month });
  return rows.length;
}

/** The unsettled costs, locked until the transaction ends. */
export async function lockUnsettled(executor: Executor) {
  return executor
    .select()
    .from(serverCost)
    .where(isNull(serverCost.settlement_id))
    .for('update');
}

/** Creates a 확인 요청 for the months' costs. Returns its id. */
export async function insertSettlement(
  months: string[],
  values: { generation: number | null; requested_by: number },
  executor: Executor,
) {
  const [{ id }] = await executor
    .insert(serverCostSettlement)
    .values(values)
    .returning({ id: serverCostSettlement.id });
  await executor
    .update(serverCost)
    .set({ settlement_id: id })
    .where(inArray(serverCost.month, months));
  return id;
}

/** The settlement, locked until the transaction ends, or null. */
export async function lockSettlement(id: number, executor: Executor) {
  const [row] = await executor
    .select()
    .from(serverCostSettlement)
    .where(eq(serverCostSettlement.id, id))
    .for('update');
  return row ?? null;
}

export async function confirmSettlement(
  id: number,
  confirmedBy: number,
  executor: Executor,
) {
  await executor
    .update(serverCostSettlement)
    .set({ confirmed_by: confirmedBy, confirmed_at: sql`now()` })
    .where(eq(serverCostSettlement.id, id));
}

/** Deletes the settlement; its costs become unsettled again (the foreign key
 *  sets them to null). */
export async function removeSettlement(id: number, executor: Executor) {
  await executor
    .delete(serverCostSettlement)
    .where(eq(serverCostSettlement.id, id));
}
