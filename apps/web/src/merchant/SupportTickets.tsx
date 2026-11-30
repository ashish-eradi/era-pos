import { useState } from 'react';
import { LifeBuoy, ChevronDown, ChevronUp } from 'lucide-react';
import { Badge, Card, EmptyState } from '@era/ui';
import { Action, Field, request, values } from '../onboarding';
import { localTime, Timeline } from '../support';
import type { History, Ticket } from '../support';

function Incident({ ticket, path, token }: { ticket: Ticket; path: string; token: string }) {
  const [history, setHistory] = useState<History>();
  const [open, setOpen] = useState(false);
  const resource = `${path}/${ticket.id}`;
  const load = async () => setHistory(await request<History>(`${resource}/history`, token));

  return (
    <div className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
      <button
        type="button"
        className="btn-ghost"
        style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        <span>{ticket.branch} &middot; {ticket.register} &middot; {ticket.resolvedAt ? 'Resolved' : ticket.assignee ?? 'Unassigned'}</span>
        <span className="era-row">
          <Badge state={ticket.resolvedAt ? 'synced' : ticket.assignee ? 'info' : 'pending'}>
            {ticket.resolvedAt ? 'Resolved' : ticket.assignee ?? 'Unassigned'}
          </Badge>
          {open ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
        </span>
      </button>

      {open && (
        <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
          <Action title="Load support history" run={async () => { await load(); return ''; }} />
          <Timeline history={history} />
          {ticket.assignee && !ticket.resolvedAt && (
            <Action
              title="Grant diagnostic access"
              run={async (form) => {
                const data = values(form);
                await request(`${resource}/grants`, token, { reason: data.reason, minutes: Number(data.minutes) });
                await load();
                return 'Access granted';
              }}
            >
              <p style={{ margin: 0 }}>{ticket.assignee} can view diagnostics for {ticket.register} only.</p>
              <Field name="reason" label="Approval reason" />
              <Field name="minutes" label="Minutes of access (1–60)" type="number" initial="30" />
            </Action>
          )}
          {history?.grants.map((grant) => (
            <div key={grant.id} className="era-card era-stack" style={{ padding: '0.75rem' }}>
              <p style={{ margin: 0 }}>
                {grant.operator} &middot; {grant.reason} &middot;{' '}
                <Badge state={grant.active ? 'synced' : 'draft'}>
                  {grant.active ? `Expires ${localTime(grant.expiresAt)}` : 'Inactive'}
                </Badge>
              </p>
              {grant.active && (
                <Action
                  title="Revoke access"
                  run={async (form) => {
                    await request(`${resource}/grants/${grant.id}/revoke`, token, { reason: values(form).reason });
                    await load();
                    return 'Access revoked';
                  }}
                >
                  <Field name="reason" label="Revocation reason" />
                </Action>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function SupportTickets({ merchantId, token }: { merchantId: string; token: string }) {
  const [tickets, setTickets] = useState<Ticket[]>();
  const path = `merchants/${merchantId}/support/tickets`;

  return (
    <Card title={<span className="era-row"><LifeBuoy size={18} aria-hidden="true" /> Support incidents and access</span>} subtitle="Review register health incidents and authorize time-limited diagnostic sessions.">
      <div className="era-stack">
        <Action title="Load support incidents" run={async () => { setTickets(await request<Ticket[]>(path, token)); return ''; }} />
        {tickets?.length === 0 && <EmptyState title="No support incidents" description="Active and past support cases for your store will appear here." />}
        {tickets?.map((ticket) => <Incident key={ticket.id} ticket={ticket} path={path} token={token} />)}
      </div>
    </Card>
  );
}
