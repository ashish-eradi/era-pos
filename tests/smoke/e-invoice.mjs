import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { EInvoices } from '../../apps/api/dist/modules/cash/e-invoice.js';

export async function checkEInvoice(connectionString,merchant,gstin,deviceId,proof,id) {
  const pool=new pg.Pool({connectionString});
  const controller=new EInvoices(pool);
  const config={ERA_EINV_MERCHANT:merchant,ERA_EINV_GSTIN:gstin,ERA_EINV_ORIGIN:'https://provider.invalid',ERA_EINV_TOKEN:'fixture'};
  const before=Object.fromEntries(Object.keys(config).map(key=>[key,process.env[key]]));
  const fetchBefore=globalThis.fetch;
  const irn=randomBytes(32).toString('hex');
  let attempts=0;
  try {
    Object.assign(process.env,config);
    globalThis.fetch=async (url,options)=>{
      assert.equal(String(url),'https://provider.invalid/einv/v1/govt/api/Invoice/');
      assert.equal(options.headers.gstin,gstin);
      const doc=JSON.parse(options.body);
      assert.equal(doc.ValDtls.TotInvVal,178.8);
      assert.equal(doc.ValDtls.CesVal,2.98);
      assert.equal(doc.EwbDtls.VehNo,'MH01AB1234');
      if (++attempts===1) throw Error('Lost provider response');
      const claims={Irn:irn,SellerGstin:gstin,BuyerGstin:doc.BuyerDtls.Gstin,DocDt:doc.DocDtls.Dt,
        DocNo:attempts===2?'WRONG':doc.DocDtls.No,DocTyp:'INV',TotInvVal:178.80};
      const payload=Buffer.from(JSON.stringify({data:JSON.stringify(claims)})).toString('base64url');
      return Response.json({Success:'Y',Status:'ACT',Irn:irn,SignedQRCode:'header.'+payload+'.signature',
        AckNo:123456789012345,AckDt:'2026-11-27 10:00:00',EwbNo:123456789012,EwbValidTill:'2026-11-29 23:59:59'});
    };
    const input={deviceId,id,details:{sellerCity:'Mumbai',sellerPin:'400001',buyerCity:'Bengaluru',buyerPin:'560001',
      road:{distanceKm:980,vehicle:'MH01AB1234'}}};
    const issue=()=>controller.issue(input,'Bearer '+proof);
    await assert.rejects(issue,/outcome unknown/);
    await assert.rejects(issue,/does not match/);
    const [a,b]=await Promise.all([issue(),issue()]);
    assert.equal(a.irn,irn);
    assert.equal(a.ewayNumber,'123456789012');
    assert.deepEqual(a,b);
    assert.equal(attempts,3);
  } finally {
    globalThis.fetch=fetchBefore;
    for (const [key,value] of Object.entries(before)) {
      if (value===undefined) delete process.env[key]; else process.env[key]=value;
    }
    await pool.end();
  }
}
