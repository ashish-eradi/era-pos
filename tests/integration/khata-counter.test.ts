import { randomUUID } from 'node:crypto';
import { expect,it,vi } from 'vitest';
import { openCounterDatabase } from '../../apps/counter/src/main/database';
import { cashState,commitCash,resolveCredit,startShift,closeShift } from '../../apps/counter/src/main/cash';
import { cachedCatalog } from '../../apps/counter/src/main/catalog';

vi.mock('electron',()=>({safeStorage:{decryptString:()=> 'proof'}}));
it('resumes an unconfirmed credit sale and records stock once without collecting cash',async()=>{
  const db=openCounterDatabase(':memory:','apps/counter/migrations');
  try {
    const insert=db.prepare('INSERT INTO register_settings VALUES (?,?)');
    insert.run('pairing',JSON.stringify({merchantId:'m',branchId:'b',registerId:'r',deviceId:'d'}));
    insert.run('catalog-credential','cA==');
    insert.run('catalog-snapshot',JSON.stringify({registerId:'r',currency:'INR',version:'1',customers:[{code:'C'}],
      items:[{sku:'A',product:'Tea',priceMinor:1500,onHand:3}]}));
    const shiftId=randomUUID(),operationId=randomUUID();
    startShift(db,5000,shiftId);
    const input={shiftId,operationId,catalogVersion:'1',lines:[{sku:'A',quantity:1}],discountMinor:0,
      tenderedMinor:0,tender:'credit' as const,customerCode:'C'};
    vi.stubGlobal('fetch',vi.fn().mockRejectedValueOnce(Error('lost acknowledgement'))
      .mockResolvedValueOnce(Response.json({version:1,operationId,status:'replayed'})));
    await expect(commitCash(db,input)).rejects.toThrow('awaiting confirmation');
    expect(cashState(db).pendingCredit).toBe(operationId);
    expect(cashState(db).receipts).toHaveLength(0);
    expect(()=>closeShift(db,5000)).toThrow('pending credit');
    await resolveCredit(db,operationId);
    expect(await commitCash(db,input)).toBe(operationId);
    expect(cachedCatalog(db)?.items[0].onHand).toBe(2);
    expect(cashState(db).pendingCredit).toBeUndefined();
    expect(closeShift(db,5000).expected).toBe(5000);
  } finally {vi.unstubAllGlobals();db.close();}
});
