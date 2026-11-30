import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import { Undo2, RefreshCw, Printer, XCircle, ArrowRightLeft } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState } from '@era/ui';
import { returnTenderLabel } from '@era/contracts';
import type { ReturnReceipt, ReturnRequest } from '@era/contracts';

export function Returns({ open, initialId }: { open: boolean; initialId: string }) {
  const [rows, setRows] = useState<Array<{ draft: ReturnRequest; receipt: ReturnReceipt | null }>>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [showRegisterId, setShowRegisterId] = useState(false);

  useEffect(() => {
    void window.counter.returns().then(setRows).catch(() => setError('Could not load returns'));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Return request failed');
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const replacement = String(data.get('replacement')).trim();
    const draft: ReturnRequest = {
      id: crypto.randomUUID(),
      saleId: String(data.get('saleId')).trim(),
      ...(data.get('saleRegisterId') && { saleRegisterId: String(data.get('saleRegisterId')).trim() }),
      lines: [
        {
          sku: String(data.get('sku')).trim(),
          quantity: Number(data.get('quantity')),
          disposition: data.get('disposition') === 'damaged' ? 'damaged' : 'sellable',
        },
      ],
      reason: String(data.get('reason')).trim(),
      ...(replacement && { replacement: { sku: replacement, quantity: Number(data.get('replacementQuantity')) } }),
    };
    void run(async () => {
      try {
        setRows(await window.counter.changeReturn(draft.id, 'create', draft));
      } finally {
        setRows(await window.counter.returns());
      }
      form.reset();
    });
  }

  return (
    <section className="era-stack" aria-label="Receipt returns and exchanges">
      {error && <AlertBanner tone="err">{error}</AlertBanner>}

      <div className="counter-split-grid">
        <Card
          title={<span className="era-row"><Undo2 size={18} aria-hidden="true" /> Receipt returns and exchanges</span>}
          subtitle="Use a synced receipt from any branch of this merchant."
        >
          {!open ? (
            <AlertBanner tone="warn">Open a shift to request a return.</AlertBanner>
          ) : (
            <form onSubmit={submit} className="era-stack">
              <fieldset disabled={busy} style={{ margin: 0, padding: 0, border: 0, boxShadow: 'none' }}>
                <label>
                  Original receipt ID
                  <input name="saleId" defaultValue={initialId} required placeholder="Paste receipt UUID" />
                </label>

                <div>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setShowRegisterId((v) => !v)}>
                    {showRegisterId ? 'Hide original register ID' : 'Add the original register ID (if requested)'}
                  </button>
                  {showRegisterId && (
                    <label style={{ marginTop: '0.4rem' }}>
                      Original register ID
                      <input name="saleRegisterId" maxLength={120} />
                    </label>
                  )}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '0.75rem' }}>
                  <label>Return SKU<input name="sku" required /></label>
                  <label>Quantity<input name="quantity" type="number" min="0.001" step="0.001" max="1000" defaultValue="1" required /></label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '0.8fr 1.2fr', gap: '0.75rem' }}>
                  <label>
                    Condition
                    <select name="disposition">
                      <option value="sellable">Sellable</option>
                      <option value="damaged">Damaged</option>
                    </select>
                  </label>
                  <label>Reason<input name="reason" maxLength={500} required /></label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '0.75rem', padding: '0.75rem', background: 'var(--surface-2)', borderRadius: 'var(--r-sm)' }}>
                  <label>Replacement SKU (optional)<input name="replacement" /></label>
                  <label>Replacement quantity<input name="replacementQuantity" type="number" min="0.001" step="0.001" max="1000" defaultValue="1" /></label>
                </div>

                <button>
                  <ArrowRightLeft size={16} aria-hidden="true" /> Request return
                </button>
              </fieldset>
            </form>
          )}
        </Card>

        <Card
          title="Return requests"
          subtitle="Track manager approval, refunds, and printable return slips."
        >
          {!rows.length ? (
            <EmptyState
              icon={<Undo2 size={24} aria-hidden="true" />}
              title="No return requests yet"
              description="Submitted return and exchange requests will appear here with live manager approval status."
            />
          ) : (
            <div className="era-stack">
              {rows.map(({ draft, receipt }) => {
                const status = receipt?.status;
                const difference = receipt?.differenceMinor ?? 0;
                const amount =
                  receipt &&
                  new Intl.NumberFormat(undefined, { style: 'currency', currency: receipt.currency }).format(Math.abs(difference) / 100);
                return (
                  <article key={draft.id} className="era-card" style={{ padding: '1rem' }}>
                    <div className="era-between" style={{ marginBottom: '0.5rem' }}>
                      <strong>{draft.lines.map(({ sku }) => sku).join(', ')}</strong>
                      <Badge state={status ?? 'pending'}>{status ?? 'Unconfirmed request'}</Badge>
                    </div>
                    <p style={{ margin: '0.2rem 0', fontSize: '0.84rem', color: 'var(--muted)' }}>
                      Return ID <code>{draft.id}</code>
                    </p>
                    <p style={{ margin: '0.3rem 0' }}>{draft.reason}</p>
                    {receipt?.crossStore && (
                      <Badge state="info">
                        Sold at {receipt.crossStore.soldAt} &rarr; Returned at {receipt.crossStore.returnedAt}
                      </Badge>
                    )}
                    {receipt && (
                      <p style={{ margin: '0.5rem 0', fontWeight: 650 }}>
                        {receipt.tender === 'credit'
                          ? 'Khata adjustment'
                          : difference < 0
                            ? 'Refund'
                            : difference > 0
                              ? 'Collect'
                              : 'Even exchange'}{' '}
                        {amount} &middot; {returnTenderLabel(receipt)}
                      </p>
                    )}
                    {receipt?.decline && <AlertBanner tone="err">Declined by manager: {receipt.decline.reason}</AlertBanner>}
                    {status === 'requested' && (
                      <AlertBanner tone="warn">Ask the manager to approve this return in the merchant workspace.</AlertBanner>
                    )}
                    <div className="era-row" style={{ marginTop: '0.65rem' }}>
                      {(!status || status === 'requested' || status === 'pending_refund') && (
                        <>
                          <button
                            type="button"
                            className="btn-secondary btn-sm"
                            disabled={busy}
                            onClick={() => void run(async () => setRows(await window.counter.changeReturn(draft.id, 'get')))}
                          >
                            <RefreshCw size={14} aria-hidden="true" /> Check status
                          </button>
                          {!status && (
                            <button
                              type="button"
                              className="btn-sm"
                              disabled={busy}
                              onClick={() => void run(async () => setRows(await window.counter.changeReturn(draft.id, 'create')))}
                            >
                              Retry request
                            </button>
                          )}
                          {status !== 'pending_refund' && (
                            <button
                              type="button"
                              className="btn-ghost btn-sm"
                              disabled={busy}
                              onClick={() => void run(async () => setRows(await window.counter.changeReturn(draft.id, 'cancel')))}
                            >
                              <XCircle size={14} aria-hidden="true" /> Cancel request
                            </button>
                          )}
                        </>
                      )}
                      {status === 'complete' && (
                        <button type="button" className="btn-sm" disabled={busy} onClick={() => void run(() => window.counter.printReturn(draft.id))}>
                          <Printer size={14} aria-hidden="true" /> Print return receipt
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </Card>
      </div>
    </section>
  );
}
