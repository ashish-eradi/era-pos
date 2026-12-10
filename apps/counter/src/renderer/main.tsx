import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ShoppingBasket, ReceiptText, Undo2, Monitor, Lock, Moon, Sun,
  HardDrive, Link2, Download, RefreshCw, KeyRound, Delete,
} from 'lucide-react';
import { AlertBanner, Badge, ErrorBoundary } from '@era/ui';
import type { CatalogSnapshotV1 } from '@era/contracts';
import type { CashierAccess, CounterBridge, Pairing } from '../bridge';
import { Maintenance } from './Maintenance';
import { CustomerDisplay } from './CustomerDisplay';
import { Checkout } from './Checkout';
import './style.css';

declare global {
  interface Window {
    counter: CounterBridge;
  }
}

function Counter() {
  const [dark, setDark] = useState(() => localStorage.getItem('counter-theme') === 'dark');
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('counter-theme', dark ? 'dark' : 'light');
  }, [dark]);

  const [access, setAccess] = useState<CashierAccess>({ staff: [] });
  const pinInput = useRef<HTMLInputElement>(null);
  const [workspaceNav, setWorkspaceNav] = useState<HTMLElement | null>(null);
  const [started, setStarted] = useState(false);
  const [pinError, setPinError] = useState('');

  useEffect(() => {
    const receive = (state: CashierAccess) => {
      setAccess(state);
      if (state.active) setStarted(true);
    };
    const unsubscribe = window.counter.onAccessChanged(receive);
    void window.counter.cashierAccess().then(receive).catch(() => setPinError('Could not load cashier access'));
    const activity = () => window.counter.activity();
    document.addEventListener('pointerdown', activity);
    return () => {
      unsubscribe();
      document.removeEventListener('pointerdown', activity);
    };
  }, []);

  async function unlock(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    form.reset();
    setPinError('');
    try {
      await window.counter.unlock(String(data.get('cashier')), String(data.get('pin')));
    } catch (error) {
      setPinError(error instanceof Error ? error.message : 'Unlock failed');
    }
  }

  const [page, setPage] = useState('Sell');
  const [status, setStatus] = useState('Checking local storage…');
  const [schemaReady, setSchemaReady] = useState(false);
  const [paired, setPaired] = useState<Pairing>();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [catalog, setCatalog] = useState<CatalogSnapshotV1>();
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    void window.counter.storageStatus().then(
      ({ schemaVersion, pairing, catalogAuthorized }) => {
        setStatus(`Ready · schema version ${schemaVersion}`);
        setSchemaReady(true);
        setPaired(pairing);
        setAuthorized(catalogAuthorized);
      },
      () => setStatus('Local storage is unavailable. Restart the counter to retry.'),
    );
    void window.counter.catalog().then(setCatalog).catch(() => setError('Could not read the saved catalog'));
  }, []);

  async function pair(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code') ?? '').trim();
    setError('');
    setSubmitting(true);
    try {
      setPaired(await window.counter.activate(code));
      setAuthorized(true);
    } catch (failure) {
      const message = failure instanceof Error ? failure.message.replace(/^.*?Error: /, '').replace(/^Error: /, '') : 'Device activation failed';
      setError(message);
    } finally {
      setSubmitting(false);
    }
  }

  async function download() {
    setSyncing(true);
    setError('');
    try {
      setCatalog(await window.counter.refreshCatalog());
    } catch (failure) {
      const message = failure instanceof Error ? failure.message.replace(/^.*?Error: /, '').replace(/^Error: /, '') : 'Catalog download failed';
      setError(message);
    } finally {
      setSyncing(false);
    }
  }

  const setup = !paired || !authorized || !catalog;

  return (
    <>
      <header className="mast counter-mast">
        <span className="brand">ERA POS</span>
        <div className="counter-mast-meta">
          <span className="counter-chip" title={paired && `Branch ${paired.branchId} · Register ${paired.registerId}`}>
            {paired ? catalog?.merchantName || 'Paired register' : 'Register setup'}
          </span>
          {paired && access.active && (
            <div className="cashier-session-bar">
              <span>{access.active.name}</span>
              <button
                type="button"
                className="btn-secondary btn-sm"
                style={{ minHeight: '36px' }}
                onClick={() => void window.counter.lock()}
              >
                <Lock size={14} aria-hidden="true" /> Lock
              </button>
            </div>
          )}
          <button
            type="button"
            className="btn-ghost btn-sm"
            style={{ color: '#ffffff', minHeight: '38px' }}
            aria-pressed={dark}
            onClick={() => setDark((value) => !value)}
          >
            {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
            Dark mode
          </button>
        </div>
      </header>

      <main className={paired && access.active ? "canvas register-layout" : "canvas"}>
        {paired && !access.active && (
          <section className="lock-shell" aria-labelledby="unlock-title">
            <div className="lock-hero">
              <div>
                <Badge state="info">Cashier Handover</Badge>
                <h2 id="unlock-title">Unlock counter</h2>
                <p style={{ margin: 0, color: 'rgba(255,255,255,0.92)', fontSize: '0.94rem' }}>
                  Register {paired.registerId} · Branch {paired.branchId}
                </p>
              </div>
              <div style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.85)' }}>
                <p style={{ margin: '0 0 0.65rem' }}>
                  Enter your 6-digit staff PIN to resume checkout. Counter auto-locks after 5 minutes of inactivity.
                </p>
                <button
                  type="button"
                  className="btn-secondary btn-sm"
                  onClick={() => {
                    setPinError('');
                    void window.counter.refreshStaff().then(setAccess).catch((e) => setPinError(String(e.message)));
                  }}
                >
                  <RefreshCw size={15} aria-hidden="true" /> Refresh staff
                </button>
              </div>
            </div>

            <div className="lock-body">
              {access.staff.length ? (
                <form onSubmit={unlock} className="era-stack">
                  <label>
                    Cashier
                    <select required name="cashier">
                      {access.staff.map((person) => (
                        <option key={person.id} value={person.id}>{person.name}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Cashier PIN
                    <input
                      autoComplete="off"
                      type="password"
                      ref={pinInput}
                      name="pin"
                      inputMode="numeric"
                      pattern="[0-9]{6}"
                      maxLength={6}
                      required
                      placeholder="••••••"
                    />
                  </label>
                  <div className="pin-pad">
                    {[1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map((digit) => (
                      <button
                        key={digit}
                        type="button"
                        onClick={() => {
                          const input = pinInput.current;
                          if (input && input.value.length < 6) input.value += String(digit);
                        }}
                      >
                        {digit}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        const input = pinInput.current;
                        if (input) input.value = input.value.slice(0, -1);
                      }}
                    >
                      <Delete size={16} aria-hidden="true" /> Delete
                    </button>
                    <button className="pin-submit">
                      <KeyRound size={16} aria-hidden="true" /> Unlock
                    </button>
                  </div>
                </form>
              ) : (
                <AlertBanner tone="warn">
                  Set a cashier PIN in the merchant workspace under Team and registers, then refresh staff.
                </AlertBanner>
              )}
              {pinError && <AlertBanner tone="err">{pinError}</AlertBanner>}
            </div>
          </section>
        )}

        {paired && access.active && (
          <div className="counter-topbar">
            <nav ref={setWorkspaceNav} className="counter-tabs" aria-label="Counter workspace">
              {['Sell', 'Receipts', 'Returns', 'Register'].map((name, index) => {
                const Icon = [ShoppingBasket, ReceiptText, Undo2, Monitor][index];
                return (
                  <button
                    key={name}
                    aria-current={page === name ? 'page' : undefined}
                    onClick={() => setPage(name)}
                  >
                    <Icon size={18} aria-hidden="true" /> {name} <kbd>F{index + 1}</kbd>
                  </button>
                );
              })}
            </nav>


          </div>
        )}

        <div className="register-content">
        <div className="setup-grid" hidden={!setup && page !== 'Register'}>
          <section aria-labelledby="storage-title">
            <h2 id="storage-title"><HardDrive size={18} aria-hidden="true" /> Local storage</h2>
            <p role="status" style={{ margin: 0, color: 'var(--muted)' }}>{status}</p>
            <Badge state={schemaReady ? 'synced' : 'pending'}>{schemaReady ? 'SQLite WAL Active' : 'Initializing'}</Badge>
          </section>

          {schemaReady && (
            <section aria-labelledby="pairing-title">
              <h2 id="pairing-title"><Link2 size={18} aria-hidden="true" /> Register pairing</h2>
              {paired && <p style={{ margin: 0 }}>Paired to register <code>{paired.registerId}</code></p>}
              {!paired || !authorized ? (
                <form onSubmit={pair} className="era-stack">
                  <label>
                    Activation code
                    <input name="code" type="password" autoComplete="off" required />
                  </label>
                  <button disabled={submitting}>{submitting ? 'Pairing…' : 'Pair register'}</button>
                </form>
              ) : (
                <button type="button" className="btn-secondary" onClick={() => setAuthorized(false)}>
                  Enter a new access code
                </button>
              )}
              {error && <AlertBanner tone="err">{error}</AlertBanner>}
            </section>
          )}

          {paired && (
            <section aria-labelledby="catalog-title">
              <h2 id="catalog-title"><Download size={18} aria-hidden="true" /> Catalog</h2>
              <button type="button" disabled={!authorized || syncing} onClick={() => void download()}>
                {syncing ? 'Downloading…' : 'Download catalog'}
              </button>
              {catalog && (
                <p style={{ margin: 0, color: 'var(--muted)' }}>
                  Published version {catalog.version} · {catalog.items.length} items
                </p>
              )}
            </section>
          )}
        </div>

        {paired && started && (
          <div hidden={!access.active}>
            <Checkout
              page={access.active ? page : 'Locked'}
              navigate={setPage}
              key={paired.deviceId}
              deviceId={paired.deviceId}
              workspaceNav={workspaceNav}
              catalog={catalog}
              reloadCatalog={async () => setCatalog(await window.counter.catalog())}
            />
          </div>
        )}

        {access.active && schemaReady && page === 'Register' && (
          <Maintenance readyForRecovery={!!paired && authorized} />
        )}
        </div>
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary workspace="Counter">
    {window.customerDisplay ? <CustomerDisplay /> : <Counter />}
  </ErrorBoundary>,
);
