import {
  InvoicingClient,
  ListInvoiceSummariesCommand,
  type InvoiceSummary,
} from '@aws-sdk/client-invoicing';
import { mockClient } from 'aws-sdk-client-mock';
import { beforeEach } from 'vitest';

// The sync runs on a timer, not behind an endpoint, so the tests call it here.
export { syncServerCosts } from '../../src/services/serverCostSync.service';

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

/** Answers each month's (`YYYY-MM`) invoices, and none for other months. */
export function mockInvoices(byMonth: Record<string, InvoiceSummary[]>) {
  invoicingMock.on(ListInvoiceSummariesCommand).callsFake((input) => {
    const { Year, Month } = input.Filter.BillingPeriod;
    const month = `${Year}-${String(Month).padStart(2, '0')}`;
    return { InvoiceSummaries: byMonth[month] ?? [] };
  });
}
