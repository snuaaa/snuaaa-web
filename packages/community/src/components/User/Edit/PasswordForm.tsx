import { useState } from 'react';
import axios from 'axios';

// The same rule as 회원가입.
import { PASSWORD_HINT, PASSWORD_PATTERN } from '~/components/Auth/signupRules';
import { useAppForm, validateAfterSubmit } from '~/components/Form';
import { Button, Toast, useToast } from '~/components/ui';
import { useUpdatePassword } from '~/hooks/queries/useUserQueries';
import AccountLayout from './AccountLayout';

const defaultValues = { password: '', newPassword: '', newPasswordCf: '' };

/** The API's legacy codes for a refused change. */
const SERVER_ERRORS: Record<
  number,
  Partial<Record<keyof typeof defaultValues, string>>
> = {
  1011: { password: '현재 비밀번호가 맞지 않아요.' },
  1012: { newPassword: '새 비밀번호를 입력해 주세요.' },
  1013: { newPasswordCf: '새 비밀번호와 같지 않아요.' },
  1014: { newPassword: PASSWORD_HINT },
};

const inputClassName = 'h-12 md:h-[46px]';

/** 비밀번호 변경. */
export default function PasswordForm() {
  const { mutateAsync: updatePassword } = useUpdatePassword();
  const toast = useToast();
  const [failed, setFailed] = useState(false);

  const form = useAppForm({
    defaultValues,
    validationLogic: validateAfterSubmit,
    onSubmit: async ({ value, formApi }) => {
      setFailed(false);
      try {
        await updatePassword(value);
        formApi.reset();
        toast.show('비밀번호를 바꿨어요');
      } catch (err) {
        console.error(err);
        const code = axios.isAxiosError(err) ? err.response?.data?.code : null;
        const fields = code ? SERVER_ERRORS[code] : undefined;
        if (fields) formApi.setErrorMap({ onSubmit: { fields } });
        else setFailed(true);
      }
    },
  });

  return (
    <AccountLayout view="password">
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          form.handleSubmit();
        }}
        className="flex flex-1 flex-col gap-[18px] bg-surface px-4 py-6 md:max-w-[420px] md:p-0"
      >
        <form.AppField
          name="password"
          validators={{
            onDynamic: ({ value }) =>
              value ? undefined : '현재 비밀번호를 입력해 주세요.',
          }}
        >
          {(field) => (
            <field.TextField
              type="password"
              label="현재 비밀번호"
              autoComplete="current-password"
              className={inputClassName}
            />
          )}
        </form.AppField>
        <form.AppField
          name="newPassword"
          validators={{
            onDynamic: ({ value }) =>
              PASSWORD_PATTERN.test(value) ? undefined : PASSWORD_HINT,
          }}
        >
          {(field) => (
            <field.TextField
              type="password"
              label="새 비밀번호"
              hint={PASSWORD_HINT}
              autoComplete="new-password"
              className={inputClassName}
            />
          )}
        </form.AppField>
        <form.AppField
          name="newPasswordCf"
          validators={{
            // Checked again when the new password changes.
            onChangeListenTo: ['newPassword'],
            onDynamic: ({ value, fieldApi }) =>
              value === fieldApi.form.getFieldValue('newPassword')
                ? undefined
                : '새 비밀번호와 같지 않아요.',
          }}
        >
          {(field) => (
            <field.TextField
              type="password"
              label="새 비밀번호 확인"
              autoComplete="new-password"
              className={inputClassName}
            />
          )}
        </form.AppField>
        {failed && (
          <p role="alert" className="text-label font-normal text-danger">
            비밀번호를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.
          </p>
        )}
        <div className="flex-1 md:hidden" />
        <form.Subscribe
          selector={({ canSubmit, isSubmitting }) => ({
            canSubmit,
            isSubmitting,
          })}
        >
          {({ canSubmit, isSubmitting }) => (
            <Button
              type="submit"
              loading={isSubmitting}
              disabled={!canSubmit}
              size="lg"
              className="md:mt-1.5 md:h-11 md:self-start md:rounded-md md:text-[15px] md:font-semibold"
            >
              비밀번호 바꾸기
            </Button>
          )}
        </form.Subscribe>
      </form>
      <Toast message={toast.message} />
    </AccountLayout>
  );
}
