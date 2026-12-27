import { useState, type ReactNode } from 'react';
import { isAxiosError } from 'axios';
import { useStore } from '@tanstack/react-form';
import { Link } from '@tanstack/react-router';
import { Camera, ChevronRight, Loader2 } from 'lucide-react';

// The same rules as 회원가입.
import {
  AAA_NO_PATTERN,
  EMAIL_PATTERN,
  MOBILE_PATTERN,
  NAME_PATTERN,
  SCHOOL_NO_PATTERN,
} from '~/components/Auth/signupRules';
import { useAppForm, validateAfterSubmit } from '~/components/Form';
import { Avatar, Button, Field, Input, Toast, useToast } from '~/components/ui';
import useAuth from '~/hooks/useAuth';
import {
  useMyUserInfo,
  useUpdateMyUserInfo,
} from '~/hooks/queries/useUserQueries';
import { cn } from '~/lib/utils';
import { SIGNUP_ERRORS } from '~/services/AuthService';
import { User } from '~/services/types';
import UploadService from '~/services/UploadService';
import { UpdateUserInfoRequest } from '~/services/UserService';
import AccountLayout from './AccountLayout';

const FORM_ID = 'profile-form';

type Values = Required<Omit<UpdateUserInfoRequest, 'profile_path'>>;

const initialValues = (user: User): Values => ({
  username: user.username ?? '',
  email: user.email ?? '',
  mobile: user.mobile ?? '',
  aaa_no: user.aaa_no ?? '',
  col_no: user.col_no ?? '',
  major: user.major ?? '',
  introduction: user.introduction ?? '',
  profile_url: user.profile_url ?? '',
});

/** A field's validators: `message` unless the value matches `pattern`. */
const matches = (pattern: RegExp, message: string) => ({
  onDynamic: ({ value }: { value: string }) =>
    pattern.test(value) ? undefined : message,
});
/** The same, for a field that may stay empty. */
const matchesIfFilled = (pattern: RegExp, message: string) => ({
  onDynamic: ({ value }: { value: string }) =>
    !value || pattern.test(value) ? undefined : message,
});

function Section({
  title,
  className,
  children,
}: {
  title?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        'flex flex-col gap-4 bg-surface p-4 md:grid md:grid-cols-2 md:gap-x-5 md:gap-y-4 md:p-0',
        className,
      )}
    >
      {title && (
        <div className="text-label font-bold text-fg-muted md:col-span-2">
          {title}
        </div>
      )}
      {children}
    </div>
  );
}

const rowClassName =
  'flex h-14 items-center justify-between border-b border-gray-100 px-4 text-[15px] last:border-b-0';

