import { useState } from 'react';
import { PackagePlus, Download, XCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { Badge, Card, EmptyState } from '@era/ui';
import { lineAmount } from '@era/contracts';
import { Action, Field, request } from '../onboarding';

type Product = { sku: string; product: string; allowDecimal?: boolean };
export type PurchaseOrder = {
  id: string;
  reference: string;
  supplier: string;
  created_at: string;
  currency: string;
  status: 'open' | 'partial' | 'received' | 'cancelled';
  lines: Array<Product & { quantity: number; received: number; unitCostMinor: number }>;
};
type Props = { branchPath: string; branchName: string; token: string; items: Product[]; orders: PurchaseOrder[]; changed: () => void };
const labels = { open: 'Open', partial: 'Partially received', received: 'Received', cancelled: 'Cancelled' };

function downloadOrder(order: PurchaseOrder, branchName: string) {
  const money = (amount: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: order.currency }).format(amount / 100);
  const content = [
    'Purchase order ' + order.reference,
    'Branch: ' + branchName,
    'Supplier: ' + order.supplier,
    'Issued: ' + order.created_at,
    'Currency: ' + order.currency,
    '',
    ...order.lines.map(
      (line) =>
        line.sku +
        ' · ' +
        line.product +
        ' · ' +
        line.quantity +
        ' × ' +
        money(line.unitCostMinor) +
        ' = ' +
        money(lineAmount(line.unitCostMinor, line.quantity)),
    ),
    '',
    'Order total: ' + money(order.lines.reduce((sum, line) => sum + lineAmount(line.unitCostMinor, line.quantity), 0)),
  ].join('\r\n');
  const link = document.createElement('a');
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  link.href = url;
  link.download = 'purchase-order-' + order.reference.replace(/[^a-z0-9_-]/gi, '_') + '.txt';
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function PurchaseOrders({ branchPath, branchName, token, items, orders, changed }: Props) {
  const path = branchPath + '/purchase-orders';
  const [creating, setCreating] = useState(false);
  const [expanded, setExpanded] = useState('');

  return (
    <Card
      title="Supplier purchase orders"
      subtitle="Create supplier POs, export printable order slips, and receive partial or full deliveries."
      actions={
        !!items.length && (
          <button type="button" className="btn-secondary" aria-expanded={creating} onClick={() => setCreating((v) => !v)}>
            <PackagePlus size={15} aria-hidden="true" />New purchase order
          </button>
        )
      }
    >
      <div className="era-stack">
        {creating && !!items.length && (
          <Action
            title="Create purchase order"
            run={async (form) => {
              const lines = items.flatMap((item, i) => {
                const qty = form.get('ordered-' + i);
                const cost = form.get('cost-' + i);
                if (!qty && !cost) return [];
                if (!qty || !cost) throw new Error('Enter both quantity and unit cost for ' + item.sku);
                return [{ sku: item.sku, quantity: Number(qty), unitCostMinor: Number(cost) }];
              });
              if (!lines.length) throw new Error('Enter at least one order line');
              const result = await request<{ duplicate: boolean }>(path, token, {
                reference: form.get('reference'),
                supplier: form.get('supplier'),
                lines,
              });
              changed();
              setCreating(false);
              return result.duplicate ? 'This order was already created.' : 'Purchase order created.';
            }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.75rem' }}>
              <Field name="reference" label="Purchase order reference" />
              <Field name="supplier" label="Supplier name" />
            </div>
            <div className="era-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Quantity</th>
                    <th>Unit cost (minor units)</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((item, i) => (
                    <tr key={item.sku}>
                      <td>{item.product} (<code>{item.sku}</code>)</td>
                      <td>
                        <input
                          aria-label={'Order quantity for ' + item.sku}
                          type="number"
                          name={'ordered-' + i}
                          min={item.allowDecimal ? 0.001 : 1}
                          max="1000000"
                          step={item.allowDecimal ? 0.001 : 1}
                        />
                      </td>
                      <td>
                        <input aria-label={'Unit cost for ' + item.sku} type="number" name={'cost-' + i} min="0" max="1000000000" step="1" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Action>
        )}

        {!orders.length && <EmptyState title="No purchase orders" description="Create a purchase order to track supplier deliveries for this branch." />}

        {orders.map((order) => {
          const isOpen = order.status === 'open' || order.status === 'partial';
          const remaining = order.lines.filter((line) => line.received < line.quantity);
          const money = (amount: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: order.currency }).format(amount / 100);
          const active = expanded === order.id;

          return (
            <div key={order.id} className="era-card era-stack" style={{ padding: '0.9rem 1.1rem' }}>
              <button
                type="button"
                className="btn-ghost"
                style={{ width: '100%', justifyContent: 'space-between', padding: '0.25rem 0' }}
                aria-expanded={active}
                onClick={() => setExpanded(active ? '' : order.id)}
              >
                <span>{order.reference} &middot; {order.supplier} &middot; {labels[order.status]}</span>
                <span className="era-row">
                  <Badge state={order.status === 'received' ? 'synced' : order.status === 'cancelled' ? 'rejected' : order.status === 'partial' ? 'partial' : 'info'}>
                    {labels[order.status]}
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
                          <th>Unit cost</th>
                          <th>Ordered</th>
                          <th>Received</th>
                        </tr>
                      </thead>
                      <tbody>
                        {order.lines.map((line) => (
                          <tr key={line.sku}>
                            <td>{line.product} (<code>{line.sku}</code>)</td>
                            <td>{money(line.unitCostMinor)}</td>
                            <td>{line.quantity}</td>
                            <td>{line.received}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="era-between">
                    <strong>
                      Order total {money(order.lines.reduce((sum, line) => sum + lineAmount(line.unitCostMinor, line.quantity), 0))}
                    </strong>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => downloadOrder(order, branchName)}>
                      <Download size={14} aria-hidden="true" />Download purchase order
                    </button>
                  </div>
                  {isOpen && (
                    <div className="report-grid">
                      <Action
                        key={JSON.stringify(order.lines)}
                        title="Receive against order"
                        run={async (form) => {
                          const lines = remaining.flatMap((line, i) => {
                            const value = form.get('received-' + i);
                            return value ? [{ sku: line.sku, quantity: Number(value) }] : [];
                          });
                          if (!lines.length) throw new Error('Enter the quantity delivered for at least one item');
                          await request(branchPath + '/inventory/delivery', token, {
                            reference: form.get('reference'),
                            purchaseOrderId: order.id,
                            lines,
                          });
                          changed();
                          return 'Delivery recorded.';
                        }}
                      >
                        <Field name="reference" label="Supplier delivery reference" />
                        {remaining.map((line, i) => (
                          <label key={line.sku}>
                            {line.sku} &middot; {Math.round((line.quantity - line.received) * 1000) / 1000} outstanding
                            <input
                              type="number"
                              name={'received-' + i}
                              min={line.allowDecimal ? 0.001 : 1}
                              max={Math.round((line.quantity - line.received) * 1000) / 1000}
                              step={line.allowDecimal ? 0.001 : 1}
                            />
                          </label>
                        ))}
                      </Action>

                      <Action
                        title="Cancel outstanding quantities"
                        run={async () => {
                          await request(path + '/' + order.id + '/cancel', token, {});
                          changed();
                          return 'Outstanding quantities cancelled.';
                        }}
                      >
                        <label>
                          <input type="checkbox" required />
                          <XCircle size={14} aria-hidden="true" />Close this order to further deliveries
                        </label>
                      </Action>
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
