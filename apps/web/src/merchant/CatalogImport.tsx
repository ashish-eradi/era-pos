import { lazy, Suspense, useEffect, useState } from 'react';
import { UploadCloud, SlidersHorizontal, Plus, Trash2, CheckCircle2 } from 'lucide-react';
import { AlertBanner, Badge, Card, EmptyState, SkeletonBlock, SlideOverDrawer } from '@era/ui';
import { units, type ItemModifier } from '@era/contracts';
import { Action, request } from '../onboarding';
import { CurrencyField, minorUnits } from './CurrencyField';

const BarcodeLabels = lazy(() => import('./BarcodeLabels').then((module) => ({ default: module.BarcodeLabels })));

type Draft = {
  digest: string;
  rows: Array<{
    sku: string;
    currency?: 'INR' | 'USD';
    modifiers?: ItemModifier[];
    photo?: string | null;
    category?: string | null;
    hsn?: string | null;
    product: string;
    barcode: string;
    priceMinor: number;
    openingStock: number | null;
  }>;
  issues: Array<{ row: number; message: string }>;
};

function ModifierFields({ options, currency }: { options: ItemModifier[]; currency: 'INR' | 'USD' }) {
  const [open, setOpen] = useState(options.length > 0);
  const [rows, setRows] = useState(() => options.map((option) => ({ ...option, id: crypto.randomUUID() })));

  return (
    <div className="era-stack" style={{ gap: '0.5rem' }}>
      <button type="button" className="btn-secondary btn-sm" aria-expanded={open} onClick={() => setOpen((v) => !v)} style={{ justifySelf: 'start' }}>
        Item modifiers ({rows.length})
      </button>
      {open && (
        <div className="era-stack" style={{ gap: '0.6rem', padding: '0.75rem', background: 'var(--surface-2)', borderRadius: 'var(--r-sm)' }}>
          {rows.map((row) => (
            <div key={row.id} className="era-row" style={{ alignItems: 'end' }}>
              <label style={{ flex: 1 }}>
                Modifier name
                <input name="modifierName" defaultValue={row.name} required maxLength={60} />
              </label>
              <CurrencyField name="modifierPrice" label="Extra price per unit" currency={currency} initialMinor={row.priceMinor} maxMinor={1_000_000_000} />
              <button type="button" className="btn-ghost btn-sm" onClick={() => setRows((current) => current.filter((r) => r.id !== row.id))}>
                <Trash2 size={14} aria-hidden="true" /> Remove modifier
              </button>
            </div>
          ))}
          <button
            type="button"
            className="btn-secondary btn-sm"
            disabled={rows.length >= 20}
            style={{ justifySelf: 'start' }}
            onClick={() => setRows((current) => [...current, { id: crypto.randomUUID(), name: '', priceMinor: 0 }])}
          >
            <Plus size={14} aria-hidden="true" />Add modifier
          </button>
        </div>
      )}
    </div>
  );
}

async function productPhoto(form: FormData) {
  const file = form.get('photo');
  const remove = form.has('removePhoto');
  if (!(file instanceof File) || !file.size) return remove ? null : undefined;
  if (remove) throw new Error('Choose either a replacement photo or removal');
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5_000_000)
    throw new Error('Choose a PNG, JPEG or WebP image up to 5 MB');
  const image = await createImageBitmap(file).catch(() => {
    throw new Error('Could not read this photo');
  });
  try {
    const scale = Math.min(1, 128 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not resize this photo');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/png');
  } finally {
    image.close();
  }
}

