import { ThrottlingException } from '@aws-sdk/client-invoicing';
import * as Sentry from '@sentry/node';
import * as serverCosts from '../repositories/serverCost.repository';
import { fetchBilledAmount, type Month } from '../utils/invoice';

const DAY_MILLISECONDS = 24 * 60 * 60 * 1000;
/** How long to leave AWS alone once it refuses requests over its limit. */
const THROTTLED_RETRY_MILLISECONDS = 10 * 60 * 1000;
/** AWS answers one month per request and doesn't publish its rate limit,
 *  which every server on the account shares. */
const REQUEST_INTERVAL_MILLISECONDS = 1000;
/** The first month the club keeps the costs of. AWS has older bills too. */
const FIRST_MONTH: Month = '2021-12';
/** How many of the latest months are read again while unsettled, because AWS
 *  can issue another invoice for a month later. */
const MONTHS_READ_AGAIN = 3;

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

const wait = (milliseconds: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, milliseconds));

/** The months to read, newest first: those without a cost, then the latest
 *  unsettled ones, so that reading again never holds up a missing month. */
async function monthsToRead(now: Date): Promise<Month[]> {
  const costs = new Map(
    (await serverCosts.findAll()).map((cost) => [cost.month, cost]),
  );
  const missing: Month[] = [];
  const again: Month[] = [];
  for (let back = 1; monthBefore(now, back) >= FIRST_MONTH; back += 1) {
    const month = monthBefore(now, back);
    const cost = costs.get(month);
    if (!cost) missing.push(month);
    else if (cost.settlement_id === null && back <= MONTHS_READ_AGAIN) {
      again.push(month);
    }
  }
  return [...missing, ...again];
}

/**
 * Saves the AWS bills of the past months since `FIRST_MONTH`. A month whose
 * bill isn't issued yet is left for the next run, and one that fails is
 * reported without holding back the others. When AWS refuses requests over
 * its limit, the run stops there and answers `throttled`; the next run goes on
 * with the months still missing. `saved` is the months added or corrected.
 */
export async function syncServerCosts(
  now = new Date(),
  requestInterval = REQUEST_INTERVAL_MILLISECONDS,
): Promise<{ saved: Month[]; throttled: boolean }> {
  const accountId = process.env.AWS_ACCOUNT_ID;
  const saved: Month[] = [];
  if (!accountId) return { saved, throttled: false };

  for (const month of await monthsToRead(now)) {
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
      if (error instanceof ThrottlingException) {
        return { saved, throttled: true };
      }
    }
    await wait(requestInterval);
  }
  return { saved, throttled: false };
}

/** Syncs now and once a day: AWS issues last month's bill in the first days
 *  of a month. A run AWS throttled goes on after a while. */
export async function startServerCostSync() {
  let next = DAY_MILLISECONDS;
  try {
    const { saved, throttled } = await syncServerCosts();
    if (saved.length > 0) {
      console.log(`Saved the server costs of ${saved.join(', ')}`);
    }
    if (throttled) next = THROTTLED_RETRY_MILLISECONDS;
  } catch (error) {
    report(error);
  }
  setTimeout(() => void startServerCostSync(), next).unref();
}
