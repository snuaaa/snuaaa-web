import * as Sentry from '@sentry/node';
import * as serverCosts from '../repositories/serverCost.repository';
import { fetchBilledAmount, type Month } from '../utils/invoice';

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
/** The first month the club keeps the costs of. AWS has older bills too. */
const FIRST_MONTH: Month = '2021-12';

/** The month `back` months before `now`'s, in UTC like AWS's billing. */
function monthBefore(now: Date, back: number): Month {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1))
    .toISOString()
    .slice(0, 7);
}

function report(error: unknown) {
  console.error('Failed to sync the server costs', error);
  Sentry.captureException(error);
}

/**
 * Saves the AWS bill of every past month since `FIRST_MONTH` that isn't in a
 * settlement. Unsettled months are read again, because AWS can issue another
 * invoice for a month later. A month whose bill isn't issued yet is left for
 * the next run, and one that fails is reported without holding back the
 * others. Answers the months added or corrected, newest first.
 */
export async function syncServerCosts(now = new Date()): Promise<Month[]> {
  const accountId = process.env.AWS_ACCOUNT_ID;
  if (!accountId) return [];

  const settled = (await serverCosts.findAll())
    .filter(({ settlement_id }) => settlement_id !== null)
    .map(({ month }) => month);
  const saved: Month[] = [];
  for (let back = 1; monthBefore(now, back) >= FIRST_MONTH; back += 1) {
    const month = monthBefore(now, back);
    if (settled.includes(month)) continue;
    try {
      const amount = await fetchBilledAmount(accountId, month);
      if (
        amount !== null &&
        (await serverCosts.saveUnsettled(month, amount)) > 0
      ) {
        saved.push(month);
      }
    } catch (error) {
      report(error);
    }
  }
  return saved;
}

/** Syncs now and once a day: AWS issues last month's bill in the first days
 *  of a month. A failure is reported and tried again the next day. */
export function startServerCostSync() {
  const run = () =>
    syncServerCosts()
      .then((saved) => {
        if (saved.length > 0) {
          console.log(`Saved the server costs of ${saved.join(', ')}`);
        }
      })
      .catch(report);
  void run();
  setInterval(run, DAY_MILLISECONDS).unref();
}
