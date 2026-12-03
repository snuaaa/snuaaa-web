import { test, expect } from './fixtures';
import { API_ORIGIN } from '../playwright.config';

test('회원가입은 개인정보 수집·이용 동의를 받아야 보낸다', async ({ page }) => {
  // Signup runs without a token, so answer it here instead of the fixture.
  const signups: string[] = [];
  await page.route(`${API_ORIGIN}/api/auth/signup/**`, async (route) => {
    const request = route.request();
    if (request.url().includes('dupcheck')) {
      return route.fulfill({ status: 200, json: { success: true } });
    }
    signups.push(request.postDataBuffer()?.toString('utf8') ?? '');
    return route.fulfill({ status: 200, json: { success: true } });
  });

  await page.goto('/auth/signup');
  await page.getByRole('button', { name: '확인했어요' }).click();
  await page
    .getByRole('textbox', { name: '아이디', exact: true })
    .fill('newbie');
  await page
    .getByRole('textbox', { name: '비밀번호', exact: true })
    .fill('secret1234');
  await page
    .getByRole('textbox', { name: '비밀번호 확인', exact: true })
    .fill('secret1234');
  await page.getByRole('button', { name: '다음' }).click();

  await page.getByRole('textbox', { name: '이름', exact: true }).fill('홍길동');
  await page
    .getByRole('textbox', { name: '이메일', exact: true })
    .fill('hong@example.com');
  await page
    .getByRole('textbox', { name: '휴대폰', exact: true })
    .fill('010-1234-5678');
  await page.getByRole('button', { name: '가입하기' }).click();

  await expect(
    page.getByText('개인정보 수집·이용에 동의해야 가입할 수 있어요'),
  ).toBeVisible();
  expect(signups).toEqual([]);

  await page.getByLabel('위 내용에 동의해요').check();
  await page.getByRole('button', { name: '가입하기' }).click();

  await expect(page.getByText('가입을 환영해요!')).toBeVisible();
  expect(signups).toHaveLength(1);
  expect(signups[0]).toMatch(/name="agreePrivacy"\r\n\r\ntrue\r\n/);
});
