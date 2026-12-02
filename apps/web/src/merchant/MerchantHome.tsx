import { StoreLogin } from './StoreLogin';
import { useEffect, useState } from 'react';
import {
  ChartColumn, Tags, Users, Boxes, Undo2, Store, Receipt,
  Settings, Wallet, Calendar, Plug, LifeBuoy, Menu, MapPin, Clock,
} from 'lucide-react';
import { AlertBanner, Badge } from '@era/ui';
import { Action, ApiError, Field, request, values } from '@era/ui';
import { useMerchantData } from './useMerchantData';
import type { StockAlert } from './Overview';
import { CatalogImport } from './CatalogImport';
import { CurrencyField, minorUnits } from './CurrencyField';
import { Customers } from './Customers';
import { CashSales } from './CashSales';
import { Subscription } from './Subscription';
import { Inventory } from './Inventory';
import { DailyClose } from './DailyClose';
import { ReturnApprovals } from './ReturnApprovals';
import { SupportTickets } from './SupportTickets';
import { UpiPayments } from './UpiPayments';
import { BranchShifts } from './BranchShifts';
import { Overview } from './Overview';
import { CashierPins } from './CashierPins';
import { DiscountSettings } from './DiscountSettings';
import { ReceiptSettings } from './ReceiptSettings';
import { Signup } from './Signup';

type Session = { merchantId: string; role: string; token: string };
type Branch = { id: string; name: string; timezone: string; currency: 'INR' | 'USD'; catalogDefaults: string[] };
type Register = { id: string; branchId: string; name: string; status: string };
const sessionKey = 'era.merchant.session';

function savedSession(): Session | undefined {
  try {
    const saved = sessionStorage.getItem(sessionKey) ?? localStorage.getItem(sessionKey);
    const value = JSON.parse(saved ?? 'null');
    if (
      value &&
      typeof value.token === 'string' &&
      typeof value.merchantId === 'string' &&
      ['owner', 'manager', 'cashier', 'accountant'].includes(value.role)
    ) return value;
  } catch { /* Storage may be unavailable in private browsing. */ }
}

const sectionIcons: Record<string, typeof Store> = {
  Overview: ChartColumn,
  Catalog: Tags,
  Customers: Users,
  Inventory: Boxes,
  Returns: Undo2,
  'Team and registers': Store,
  Sales: Receipt,
  Discounts: Tags,
  'Receipt settings': Settings,
  Payments: Wallet,
  Subscription: Calendar,
  Integrations: Plug,
  Support: LifeBuoy,
};

function SectionIcon({ name }: { name: string }) {
  const Icon = sectionIcons[name] ?? Store;
  return <Icon aria-hidden="true" size={18} />;
}

function allowedSections(role?: string) {
  if (!role) return [];
  return [
    'Overview',
    ...(role === 'owner' ? ['Catalog'] : []),
    ...(['owner', 'manager'].includes(role) ? ['Customers', 'Inventory', 'Returns', 'Team and registers'] : []),
    ...(['owner', 'manager', 'accountant'].includes(role) ? ['Sales'] : []),
    ...(role === 'owner' ? ['Discounts', 'Receipt settings', 'Payments', 'Subscription', 'Integrations', 'Support'] : []),
  ];
}

const navigationGroups = [
  { title: 'Daily work', items: ['Overview', 'Sales', 'Customers', 'Returns'] },
  { title: 'Stock and selling', items: ['Catalog', 'Inventory', 'Discounts', 'Payments'] },
  { title: 'Store settings', items: ['Team and registers', 'Receipt settings', 'Subscription', 'Integrations', 'Support'] },
];

function readHashParams() {
  const query = location.hash.split('?')[1] ?? '';
  const params = new URLSearchParams(query);
  return { section: params.get('section') ?? '', branch: params.get('branch') ?? '' };
}

