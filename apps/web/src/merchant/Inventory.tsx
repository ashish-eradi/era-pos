import { useState } from 'react';
import { Boxes, ClipboardCheck, ChevronDown, ChevronUp } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState, SegmentedTabs, SkeletonBlock, SlideOverDrawer } from '@era/ui';
import { Action, Field, request, values } from '../onboarding';
import { useMerchantData } from './useMerchantData';
import { StockTransfers, type Transfer } from './StockTransfers';
import { PurchaseOrders, type PurchaseOrder } from './PurchaseOrders';

type InventoryState = {
  items: { sku: string; product: string; barcode?: string; unit?: string; allowDecimal?: boolean; onHand: number; damaged: number; threshold: number | null }[];
  orders: PurchaseOrder[];
  stores: { id: string; name: string }[];
  transfers: Transfer[];
  documents: {
    id: string;
    kind: 'delivery' | 'count';
    reference: string;
    purchase_order_id: string | null;
    lines: { sku: string; quantity: number; onHand?: number }[];
    approved_by: string | null;
    approval_note: string | null;
  }[];
};

type Tab = 'all' | 'stock' | 'orders' | 'transfers' | 'documents';

type MovementPage = {
  movements: { id: string; kind: string; quantity: number; createdAt: string }[];
  next: string | null;
};

function MovementLedger({ path, token, item, close }: {
  path: string; token: string; item: InventoryState['items'][number]; close: () => void;
}) {
  const [cursors, setCursors] = useState<string[]>([]);
  const cursor = cursors.at(-1);
  const { data, error } = useMerchantData<MovementPage>(
    `${path}/${encodeURIComponent(item.sku)}/movements${cursor ? '?before=' + cursor : ''}`, token);
  return <SlideOverDrawer open title="Stock movements" subtitle={item.product + ' (' + item.sku + ')'} onClose={close}>
    {error && <AlertBanner tone="err">{error}</AlertBanner>}
    {!data && !error && <SkeletonBlock label="Loading stock movements" />}
    {data && (data.movements.length ? <table>
      <thead><tr><th>Recorded</th><th>Movement</th><th>Change ({item.unit ?? 'pcs'})</th></tr></thead>
      <tbody>{data.movements.map(row => <tr key={row.id}>
        <td>{new Date(row.createdAt).toLocaleString()}</td><td>{row.kind.replaceAll('_', ' ')}</td>
        <td>{row.quantity > 0 ? '+' : ''}{row.quantity}</td>
      </tr>)}</tbody>
    </table> : <EmptyState title="No stock movements recorded" />)}
    <div className="era-row">
      {cursor && <button onClick={() => setCursors(cursors.slice(0, -1))}>Newer movements</button>}
      {data?.next && <button onClick={() => setCursors([...cursors, data.next!])}>Older movements</button>}
    </div>
  </SlideOverDrawer>;
}

