import { expect, it, vi } from 'vitest';
import { openCounterDatabase } from '../../apps/counter/src/main/database';
import { cashState, receiptToPrint, searchReceipts } from '../../apps/counter/src/main/cash';

vi.mock('electron',()=>({safeStorage:{}}));

it('finds an older local receipt by branch date and exact amount across pages while offline',()=>{
  const db=openCounterDatabase(':memory:','apps/counter/migrations');
  try {
    const setting=db.prepare('INSERT INTO register_settings VALUES (?,?)');
    setting.run('pairing',JSON.stringify({registerId:'till'}));
    setting.run('catalog-snapshot',JSON.stringify({registerId:'till',timezone:'Asia/Kolkata'}));
    db.exec("INSERT INTO cash_shifts (id,register_id,opened_at,float_minor) VALUES ('shift','till','2026-11-01',0)");
    const insert=db.prepare("INSERT INTO cash_receipts(id,register_id,shift_id,total_minor,envelope) VALUES (?,?,'shift',?,?)");
    for (let i=0;i<64;i++) {
      const operationId='receipt-'+i;
      const registerId=i===63?'other':'till';
      insert.run(operationId,registerId,i===62?100:4995,JSON.stringify({operationId,registerId,
        occurredAt:i===61?'2026-11-01T18:29:59Z':'2026-11-01T18:30:00Z',payload:{approval:'private',currency:'INR'}}));
    }
    expect(cashState(db).receipts.some(r=>r.operationId==='receipt-0')).toBe(false);
    const filter={date:'2026-11-02',amountMinor:4995};
    const ids=[0,20,40,60].flatMap(offset=>searchReceipts(db,{...filter,offset}).slice(0,20).map(row=>row.operationId));
    expect(ids).toHaveLength(61);
    expect(new Set(ids).size).toBe(61);
    expect(ids.at(-1)).toBe('receipt-0');
    const [older]=searchReceipts(db,{...filter,id:'receipt-0'});
    expect(older.payload.approval).toBeUndefined();
    expect(older.status).toBe('synced');
    expect(receiptToPrint(db,older.operationId).operationId).toBe('receipt-0');
  } finally { db.close(); }
});
