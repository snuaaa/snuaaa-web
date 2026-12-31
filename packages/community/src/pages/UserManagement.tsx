import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, ChevronDown, Search } from 'lucide-react';

import AdminPage from '~/components/Admin/AdminPage';
import GradeSheet from '~/components/Admin/GradeSheet';
import {
  clubNumberYears,
  KEYWORD_MAX_LENGTH,
  type ClubNumberFilter,
} from '~/components/Admin/memberFilter';
import {
  canChangeGrade,
  canChangeGrades,
  canManageUsers,
  USER_GRADES,
} from '~/components/Layout/constants';
import {
  Avatar,
  Button,
  Pagination,
  Skeleton,
  Toast,
  useToast,
} from '~/components/ui';
import useAuth from '~/hooks/useAuth';
import { useUserList } from '~/hooks/queries/useUserQueries';
import { cn } from '~/lib/utils';
import { User } from '~/services/types';
import { gradeAssigner } from '~/utils/gradeAssigner';

export type UserSort =
  'id' | 'nickname' | 'aaa_no' | 'grade' | 'created_at' | 'login_at';
export type SortOrder = 'ASC' | 'DESC';

export type UserManagementSearch = {
  page?: number;
  sort?: UserSort;
  order?: SortOrder;
  q?: string;
  grade?: number;
  club_no?: ClubNumberFilter;
};

const PAGE_SIZE = 20;
const KEYWORD_DELAY_MILLISECONDS = 300;
const filterClassName =
  'h-10 w-full rounded-md border border-gray-300 bg-surface px-2.5 text-sm text-fg';

const COLUMNS: { key: UserSort; label: string }[] = [
  { key: 'id', label: '아이디' },
  { key: 'nickname', label: '닉네임' },
  { key: 'aaa_no', label: '가입번호' },
  { key: 'grade', label: '등급' },
  { key: 'created_at', label: '가입일' },
  { key: 'login_at', label: '최근 로그인' },
];

const tableColumns = 'grid-cols-[1.2fr_1.3fr_1fr_1fr_1fr_1.2fr]';

// Full class names so Tailwind can find them.
const GRADE_DOTS: Record<number, string> = {
  1: 'bg-grade-1',
  3: 'bg-grade-3',
  4: 'bg-grade-4',
  5: 'bg-grade-5',
  6: 'bg-grade-6',
  7: 'bg-grade-7',
  8: 'bg-grade-8',
  9: 'bg-grade-9',
};

const WEEKDAYS = '일월화수목금토';
const pad = (n: number) => String(n).padStart(2, '0');

