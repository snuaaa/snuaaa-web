import { test, expect, setToken, VALID_TOKEN } from './fixtures';
import { mockEmailVerification, verifyEmail } from './email';
import { API_ORIGIN } from '../playwright.config';

test('회원가입은 개인정보 수집·이용 동의를 받아야 보낸다', async ({ page }) => {
  // Signup runs without a token, so answer it here instead of the fixture.
  const signups: Record<string, unknown>[] = [];
  await page.route(`${API_ORIGIN}/api/auth/signup/**`, async (route) => {
    const request = route.request();
    if (request.url().includes('dupcheck')) {
      return route.fulfill({ status: 200, json: { success: true } });
    }
    signups.push(request.postDataJSON());
    return route.fulfill({ status: 200, json: { success: true } });
  });
  await mockEmailVerification(page);

  await page.goto('/auth/signup/member');
  const next = page.getByRole('button', { name: '동의하고 다음' });
  await expect(next).toBeDisabled();
  await page.getByLabel('위 내용에 동의해요').check();
  await next.click();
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
  await verifyEmail(page, 'hong@example.com');
  await page
    .getByRole('textbox', { name: '휴대폰', exact: true })
    .fill('010-1234-5678');
  // 자기소개 and the profile photo come later, from 프로필.
  await expect(page.getByRole('textbox', { name: '자기소개' })).toHaveCount(0);
  expect(signups).toEqual([]);
  await page.getByRole('button', { name: '가입하기' }).click();

  await expect(page.getByText('가입이 끝났어요')).toBeVisible();
  expect(signups).toHaveLength(1);
  expect(signups[0]).toMatchObject({
    agreePrivacy: 'true',
    email: 'hong@example.com',
    emailToken: 'token-hong@example.com',
  });
  expect(signups[0]).not.toHaveProperty('introduction');
});

test('회원가입은 신입생 가입과 기존 회원 가입 중에서 고른다', async ({
  page,
}) => {
  await page.goto('/auth/login');
  await page
    .getByRole('link', { name: '회원가입' })
    .filter({ visible: true })
    .click();
  await expect(page).toHaveURL('/auth/signup');
  await expect(page.getByRole('link', { name: /신입생 가입/ })).toBeVisible();

  await page.getByRole('link', { name: /기존 회원 가입/ }).click();
  await expect(page).toHaveURL('/auth/signup/member');
  await expect(
    page.getByRole('button', { name: '동의하고 다음' }),
  ).toBeVisible();

  await page.getByRole('button', { name: '이전' }).click();
  await expect(page).toHaveURL('/auth/signup');
  await page.getByRole('link', { name: '로그인으로' }).click();
  await expect(page).toHaveURL('/auth/login');
});

for (const path of [
  '/auth/signup',
  '/auth/signup/member',
  '/auth/signup/freshman',
]) {
  test(`로그인한 사용자가 ${path}에 들어오면 메인으로 보낸다`, async ({
    page,
  }) => {
    await setToken(page, VALID_TOKEN);
    await page.goto(path);

    await expect(page).toHaveURL('/');
    await expect(page.getByLabel('내 메뉴')).toBeVisible();
  });
}

test('세션 확인이 실패해도 회원가입 페이지는 열린다', async ({ page, api }) => {
  api.checkStatus = 500;
  await setToken(page, VALID_TOKEN);
  await page.goto('/auth/signup');

  await expect(page.getByRole('link', { name: /신입생 가입/ })).toBeVisible();
});

test('이메일을 인증해야 가입할 수 있고, 이메일을 바꾸면 다시 인증한다', async ({
  page,
}) => {
  const signups: unknown[] = [];
  await page.route(`${API_ORIGIN}/api/auth/signup/**`, async (route) => {
    if (!route.request().url().includes('dupcheck')) {
      signups.push(route.request().postDataJSON());
    }
    return route.fulfill({ status: 200, json: { success: true } });
  });
  await mockEmailVerification(page, { taken: ['taken@example.com'] });
  const textbox = (name: string) =>
    page.getByRole('textbox', { name, exact: true });

  await page.goto('/auth/signup/member');
  await page.getByLabel('위 내용에 동의해요').check();
  await page.getByRole('button', { name: '동의하고 다음' }).click();
  await textbox('아이디').fill('newbie');
  await textbox('비밀번호').fill('secret1234');
  await textbox('비밀번호 확인').fill('secret1234');
  await page.getByRole('button', { name: '다음' }).click();
  await textbox('이름').fill('홍길동');
  await textbox('휴대폰').fill('010-1234-5678');

  const send = page.getByRole('button', { name: '인증번호 받기' });
  await expect(send).toBeDisabled();
  await textbox('이메일').fill('taken@example.com');
  await page.getByRole('button', { name: '가입하기' }).click();
  await expect(page.getByText('이메일을 인증해 주세요')).toBeVisible();

  await send.click();
  await expect(
    page.getByRole('button', { name: /인증번호 다시 받기 \(\d+초\)/ }),
  ).toBeDisabled();
  await textbox('인증번호').fill('000000');
  await page.getByRole('button', { name: '인증하기' }).click();
  await expect(page.getByText('인증번호가 맞지 않아요')).toBeVisible();
  await textbox('인증번호').fill('123456');
  await page.getByRole('button', { name: '인증하기' }).click();
  await expect(page.getByText('이미 가입한 이메일이에요')).toBeVisible();

  await textbox('이메일').fill('hong@example.com');
  await verifyEmail(page, 'hong@example.com');
  await textbox('이메일').fill('hong2@example.com');
  await expect(page.getByText('이메일을 인증했어요')).toHaveCount(0);
  await page.getByRole('button', { name: '가입하기' }).click();
  await expect(page.getByText('이메일을 인증해 주세요')).toBeVisible();
  expect(signups).toEqual([]);
});
