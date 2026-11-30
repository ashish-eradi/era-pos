import { useState } from 'react';
import { Calendar, Download } from 'lucide-react';
import { Badge, Card } from '@era/ui';
import { Action, request } from '../onboarding';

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

export function downloadJson(filename: string, result: unknown) {
  const address = URL.createObjectURL(new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}

export function Subscription({ path, token }: { path: string; token: string }) {
  const [detail, setDetail] = useState<SubscriptionDetail>();
  const [expandedInvoice, setExpandedInvoice] = useState('');

  return (
    <Card title={<span className="era-row"><Calendar size={18} aria-hidden="true" /> ERA subscription</span>} subtitle="View active software plan, renewal dates, invoices, and offboarding archive.">
      <div className="era-stack">
        <Action title="Load subscription" run={async () => { setDetail(await request<SubscriptionDetail>(`${path}/subscription`, token)); return ''; }} />
        {detail && (
          <div className="era-stack">
            <div className="era-between">
              <strong>{detail.plan ?? 'Plan pending'}</strong>
              <Badge state={detail.status === 'active' ? 'synced' : detail.status === 'grace' ? 'grace' : 'info'}>
                {detail.status}
                {detail.paidThrough && ` · Paid through ${detail.paidThrough}`}
                {detail.graceUntil && ` · Grace through ${detail.graceUntil}`}
              </Badge>
            </div>
            {detail.invoices.map((invoice) => {
              const active = expandedInvoice === invoice.id;
              return (
                <div key={invoice.id} className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                    aria-expanded={active}
                    onClick={() => setExpandedInvoice(active ? '' : invoice.id)}
                  >
                    <span>{invoice.reference} &middot; {invoiceMoney(invoice, invoice.balanceMinor)} due</span>
                    <Badge state={invoice.balanceMinor === '0' ? 'synced' : 'pending'}>
                      {invoice.balanceMinor === '0' ? 'Paid' : 'Due ' + invoice.dueDate}
                    </Badge>
                  </button>
                  {active && (
                    <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                      <p style={{ margin: 0 }}>Invoice amount {invoiceMoney(invoice, invoice.amountMinor)} &middot; Due {invoice.dueDate}</p>
                      {invoice.payments.length > 0 && (
                        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                          {invoice.payments.map((payment) => (
                            <li key={payment.reference}>{payment.reference} &middot; {invoiceMoney(invoice, payment.amountMinor)}</li>
                          ))}
                        </ul>
                      )}
                      <div>
                        <button type="button" className="btn-secondary btn-sm" onClick={() => downloadJson(`era-invoice-${invoice.id}.json`, invoice)}>
                          <Download size={14} aria-hidden="true" />Download invoice record
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {detail.closureExportId && (
              <Action
                title="Download closure archive"
                run={async () => {
                  const exportId = detail.closureExportId;
                  const response = await request<{ status: string; result?: unknown }>(`${path}/exports/${exportId}`, token);
                  if (response.status !== 'complete') return 'Archive is being prepared. Check again shortly.';
                  downloadJson(`era-merchant-archive-${exportId}.json`, response.result);
                  return 'Archive downloaded';
                }}
              />
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