export function MerchantHome() {
  const [entry, setEntry] = useState('Sign in');
  const [menu, setMenu] = useState(false);
  const [session, setSession] = useState(savedSession);
  const initialHash = readHashParams();
  const sections = allowedSections(session?.role);
  const defaultSection = session?.role === 'accountant' ? 'Sales' : 'Overview';
  const [section, setSection] = useState(() =>
    sections.includes(initialHash.section) ? initialHash.section : defaultSection,
  );
  const [failure, setFailure] = useState('');
  const [stockRevision, refreshStock] = useState(0);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [registers, setRegisters] = useState<Register[]>([]);
  const [branchId, setBranchId] = useState(initialHash.branch);
  const [businessDate, setBusinessDate] = useState('');

  const branch = branches.find((item) => item.id === branchId) ?? branches[0];
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: branch?.timezone }).format(new Date());
  const stockPath =
    branch && session && ['owner', 'manager'].includes(session.role)
      ? `merchants/${session.merchantId}/branches/${branch.id}/inventory/alerts`
      : '';
  const stock = useMerchantData<StockAlert[]>(stockPath, session?.token ?? '', stockRevision, 30000);

  async function loadWorkspace(active: Session) {
    const path = `merchants/${active.merchantId}`;
    const [stores, counters] = await Promise.all([
      request<Branch[]>(`${path}/branches`, active.token),
      active.role === 'owner' ? request<Register[]>(`${path}/onboarding-registers`, active.token) : Promise.resolve([]),
    ]);
    return { stores, counters };
  }

  async function refresh(active: Session) {
    const { stores, counters } = await loadWorkspace(active);
    setBranches(stores);
    setRegisters(counters);
    setFailure('');
  }

  // Sync URL hash parameters on navigation/reload
  useEffect(() => {
    if (!session) return;
    const params = new URLSearchParams();
    if (section) params.set('section', section);
    if (branch?.id) params.set('branch', branch.id);
    const target = `#merchant?${params.toString()}`;
    if (location.hash !== target) {
      history.replaceState(null, '', target);
    }
  }, [session, section, branch?.id]);

  // Restore section & branch on Back/Forward navigation
  useEffect(() => {
    const onHash = () => {
      if (!session) return;
      const next = readHashParams();
      const allowed = allowedSections(session.role);
      if (next.section && allowed.includes(next.section)) setSection(next.section);
      if (next.branch && branches.some((b) => b.id === next.branch)) setBranchId(next.branch);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [session, branches]);

  useEffect(() => {
    try {
      if (session) sessionStorage.setItem(sessionKey, JSON.stringify(session));
      else sessionStorage.removeItem(sessionKey);
      localStorage.removeItem(sessionKey);
    } catch { /* The current tab can still use its in-memory session. */ }
    if (!session) return;
    let active = true;
    void loadWorkspace(session)
      .then(({ stores, counters }) => {
        if (active) {
          setBranches(stores);
          setRegisters(counters);
          setFailure('');
        }
      })
      .catch((error) => {
        if (!active) return;
        if (error instanceof ApiError && error.status === 401) {
          setSession(undefined);
          setBranches([]);
          setRegisters([]);
          setBranchId('');
        }
        setFailure(String(error.message));
      });
    return () => { active = false; };
  }, [session]);

  function clearSession() {
    setSession(undefined);
    setEntry('Sign in');
    setSection('Overview');
    setBranches([]);
    setRegisters([]);
    setBranchId('');
    setBusinessDate('');
    setFailure('');
    setMenu(false);
    history.replaceState(null, '', '#merchant');
  }

  useEffect(() => {
    const expired = (event: Event) => {
      if ((event as CustomEvent<string>).detail === session?.token) {
        clearSession();
        setFailure('Your store session ended. Sign in again.');
      }
    };
    window.addEventListener('era-session-expired',expired);
    return () => window.removeEventListener('era-session-expired',expired);
  },[session]);

  async function enter(active: Session) {
    setSection(active.role === 'accountant' ? 'Sales' : 'Overview');
    setFailure('');
    setSession(active);
  }

  const visibleSections = allowedSections(session?.role);

  return (
    <section className={session ? 'merchant-shell' : 'access-shell'} aria-labelledby="merchant-title">
      {!session && (
        <header className="access-cover">
          <Store size={27} aria-hidden="true" />
          <h1 id="merchant-title">Store Admin</h1>
        </header>
      )}

      {!session ? (
        <div className="access-form">
          {failure && <AlertBanner tone="err">{failure}</AlertBanner>}
          <nav className="entry-nav" aria-label="Store access">
            {['Sign in', 'Invitation', 'New store'].map(name => (
              <button key={name} type="button" aria-current={entry === name ? 'page' : undefined} onClick={() => setEntry(name)}>{name}</button>
            ))}
          </nav>
          {entry === 'Sign in' && <StoreLogin enter={enter} />}
          {entry === 'Invitation' && <Action
            title="Accept invitation"
            pendingLabel="Signing in…"
            description="Enter the single-use invitation code shared by your ERA onboarding operator or store owner."
            run={async (form) => {
              const active = await request<Session>('invitations/accept', '', { code: values(form).code.trim() });
              await enter(active);
              return '';
            }}
          >
            <Field name="code" label="Invitation code" type="password" />
          </Action>}
          <div hidden={entry !== 'New store'}><Signup enter={enter} /></div>
        </div>
      ) : (
        <>
          <aside className={menu ? 'rail expanded' : 'rail'}>
            <button className="menu-trigger btn-secondary" aria-expanded={menu} onClick={() => setMenu(!menu)}>
              <Menu size={18} aria-hidden="true" /> Workspace menu
            </button>
            <div className="rail-head">
              <h2 id="merchant-title">Workspace</h2>
              <Badge state="synced">{session.role}</Badge>
            </div>
            <nav className="tabs" aria-label="Merchant sections">
              {navigationGroups.map(group => {
                const items = group.items.filter(item => visibleSections.includes(item));
                return items.length > 0 && <div className="nav-group" key={group.title}>
                  <h3>{group.title}</h3>
                  {items.map(name => (
                    <button
                      key={name}
                      aria-current={section === name ? 'page' : undefined}
                      onClick={() => { setSection(name); setMenu(false); }}
                    >
                      <SectionIcon name={name} />
                      {name}
                      {name === 'Inventory' && !!stock.data?.length && (
                        <span className="stock-count" aria-label={`${stock.data.length} low-stock items`}>
                          {stock.data.length}
                        </span>
                      )}
                    </button>
                  ))}
                </div>;
              })}
            </nav>
            <Action title="Sign out" run={async () => {
              await request('store-login/sign-out',session.token,{});
              clearSession();
              return '';
            }} />
          </aside>

          <article className="desk">
            {failure && <AlertBanner tone="err">{failure}</AlertBanner>}
            <header className="section-head">
              <div className="section-title-group">
                <h1><SectionIcon name={section} /> {section}</h1>
                {branch && (
                  <div className="branch-meta">
                    <span><MapPin size={14} aria-hidden="true" /> {branch.name}</span>
                    <span><Clock size={14} aria-hidden="true" /> {branch.timezone} · {branch.currency}</span>
                  </div>
                )}
              </div>
              <label className="branch-picker">
                Branch
                <select value={branch?.id ?? ''} onChange={(e) => { setBranchId(e.target.value); setBusinessDate(''); }}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </select>
              </label>
            </header>

            {section === 'Overview' && branch && (
              session.role === 'cashier' ? (
                <AlertBanner tone="info">
                  Use your paired counter to open a shift and sell in {branch.name}.
                </AlertBanner>
              ) : (
                <Overview
                  key={branch.id}
                  date={date}
                  path={`merchants/${session.merchantId}/branches/${branch.id}`}
                  token={session.token}
                  stock={stock.data}
                  stockError={stock.error}
                  sales={(day) => { setBusinessDate(day); setSection('Sales'); }}
                />
              )
            )}

            {!branches.length && (
              <Action title="Refresh branches" run={async () => { await refresh(session); return ''; }} />
            )}

            {section === 'Discounts' && session.role === 'owner' && (
              <DiscountSettings path={`merchants/${session.merchantId}/discount-policy`} token={session.token} />
            )}
            {section === 'Receipt settings' && session.role === 'owner' && (
              <ReceiptSettings key={session.merchantId} path={`merchants/${session.merchantId}/receipt-settings`} token={session.token} />
            )}
            {section === 'Subscription' && session.role === 'owner' && (
              <Subscription path={`merchants/${session.merchantId}`} token={session.token} />
            )}
            {section === 'Sales' && branch && session.role === 'owner' && (
              <CashSales path={`merchants/${session.merchantId}/cash-sales?branch=${encodeURIComponent(branch.id)}`} token={session.token} />
            )}
            {section === 'Customers' && branch && ['owner', 'manager'].includes(session.role) && (
              <Customers key={branch.id} path={`merchants/${session.merchantId}/branches/${branch.id}/customers`} token={session.token} timezone={branch.timezone} />
            )}
            {section === 'Support' && session.role === 'owner' && (
              <SupportTickets merchantId={session.merchantId} token={session.token} />
            )}
            {section === 'Integrations' && session.role === 'owner' && (
              <div className="era-stack">
                <Action
                  title="Register sales webhook"
                  run={async (form) => {
                    const result = await request<{ signingKey: string }>(`merchants/${session.merchantId}/webhook`, session.token, { url: form.get('url') });
                    return `Store this signing key privately: ${result.signingKey}`;
                  }}
                >
                  <Field name="url" label="Accounting system HTTPS endpoint" type="url" />
                </Action>
                <Action
                  title="Remove webhook and pending deliveries"
                  run={async () => {
                    await request(`merchants/${session.merchantId}/webhook`, session.token, undefined, 'DELETE');
                    return 'Webhook removed';
                  }}
                >
                  <label><input type="checkbox" required />Discard outstanding webhook deliveries for this account</label>
                </Action>
              </div>
            )}
            {section === 'Payments' && session.role === 'owner' && (
              <UpiPayments path={`merchants/${session.merchantId}/upi`} token={session.token} />
            )}
            {!branches.length && <p>No assigned branches.</p>}
            {['Catalog', 'Inventory', 'Sales', 'Returns', 'Team and registers'].includes(section) &&
              branches.filter((b) => b.id === branch?.id).map((activeBranch) => {
                const path = `merchants/${session.merchantId}`;
                return (
                  <div key={activeBranch.id} className="era-stack">
                    {activeBranch.catalogDefaults.length > 0 && (
                      <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.86rem' }}>
                        Suggested catalog attributes: {activeBranch.catalogDefaults.join(', ')}
                      </p>
                    )}
                    {section === 'Team and registers' && ['owner', 'manager'].includes(session.role) && (
                      <BranchShifts path={`${path}/branches/${activeBranch.id}/branch-shifts`} token={session.token} />
                    )}
                    {['owner', 'manager', 'accountant'].includes(session.role) && section === 'Sales' && (
                      <DailyClose
                        path={`${path}/branches/${activeBranch.id}`}
                        initialDate={businessDate || date}
                        token={session.token}
                        timezone={activeBranch.timezone}
                        canApprove={session.role !== 'accountant'}
                      />
                    )}
                    {['owner', 'manager'].includes(session.role) && section === 'Inventory' && (
                      <Inventory key={activeBranch.id}
                        branchName={activeBranch.name}
                        branchPath={`${path}/branches/${activeBranch.id}`}
                        token={session.token}
                        changed={() => refreshStock((n) => n + 1)}
                      />
                    )}
                    {['owner', 'manager'].includes(session.role) && section === 'Returns' && (
                      <ReturnApprovals path={`${path}/branches/${activeBranch.id}/returns`} token={session.token} />
                    )}
                    {section === 'Catalog' && session.role === 'owner' && (
                      <CatalogImport key={activeBranch.id}
                        path={`${path}/branches/${activeBranch.id}/catalog`}
                        token={session.token}
                        currency={activeBranch.currency}
                      />
                    )}
                    {section === 'Team and registers' && session.role === 'owner' && (
                      <div className="era-stack">
                        <CashierPins path={`${path}/branches/${activeBranch.id}/cashiers`} token={session.token} />
                        <div className="report-grid">
                          <Action
                            title="Invite branch staff"
                            run={async (form) => {
                              const { code } = await request<{ code: string }>(`${path}/branches/${activeBranch.id}/staff-invitations`, session.token, values(form));
                              return `Share privately. Code expires in 24 hours: ${code}`;
                            }}
                          >
                            <Field name="email" label="Staff email" type="email" />
                            <label>
                              Role
                              <select name="role">
                                <option value="manager">Manager</option>
                                <option value="cashier">Cashier</option>
                                <option value="accountant">Accountant</option>
                              </select>
                            </label>
                          </Action>
                          <Action
                            title="Reserve register"
                            run={async (form) => {
                              await request(`${path}/branches/${activeBranch.id}/registers`, session.token, values(form));
                              await refresh(session);
                              return 'Register reserved';
                            }}
                          >
                            <Field name="name" label="Register name" />
                            <Field name="reason" label="Reason" />
                          </Action>
                        </div>
                        {registers.filter(({ branchId: regBranch }) => regBranch === activeBranch.id).map((register) => (
                          <div key={register.id} className="panel era-stack">
                            <div className="era-between">
                              <strong>{register.name}</strong>
                              <Badge state={register.status === 'active' ? 'synced' : register.status === 'revoked' ? 'rejected' : 'pending'}>
                                {register.status}
                              </Badge>
                            </div>
                            {register.status === 'active' && (
                              <Action
                                title="Authorize cash discount"
                                run={async (form) => {
                                  const data = values(form);
                                  const { approval } = await request<{ approval: string }>(
                                    `${path}/registers/${register.id}/cash-discount`,
                                    session.token,
                                    { operationId: data.operationId, amount: minorUnits(data.amount) },
                                  );
                                  return `Give the cashier this approval code: ${approval}`;
                                }}
                              >
                                <Field name="operationId" label="Sale ID from counter" />
                                <CurrencyField name="amount" label="Discount" currency={activeBranch.currency} maxMinor={1_000_000_000_000} positive />
                              </Action>
                            )}
                            {register.status !== 'revoked' && (
                              <Action
                                title={register.status === 'pending' ? 'Generate activation code' : 'Generate catalog access code'}
                                run={async () => {
                                  const { code } = await request<{ code: string }>(`${path}/registers/${register.id}/activation-code`, session.token, {});
                                  return `Enter on the register within 10 minutes: ${code}`;
                                }}
                              />
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
          </article>
        </>
      )}
    </section>
  );
}
