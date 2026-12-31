import { describe, expect, it } from 'vitest';
import { SendEmailCommand } from '@aws-sdk/client-ses';
import { sesMock } from './helpers/aws';
import { api } from './helpers/request';
import {
  bearer,
  createOfficerGeneration,
  createServerCost,
  createSettlement,
  createUser,
} from './helpers/factories';

import { invoice, mockInvoices, syncServerCosts } from './helpers/invoices';

type User = Awaited<ReturnType<typeof createUser>>;

const BASE = '/api/server-costs';

const getCosts = (user: User) =>
  api().get(BASE).set('Authorization', bearer(user));
const request = (user: User, amount: number) =>
  api()
    .post(`${BASE}/settlements`)
    .set('Authorization', bearer(user))
    .send({ amount });
const confirm = (user: User, id: number) =>
  api()
    .post(`${BASE}/settlements/${id}/confirm`)
    .set('Authorization', bearer(user));
const cancel = (user: User, id: number) =>
  api().delete(`${BASE}/settlements/${id}`).set('Authorization', bearer(user));

describe('GET /api/server-costs', () => {
  it('lists the costs and settlements, newest first', async () => {
    const officer = await createUser({ grade: 6, username: '임원' });
    const old = await createSettlement({
      generation: 90,
      confirmed_at: new Date(),
    });
    const pending = await createSettlement({
      generation: 91,
      requested_by: officer.user_id,
    });
    await createServerCost('2025-01', 1000, { settlement_id: old.id });
    await createServerCost('2025-03', 3000, { note: '요금 인상' });
    await createServerCost('2025-02', 2000, { settlement_id: pending.id });

    const response = await getCosts(officer);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      costs: [
        {
          month: '2025-03',
          amount: 3000,
          note: '요금 인상',
          settlement_id: null,
        },
        {
          month: '2025-02',
          amount: 2000,
          note: null,
          settlement_id: pending.id,
        },
        { month: '2025-01', amount: 1000, note: null, settlement_id: old.id },
      ],
      settlements: [
        {
          id: pending.id,
          generation: 91,
          requested_by: { user_uuid: officer.user_uuid, username: '임원' },
          requested_at: expect.any(String),
          confirmed_by: null,
          confirmed_at: null,
        },
        {
          id: old.id,
          generation: 90,
          requested_by: null,
          requested_at: expect.any(String),
          confirmed_by: null,
          confirmed_at: expect.any(String),
        },
      ],
      account: '테스트은행 000-000',
    });
  });

  it('is open to grade 1-6 except 전 회장 (4)', async () => {
    const statuses: Record<number, number> = {};
    for (const grade of [1, 3, 4, 5, 6, 7, 8, 10]) {
      statuses[grade] = (await getCosts(await createUser({ grade }))).status;
    }
    expect(statuses).toEqual({
      1: 200,
      3: 200,
      4: 403,
      5: 200,
      6: 200,
      7: 403,
      8: 403,
      10: 403,
    });
  });

  it('checks the grade in the DB, not the one in the token', async () => {
    const user = await createUser({ grade: 8 });
    expect((await getCosts({ ...user, grade: 1 })).status).toBe(403);
  });
});

