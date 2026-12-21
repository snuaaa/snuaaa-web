import { test, expect, setToken, VALID_TOKEN } from './fixtures';
import { API_ORIGIN } from '../playwright.config';

test.describe('첫 부팅 화면', () => {
  test('첫 화면이 그려지면 일식 화면을 걷어 낸다', async ({ page }) => {
    await setToken(page, VALID_TOKEN);
    await page.goto('/');
    await expect(page.locator('#boot-splash')).toHaveCount(0);
  });

  test('세션 확인이 늦으면 일식을 보여 주다가 걷어 낸다', async ({ page }) => {
    await setToken(page, VALID_TOKEN);
    await page.route(`${API_ORIGIN}/api/auth/check**`, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      await route.fallback();
    });
    await page.goto('/');
    const splash = page.locator('#boot-splash');
    await expect(splash).toHaveCSS('opacity', '1');
    await expect(splash).toHaveCount(0, { timeout: 5000 });
  });
});
