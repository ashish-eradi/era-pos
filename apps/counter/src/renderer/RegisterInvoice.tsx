import { useState } from 'react';
import { FileCheck2, RefreshCw, Truck } from 'lucide-react';
import { Badge, Card } from '@era/ui';
import type { RegistrationDetails } from '@era/contracts';

export function RegisterInvoice({ issue, busy }: { issue: (details?: RegistrationDetails) => void; busy: boolean }) {
  const [road, setRoad] = useState(false);
  const [open, setOpen] = useState(false);

  return (
    <Card
      title="Register B2B e-invoice"
      subtitle="Issue IRN & signed QR through ClearTax GSP or verify a prior submission."
      actions={<Badge state="info">B2B GST</Badge>}
    >
      <div className="era-row">
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => issue()}>
          <RefreshCw size={15} aria-hidden="true" /> Check previous submission
        </button>
        <button type="button" className="btn-ghost" onClick={() => setOpen((current) => !current)}>
          {open ? 'Hide registration form' : 'Enter dispatch details'}
        </button>
      </div>

      {open && (
        <form
          className="era-stack"
          style={{ marginTop: '0.85rem' }}
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const field = (name: string) => String(form.get(name) ?? '').trim();
            issue({
              sellerCity: field('sellerCity'),
              sellerPin: field('sellerPin'),
              buyerCity: field('buyerCity'),
              buyerPin: field('buyerPin'),
              ...(road && { road: { vehicle: field('vehicle').toUpperCase(), distanceKm: Number(field('distance')) } }),
            });
          }}
        >
          <div className="report-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))', gap: '0.75rem' }}>
            <label>Seller city<input required name="sellerCity" maxLength={50} /></label>
            <label>Seller PIN code<input required name="sellerPin" inputMode="numeric" pattern="[1-9][0-9]{5}" /></label>
            <label>Buyer city<input required name="buyerCity" maxLength={50} /></label>
            <label>Buyer PIN code<input required name="buyerPin" inputMode="numeric" pattern="[1-9][0-9]{5}" /></label>
          </div>
          <label>
            <input type="checkbox" checked={road} onChange={(e) => setRoad(e.target.checked)} />
            <Truck size={15} aria-hidden="true" /> Request an e-way bill for road transport
          </label>
          {road && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))', gap: '0.75rem' }}>
              <label>Vehicle registration<input required name="vehicle" pattern="[A-Za-z0-9]{4,15}" /></label>
              <label>Distance in kilometres<input required name="distance" type="number" min={1} max={4000} step={1} /></label>
            </div>
          )}
          <button type="submit" disabled={busy}>
            <FileCheck2 size={15} aria-hidden="true" /> Submit invoice to ClearTax
          </button>
        </form>
      )}
    </Card>
  );
}
