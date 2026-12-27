import type { Executor } from '../db/client';
import { withTransaction } from '../db/transaction';
import { AuthorizationError, ConflictError, NotFoundError } from '../errors';
import * as officers from '../repositories/officer.repository';
import * as serverCosts from '../repositories/serverCost.repository';
import * as users from '../repositories/user.repository';
import type { Actor } from './types';

/** 임원진 (토성, 6) and above may see the costs and ask to confirm that they
 *  were paid back, except 전 회장 (화성, 4), who is not an officer any more. */
const VIEWER_GRADE = 6;
const FORMER_PRESIDENT_GRADE = 4;
/** 운영진 (지구, 3) and above may confirm requests. */
const MANAGER_GRADE = 3;

function deny(): never {
  throw new AuthorizationError('Permission denied', { code: 4001 });
}

/** The actor as they are now in the DB: a token keeps the grade it was
 *  signed with. Throws 403 unless they may see the costs. */
async function assertViewer(actor: Actor, executor?: Executor) {
  const member = await users.findNameAndGrade(actor._id, executor);
  const grade = member?.grade ?? Infinity;
  if (!member || grade > VIEWER_GRADE || grade === FORMER_PRESIDENT_GRADE) {
    deny();
  }
  return { user_id: member.user_id, isManager: grade <= MANAGER_GRADE };
}

async function assertManager(actor: Actor, executor?: Executor) {
  const member = await assertViewer(actor, executor);
  if (!member.isManager) deny();
  return member;
}

/** Every month's cost and every settlement, newest first, and the account
 *  the costs are paid back to (`SERVER_COST_ACCOUNT`). */
export async function retrieveServerCosts(actor: Actor) {
  await assertViewer(actor);
  const [costs, settlements] = await Promise.all([
    serverCosts.findAll(),
    serverCosts.findSettlements(),
  ]);
  return {
    costs,
    settlements,
    account: process.env.SERVER_COST_ACCOUNT || null,
  };
}

/**
 * 확인 요청: the actor says every unsettled cost was paid back. `amount` is
 * the total they saw; when the costs changed since, it is a 409, so nobody
 * settles a cost they didn't pay. The newest 기수 is recorded as the payer.
 */
export async function requestSettlement(actor: Actor, amount: number) {
  return withTransaction(async (transaction) => {
    const member = await assertViewer(actor, transaction);
    const costs = await serverCosts.lockUnsettled(transaction);
    const total = costs.reduce((sum, cost) => sum + cost.amount, 0);
    if (costs.length === 0 || total !== amount) {
      throw new ConflictError('The unsettled costs have changed');
    }
    const latest = await officers.findLatest({}, transaction);
    return serverCosts.insertSettlement(
      costs.map((cost) => cost.month),
      {
        generation: latest?.generation ?? null,
        requested_by: member.user_id,
      },
      transaction,
    );
  });
}

/** The settlement, locked: 404 when there is none, 409 once confirmed. */
async function lockPending(id: number, transaction: Executor) {
  const settlement = await serverCosts.lockSettlement(id, transaction);
  if (!settlement) throw new NotFoundError('Settlement not found');
  if (settlement.confirmed_at) {
    throw new ConflictError('The settlement is already confirmed');
  }
  return settlement;
}

/** 확인 완료: 운영진 received the money. */
export async function confirmSettlement(actor: Actor, id: number) {
  await withTransaction(async (transaction) => {
    const member = await assertManager(actor, transaction);
    await lockPending(id, transaction);
    await serverCosts.confirmSettlement(id, member.user_id, transaction);
  });
}

/** Takes back a request that isn't confirmed yet: its costs are unsettled
 *  again. Whoever requested it may, and 운영진. */
export async function cancelSettlement(actor: Actor, id: number) {
  await withTransaction(async (transaction) => {
    const member = await assertViewer(actor, transaction);
    const settlement = await lockPending(id, transaction);
    if (!member.isManager && settlement.requested_by !== member.user_id) {
      deny();
    }
    await serverCosts.removeSettlement(id, transaction);
  });
}
