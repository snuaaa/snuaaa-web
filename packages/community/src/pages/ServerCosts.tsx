import { useState, type ReactNode } from 'react';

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

function CostGroup({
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
        <h2 className="text-heading">{title}</h2>
        {badge}
        <span className="ml-auto text-label font-normal text-fg-muted tabular-nums">
          {costs.length}개월 · {won(sum(costs))}
        </span>
        {description && (
          <p className="w-full text-caption text-fg-muted">{description}</p>
        )}
      </div>
      <ul className="flex flex-col divide-y divide-gray-100 bg-surface md:overflow-hidden md:rounded-xl md:border md:border-border">
        {costs.map(({ month, amount, note }) => (
          <li
            key={month}
            className="flex min-h-12 items-center justify-between gap-4 px-4 py-2.5 md:px-5"
          >
            <span className="flex min-w-0 flex-col gap-0.5">
              <span className="text-body">{formatMonth(month)}</span>
              {note && (
                <span className="text-caption text-fg-muted">{note}</span>
              )}
            </span>
            <span className="shrink-0 text-body font-semibold tabular-nums">
              {won(amount)}
            </span>
          </li>
        ))}
      </ul>
      {actions && (
        <div className="flex justify-end gap-2 px-4 md:px-0">{actions}</div>
      )}
    </div>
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
    const inSettlement = (id: number) =>
      costs.filter((cost) => cost.settlement_id === id);

    body = (
      <>
        <div className="flex flex-col gap-3 bg-surface px-4 py-4 md:flex-row md:items-center md:justify-between md:rounded-xl md:border md:border-border md:px-5">
          <div className="flex flex-col gap-0.5">
            <span className="text-label font-normal text-fg-muted">
              정산 필요 금액
            </span>
            <span className="text-title tabular-nums">{won(amount)}</span>
            {account && (
              <span className="text-label font-normal text-fg-muted">
                {account}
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
        {costs.length === 0 && (
          <EmptyState
            title="아직 서버 비용이 없어요"
            description="AWS 청구서가 나오면 자동으로 등록돼요."
          />
        )}
        {unsettled.length > 0 && (
          <CostGroup
            title="정산 전"
            badge={<Badge tone="danger">미정산</Badge>}
            costs={unsettled}
          />
        )}
        {settlements.map((settlement) => {
          const { id, confirmed_at, requested_by } = settlement;
          const group = inSettlement(id);
          const target = { id, amount: sum(group) };
          const canCancel =
            isManager || requested_by?.user_uuid === user.user_uuid;
          return (
            <CostGroup
              key={id}
              title={settlementTitle(settlement)}
              badge={
                confirmed_at ? (
                  <Badge tone="success">정산 완료</Badge>
                ) : (
                  <Badge tone="warning">확인 대기</Badge>
                )
              }
              description={describeSettlement(settlement)}
              costs={group}
              actions={
                !confirmed_at &&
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
      </>
    );
  }

  return (
    <AdminPage
      title="서버 비용"
      allowed={allowed}
      subtitle="AWS 청구 금액이 매달 자동으로 등록돼요."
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
