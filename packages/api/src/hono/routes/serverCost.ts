import { Hono } from 'hono';
import { requireAuth, type AuthEnvironment } from '../auth';
import { retrieveServerCosts } from '../../services/serverCost.service';

/** `/api/server-costs`: the monthly server costs, for 운영진. */
export const serverCostRoutes = new Hono<AuthEnvironment>()
  .use(requireAuth)
  .get('/', async (context) =>
    context.json({
      success: true,
      ...(await retrieveServerCosts(context.get('actor'))),
    }),
  );
