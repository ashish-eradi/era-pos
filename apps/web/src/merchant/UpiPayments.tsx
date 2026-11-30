import { useRef, useState } from 'react';
import { Wallet, ChevronDown, ChevronUp } from 'lucide-react';
import { AlertBanner, Badge, Card } from '@era/ui';
import { Action, Field, request, values } from '../onboarding';

type Refund = { id: string; amountMinor: number; status: string };
type Attempt = {
  operationId: string;
  amountMinor: string;
  status: string;
  overpayment: boolean;
  reviewedAt: string | null;
  reviewNote: string | null;
  refunds: Refund[];
};
type Statement = {
  gross: number;
  refunds: number;
  fees: number;
  deposit: number;
  difference: number;
  exceptions: Array<{ paymentId: string; reason: string }>;
};
type Dashboard = { attempts: Attempt[]; settlements: Array<{ reference: string; statement: Statement }> };

function Payment({ item, path, token, load }: { item: Attempt; path: string; token: string; load: () => Promise<void> }) {
  const refundRequest = useRef<{ amount: number; id: string } | undefined>(undefined);
  const [open, setOpen] = useState(false);

  const refund = async (id: string, amount: number) => {
    const result = await request<{ status: string }>(`${path}/${item.operationId}/refunds`, token, { id, amount });
    await load();
    return `Refund ${result.status}`;
  };

  return (
    <div className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
      <button
        type="button"
        className="btn-ghost"
        style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>
          {item.status} &middot; ₹{(Number(item.amountMinor) / 100).toFixed(2)}
          {item.overpayment ? ' · Cash and UPI both received' : ''}
        </span>
        <span className="era-row">
          <Badge state={item.overpayment ? 'pending' : item.status === 'paid' ? 'synced' : 'info'}>
            {item.overpayment ? 'Overpayment' : item.status}
          </Badge>
          {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </span>
      </button>

      {open && (
        <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
          <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--muted)' }}>Sale ID <code>{item.operationId}</code></p>
          {item.reviewNote && <AlertBanner tone="ok">Review outcome: {item.reviewNote}</AlertBanner>}
          {item.overpayment && !item.reviewedAt && (
            <Action
              title="Record review outcome"
              run={async (form) => {
                await request(`${path}/${item.operationId}/review`, token, { note: values(form).note });
                await load();
                return 'Review saved';
              }}
            >
              <Field name="note" label="Outcome" />
            </Action>
          )}
          {item.status === 'paid' && (
            <Action
              title="Request partial refund"
              run={async (form) => {
                const amount = Number(values(form).amount);
                if (refundRequest.current?.amount !== amount) refundRequest.current = { amount, id: crypto.randomUUID() };
                return refund(refundRequest.current.id, amount);
              }}
            >
              <Field name="amount" label="Refund in paise" type="number" />
            </Action>
          )}
          {item.refunds.map((entry) => (
            <div key={entry.id} className="era-between">
              <span>Refund {entry.amountMinor} paise &middot; <Badge state={entry.status}>{entry.status}</Badge></span>
              {entry.status === 'pending' && <Action title="Check refund" run={() => refund(entry.id, entry.amountMinor)} />}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function UpiPayments({ path, token }: { path: string; token: string }) {
  const [data, setData] = useState<Dashboard>();
  const [expandedSettlement, setExpandedSettlement] = useState('');
  async function load() {
    setData(await request<Dashboard>(path, token));
  }

  return (
    <div className="era-stack">
      <Card
        title={<span className="era-row"><Wallet size={18} aria-hidden="true" /> UPI payments and settlements</span>}
        subtitle="Track Razorpay payment links, resolve late overpayments, issue partial refunds, and reconcile bank settlements."
      >
        <div className="era-stack">
          <Action title="Refresh UPI activity" run={async () => { await load(); return ''; }} />
          {data?.attempts.map((item) => <Payment key={item.operationId} item={item} path={path} token={token} load={load} />)}
        </div>
      </Card>

      <Card title="Settlement CSV reconciliation">
        <div className="era-stack">
          <Action
            title="Import settlement"
            run={async (form) => {
              const file = form.get('statement');
              if (!(file instanceof File) || !file.size || file.size > 100_000) throw new Error('Choose a statement CSV up to 100 KB');
              const result = await request<{ replayed: boolean }>(`${path}/settlements`, token, {
                reference: String(form.get('reference')),
                deposit: Number(form.get('deposit')),
                csv: await file.text(),
              });
              await load();
              return result.replayed ? 'Statement already imported' : 'Statement imported';
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.75rem' }}>
              <Field name="reference" label="Bank settlement reference" />
              <Field name="deposit" label="Bank deposit in paise" type="number" />
            </div>
            <label>Normalized statement CSV<input type="file" name="statement" accept=".csv,text/csv" required /></label>
          </Action>

          {data?.settlements.map(({ reference, statement }) => {
            const matched = statement.difference === 0 && !statement.exceptions.length;
            const active = expandedSettlement === reference;
            return (
              <div key={reference} className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                  aria-expanded={active}
                  onClick={() => setExpandedSettlement(active ? '' : reference)}
                >
                  <span>{reference} &middot; {matched ? 'Matched' : 'Needs review'}</span>
                  <Badge state={matched ? 'synced' : 'pending'}>{matched ? 'Matched' : 'Needs review'}</Badge>
                </button>
                {active && (
                  <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                    <p style={{ margin: 0 }}>
                      Gross {statement.gross} &middot; Refunds {statement.refunds} &middot; Fees {statement.fees} &middot; Deposit {statement.deposit} &middot; Difference {statement.difference} paise
                    </p>
                    {statement.exceptions.length > 0 && (
                      <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                        {statement.exceptions.map((item) => (
                          <li key={item.paymentId}><code>{item.paymentId}</code> &middot; {item.reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Card>
    </div>
  );
}
