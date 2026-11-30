import { useState } from 'react';
import { MonitorCheck } from 'lucide-react';
import { Badge, Card } from '@era/ui';
import { Action, request } from '../onboarding';

type Register = { id: string; name: string; action: 'open' | 'close' | null; applied_at: string | null };

export function BranchShifts({ path, token }: { path: string; token: string }) {
  const [rows, setRows] = useState<Register[]>([]);
  const [id, setId] = useState(() => crypto.randomUUID());
  const load = async () => setRows(await request<Register[]>(path, token));
  const closing = rows.some((row) => row.action === 'open');
  const targets = closing ? rows.filter((row) => row.action === 'open') : rows;

  return (
    <Card title={<span className="era-row"><MonitorCheck size={18} aria-hidden="true" /> Branch shift</span>} subtitle="Coordinate shift open and close commands across paired branch counters.">
      <div className="era-stack">
        <Action title="Load counter status" run={async () => { await load(); return ''; }} />
        {rows.length > 0 && (
          <div className="era-stack" style={{ gap: '0.45rem' }}>
            {rows.map((row) => (
              <div key={row.id} className="register-row">
                <strong>{row.name}</strong>
                <Badge state={row.action ? (row.applied_at ? 'synced' : 'pending') : 'info'}>
                  {row.action ? `${row.action} ${row.applied_at ? 'applied' : 'awaiting counter'}` : 'Independent shift'}
                </Badge>
              </div>
            ))}
          </div>
        )}
        {!!targets.length && (
          <Action
            title={closing ? 'Close branch shift' : 'Open branch shift'}
            run={async (form) => {
              const amounts = Object.fromEntries(targets.map((row) => [row.id, Number(form.get(row.id))]));
              await request(path, token, { id, action: closing ? 'close' : 'open', amounts });
              setId(crypto.randomUUID());
              await load();
              return 'Sent to counters for their next heartbeat.';
            }}
          >
            {targets.map((row) => (
              <label key={row.id}>
                {row.name} &middot; {closing ? 'Counted cash' : 'Opening cash'} (minor units)
                <input name={row.id} type="number" min="0" required />
              </label>
            ))}
          </Action>
        )}
      </div>
    </Card>
  );
}
