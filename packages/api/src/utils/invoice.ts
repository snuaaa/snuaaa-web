import {
  InvoicingClient,
  paginateListInvoiceSummaries,
  type InvoiceSummary,
} from '@aws-sdk/client-invoicing';

/** `YYYY-MM` */
export type Month = string;

/**
 * What AWS billed the account for the month, tax included, in won; null when
 * the bill isn't issued yet. AWS bills Korean accounts in won, so a bill in
 * another currency throws rather than storing an amount nobody paid.
 */
export async function fetchBilledAmount(
  accountId: string,
  month: Month,
): Promise<number | null> {
  const [year, monthNumber] = month.split('-').map(Number);
  // Billing APIs live in us-east-1 whatever region the servers are in.
  const client = new InvoicingClient({ region: 'us-east-1' });
  const invoices: InvoiceSummary[] = [];
  for await (const page of paginateListInvoiceSummaries(
    { client },
    {
      Selector: { ResourceType: 'ACCOUNT_ID', Value: accountId },
      Filter: { BillingPeriod: { Year: year, Month: monthNumber } },
    },
  )) {
    invoices.push(...(page.InvoiceSummaries ?? []));
  }

  // A tax invoice repeats the commercial one it names. Receipts repeat too.
  const bills = invoices.filter(
    (invoice) =>
      invoice.InvoiceType === 'INVOICE' && !invoice.CommercialInvoiceId,
  );
  if (bills.length === 0) return null;
  const total = bills.reduce((sum, { InvoiceId, PaymentCurrencyAmount }) => {
    const { CurrencyCode, TotalAmount } = PaymentCurrencyAmount ?? {};
    const amount = Number(TotalAmount);
    if (CurrencyCode !== 'KRW' || !TotalAmount || Number.isNaN(amount)) {
      throw new Error(
        `AWS invoice ${InvoiceId} has no amount in won (${CurrencyCode})`,
      );
    }
    return sum + amount;
  }, 0);
  return Math.round(total);
}
