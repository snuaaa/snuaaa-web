import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

import { useMemberContact } from '~/hooks/queries/useUserQueries';

const eyeButton =
  'flex size-8 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-gray-100 hover:text-fg [&_svg]:size-[18px]';

/**
 * 전화번호 on another member's profile, for 임원진 (grade 1–6 but 4): a
 * blurred number with an eye button, like a password field. The number is
 * fetched only when the officer presses the eye, because the API records
 * every read; hiding it again keeps it, and it is dropped once they leave
 * the page.
 */
export default function ContactRow({ userUuid }: { userUuid: string }) {
  const [requested, setRequested] = useState(false);
  const [shown, setShown] = useState(false);
  const { data, isFetching, isError } = useMemberContact(userUuid, requested);
  const mobile = data?.contact.mobile?.trim();

  const show = () => {
    setRequested(true);
    setShown(true);
  };

  let value;
  if (!shown || isFetching) {
    value = (
      <>
        {/* A stand-in, not the member's number: nothing is fetched yet. */}
        <span
          aria-hidden
          className="font-semibold tabular-nums blur-[5px] select-none"
        >
          010-0000-0000
        </span>
        <button
          type="button"
          onClick={show}
          disabled={isFetching}
          aria-label="전화번호 보기"
          className={eyeButton}
        >
          <Eye aria-hidden />
        </button>
      </>
    );
  } else if (isError || !data) {
    value = <span className="text-danger">불러오지 못했어요</span>;
  } else {
    value = (
      <>
        {mobile ? (
          <a
            href={`tel:${mobile.replace(/[^0-9+]/g, '')}`}
            className="font-semibold tabular-nums"
          >
            {mobile}
          </a>
        ) : (
          <span className="text-fg-muted">등록된 번호가 없어요</span>
        )}
        <button
          type="button"
          onClick={() => setShown(false)}
          aria-label="전화번호 숨기기"
          className={eyeButton}
        >
          <EyeOff aria-hidden />
        </button>
      </>
    );
  }

  return (
    <div className="flex items-center gap-3 border-b border-gray-100 py-1 text-sm md:py-1.5">
      <dt className="w-20 shrink-0 text-fg-muted">전화번호</dt>
      <dd className="flex min-w-0 flex-1 items-center justify-between gap-2">
        {value}
      </dd>
    </div>
  );
}
