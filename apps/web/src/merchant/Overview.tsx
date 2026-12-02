import { currencyFormatter } from '@era/ui';
import { useState } from 'react';
import { RefreshCw, AlertTriangle, ArrowUpRight, CheckCircle2 } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState, KpiCard, SkeletonBlock } from '@era/ui';
import { useMerchantData } from './useMerchantData';
import { SalesChart, tenderColors } from './SalesChart';

type Ranked = { name: string; sku?: string; amount: string; quantity: number };
type Report = {
  currency: string;
  returns: number;
  registers: { id: string; name: string; provisional: boolean }[];
  buckets: { day: string; hour: number; tender: 'cash' | 'upi' | 'credit' | 'card'; count: number; amount: string }[];
  products: Ranked[];
  categories: Ranked[];
};
export type StockAlert = { sku: string; product: string; threshold: number; onHand: number };
const dayMs = 86400000;
const iso = (time: number) => new Date(time).toISOString().slice(0, 10);

function Ranking({ rows, currency }: { rows: Ranked[]; currency: string }) {
  const format = currencyFormatter(currency);
  if (!rows.length) return <EmptyState title="No sales in this range" description="Completed receipts for the selected dates will appear here." />;
  return (
    <div className="era-table-wrap">
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>Units</th>
            <th>Before discounts</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.sku ?? row.name}>
              <td>
                <strong>{row.name}</strong>
                {row.sku && <small>{row.sku}</small>}
              </td>
              <td>{row.quantity}</td>
              <td>{format.format(Number(row.amount) / 100)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Overview({
  path,
  token,
  date,
  sales,
  stock,
  stockError,
}: {
  path: string;
  token: string;
  date: string;
  sales: (day: string) => void;
  stock?: StockAlert[];
  stockError?: string;
}) {
  const [preset, setPreset] = useState('Today');
  const [from, setFrom] = useState(iso(Date.parse(date) - 6 * dayMs));
  const [to, setTo] = useState(date);
  const [showDaily, setShowDaily] = useState(false);

  const now = Date.parse(date);
  const first =
    preset === 'Custom range'
      ? from
      : preset === 'Today' ? date
      : preset === 'This month'
        ? date.slice(0, 8) + '01'
        : iso(now - dayMs * (preset === 'This week' ? (new Date(now).getUTCDay() + 6) % 7 : 6));
  const last = preset === 'Custom range' ? to : date;
  const span = (Date.parse(last) - Date.parse(first)) / dayMs;
  const valid = Number.isInteger(span) && span >= 0 && span <= 365;

  const [revision, refresh] = useState(0);
  const { data, error } = useMerchantData<Report>(valid ? `${path}/dashboard?start=${first}&end=${last}` : '', token, revision, 30000);
  const days = valid ? Array.from({ length: span + 1 }, (_, i) => iso(Date.parse(first) + i * dayMs)) : [];
  const totals = new Map<string, number>();
  const hours = Array.from({ length: 24 }, () => 0);
  const hourlySales = Array<number>(24).fill(0);
  const mix = { cash: 0, upi: 0, credit: 0, card: 0 };
  let count = 0;

  for (const bucket of data?.buckets ?? []) {
    const amount = Number(bucket.amount) / 100;
    totals.set(bucket.day, (totals.get(bucket.day) ?? 0) + amount);
    mix[bucket.tender] += amount;
    hours[bucket.hour] += bucket.count;
    hourlySales[bucket.hour] += amount;
    count += bucket.count;
  }
  const format = currencyFormatter(data?.currency ?? 'INR');
  const totalGross = mix.cash + mix.upi + mix.credit + mix.card;

  return (
    <div className="era-stack">
      <div className="era-card era-between">
        <div className="era-row">
          <label>
            Reporting period
            <select value={preset} onChange={(e) => setPreset(e.target.value)}>
              {['Today', 'Last 7 days', 'This week', 'This month', 'Custom range'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {preset === 'Custom range' && (
            <>
              <label>From<input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
              <label>Through<input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
            </>
          )}
        </div>
        <button type="button" className="btn-secondary" onClick={() => refresh((n) => n + 1)}>
          <RefreshCw size={15} aria-hidden="true" /> Refresh
        </button>
      </div>

      {!valid ? (
        <AlertBanner tone="err">Choose a range of 1 to 366 days.</AlertBanner>
      ) : error ? (
        <AlertBanner tone="err">{error}</AlertBanner>
      ) : !data ? (
        <SkeletonBlock label="Loading sales…" />
      ) : (
        <>
          <div className="metric-grid">
            <KpiCard
              accent
              label="Gross sales"
              value={format.format(totalGross)}
              hint={
                <span className="era-row" style={{ gap: '0.25rem' }}>
                  {count} sales &middot; View daily close <ArrowUpRight size={14} aria-hidden="true" />
                </span>
              }
              onClick={() => sales(last)}
            />
            <KpiCard label="Returns recorded" value={data.returns} hint="Synced across branch" />
            <KpiCard
              label="Active registers"
              value={data.registers.length}
              hint={
                data.registers.some((r) => r.provisional)
                  ? 'Some registers have unsynced sales'
                  : 'All registers synced'
              }
            />
          </div>

          <div className="report-grid">
            <Card
              title={span === 0 ? 'Sales during the day' : 'Daily sales'}
              actions={
                <button type="button" className="btn-ghost btn-sm" onClick={() => setShowDaily((v) => !v)}>
                  {showDaily ? 'Hide daily amounts' : 'Daily amounts'}
                </button>
              }
            >
              <SalesChart type="line" title={span === 0 ? 'Sales by hour' : 'Daily sales'}
                labels={span === 0 ? hourlySales.map((_,hour) => String(hour).padStart(2,'0') + ':00') : days}
                values={span === 0 ? hourlySales : days.map(day => totals.get(day) ?? 0)} currency={data.currency} />
              {showDaily && (
                <div className="era-table-wrap" style={{ marginTop: '0.85rem', maxHeight: '14rem', overflowY: 'auto' }}>
                  <table>
                    <tbody>
                      {days.map((day) => (
                        <tr key={day}>
                          <td>{day}</td>
                          <td style={{ textAlign: 'right', fontWeight: 650 }}>{format.format(totals.get(day) ?? 0)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>

            <Card title="Payment mix">
              {totalGross > 0 ? (
                <SalesChart
                  type="pie"
                  title="Payment mix"
                  labels={['Cash', 'UPI', 'Khata', 'Card']}
                  values={[mix.cash, mix.upi, mix.credit, mix.card]}
                  currency={data.currency}
                />
              ) : (
                <EmptyState title="No payments yet" description="Tender breakdown appears once sales sync." />
              )}
              <div className="era-row" style={{ marginTop: '0.85rem', justifyContent: 'space-between', fontSize: '0.85rem' }}>
                {(['cash','upi','credit','card'] as const).map((method,index) => (
                  <span key={method} className="tender-key">
                    <i aria-hidden="true" style={{background:tenderColors[index]}} />
                    {{cash:'Cash',upi:'UPI',credit:'Khata',card:'Card'}[method]} <strong>{format.format(mix[method])}</strong>
                  </span>
                ))}
              </div>
            </Card>

            <Card title="Sales by hour" subtitle="Transactions by branch-local hour">
              <div className="hour-grid">
                {hours.map((n, h) => (
                  <div
                    key={h}
                    style={{
                      backgroundColor: n > Math.max(1,...hours) * .55 ? 'var(--pine)' :
                        `rgba(35, 78, 181, ${0.06 + (0.4 * n) / Math.max(1, ...hours)})`,
                      color: n > Math.max(1, ...hours) * 0.55 ? '#ffffff' : 'var(--ink)',
                    }}
                  >
                    <small style={{ color: 'inherit' }}>{String(h).padStart(2, '0')}:00</small>
                    <b>{n}</b>
                  </div>
                ))}
              </div>
            </Card>

            <Card title="Register activity">
              {data.registers.length ? (
                <div className="era-stack" style={{ gap: '0.6rem' }}>
                  {data.registers.map((r) => (
                    <div className="register-row" key={r.id}>
                      <strong>{r.name}</strong>
                      <Badge state={r.provisional ? 'provisional' : 'synced'}>
                        {r.provisional ? 'Sync outstanding' : 'Up to date'}
                      </Badge>
                    </div>
                  ))}
                </div>
              ) : (
                <EmptyState title="No active registers" description="Reserve and pair a counter register under Team and registers." />
              )}
            </Card>

            <Card title="Top 10 products by units">
              <Ranking rows={data.products} currency={data.currency} />
            </Card>

            <Card title="Sales by current category">
              <Ranking rows={data.categories} currency={data.currency} />
            </Card>
          </div>
        </>
      )}

      {stockError && <AlertBanner tone="err">{stockError}</AlertBanner>}
      {stock && (
        <Card
          title={
            <span className="era-row">
              {stock.length ? <AlertTriangle size={18} aria-hidden="true" /> : <CheckCircle2 size={18} aria-hidden="true" />}
              Low stock &middot; {stock.length}
            </span>
          }
          actions={<Badge state={stock.length ? 'low-stock' : 'synced'}>{stock.length ? `${stock.length} alerts` : 'Healthy'}</Badge>}
        >
          {stock.length ? (
            <div className="era-table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>On hand</th>
                    <th>Alert threshold</th>
                  </tr>
                </thead>
                <tbody>
                  {stock.map((item) => (
                    <tr key={item.sku}>
                      <td><strong>{item.product}</strong></td>
                      <td><code>{item.sku}</code></td>
                      <td><Badge state="low-stock">{item.onHand}</Badge></td>
                      <td>{item.threshold}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p style={{ margin: 0, color: 'var(--muted)' }}>No items at or below their alert threshold.</p>
          )}
        </Card>
      )}
    </div>
  );
}
