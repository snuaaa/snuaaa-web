import { Skeleton } from '~/components/ui';

/**
 * Placeholders for pages whose data is still loading. They hold the page's
 * shape, so a quick load swaps in the content instead of flashing a cover.
 * The eclipse (`Loading`) is only for long waits: the router's pending
 * screen and the first boot in `index.html`.
 */

/** 글 상세 and 문서 상세, shaped like `Post/ContentDetail`. */
export function ContentDetailSkeleton() {
  return (
    <div
      aria-busy
      aria-label="불러오는 중"
      className="flex flex-1 flex-col bg-surface md:bg-transparent"
    >
      <div className="mx-auto flex w-full max-w-[800px] flex-1 flex-col md:gap-4 md:px-6 md:py-7">
        <Skeleton className="hidden h-5 w-24 md:block" />
        <div className="flex flex-col gap-4 px-4 pt-5 md:gap-5 md:rounded-lg md:bg-surface md:px-11 md:py-9 md:shadow-sm">
          <div className="flex flex-col gap-4 border-b border-gray-100 pb-4 md:pb-5">
            <Skeleton className="h-7 w-3/4 md:h-9" />
            <div className="flex items-center gap-2.5">
              <Skeleton className="size-9 rounded-full" />
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          </div>
          <div className="flex flex-col gap-3 pb-8">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-11/12" />
            <Skeleton className="h-4 w-4/5" />
            <Skeleton className="h-4 w-2/3" />
          </div>
        </div>
      </div>
    </div>
  );
}

/** A board before the board list loads, shaped like `Board/BoardLayout`. */
export function BoardSkeleton() {
  return (
    <div aria-busy aria-label="불러오는 중" className="flex flex-1 flex-col">
      <div className="flex flex-col gap-2 bg-surface-brand px-5 pt-safe-4 pb-4 md:hidden">
        <Skeleton className="h-6 w-32 bg-navy-800" />
        <Skeleton className="h-3.5 w-48 bg-navy-800" />
      </div>
      <div className="mx-auto flex w-full max-w-page flex-1 flex-col md:grid md:grid-cols-[220px_minmax(0,1fr)] md:items-start md:gap-8 md:px-6 md:py-9">
        <div className="hidden flex-col gap-2 md:flex">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-8 w-full" />
          ))}
        </div>
        <div className="flex flex-col px-4 md:gap-5 md:px-0">
          <Skeleton className="hidden h-9 w-40 md:block" />
          <ul className="flex flex-col">
            {Array.from({ length: 8 }, (_, i) => (
              <li
                key={i}
                className="flex flex-col gap-2.5 border-b border-gray-100 py-4"
              >
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-3 w-1/3" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

/** The cards under the sky on home, shaped like `pages/Home`. */
export function HomeSectionsSkeleton() {
  return (
    <div
      aria-busy
      aria-label="불러오는 중"
      className="mx-auto flex w-full max-w-page flex-col gap-5 px-4 py-5 md:gap-7 md:px-6 md:py-7"
    >
      <Skeleton className="h-28 w-full md:hidden" />
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 md:gap-6">
        <Skeleton className="h-72 w-full rounded-lg" />
        <Skeleton className="h-72 w-full rounded-lg" />
      </div>
      <div className="grid grid-cols-2 gap-1.5 md:grid-cols-4 md:gap-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="aspect-[4/3] w-full" />
        ))}
      </div>
    </div>
  );
}
