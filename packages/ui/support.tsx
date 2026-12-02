import { Badge } from './components/Badge';

export type Ticket = {
  id: string;
  merchant: string;
  branch: string;
  register: string;
  assignee: string | null;
  assigneeId: string | null;
  resolvedAt: string | null;
};
export type History = {
  events: Array<{ id: string; kind: string; actor: string; message: string; occurredAt: string }>;
  grants: Array<{ id: string; operator: string; expiresAt: string; active: boolean; reason: string }>;
};

export function localTime(value: string | null) {
  return value ? new Date(value).toLocaleString() : 'Never observed';
}

export function Timeline({ history }: { history?: History }) {
  if (!history) return null;
  return (
    <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '0.6rem' }}>
      {history.events.map((item) => (
        <li key={item.id} className="era-card" style={{ padding: '0.75rem 0.9rem' }}>
          <div className="era-between" style={{ marginBottom: '0.25rem' }}>
            <Badge state={item.kind === 'resolved' ? 'synced' : 'info'}>{item.kind.replaceAll('_', ' ')}</Badge>
            <small style={{ color: 'var(--muted)' }}>{item.actor} &middot; {localTime(item.occurredAt)}</small>
          </div>
          <div>{item.message}</div>
        </li>
      ))}
    </ol>
  );
}
