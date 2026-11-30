import { useState } from 'react';
import type { FormEvent } from 'react';
import { HardDriveDownload, ShieldCheck, RotateCcw, Search, Printer } from 'lucide-react';
import { AlertBanner, Card } from '@era/ui';
import type { RecoveredReceipt } from '../bridge';

export function Maintenance({ readyForRecovery }: { readyForRecovery: boolean }) {
  const [receipts, setReceipts] = useState<RecoveredReceipt[]>([]);
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(action: () => Promise<string>) {
    setStatus('');
    setBusy(true);
    try {
      setStatus(await action());
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Maintenance action failed');
    } finally {
      setBusy(false);
    }
  }

  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = String(new FormData(event.currentTarget).get('id') ?? '').trim();
    void run(async () => {
      const result = await window.counter.recoveryHistory(id || undefined);
      setReceipts(result);
      return result.length ? '' : 'No matching recovered receipts';
    });
  }

  return (
    <Card
      title="Register maintenance"
      subtitle="Local SQLite backups, shift-safe software updates, and cloud receipt recovery."
      className="era-stack"
    >
      <div className="era-row">
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() => void run(async () => ((await window.counter.backup(false)) ? 'Local backup saved' : ''))}
        >
          <HardDriveDownload size={16} aria-hidden="true" /> Save local backup
        </button>
        <button
          type="button"
          className="btn-secondary"
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await window.counter.backup(true);
              return '';
            })
          }
        >
          <ShieldCheck size={16} aria-hidden="true" /> Back up and quit for update
        </button>
        {readyForRecovery && (
          <button
            type="button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                setReceipts(await window.counter.recoverReceipts());
                return 'Receipt recovery finished';
              })
            }
          >
            <RotateCcw size={16} aria-hidden="true" /> Recover synced branch receipts
          </button>
        )}
      </div>

      {readyForRecovery && (
        <form onSubmit={find} className="era-row" style={{ alignItems: 'end' }}>
          <label style={{ flex: 1, minWidth: '15rem' }}>
            Recovered receipt ID
            <input name="id" placeholder="Search recovered receipt UUID" />
          </label>
          <button className="btn-secondary" disabled={busy}>
            <Search size={15} aria-hidden="true" /> Find recovered receipts
          </button>
        </form>
      )}

      {status && <AlertBanner tone="info">{status}</AlertBanner>}

      {receipts.length > 0 && (
        <div className="era-stack">
          {receipts.map((item) => (
            <div key={`${item.registerId}-${item.id}`} className="era-card era-between" style={{ padding: '0.85rem 1rem' }}>
              <div>
                <strong>{new Date(item.occurredAt).toLocaleString()}</strong> &middot; <code>{item.id}</code>
                <p style={{ margin: '0.25rem 0 0', color: 'var(--muted)', fontSize: '0.88rem' }}>
                  {item.lines.map((line) => `${line.product} × ${line.quantity}`).join(', ')}
                </p>
              </div>
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={busy}
                onClick={() =>
                  void run(async () => {
                    await window.counter.printRecoveredReceipt(item.registerId, item.id);
                    return '';
                  })
                }
              >
                <Printer size={14} aria-hidden="true" /> Print receipt
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
