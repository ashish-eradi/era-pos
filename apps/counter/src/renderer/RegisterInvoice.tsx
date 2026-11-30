import { useState } from 'react';
import type { RegistrationDetails } from '@era/contracts';

export function RegisterInvoice({issue,busy}:{issue:(details?:RegistrationDetails)=>void;busy:boolean}) {
  const [road,setRoad]=useState(false);
  return <details><summary>Register B2B e-invoice</summary>
    <button type="button" disabled={busy} onClick={()=>issue()}>Check previous submission</button>
    <form onSubmit={event=>{
      event.preventDefault();
      const form=new FormData(event.currentTarget);
      const field=(name:string)=>String(form.get(name) ?? '').trim();
      issue({sellerCity:field('sellerCity'),sellerPin:field('sellerPin'),buyerCity:field('buyerCity'),buyerPin:field('buyerPin'),
        ...(road && {road:{vehicle:field('vehicle').toUpperCase(),distanceKm:Number(field('distance'))}})});
    }}>
      <label>Seller city<input required name="sellerCity" maxLength={50}/></label>
      <label>Seller PIN code<input required name="sellerPin" inputMode="numeric" pattern="[1-9][0-9]{5}"/></label>
      <label>Buyer city<input required name="buyerCity" maxLength={50}/></label>
      <label>Buyer PIN code<input required name="buyerPin" inputMode="numeric" pattern="[1-9][0-9]{5}"/></label>
      <label><input type="checkbox" checked={road} onChange={e=>setRoad(e.target.checked)}/>Request an e-way bill for road transport</label>
      {road && <><label>Vehicle registration<input required name="vehicle" pattern="[A-Za-z0-9]{4,15}"/></label>
        <label>Distance in kilometres<input required name="distance" type="number" min={1} max={4000} step={1}/></label></>}
      <button type="submit" disabled={busy}>Submit invoice to ClearTax</button>
    </form>
  </details>;
}
