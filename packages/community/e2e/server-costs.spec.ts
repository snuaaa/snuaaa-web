import type { Page } from '@playwright/test';
import { test, expect, setToken, VALID_TOKEN } from './fixtures';
import { API_ORIGIN } from '../playwright.config';

const COSTS = {
  success: true,
  costs: [
    { month: '2025-10', amount: 1500, generation: '91대', note: null },
    { month: '2025-09', amount: 1200, generation: '91대', note: '예시 비고' },
    { month: '2025-05', amount: 1000, generation: '90대', note: null },
  ],
  settlement: { amount_due: 2700, account: '테스트은행 000-000' },
  unreadable_rows: [7],
  sheet_url: 'https://docs.google.com/spreadsheets/d/test-sheet/edit',
};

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

test.describe('서버 비용', () => {
  test.beforeEach(async ({ page }) => {
    await setToken(page, VALID_TOKEN);
  });

  test('운영진은 동아리에서 들어가 회기별 비용을 본다', async ({ page }) => {
    await signInWithGrade(page, 3);
    await page.route(`${API_ORIGIN}/api/server-costs`, (route) =>
      route.fulfill({ json: COSTS }),
    );

    await page.goto('/club');
    await page.getByRole('link', { name: /서버 비용/ }).click();
    await expect(page).toHaveURL(/\/admin\/server-costs$/);

    await expect(page.getByText('테스트은행 000-000')).toBeVisible();
    const latest = page.getByRole('region', { name: '91대' });
    await expect(latest.getByText('2개월 · 2,700원')).toBeVisible();
    await expect(latest.getByRole('listitem').first()).toContainText(
      '2025년 10월',
    );
    await expect(latest.getByText('예시 비고')).toBeVisible();
    await expect(page.getByRole('region', { name: '90대' })).toBeVisible();
    await expect(page.getByRole('status')).toContainText('7행');
    await expect(page.getByRole('link', { name: /시트 열기/ })).toHaveAttribute(
      'href',
      COSTS.sheet_url,
    );
  });

  test('불러오지 못하면 다시 시도할 수 있다', async ({ page }) => {
    await signInWithGrade(page, 3);
    let fail = true;
    await page.route(`${API_ORIGIN}/api/server-costs`, (route) =>
      fail
        ? route.fulfill({ status: 500, json: { success: false } })
        : route.fulfill({ json: COSTS }),
    );

    await page.goto('/admin/server-costs');
    await expect(page.getByText('서버 비용을 불러오지 못했어요')).toBeVisible();
    fail = false;
    await page.getByRole('button', { name: '다시 시도' }).click();
    await expect(page.getByRole('region', { name: '91대' })).toBeVisible();
  });

  test('운영진이 아니면 메뉴도 없고 불러오지도 않는다', async ({
    page,
    api,
  }) => {
    await signInWithGrade(page, 5);
    await page.goto('/club');
    await expect(page.getByRole('link', { name: /회원 관리/ })).toBeVisible();
    await expect(page.getByRole('link', { name: /서버 비용/ })).toHaveCount(0);

    await page.goto('/admin/server-costs');
    await expect(
      page.getByText('지구(3등급) 이상만 볼 수 있어요.'),
    ).toBeVisible();
    expect(api.count('server-costs')).toBe(0);
  });
});
