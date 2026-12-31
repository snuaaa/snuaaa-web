import { expect, type Page } from '@playwright/test';
import { API_ORIGIN } from '../playwright.config';

const CODE = '123456';

/**
 * Answers 이메일 인증 of the signups: the code is always 123456, and the
 * token for an email is `token-<email>`. Register it after the other
 * `/auth/signup/**` routes, since the last matching route answers.
 */
export async function mockEmailVerification(
  page: Page,
  { taken = [] as string[] } = {},
) {
  const refuse = (status: number, code: number) => ({
    status,
    json: { success: false, error: 'ERROR', message: 'refused', code },
  });
  await page.route(`${API_ORIGIN}/api/auth/signup/email/code`, (route) =>
    route.fulfill({ status: 200, json: { success: true } }),
  );
  await page.route(`${API_ORIGIN}/api/auth/signup/email/verify`, (route) => {
    const { email, code } = route.request().postDataJSON();
    if (code !== CODE) return route.fulfill(refuse(400, 2006));
    if (taken.includes(email)) return route.fulfill(refuse(409, 2004));
    return route.fulfill({
      status: 200,
      json: { success: true, emailToken: `token-${email}` },
    });
  });
}

/** Verifies the email typed in the signup form with the mailed code. */
export async function verifyEmail(page: Page, email: string) {
  await page.getByRole('button', { name: '인증번호 받기' }).click();
  await expect(page.getByText(`${email}로 보낸 숫자 6자리`)).toBeVisible();
  await page.getByRole('textbox', { name: '인증번호', exact: true }).fill(CODE);
  await page.getByRole('button', { name: '인증하기' }).click();
  await expect(page.getByText('이메일을 인증했어요')).toBeVisible();
}
