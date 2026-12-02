import { useEffect, useState } from 'react';
import { Badge } from '@era/ui';
import type { CustomerSale } from '../bridge';

declare global {
  interface Window {
    customerDisplay?: { subscribe(listener: (sale: CustomerSale | null) => void): () => void };
  }
}

export function CustomerDisplay() {
  const [sale, setSale] = useState<CustomerSale | null>(null);
  useEffect(() => window.customerDisplay?.subscribe(setSale), []);
  const currency = sale?.currency ?? 'INR';
  const money = (amount: number) =>
    new Intl.NumberFormat(currency === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency }).format(amount / 100);

  return (
    <main className="customer-screen">
      <header className="customer-screen-head">
        <span className="brand">ERA POS</span>
        <Badge state={sale?.completed ? 'synced' : sale?.lines.length ? 'info' : 'draft'}>
          {sale?.completed ? 'Completed' : sale?.lines.length ? 'In Progress' : 'Ready'}
        </Badge>
      </header>

      <h1>{sale?.completed ? 'Thank you' : sale?.lines.length ? 'Your purchase' : 'Welcome'}</h1>

      {sale ? (
        <>
          <ul>
            {sale.lines.map((line, i) => (
              <li key={i}>
                <span>{line.quantity} &times; {line.product}</span>
                <strong>{money(line.amount)}</strong>
              </li>
            ))}
          </ul>
          <p className="total">
            <span>{sale.credit ? 'Charged to Khata' : sale.completed ? 'Paid' : 'Total'}</span>
            <strong>{money(sale.total)}</strong>
          </p>
        </>
      ) : (
        <div className="customer-idle">
          <p style={{ margin: 0, fontSize: '1.15rem' }}>Items scanned at the counter will appear here.</p>
        </div>
      )}
    </main>
  );
}