export function Inventory({
  branchPath,
  branchName,
  token,
  changed,
}: {
  branchPath: string;
  branchName: string;
  token: string;
  changed: () => void;
}) {
  const path = branchPath + '/inventory';
  const [tab, setTab] = useState<Tab>('all');
  const [itemQuery, searchItems] = useState('');
  const [selected, select] = useState<string[]>([]);
  const [expandedDoc, setExpandedDoc] = useState('');
  const [ledger, setLedger] = useState<InventoryState['items'][number]>();
  const [delivery, setDelivery] = useState<{ item: InventoryState['items'][number]; reference: string }>();
  const [revision, setRevision] = useState(0);
  const { data: state, error } = useMerchantData<InventoryState>(path, token, revision);

  const term = itemQuery.trim().toLowerCase();
  const matches =
    state?.items.filter((item) => term && !selected.includes(item.sku) && [item.sku, item.product, item.barcode].some((value) => value?.toLowerCase().includes(term))) ?? [];

  function add(sku: string) {
    select((current) => (current.includes(sku) ? current : [...current, sku]));
    searchItems('');
  }
  function load() {
    setRevision((n) => n + 1);
    changed();
  }

  return (
    <section className="era-stack">
      <div className="era-between">
        <SegmentedTabs
          label="Inventory views"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'all', label: 'All workflows' },
            { value: 'stock', label: 'Stock & thresholds' },
            { value: 'orders', label: 'Purchase orders' },
            { value: 'transfers', label: 'Transfers' },
            { value: 'documents', label: 'Deliveries & counts' },
          ]}
        />
      </div>

      {ledger && <MovementLedger path={path} token={token} item={ledger} close={() => setLedger(undefined)} />}
      {delivery && <SlideOverDrawer open title="Add stock" subtitle={delivery.item.product + ' (' + delivery.item.sku + ')'} onClose={() => setDelivery(undefined)}>
        <Action title="Record delivery" run={async form => {
          await request(`${path}/delivery`, token, {
            reference: form.get('reference'), lines: [{ sku: delivery.item.sku, quantity: Number(form.get('quantity')) }],
          });
          setDelivery(undefined);
          load();
          return '';
        }}>
          <label>Quantity received ({delivery.item.unit ?? 'pcs'})<input name="quantity" autoFocus type="number" required
            min={delivery.item.allowDecimal ? 0.001 : 1} step={delivery.item.allowDecimal ? 0.001 : 1} max={1000000} /></label>
          <Field name="reference" label="Delivery reference" initial={delivery.reference} />
        </Action>
      </SlideOverDrawer>}
      {error && <AlertBanner tone="err">{error}</AlertBanner>}
      {!error && !state && <SkeletonBlock label="Loading inventory…" />}

      {state && (tab === 'all' || tab === 'stock') && (
        <Card title={<span className="era-row"><Boxes size={18} aria-hidden="true" /> Branch inventory</span>}>
          <div className="era-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Product</th>
                  <th>Sellable</th>
                  <th>Damaged</th>
                  <th>Low-stock threshold</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {state.items.map((item) => (
                  <tr key={item.sku}>
                    <td><code>{item.sku}</code></td>
                    <td><strong>{item.product}</strong></td>
                    <td>
                      <Badge state={item.threshold != null && item.onHand <= item.threshold ? 'low-stock' : 'synced'}>
                        {item.onHand}
                      </Badge>
                    </td>
                    <td>{item.damaged}</td>
                    <td>
                      <Action
                        title="Save threshold"
                        run={async (form) => {
                          const value = form.get('threshold');
                          await request(`${path}/threshold`, token, { sku: item.sku, threshold: value === '' ? null : Number(value) });
                          load();
                          return 'Saved';
                        }}
                      >
                        <input
                          name="threshold"
                          type="number"
                          min="0"
                          max="1000000000"
                          defaultValue={item.threshold ?? ''}
                          placeholder="Off"
                          aria-label={`Low-stock threshold for ${item.sku}`}
                        />
                      </Action>
                    </td>
                    <td><button className="btn-secondary btn-sm" onClick={() => setDelivery({ item, reference: crypto.randomUUID() })}>+ Add stock</button>
                      <button className="btn-ghost btn-sm" onClick={() => setLedger(item)}>Movements</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {state && (tab === 'all' || tab === 'transfers') && (
        <StockTransfers path={branchPath + '/transfers'} token={token} stores={state.stores} items={state.items} transfers={state.transfers} changed={load} />
      )}

      {state && (tab === 'all' || tab === 'orders') && (
        <PurchaseOrders branchPath={branchPath} branchName={branchName} token={token} items={state.items} orders={state.orders} changed={load} />
      )}

      {state && (tab === 'all' || tab === 'documents') && (
        <Card title={<span className="era-row"><ClipboardCheck size={18} aria-hidden="true" /> Supplier deliveries &amp; stock counts</span>}>
          <div className="era-stack">
            <Action
              title="Record inventory document"
              run={async (form) => {
                const data = values(form);
                const lines = selected.flatMap((sku) => {
                  const quantity = form.get(`quantity-${sku}`);
                  return quantity === '' || quantity == null ? [] : [{ sku, quantity: Number(quantity) }];
                });
                if (!lines.length) throw new Error('Enter a quantity for at least one item');
                const result = await request<{ duplicate: boolean }>(`${path}/${data.kind}`, token, { reference: data.reference, lines });
                select([]);
                searchItems('');
                await load();
                return result.duplicate ? 'Duplicate document. Stock was already recorded or the count is awaiting approval.' : 'Document recorded';
              }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.75rem' }}>
                <label>
                  Type
                  <select name="kind">
                    <option value="delivery">Supplier delivery</option>
                    <option value="count">Stock count</option>
                  </select>
                </label>
                <Field name="reference" label="Delivery or count reference" />
              </div>

              <label>
                Find stock item
                <input
                  type="search"
                  value={itemQuery}
                  placeholder="Scan barcode or enter SKU or name"
                  onChange={(e) => searchItems(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      const exact = matches.find((i) => i.barcode === itemQuery.trim() || i.sku.toLowerCase() === term);
                      if (exact || matches.length === 1) add((exact ?? matches[0]).sku);
                    }
                  }}
                />
              </label>

              {matches.length > 0 && (
                <div className="era-row">
                  {matches.slice(0, 12).map((i) => (
                    <button type="button" className="btn-secondary btn-sm" key={i.sku} onClick={() => add(i.sku)}>
                      Add {i.product} ({i.sku})
                    </button>
                  ))}
                </div>
              )}
              {term && !matches.length && <EmptyState title="No matching items available to add" />}

              <div className="era-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Item</th>
                      <th>Document quantity</th>
                    </tr>
                  </thead>
                  <tbody>
                    {state.items
                      .filter((i) => selected.includes(i.sku))
                      .map((item) => (
                        <tr key={item.sku}>
                          <td>{item.product} (<code>{item.sku}</code>) {item.unit}</td>
                          <td>
                            <div className="era-row">
                              <input
                                aria-label={`Quantity for ${item.sku}`}
                                type="number"
                                min="0"
                                step={item.allowDecimal ? '0.001' : '1'}
                                required
                                name={`quantity-${item.sku}`}
                                style={{ flex: 1 }}
                              />
                              <button
                                type="button"
                                className="btn-ghost btn-sm"
                                aria-label={`Remove ${item.sku}`}
                                onClick={() => select((current) => current.filter((s) => s !== item.sku))}
                              >
                                Remove
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            </Action>

            {state.documents.map((doc) => {
              const active = expandedDoc === doc.id;
              return (
                <div key={doc.id} className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
                  <button
                    type="button"
                    className="btn-ghost"
                    style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                    aria-expanded={active}
                    onClick={() => setExpandedDoc(active ? '' : doc.id)}
                  >
                    <span>{doc.kind} {doc.reference} &middot; {doc.approved_by ? 'Posted' : 'Awaiting approval'}</span>
                    <span className="era-row">
                      <Badge state={doc.approved_by ? 'synced' : 'pending'}>{doc.approved_by ? 'Posted' : 'Awaiting approval'}</Badge>
                      {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                    </span>
                  </button>
                  {active && (
                    <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                      {doc.purchase_order_id && (
                        <p style={{ margin: 0, color: 'var(--muted)' }}>
                          Purchase order {state.orders.find((order) => order.id === doc.purchase_order_id)?.reference}
                        </p>
                      )}
                      <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                        {doc.lines.map((line) => (
                          <li key={line.sku}>
                            <code>{line.sku}</code> &middot; {line.quantity}
                            {line.onHand !== undefined && ` counted, ${line.onHand} expected`}
                          </li>
                        ))}
                      </ul>
                      {doc.approval_note && <p style={{ margin: 0 }}>{doc.approval_note}</p>}
                      {doc.kind === 'count' && !doc.approved_by && (
                        <Action
                          title="Approve count"
                          run={async (form) => {
                            await request(`${path}/count/${doc.id}/approve`, token, values(form));
                            await load();
                            return 'Count approved';
                          }}
                        >
                          <Field name="reason" label="Reason for approval" />
                        </Action>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </section>
  );
}
