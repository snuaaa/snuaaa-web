import type { Page } from '@playwright/test';
import { test, expect, setToken, VALID_TOKEN } from './fixtures';
import { API_ORIGIN } from '../playwright.config';

// Without `user_uuid`, as `GET /api/userinfo/:user_uuid` answered before it
// was added, so the page must take the uuid from its URL.
const other = {
  user_id: 7,
  nickname: '26홍길동',
  username: '홍길동',
  grade: 8,
  level: 1,
  profile_path: '',
  aaa_no: '26AAA-001',
};

/** Signs in with `grade` instead of the fixture's 현 회장 (5). */
async function signInWithGrade(page: Page, grade: number) {
  await page.route(`${API_ORIGIN}/api/auth/check**`, (route) =>
    route.fulfill({
      json: {
        userInfo: {
          user_id: 2,
          user_uuid: 'viewer-uuid',
          nickname: 'viewer',
          grade,
          level: 1,
          profile_path: '',
        },
        autoLogin: false,
        token: VALID_TOKEN,
      },
    }),
  );
}

test.describe('회원 전화번호', () => {
  test.beforeEach(async ({ page }) => {
    await setToken(page, VALID_TOKEN);
    await page.route(`${API_ORIGIN}/api/userinfo/other-uuid`, (route) =>
      route.fulfill({ json: { userInfo: other } }),
    );
    await page.route(`${API_ORIGIN}/api/post/list**`, (route) =>
      route.fulfill({ json: { rows: [], count: 0 } }),
    );
    await page.route(`${API_ORIGIN}/api/user/other-uuid/contact`, (route) =>
      route.fulfill({
        json: {
          success: true,
          contact: {
            user_uuid: 'other-uuid',
            username: '홍길동',
            nickname: '26홍길동',
            mobile: '010-1234-5678',
            privacy_agreed_at: null,
          },
        },
      }),
    );
  });

  test('임원진은 보기를 눌러야 번호를 불러온다', async ({ page }) => {
    await signInWithGrade(page, 6);
    const contactCalls: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/contact')) contactCalls.push(request.url());
    });

    await page.goto('/userpage/other-uuid');
    const show = page.getByRole('button', { name: '전화번호 보기' });
    await expect(show).toBeVisible();
    // Every read is recorded by the API, so nothing is fetched until asked.
    expect(contactCalls).toEqual([]);

    await show.click();
    const number = page.getByRole('link', {
      name: '010-1234-5678에 전화 걸기',
    });
    await expect(number).toHaveAttribute('href', 'tel:01012345678');
    expect(contactCalls).toHaveLength(1);

    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.getByRole('button', { name: '전화번호 복사' }).click();
    await expect(
      page.getByRole('button', { name: '복사했어요' }),
    ).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      '010-1234-5678',
    );
  });

  for (const [who, grade] of [
    ['임원진이 아닌 회원', 7],
    ['전 회장', 4],
  ] as const) {
    test(`${who}에게는 전화번호 줄이 없다`, async ({ page }) => {
      await signInWithGrade(page, grade);

      await page.goto('/userpage/other-uuid');
      await expect(page.getByText('26AAA-001')).toBeVisible();
      await expect(page.getByText('전화번호')).toHaveCount(0);
    });
  }
});

test('게스트에게는 회원만 볼 수 있다고 알려준다', async ({ page }) => {
  await setToken(page, VALID_TOKEN);
  await signInWithGrade(page, 10);
  await page.route(`${API_ORIGIN}/api/userinfo/other-uuid`, (route) =>
    route.fulfill({
      status: 403,
      json: { success: false, error: 'FORBIDDEN', message: 'Forbidden' },
    }),
  );

  await page.goto('/userpage/other-uuid');

  await expect(
    page.getByRole('heading', { name: '회원만 볼 수 있어요' }),
  ).toBeVisible();
});
