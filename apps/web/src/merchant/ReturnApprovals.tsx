import { useState } from 'react';
import { RefreshCw, Undo2, ChevronDown, ChevronUp } from 'lucide-react';
import { returnTenderLabel } from '@era/contracts';
import type { ReturnReceipt } from '@era/contracts';
import { AlertBanner, Badge, Card, EmptyState, SkeletonBlock } from '@era/ui';
import { useMerchantData } from './useMerchantData';
import { Action, request } from '../onboarding';

export function ReturnApprovals({ path, token }: { path: string; token: string }) {
  type Entry = ReturnReceipt & { registerId: string; requestedAt: string };
  const [revision, refresh] = useState(0);
  const [expanded, setExpanded] = useState('');
  const { data, error } = useMerchantData<Entry[]>(path, token, revision, 30000);
  const returns = data ?? [];

  return (
    <Card
      title={<span className="era-row"><Undo2 size={18} aria-hidden="true" /> Return approvals</span>}
      subtitle="Review same-store and cross-branch return/exchange requests grouped by counter."
      actions={
        <button type="button" className="btn-secondary" onClick={() => refresh((value) => value + 1)}>
          <RefreshCw size={15} aria-hidden="true" />Refresh returns
        </button>
      }
    >
      <div className="era-stack">
        {error ? (
          <AlertBanner tone="err">{error}</AlertBanner>
        ) : !data ? (
          <SkeletonBlock label="Loading returns..." />
        ) : (
          !returns.length && <EmptyState title="No returns for this branch" description="Counter return and exchange requests awaiting approval will appear here." />
        )}

        {[...new Set(returns.map((item) => item.registerId))].map((register) => (
          <section key={register} className="era-stack">
            <h4 style={{ margin: 0, color: 'var(--muted)' }}>Register {register}</h4>
            {returns
              .filter((item) => item.registerId === register)
              .map((item) => {
                const waiting = ['requested', 'pending_refund'].includes(item.status);
                const waitMinutes = Math.max(0, Math.floor((Date.now() - Date.parse(item.requestedAt)) / 60000));
                const active = expanded === item.id;

                return (
                  <div key={item.id} className="era-card era-stack" style={{ padding: '0.9rem 1.1rem' }}>
                    <button
                      type="button"
                      className="btn-ghost"
                      style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                      aria-expanded={active}
                      onClick={() => setExpanded(active ? '' : item.id)}
                    >
                      <span>
                        {item.id} &middot; {item.status} {waiting && `· Waiting ${waitMinutes} min`}
                      </span>
                      <span className="era-row">
                        <Badge state={item.status}>{item.status}</Badge>
                        {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                      </span>
                    </button>

                    {active && (
                      <div className="era-stack" style={{ paddingTop: '0.65rem', borderTop: '1px solid var(--line)' }}>
                        {item.crossStore && (
                          <Badge state="info">
                            Sold at {item.crossStore.soldAt} &middot; Returned at {item.crossStore.returnedAt}
                          </Badge>
                        )}
                        <p style={{ margin: 0 }}>
                          Original receipt <code>{item.saleId}</code> &middot; {item.reason}
                        </p>
                        <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                          {item.lines.map((line) => (
                            <li key={line.sku}>
                              {[line.product, ...(line.modifiers ?? []).map((m) => m.name)].join(' · ')} &times; {line.quantity} &middot;{' '}
                              <Badge state={line.disposition === 'damaged' ? 'rejected' : 'synced'}>{line.disposition}</Badge>
                            </li>
                          ))}
                        </ul>
                        {item.replacement && (
                          <p style={{ margin: 0 }}>
                            Replacement {item.replacement.product} &times; {item.replacement.quantity}
                          </p>
                        )}
                        <p style={{ margin: 0, fontWeight: 700 }}>
                          {item.tender === 'credit' ? 'Khata adjustment' : item.differenceMinor < 0 ? 'Refund' : 'Collect'}{' '}
                          {new Intl.NumberFormat(undefined, { style: 'currency', currency: item.currency }).format(Math.abs(item.differenceMinor) / 100)} &middot;{' '}
                          {returnTenderLabel(item)}
                        </p>
                        {item.decline && <AlertBanner tone="err">Decline reason: {item.decline.reason}</AlertBanner>}
                        <div className="report-grid">
                          {waiting && (
                            <Action
                              title={item.status === 'requested' ? 'Approve return' : 'Check provider refund'}
                              run={async (form) => {
                                const result = await request<ReturnReceipt>(
                                  `${path}/${item.id}/approve`,
                                  token,
                                  item.tender === 'card' && item.differenceMinor !== 0
                                    ? { cardAdjustmentReference: String(form.get('reference')).trim().toUpperCase() }
                                    : {},
                                );
                                refresh((value) => value + 1);
                                return result.status;
                              }}
                            >
                              {item.tender === 'card' && item.differenceMinor !== 0 && (
                                <label>
                                  Approved terminal {item.differenceMinor < 0 ? 'refund' : 'charge'} slip or RRN
                                  <input name="reference" required maxLength={32} />
                                </label>
                              )}
                            </Action>
                          )}
                          {item.status === 'requested' && (
                            <Action
                              title="Decline return"
                              run={async (form) => {
                                await request(`${path}/${item.id}/decline`, token, { reason: form.get('reason') });
                                refresh((value) => value + 1);
                                return 'Return declined';
                              }}
                            >
                              <label>Decline reason<input name="reason" required maxLength={500} /></label>
                            </Action>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
          </section>
        ))}
      </div>
    </Card>
  );
}
