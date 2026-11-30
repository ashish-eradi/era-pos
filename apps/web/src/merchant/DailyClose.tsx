import { useState } from 'react';
import { Download, FileSpreadsheet, FileCode2, ChevronDown, ChevronUp } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState, KpiCard, SkeletonBlock } from '@era/ui';
import { Action, Field, request, values } from '../onboarding';
import { useMerchantData } from './useMerchantData';
import { tallyExport, type TallyReport } from './tally';
import { gstr1Export, type GstPeriod } from './gstr1';

type Row = Record<string, unknown>;
type Shift = Row & {
  id: string;
  register_id: string;
  closed_at: string;
  counted_minor: string;
  expected_minor: string;
  variance_minor: string;
  approved_by: string | null;
  approval_note: string | null;
};
type Report = TallyReport & {
  currency: string;
  date: string;
  provisional: boolean;
  grossMinor: string;
  netMinor: string;
  registers: Row[];
  shifts: Shift[];
  settlements: Row[];
  providerRefunds: Row[];
};

function cell(value: unknown) {
  const text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text) && !/^-?\d+$/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function download(report: Report) {
  const records = [
    ['summary', [{ date: report.date, gross_minor: report.grossMinor, net_minor: report.netMinor, provisional: report.provisional }]],
    ['sale', report.sales],
    ['return', report.returns],
    ['shift', report.shifts],
    ['khata_payment', report.khataPayments ?? []],
    ['settlement', report.settlements],
    ['provider_refund', report.providerRefunds],
    ['register', report.registers],
  ] as const;
  const columns = [...new Set(records.flatMap(([, rows]) => rows.flatMap((row) => Object.keys(row))))];
  const rows = [['record_type', ...columns].map(cell).join(',')];
  for (const [name, entries] of records) {
    for (const item of entries) rows.push([name, ...columns.map((key) => (item as Row)[key])].map(cell).join(','));
  }
  saveFile(rows.join('\r\n'), 'text/csv', `branch-close-${report.date}.csv`);
}

