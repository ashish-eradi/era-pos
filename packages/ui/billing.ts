export type BillingAccount = { id: string; name: string; country: string; status: string };
export type Invoice = {
  id: string;
  reference: string;
  currency: 'INR' | 'USD';
  amountMinor: string;
  dueDate: string;
  balanceMinor: string;
  renewalPaidThrough: string | null;
  payments: { reference: string; amountMinor: string; recordedAt: string }[];
};
export type SubscriptionDetail = {
  merchantId: string;
  name: string;
  country: string;
  plan: string | null;
  status: string;
  paidThrough: string | null;
  graceUntil: string | null;
  closureExportId: string | null;
  invoices: Invoice[];
};

export function invoiceMoney(invoice: Invoice, amount: string) {
  return new Intl.NumberFormat(undefined, { currency: invoice.currency, style: 'currency' }).format(Number(amount) / 100);
}
