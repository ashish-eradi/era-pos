import { useState } from 'react';
import { Action, Field, request, values } from '../onboarding';
import { useMerchantData } from './useMerchantData';
import { tallyExport, type TallyReport } from './tally';
import { gstr1Export, type GstPeriod } from './gstr1';

type Row = Record<string, unknown>;
type Shift = Row & {
  id: string; register_id: string; closed_at: string; counted_minor: string; expected_minor: string;
  variance_minor: string; approved_by: string | null; approval_note: string | null;
};
type Report = TallyReport & {
  currency:string; date: string; provisional: boolean; grossMinor: string; netMinor: string;
  registers: Row[]; shifts: Shift[]; settlements: Row[]; providerRefunds: Row[];
};

function cell(value: unknown) {
  const text = value == null ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
  const safe = typeof value === 'string' && /^[\s\uFEFF]*[=+\-@]/.test(text) && !/^-?\d+$/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"','""')}"`;
}

function download(report: Report) {
  const records = [
    ['summary', [{ date: report.date, gross_minor: report.grossMinor, net_minor: report.netMinor, provisional: report.provisional }]],
    ['sale', report.sales], ['return', report.returns], ['shift', report.shifts],
    ['khata_payment', report.khataPayments ?? []], ['settlement', report.settlements], ['provider_refund', report.providerRefunds], ['register', report.registers],
  ] as const;
  const columns = [...new Set(records.flatMap(([,rows]) => rows.flatMap((row) => Object.keys(row))))];
  const rows = [['record_type',...columns].map(cell).join(',')];
  for (const [name, entries] of records) {
    for (const item of entries) rows.push([name,...columns.map((key) => (item as Row)[key])].map(cell).join(','));
  }
  saveFile(rows.join('\r\n'),'text/csv',`branch-close-${report.date}.csv`);
}

function saveFile(contents: string, type: string, filename: string) {
  const address = URL.createObjectURL(new Blob([contents],{ type: type+';charset=utf-8' }));
  const link = document.createElement('a');
  link.href = address;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(address),1000);
}

function GstReport({path,token,initialMonth}:{path:string;token:string;initialMonth:string}) {
  const [month,setMonth] = useState(initialMonth);
  const [open,setOpen] = useState(false);
  const {data,error} = useMerchantData<GstPeriod>(open && month ? path+'/gstr1?month='+encodeURIComponent(month) : '',token);
  const report = data && gstr1Export(data);
  const sheets = [['b2b','B2B invoices'],['b2cl','B2C large'],['b2cs','B2C small'],['hsn','HSN summary'],
    ['creditDebitNotes','Credit and debit notes'],['review','Items to review']] as const;
  return <details onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary>GSTR-1 and HSN exports</summary>
    <label>Tax month<input type="month" value={month} onChange={e=>setMonth(e.target.value)}/></label>
    {error && <p role="alert">{error}</p>}
    {open && month && !report && !error && <p role="status">Loading synced invoices and returns…</p>}
    {report && <>
      <p>Branch worksheets for accountant review. Amounts are in paise and HSN quantities are in thousandths of the listed unit. Combine branches sharing a GSTIN before filing.</p>
      <p>{data.sales.length} synced invoices · {data.notes.length} completed returns · {report.review.length} items to review</p>
      <button onClick={()=>saveFile(JSON.stringify(report,null,2),'application/json',`gstr1-${report.branch}-${month}.json`)}>Download all sheets as JSON</button>
      {sheets.map(([sheet,label])=>{
        const rows:Row[] = report[sheet];
        return <button key={sheet} disabled={!rows.length} onClick={()=>{
          const columns = Object.keys(rows[0]);
          const csv = [columns,...rows.map(row=>columns.map(key=>row[key]))].map(row=>row.map(cell).join(',')).join('\r\n');
          saveFile(csv,'text/csv',`gstr1-${report.branch}-${month}-${sheet}.csv`);
        }}>{label} CSV ({rows.length})</button>;
      })}
    </>}
  </details>;
}

export function DailyClose({ path, token, timezone, canApprove, initialDate }: { path: string; token: string; timezone: string; initialDate?: string; canApprove: boolean }) {
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:timezone}).format(new Date());
  const [selected,setSelected] = useState(initialDate ?? today);
  const [revision,refresh] = useState(0);
  const {data:report,error} = useMerchantData<Report>(selected ? `${path}/daily-close?date=${encodeURIComponent(selected)}` : '',token,revision);
  const [register,setRegister] = useState('');
  const money = (value:unknown) => report && new Intl.NumberFormat(undefined,{style:'currency',currency:report.currency}).format(Number(value)/100);
  const totals = new Map<string, number>();
  for (const register of report?.registers ?? []) totals.set(String(register.id),0);
  for (const sale of report?.sales ?? []) {
    const id = String(sale.register_id);
    totals.set(id, (totals.get(id) ?? 0) + Number((sale.receipt as { totalMinor: number }).totalMinor));
  }
  const max = Math.max(1,...totals.values());
  return <section>
    <h4>Daily close and accountant export</h4>
    <label>Branch business date<input type="date" value={selected} onChange={e=>{setSelected(e.target.value);setRegister('');}}/></label>
    {error ? <p role="alert">{error}</p> : selected && !report && <p role="status">Loading daily close…</p>}
    {report && <>
      <p>{report.date} · {report.provisional ? 'Provisional. Register sync is stale or has queued records.' : 'Connected registers are up to date.'}</p>
      <p>Register sales {money(report.grossMinor)} · Net after returns and exchanges {money(report.netMinor)}</p>
      <p>{report.sales.length} sales · {report.returns.length} returns · {report.settlements.length} matched settlement entries</p>
      <figure><figcaption>Gross sales per register</figcaption>
        {[...totals].map(([id,total]) => <p key={id}>{String(report.registers.find(r => r.id === id)?.name ?? id)}{' '}
          <meter value={total} max={max} aria-label={`Sales for register ${id}`} /> <button onClick={()=>setRegister(id)}>{money(total)}</button></p>)}
      </figure>
      <label>Receipt register<select value={register} onChange={e=>setRegister(e.target.value)}><option value="">All registers</option>
        {[...totals.keys()].map(id=><option key={id} value={id}>{String(report.registers.find(r=>r.id===id)?.name ?? id)}</option>)}</select></label>
      <table><thead><tr><th>Receipt</th><th>Terminal reference</th><th>Gross sale</th></tr></thead><tbody>
        {report.sales.filter(s=>!register || s.register_id === register).map(s=><tr key={String(s.id)}><td>{String(s.id)}</td>
        <td>{s.receipt.cardReference}</td><td>{money((s.receipt as {totalMinor:number}).totalMinor)}</td></tr>)}</tbody></table>
      <button type="button" onClick={() => download(report)}>Download branch CSV</button>
      {report.currency === 'INR' && <GstReport path={path} token={token} initialMonth={selected.slice(0,7)}/>}
      {report.currency === 'INR' && <details>
        <summary>Tally accounting export</summary>
        <p>In the destination company, set up Cash, ERA Sales, ERA Output GST, ERA Output Cess, ERA Khata Receivable, ERA Khata Collections, ERA Card Clearing, ERA UPI Clearing and ERA Exchange Clearing. GST posts to a single control ledger for reconciliation.</p>
        <p>Import the XML as transactions for this branch date. Check existing voucher numbers before repeating an import. Zero-value receipts are omitted.</p>
        <button type="button" onClick={() => saveFile(tallyExport(report),'application/xml',
          `era-tally-${path.split('/').pop()}-${report.date}.xml`)}>Download Tally XML</button>
      </details>}
      {report.shifts.map((shift) => <details key={`${shift.register_id}-${shift.id}`}>
        <summary>{new Date(shift.closed_at).toLocaleString()} · Variance {money(shift.variance_minor)}</summary>
        <p>Register {shift.register_id} · Counted {money(shift.counted_minor)} · Expected {money(shift.expected_minor)}</p>
        {shift.approved_by && <p>Approved by {shift.approved_by} · {shift.approval_note}</p>}
        {canApprove && shift.variance_minor !== '0' && !shift.approved_by && <Action title="Approve cash variance" run={async (form) => {
          await request(`${path}/closes/${shift.register_id}/${shift.id}/approve`,token,values(form));
          refresh(n=>n+1);
          return 'Variance approved';
        }}><Field name="reason" label="Reason for variance" /></Action>}
      </details>)}
    </>}
  </section>;
}
