import { useRef, useState } from 'react';
import { UserPlus, Edit3, Wallet, ReceiptText, ChevronRight } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState } from '@era/ui';
import { Action, request } from '../onboarding';
import { useMerchantData } from './useMerchantData';

type Customer = { code: string; name: string; email: string | null; phone?: string | null };
type Ledger = {
  country: string;
  limitMinor: string;
  balanceMinor: string;
  entries: Array<{
    kind: 'sale' | 'payment' | 'return';
    reference: string;
    amountMinor: string;
    balanceMinor: string;
    note: string;
    recordedAt: string;
  }>;
};
const rupees = (value: string) => new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(value) / 100);
type Purchase = {
  id: string;
  register: string;
  occurredAt: string;
  currency: string;
  totalMinor: number;
  lines: Array<{ sku: string; product: string; quantity: number; modifiers?: { name: string }[] }>;
};

export function Customers({ path, token, timezone }: { path: string; token: string; timezone: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [editing, setEditing] = useState(false);
  const [revision, refresh] = useState(0);
  const [query, setQuery] = useState('');
  const [selected, select] = useState('');
  const [expandedSale, setExpandedSale] = useState('');

  const directory = useMerchantData<Customer[]>(path, token, revision);
  const customer = directory.data?.find((row) => row.code === selected);
  const ledgerPath = customer ? path + '/' + encodeURIComponent(customer.code) + '/khata' : '';
  const { data: ledger, error: ledgerError } = useMerchantData<Ledger>(ledgerPath, token, revision);
  const history = useMerchantData<Purchase[]>(customer ? path + '/' + encodeURIComponent(customer.code) + '/purchases' : '', token, revision);

  const term = query.trim().toLowerCase();
  const visible = directory.data?.filter((row) => [row.name, row.code, row.email, row.phone].some((value) => value?.toLowerCase().includes(term)));

  async function save(form: FormData, edit: boolean) {
    const { code } = await request<{ code: string }>(path, token, {
      code: edit ? selected : form.get('code'),
      name: form.get('name'),
      email: form.get('email'),
      phone: form.get('phone'),
      edit,
    });
    dialog.current?.close();
    refresh((n) => n + 1);
    select(code);
    setQuery('');
    return 'Customer saved. Download the catalog on the counter to refresh its customer list.';
  }

  const limitNum = Number(ledger?.limitMinor ?? 0);
  const balanceNum = Number(ledger?.balanceMinor ?? 0);
  const utilization = limitNum > 0 ? Math.min(100, Math.max(0, Math.round((balanceNum / limitNum) * 100))) : 0;

  return (
    <div className="era-stack">
      <dialog ref={dialog} aria-label={editing ? 'Edit customer' : 'Add customer'}>
        <Action key={(editing ? selected : 'new') + revision} title={editing ? 'Save changes' : 'Create customer'} run={(form) => save(form, editing)}>
          {!editing && (
            <label>
              Customer code
              <input name="code" required pattern="[A-Za-z0-9][A-Za-z0-9\-]{0,31}" maxLength={32} />
            </label>
          )}
          <label>Name<input name="name" defaultValue={editing ? customer?.name : ''} required maxLength={120} /></label>
          <label>Email (optional)<input name="email" defaultValue={editing ? (customer?.email ?? '') : ''} type="email" maxLength={254} /></label>
          <label>Phone (optional)<input name="phone" type="tel" defaultValue={editing ? (customer?.phone ?? '') : ''} maxLength={24} /></label>
        </Action>
        <div style={{ marginTop: '0.75rem', display: 'flex', justifyContent: 'flex-end' }}>
          <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>Close</button>
        </div>
      </dialog>

      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(16rem, 0.75fr) minmax(0, 1.45fr)', gap: '1rem', alignItems: 'start' }}>
        <Card
          title="Customer directory"
          actions={
            <button type="button" className="btn-sm" onClick={() => { setEditing(false); dialog.current?.showModal(); }}>
              <UserPlus size={15} aria-hidden="true" />Add customer
            </button>
          }
        >
          <div className="era-stack">
            <label>
              Find customer
              <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Name, code, email or phone" />
            </label>
            {directory.error && <AlertBanner tone="err">{directory.error}</AlertBanner>}
            <div className="era-stack" style={{ gap: '0.45rem' }}>
              {visible?.map((row) => (
                <button
                  key={row.code}
                  type="button"
                  className="btn-secondary"
                  aria-pressed={row.code === selected}
                  onClick={() => select(row.code)}
                  style={{
                    justifyContent: 'space-between',
                    borderColor: row.code === selected ? 'var(--pine)' : undefined,
                    background: row.code === selected ? 'var(--pine-soft)' : undefined,
                  }}
                >
                  <span>{row.name} &middot; {row.code}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>
              ))}
              {visible?.length === 0 && (
                <EmptyState title="No matching customers" description="Add a customer or clear your search filter." />
              )}
            </div>
          </div>
        </Card>

        {customer ? (
          <section className="era-stack">
            <Card
              title={customer.name}
              subtitle={`${customer.code}${customer.email ? ` · ${customer.email}` : ''}${customer.phone ? ` · ${customer.phone}` : ''}`}
              actions={
                <button type="button" className="btn-secondary btn-sm" onClick={() => { setEditing(true); dialog.current?.showModal(); }}>
                  <Edit3 size={14} aria-hidden="true" />Edit customer
                </button>
              }
            >
              {ledgerError && <AlertBanner tone="err">{ledgerError}</AlertBanner>}
              {ledger?.country === 'IN' && (
                <section key={customer.code} className="era-stack">
                  <div className="era-between">
                    <div className="era-row">
                      <Wallet size={18} aria-hidden="true" />
                      <strong>Khata</strong>
                    </div>
                    <Badge state={balanceNum > limitNum && limitNum > 0 ? 'rejected' : 'info'}>
                      {balanceNum < 0 ? 'Customer credit' : 'Balance due'} {rupees(String(Math.abs(balanceNum)))} &middot; Credit limit {rupees(ledger.limitMinor)}
                    </Badge>
                  </div>

                  {limitNum > 0 && (
                    <div style={{ background: 'var(--surface-2)', borderRadius: 'var(--r-pill)', height: '8px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${utilization}%`,
                          height: '100%',
                          background: utilization > 85 ? 'var(--err-fg)' : 'var(--pine)',
                        }}
                      />
                    </div>
                  )}

                  <div className="report-grid">
                    <Action
                      title="Set credit limit"
                      run={async (form) => {
                        await request(ledgerPath, token, { kind: 'limit', amountMinor: Math.round(Number(form.get('limit')) * 100) });
                        refresh((n) => n + 1);
                        return 'Credit limit saved.';
                      }}
                    >
                      <label>
                        Limit in rupees
                        <input key={ledger.limitMinor} name="limit" type="number" min="0" step=".01" required defaultValue={Number(ledger.limitMinor) / 100} />
                      </label>
                    </Action>

                    <Action
                      title="Record repayment"
                      run={async (form) => {
                        await request(ledgerPath, token, { kind: 'payment', amountMinor: Math.round(Number(form.get('payment')) * 100), note: form.get('reference') });
                        refresh((n) => n + 1);
                        return 'Repayment recorded.';
                      }}
                    >
                      <label>Amount received in rupees<input name="payment" type="number" min=".01" step=".01" required /></label>
                      <label>Receipt or bank reference<input name="reference" required maxLength={120} /></label>
                    </Action>
                  </div>

                  {ledger.entries.length ? (
                    <div className="era-table-wrap">
                      <table>
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th>Entry</th>
                            <th>Reference</th>
                            <th>Amount</th>
                            <th>Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ledger.entries.map((entry) => (
                            <tr key={entry.kind + '/' + entry.reference}>
                              <td>{new Date(entry.recordedAt).toLocaleString(undefined, { timeZone: timezone })}</td>
                              <td><Badge state={entry.kind === 'payment' ? 'synced' : 'info'}>{entry.kind}</Badge></td>
                              <td>{entry.note || entry.reference}</td>
                              <td>{rupees(entry.amountMinor)}</td>
                              <td><strong>{rupees(entry.balanceMinor)}</strong></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p style={{ margin: 0, color: 'var(--muted)' }}>No Khata transactions yet.</p>
                  )}
                </section>
              )}
            </Card>

            <Card title={<span className="era-row"><ReceiptText size={18} aria-hidden="true" /> Purchase history</span>}>
              {history.error && <AlertBanner tone="err">{history.error}</AlertBanner>}
              {!history.error && !history.data && <p role="status">Loading purchases…</p>}
              {history.data?.length === 0 && <EmptyState title="No synced purchases" description="Counter purchases linked to this customer will appear here." />}
              <div className="era-stack" style={{ gap: '0.65rem' }}>
                {history.data?.map((sale) => {
                  const key = sale.register + '/' + sale.id;
                  const open = expandedSale === key;
                  return (
                    <div key={key} className="era-card" style={{ padding: '0.85rem 1rem' }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                        aria-expanded={open}
                        onClick={() => setExpandedSale(open ? '' : key)}
                      >
                        <span>
                          {new Date(sale.occurredAt).toLocaleString(undefined, { timeZone: timezone })} &middot;{' '}
                          {new Intl.NumberFormat(undefined, { style: 'currency', currency: sale.currency }).format(sale.totalMinor / 100)}
                        </span>
                        <span style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{open ? 'Hide items' : 'View items'}</span>
                      </button>
                      {open && (
                        <div style={{ marginTop: '0.6rem', paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                          <p style={{ margin: '0 0 0.4rem', fontSize: '0.86rem', color: 'var(--muted)' }}>
                            Receipt <code>{sale.id}</code> &middot; Register {sale.register}
                          </p>
                          <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                            {sale.lines.map((line) => (
                              <li key={line.sku}>
                                {line.quantity} &times; {[line.product, ...(line.modifiers ?? []).map((m) => m.name)].join(' · ')}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          </section>
        ) : (
          <EmptyState
            title="Select a customer"
            description="Choose a customer from the directory to view Khata credit limits, record repayments, and inspect purchase history."
          />
        )}
      </div>
    </div>
  );
}