describe('the monthly sync with the AWS bill', () => {
  const months = async () => {
    const { costs } = (await getCosts(await createUser({ grade: 6 }))).body;
    return costs.map(({ month, amount }: { month: string; amount: number }) => [
      month,
      amount,
    ]);
  };

  it('adds last month first, then nothing twice', async () => {
    mockInvoices({ '2026-11': [invoice('14000.4')] });

    expect(
      (await syncServerCosts(new Date('2026-12-03T00:00:00Z'))).saved,
    ).toEqual(['2026-11']);
    expect(
      (await syncServerCosts(new Date('2026-12-04T00:00:00Z'))).saved,
    ).toEqual([]);
    expect(await months()).toEqual([['2026-11', 14000]]);
  });

  it('fills every missing month since 2021-12', async () => {
    const { id } = await createSettlement({ generation: 90 });
    await createServerCost('2026-10', 1000, { settlement_id: id });
    mockInvoices({
      '2021-11': [invoice('100')],
      '2021-12': [invoice('200')],
      '2026-10': [invoice('9999')],
      '2026-12': [invoice('1200')],
    });

    await syncServerCosts(new Date('2027-01-05T00:00:00Z'));

    expect(await months()).toEqual([
      ['2026-12', 1200],
      ['2026-10', 1000],
      ['2021-12', 200],
    ]);
  });

  it('corrects an unsettled month when AWS bills more later', async () => {
    mockInvoices({ '2026-11': [invoice('1000')] });
    await syncServerCosts(new Date('2026-12-03T00:00:00Z'));
    mockInvoices({ '2026-11': [invoice('1000'), invoice('200')] });
    expect(
      (await syncServerCosts(new Date('2026-12-04T00:00:00Z'))).saved,
    ).toEqual(['2026-11']);
    expect(await months()).toEqual([['2026-11', 1200]]);
  });

  it('stops when AWS throttles it, and goes on with the missing months', async () => {
    const bills = {
      '2026-09': [invoice('900')],
      '2026-10': [invoice('1000')],
      '2026-11': [invoice('1100')],
    };
    const now = new Date('2026-12-05T00:00:00Z');
    const first = mockInvoices(bills, 2);
    expect(await syncServerCosts(now)).toEqual({
      saved: ['2026-11', '2026-10'],
      throttled: true,
    });
    expect(first).toEqual(['2026-11', '2026-10', '2026-09']);

    const second = mockInvoices(bills, 1);
    expect(await syncServerCosts(now)).toEqual({
      saved: ['2026-09'],
      throttled: true,
    });
    expect(second[0]).toBe('2026-09');
  });

  it('reads only the latest unsettled months again', async () => {
    const { id } = await createSettlement({ generation: 90 });
    await createServerCost('2026-11', 1);
    await createServerCost('2026-10', 1, { settlement_id: id });
    await createServerCost('2026-09', 1);
    await createServerCost('2026-08', 1);
    const asked = mockInvoices({});
    await syncServerCosts(new Date('2026-12-05T00:00:00Z'));
    expect(asked).not.toContain('2026-10');
    expect(asked).not.toContain('2026-08');
    expect(asked.slice(-2)).toEqual(['2026-11', '2026-09']);
  });

  it('waits for a bill that is not issued yet', async () => {
    mockInvoices({});
    expect(
      (await syncServerCosts(new Date('2026-12-01T00:00:00Z'))).saved,
    ).toEqual([]);
    expect(await months()).toEqual([]);
  });

  it('adds up invoices, leaving out receipts and tax copies', async () => {
    mockInvoices({
      '2026-11': [
        invoice('10000'),
        invoice('500'),
        invoice('10000', { CommercialInvoiceId: 'original' }),
        invoice('10500', { InvoiceType: 'PAYMENT_RECEIPT' }),
      ],
    });
    await syncServerCosts(new Date('2026-12-05T00:00:00Z'));
    expect(await months()).toEqual([['2026-11', 10500]]);
  });

  it('skips a bill that is not in won, and goes on to the next month', async () => {
    await createServerCost('2026-09', 900);
    mockInvoices({
      '2026-10': [invoice('9.5', {}, 'USD')],
      '2026-11': [invoice('1100')],
    });
    await syncServerCosts(new Date('2026-12-05T00:00:00Z'));
    expect(await months()).toEqual([
      ['2026-11', 1100],
      ['2026-09', 900],
    ]);
  });
});

