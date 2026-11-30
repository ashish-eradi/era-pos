import { useRef, useState } from 'react';
import { Lock, ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { Badge, Card, EmptyState, KpiCard } from '@era/ui';
import { Action, Field, request, values } from '../onboarding';
import { BillingConsole } from './BillingConsole';
import type { BillingAccess } from './BillingConsole';

type Trial = {
  merchantId: string;
  name: string;
  plan: string;
  country: string;
  ownerEmail: string;
  branchLimit: number;
  registerLimit: number;
  ownerAccepted: boolean;
  pairedRegisters: number;
  branches: Array<{ id: string; name: string; storeType: string }>;
};

function StoreType({ initial = 'mixed' }: { initial?: string }) {
  return (
    <label>
      Store type
      <select name="storeType" defaultValue={initial}>
        <option value="mixed">General / Mixed retail</option>
        <option value="apparel">Apparel &amp; footwear</option>
        <option value="stationery">Stationery</option>
        <option value="home_goods">Home goods</option>
        <option value="packaged_grocery">Packaged grocery</option>
      </select>
    </label>
  );
}

export function PlatformHome() {
  const [page, setPage] = useState('Merchant directory');
  const [search, setSearch] = useState('');
  const [token, setToken] = useState('');
  const [billing, setBilling] = useState<BillingAccess>();
  const [trials, setTrials] = useState<Trial[]>([]);
  const [expanded, setExpanded] = useState('');
  const retry = useRef<{ details: string; id: string } | undefined>(undefined);

  async function refresh(access: string) {
    setTrials(await request<Trial[]>('platform/trials', access));
  }

  const term = search.trim().toLowerCase();
  const matching = trials.filter((t) => [t.name, t.merchantId, t.ownerEmail].some((v) => v.toLowerCase().includes(term)));

  return (
    <section className="console" aria-labelledby="platform-title">
      <h2 id="platform-title">ERA operations</h2>

      {!token ? (
        <Action
          title="Open operations console"
          description="Paste a short-lived admin or finance operator token created via create-operator."
          run={async (form) => {
            const access = values(form).token.trim();
            const permissions = await request<BillingAccess>('platform/billing', access);
            if (permissions.role === 'admin') await refresh(access);
            setPage(permissions.role === 'finance' ? 'Billing' : 'Merchant directory');
            setBilling(permissions);
            setToken(access);
            return '';
          }}
        >
          <Field name="token" label="Operator access token" type="password" />
        </Action>
      ) : (
        <div className="era-stack">
          <div className="era-between">
            <nav className="tabs" aria-label="Operations sections" style={{ border: 0, padding: 0 }}>
              {(billing?.role === 'admin' ? ['Merchant directory', 'New trial', 'Billing and offboarding'] : ['Billing']).map((name) => (
                <button key={name} aria-current={name === page ? 'page' : undefined} onClick={() => setPage(name)}>
                  {name}
                </button>
              ))}
            </nav>
            <div className="era-row">
              <Badge state="info">{billing?.role}</Badge>
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={() => {
                  setToken('');
                  setTrials([]);
                  setBilling(undefined);
                }}
              >
                <Lock size={14} aria-hidden="true" />Lock console
              </button>
            </div>
          </div>

          {billing && page.startsWith('Billing') && (
            <BillingConsole
              token={token}
              access={billing}
              refresh={async () => {
                setBilling(await request<BillingAccess>('platform/billing', token));
              }}
            />
          )}

          {billing?.role === 'admin' && (
            <>
              {page === 'New trial' && (
                <Card title="Provision new merchant trial" subtitle="Set initial allowances, country currency, and owner contact.">
                  <Action
                    title="Create trial"
                    run={async (form) => {
                      const data = values(form);
                      const details = JSON.stringify(data);
                      if (retry.current?.details !== details) retry.current = { details, id: crypto.randomUUID() };
                      await request('platform/trials', token, {
                        ...data,
                        requestId: retry.current.id,
                        branchLimit: Number(data.branchLimit),
                        registerLimit: Number(data.registerLimit),
                      });
                      await refresh(token);
                      setPage('Merchant directory');
                      return 'Trial saved';
                    }}
                  >
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.75rem' }}>
                      <Field name="name" label="Display name" />
                      <Field name="legalName" label="Legal name" />
                      <Field name="email" label="Owner email" type="email" />
                      <label>
                        Country
                        <select name="country">
                          <option value="IN">India</option>
                          <option value="US">United States</option>
                        </select>
                      </label>
                      <Field name="plan" label="Plan code" initial="pilot" />
                      <Field name="branchLimit" label="Branch allowance" type="number" initial="1" />
                      <Field name="registerLimit" label="Register allowance" type="number" initial="1" />
                    </div>
                  </Action>
                </Card>
              )}

              {page === 'Merchant directory' && (
                <div className="era-stack">
                  <div className="metric-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))' }}>
                    <KpiCard label="Total merchants" value={trials.length} />
                    <KpiCard label="Waiting owner" value={trials.filter((t) => !t.ownerAccepted).length} />
                    <KpiCard label="Needs branch/register" value={trials.filter((t) => t.ownerAccepted && (!t.branches.length || !t.pairedRegisters)).length} />
                    <KpiCard label="Live & paired" value={trials.filter((t) => t.ownerAccepted && t.branches.length > 0 && t.pairedRegisters > 0).length} />
                  </div>

                  <Card
                    title="Merchant directory"
                    actions={
                      <Action title="Refresh trials" run={async () => { await refresh(token); return 'Trials updated'; }} />
                    }
                  >
                    <div className="era-stack">
                      <div className="era-row" style={{ alignItems: 'end' }}>
                        <label style={{ flex: 1 }}>
                          <span><Search size={14} aria-hidden="true" /> Find merchant</span>
                          <input type="search" value={search} placeholder="Business name, merchant ID or owner email" onChange={(e) => setSearch(e.target.value)} />
                        </label>
                        {search && (
                          <button type="button" className="btn-secondary" onClick={() => setSearch('')}>
                            <X size={15} aria-hidden="true" />Clear search
                          </button>
                        )}
                      </div>

                      {!trials.length ? (
                        <EmptyState
                          title="No merchant accounts yet"
                          description="Create your first pilot trial to begin onboarding."
                          action={
                            <button type="button" onClick={() => setPage('New trial')}>Create trial</button>
                          }
                        />
                      ) : !matching.length ? (
                        <EmptyState
                          title={`No merchants match "${search}"`}
                          description="Check spelling or clear the search filter to see all trials."
                          action={
                            <button type="button" className="btn-secondary" onClick={() => setSearch('')}>Clear search</button>
                          }
                        />
                      ) : (
                        <div className="era-stack">
                          {matching.map((trial) => {
                            const path = `platform/trials/${trial.merchantId}`;
                            const active = expanded === trial.merchantId;
                            const nextStep = !trial.ownerAccepted
                              ? 'Next step: issue the owner invitation'
                              : !trial.branches.length
                                ? 'Next step: create a branch'
                                : !trial.pairedRegisters
                                  ? 'Next step: pair a register'
                                  : 'Onboarding complete';

                            return (
                              <div key={trial.merchantId} className="era-card era-stack" style={{ padding: '0.95rem 1.15rem' }}>
                                <button
                                  type="button"
                                  className="btn-ghost"
                                  style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                                  aria-expanded={active}
                                  onClick={() => setExpanded(active ? '' : trial.merchantId)}
                                >
                                  <span>{trial.name} &middot; {trial.country} &middot; {trial.ownerAccepted ? 'Owner joined' : 'Waiting for owner'}</span>
                                  <span className="era-row">
                                    <Badge state={trial.pairedRegisters ? 'synced' : trial.ownerAccepted ? 'info' : 'pending'}>
                                      {trial.pairedRegisters ? 'Live' : trial.ownerAccepted ? 'Onboarding' : 'Invited'}
                                    </Badge>
                                    {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                                  </span>
                                </button>

                                {active && (
                                  <div className="era-stack" style={{ paddingTop: '0.75rem', borderTop: '1px solid var(--line)' }}>
                                    <div className="era-between">
                                      <span>Merchant ID <code>{trial.merchantId}</code></span>
                                      <Badge state="info">{trial.plan} plan &middot; {trial.branches.length}/{trial.branchLimit} branches &middot; {trial.pairedRegisters}/{trial.registerLimit} registers paired</Badge>
                                    </div>
                                    <p style={{ margin: 0, fontWeight: 600, color: 'var(--pine)' }}>{nextStep}</p>

                                    <div className="report-grid">
                                      <Action
                                        title="Issue owner invitation"
                                        run={async () => {
                                          const { code } = await request<{ code: string }>(`${path}/owner-invitation`, token, {});
                                          return `Share privately with ${trial.ownerEmail}. Code expires in 24 hours: ${code}`;
                                        }}
                                      />
                                      <Action
                                        title="Create branch"
                                        run={async (form) => {
                                          await request(`${path}/branches`, token, values(form));
                                          await refresh(token);
                                          return 'Branch created';
                                        }}
                                      >
                                        <Field name="name" label="Branch name" />
                                        <Field name="timezone" label="Timezone" initial={trial.country === 'IN' ? 'Asia/Kolkata' : 'America/New_York'} />
                                        <StoreType />
                                      </Action>
                                    </div>

                                    {trial.branches.map((branch) => (
                                      <Action
                                        key={branch.id}
                                        title={`Update store type for ${branch.name}`}
                                        run={async (form) => {
                                          await request(`${path}/branches/${branch.id}/store-type`, token, values(form), 'PATCH');
                                          await refresh(token);
                                          return 'Store type saved';
                                        }}
                                      >
                                        <StoreType initial={branch.storeType} />
                                      </Action>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </Card>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