/** 10.28 (화) this year, 2025.03.05 before. */
function formatJoined(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return date.getFullYear() === new Date().getFullYear()
    ? `${pad(date.getMonth() + 1)}.${pad(date.getDate())} (${WEEKDAYS[date.getDay()]})`
    : `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

/** 10.30 13:02 this year, 2025.03.01 before. */
function formatLogin(value?: string) {
  if (!value) return '—';
  const date = new Date(value);
  return date.getFullYear() === new Date().getFullYear()
    ? `${pad(date.getMonth() + 1)}.${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    : `${date.getFullYear()}.${pad(date.getMonth() + 1)}.${pad(date.getDate())}`;
}

/**
 * The grade as a chip. With `onChange` it is a button that opens 등급 조정;
 * it sits above the row's stretched link, so it takes its own clicks.
 */
function GradeChip({
  grade,
  nickname,
  onChange,
}: {
  grade: number;
  nickname?: string;
  onChange?: () => void;
}) {
  const label = [gradeAssigner(grade), grade].filter(Boolean).join(' ');
  const dot = (
    <span
      className={cn('size-2 rounded-full bg-gray-400', GRADE_DOTS[grade])}
      aria-hidden
    />
  );
  if (!onChange) {
    return (
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-gray-100 py-0.5 pr-2 pl-1.5 text-micro text-gray-700">
        {dot}
        {label}
      </span>
    );
  }
  return (
    <button
      type="button"
      onClick={onChange}
      aria-label={`${nickname} 등급 조정, 현재 ${label}`}
      className="relative z-10 inline-flex shrink-0 items-center gap-1.5 rounded-full border border-gray-200 bg-surface py-0.5 pr-1.5 pl-1.5 text-micro text-gray-700 hover:border-gray-300 hover:bg-gray-50"
    >
      {dot}
      {label}
      <ChevronDown className="size-3 text-fg-muted" aria-hidden />
    </button>
  );
}

// Makes the row's link cover the whole row, so a button can sit on top.
const stretchedLink = 'after:absolute after:inset-0 after:content-[""]';

/**
 * The text in the search box, which reaches the URL (`keyword`) once typing
 * pauses. A change of the URL from elsewhere, such as 뒤로, replaces the text.
 */
function useKeywordInput(keyword: string, onSearch: (keyword: string) => void) {
  const [text, setText] = useState(keyword);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const sent = useRef(keyword);

  useEffect(() => {
    // Our own search arriving must not undo what was typed since.
    if (keyword === sent.current) return;
    clearTimeout(timer.current);
    sent.current = keyword;
    setText(keyword);
  }, [keyword]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const type = (next: string) => {
    setText(next);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const trimmed = next.trim();
      if (trimmed === sent.current) return;
      sent.current = trimmed;
      onSearch(trimmed);
    }, KEYWORD_DELAY_MILLISECONDS);
  };
  const clear = () => {
    clearTimeout(timer.current);
    sent.current = '';
    setText('');
  };
  return { text, type, clear };
}

