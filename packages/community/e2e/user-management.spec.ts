import type { Page } from '@playwright/test';
import { test, expect, setToken, VALID_TOKEN } from './fixtures';
import { API_ORIGIN } from '../playwright.config';

const members = [
  { id: 'newbie', nickname: '26김신입', aaa_no: '26AAA-001', grade: 8 },
  { id: 'regular', nickname: '24이정회', aaa_no: '24AAA-012', grade: 7 },
  { id: 'guest', nickname: '박손님', aaa_no: null, grade: 9 },
].map((member) => ({ ...member, user_uuid: `${member.id}-uuid`, level: 1 }));

/** Answers the list by the filters, and records each call's query. */
async function mockList(page: Page) {
  const queries: URLSearchParams[] = [];
  await page.route(`${API_ORIGIN}/api/user/list**`, (route) => {
    const query = new URL(route.request().url()).searchParams;
    queries.push(query);
    const users = members.filter(
      ({ nickname, grade, aaa_no }) =>
        nickname.includes(query.get('q') ?? '') &&
        (!query.has('grade') || grade === Number(query.get('grade'))) &&
        (!query.has('generation') ||
          aaa_no?.startsWith(query.get('generation')!)) &&
        (!query.has('hasAaaNo') ||
          String(Boolean(aaa_no)) === query.get('hasAaaNo')),
    );
    // Enough members for a second page.
    const count = ['q', 'grade', 'generation', 'hasAaaNo'].some((key) =>
      query.has(key),
    )
      ? users.length
      : 40;
    return route.fulfill({ json: { success: true, users, count } });
  });
  return queries;
}

test.describe('회원 관리', () => {
  let queries: URLSearchParams[];
  test.beforeEach(async ({ page }) => {
    await setToken(page, VALID_TOKEN);
    queries = await mockList(page);
  });

  const rows = (page: Page) =>
    page.getByRole('table', { name: '회원 목록' }).getByRole('link');

  test('검색어를 입력하면 첫 쪽부터 찾고, 정렬해도 검색이 남는다', async ({
    page,
  }) => {
    await page.goto('/admin/user?page=2');
    await expect(rows(page)).toHaveCount(3);

    const box = page.getByRole('searchbox', { name: '회원 검색' });
    await box.pressSequentially('신입');
    await expect(rows(page)).toHaveText(['26김신입']);
    await expect(page.getByText('검색 결과 1명 ·')).toBeVisible();
    expect(queries.at(-1)?.get('offset')).toBe('0');

    await page.getByRole('columnheader', { name: '닉네임' }).click();
    await expect.poll(() => queries.at(-1)?.get('sort')).toBe('nickname');
    expect(queries.at(-1)?.get('q')).toBe('신입');
    await expect(box).toHaveValue('신입');
  });

  test('등급과 가입번호로 거르고 초기화한다', async ({ page }) => {
    await page.goto('/admin/user');
    const grade = page.getByRole('combobox', { name: '등급' });
    const clubNumber = page.getByRole('combobox', { name: '가입번호' });

    await clubNumber.selectOption('가입번호 없음');
    await expect(rows(page)).toHaveText(['박손님']);
    await clubNumber.selectOption('26AAA');
    await expect(rows(page)).toHaveText(['26김신입']);

    await grade.selectOption('천왕성 7');
    await expect(
      page.getByRole('table').getByText('조건에 맞는 회원이 없어요.'),
    ).toBeVisible();

    // The filters are in the URL, so a reload keeps them.
    await page.reload();
    await expect(grade).toHaveValue('7');
    await expect(clubNumber).toHaveValue('26AAA');

    await page.getByRole('button', { name: '초기화' }).click();
    await expect(rows(page)).toHaveCount(3);
    await expect(grade).toHaveValue('');
  });

  test('숫자만 검색해도 주소로 다시 열 수 있다', async ({ page }) => {
    await page.goto('/admin/user');
    const box = page.getByRole('searchbox', { name: '회원 검색' });
    await box.fill('24');
    await expect(rows(page)).toHaveText(['24이정회']);
    await page.reload();
    await expect(box).toHaveValue('24');
    await expect(rows(page)).toHaveText(['24이정회']);
  });
});