function saveFile(contents: string, type: string, filename: string) {
  const address = URL.createObjectURL(new Blob([contents], { type: type + ';charset=utf-8' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address), 1000);
}

function GstReport({ path, token, initialMonth }: { path: string; token: string; initialMonth: string }) {
  const [month, setMonth] = useState(initialMonth);
  const [open, setOpen] = useState(false);
  const { data, error } = useMerchantData<GstPeriod>(open && month ? path + '/gstr1?month=' + encodeURIComponent(month) : '', token);
  const report = data && gstr1Export(data);
  const sheets = [
    ['b2b', 'B2B invoices'],
    ['b2cl', 'B2C large'],
    ['b2cs', 'B2C small'],
    ['hsn', 'HSN summary'],
    ['creditDebitNotes', 'Credit and debit notes'],
    ['review', 'Items to review'],
  ] as const;

  return (
    <Card
      title={<span className="era-row"><FileSpreadsheet size={18} aria-hidden="true" /> GSTR-1 &amp; HSN worksheets</span>}
      actions={
        <button type="button" className="btn-secondary" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          GSTR-1 and HSN exports
        </button>
      }
    >
      {open ? (
        <div className="era-stack">
          <label style={{ maxWidth: '14rem' }}>
            Tax month
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
          </label>
          {error && <AlertBanner tone="err">{error}</AlertBanner>}
          {open && month && !report && !error && <SkeletonBlock label="Loading synced invoices and returns…" />}
          {report && (
            <div className="era-stack">
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.88rem' }}>
                Branch worksheets for accountant review. Amounts are in paise and HSN quantities are in thousandths of the listed unit. Combine branches sharing a GSTIN before filing.
              </p>
              <div className="era-row">
                <Badge state="info">{data.sales.length} synced invoices</Badge>
                <Badge state="synced">{data.notes.length} completed returns</Badge>
                <Badge state={report.review.length ? 'pending' : 'synced'}>{report.review.length} items to review</Badge>
              </div>
              <div className="era-row">
                <button type="button" onClick={() => saveFile(JSON.stringify(report, null, 2), 'application/json', `gstr1-${report.branch}-${month}.json`)}>
                  <Download size={15} aria-hidden="true" />Download all sheets as JSON
                </button>
                {sheets.map(([sheet, label]) => {
                  const rows: Row[] = report[sheet];
                  return (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      key={sheet}
                      disabled={!rows.length}
                      onClick={() => {
                        const columns = Object.keys(rows[0]);
                        const csv = [columns, ...rows.map((row) => columns.map((key) => row[key]))]
                          .map((row) => row.map(cell).join(','))
                          .join('\r\n');
                        saveFile(csv, 'text/csv', `gstr1-${report.branch}-${month}-${sheet}.csv`);
                      }}
                    >
                      {label} CSV ({rows.length})
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ) : (
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.88rem' }}>
          Export B2B, B2C, HSN summary, and credit/debit note worksheets for monthly GST filing.
        </p>
      )}
    </Card>
  );
}

export function DailyClose({
  path,
  token,
  timezone,
  canApprove,
  initialDate,
}: {
  path: string;
  token: string;
  timezone: string;
  initialDate?: string;
  canApprove: boolean;
}) {
  const today = new Intl.DateTimeFormat('sv-SE', { timeZone: timezone }).format(new Date());
  const [selected, setSelected] = useState(initialDate ?? today);
  const [revision, refresh] = useState(0);
  const { data: report, error } = useMerchantData<Report>(selected ? `${path}/daily-close?date=${encodeURIComponent(selected)}` : '', token, revision);
  const [register, setRegister] = useState('');
  const [tallyOpen, setTallyOpen] = useState(false);
  const [expandedShift, setExpandedShift] = useState('');

  const money = (value: unknown) => report && new Intl.NumberFormat(undefined, { style: 'currency', currency: report.currency }).format(Number(value) / 100);
  const totals = new Map<string, number>();
  for (const reg of report?.registers ?? []) totals.set(String(reg.id), 0);
  for (const sale of report?.sales ?? []) {
    const id = String(sale.register_id);
    totals.set(id, (totals.get(id) ?? 0) + Number((sale.receipt as { totalMinor: number }).totalMinor));
  }
  const max = Math.max(1, ...totals.values());

  return (
    <section className="era-stack">
      <Card
        title="Daily close and accountant export"
        actions={
          <div className="era-row">
            <label>
              Branch business date
              <input
                type="date"
                value={selected}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setRegister('');
                }}
              />
            </label>
            {report && (
              <button type="button" onClick={() => download(report)}>
                <Download size={15} aria-hidden="true" />Download branch CSV
              </button>
            )}
          </div>
        }
      >
        {error ? (
          <AlertBanner tone="err">{error}</AlertBanner>
        ) : (
          selected && !report && <SkeletonBlock label="Loading daily close…" />
        )}

        {report && (
          <div className="era-stack">
            <AlertBanner tone={report.provisional ? 'warn' : 'ok'}>
              {report.date} &middot;{' '}
              {report.provisional ? 'Provisional. Register sync is stale or has queued records.' : 'Connected registers are up to date.'}
            </AlertBanner>

            <div className="metric-grid">
              <KpiCard accent label="Register sales" value={money(report.grossMinor)} hint={`${report.sales.length} synced sales`} />
              <KpiCard label="Net after returns" value={money(report.netMinor)} hint={`${report.returns.length} returns`} />
              <KpiCard label="Settlement entries" value={report.settlements.length} hint="Matched bank payouts" />
            </div>

            <div className="era-card" style={{ padding: '1rem' }}>
              <h4 style={{ marginBottom: '0.65rem' }}>Gross sales per register</h4>
              <div className="era-stack" style={{ gap: '0.55rem' }}>
                {[...totals].map(([id, total]) => (
                  <div key={id} className="era-between" style={{ gap: '0.75rem' }}>
                    <strong style={{ minWidth: '8rem' }}>{String(report.registers.find((r) => r.id === id)?.name ?? id)}</strong>
                    <meter value={total} max={max} aria-label={`Sales for register ${id}`} style={{ flex: 1, height: '12px' }} />
                    <button type="button" className="btn-secondary btn-sm" onClick={() => setRegister(id)}>
                      {money(total)}
                    </button>
                  </div>
                ))}
              </div>
            </div>

            <div className="era-between">
              <label style={{ minWidth: '14rem' }}>
                Receipt register
                <select value={register} onChange={(e) => setRegister(e.target.value)}>
                  <option value="">All registers</option>
                  {[...totals.keys()].map((id) => (
                    <option key={id} value={id}>{String(report.registers.find((r) => r.id === id)?.name ?? id)}</option>
                  ))}
                </select>
              </label>
            </div>

            {report.sales.filter((s) => !register || s.register_id === register).length ? (
              <div className="era-table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Receipt</th>
                      <th>Terminal reference</th>
                      <th>Gross sale</th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.sales
                      .filter((s) => !register || s.register_id === register)
                      .map((s) => (
                        <tr key={String(s.id)}>
                          <td><code>{String(s.id)}</code></td>
                          <td>{s.receipt.cardReference ?? '—'}</td>
                          <td><strong>{money((s.receipt as { totalMinor: number }).totalMinor)}</strong></td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title="No receipts for this filter" description="Choose another business date or clear the register filter." />
            )}
          </div>
        )}
      </Card>

      {report && report.currency === 'INR' && <GstReport path={path} token={token} initialMonth={selected.slice(0, 7)} />}

      {report && report.currency === 'INR' && (
        <Card
          title={<span className="era-row"><FileCode2 size={18} aria-hidden="true" /> Tally ERP vouchers</span>}
          actions={
            <button type="button" className="btn-secondary" aria-expanded={tallyOpen} onClick={() => setTallyOpen((v) => !v)}>
              Tally accounting export
            </button>
          }
        >
          {tallyOpen ? (
            <div className="era-stack">
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.88rem' }}>
                In the destination company, set up Cash, ERA Sales, ERA Output GST, ERA Output Cess, ERA Khata Receivable, ERA Khata Collections, ERA Card Clearing, ERA UPI Clearing and ERA Exchange Clearing. GST posts to a single control ledger for reconciliation.
              </p>
              <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.88rem' }}>
                Import the XML as transactions for this branch date. Check existing voucher numbers before repeating an import. Zero-value receipts are omitted.
              </p>
              <div>
                <button
                  type="button"
                  onClick={() => saveFile(tallyExport(report), 'application/xml', `era-tally-${path.split('/').pop()}-${report.date}.xml`)}
                >
                  <Download size={15} aria-hidden="true" />Download Tally XML
                </button>
              </div>
            </div>
          ) : (
            <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.88rem' }}>
              Generate daily branch sales, GST, and settlement vouchers in Tally XML format.
            </p>
          )}
        </Card>
      )}

      {report &&
        report.shifts.map((shift) => {
          const key = `${shift.register_id}-${shift.id}`;
          const active = expandedShift === key;
          const zero = shift.variance_minor === '0';
          return (
            <div key={key} className="era-card era-stack" style={{ padding: '0.9rem 1.1rem' }}>
              <button
                type="button"
                className="btn-ghost"
                style={{ width: '100%', justifyContent: 'space-between', padding: '0.25rem 0' }}
                aria-expanded={active}
                onClick={() => setExpandedShift(active ? '' : key)}
              >
                <span>{new Date(shift.closed_at).toLocaleString()} &middot; Variance {money(shift.variance_minor)}</span>
                <span className="era-row">
                  <Badge state={zero || shift.approved_by ? 'synced' : 'pending'}>
                    {zero ? 'Exact count' : shift.approved_by ? 'Variance approved' : 'Needs review'}
                  </Badge>
                  {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                </span>
              </button>

              {active && (
                <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)' }}>
                  <p style={{ margin: 0 }}>
                    Register <code>{shift.register_id}</code> &middot; Counted {money(shift.counted_minor)} &middot; Expected {money(shift.expected_minor)}
                  </p>
                  {shift.approved_by && <AlertBanner tone="ok">Approved by {shift.approved_by} &middot; {shift.approval_note}</AlertBanner>}
                  {canApprove && !zero && !shift.approved_by && (
                    <Action
                      title="Approve cash variance"
                      run={async (form) => {
                        await request(`${path}/closes/${shift.register_id}/${shift.id}/approve`, token, values(form));
                        refresh((n) => n + 1);
                        return 'Variance approved';
                      }}
                    >
                      <Field name="reason" label="Reason for variance" />
                    </Action>
                  )}
                </div>
              )}
            </div>
          );
        })}
    </section>
  );
}
