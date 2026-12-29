import { isAxiosError } from 'axios';
import { UserX } from 'lucide-react';

import { useUserInfo } from '~/hooks/queries/useUserQueries';
import ActivityList, { type ActivityTab } from './ActivityList';
import ProfileCard from './ProfileCard';
import { BackButton, Skeleton } from '~/components/ui';

type Props = {
  /** Leave out for 마이페이지. */
  userUuid?: string;
  isMyInfo: boolean;
  tab: ActivityTab;
  page: number;
};

function ProfileSkeleton() {
  return (
    <div
      aria-hidden
      className="flex flex-col gap-4 bg-surface-brand px-4 pt-16 pb-6 md:rounded-xl md:px-6 md:pt-7"
    >
      <div className="flex items-center gap-4 md:flex-col">
        <Skeleton className="size-20 rounded-full bg-navy-800 md:size-26" />
        <div className="flex flex-col gap-2 md:items-center">
          <Skeleton className="h-6 w-28 bg-navy-800" />
          <Skeleton className="h-4 w-20 bg-navy-800" />
        </div>
      </div>
    </div>
  );
}

const UNAVAILABLE = {
  deleted: {
    title: '탈퇴한 회원이에요',
    description: '남긴 글과 댓글은 그대로 보여요.',
  },
  // A guest may not see members.
  membersOnly: {
    title: '회원만 볼 수 있어요',
    description: '회원 정보를 보려면 로그인해 주세요.',
  },
  failed: {
    title: '회원 정보를 불러오지 못했어요',
    description: '잠시 후 다시 시도해 주세요.',
  },
};

function UnavailableUser({ reason }: { reason: keyof typeof UNAVAILABLE }) {
  const { title, description } = UNAVAILABLE[reason];

  return (
    <div className="flex flex-1 flex-col bg-surface md:rounded-xl md:shadow-sm">
      <div className="px-1 pt-safe-2 md:hidden">
        <BackButton />
      </div>
      <div className="flex flex-col items-center gap-2.5 px-4 pt-24 pb-28 text-center">
        <span className="flex size-16 items-center justify-center rounded-full bg-gray-100 text-gray-400">
          <UserX className="size-7" aria-hidden />
        </span>
        <h1 className="text-heading">{title}</h1>
        <p className="text-label font-normal text-fg-muted">{description}</p>
      </div>
    </div>
  );
}

/** 마이페이지 and 유저페이지: the profile, then the member's posts, photos and comments. */
function UserView({ userUuid, isMyInfo, tab, page }: Props) {
  const { data, isLoading, error } = useUserInfo(userUuid ?? '');
  const user = data?.userInfo;
  // A deleted member comes back as `userInfo: null`, not as an error.
  const unavailableReason = !error
    ? 'deleted'
    : isAxiosError(error) && error.response?.status === 403
      ? 'membersOnly'
      : 'failed';

  return (
    <div className="mx-auto flex w-full max-w-page flex-1 flex-col md:grid md:grid-cols-[300px_minmax(0,1fr)] md:items-start md:gap-7 md:px-6 md:py-8">
      {isLoading ? (
        <ProfileSkeleton />
      ) : !user ? (
        <div className="contents md:col-span-2 md:flex md:flex-col">
          <UnavailableUser reason={unavailableReason} />
        </div>
      ) : (
        <>
          <ProfileCard user={user} userUuid={userUuid} isMine={isMyInfo} />
          <ActivityList
            userUuid={userUuid ?? user.user_uuid}
            otherNickname={isMyInfo ? undefined : user.nickname}
            tab={tab}
            page={page}
          />
        </>
      )}
    </div>
  );
}

export default UserView;