/** 회원 관리: the members, searchable, filterable and sortable, 20 a page. */
function UserManagement() {
  const { authInfo } = useAuth();
  const myGrade = authInfo.user.grade;
  const allowed = canManageUsers(myGrade);
  const canAdjust = canChangeGrades(myGrade);
  const [adjusting, setAdjusting] = useState<User | null>(null);
  const toast = useToast();
  const gradeChip = (user: User) => (
    <GradeChip
      grade={user.grade}
      nickname={user.nickname}
      onChange={
        canChangeGrade(myGrade, user.grade)
          ? () => setAdjusting(user)
          : undefined
      }
    />
  );
  const search = useSearch({ from: '/admin/user' });
  const navigate = useNavigate({ from: '/admin/user' });
  const page = search.page ?? 1;
  // The API falls back to user_id DESC, which is join order.
  const sort = search.sort ?? 'created_at';
  const order = search.order ?? 'DESC';

  const { q, grade, club_no: clubNumber } = search;
  const filtered = Boolean(q || grade || clubNumber);

  const { data, isLoading, isError, isPlaceholderData } = useUserList(
    {
      sort: search.sort,
      order: search.order,
      q,
      grade,
      generation: clubNumber?.match(/^\d{2}/)?.[0],
      hasAaaNo:
        clubNumber === 'with'
          ? true
          : clubNumber === 'without'
            ? false
            : undefined,
      limit: PAGE_SIZE,
      offset: (page - 1) * PAGE_SIZE,
    },
    allowed,
  );
  const users = data?.users ?? [];
  const count = data?.count ?? 0;

  const setSort = (next: UserSort, nextOrder: SortOrder) =>
    navigate({
      search: (prev) => ({
        ...prev,
        sort: next,
        order: nextOrder,
        page: undefined,
      }),
    });
  const setFilter = (
    patch: Pick<UserManagementSearch, 'q' | 'grade' | 'club_no'>,
  ) =>
    navigate({
      search: (prev) => ({ ...prev, ...patch, page: undefined }),
      replace: true,
    });
  const keyword = useKeywordInput(q ?? '', (next) =>
    setFilter({ q: next || undefined }),
  );
  const resetFilters = () => {
    keyword.clear();
    setFilter({ q: undefined, grade: undefined, club_no: undefined });
  };
  const clickColumn = (key: UserSort) =>
    setSort(key, sort === key && order === 'ASC' ? 'DESC' : 'ASC');

  const userLink = (user: User) => ({
    to: '/userpage/$uuid' as const,
    params: { uuid: user.user_uuid },
  });

  const status = isError
    ? '회원 목록을 불러오지 못했어요.'
    : !isLoading && users.length === 0
      ? filtered
        ? '조건에 맞는 회원이 없어요.'
        : '회원이 없어요.'
      : null;
  const countText = `${filtered ? '검색 결과' : '전체'} ${count}명`;

  const filters = (
    <>
      <label className="flex h-10 min-w-0 shrink-0 items-center gap-2 rounded-md border border-gray-300 bg-surface px-3 text-fg-muted md:flex-1">
        <Search className="size-4 shrink-0" aria-hidden />
        <span className="sr-only">회원 검색</span>
        <input
          type="search"
          value={keyword.text}
          maxLength={KEYWORD_MAX_LENGTH}
          onChange={(e) => keyword.type(e.target.value)}
          placeholder="이름, 아이디, 가입번호로 검색"
          className="min-w-0 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-gray-400 md:text-sm"
        />
      </label>
      <div className="flex gap-2">
        <label className="flex-1 md:flex-none">
          <span className="sr-only">등급</span>
          <select
            value={grade ?? ''}
            onChange={(e) =>
              setFilter({ grade: Number(e.target.value) || undefined })
            }
            className={filterClassName}
          >
            <option value="">등급 전체</option>
            {USER_GRADES.map((value) => (
              <option key={value} value={value}>
                {gradeAssigner(value)} {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex-1 md:flex-none">
          <span className="sr-only">가입번호</span>
          <select
            value={clubNumber ?? ''}
            onChange={(e) =>
              setFilter({
                club_no: (e.target.value as ClubNumberFilter) || undefined,
              })
            }
            className={filterClassName}
          >
            <option value="">가입번호 전체</option>
            <option value="with">가입번호 있음</option>
            <option value="without">가입번호 없음</option>
            {clubNumberYears().map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>
        </label>
        {filtered && (
          <Button
            variant="ghost"
            onClick={resetFilters}
            className="h-10 shrink-0 px-2.5"
          >
            초기화
          </Button>
        )}
      </div>
    </>
  );

  const pagination = (
    <Pagination
      page={page}
      totalPages={Math.ceil(count / PAGE_SIZE)}
      onPageChange={(next) =>
        navigate({ search: (prev) => ({ ...prev, page: next }) })
      }
    />
  );

  return (
    <AdminPage
      title="회원 관리"
      allowed={allowed}
      subtitle={`${countText} · 제목을 누르면 정렬돼요${
        canAdjust ? ' · 등급을 누르면 바꿀 수 있어요' : ''
      }`}
    >
      {/* Mobile */}
      <div className="flex flex-col gap-2 px-4 pt-3 md:hidden">
        {filters}
        <div className="flex items-center justify-between">
          <span className="text-label font-normal text-fg-muted">
            {countText}
          </span>
          <div className="flex gap-1.5">
            <label>
              <span className="sr-only">정렬 기준</span>
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as UserSort, order)}
                className="h-[34px] rounded-full border border-gray-300 bg-surface px-3 text-label font-normal"
              >
                {COLUMNS.map(({ key, label }) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              aria-label={order === 'ASC' ? '오름차순' : '내림차순'}
              onClick={() => setSort(sort, order === 'ASC' ? 'DESC' : 'ASC')}
              className="flex size-[34px] items-center justify-center rounded-full border border-gray-300 bg-surface"
            >
              {order === 'ASC' ? (
                <ArrowUp className="size-4" />
              ) : (
                <ArrowDown className="size-4" />
              )}
            </button>
          </div>
        </div>
        {isLoading ? (
          <Skeleton className="h-96 rounded-xl" />
        ) : status ? (
          <p className="py-16 text-center text-label font-normal text-fg-muted">
            {status}
          </p>
        ) : (
          <ul
            aria-busy={isPlaceholderData}
            className="overflow-hidden rounded-xl bg-surface shadow-sm aria-busy:opacity-60"
          >
            {users.map((user) => (
              <li
                key={user.user_uuid}
                className="relative flex items-center gap-3 border-b border-gray-100 px-3.5 py-3 has-[a:hover]:bg-gray-50"
              >
                <Avatar user={user} />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="flex items-center gap-1.5">
                    <Link
                      {...userLink(user)}
                      className={cn(
                        'truncate text-[15px] font-semibold',
                        stretchedLink,
                      )}
                    >
                      {user.nickname}
                    </Link>
                    {gradeChip(user)}
                  </span>
                  <span className="truncate text-caption text-fg-muted">
                    {user.id} · {user.aaa_no || '가입번호 없음'}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5 text-micro font-normal text-fg-muted tabular-nums">
                  <span>가입 {formatJoined(user.created_at)}</span>
                  <span>접속 {formatLogin(user.login_at)}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {pagination}
      </div>

      {/* Desktop */}
      <div className="hidden flex-col gap-4 md:flex">
        <div className="flex items-center gap-2">{filters}</div>
        <div
          role="table"
          aria-label="회원 목록"
          aria-busy={isPlaceholderData}
          className="overflow-hidden rounded-xl border border-border bg-surface aria-busy:opacity-60"
        >
          <div
            role="row"
            className={cn(
              'grid h-[46px] items-center gap-3 bg-bg px-5',
              tableColumns,
            )}
          >
            {COLUMNS.map(({ key, label }) => {
              const active = sort === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="columnheader"
                  aria-sort={
                    active
                      ? order === 'ASC'
                        ? 'ascending'
                        : 'descending'
                      : 'none'
                  }
                  onClick={() => clickColumn(key)}
                  className={cn(
                    'flex h-9 items-center gap-1 text-left text-caption',
                    active
                      ? 'font-bold text-primary'
                      : 'font-semibold text-fg-muted hover:text-fg',
                  )}
                >
                  {label}
                  {active &&
                    (order === 'ASC' ? (
                      <ArrowUp className="size-3" aria-hidden />
                    ) : (
                      <ArrowDown className="size-3" aria-hidden />
                    ))}
                </button>
              );
            })}
          </div>
          {isLoading ? (
            Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="border-t border-gray-100 px-5 py-2.5">
                <Skeleton className="h-8 rounded-md" />
              </div>
            ))
          ) : status ? (
            <p className="border-t border-gray-100 py-16 text-center text-label font-normal text-fg-muted">
              {status}
            </p>
          ) : (
            users.map((user) => (
              <div
                key={user.user_uuid}
                role="row"
                className={cn(
                  'relative grid h-[52px] items-center gap-3 border-t border-gray-100 px-5 text-sm has-[a:hover]:bg-gray-50',
                  tableColumns,
                )}
              >
                <span
                  role="cell"
                  className="truncate text-label font-normal text-gray-700"
                >
                  {user.id}
                </span>
                <span role="cell" className="flex min-w-0 items-center gap-2">
                  <Avatar user={user} size={28} />
                  <Link
                    {...userLink(user)}
                    className={cn('truncate font-semibold', stretchedLink)}
                  >
                    {user.nickname}
                  </Link>
                </span>
                <span
                  role="cell"
                  className={cn(
                    'text-label font-normal tabular-nums',
                    user.aaa_no ? 'text-gray-700' : 'text-gray-400',
                  )}
                >
                  {user.aaa_no || '—'}
                </span>
                <span role="cell">{gradeChip(user)}</span>
                <span
                  role="cell"
                  className="text-caption text-gray-700 tabular-nums"
                >
                  {formatJoined(user.created_at)}
                </span>
                <span
                  role="cell"
                  className="text-caption text-gray-700 tabular-nums"
                >
                  {formatLogin(user.login_at)}
                </span>
              </div>
            ))
          )}
        </div>
        {pagination}
      </div>
      <GradeSheet
        user={adjusting}
        actorGrade={myGrade}
        onClose={() => setAdjusting(null)}
        onChanged={toast.show}
      />
      <Toast message={toast.message} />
    </AdminPage>
  );
}

export default UserManagement;
