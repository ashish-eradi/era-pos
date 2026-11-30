import { useEffect, useState } from 'react';
import { Lock, Activity, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState, KpiCard } from '@era/ui';
import { Action, Field, request, values } from '../onboarding';
import { localTime, Timeline } from '../support';
import type { History, Ticket } from '../support';

type Queue = {
  operatorId: string;
  stale: Array<{
    merchantId: string;
    merchant: string;
    branch: string;
    register: string;
    registerId: string;
    observedAt: string | null;
    lastAcknowledgedAt: string | null;
  }>;
  tickets: Ticket[];
};
type Diagnostics = {
  status: string;
  observedAt: string | null;
  appVersion: string | null;
  pending: number | null;
  rejected: number | null;
  oldestPendingAt: string | null;
  lastAcknowledgedAt: string | null;
};

function Incident({
  ticket,
  token,
  operatorId,
  refresh,
}: {
  ticket: Ticket;
  token: string;
  operatorId: string;
  refresh: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState<History>();
  const [diagnostics, setDiagnostics] = useState<Diagnostics>();
  const path = `platform/support/tickets/${ticket.id}`;
  const mine = ticket.assigneeId === operatorId;
  const load = async () => setHistory(await request<History>(`${path}/history`, token));
  const changes = !ticket.resolvedAt
    ? !ticket.assigneeId
      ? [['assigned', 'Assign to me']]
      : mine
        ? [
            ['noted', 'Record update'],
            ['resolved', 'Resolve incident'],
          ]
        : []
    : [];

  return (
    <div className="era-card era-stack" style={{ padding: '0.9rem 1.1rem' }}>
      <button
        type="button"
        className="btn-ghost"
        style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{ticket.merchant} &middot; {ticket.branch} &middot; {ticket.register} &middot; {ticket.resolvedAt ? 'Resolved' : ticket.assignee ?? 'Unassigned'}</span>
        <span className="era-row">
          <Badge state={ticket.resolvedAt ? 'synced' : ticket.assignee ? 'info' : 'pending'}>
            {ticket.resolvedAt ? 'Resolved' : ticket.assignee ?? 'Unassigned'}
          </Badge>
          {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </span>
      </button>

      {open && (
        <div className="era-stack" style={{ paddingTop: '0.65rem', borderTop: '1px solid var(--line)' }}>
          <Action title="Load history" run={async () => { await load(); return ''; }} />
          <Timeline history={history} />
          <div className="report-grid">
            {changes.map(([kind, label]) => (
              <Action
                key={kind}
                title={label}
                run={async (form) => {
                  await request(`${path}/events`, token, { kind, message: values(form).message });
                  setDiagnostics(undefined);
                  await Promise.all([load(), refresh()]);
                  return 'Incident updated';
                }}
              >
                <Field name="message" label={kind === 'resolved' ? 'Outcome' : 'Reason'} />
              </Action>
            ))}
          </div>
          {mine && !ticket.resolvedAt && (
            <div className="era-stack">
              <Action
                title="Load approved diagnostics"
                run={async () => {
                  setDiagnostics(undefined);
                  setDiagnostics(await request<Diagnostics>(`${path}/diagnostics`, token));
                  return '';
                }}
              />
              {diagnostics && (
                <div className="era-table-wrap">
                  <table>
                    <tbody>
                      <tr><th>Register status</th><td><Badge state={diagnostics.status === 'active' ? 'synced' : 'pending'}>{diagnostics.status}</Badge></td></tr>
                      <tr><th>Last heartbeat</th><td>{localTime(diagnostics.observedAt)}</td></tr>
                      <tr><th>App version</th><td><code>{diagnostics.appVersion ?? 'Unknown'}</code></td></tr>
                      <tr><th>Last reported queue</th><td>{diagnostics.pending ?? 'Unknown'} pending &middot; {diagnostics.rejected ?? 'Unknown'} rejected</td></tr>
                      <tr><th>Oldest reported pending sale</th><td>{localTime(diagnostics.oldestPendingAt)}</td></tr>
                      <tr><th>Last acknowledged sale</th><td>{localTime(diagnostics.lastAcknowledgedAt)}</td></tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function SupportHome() {
  const [token, setToken] = useState('');
  const [queue, setQueue] = useState<Queue>();
  const [offline, setOffline] = useState<Queue['stale']>();
  const [heartbeatError, setHeartbeatError] = useState(false);
  const [expandedStale, setExpandedStale] = useState('');

  useEffect(() => {
    if (!token) return;
    let active = true;
    const check = async () => {
      try {
        const rows = await request<Queue['stale']>('devices/heartbeat-status', token);
        if (active) {
          setOffline(rows);
          setHeartbeatError(false);
        }
      } catch {
        if (active) setHeartbeatError(true);
      }
    };
    void check();
    const timer = window.setInterval(() => void check(), 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token]);

  async function refresh() {
    setQueue(await request<Queue>('platform/support/queue', token));
  }

  return (
    <section className="console" aria-labelledby="support-title">
      <h2 id="support-title">ERA support</h2>

      {!queue ? (
        <Action
          title="Open support console"
          description="Paste a short-lived support operator token created via create-operator."
          run={async (form) => {
            const access = values(form).token.trim();
            setQueue(await request<Queue>('platform/support/queue', access));
            setToken(access);
            return '';
          }}
        >
          <Field name="token" label="Support access token" type="password" />
        </Action>
      ) : (
        <div className="era-stack">
          <div className="era-between">
            <Badge state="info">Live monitoring (60s poll)</Badge>
            <button
              type="button"
              className="btn-secondary btn-sm"
              onClick={() => {
                setToken('');
                setQueue(undefined);
                setOffline(undefined);
              }}
            >
              <Lock size={14} aria-hidden="true" />Lock console
            </button>
          </div>

          <div className="metric-grid">
            <KpiCard label="Open incidents" value={queue.tickets.filter((t) => !t.resolvedAt).length} />
            <KpiCard label="Stale registers (>3m)" value={queue.stale.length} />
            <KpiCard label="Offline over 15 minutes" value={offline?.length ?? '…'} />
          </div>

          <Card
            title={<span className="era-row"><Activity size={18} aria-hidden="true" /> 15-minute heartbeat monitor</span>}
            actions={
              <Action
                title="Check 15-minute heartbeat alerts"
                run={async () => {
                  const rows = await request<Queue['stale']>('devices/heartbeat-status', token);
                  setOffline(rows);
                  return rows.length ? `${rows.length} offline` : 'All registers reported recently';
                }}
              />
            }
          >
            {heartbeatError && <AlertBanner tone="err">Heartbeat status could not be refreshed.</AlertBanner>}
            {offline?.length ? (
              <div className="era-stack">
                {offline.map((row) => (
                  <AlertBanner key={row.registerId} tone="err">
                    {row.merchant} &middot; {row.branch} &middot; {row.register} &middot; Last heartbeat {localTime(row.observedAt)}
                  </AlertBanner>
                ))}
              </div>
            ) : (
              <p style={{ margin: 0, color: 'var(--muted)' }}>No registers silent for more than 15 minutes.</p>
            )}
          </Card>

          <Card
            title={<span className="era-row"><AlertCircle size={18} aria-hidden="true" /> Stale registers</span>}
            actions={<Action title="Refresh queue" run={async () => { await refresh(); return 'Queue updated'; }} />}
          >
            {!queue.stale.length ? (
              <EmptyState title="No stale registers" description="All paired counters are reporting heartbeats within threshold." />
            ) : (
              <div className="era-stack">
                {queue.stale.map((item) => {
                  const key = `${item.merchantId}/${item.registerId}`;
                  const active = expandedStale === key;
                  return (
                    <div key={key} className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
                      <button
                        type="button"
                        className="btn-ghost"
                        style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                        aria-expanded={active}
                        onClick={() => setExpandedStale(active ? '' : key)}
                      >
                        <span>{item.merchant} &middot; {item.branch} &middot; {item.register}</span>
                        <Badge state="pending">Stale</Badge>
                      </button>
                      {active && (
                        <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                          <p style={{ margin: 0 }}>
                            Last heartbeat {localTime(item.observedAt)} &middot; Last acknowledged sale {localTime(item.lastAcknowledgedAt)}
                          </p>
                          <Action
                            title="Open incident"
                            run={async (form) => {
                              await request('platform/support/tickets', token, {
                                merchantId: item.merchantId,
                                registerId: item.registerId,
                                reason: values(form).reason,
                              });
                              await refresh();
                              return 'Incident opened';
                            }}
                          >
                            <Field name="reason" label="Diagnostic reason" />
                          </Action>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card title="Incidents">
            {!queue.tickets.length ? (
              <EmptyState title="No incidents" description="Open an incident from a stale register to begin diagnostics." />
            ) : (
              <div className="era-stack">
                {queue.tickets.map((ticket) => (
                  <Incident key={ticket.id} ticket={ticket} token={token} operatorId={queue.operatorId} refresh={refresh} />
                ))}
              </div>
            )}
          </Card>
        </div>
      )}
    </section>
  );
}
