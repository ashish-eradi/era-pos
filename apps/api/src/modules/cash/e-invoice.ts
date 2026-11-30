import { BadRequestException, Body, ConflictException, Controller, Headers, Inject, Post, ServiceUnavailableException } from '@nestjs/common';
import { gstComponents, saleTotals, type CashReceiptV1, type InvoiceRegistration } from '@era/contracts';
import type { Pool } from 'pg';
import { deviceScope } from '../merchant/branch-access';
import { MERCHANT_DATABASE } from '../merchant/merchant.controller';
import { record,text,transaction,uuid } from '../onboarding/shared';

export function invoiceEnabled(merchant:string,gstin:string) {
  return !!gstin && merchant===process.env.ERA_EINV_MERCHANT && gstin===process.env.ERA_EINV_GSTIN &&
    !!process.env.ERA_EINV_ORIGIN && !!process.env.ERA_EINV_TOKEN;
}

function pin(value:unknown) {
  if (typeof value!=='string' || !/^[1-9]\d{5}$/.test(value)) throw new BadRequestException('Enter a six-digit PIN code');
  return Number(value);
}

export function invoiceDocument(sale:CashReceiptV1,date:Date,details:Record<string,unknown>) {
  const buyer=sale.buyer;
  const supplier=sale.receiptGstin;
  if (sale.currency!=='INR' || !buyer?.gstin || !supplier || !sale.invoiceNumber || !sale.placeOfSupply)
    throw new BadRequestException('Select a synced Indian B2B GST invoice');
  if (buyer.deliveryAddress && buyer.deliveryAddress.trim()!==buyer.address.trim())
    throw new BadRequestException('Separate ship-to addresses require registration through the provider portal');
  const source=supplier.slice(0,2);
  const totals=saleTotals(sale.lines,sale.discountMinor);
  const value={AssVal:0,CgstVal:0,SgstVal:0,IgstVal:0,CesVal:0};
  const ItemList=sale.lines.map((line,i)=>{
    if (!line.gst?.hsn) throw new BadRequestException('Each item needs an HSN and GST rate');
    const row=totals.breakdown[i];
    const split:Record<string,number|undefined>=gstComponents(row.tax,source,sale.placeOfSupply!,row.cess);
    const central=split.CGST ?? 0, local=split.SGST ?? split.UTGST ?? 0, integrated=split.IGST ?? 0;
    value.AssVal+=row.taxable; value.CgstVal+=central; value.SgstVal+=local;
    value.IgstVal+=integrated; value.CesVal+=row.cess ?? 0;
    const gross=saleTotals([{...line,offerMinor:undefined}],0).breakdown[0].taxable;
    return {SlNo:String(i+1),PrdDesc:line.product,IsServc:line.gst.hsn.startsWith('99')?'Y':'N',HsnCd:line.gst.hsn,Qty:line.quantity,
      Unit:({pcs:'PCS',kg:'KGS',g:'GMS',L:'LTR',ml:'MLT'})[line.unit ?? 'pcs'],
      UnitPrice:Number((gross/100/line.quantity).toFixed(3)),TotAmt:gross/100,Discount:(gross-row.taxable)/100,
      AssAmt:row.taxable/100,GstRt:line.gst.rate,CgstAmt:central/100,SgstAmt:local/100,IgstAmt:integrated/100,
      CesRt:line.gst.cessRate ?? 0,CesAmt:(row.cess ?? 0)/100,TotItemVal:row.payable/100};
  });
  let transport;
  if (details.road!==undefined) {
    const road=record(details.road);
    if (typeof road.distanceKm!=='number' || !Number.isInteger(road.distanceKm) || road.distanceKm<1 || road.distanceKm>4000 ||
        typeof road.vehicle!=='string' || !/^[A-Z0-9]{4,15}$/.test(road.vehicle)) throw new BadRequestException('Enter road distance and vehicle registration');
    transport={TransMode:'1',VehType:'R',Distance:road.distanceKm,VehNo:road.vehicle};
  }
  const address=(value:unknown)=>{
    const full=text(value,'address',200);
    return {Addr1:full.slice(0,100),...(full.length>100 && {Addr2:full.slice(100)})};
  };
  return {Version:'1.1',TranDtls:{TaxSch:'GST',SupTyp:'B2B',RegRev:'N'},
    DocDtls:{Typ:'INV',No:sale.invoiceNumber,Dt:new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata'}).format(date)},
    SellerDtls:{Gstin:supplier,LglNm:text(sale.brand?.legalName || sale.merchantName,'seller name'),...address(sale.receiptAddress),
      Loc:text(details.sellerCity,'seller city',50),Pin:pin(details.sellerPin),Stcd:source},
    BuyerDtls:{Gstin:buyer.gstin,LglNm:buyer.name,...address(buyer.address),Loc:text(details.buyerCity,'buyer city',50),
      Pin:pin(details.buyerPin),Pos:sale.placeOfSupply,Stcd:buyer.gstin.slice(0,2)},ItemList,
    ValDtls:{...Object.fromEntries(Object.entries(value).map(([k,v])=>[k,v/100])),TotInvVal:totals.total/100},
    ...(transport && {EwbDtls:transport})};
}

export async function registerDocument(doc:ReturnType<typeof invoiceDocument>,lookup=false):Promise<InvoiceRegistration> {
  const origin=new URL(process.env.ERA_EINV_ORIGIN!);
  if (origin.protocol!=='https:' || origin.username || origin.password) throw new ServiceUnavailableException('Configure an HTTPS ClearTax origin');
  let result;
  try {
    const url=new URL(lookup ? '/einv/v1/einvoices/detail' : '/einv/v1/govt/api/Invoice/',origin);
    if (lookup) url.search=new URLSearchParams({documentNumber:doc.DocDtls.No,documentType:doc.DocDtls.Typ,
      documentDate:doc.DocDtls.Dt,sellerGstin:doc.SellerDtls.Gstin}).toString();
    const response=await fetch(url,{method:lookup ? 'GET' : 'POST',redirect:'error',signal:AbortSignal.timeout(12000),
      headers:{'content-type':'application/json','x-cleartax-product':'EInvoice','x-cleartax-auth-token':process.env.ERA_EINV_TOKEN!,gstin:doc.SellerDtls.Gstin},
      body:lookup ? undefined : JSON.stringify(doc)});
    const body=await response.json();
    result=lookup ? body?.GovtResponse : body;
    if (lookup && (!response.ok || result?.Success!=='Y')) throw new ConflictException(
      'Registration is unresolved. Check invoice '+doc.DocDtls.No+' in ClearTax or contact provider support, then check again.');
    if (!response.ok || result?.Success!=='Y') {
      const code=String(result?.ErrorDetails?.[0]?.ErrorCode ?? '');
      throw new ConflictException('Provider declined registration'+(/^\d{1,8}$/.test(code)?' (code '+code+')':'')+'. Check the invoice in ClearTax before retrying.');
    }
  } catch (error) {
    if (error instanceof ConflictException) throw error;
    throw new ServiceUnavailableException('Registration outcome unknown. Retry the same invoice to recover its IRN.');
  }
  try {
    if (result.Status!=='ACT' || !/^[0-9a-f]{64}$/i.test(result.Irn) || typeof result.SignedQRCode!=='string' ||
        result.SignedQRCode.length>2900 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(result.SignedQRCode)) throw Error();
    const claims=JSON.parse(Buffer.from(result.SignedQRCode.split('.')[1],'base64url').toString('utf8'));
    const qr=typeof claims.data==='string' ? JSON.parse(claims.data) : claims.data;
    if (qr.Irn!==result.Irn || qr.SellerGstin!==doc.SellerDtls.Gstin || qr.BuyerGstin!==doc.BuyerDtls.Gstin ||
        qr.DocNo!==doc.DocDtls.No || qr.DocTyp!=='INV' || qr.DocDt!==doc.DocDtls.Dt ||
        Math.round(Number(qr.TotInvVal)*100)!==Math.round(doc.ValDtls.TotInvVal*100) ||
        !/^\d+$/.test(String(result.AckNo)) || typeof result.AckDt!=='string') throw Error();
  } catch { throw new ConflictException('Provider response does not match this invoice. Reconcile it in ClearTax.'); }
  return {irn:result.Irn,signedQr:result.SignedQRCode,acknowledgement:String(result.AckNo),acknowledgedAt:result.AckDt,
    ...(result.EwbNo ? {ewayNumber:String(result.EwbNo),ewayValidTill:result.EwbValidTill} :
      doc.EwbDtls && {ewayOutstanding:true})};
}

@Controller('v1/devices')
export class EInvoices {
  constructor(@Inject(MERCHANT_DATABASE) private readonly db:Pool) {}
  @Post('register-invoice')
  async issue(@Body() input:unknown,@Headers('authorization') auth?:string) {
    const data=record(input);
    const submission=await transaction(this.db,async client=>{
      const [merchant,branch,register]=await deviceScope(client,uuid(data.deviceId,'device ID'),auth);
      const key=[merchant,branch,register,uuid(data.id,'receipt ID')];
      const {rows}=await client.query('SELECT receipt,occurred_at,e_invoice,invoice_submission FROM cash_sales WHERE merchant_id=$1 AND branch_id=$2 AND register_id=$3 AND operation_id=$4 FOR UPDATE',key);
      if (!rows.length) throw new ConflictException('Sync the receipt before registering it');
      if (rows[0].e_invoice) return {stamp:rows[0].e_invoice};
      const receipt=rows[0].receipt;
      if (!invoiceEnabled(merchant,receipt.receiptGstin)) throw new ConflictException('E-invoicing is disabled for this supplier');
      const previous=rows[0].invoice_submission;
      if (!previous && data.details===undefined) throw new ConflictException('No saved submission. Enter the invoice details to register it.');
      const doc=previous ?? invoiceDocument(receipt,rows[0].occurred_at,record(data.details));
      if (!previous) await client.query('UPDATE cash_sales SET invoice_submission=$5 WHERE merchant_id=$1 AND branch_id=$2 AND register_id=$3 AND operation_id=$4',[...key,doc]);
      return {key,doc,lookup:!!previous};
    });
    if ('stamp' in submission) return submission.stamp;
    const {key,doc,lookup}=submission;
    return transaction(this.db,async client=>{
      const {rows:[current]}=await client.query('SELECT e_invoice FROM cash_sales WHERE merchant_id=$1 AND branch_id=$2 AND register_id=$3 AND operation_id=$4 FOR UPDATE',key);
      if (current.e_invoice) return current.e_invoice;
      const stamp=await registerDocument(doc,lookup);
      await client.query('UPDATE cash_sales SET e_invoice=$5 WHERE merchant_id=$1 AND branch_id=$2 AND register_id=$3 AND operation_id=$4',[...key,stamp]);
      return stamp;
    });
  }
}
