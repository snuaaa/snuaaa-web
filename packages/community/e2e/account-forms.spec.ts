import type { Page } from '@playwright/test';
import { API_ORIGIN } from '../playwright.config';
import { expect, setToken, test, VALID_TOKEN } from './fixtures';

const user = {
  user_uuid: 'member-uuid',
  id: 'member',
  username: '홍길동',
  nickname: '24홍길동',
  grade: 7,
  email: 'hong@snu.ac.kr',
  mobile: '01012345678',
  aaa_no: '24AAA-012',
  col_no: '24',
  major: '물리천문학부',
  introduction: '안녕하세요',
  profile_url: '',
  profile_path: '/old/profile.jpg',
};

const field = (page: Page, name: string) =>
  page.getByRole('textbox', { name, exact: true });

/** Records the bodies sent to `method path`, answered by `answer`. */
async function record(
  page: Page,
  method: string,
  path: string,
  answer: (body: Record<string, string>) => { status: number; json: unknown },
) {
  const bodies: Record<string, string>[] = [];
  await page.route(`${API_ORIGIN}/api${path}`, (route) => {
    if (route.request().method() !== method) return route.fallback();
    const body = route.request().postDataJSON();
    bodies.push(body);
    return route.fulfill(answer(body));
  });
  return bodies;
}

test.beforeEach(async ({ page }) => {
  await setToken(page, VALID_TOKEN);
});

test.describe('비밀번호 변경', () => {
  const current = (page: Page) => page.getByLabel('현재 비밀번호');
  const next = (page: Page) => page.getByLabel('새 비밀번호', { exact: true });
  const confirm = (page: Page) => page.getByLabel('새 비밀번호 확인');
  const button = (page: Page) =>
    page.getByRole('button', { name: '비밀번호 바꾸기' });

  test('제출한 뒤에만 오류를 보여 주고, 고치면 바로 지운다', async ({
    page,
  }) => {
    const bodies = await record(page, 'PATCH', '/userinfo/password', () => ({
      status: 200,
      json: { success: true },
    }));
    await page.goto('/mypage/password');

    await next(page).fill('short');
    await next(page).blur();
    await expect(next(page)).not.toHaveAttribute('aria-invalid', 'true');

    await button(page).click();
    await expect(
      page.getByText('현재 비밀번호를 입력해 주세요.'),
    ).toBeVisible();
    await expect(page.getByText('새 비밀번호와 같지 않아요.')).toBeVisible();
    await expect(next(page)).toHaveAttribute('aria-invalid', 'true');
    await expect(button(page)).toBeDisabled();

    await current(page).fill('old-pass1');
    await expect(page.getByText('현재 비밀번호를 입력해 주세요.')).toBeHidden();
    await confirm(page).fill('new-pass1');
    // Changing the new password checks its confirmation again.
    await next(page).fill('new-pass1');
    await expect(page.getByText('새 비밀번호와 같지 않아요.')).toBeHidden();
    await button(page).click();

    await expect(page.getByText('비밀번호를 바꿨어요')).toBeVisible();
    await expect(current(page)).toHaveValue('');
    await expect(button(page)).toBeEnabled();
    await expect(current(page)).not.toHaveAttribute('aria-invalid', 'true');
    expect(bodies).toEqual([
      {
        password: 'old-pass1',
        newPassword: 'new-pass1',
        newPasswordCf: 'new-pass1',
      },
    ]);
  });

  test('서버가 거절하면 그 칸에 오류를 보여 주고 다시 낼 수 있다', async ({
    page,
  }) => {
    const bodies = await record(page, 'PATCH', '/userinfo/password', (body) =>
      body.password === 'right-pass1'
        ? { status: 200, json: { success: true } }
        : { status: 400, json: { success: false, code: 1011 } },
    );
    await page.goto('/mypage/password');
    await current(page).fill('wrong-pass1');
    await next(page).fill('new-pass1');
    await confirm(page).fill('new-pass1');
    await button(page).click();

    const refused = page.getByText('현재 비밀번호가 맞지 않아요.');
    await expect(refused).toBeVisible();
    await current(page).fill('right-pass1');
    await expect(refused).toBeHidden();
    await button(page).click();
    await expect(page.getByText('비밀번호를 바꿨어요')).toBeVisible();
    expect(bodies).toHaveLength(2);
  });

  test('다른 실패는 안내하고 그대로 다시 낼 수 있다', async ({ page }) => {
    let status = 500;
    await record(page, 'PATCH', '/userinfo/password', () => ({
      status,
      json: { success: status === 200 },
    }));
    await page.goto('/mypage/password');
    await current(page).fill('old-pass1');
    await next(page).fill('new-pass1');
    await confirm(page).fill('new-pass1');
    await button(page).click();
    await expect(page.getByText('비밀번호를 바꾸지 못했어요.')).toBeVisible();

    status = 200;
    await button(page).click();
    await expect(page.getByText('비밀번호를 바꿨어요')).toBeVisible();
    await expect(page.getByText('비밀번호를 바꾸지 못했어요.')).toBeHidden();
  });
});

