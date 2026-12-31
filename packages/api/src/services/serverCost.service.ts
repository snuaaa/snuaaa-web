import * as Sentry from '@sentry/node';
import type { Executor } from '../db/client';
import { withTransaction } from '../db/transaction';
import { AuthorizationError, ConflictError, NotFoundError } from '../errors';
import * as officers from '../repositories/officer.repository';
import * as serverCosts from '../repositories/serverCost.repository';
import * as users from '../repositories/user.repository';
import { sendMail } from '../utils/mail';
import type { Actor } from './types';

/** 임원진 (토성, 6) and above may see the costs and ask to confirm that they
 *  were paid back, except 전 회장 (화성, 4), who is not an officer any more. */
const VIEWER_GRADE = 6;
const FORMER_PRESIDENT_GRADE = 4;
/** 운영진 (지구, 3) and above may confirm requests. */
const MANAGER_GRADE = 3;

/** The club's mailbox, which hears of every 확인 요청. */
const NOTIFICATION_EMAIL = 'snuaaa@gmail.com';
const SERVER_COSTS_URL = 'https://our.snuaaa.net/admin/server-costs';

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
  return {
    user_id: member.user_id,
    username: member.username,
    isManager: grade <= MANAGER_GRADE,
  };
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
 * The club's mailbox gets a mail once the request is saved.
 */
export async function requestSettlement(actor: Actor, amount: number) {
  const { id, ...request } = await withTransaction(async (transaction) => {
    const member = await assertViewer(actor, transaction);
    const costs = await serverCosts.lockUnsettled(transaction);
    const total = costs.reduce((sum, cost) => sum + cost.amount, 0);
    if (costs.length === 0 || total !== amount) {
      throw new ConflictError('The unsettled costs have changed');
    }
    const latest = await officers.findLatest({}, transaction);
    const months = costs.map((cost) => cost.month).sort();
    const id = await serverCosts.insertSettlement(
      months,
      {
        generation: latest?.generation ?? null,
        requested_by: member.user_id,
      },
      transaction,
    );
    return {
      id,
      months,
      amount,
      generation: latest?.generation,
      username: member.username,
    };
  });
  await notifyRequest(request);
  return id;
}

/** Mails the club about a 확인 요청. The request is already saved, so a mail
 *  that fails is only reported. */
async function notifyRequest({
  months,
  amount,
  generation,
  username,
}: {
  months: string[];
  amount: number;
  generation?: number;
  username: string | null;
}) {
  // The dev server mails the same address.
  const test = process.env.NODE_ENV === 'develop' ? '[테스트] ' : '';
  const won = `${amount.toLocaleString('ko-KR')}원`;
  const period = [...new Set([months[0], months[months.length - 1]])];
  try {
    await sendMail({
      to: NOTIFICATION_EMAIL,
      subject: `${test}[SNUAAA] 서버 비용 ${won} 입금 확인 요청`,
      text: [
        `${username ?? '회원'} 님이 서버 비용을 이체하고 확인을 요청했습니다.`,
        '',
        `금액: ${won}`,
        `기간: ${period.join(' ~ ')} (${months.length}개월)`,
        ...(generation ? [`정산 회기: ${generation}대`] : []),
        '',
        '입금을 확인한 뒤 아래 화면에서 확인 완료를 눌러 주세요.',
        SERVER_COSTS_URL,
      ].join('\n'),
    });
  } catch (error) {
    console.error('Failed to mail the settlement request', error);
    Sentry.captureException(error);
  }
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