export function CatalogImport({ path, token, currency }: { path: string; token: string; currency: 'INR' | 'USD' }) {
  const [items, setItems] = useState<Draft['rows']>([]);
  const [sort, setSort] = useState<'sku' | 'product' | 'priceMinor'>('sku');
  const [filter, setFilter] = useState('');
  const [search, setSearch] = useState('');
  const [revision, refresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failure, setFailure] = useState('');
  const [adding, setAdding] = useState(false);
  const [decimal, setDecimal] = useState(false);
  const [showImport, setShowImport] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFailure('');
    void request<Draft['rows']>(`${path}/items?${filter}`, token)
      .then((rows) => {
        if (active) setItems(rows);
      })
      .catch((error) => {
        if (active) {
          setItems([]);
          setFailure(String(error.message));
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [path, token, filter, revision]);

  const term = search.trim().toLowerCase();
  const visible = items.filter((item) => [item.product, item.sku, item.barcode].some((value) => value.toLowerCase().includes(term)));
  const sortedVisible = [...visible].sort((a, b) => (sort === 'priceMinor' ? a.priceMinor - b.priceMinor : a[sort].localeCompare(b[sort])));
  const [preview, setPreview] = useState<{ csv: string; draft: Draft }>();

  return (
    <div className="era-stack">
      <Card
        title="Catalog & pricing controls"
        actions={<div className="era-row">
          <button onClick={() => { setDecimal(false); setAdding(true); }}><Plus size={16} /> Add item</button>
          <button type="button" className="btn-secondary" aria-expanded={showImport} onClick={() => setShowImport((v) => !v)}>
            <UploadCloud size={16} aria-hidden="true" /> Import catalog and opening stock
          </button></div>
        }
      >
        <div className="era-stack">
          <div className="era-row" style={{ alignItems: 'end' }}>
            <label style={{ flex: 1, minWidth: '14rem' }}>
              Search catalog
              <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Product, SKU or barcode" />
            </label>
            <label>
              Sort items
              <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
                <option value="sku">SKU</option>
                <option value="product">Product</option>
                <option value="priceMinor">Price</option>
              </select>
            </label>
          </div>

          <Action
            title="Apply attribute filter"
            run={async (form) => {
              const key = String(form.get('attribute')).trim();
              const value = String(form.get('value')).trim();
              if (!!key !== !!value) throw new Error('Enter both an attribute and a value');
              const query = key ? new URLSearchParams([[key, value]]).toString() : '';
              setFilter(query);
              refresh((n) => n + 1);
              return '';
            }}
          >
            <div className="era-row">
              <label>
                <span><SlidersHorizontal size={13} aria-hidden="true" /> Attribute</span>
                <input name="attribute" placeholder="size" />
              </label>
              <label>
                Value
                <input name="value" placeholder="M" />
              </label>
            </div>
          </Action>
        </div>
      </Card>

      <SlideOverDrawer open={adding} title="Add item" onClose={() => setAdding(false)}>
        <Action title="Create item" run={async form => {
          const stock = form.get('openingStock');
          await request(`${path}/items/create`, token, {
            sku: form.get('sku'), product: form.get('product'), barcode: form.get('barcode'),
            priceMinor: minorUnits(form.get('price')), unit: form.get('unit'), allowDecimal: decimal,
            category: form.get('category'), hsn: form.get('hsn'), openingStock: stock === '' ? null : Number(stock),
          });
          setAdding(false);
          refresh(n => n + 1);
          return '';
        }}>
          <label>SKU<input name="sku" maxLength={80} required autoFocus /></label>
          <label>Product name<input name="product" maxLength={150} required /></label>
          <label>Barcode<input name="barcode" maxLength={80} required /></label>
          <CurrencyField name="price" label="Price per unit" currency={currency} maxMinor={1e9} />
          <label>Unit<select name="unit">{units.map(unit => <option key={unit}>{unit}</option>)}</select></label>
          <label><input type="checkbox" checked={decimal} onChange={event => setDecimal(event.target.checked)} /> Allow fractional quantities</label>
          <label>Category<input name="category" maxLength={80} /></label>
          <label>HSN<input name="hsn" pattern="(?:[0-9]{4}|[0-9]{6}|[0-9]{8})" /></label>
          <label>Opening stock<input name="openingStock" type="number" min="0" max={1e9} step={decimal ? 0.001 : 1} /></label>
        </Action>
      </SlideOverDrawer>

      {showImport && (
        <Card
          title="CSV Import Wizard"
          subtitle="Append category to group products or mrp_minor to display the maximum retail price and savings. For weighed goods, add unit (pcs, kg, g, L or ml) and allow_decimal (true or false). Prices use minor units per listed unit. Leave opening stock blank to preserve previously recorded stock."
        >
          <div className="era-stack">
            <Action
              title="Preview CSV"
              run={async (form) => {
                setPreview(undefined);
                const file = form.get('csv');
                if (!(file instanceof File) || !file.size || file.size > 100_000) throw new Error('Choose a CSV file up to 100 KB');
                const csv = await file.text();
                const draft = await request<Draft>(`${path}/preview`, token, { csv });
                setPreview({ csv, draft });
                return draft.issues.length ? 'Fix the listed issues and preview again.' : `${draft.rows.length} rows ready to confirm.`;
              }}
            >
              <label>
                Catalog CSV
                <input name="csv" type="file" accept=".csv,text/csv" required onChange={() => setPreview(undefined)} />
              </label>
            </Action>

            {preview &&
              (preview.draft.issues.length ? (
                <AlertBanner tone="err">
                  <ul style={{ margin: 0, paddingLeft: '1.2rem' }}>
                    {preview.draft.issues.map(({ row, message }, index) => (
                      <li key={index}>Row {row} &middot; {message}</li>
                    ))}
                  </ul>
                </AlertBanner>
              ) : (
                <div className="era-stack">
                  <div className="era-table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>SKU</th>
                          <th>Product</th>
                          <th>Barcode</th>
                          <th>Price (minor units)</th>
                          <th>Opening stock</th>
                          <th>Category</th>
                        </tr>
                      </thead>
                      <tbody>
                        {preview.draft.rows.map((row) => (
                          <tr key={row.sku}>
                            <td><code>{row.sku}</code></td>
                            <td>{row.product}</td>
                            <td><code>{row.barcode}</code></td>
                            <td>{row.priceMinor}</td>
                            <td>{row.openingStock ?? 'Unchanged'}</td>
                            <td>{row.category ?? 'Unchanged'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <Action
                    key={preview.draft.digest}
                    title="Confirm and publish"
                    run={async () => {
                      const result = await request<{ version: string; replayed: boolean }>(`${path}/confirm`, token, {
                        csv: preview.csv,
                        digest: preview.draft.digest,
                      });
                      refresh((n) => n + 1);
                      return `Catalog version ${result.version} ${result.replayed ? 'already published' : 'published'}.`;
                    }}
                  />
                </div>
              ))}
          </div>
        </Card>
      )}

      {!loading && !failure && items.length > 0 && (
        <Suspense fallback={null}>
          <BarcodeLabels items={sortedVisible} />
        </Suspense>
      )}

      {failure && <AlertBanner tone="err">{failure}</AlertBanner>}

      {loading ? (
        <SkeletonBlock label="Loading catalog…" />
      ) : !failure && !visible.length ? (
        <EmptyState
          title="No matching catalog items"
          description="Adjust your search or attribute filter, or import a branch catalog CSV."
        />
      ) : (
        <div className="era-table-wrap">
          <table>
            <thead>
              <tr>
                <th>SKU</th>
                <th>Barcode</th>
                <th>Product and price</th>
              </tr>
            </thead>
            <tbody>
              {sortedVisible.map((item) => (
                  <tr key={item.sku}>
                    <td>
                      <code>{item.sku}</code>
                      {item.category && <div style={{ marginTop: '0.25rem' }}><Badge state="info">{item.category}</Badge></div>}
                    </td>
                    <td><code>{item.barcode}</code></td>
                    <td>
                      <Action
                        key={JSON.stringify(item)}
                        title="Save item"
                        run={async (form) => {
                          const prices = form.getAll('modifierPrice');
                          const modifiers = form.getAll('modifierName').map((name, i) => ({
                            name: String(name).trim(),
                            priceMinor: minorUnits(prices[i]),
                          }));
                          await request(`${path}/items`, token, {
                            modifiers,
                            sku: item.sku,
                            photo: await productPhoto(form),
                            category: form.get('category'),
                            hsn: form.get('hsn'),
                            product: form.get('product'),
                            priceMinor: minorUnits(form.get('price')),
                          });
                          refresh((n) => n + 1);
                          return 'Saved';
                        }}
                      >
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(11rem, 1fr))', gap: '0.75rem' }}>
                          <label>Product<input name="product" required maxLength={150} defaultValue={item.product} /></label>
                          <CurrencyField name="price" label="Price" currency={currency} initialMinor={item.priceMinor} maxMinor={1_000_000_000} />
                          <label>HSN<input name="hsn" inputMode="numeric" pattern="(?:[0-9]{4}|[0-9]{6}|[0-9]{8})" defaultValue={item.hsn ?? ''} /></label>
                          <label>Category<input name="category" maxLength={80} defaultValue={item.category ?? ''} /></label>
                        </div>

                        {item.photo && (
                          <div className="era-row">
                            <img src={item.photo} alt={item.product} loading="lazy" height="64" style={{ borderRadius: 'var(--r-xs)', border: '1px solid var(--line)' }} />
                            <label><input name="removePhoto" type="checkbox" />Remove photo</label>
                          </div>
                        )}
                        <label>Product photo<input name="photo" type="file" accept="image/png,image/jpeg,image/webp" /></label>
                        <ModifierFields options={item.modifiers ?? []} currency={currency} />
                      </Action>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}

      {!loading && visible.length > 0 && (
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
          <CheckCircle2 size={14} aria-hidden="true" /> Showing {visible.length} of {items.length} branch SKUs
        </p>
      )}
    </div>
  );
}