test.describe('프로필', () => {
  const save = (page: Page) =>
    page.getByRole('button', { name: '저장' }).filter({ visible: true });

  test.beforeEach(async ({ page }) => {
    await page.route(`${API_ORIGIN}/api/userinfo`, (route) =>
      route.fulfill({ status: 200, json: { userInfo: user } }),
    );
  });

  test('회원가입과 같은 규칙으로 확인하고, 고친 값을 저장한다', async ({
    page,
  }) => {
    const bodies = await record(page, 'PATCH', '/user', () => ({
      status: 200,
      json: { success: true },
    }));
    await page.goto('/mypage/profile');
    await expect(field(page, '이름')).toHaveValue('홍길동');

    await field(page, '이름').fill('홍');
    await field(page, '동아리번호').fill('24AAA-012-3');
    await save(page).click();
    await expect(field(page, '이름')).toHaveAttribute('aria-invalid', 'true');
    await expect(field(page, '동아리번호')).toHaveAttribute(
      'aria-invalid',
      'true',
    );
    // Saved without hyphens at signup; 프로필 puts them in.
    await expect(field(page, '휴대폰')).toHaveValue('010-1234-5678');
    await expect(field(page, '휴대폰')).not.toHaveAttribute(
      'aria-invalid',
      'true',
    );
    await expect(save(page)).toBeDisabled();
    expect(bodies).toHaveLength(0);

    await field(page, '이름').fill('홍길순');
    await field(page, '동아리번호').fill('');
    await page.getByLabel('자기소개').fill('반갑습니다');
    await save(page).click();
    await expect(page.getByText('프로필을 저장했어요')).toBeVisible();
    expect(bodies).toEqual([
      {
        username: '홍길순',
        email: 'hong@snu.ac.kr',
        mobile: '010-1234-5678',
        aaa_no: '',
        col_no: '24',
        major: '물리천문학부',
        introduction: '반갑습니다',
        profile_url: '',
        profile_path: '/old/profile.jpg',
      },
    ]);
    await expect(field(page, '이름')).toHaveValue('홍길순');
  });

  test('휴대폰 번호에 하이픈을 넣어 주고, 중간을 고쳐도 커서가 튀지 않는다', async ({
    page,
  }) => {
    await page.goto('/mypage/profile');
    const mobile = field(page, '휴대폰');
    await mobile.fill('');
    await mobile.pressSequentially('010');
    await expect(mobile).toHaveValue('010');
    await mobile.pressSequentially('12345');
    await expect(mobile).toHaveValue('010-1234-5');
    await mobile.pressSequentially('678');
    await expect(mobile).toHaveValue('010-1234-5678');

    // Backspace from the end goes through the hyphens.
    for (let i = 0; i < 5; i += 1) await mobile.press('Backspace');
    await expect(mobile).toHaveValue('010-123');
    await mobile.pressSequentially('45678');
    await expect(mobile).toHaveValue('010-1234-5678');

    // Replace the first middle digit, starting right after the hyphen.
    await mobile.press('Home');
    for (let i = 0; i < 5; i += 1) await mobile.press('ArrowRight');
    await mobile.press('Backspace');
    await expect(mobile).toHaveValue('010-2345-678');
    await mobile.pressSequentially('9');
    await expect(mobile).toHaveValue('010-9234-5678');

    // Pasted without hyphens, and an older seven-digit number.
    await mobile.fill('01098765432');
    await expect(mobile).toHaveValue('010-9876-5432');
    await mobile.fill('0111234567');
    await expect(mobile).toHaveValue('011-123-4567');
  });

  test('다른 회원의 이메일이면 알려 주고, 바꿔서 저장할 수 있다', async ({
    page,
  }) => {
    await record(page, 'PATCH', '/user', (body) =>
      body.email === 'taken@snu.ac.kr'
        ? { status: 409, json: { success: false, code: 2004 } }
        : { status: 200, json: { success: true } },
    );
    await page.goto('/mypage/profile');
    await field(page, '휴대폰').fill('010-1234-5678');
    await field(page, '이메일').fill('taken@snu.ac.kr');
    await save(page).click();
    const alert = page.getByText('다른 회원이 쓰고 있는 이메일이에요.');
    await expect(alert).toBeVisible();

    await field(page, '이메일').fill('mine@snu.ac.kr');
    await save(page).click();
    await expect(page.getByText('프로필을 저장했어요')).toBeVisible();
    await expect(alert).toBeHidden();
  });

  test('바꾼 사진이 함께 저장된다', async ({ page }) => {
    await page.route(`${API_ORIGIN}/api/upload/image**`, (route) =>
      route.fulfill({
        status: 200,
        json: { result: 'success', imgUrl: 'https://img.test/new.jpg' },
      }),
    );
    const bodies = await record(page, 'PATCH', '/user', () => ({
      status: 200,
      json: { success: true },
    }));
    await page.goto('/mypage/profile');
    await field(page, '휴대폰').fill('010-1234-5678');
    const uploaded = page.waitForResponse(/upload\/image/);
    await page.locator('#profile-photo').setInputFiles({
      name: 'me.png',
      mimeType: 'image/png',
      buffer: Buffer.from('png'),
    });
    await uploaded;
    await save(page).click();
    await expect(page.getByText('프로필을 저장했어요')).toBeVisible();
    expect(bodies[0].profile_url).toBe('https://img.test/new.jpg');
  });
});
