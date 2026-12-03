import { useState } from 'react';
import { Phone } from 'lucide-react';

import { useMemberContact } from '~/hooks/queries/useUserQueries';

/**
 * 전화번호 on another member's profile, for 임원진 (grade 1–6 but 4). The
 * number is fetched only when the officer presses 보기, because the API
 * records every read; it is gone again once they leave the page.
 */
export default function ContactRow({ userUuid }: { userUuid: string }) {
  const [revealed, setRevealed] = useState(false);
  const { data, isFetching, isError } = useMemberContact(userUuid, revealed);
  const contact = data?.contact;
  const mobile = contact?.mobile?.trim();

  let value;
  if (!revealed) {
    value = (
      // A blurred stand-in number behind 보기, so the row reads as a hidden
      // number. It isn't the member's: nothing is fetched until pressed.
      <span className="relative inline-flex items-center">
        <span
          aria-hidden
          className="pointer-events-none font-semibold tabular-nums blur-[5px] select-none"
        >
          010-0000-0000
        </span>
        <button
          type="button"
          onClick={() => setRevealed(true)}
          className="absolute inset-0 flex items-center justify-center"
        >
          <span className="rounded-full border border-gray-200 bg-surface px-3 py-0.5 text-caption font-semibold text-navy-700 shadow-sm hover:bg-gray-50">
            보기
          </span>
        </button>
      </span>
    );
  } else if (isFetching) {
    value = <span className="text-fg-muted">불러오는 중…</span>;
  } else if (isError || !contact) {
    value = <span className="text-danger">불러오지 못했어요</span>;
  } else {
    value = (
      <span className="flex flex-col items-start gap-0.5">
        {mobile ? (
          <a
            href={`tel:${mobile.replace(/[^0-9+]/g, '')}`}
            className="inline-flex items-center gap-1 font-semibold tabular-nums"
          >
            <Phone className="size-3.5 text-fg-muted" aria-hidden />
            {mobile}
          </a>
        ) : (
          <span className="text-fg-muted">등록된 번호가 없어요</span>
        )}
        {!contact.privacy_agreed_at && (
          <span className="text-caption text-fg-muted">
            가입할 때 공개 동의를 받기 전 회원이에요
          </span>
        )}
      </span>
    );
  }

  return (
    <div className="flex gap-3 border-b border-gray-100 py-2.5 text-sm md:py-3">
      <dt className="w-20 shrink-0 text-fg-muted">전화번호</dt>
      <dd className="min-w-0">{value}</dd>
    </div>
  );
}
