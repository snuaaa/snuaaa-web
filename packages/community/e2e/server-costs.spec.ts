import type { Page } from '@playwright/test';
import { test, expect, setToken, VALID_TOKEN } from './fixtures';
import { API_ORIGIN } from '../playwright.config';

const officer = { user_uuid: 'viewer-uuid', username: '임원' };

const costs = [
  { month: '2025-10', amount: 1500, note: null, settlement_id: null },
  { month: '2025-09', amount: 1200, note: '예시 비고', settlement_id: null },
  { month: '2025-05', amount: 1000, note: null, settlement_id: 1 },
];
const imported = {
  id: 1,
  generation: 90,
  requested_by: null,
  requested_at: '2025-06-01T00:00:00.000Z',
  confirmed_by: null,
  confirmed_at: '2025-06-01T00:00:00.000Z',
};
const pending = {
  id: 2,
  generation: 91,
  requested_by: officer,
  requested_at: '2025-11-03T03:00:00.000Z',
  confirmed_by: null,
  confirmed_at: null as string | null,
};

async function signInWithGrade(page: Page, grade: number) {
  await page.route(`${API_ORIGIN}/api/auth/check**`, (route) =>
    route.fulfill({
      json: {
        userInfo: {
          ...officer,
          user_id: 2,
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

/** A server that keeps the settlement state. `status` is what a write
 *  answers with. */
async function mockServerCosts(
  page: Page,
  { requested = false, status = 200 } = {},
) {
  const state = { requested, confirmed: false, bodies: [] as unknown[] };
  await page.route(`${API_ORIGIN}/api/server-costs**`, (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') {
      if (status !== 200) {
        return route.fulfill({ status, json: { success: false } });
      }
      if (path.endsWith('/confirm')) state.confirmed = true;
      else if (request.method() === 'DELETE') state.requested = false;
      else {
        state.requested = true;
        state.bodies.push(request.postDataJSON());
      }
      return route.fulfill({ json: { success: true } });
    }
    return route.fulfill({
      json: {
        success: true,
        costs: costs.map((cost) =>
          state.requested && cost.settlement_id === null
            ? { ...cost, settlement_id: 2 }
            : cost,
        ),
        settlements: state.requested
          ? [
              state.confirmed
                ? {
                    ...pending,
                    confirmed_by: { user_uuid: 'm', username: '운영' },
                    confirmed_at: '2025-11-04T03:00:00.000Z',
                  }
                : pending,
              imported,
            ]
          : [imported],
        account: '테스트은행 000-000',
      },
    });
  });
  return state;
}

test.describe('서버 비용', () => {
  test.beforeEach(async ({ page }) => {
    await setToken(page, VALID_TOKEN);
  });

  test('임원진은 비용을 보고 확인을 요청하고 취소한다', async ({ page }) => {
    await signInWithGrade(page, 6);
    const server = await mockServerCosts(page);

    await page.goto('/club');
    await page.getByRole('link', { name: /서버 비용/ }).click();
    await expect(page).toHaveURL(/\/admin\/server-costs$/);
    await expect(page.getByText('테스트은행 000-000')).toBeVisible();
    await expect(page.getByText('2025년 9월 ~ 10월 (2개월)')).toBeVisible();
    await expect(page.getByText('2025년 5월까지 정산 완료')).toBeVisible();
    await expect(
      page.getByRole('region', { name: '정산 필요' }).getByText(/2,700원/),
    ).toBeVisible();
    // A settled one is folded until it is opened.
    const done = page.getByRole('region', { name: '정산 완료' });
    const doneMonth = done.locator('li');
    await expect(doneMonth).toBeHidden();
    await done.getByText('90대 · 1개월').click();
    await expect(doneMonth).toBeVisible();

    await page.getByRole('button', { name: '확인 요청' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: '확인 요청' })
      .click();

    const request = page.getByRole('region', { name: '확인 대기' });
    await expect(request.getByText(/91대/)).toBeVisible();
    // Not settled until 운영진 confirm it.
    await expect(page.getByText('2025년 5월까지 정산 완료')).toBeVisible();
    await expect(request.getByText(/임원 요청/)).toBeVisible();
    expect(server.bodies).toEqual([{ amount: 2700 }]);
    await expect(
      page.getByRole('button', { name: '확인 요청' }),
    ).toBeDisabled();
    await expect(
      request.getByRole('button', { name: '확인 완료' }),
    ).toHaveCount(0);

    await request.getByRole('button', { name: '요청 취소' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: '요청 취소' })
      .click();
    await expect(page.getByRole('region', { name: '정산 필요' })).toBeVisible();
  });

  test('계좌번호만 복사한다', async ({ page }) => {
    await page
      .context()
      .grantPermissions(['clipboard-read', 'clipboard-write']);
    await signInWithGrade(page, 6);
    await mockServerCosts(page);

    await page.goto('/admin/server-costs');
    await page.getByRole('button', { name: '계좌번호 복사' }).click();
    await expect(page.getByText('계좌번호를 복사했어요')).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
      '000-000',
    );
  });

  test('운영진은 확인 완료로 바꾼다', async ({ page }) => {
    await signInWithGrade(page, 3);
    await mockServerCosts(page, { requested: true });

    await page.goto('/admin/server-costs');
    const request = page.getByRole('region', { name: '확인 대기' });
    await request.getByRole('button', { name: '확인 완료' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: '확인 완료' })
      .click();

    await expect(request).toHaveCount(0);
    await expect(page.getByText('2025년 10월까지 정산 완료')).toBeVisible();
    const done = page.getByRole('region', { name: '정산 완료' });
    await done.getByText('91대 · 2개월').click();
    await expect(done.getByText(/운영 확인/)).toBeVisible();
  });

  test('요청이 거절되면 알려 준다', async ({ page }) => {
    await signInWithGrade(page, 5);
    await mockServerCosts(page, { status: 409 });

    await page.goto('/admin/server-costs');
    await page.getByRole('button', { name: '확인 요청' }).click();
    await page
      .getByRole('alertdialog')
      .getByRole('button', { name: '확인 요청' })
      .click();
    await expect(page.getByText(/처리하지 못했어요/)).toBeVisible();
    await expect(page.getByRole('region', { name: '정산 필요' })).toBeVisible();
  });

  for (const [who, grade] of [
    ['임원진이 아닌 회원', 7],
    ['전 회장', 4],
  ] as const) {
    test(`${who}은 볼 수 없다`, async ({ page, api }) => {
      await signInWithGrade(page, grade);
      await page.goto('/club');
      await expect(page.getByRole('region', { name: '기록' })).toBeVisible();
      await expect(page.getByRole('link', { name: /서버 비용/ })).toHaveCount(
        0,
      );

      await page.goto('/admin/server-costs');
      await expect(
        page.getByText('토성(6등급) 이상만 볼 수 있어요.'),
      ).toBeVisible();
      expect(api.count('server-costs')).toBe(0);
    });
  }
});
