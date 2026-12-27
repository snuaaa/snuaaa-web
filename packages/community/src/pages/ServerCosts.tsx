import { ExternalLink } from 'lucide-react';

import AdminPage from '~/components/Admin/AdminPage';
import { canSeeServerCosts } from '~/components/Layout/constants';
import { Button, EmptyState, Skeleton } from '~/components/ui';
import { useServerCosts } from '~/hooks/queries/useServerCostQueries';
import useAuth from '~/hooks/useAuth';
import type { ServerCost } from '~/services/types';

const won = (amount: number) => `${amount.toLocaleString('ko-KR')}원`;

/** `2025-10` as 2025년 10월. */
function formatMonth(month: string) {
  const [year, number] = month.split('-');
  return `${year}년 ${Number(number)}월`;
}

const sum = (costs: ServerCost[]) =>
  costs.reduce((total, { amount }) => total + amount, 0);

/** The costs by the 기수 that settles them, in the order they come. */
function groupByGeneration(costs: ServerCost[]) {
  const groups = new Map<string, ServerCost[]>();
  costs.forEach((cost) => {
    const generation = cost.generation ?? '정산 회기 미정';
    groups.set(generation, [...(groups.get(generation) ?? []), cost]);
  });
  return Array.from(groups);
}

function GenerationCosts({
  generation,
  costs,
}: {
  generation: string;
  costs: ServerCost[];
}) {
  return (
    <div role="region" aria-label={generation} className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between px-4 md:px-0">
        <h2 className="text-heading">{generation}</h2>
        <span className="text-label font-normal text-fg-muted tabular-nums">
          {costs.length}개월 · {won(sum(costs))}
        </span>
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
    </div>
  );
}

/** 서버 비용: what the club's Google Sheet holds, by 정산 회기. Read only;
 *  the costs are still edited in the sheet. */
export default function ServerCosts() {
  const { grade } = useAuth().authInfo.user;
  const allowed = canSeeServerCosts(grade);
  const { data, isError, refetch } = useServerCosts(allowed);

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
    const { costs, settlement, unreadable_rows, sheet_url } = data;
    body = (
      <>
        <div className="flex flex-col gap-3 bg-surface px-4 py-4 md:flex-row md:items-center md:justify-between md:rounded-xl md:border md:border-border md:px-5">
          <div className="flex flex-col gap-0.5">
            <span className="text-label font-normal text-fg-muted">
              정산 필요 금액
            </span>
            <span className="text-title tabular-nums">
              {settlement.amount_due === null
                ? '—'
                : won(settlement.amount_due)}
            </span>
            {settlement.account && (
              <span className="text-label font-normal text-fg-muted">
                {settlement.account}
              </span>
            )}
          </div>
          <Button asChild variant="secondary" size="sm">
            <a href={sheet_url} target="_blank" rel="noreferrer">
              시트 열기
              <ExternalLink aria-label="새 탭에서 열림" />
            </a>
          </Button>
        </div>
        {unreadable_rows.length > 0 && (
          <p role="status" className="px-4 text-label text-danger md:px-0">
            시트의 {unreadable_rows.join(', ')}행은 월이나 금액을 읽지 못해
            뺐어요.
          </p>
        )}
        {costs.length === 0 ? (
          <EmptyState title="아직 서버 비용 기록이 없어요" />
        ) : (
          groupByGeneration(costs).map(([generation, group]) => (
            <GenerationCosts
              key={generation}
              generation={generation}
              costs={group}
            />
          ))
        )}
      </>
    );
  }

  return (
    <AdminPage
      title="서버 비용"
      allowed={allowed}
      gradeLabel="지구(3등급)"
      subtitle={
        data &&
        `${data.costs.length}개월 동안 ${won(sum(data.costs))} · 구글 시트에서 불러와요`
      }
    >
      <div className="flex flex-col gap-5 md:gap-6">{body}</div>
    </AdminPage>
  );
}
