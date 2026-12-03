import { useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';

import { useMemberContact } from '~/hooks/queries/useUserQueries';

const iconButton =
  'flex size-7 shrink-0 items-center justify-center rounded-full text-fg-muted hover:bg-gray-100 hover:text-fg [&_svg]:size-4';

/**
 * 전화번호 on another member's profile, for 임원진 (grade 1–6 but 4): a
 * blurred number that opens, with its eye, when pressed. Once shown, the
 * number calls and the buttons beside it copy it or hide it again.
 *
 * The number is fetched only when the officer opens it, because the API
 * records every read; hiding and showing it again reuses it, and it is
 * dropped once they leave the page.
 */
export default function ContactRow({ userUuid }: { userUuid: string }) {
  const [requested, setRequested] = useState(false);
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState(false);
  const { data, isFetching, isError } = useMemberContact(userUuid, requested);
  const mobile = data?.contact.mobile?.trim();

  const show = () => {
    setRequested(true);
    setShown(true);
  };
  const copy = async () => {
    if (!mobile) return;
    try {
      await navigator.clipboard.writeText(mobile);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // The number is on screen to copy by hand.
    }
  };

  let value;
  if (!shown || isFetching) {
    value = (
      <button
        type="button"
        onClick={show}
        disabled={isFetching}
        aria-label="전화번호 보기"
        className="-mx-2 flex items-center gap-1.5 rounded-md px-2 py-1.5 text-fg-muted hover:bg-gray-50 hover:text-fg"
      >
        {/* A stand-in, not the member's number: nothing is fetched yet. */}
        <span
          aria-hidden
          className="font-semibold text-fg tabular-nums blur-[5px] select-none"
        >
          010-0000-0000
        </span>
        <Eye className="size-4" aria-hidden />
      </button>
    );
  } else if (isError || !data) {
    value = <span className="py-1.5 text-danger">불러오지 못했어요</span>;
  } else if (!mobile) {
    value = <span className="py-1.5 text-fg-muted">등록된 번호가 없어요</span>;
  } else {
    value = (
      <span className="-mr-1.5 flex items-center">
        <a
          href={`tel:${mobile.replace(/[^0-9+]/g, '')}`}
          className="mr-0.5 font-semibold whitespace-nowrap tabular-nums underline-offset-2 hover:underline"
        >
          {mobile}
        </a>
        <button
          type="button"
          onClick={copy}
          aria-label={copied ? '복사했어요' : '전화번호 복사'}
          className={iconButton}
        >
          {copied ? (
            <Check className="text-primary" aria-hidden />
          ) : (
            <Copy aria-hidden />
          )}
        </button>
        <button
          type="button"
          onClick={() => setShown(false)}
          aria-label="전화번호 숨기기"
          className={iconButton}
        >
          <EyeOff aria-hidden />
        </button>
      </span>
    );
  }

  return (
    <div className="flex items-center gap-3 border-b border-gray-100 py-1 text-sm md:py-1.5">
      <dt className="w-20 shrink-0 text-fg-muted">전화번호</dt>
      <dd className="flex min-w-0 items-center">{value}</dd>
    </div>
  );
}
