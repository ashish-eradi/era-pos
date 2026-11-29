import {randomUUID} from 'node:crypto';
import {expect,it,vi} from 'vitest';
import {openCounterDatabase} from '../../apps/counter/src/main/database';
import {cashState,closeShift,commitCash,startShift} from '../../apps/counter/src/main/cash';
import {receiptText} from '@era/contracts';
import {tallyExport} from '../../apps/web/src/merchant/tally';

vi.mock('electron',()=>({safeStorage:{}}));
it('records an offline terminal approval once and reconciles it outside the cash drawer',async()=>{
  const db=openCounterDatabase(':memory:','apps/counter/migrations');
  try {
    const insert=db.prepare('INSERT INTO register_settings VALUES (?,?)');
    insert.run('pairing',JSON.stringify({merchantId:'m',branchId:'b',registerId:'r',deviceId:'d'}));
    insert.run('catalog-snapshot',JSON.stringify({registerId:'r',currency:'INR',version:'1',
      items:[{sku:'A',product:'Tea',priceMinor:1500,onHand:4}]}));
    const shiftId=randomUUID(),operationId=randomUUID();
    startShift(db,5000,shiftId);
    const input={operationId,shiftId,catalogVersion:'1',lines:[{sku:'A',quantity:1}],discountMinor:0,
      tenderedMinor:1500,tender:'card' as const,cardReference:'SLIP-59'};
    await expect(commitCash(db,{...input,cardReference:'1234567890123456'})).rejects.toThrow('reference');
    await commitCash(db,input);
    await commitCash(db,input);
    await expect(commitCash(db,{...input,operationId:randomUUID()})).rejects.toThrow('already recorded');
    const state=cashState(db);
    expect(state.pending).toBe(1);
    const receipt=state.receipts[0].payload;
    expect(receiptText(receipt,operationId,new Date(),'r')).toContain('Slip / RRN SLIP-59');
    const xml=tallyExport({date:'2026-11-29',currency:'INR',sales:[{id:operationId,register_id:'r',receipt:{...receipt,totalMinor:1500}}],returns:[]});
    expect(xml).toContain('ERA Card Clearing');
    expect(xml).toContain('<REFERENCE>SLIP-59</REFERENCE>');
    expect(xml).not.toContain('<LEDGERNAME>Cash</LEDGERNAME>');
    expect(closeShift(db,5000).expected).toBe(5000);
  } finally {db.close();}
});
