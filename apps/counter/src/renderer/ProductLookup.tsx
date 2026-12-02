import { useEffect, useMemo, useRef, useState } from 'react';
import type { CatalogSnapshotV1 } from '@era/contracts';

type Item = CatalogSnapshotV1['items'][number];
const pageSize = 20;
function facets(item: Item) {
  const attributes = Object.fromEntries(Object.entries(item.attributes).map(([name, value]) =>
    [name.toLowerCase().replace(/[ _-]/g, ''), value]));
  return { Category: item.category || 'Uncategorized', Size: attributes.size, Colour: attributes.colour || attributes.color,
    'Pack size': attributes.packsize || attributes.pack };
}
type Facet = keyof ReturnType<typeof facets>;
const fields: Facet[] = ['Category', 'Size', 'Colour', 'Pack size'];

export function ProductLookup({ items, money, summary, add, close, cart }: {
  items: Item[]; money: (minor: number) => string; summary: string;
  add: (sku: string) => void; close: () => void; cart: Record<string, number>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, search] = useState('');
  const [filters, filter] = useState<Partial<Record<Facet, string>>>({});
  const [page, setPage] = useState(0);
  const [selected, select] = useState(0);
  const [feedback, setFeedback] = useState('');
  useEffect(() => { dialog.current?.showModal(); }, []);
  const entries = useMemo(() => items.map(item => ({ item, facets: facets(item) })), [items]);
  const choices = useMemo(() => fields.map(field => [...new Set(entries.map(entry => entry.facets[field]).filter(Boolean))].sort()), [entries]);
  const results = useMemo(() => {
    const code = query.trim().toLowerCase();
    const exact: Item[] = [], partial: Item[] = [];
    for (const entry of entries) {
      if (fields.some(field => filters[field] && filters[field] !== entry.facets[field])) continue;
      const {item} = entry;
      if ([item.barcode, item.sku].some(value => value.toLowerCase() === code)) exact.push(item);
      else if ([item.product, item.sku, item.barcode, ...Object.values(item.attributes)].some(value => value.toLowerCase().includes(code))) partial.push(item);
    }
    return exact.concat(partial);
  }, [entries, filters, query]);
  const rows = results.slice(page * pageSize, (page + 1) * pageSize);
  const available = (item: Item) => (cart[item.sku] || 0) < Math.min(1000, item.onHand);
  function choose(item: Item) {
    if (!available(item)) { setFeedback('Available quantity reached.'); return; }
    add(item.sku);
    setFeedback('Added ' + item.product + ' · ' + item.sku);
  }
  function move(index: number) {
    const next = Math.min(Math.max(0, index), rows.length - 1);
    select(next);
    dialog.current?.querySelectorAll('.lookup-result')[next]?.scrollIntoView({block: 'nearest'});
  }
  function resetPage(next = 0) { setPage(next); select(0); }
  return <dialog ref={dialog} className="lookup-dialog" aria-labelledby="lookup-title" onCancel={close}
    onKeyDown={event => {
      if (event.key === 'F5') { event.preventDefault(); close(); return; }
      if (!(event.target instanceof HTMLInputElement || (event.target instanceof Element && event.target.closest('.lookup-result')))) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault(); move(selected + (event.key === 'ArrowDown' ? 1 : -1));
      } else if (event.key === 'Enter' && rows[selected]) { event.preventDefault(); choose(rows[selected]); }
    }}>
    <header className="era-between"><h3 id="lookup-title">Find product</h3><button className="btn-secondary" onClick={close}>Back to scan <kbd>F5</kbd></button></header>
    <p>Current bill · {summary}</p>
    <label>Search products<input autoFocus type="search" value={query} onChange={event => { search(event.target.value); resetPage(); }} placeholder="Name, barcode or item code" /></label>
    <div className="lookup-filters">{fields.map((field, i) => choices[i].length > 0 && <label key={field}>{field}
      <select value={filters[field] || ''} onChange={event => {filter({...filters, [field]: event.target.value}); resetPage();}}>
        <option value="">All</option>{choices[i].map(value => <option key={value}>{value}</option>)}
      </select></label>)}</div>
    <div className="lookup-results">{rows.map((item, index) => <button type="button" key={item.sku} className="lookup-result"
      aria-label={'Add ' + item.product + ', ' + item.sku} data-selected={selected === index} aria-disabled={!available(item)}
      onFocus={() => select(index)} onClick={() => {select(index); choose(item);}}>
      <span>{item.photo && <img src={item.photo} alt="" loading="lazy" className="lookup-photo" />}<b>{[item.product, Object.values(item.attributes).join(' / ')].filter(Boolean).join(' · ')}</b><small>{item.sku} · {item.onHand} on hand</small></span>
      <strong>{money(item.priceMinor)}</strong><span>{available(item) ? 'Add' : 'Unavailable'}</span>
    </button>)}{!rows.length && <p>No matching variants</p>}</div>
    <footer className="era-between"><button disabled={!page} onClick={() => resetPage(page - 1)}>Previous</button>
      <span>{results.length ? page * pageSize + 1 : 0}–{page * pageSize + rows.length} of {results.length}</span>
      <button disabled={(page + 1) * pageSize >= results.length} onClick={() => resetPage(page + 1)}>Next</button></footer>
    <small role="status">{feedback}</small>
  </dialog>;
}
