import { afterEach, describe, expect, it } from 'vitest';
import { api } from './helpers/request';
import { bearer, createUser } from './helpers/factories';
import { mockSheet } from './helpers/sheet';

// Laid out like the club's sheet, with made-up values.
const SHEET = [
  ',,정산회기,비고,정산필요 금액,계좌번호,연락처,',
  '21.12.,"₩1,000",85대,,"₩2,500",테스트은행 000-000,010-0000-0000,연락 주세요',
  '22.1.,₩900,85대,"예시 비고 (A, B), ""확인""",,,,',
  '25년 10월,"₩1,500",91대,,,,,',
  '25년 11월,,,,,,,',
  ',,,,,,,',
].join('\r\n');

async function getCosts(grade: number) {
  const user = await createUser({ grade });
  return api().get('/api/server-costs').set('Authorization', bearer(user));
}

const sheetId = process.env.SERVER_COST_SHEET_ID;
afterEach(() => {
  process.env.SERVER_COST_SHEET_ID = sheetId;
});

describe('GET /api/server-costs', () => {
  it('reads the sheet, newest month first, without the contact number', async () => {
    const fetchMock = mockSheet(SHEET);

    const response = await getCosts(3);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      costs: [
        { month: '2025-10', amount: 1500, generation: '91대', note: null },
        {
          month: '2022-01',
          amount: 900,
          generation: '85대',
          note: '예시 비고 (A, B), "확인"',
        },
        { month: '2021-12', amount: 1000, generation: '85대', note: null },
      ],
      settlement: { amount_due: 2500, account: '테스트은행 000-000' },
      unreadable_rows: [],
      sheet_url: 'https://docs.google.com/spreadsheets/d/test-sheet/edit',
    });
    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://docs.google.com/spreadsheets/d/test-sheet/export?format=csv&gid=0',
    );
  });

  it('reports the rows it cannot read', async () => {
    mockSheet(`${SHEET}\r\n25년 13월,₩100,,,,,,\r\n25년 12월,미정,,,,,,`);

    const response = await getCosts(1);

    expect(response.body.costs).toHaveLength(3);
    expect(response.body.unreadable_rows).toEqual([7, 8]);
  });

  it.each([4, 5, 6, 8, 10])('is closed to grade %i', async (grade) => {
    const fetchMock = mockSheet(SHEET);

    const response = await getCosts(grade);

    expect(response.status).toBe(403);
    expect(response.body.code).toBe(4001);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('checks the grade in the DB, not the one in the token', async () => {
    mockSheet(SHEET);
    const user = await createUser({ grade: 8 });

    const response = await api()
      .get('/api/server-costs')
      .set('Authorization', bearer({ ...user, grade: 1 }));

    expect(response.status).toBe(403);
  });

  it('answers 503 when no sheet is set', async () => {
    process.env.SERVER_COST_SHEET_ID = '';

    const response = await getCosts(3);

    expect(response.status).toBe(503);
    expect(response.body.error).toBe('SERVICE_UNAVAILABLE');
  });

  it.each([
    ['is not shared (a sign-in page)', '<html>', { type: 'text/html' }],
    ['is gone', '', { status: 404 }],
    ['has other columns', 'a,b\r\n1,2', {}],
  ])('answers 500 when the sheet %s', async (_, body, options) => {
    mockSheet(body, options);

    expect((await getCosts(3)).status).toBe(500);
  });
});