describe('settlements', () => {
  it('goes from 확인 요청 to 확인 완료', async () => {
    const officer = await createUser({ grade: 6 });
    const manager = await createUser({ grade: 3, username: '운영진' });
    await createOfficerGeneration(91);
    await createOfficerGeneration(92);
    await createServerCost('2025-01', 1000);
    await createServerCost('2025-02', 2000);

    const requested = await request(officer, 3000);
    expect(requested.status).toBe(200);
    const { id } = requested.body;

    // A cost added later is not part of it.
    await createServerCost('2025-03', 500);
    expect((await confirm(officer, id)).status).toBe(403);
    expect((await confirm(manager, id)).status).toBe(200);

    const { costs, settlements } = (await getCosts(officer)).body;
    expect(
      costs.map((cost: { settlement_id: number | null }) => cost.settlement_id),
    ).toEqual([null, id, id]);
    expect(settlements).toMatchObject([
      {
        id,
        generation: 92,
        requested_by: { user_uuid: officer.user_uuid },
        confirmed_by: { username: '운영진' },
        confirmed_at: expect.any(String),
      },
    ]);
  });

  it('mails the club about a request', async () => {
    const officer = await createUser({ grade: 6, username: '임원' });
    await createOfficerGeneration(92);
    await createServerCost('2025-02', 2000);
    await createServerCost('2025-01', 1000);

    await request(officer, 900);
    expect(sesMock.commandCalls(SendEmailCommand)).toHaveLength(0);
    await request(officer, 3000);

    const [mail, ...others] = sesMock.commandCalls(SendEmailCommand);
    expect(others).toEqual([]);
    const { Destination, Message } = mail.args[0].input;
    expect(Destination?.ToAddresses).toEqual(['snuaaa@gmail.com']);
    expect(Message?.Subject?.Data).toBe(
      '[SNUAAA] 서버 비용 3,000원 입금 확인 요청',
    );
    const text = Message?.Body?.Text?.Data;
    expect(text).toContain('임원 님이');
    expect(text).toContain('기간: 2025-01 ~ 2025-02 (2개월)');
    expect(text).toContain('정산 회기: 92대');
  });

  it('keeps the request when the mail fails', async () => {
    sesMock.on(SendEmailCommand).rejects(new Error('SES is down'));
    const officer = await createUser({ grade: 6 });
    await createServerCost('2025-01', 1000);

    expect((await request(officer, 1000)).status).toBe(200);
    expect((await getCosts(officer)).body.settlements).toHaveLength(1);
  });

  it('refuses a request whose total is not the unsettled one', async () => {
    const officer = await createUser({ grade: 6 });
    expect((await request(officer, 0)).status).toBe(409);

    await createServerCost('2025-01', 1000);
    expect((await request(officer, 900)).status).toBe(409);
    expect((await getCosts(officer)).body.settlements).toEqual([]);
  });

  it('settles a cost once when two requests come together', async () => {
    const officer = await createUser({ grade: 6 });
    await createServerCost('2025-01', 1000);

    const responses = await Promise.all([
      request(officer, 1000),
      request(officer, 1000),
    ]);

    expect(responses.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect((await getCosts(officer)).body.settlements).toHaveLength(1);
  });

  it('is closed to members who may not see the costs', async () => {
    const member = await createUser({ grade: 7 });
    await createServerCost('2025-01', 1000);
    expect((await request(member, 1000)).status).toBe(403);
  });

  it('lets the requester or 운영진 cancel a request', async () => {
    const officer = await createUser({ grade: 6 });
    const other = await createUser({ grade: 5 });
    const manager = await createUser({ grade: 3 });
    await createServerCost('2025-01', 1000);

    for (const canceler of [officer, manager]) {
      const { id } = (await request(officer, 1000)).body;
      expect((await cancel(other, id)).status).toBe(403);
      expect((await cancel(canceler, id)).status).toBe(200);
      const { costs, settlements } = (await getCosts(officer)).body;
      expect(costs[0].settlement_id).toBeNull();
      expect(settlements).toEqual([]);
    }
  });

  it('keeps a confirmed settlement', async () => {
    const manager = await createUser({ grade: 3 });
    const { id } = await createSettlement({ confirmed_at: new Date() });

    expect((await confirm(manager, id)).status).toBe(409);
    expect((await cancel(manager, id)).status).toBe(409);
    expect((await confirm(manager, id + 1)).status).toBe(404);
  });
});
