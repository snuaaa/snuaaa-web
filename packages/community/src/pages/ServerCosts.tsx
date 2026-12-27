import { useState, type ReactNode } from 'react';
import { ChevronDown, CircleCheck, Copy } from 'lucide-react';

import AdminPage from '~/components/Admin/AdminPage';
import {
  canConfirmSettlement,
  canSeeServerCosts,
} from '~/components/Layout/constants';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Skeleton,
  Toast,
  useToast,
} from '~/components/ui';
import {
  useCancelSettlement,
  useConfirmSettlement,
  useRequestSettlement,
  useServerCosts,
} from '~/hooks/queries/useServerCostQueries';
import useAuth from '~/hooks/useAuth';
import { cn } from '~/lib/utils';
import type { ServerCost, ServerCostSettlement } from '~/services/types';

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

const sum = (costs: ServerCost[]) =>
  costs.reduce((total, { amount }) => total + amount, 0);

/** `2025-10` as 2025년 10월. */
function formatMonth(month: string) {
  const [year, number] = month.split('-');
  return `${year}년 ${Number(number)}월`;
}

const formatDate = (value: string) =>
  new Date(value).toLocaleDateString('ko-KR');

/** 홍길동 요청 (2025. 10. 3.) · 김운영 확인 (2025. 10. 4.). Empty for a
 *  settlement brought over from the old sheet, which has no names. */
