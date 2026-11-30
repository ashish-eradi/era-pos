import { useState } from 'react';
import { Truck, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState } from '@era/ui';
import { Action, Field, request } from '../onboarding';

type Quantity = { sku: string; quantity: number };
export type Transfer = {
  id: string;
  reference: string;
  origin: string;
  destination: string;
  incoming: boolean;
  overdue: boolean;
  status: 'in_transit' | 'partial' | 'received' | 'short';
  shortage_note: string | null;
  lines: (Quantity & { product: string; received: number; allowDecimal?: boolean })[];
  receipts: { reference: string; lines: Quantity[]; receivedAt: string }[];
};
type Props = {
  path: string;
  token: string;
  stores: { id: string; name: string }[];
  items: { sku: string; product: string; allowDecimal?: boolean; onHand: number }[];
  transfers: Transfer[];
  changed: () => void;
};
const labels = { in_transit: 'In transit', partial: 'Partially received', received: 'Received', short: 'Closed with shortage' };

function enteredLines(form: FormData, items: { sku: string }[]) {
  const lines = items.flatMap((item, i) => {
    const value = form.get('quantity-' + i);
    return value ? [{ sku: item.sku, quantity: Number(value) }] : [];
  });
  if (!lines.length) throw new Error('Enter a quantity for at least one item');
  return lines;
}

export function StockTransfers({ path, token, stores, items, transfers, changed }: Props) {
  const available = items.filter((item) => item.onHand > 0);
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState('');
  const [resolvingShortage, setResolvingShortage] = useState('');

  return (
    <Card
      title="Stock transfers"
      subtitle="Dispatch inventory between branches, confirm arrivals, and document short shipments."
      actions={
        stores.length > 0 &&
        available.length > 0 && (
          <button type="button" className="btn-secondary" aria-expanded={creating} onClick={() => setCreating((v) => !v)}>
            <Truck size={15} aria-hidden="true" />New stock transfer
          </button>
        )
      }
    >
      <div className="era-stack">
        {creating && stores.length > 0 && available.length > 0 && (
          <Action
            title="Dispatch stock"
            run={async (form) => {
              const result = await request<{ duplicate: boolean }>(path, token, {
                reference: form.get('reference'),
                destination: form.get('destination'),
                lines: enteredLines(form, available),
              });
              changed();
              setCreating(false);
              return result.duplicate ? 'Dispatch already recorded.' : 'Stock dispatched.';
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.75rem' }}>
              <Field name="reference" label="Dispatch reference" />
              <label>
                Destination branch
                <select name="destination" required defaultValue="">
                  <option value="">Choose a branch</option>
                  {stores.map((store) => (
                    <option key={store.id} value={store.id}>{store.name}</option>
                  ))}
                </select>
              </label>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(14rem, 1fr))', gap: '0.65rem' }}>
              {available.map((item, i) => (
                <label key={item.sku}>
                  {item.product} ({item.sku}) &middot; {item.onHand} available
                  <input
                    aria-label={'Dispatch quantity for ' + item.sku}
                    type="number"
                    min={item.allowDecimal ? 0.001 : 1}
                    max={Math.min(item.onHand, 1000000)}
                    step={item.allowDecimal ? 0.001 : 1}
                    name={'quantity-' + i}
                  />
                </label>
              ))}
            </div>
          </Action>
        )}

        {!transfers.length && <EmptyState title="No transfers" description="Inter-branch dispatches and incoming deliveries appear here." />}

        {transfers.map((transfer) => {
          const other = transfer.incoming ? transfer.origin : transfer.destination;
          const open = ['partial', 'in_transit'].includes(transfer.status);
          const remaining = transfer.lines.filter((line) => line.received < line.quantity);
          const active = expanded === transfer.id;

          return (
            <div key={transfer.id} className="era-card era-stack" style={{ padding: '0.9rem 1.1rem' }}>
              <button
                type="button"
                className="btn-ghost"
                style={{ width: '100%', justifyContent: 'space-between', padding: '0.25rem 0' }}
                aria-expanded={active}
                onClick={() => setExpanded(active ? '' : transfer.id)}
              >
                <span>
                  {transfer.reference} &middot; {transfer.incoming ? 'From' : 'To'} {stores.find((s) => s.id === other)?.name ?? other} &middot; {labels[transfer.status]}
                  {transfer.overdue && ' · Overdue'}
                </span>
                <span className="era-row">
                  <Badge state={transfer.status === 'received' ? 'synced' : transfer.status === 'short' ? 'rejected' : 'in_transit'}>
                    {labels[transfer.status]}
                  </Badge>
                  {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </span>
              </button>

              {active && (
                <div className="era-stack" style={{ paddingTop: '0.65rem', borderTop: '1px solid var(--line)' }}>
                  <div className="era-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Dispatched</th>
                          <th>Received</th>
                          <th>{transfer.status === 'short' ? 'Short' : 'In transit'}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {transfer.lines.map((line) => (
                          <tr key={line.sku}>
                            <td>{line.product} (<code>{line.sku}</code>)</td>
                            <td>{line.quantity}</td>
                            <td>{line.received}</td>
                            <td>{Math.round((line.quantity - line.received) * 1000) / 1000}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {transfer.receipts.map((receipt) => (
                    <p key={receipt.reference} style={{ margin: 0, fontSize: '0.86rem', color: 'var(--muted)' }}>
                      {receipt.reference} &middot; {new Date(receipt.receivedAt).toLocaleDateString()} &middot;{' '}
                      {receipt.lines.map((line) => line.sku + ' × ' + line.quantity).join(', ')}
                    </p>
                  ))}
                  {transfer.shortage_note && <AlertBanner tone="warn">Shortage reason &middot; {transfer.shortage_note}</AlertBanner>}
                  {transfer.incoming && open && (
                    <div className="era-stack">
                      <Action
                        key={JSON.stringify(transfer.lines)}
                        title="Receive transfer"
                        run={async (form) => {
                          await request(path + '/' + transfer.id + '/receive', token, {
                            reference: form.get('reference'),
                            lines: enteredLines(form, remaining),
                          });
                          changed();
                          return 'Transfer receipt recorded.';
                        }}
                      >
                        <Field name="reference" label="Receiving reference" />
                        {remaining.map((line, i) => (
                          <label key={line.sku}>
                            {line.sku} &middot; {Math.round((line.quantity - line.received) * 1000) / 1000} outstanding
                            <input
                              type="number"
                              aria-label={'Received quantity for ' + line.sku}
                              min={line.allowDecimal ? 0.001 : 1}
                              max={Math.round((line.quantity - line.received) * 1000) / 1000}
                              name={'quantity-' + i}
                              step={line.allowDecimal ? 0.001 : 1}
                            />
                          </label>
                        ))}
                      </Action>

                      <div>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() => setResolvingShortage(resolvingShortage === transfer.id ? '' : transfer.id)}
                        >
                          <AlertCircle size={14} aria-hidden="true" />Resolve a shortage
                        </button>
                        {resolvingShortage === transfer.id && (
                          <div style={{ marginTop: '0.65rem' }}>
                            <Action
                              title="Close transfer with shortage"
                              run={async (form) => {
                                await request(path + '/' + transfer.id + '/shortage', token, { reason: form.get('reason') });
                                changed();
                                setResolvingShortage('');
                                return 'Shortage recorded.';
                              }}
                            >
                              <Field name="reason" label="Reason for missing stock" />
                              <label><input type="checkbox" required />Close the outstanding quantities as missing</label>
                            </Action>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