function Form({ user }: { user: User }) {
  const { authLogout } = useAuth();
  const { mutateAsync: updateUser } = useUpdateMyUserInfo();
  const toast = useToast();

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const form = useAppForm({
    defaultValues: initialValues(user),
    validationLogic: validateAfterSubmit,
    onSubmit: async ({ value }) => {
      setSaveError(null);
      try {
        // profile_path goes back as it was, so it isn't cleared.
        await updateUser({ ...value, profile_path: user.profile_path });
        toast.show('프로필을 저장했어요');
      } catch (err) {
        console.error(err);
        setSaveError(
          isAxiosError(err) &&
            err.response?.data?.code === SIGNUP_ERRORS.emailTaken
            ? '다른 회원이 쓰고 있는 이메일이에요. 다른 이메일을 입력해 주세요.'
            : '저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
        );
      }
    },
  });
  const profileUrl = useStore(form.store, (state) => state.values.profile_url);
  const canSubmit = useStore(form.store, (state) => state.canSubmit);
  const saving = useStore(form.store, (state) => state.isSubmitting);

  const uploadPhoto = async (file: File) => {
    setUploadError(false);
    setUploading(true);
    try {
      const { data } = await UploadService.uploadImage(file, 'profile', true);
      form.setFieldValue('profile_url', data.imgUrl);
    } catch (err) {
      console.error(err);
      setUploadError(true);
    } finally {
      setUploading(false);
    }
  };

  const saveButton = (
    <Button
      type="submit"
      form={FORM_ID}
      size="sm"
      loading={saving}
      disabled={uploading || !canSubmit}
      className="md:h-10 md:px-[18px] md:text-sm"
    >
      저장
    </Button>
  );

  const preview = {
    ...user,
    profile_url: profileUrl || user.profile_url,
  };

  return (
    <AccountLayout view="profile" action={saveButton}>
      <form
        id={FORM_ID}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          if (!uploading) form.handleSubmit();
        }}
        className="flex flex-col gap-2 md:gap-6"
      >
        {saveError && (
          <p
            role="alert"
            className="mx-4 mt-2 rounded-md bg-danger-soft px-3.5 py-2.5 text-label font-normal text-danger md:mx-0 md:mt-0"
          >
            {saveError}
          </p>
        )}

        <div className="flex flex-col items-center gap-2.5 bg-surface px-4 py-6 md:flex-row md:gap-5 md:border-b md:border-gray-100 md:p-0 md:pb-6">
          <div className="relative">
            <Avatar user={preview} size={80} showGrade className="size-24" />
            {uploading && (
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-navy-950/50 text-white">
                <Loader2
                  className="size-6 animate-spin"
                  aria-label="올리는 중"
                />
              </span>
            )}
            <label
              htmlFor="profile-photo"
              aria-label="프로필 사진 바꾸기"
              className="absolute -right-0.5 -bottom-0.5 flex size-9 cursor-pointer items-center justify-center rounded-full border-[3px] border-white bg-primary text-white md:hidden"
            >
              <Camera className="size-4" />
            </label>
          </div>
          <div className="flex flex-col items-center gap-1.5 md:items-start">
            <div className="text-lg font-bold">{user.nickname}</div>
            <div className="text-caption text-fg-muted">
              닉네임은 동아리번호와 이름으로 정해져요
            </div>
            <label
              htmlFor="profile-photo"
              className="mt-1 hidden h-9 cursor-pointer items-center rounded-md border border-gray-300 px-3.5 text-label hover:bg-gray-50 md:flex"
            >
              사진 바꾸기
            </label>
            {uploadError && (
              <p className="text-caption text-danger">
                사진을 올리지 못했어요. 다시 골라 주세요.
              </p>
            )}
          </div>
          <input
            id="profile-photo"
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) uploadPhoto(file);
              e.target.value = '';
            }}
          />
        </div>

        <Section title="기본 정보">
          <Field label="아이디">
            <Input value={user.id ?? ''} disabled />
          </Field>
          <form.AppField
            name="username"
            validators={matches(
              NAME_PATTERN,
              '한글 2~6자나 영문 2~20자로 입력해 주세요.',
            )}
          >
            {(field) => (
              <field.TextField label="이름" required autoComplete="name" />
            )}
          </form.AppField>
          <form.AppField
            name="email"
            validators={matches(
              EMAIL_PATTERN,
              '이메일 형식에 맞게 입력해 주세요.',
            )}
          >
            {(field) => (
              <field.TextField
                type="email"
                label="이메일"
                required
                maxLength={30}
                autoComplete="email"
              />
            )}
          </form.AppField>
          <form.AppField
            name="mobile"
            validators={matches(
              MOBILE_PATTERN,
              '010-0000-0000처럼 입력해 주세요.',
            )}
          >
            {(field) => (
              <field.TextField
                type="tel"
                label="휴대폰"
                required
                autoComplete="tel"
                placeholder="010-0000-0000"
              />
            )}
          </form.AppField>
        </Section>

        <Section title="동아리 정보">
          <div className="grid grid-cols-2 gap-3 md:contents">
            <form.AppField
              name="aaa_no"
              validators={matchesIfFilled(
                AAA_NO_PATTERN,
                '00AAA-000처럼 입력해 주세요. 동아리 회원이 아니면 비워 두세요.',
              )}
            >
              {(field) => (
                <field.TextField label="동아리번호" placeholder="00AAA-000" />
              )}
            </form.AppField>
            <form.AppField
              name="col_no"
              validators={matchesIfFilled(
                SCHOOL_NO_PATTERN,
                '숫자 2자리로 입력해 주세요. (예: 26)',
              )}
            >
              {(field) => (
                <field.TextField
                  label="학번"
                  inputMode="numeric"
                  maxLength={2}
                  placeholder="26"
                />
              )}
            </form.AppField>
          </div>
          <form.AppField name="major">
            {(field) => <field.TextField label="전공" />}
          </form.AppField>
          <form.AppField name="introduction">
            {(field) => (
              <field.TextareaField
                label="자기소개"
                rows={4}
                fieldClassName="md:col-span-2"
                className="resize-none md:min-h-30"
              />
            )}
          </form.AppField>
        </Section>
      </form>

      {/* Desktop keeps these in the header's 내 메뉴 and the side menu. */}
      <div className="mt-2 flex flex-col bg-surface md:hidden">
        <Link
          to="/mypage/$view"
          params={{ view: 'password' }}
          className={rowClassName}
        >
          비밀번호 변경
          <ChevronRight className="size-4 text-fg-muted" aria-hidden />
        </Link>
        <button
          type="button"
          onClick={() => authLogout()}
          className={cn(rowClassName, 'text-left')}
        >
          로그아웃
        </button>
      </div>

      <Toast message={toast.message} />
    </AccountLayout>
  );
}

/** 프로필 수정. */
export default function ProfileForm() {
  const { data, isLoading } = useMyUserInfo();

  if (isLoading) {
    return (
      <AccountLayout view="profile">
        <div className="flex justify-center py-24">
          <Loader2
            className="size-6 animate-spin text-fg-muted"
            aria-label="불러오는 중"
          />
        </div>
      </AccountLayout>
    );
  }

  if (!data?.userInfo) {
    return (
      <AccountLayout view="profile">
        <p className="px-4 py-24 text-center text-label font-normal text-fg-muted">
          회원 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.
        </p>
      </AccountLayout>
    );
  }

  return <Form user={data.userInfo} />;
}
