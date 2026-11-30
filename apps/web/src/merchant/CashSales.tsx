import { useState } from 'react';
import { Receipt, ChevronDown, ChevronUp } from 'lucide-react';
import type { CashReceiptV1 } from '@era/contracts';
import { AlertBanner, Badge, Card, EmptyState, SkeletonBlock } from '@era/ui';
import { useMerchantData } from './useMerchantData';

type Sale = {
  id: string;
  branch: string;
  occurredAt: string;
  receipt: Omit<CashReceiptV1, 'approval' | 'kind'> & { totalMinor: number };
};

export function CashSales({ path, token }: { path: string; token: string }) {
  const { data: sales, error } = useMerchantData<Sale[]>(path, token, 0, 30000);
  const [expanded, setExpanded] = useState('');

  return (
    <Card title={<span className="era-row"><Receipt size={18} aria-hidden="true" /> Register sales</span>} subtitle="Latest 100 synchronized receipts">
      {error ? (
        <AlertBanner tone="err">{error}</AlertBanner>
      ) : !sales ? (
        <SkeletonBlock label="Loading recent sales…" />
      ) : sales.length === 0 ? (
        <EmptyState title="No synced sales" description="Synced register receipts for this branch will appear here." />
      ) : (
        <div className="era-stack" style={{ gap: '0.65rem' }}>
          {sales.map((sale) => {
            const money = (amount: number) => new Intl.NumberFormat(undefined, { style: 'currency', currency: sale.receipt.currency }).format(amount / 100);
            const active = expanded === sale.id;
            const tenderLabel =
              sale.receipt.tender === 'card'
                ? 'Card · ' + sale.receipt.cardReference
                : sale.receipt.tender === 'credit'
                  ? 'Khata'
                  : sale.receipt.tender === 'upi'
                    ? 'UPI'
                    : 'Cash';

            return (
              <div key={sale.id} className="era-card era-stack" style={{ padding: '0.85rem 1rem' }}>
                <button
                  type="button"
                  className="btn-ghost"
                  style={{ width: '100%', justifyContent: 'space-between', padding: '0.2rem 0' }}
                  aria-expanded={active}
                  onClick={() => setExpanded(active ? '' : sale.id)}
                >
                  <span>{sale.branch} &middot; {new Date(sale.occurredAt).toLocaleString()} &middot; <strong>{money(sale.receipt.totalMinor)}</strong></span>
                  <span className="era-row">
                    <Badge state="info">{tenderLabel}</Badge>
                    {active ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                  </span>
                </button>

                {active && (
                  <div className="era-stack" style={{ paddingTop: '0.6rem', borderTop: '1px solid var(--line)', gap: '0.4rem' }}>
                    {sale.receipt.cashier && <p style={{ margin: 0 }}>Cashier {sale.receipt.cashier.name}</p>}
                    <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--muted)' }}>Receipt <code>{sale.id}</code></p>
                    <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                      {sale.receipt.lines.map((line) => (
                        <li key={line.sku}>
                          {[line.product, ...(line.modifiers ?? []).map((m) => m.name)].join(' · ')} &middot; {line.quantity} &times; {money(line.unitMinor)}
                        </li>
                      ))}
                    </ul>
                    <p style={{ margin: 0, fontWeight: 600 }}>
                      Discount {money(sale.receipt.discountMinor)} &middot; {tenderLabel}{' '}
                      {money(sale.receipt.tender === 'credit' ? sale.receipt.totalMinor : sale.receipt.tenderedMinor - (sale.receipt.cashPortionMinor ?? 0))}
                      {sale.receipt.cashPortionMinor ? ` · Cash ${money(sale.receipt.cashPortionMinor)}` : ''}
                    </p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
}
