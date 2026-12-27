import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { z } from 'zod';
import { requireAuth, type AuthEnvironment } from '../auth';
import { validationHook } from '../errors';
import {
  cancelSettlement,
  confirmSettlement,
  requestSettlement,
  retrieveServerCosts,
} from '../../services/serverCost.service';

const settlementBody = z.object({
  /** The unsettled total the member saw and paid. */
  amount: z.number().int().min(0),
});

const settlementParam = z.object({
  id: z.coerce.number().int().positive().max(2_147_483_647),
});

/** `/api/server-costs`: 서버 비용 and their 정산. */
export const serverCostRoutes = new Hono<AuthEnvironment>()
  .use(requireAuth)
  .get('/', async (context) =>
    context.json({
      success: true,
      ...(await retrieveServerCosts(context.get('actor'))),
    }),
  )
  // 확인 요청
  .post(
    '/settlements',
    zValidator('json', settlementBody, validationHook),
    async (context) => {
      const id = await requestSettlement(
        context.get('actor'),
        context.req.valid('json').amount,
      );
      return context.json({ success: true, id });
    },
  )
  // 확인 완료
  .post(
    '/settlements/:id/confirm',
    zValidator('param', settlementParam, validationHook),
    async (context) => {
      await confirmSettlement(
        context.get('actor'),
        context.req.valid('param').id,
      );
      return context.json({ success: true });
    },
  )
  .delete(
    '/settlements/:id',
    zValidator('param', settlementParam, validationHook),
    async (context) => {
      await cancelSettlement(
        context.get('actor'),
        context.req.valid('param').id,
      );
      return context.json({ success: true });
    },
  );
