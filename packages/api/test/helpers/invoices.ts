import {
  InvoicingClient,
  ListInvoiceSummariesCommand,
  ThrottlingException,
  type InvoiceSummary,
} from '@aws-sdk/client-invoicing';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach } from 'vitest';
import { syncServerCosts as sync } from '../../src/services/serverCostSync.service';

/** The sync runs on a timer, not behind an endpoint, so the tests call it
 *  here, without the wait between requests. */
export const syncServerCosts = (now: Date) => sync(now, 0);

const invoicingMock = mockClient(InvoicingClient);
beforeEach(() => {
  invoicingMock.reset();
});

/** An AWS invoice of `amount`, as ListInvoiceSummaries answers it. */
export const invoice = (
  amount: string,
  overrides: Partial<InvoiceSummary> = {},
  currency = 'KRW',
): InvoiceSummary => ({
  InvoiceId: 'invoice',
  InvoiceType: 'INVOICE',
  PaymentCurrencyAmount: { TotalAmount: amount, CurrencyCode: currency },
  ...overrides,
});

/** Answers each month's (`YYYY-MM`) invoices, and none for other months.
 *  Refuses requests after the first `limit`. Returns the months asked for. */
export function mockInvoices(
  byMonth: Record<string, InvoiceSummary[]>,
  limit = Infinity,
) {
  const asked: string[] = [];
  invoicingMock.on(ListInvoiceSummariesCommand).callsFake((input) => {
    const { Year, Month } = input.Filter.BillingPeriod;
    const month = `${Year}-${String(Month).padStart(2, '0')}`;
    asked.push(month);
    if (asked.length > limit) {
      throw new ThrottlingException({
        message: 'Rate limit exceeded',
        $metadata: {},
      });
    }
    return { InvoiceSummaries: byMonth[month] ?? [] };
  });
  return asked;
}