function describeSettlement(settlement: ServerCostSettlement) {
  const { requested_by, requested_at, confirmed_by, confirmed_at } = settlement;
  return [
    requested_by &&
      `${requested_by.username} 요청 (${formatDate(requested_at)})`,
    confirmed_by &&
      confirmed_at &&
      `${confirmed_by.username} 확인 (${formatDate(confirmed_at)})`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const settlementTitle = ({ generation }: ServerCostSettlement) =>
  generation === null ? '정산' : `${generation}대`;

/** 2026년 7월 ~ 11월 for costs that come newest first. */
function formatPeriod(costs: ServerCost[]) {
  if (costs.length === 0) return '';
  const last = costs[0].month;
  const first = costs[costs.length - 1].month;
  if (first === last) return formatMonth(first);
  const end = formatMonth(last);
  return `${formatMonth(first)} ~ ${
    first.slice(0, 4) === last.slice(0, 4) ? end.split(' ')[1] : end
  }`;
}

/** Just the number of `은행 000-000 예금주`, to paste into a transfer. */
const accountNumber = (account: string) =>
  account.match(/\d[\d-]*\d/)?.[0] ?? account;

/** The newest month with every cost up to it confirmed, or undefined. */
function settledThrough(costs: ServerCost[], confirmedIds: Set<number>) {
  const isOpen = ({ settlement_id }: ServerCost) =>
    settlement_id === null || !confirmedIds.has(settlement_id);
  const oldestOpen = costs.filter(isOpen).pop();
  // `costs` come newest first.
  return costs.find(({ month }) => !oldestOpen || month < oldestOpen.month)
    ?.month;
}

function CostList({ costs }: { costs: ServerCost[] }) {
  return (
    <ul className="flex flex-col divide-y divide-gray-100">
      {costs.map(({ month, amount, note }) => (
        <li
          key={month}
          className="flex min-h-12 items-center justify-between gap-4 px-4 py-2.5 md:px-5"
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span className="text-body">{formatMonth(month)}</span>
            {note && <span className="text-caption text-fg-muted">{note}</span>}
          </span>
          <span className="shrink-0 text-body font-semibold tabular-nums">
            {won(amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

const cardClassName =
  'overflow-hidden bg-surface md:rounded-xl md:border md:border-border';

/** Costs still to settle: 정산 필요 or 확인 대기. Always open. */
function OpenGroup({
  title,
  badge,
  description,
  actions,
  costs,
}: {
  title: string;
  badge: ReactNode;
  description?: string;
  actions?: ReactNode;
  costs: ServerCost[];
}) {
  return (
    <div role="region" aria-label={title} className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-4 md:px-0">
        {badge}
        <h2 className="text-heading">{formatPeriod(costs)}</h2>
        <span className="ml-auto text-label font-normal text-fg-muted tabular-nums">
          {costs.length}개월 · {won(sum(costs))}
        </span>
        {description && (
          <p className="w-full text-caption text-fg-muted">{description}</p>
        )}
      </div>
      <div className={cardClassName}>
        <CostList costs={costs} />
      </div>
      {actions && (
        <div className="flex justify-end gap-2 px-4 md:px-0">{actions}</div>
      )}
    </div>
  );
}

/** A confirmed settlement as one row that opens into its months. */
function ConfirmedSettlement({
  settlement,
  costs,
}: {
  settlement: ServerCostSettlement;
  costs: ServerCost[];
}) {
  const description = describeSettlement(settlement);
  return (
    <details className="group">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2.5 hover:bg-gray-50 md:px-5 [&::-webkit-details-marker]:hidden">
        <span className="flex min-w-0 flex-1 flex-col gap-0.5">
          <span className="text-body">{formatPeriod(costs)}</span>
          <span className="text-caption text-fg-muted">
            {settlementTitle(settlement)} · {costs.length}개월
          </span>
        </span>
        <span className="shrink-0 text-body tabular-nums">
          {won(sum(costs))}
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-fg-muted transition-transform duration-(--duration-quick) ease-night group-open:rotate-180 motion-reduce:transition-none"
          aria-hidden
        />
      </summary>
      <div className="border-t border-gray-100 bg-bg">
        {description && (
          <p className="px-4 pt-3 text-caption text-fg-muted md:px-5">
            {description}
          </p>
        )}
        <CostList costs={costs} />
      </div>
    </details>
  );
}

type Asking =
  | { action: 'request'; amount: number }
  | { action: 'confirm' | 'cancel'; id: number; amount: number };

/**
 * 서버 비용: the monthly AWS bills and their 정산. 임원진 pay the unsettled
 * total back and send a 확인 요청, and 운영진 confirm it.
 */
export default function ServerCosts() {
  const { user } = useAuth().authInfo;
  const allowed = canSeeServerCosts(user.grade);
  const isManager = canConfirmSettlement(user.grade);
  const { data, isError, refetch } = useServerCosts(allowed);
  const [asking, setAsking] = useState<Asking | null>(null);
  const requestSettlement = useRequestSettlement();
  const confirmSettlement = useConfirmSettlement();
  const cancelSettlement = useCancelSettlement();
  const toast = useToast();

  const copyAccount = async (account: string) => {
    try {
      await navigator.clipboard.writeText(accountNumber(account));
      toast.show('계좌번호를 복사했어요');
    } catch {
      toast.show('계좌번호를 복사하지 못했어요');
    }
  };

  const submit = () => {
    if (!asking) return;
    const result = (message: string) => ({
      onSuccess: () => toast.show(message),
      onError: () =>
        toast.show('처리하지 못했어요. 바뀐 내용을 확인하고 다시 해 주세요.'),
      onSettled: () => setAsking(null),
    });
    if (asking.action === 'request') {
      requestSettlement.mutate(asking.amount, result('확인을 요청했어요'));
    } else if (asking.action === 'confirm') {
      confirmSettlement.mutate(asking.id, result('정산을 완료했어요'));
    } else {
      cancelSettlement.mutate(asking.id, result('요청을 취소했어요'));
    }
  };

  const dialog = {
    request: {
      title: '확인을 요청할까요?',
      description: `${won(asking?.amount ?? 0)}을 이체한 뒤에 눌러 주세요. 운영진에게 메일로 알리고, 입금이 확인되면 정산이 끝나요.`,
      confirmLabel: '확인 요청',
    },
    confirm: {
      title: '확인 완료로 바꿀까요?',
      description: `${won(asking?.amount ?? 0)}이 입금됐는지 확인해 주세요. 완료하면 되돌릴 수 없어요.`,
      confirmLabel: '확인 완료',
    },
    cancel: {
      title: '확인 요청을 취소할까요?',
      description: '이 비용은 다시 정산 필요 금액에 들어가요.',
      confirmLabel: '요청 취소',
    },
  }[asking?.action ?? 'request'];

  let body;
  if (isError) {
    body = (
      <EmptyState
        title="서버 비용을 불러오지 못했어요"
        description="잠시 후 다시 시도해 주세요."
        action={
          <Button variant="secondary" size="sm" onClick={() => refetch()}>
            다시 시도
          </Button>
        }
      />
    );
  } else if (!data) {
    body = (
      <>
        <Skeleton className="h-28 md:rounded-xl" />
        <Skeleton className="h-96 md:rounded-xl" />
      </>
    );
  } else {
    const { costs, settlements, account } = data;
    const unsettled = costs.filter((cost) => cost.settlement_id === null);
    const amount = sum(unsettled);
    const inSettlement = ({ id }: ServerCostSettlement) =>
      costs.filter((cost) => cost.settlement_id === id);
    const pending = settlements.filter(({ confirmed_at }) => !confirmed_at);
    const confirmed = settlements.filter(({ confirmed_at }) => confirmed_at);
    const settledMonth = settledThrough(
      costs,
      new Set(confirmed.map(({ id }) => id)),
    );

    body = (
      <>
        <div className={cardClassName}>
          <div className="flex flex-col gap-3 px-4 py-4 md:flex-row md:items-center md:justify-between md:px-5">
            <div className="flex flex-col gap-0.5">
              <span className="text-label font-normal text-fg-muted">
                정산 필요 금액
              </span>
              <span className="text-title tabular-nums">{won(amount)}</span>
              <span className="text-label">
                {unsettled.length > 0
                  ? `${formatPeriod(unsettled)} (${unsettled.length}개월)`
                  : '지금 이체할 비용이 없어요'}
              </span>
              {account && (
                <span className="flex items-center gap-1 text-label font-normal text-fg-muted">
                  {account}
                  <button
                    type="button"
                    onClick={() => copyAccount(account)}
                    aria-label="계좌번호 복사"
                    className="flex size-9 shrink-0 items-center justify-center rounded-md hover:bg-gray-50 hover:text-fg"
                  >
                    <Copy className="size-4" aria-hidden />
                  </button>
                </span>
              )}
            </div>
            <Button
              disabled={unsettled.length === 0}
              onClick={() => setAsking({ action: 'request', amount })}
            >
              확인 요청
            </Button>
          </div>
          {settledMonth && (
            <p className="flex items-center gap-1.5 border-t border-gray-100 px-4 py-3 text-label text-success md:px-5">
              <CircleCheck className="size-4 shrink-0" aria-hidden />
              {formatMonth(settledMonth)}까지 정산 완료
            </p>
          )}
        </div>
        {costs.length === 0 && (
          <EmptyState
            title="아직 서버 비용이 없어요"
            description="AWS 청구서가 나오면 자동으로 등록돼요."
          />
        )}
        {unsettled.length > 0 && (
          <OpenGroup
            title="정산 필요"
            badge={<Badge tone="danger">정산 필요</Badge>}
            costs={unsettled}
          />
        )}
        {pending.map((settlement) => {
          const { id, requested_by } = settlement;
          const group = inSettlement(settlement);
          const target = { id, amount: sum(group) };
          const canCancel =
            isManager || requested_by?.user_uuid === user.user_uuid;
          return (
            <OpenGroup
              key={id}
              title="확인 대기"
              badge={<Badge tone="warning">확인 대기</Badge>}
              description={[
                settlementTitle(settlement),
                describeSettlement(settlement),
              ]
                .filter(Boolean)
                .join(' · ')}
              costs={group}
              actions={
                canCancel && (
                  <>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setAsking({ action: 'cancel', ...target })}
                    >
                      요청 취소
                    </Button>
                    {isManager && (
                      <Button
                        size="sm"
                        onClick={() =>
                          setAsking({ action: 'confirm', ...target })
                        }
                      >
                        확인 완료
                      </Button>
                    )}
                  </>
                )
              }
            />
          );
        })}
        {confirmed.length > 0 && (
          <div
            role="region"
            aria-label="정산 완료"
            className="flex flex-col gap-2 border-t border-border pt-5 md:pt-6"
          >
            <div className="flex items-center gap-2 px-4 md:px-0">
              <h2>
                <Badge tone="success">정산 완료</Badge>
              </h2>
              <span className="text-caption text-fg-muted">
                누르면 월별 금액이 보여요
              </span>
            </div>
            <div className={cn(cardClassName, 'divide-y divide-gray-100')}>
              {confirmed.map((settlement) => (
                <ConfirmedSettlement
                  key={settlement.id}
                  settlement={settlement}
                  costs={inSettlement(settlement)}
                />
              ))}
            </div>
          </div>
        )}
      </>
    );
  }

  return (
    <AdminPage
      title="서버 비용"
      allowed={allowed}
      subtitle="AWS 청구 금액이 매달 자동으로 등록돼요."
      gradeChip={false}
    >
      <div className="flex flex-col gap-5 md:gap-6">{body}</div>
      <ConfirmDialog
        open={asking !== null}
        onOpenChange={(open) => !open && setAsking(null)}
        {...dialog}
        cancelLabel="닫기"
        onConfirm={submit}
        loading={
          requestSettlement.isPending ||
          confirmSettlement.isPending ||
          cancelSettlement.isPending
        }
      />
      <Toast message={toast.message} />
    </AdminPage>
  );
}
