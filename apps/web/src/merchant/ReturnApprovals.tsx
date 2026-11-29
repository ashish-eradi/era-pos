import { returnTenderLabel } from '@era/contracts';
import { useState } from 'react';
import type { ReturnReceipt } from '@era/contracts';
import { Action, request } from '../onboarding';

export function ReturnApprovals({ path, token }: { path: string; token: string }) {
  type Entry = ReturnReceipt & { registerId: string; requestedAt: string };
  const [returns, setReturns] = useState<Entry[]>([]);
  async function load() { setReturns(await request<Entry[]>(path,token)); }
  return <section>
    <h4>Return approvals</h4>
    <Action title="Load returns" run={async () => { await load(); return ''; }} />
    {[...new Set(returns.map(item => item.registerId))].map(register => <section key={register}><h4>Register {register}</h4>
    {returns.filter(item => item.registerId === register).map((item) => <details key={item.id}>
      <summary>{item.id} · {item.status} {['requested','pending_refund'].includes(item.status) &&
        `· Waiting ${Math.max(0, Math.floor((Date.now()-Date.parse(item.requestedAt))/60000))} min`}</summary>
      {item.crossStore && <p>Sold at {item.crossStore.soldAt} · Returned at {item.crossStore.returnedAt}</p>}
      <p>Original receipt {item.saleId} · {item.reason}</p>
      <ul>{item.lines.map((line) => <li key={line.sku}>{[line.product,...(line.modifiers ?? []).map(m=>m.name)].join(" · ")} × {line.quantity} · {line.disposition}</li>)}</ul>
      {item.replacement && <p>Replacement {item.replacement.product} × {item.replacement.quantity}</p>}
      <p>{item.tender==='credit' ? 'Khata adjustment' : item.differenceMinor < 0 ? 'Refund' : 'Collect'} {new Intl.NumberFormat(undefined, {
        style: 'currency', currency: item.currency,
      }).format(Math.abs(item.differenceMinor) / 100)} · {returnTenderLabel(item)}</p>
      {['requested','pending_refund'].includes(item.status) && <Action title={item.status === 'requested' ? 'Approve return' : 'Check provider refund'} run={async form => {
        const result = await request<ReturnReceipt>(`${path}/${item.id}/approve`,token,item.tender==='card' && item.differenceMinor!==0 ? {cardAdjustmentReference:String(form.get('reference')).trim().toUpperCase()} : {});
        await load();
        return result.status;
      }}>{item.tender==='card' && item.differenceMinor!==0 && <label>Approved terminal {item.differenceMinor<0?'refund':'charge'} slip or RRN<input name="reference" required maxLength={32}/></label>}</Action>}
    </details>)}</section>)}
  </section>;
}
