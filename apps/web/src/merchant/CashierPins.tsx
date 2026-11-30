import { useState } from 'react';
import { KeyRound, ChevronDown, ChevronUp } from 'lucide-react';
import { AlertBanner, Badge, Card } from '@era/ui';
import { Action, request } from '../onboarding';
import { useMerchantData } from './useMerchantData';

export function CashierPins({ path, token }: { path: string; token: string }) {
  const [revision, setRevision] = useState(0);
  const [expanded, setExpanded] = useState('');
  const { data, error } = useMerchantData<Array<{ id: string; name: string; role: string; enabled: boolean }>>(path, token, revision);

  return (
    <Card title={<span className="era-row"><KeyRound size={18} aria-hidden="true" /> Cashier PIN access</span>} subtitle="Manage 6-digit offline unlock PINs for branch staff.">
      <div className="era-stack">
        {error && <AlertBanner tone="err">{error}</AlertBanner>}
        {data?.map((person) => {
          const active = expanded === person.id;
          return (
            <div key={person.id} className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
              <button
                type="button"
                className="btn-ghost"
                style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                aria-expanded={active}
                onClick={() => setExpanded(active ? '' : person.id)}
              >
                <span>{person.name} &middot; {person.role}</span>
                <span className="era-row">
                  <Badge state={person.enabled ? 'synced' : 'draft'}>{person.enabled ? 'PIN enabled' : 'No PIN'}</Badge>
                  {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </span>
              </button>
              {active && (
                <div className="report-grid" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                  <Action
                    title="Set cashier PIN"
                    run={async (form) => {
                      await request(path, token, { id: person.id, pin: form.get('pin') });
                      setRevision((n) => n + 1);
                      return 'Saved. Refresh staff on the counter to use the new PIN.';
                    }}
                  >
                    <label>
                      Six-digit PIN
                      <input name="pin" type="password" pattern="[0-9]{6}" inputMode="numeric" maxLength={6} autoComplete="new-password" required />
                    </label>
                  </Action>
                  {person.enabled && (
                    <Action
                      title="Disable PIN"
                      run={async () => {
                        await request(path, token, { id: person.id, pin: null });
                        setRevision((n) => n + 1);
                        return 'PIN disabled';
                      }}
                    />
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
