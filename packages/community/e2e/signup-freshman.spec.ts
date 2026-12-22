import { test, expect } from './fixtures';
import { API_ORIGIN } from '../playwright.config';
import { mockEmailVerification, verifyEmail } from './email';
import type { Page } from '@playwright/test';
import { CLUB_ACCOUNT_NUMBER, CLUB_BANK } from '../src/constants/signup';

const textbox = (page: Page, name: string) =>
  page.getByRole('textbox', { name, exact: true });

/** Answers the freshman signup endpoints, which run without a token. */
async function mockFreshmanSignup(page: Page) {
  const signups: Record<string, unknown>[] = [];
  await mockEmailVerification(page);
  await page.route(`${API_ORIGIN}/api/auth/signup/dupcheck`, (route) =>
    route.fulfill({ status: 200, json: { success: true } }),
  );
  await page.route(`${API_ORIGIN}/api/auth/signup/freshman`, async (route) => {
    const body = route.request().postDataJSON();
    signups.push(body);
    if (body.code !== '3417') {
      return route.fulfill({
        status: 400,
        json: {
          success: false,
          error: 'BAD_REQUEST',
          message: 'code is not correct',
          code: 2002,
        },
      });
    }
    return route.fulfill({
      status: 200,
      json: {
        success: true,
        member: { aaa_no: '26AAA-001', nickname: '26홍길동', grade: 8 },
      },
    });
  });
  return { signups };
}

/** From the login page through 회원 정보 to 회비. */
async function fillUpToFee(page: Page) {
  await page.goto('/auth/login');
  await page
    .getByRole('link', { name: '회원가입' })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL('/auth/signup');
  await page.getByRole('link', { name: /신입생 가입/ }).click();
  await expect(page).toHaveURL('/auth/signup/freshman');

  const next = page.getByRole('button', { name: '동의하고 다음' });
  await expect(next).toBeDisabled();
  await page.getByLabel('위 내용에 동의해요').check();
  await next.click();

  await textbox(page, '아이디').fill('newbie');
  await textbox(page, '비밀번호').fill('secret1234');
  await textbox(page, '비밀번호 확인').fill('secret1234');
  await page.getByRole('button', { name: '다음' }).click();

  await textbox(page, '이름').fill('홍길동');
  await textbox(page, '입학년도').fill('2026');
  await textbox(page, '학과').fill('물리천문학부');
  await textbox(page, 'SNU 메일').fill('hong');
  await verifyEmail(page, 'hong@snu.ac.kr');
  await textbox(page, '휴대폰').fill('010-1234-5678');
  // No profile photo or introduction here: 프로필 asks for them later.
  await expect(page.getByLabel('프로필 사진 선택')).toHaveCount(0);
  await page.getByRole('button', { name: '다음' }).click();
}

test('신입생 가입은 회비 안내 뒤 정회원이 코드를 넣어야 끝난다', async ({
  page,
  api,
}) => {
  const { signups } = await mockFreshmanSignup(page);
  await fillUpToFee(page);

  // The account shows only after the promise to write the introduction.
  await expect(page.getByText('25,000원')).toBeHidden();
  await expect(page.getByRole('button', { name: '확인' })).toBeDisabled();
  await page.getByLabel('가입 후 자기소개서를 쓸게요').check();
  await expect(page.getByText('25,000원')).toBeVisible();
  await expect(
    page.getByText(`${CLUB_BANK} ${CLUB_ACCOUNT_NUMBER}`),
  ).toBeVisible();
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.getByRole('button', { name: '동아리 계좌 복사' }).click();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    CLUB_ACCOUNT_NUMBER,
  );
  await expect(page.getByText('신입 홍길동 26')).toBeVisible();

  await page.getByLabel('코드').fill('1111');
  await page.getByRole('button', { name: '확인' }).click();
  await expect(page.getByText('코드가 맞지 않아요')).toBeVisible();

  await page.getByLabel('코드').fill('3417');
  await page.getByRole('button', { name: '확인' }).click();
  await expect(page.getByText('가입이 끝났어요')).toBeVisible();
  await expect(page.getByText('26AAA-001')).toBeVisible();

  expect(signups).toHaveLength(2);
  expect(signups[1]).toEqual({
    name: '홍길동',
    entranceYear: '2026',
    major: '물리천문학부',
    emailId: 'hong',
    emailToken: 'token-hong@snu.ac.kr',
    mobile: '010-1234-5678',
    id: 'newbie',
    password: 'secret1234',
    passwordCf: 'secret1234',
    agreePrivacy: true,
    agreeIntroduction: true,
    code: '3417',
  });
  expect(api.count('/upload')).toBe(0);

  // Signed in, so the done screen points to 프로필 for the photo and the
  // introduction.
  await expect(page.getByText('등급')).toHaveCount(0);
  await expect(page.getByRole('button', { name: '홈으로 이동' })).toBeVisible();
  await page.getByRole('button', { name: '프로필 채우기' }).click();
  await expect(page).toHaveURL('/mypage/profile');
});
