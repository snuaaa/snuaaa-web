import { API_ORIGIN } from '../playwright.config';
import { mockEmailVerification, verifyEmail } from './email';
import { expect, setToken, test, VALID_TOKEN } from './fixtures';

const member = {
  user_id: 1,
  user_uuid: 'member-uuid',
  id: 'hong',
  username: '홍길동',
  nickname: '23홍길동',
  email: 'hong@example.com',
  mobile: '010-1234-5678',
  grade: 8,
};

test.beforeEach(async ({ page }) => {
  await setToken(page, VALID_TOKEN);
  await page.route(`${API_ORIGIN}/api/userinfo`, (route) =>
    route.fulfill({ status: 200, json: { userInfo: member } }),
  );
});

test('프로필의 이메일은 바꿀 때만 인증한다', async ({ page }) => {
  const edits: Record<string, unknown>[] = [];
  await page.route(`${API_ORIGIN}/api/user`, (route) => {
    edits.push(route.request().postDataJSON());
    return route.fulfill({ status: 200, json: { success: true } });
  });
  await mockEmailVerification(page, { taken: ['taken@example.com'] });
  const email = page.getByRole('textbox', { name: '이메일', exact: true });
  const send = page.getByRole('button', { name: '인증번호 받기' });
  const save = page.getByRole('button', { name: '저장', exact: true });

  await page.goto('/mypage/profile');
  await expect(email).toHaveValue('hong@example.com');
  await expect(send).toHaveCount(0);
  await save.click();
  await expect(page.getByText('프로필을 저장했어요')).toBeVisible();
  expect(edits).toHaveLength(1);
  expect(edits[0]).not.toHaveProperty('emailToken');

  await email.fill('taken@example.com');
  await save.click();
  await expect(page.getByText('이메일을 인증해 주세요')).toBeVisible();
  await send.click();
  const code = page.getByRole('textbox', { name: '인증번호', exact: true });
  await code.fill('123456');
  await code.press('Enter');
  await expect(
    page.getByText('다른 회원이 쓰고 있는 이메일이에요'),
  ).toBeVisible();

  await email.fill('new@example.com');
  await verifyEmail(page, 'new@example.com');
  expect(edits).toHaveLength(1);
  await save.click();
  await expect.poll(() => edits.length).toBe(2);
  expect(edits[1]).toMatchObject({
    email: 'new@example.com',
    emailToken: 'token-new@example.com',
  });
});

test('저장할 때 이메일 인증이 만료됐으면 다시 인증한다', async ({ page }) => {
  await page.route(`${API_ORIGIN}/api/user`, (route) =>
    route.fulfill({
      status: 400,
      json: {
        success: false,
        error: 'BAD_REQUEST',
        message: 'email is not verified',
        code: 2008,
      },
    }),
  );
  await mockEmailVerification(page);

  await page.goto('/mypage/profile');
  await page
    .getByRole('textbox', { name: '이메일', exact: true })
    .fill('new@example.com');
  await verifyEmail(page, 'new@example.com');
  await page.getByRole('button', { name: '저장', exact: true }).click();

  await expect(page.getByText('이메일 인증이 만료됐어요')).toBeVisible();
  await expect(page.getByText('이메일을 인증했어요')).toHaveCount(0);
});
