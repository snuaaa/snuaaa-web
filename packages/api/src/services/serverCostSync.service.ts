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
 * Adds the AWS bill of every past month since `FIRST_MONTH` that has no cost
 * yet. A month whose bill isn't issued yet is left for the next run, and one
 * that fails is reported without holding back the others. Answers the months
 * added, newest first.
 */
export async function syncServerCosts(now = new Date()): Promise<Month[]> {
  const accountId = process.env.AWS_ACCOUNT_ID;
  if (!accountId) return [];

  const known = (await serverCosts.findAll()).map(({ month }) => month);
  const added: Month[] = [];
  for (let back = 1; monthBefore(now, back) >= FIRST_MONTH; back += 1) {
    const month = monthBefore(now, back);
    if (known.includes(month)) continue;
    try {
      const amount = await fetchBilledAmount(accountId, month);
      if (
        amount !== null &&
        (await serverCosts.insertIfMissing(month, amount)) > 0
      ) {
        added.push(month);
      }
    } catch (error) {
      report(error);
    }
  }
  return added;
}

/** Syncs now and once a day: AWS issues last month's bill in the first days
 *  of a month. A failure is reported and tried again the next day. */
export function startServerCostSync() {
  const run = () =>
    syncServerCosts()
      .then((added) => {
        if (added.length > 0) {
          console.log(`Added the server costs of ${added.join(', ')}`);
        }
      })
      .catch(report);
  void run();
  setInterval(run, DAY_MILLISECONDS).unref();
}
