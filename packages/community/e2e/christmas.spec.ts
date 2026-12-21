import { test, expect, setToken, VALID_TOKEN } from './fixtures';

/** 크리스마스 테마 shows until the end of 12/25 in Korea time. */
const DURING = new Date('2026-12-22T09:00:00+09:00');
const LAST_MINUTE = new Date('2026-12-25T23:59:00+09:00');
const AFTER = new Date('2026-12-26T00:00:00+09:00');

test.describe('크리스마스 테마', () => {
  test.beforeEach(async ({ page }) => {
    await setToken(page, VALID_TOKEN);
  });

  test('기간 중에는 눈, 전구, 트리, 산타 모자를 보여 주고 눈은 끌 수 있다', async ({
    page,
  }) => {
    await page.clock.setFixedTime(DURING);
    await page.goto('/');

    await expect(page.getByTestId('santa-hat').first()).toBeAttached();
    await expect(page.getByTestId('starry-snow')).toBeAttached();
    await expect(page.getByTestId('christmas-lights').first()).toBeAttached();
    await expect(page.getByTestId('christmas-horizon').first()).toBeAttached();

    const toggle = page.getByRole('button', { name: '눈 내리기' });
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    await toggle.click();
    await expect(page.getByTestId('starry-snow')).toHaveCount(0);

    // The choice is remembered.
    await page.reload();
    await expect(page.getByTestId('santa-hat').first()).toBeAttached();
    await expect(page.getByTestId('starry-snow')).toHaveCount(0);
  });

  test('크리스마스 당일 끝까지 보인다', async ({ page }) => {
    await page.clock.setFixedTime(LAST_MINUTE);
    await page.goto('/');
    await expect(page.getByTestId('santa-hat').first()).toBeAttached();
    await expect(page.getByTestId('starry-snow')).toBeAttached();
  });

  test('12/26부터는 아무것도 보이지 않는다', async ({ page }) => {
    await page.clock.setFixedTime(AFTER);
    await page.goto('/');
    await expect(page.getByLabel('내 메뉴')).toBeVisible();
    await expect(page.getByTestId('santa-hat')).toHaveCount(0);
    await expect(page.getByTestId('starry-snow')).toHaveCount(0);
    await expect(page.getByTestId('christmas-lights')).toHaveCount(0);
    await expect(page.getByTestId('christmas-horizon')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '눈 내리기' })).toHaveCount(
      0,
    );
  });

  test('움직임 줄이기를 켠 사람에게는 눈이 내리지 않는다', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.clock.setFixedTime(DURING);
    await page.goto('/');
    await expect(page.getByTestId('santa-hat').first()).toBeAttached();
    await expect(page.getByTestId('starry-snow')).toHaveCount(0);
  });

  test('관측 모드에서는 눈이 내리지 않는다', async ({ page }) => {
    await page.clock.setFixedTime(DURING);
    await page.goto('/');
    await expect(page.getByTestId('starry-snow')).toBeAttached();
    await page.getByRole('button', { name: '관측 모드' }).click();
    await expect(page.getByTestId('starry-snow')).toHaveCount(0);
  });
});
