import { useState } from 'react';
import { ReceiptText, MonitorOff, ChevronDown, ChevronUp } from 'lucide-react';
import { AlertBanner, Badge, Card } from '@era/ui';
import { Action, Field, request, values } from '../onboarding';
import { invoiceMoney } from '../merchant/Subscription';
import type { BillingAccount, SubscriptionDetail } from '../merchant/Subscription';

export type BillingAccess = { role: 'admin' | 'finance'; accounts: BillingAccount[] };

type Detail = SubscriptionDetail & {
  registers: {
    id: string;
    name: string;
    status: string;
    observed_at: string | null;
    pending_count: number | null;
    rejected_count: number | null;
  }[];
};

export function BillingConsole({
  token,
  access,
  refresh,
}: {
  token: string;
  access: BillingAccess;
  refresh: () => Promise<void>;
}) {
  const [detail, setDetail] = useState<Detail>();
  const [expandedInvoice, setExpandedInvoice] = useState('');
  const [expandedRegister, setExpandedRegister] = useState('');

  async function load(id: string) {
    setDetail(await request<Detail>(`platform/billing/${id}`, token));
  }
  const path = detail && `platform/billing/${detail.merchantId}`;

  return (
    <Card title="Merchant account" subtitle="Inspect subscription state, issue software invoices, or execute safe account closure.">
      <div className="era-stack">
        <Action title="Load merchant account" run={async (form) => { await load(values(form).merchant); return ''; }}>
          <label>
            Merchant
            <select name="merchant" required>
              <option value="">Select a merchant</option>
              {access.accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} &middot; {account.country} &middot; {account.status}
                </option>
              ))}
            </select>
          </label>
        </Action>

        {detail && path && (
          <div key={detail.merchantId} className="era-stack">
            <div className="era-card era-between" style={{ background: 'var(--deep)', color: '#ffffff' }}>
              <div>
                <h3 style={{ margin: 0, color: '#ffffff' }}>{detail.name} &middot; {detail.country}</h3>
                <p style={{ margin: '0.25rem 0 0', opacity: 0.82, fontSize: '0.86rem' }}>
                  Merchant ID <code>{detail.merchantId}</code>
                </p>
              </div>
              <Badge state={detail.status === 'active' ? 'synced' : detail.status === 'grace' ? 'grace' : 'info'}>
                {detail.status}
                {detail.paidThrough && ` · Paid through ${detail.paidThrough}`}
                {detail.graceUntil && ` · Grace through ${detail.graceUntil}`}
              </Badge>
            </div>

            {access.role === 'finance' && (
              <Action
                title="Issue subscription invoice"
                run={async (form) => {
                  const fields = values(form);
                  await request(`${path}/invoices`, token, { ...fields, amount: Number(fields.amount) });
                  await load(detail.merchantId);
                  return 'Invoice recorded';
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.75rem' }}>
                  <Field name="reference" label="Invoice reference" />
                  <Field name="amount" label="Amount (minor units)" type="number" />
                  <Field name="dueDate" label="Due date" type="date" />
                </div>
              </Action>
            )}

            {detail.invoices.length > 0 && (
              <Card title={<span className="era-row"><ReceiptText size={18} aria-hidden="true" /> Software invoices</span>}>
                <div className="era-stack">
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
                          <span>{invoice.reference} &middot; {invoiceMoney(invoice, invoice.balanceMinor)} outstanding &middot; Due {invoice.dueDate}</span>
                          <Badge state={invoice.balanceMinor === '0' ? 'synced' : 'pending'}>
                            {invoice.balanceMinor === '0' ? 'Paid' : 'Outstanding'}
                          </Badge>
                        </button>
                        {active && (
                          <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                            <p style={{ margin: 0 }}>Total {invoiceMoney(invoice, invoice.amountMinor)}</p>
                            {invoice.payments.length > 0 && (
                              <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                                {invoice.payments.map((payment) => (
                                  <li key={payment.reference}>{payment.reference} &middot; {invoiceMoney(invoice, payment.amountMinor)}</li>
                                ))}
                              </ul>
                            )}
                            {invoice.renewalPaidThrough && <AlertBanner tone="ok">Renewed through {invoice.renewalPaidThrough}</AlertBanner>}
                            <div className="report-grid">
                              {access.role === 'finance' && invoice.balanceMinor !== '0' && (
                                <Action
                                  title="Record subscription payment"
                                  run={async (form) => {
                                    const fields = values(form);
                                    await request(`${path}/invoices/${invoice.id}/payments`, token, { ...fields, amount: Number(fields.amount) });
                                    await load(detail.merchantId);
                                    return 'Payment recorded';
                                  }}
                                >
                                  <Field name="reference" label="Bank payment reference" />
                                  <Field name="amount" label="Amount (minor units)" type="number" />
                                </Action>
                              )}
                              {access.role === 'finance' &&
                                invoice.balanceMinor === '0' &&
                                !invoice.renewalPaidThrough &&
                                !['closing', 'closed'].includes(detail.status) && (
                                  <Action
                                    title="Renew subscription"
                                    run={async (form) => {
                                      await request(`${path}/invoices/${invoice.id}/renew`, token, values(form));
                                      await load(detail.merchantId);
                                      await refresh();
                                      return 'Subscription renewed';
                                    }}
                                  >
                                    <Field name="paidThrough" label="Paid-through date" type="date" />
                                    <Field name="graceUntil" label="Grace end date" type="date" />
                                  </Action>
                                )}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </Card>
            )}

            {access.role === 'admin' && (
              <Card title={<span className="era-row"><MonitorOff size={18} aria-hidden="true" /> Device revocation &amp; closure</span>}>
                <div className="era-stack">
                  {detail.registers.map((register) => {
                    const active = expandedRegister === register.id;
                    return (
                      <div key={register.id} className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
                        <button
                          type="button"
                          className="btn-ghost"
                          style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                          aria-expanded={active}
                          onClick={() => setExpandedRegister(active ? '' : register.id)}
                        >
                          <span>{register.name} &middot; {register.status}</span>
                          <span className="era-row">
                            <Badge state={register.status === 'active' ? 'synced' : register.status === 'revoked' ? 'revoked' : 'pending'}>
                              {register.status}
                            </Badge>
                            {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                          </span>
                        </button>
                        {active && (
                          <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                            <p style={{ margin: 0, color: 'var(--muted)' }}>
                              Last seen {register.observed_at ? new Date(register.observed_at).toLocaleString() : 'Unknown'} &middot; Pending{' '}
                              {register.pending_count ?? 'unknown'} &middot; Rejected {register.rejected_count ?? 'unknown'}
                            </p>
                            {register.status !== 'revoked' && (
                              <Action
                                title="Revoke device"
                                run={async (form) => {
                                  await request(`${path}/registers/${register.id}/revoke`, token, {
                                    reason: form.get('reason'),
                                    acknowledgeUnsyncedRisk: form.has('risk'),
                                  });
                                  await load(detail.merchantId);
                                  return 'Device revoked';
                                }}
                              >
                                <Field name="reason" label="Reason for revocation" />
                                <label><input name="risk" type="checkbox" /> Record that unsynced data may remain on this device</label>
                              </Action>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {!['closing', 'closed'].includes(detail.status) && (
                    <Action
                      title="Start account closure"
                      run={async (form) => {
                        await request(`${path}/closure/start`, token, values(form));
                        await load(detail.merchantId);
                        await refresh();
                        return 'Closure started';
                      }}
                    >
                      <Field name="reason" label="Reason for closure" />
                    </Action>
                  )}
                  {detail.status === 'closing' && (
                    <Action
                      title="Finalize closure and prepare owner archive"
                      run={async () => {
                        await request(`${path}/closure/finish`, token, {});
                        await load(detail.merchantId);
                        await refresh();
                        return 'Account closed';
                      }}
                    />
                  )}
                  {detail.closureExportId && <AlertBanner tone="info">Owner archive <code>{detail.closureExportId}</code></AlertBanner>}
                </div>
              </Card>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
