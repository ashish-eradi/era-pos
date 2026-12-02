import { SendReceipt } from './SendReceipt';
import { RegisterInvoice } from './RegisterInvoice';
import { SaleReceipt } from '../SaleReceipt';
import { Returns } from './Returns';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import {
  Search, Tag, PauseCircle, PlayCircle, User, Copy, Printer, Store, Package, ShoppingBasket,
  ArrowRight, RefreshCw, CreditCard, Banknote, Smartphone, BookOpen, Split,
} from 'lucide-react';
import { Badge, EmptyState } from '@era/ui';
import { discountQuote, pricedLines, catalogLine, saleTotals, gstStates } from '@era/contracts';
import type { CatalogSnapshotV1 } from '@era/contracts';
import type { CashState, ReceiptFilter } from '../bridge';

const blankBuyer = { name: '', address: '', gstin: '', deliveryAddress: '' };

export function Checkout({
  page,
  navigate,
  catalog,
  reloadCatalog,
}: {
  page: string;
  navigate: (page: string) => void;
  catalog?: CatalogSnapshotV1;
  reloadCatalog: () => Promise<void>;
}) {
  const [state, setState] = useState<CashState>();
  const clearDialog = useRef<HTMLDialogElement>(null);
  const [customerQuery, searchCustomer] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi' | 'split' | 'credit' | 'card'>('cash');
  const [selectedCustomer, setCustomer] = useState('');
  const customerCode = state?.upi ? state.upi.customerCode : selectedCustomer || undefined;
  const [buyerDetails, setBuyerDetails] = useState(blankBuyer);
  const buyer = state?.upi?.buyer ?? (Object.values(buyerDetails).some(Boolean) ? buyerDetails : undefined);
  const [destination, setDestination] = useState('');
  const placeOfSupply = state?.upi?.placeOfSupply ?? (destination || catalog?.receiptGstin?.slice(0, 2));
  const [options, setOptions] = useState<Record<string, string[]>>({});
  const [cart, setCart] = useState<Record<string, number>>({});
  const searchInput = useRef<HTMLInputElement>(null);
  const shiftForm = useRef<HTMLFormElement>(null);
  const saleForm = useRef<HTMLFormElement>(null);
  const [category, setCategory] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [browseOverride, setBrowseOverride] = useState<boolean>();
  const [operationId, setOperationId] = useState<string>(() => crypto.randomUUID());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [cashPart, setCashPart] = useState('');
  const [tender, setTender] = useState('');
  const [reduction, setReduction] = useState('');
  const [coupon, setCoupon] = useState('');
  const [discount, setDiscount] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [close, showClose] = useState(false);
  const [returnId, setReturnId] = useState('');
  const [lastReceipt, setLastReceipt] = useState('');
  const [selectedReceiptId, setSelectedReceiptId] = useState('');

  useEffect(() => {
    void window.counter
      .cashState()
      .then((current) => {
        setState(current);
        if (current.upi) {
          setOperationId(current.upi.operationId);
          setOptions(Object.fromEntries(current.upi.lines.map((line) => [line.sku, line.modifierNames ?? []])));
          setCart(Object.fromEntries(current.upi.lines.map(({ sku, quantity }) => [sku, quantity])));
        }
      })
      .catch(() => setError('Checkout storage is unavailable'));
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(() => setNotice(''), 6000);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  const [history, setHistory] = useState<{ filter: ReceiptFilter; rows: CashState['receipts'] }>();
  async function findReceipts(filter: ReceiptFilter) {
    const rows = await window.counter.searchReceipts(filter);
    setHistory({ filter, rows });
  }
  const visibleReceipts = history ? history.rows.slice(0, 20) : state?.receipts ?? [];
  const latestReceipt = state?.receipts.find((sale) => sale.operationId === lastReceipt);

  function registrationForm(sale: CashState['receipts'][number]) {
    if (!catalog?.eInvoiceEnabled || !sale.payload.buyer?.gstin || sale.registration) return null;
    if (sale.status !== 'synced') return <p>Sync this receipt to register its e-invoice.</p>;
    return (
      <RegisterInvoice
        key={sale.operationId}
        busy={busy}
        issue={(details) =>
          void run(async () => {
            const updated = await window.counter.registerInvoice(sale.operationId, details);
            setState(updated);
            if (history) await findReceipts(history.filter);
            const stamp = (await window.counter.searchReceipts({ id: sale.operationId }))[0]?.registration;
            setNotice(stamp?.ewayOutstanding ? 'IRN registered. Check the outstanding e-way bill in ClearTax.' : 'E-invoice registered.');
          })
        }
      />
    );
  }

  const pending = state?.pending ?? 0;
  useEffect(
    () =>
      window.counter.onShiftChanged(() => {
        setCart({});
        setOptions({});
        setCustomer('');
        setCashPart('');
        setBuyerDetails(blankBuyer);
        setDestination('');
        setDiscount(false);
        showClose(false);
        setOperationId(crypto.randomUUID());
        void window.counter.cashState().then(setState).catch(() => setError('Unable to refresh shift'));
      }),
    [],
  );

  useEffect(() => {
    if (!pending || page === 'Locked') return;
    const reconnect = () => {
      void window.counter.syncCash().catch(() => window.counter.cashState()).then(setState).catch(() => undefined);
    };
    const timer = window.setInterval(reconnect, 15_000);
    window.addEventListener('online', reconnect);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('online', reconnect);
    };
  }, [pending, page]);

  const currency = catalog?.currency ?? state?.receipts[0]?.payload.currency;
  const money = (amount: number, code = currency) =>
    code ? new Intl.NumberFormat(code === 'INR' ? 'en-IN' : undefined, { style: 'currency', currency: code }).format(amount / 100) : `${amount} minor units`;
  const items = catalog?.items ?? [];
  const productCount = `${items.length} ${items.length === 1 ? 'product' : 'products'}`;
  const payment = state?.upi;
  const lastAttempt = state?.queue.map((entry) => entry.attemptedAt ?? '').sort().at(-1);
  const pendingSales = state?.queue.filter((entry) => entry.status === 'pending').length ?? 0;

  useEffect(() => {
    const shortcuts = (event: KeyboardEvent) => {
      if (clearDialog.current?.open || page === 'Locked' || busy || event.repeat || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return;
      const tabs = ['Sell', 'Receipts', 'Returns', 'Register'];
      const tab = ['F1', 'F2', 'F3', 'F4'].indexOf(event.key);
      if (tab >= 0) {
        event.preventDefault();
        navigate(tabs[tab]);
        return;
      }
      if (page !== 'Sell') return;
      if (event.key === 'F5') {
        event.preventDefault();
        searchInput.current?.focus();
      }
      if (event.key === 'F8' && !state?.shift) {
        event.preventDefault();
        shiftForm.current?.requestSubmit();
      }
      if (event.key === 'F9' && !payment && !close && saleForm.current?.elements.namedItem('tendered')) {
        event.preventDefault();
        saleForm.current.requestSubmit();
      }
      if (event.key === 'F10' && state?.shift && !payment) {
        event.preventDefault();
        showClose(true);
      }
      if (event.key === 'Escape' && !payment && !close && Object.values(cart).some(Boolean)) {
        event.preventDefault();
        clearDialog.current?.showModal();
      }
    };
    window.addEventListener('keydown', shortcuts);
    return () => window.removeEventListener('keydown', shortcuts);
  }, [page, navigate, busy, state?.shift, payment, close, cart]);

  const [seconds, setSeconds] = useState(10);
  useEffect(() => {
    if (page === 'Locked' || payment?.status !== 'pending' || !payment.shortUrl || busy) return;
    let remaining = 10;
    setSeconds(remaining);
    const timer = window.setInterval(() => {
      setSeconds(--remaining);
      if (remaining > 0) return;
      window.clearInterval(timer);
      setBusy(true);
      void window.counter
        .upi()
        .then(() => window.counter.cashState())
        .then(setState)
        .catch(() => setError('UPI status unavailable. Checking again shortly.'))
        .finally(() => setBusy(false));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [payment, busy, page]);

  useEffect(() => {
    if (page !== 'Sell' || !state?.shift || busy || close || payment || !catalog) return;
    let buffer = '';
    let lastKey = 0;
    function scan(event: KeyboardEvent) {
      if (
        clearDialog.current?.open ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.isComposing ||
        (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))
      ) {
        buffer = '';
        return;
      }
      if (event.timeStamp - lastKey > 100) buffer = '';
      lastKey = event.timeStamp;
      if (event.key === 'Enter') {
        const item = buffer && catalog?.items.find(({ barcode }) => barcode === buffer);
        buffer = '';
        if (item) {
          event.preventDefault();
          setCart((current) =>
            (current[item.sku] ?? 0) < Math.min(1000, item.onHand)
              ? { ...current, [item.sku]: Math.min(item.onHand, 1000, Math.round(((current[item.sku] ?? 0) + 1) * 1000) / 1000) }
              : current,
          );
        }
      } else if (event.key.length === 1) buffer += event.key;
      else if (event.key !== 'Shift') buffer = '';
    }
    window.addEventListener('keydown', scan, true);
    return () => window.removeEventListener('keydown', scan, true);
  }, [page, catalog, state?.shift, busy, close, payment]);

  useEffect(() => {
    if (!Object.values(cart).some(Boolean)) {
      setCustomer('');
      searchCustomer('');
      setMethod('cash');
      setCoupon('');
      setReduction('');
      setDiscount(false);
    }
  }, [cart]);

  const basket = items
    .filter(({ sku }) => cart[sku])
    .map((item) => {
      const selected = (item.modifiers ?? []).filter((m) => options[item.sku]?.includes(m.name)).map((m) => m.name);
      return catalogLine(item, cart[item.sku], catalog!, selected);
    });
  const offerCode = payment ? payment.offerCode : discount && coupon.trim() ? coupon.trim().toUpperCase() : undefined;
  const quote = discountQuote(basket, catalog?.discountPolicy ?? undefined, offerCode, payment?.pricedAt ?? new Date().toISOString());
  const lines = pricedLines(basket, quote);
  const checkoutLines = lines.map(({ sku, quantity, modifiers }) => ({ sku, quantity, modifierNames: modifiers?.map((m) => m.name) }));
  const discountMinor = payment?.discountMinor ?? (offerCode ? quote.offerMinor : discount ? Math.round(Number(reduction) * 100) : 0);
  const needsApproval = !offerCode && discountMinor > quote.limit;
  const invalidOffer = !!offerCode && (!quote.eligible || !quote.offerMinor);
  const totals = saleTotals(lines, Number.isSafeInteger(discountMinor) ? discountMinor : 0);

  useEffect(() => {
    const completed = !!latestReceipt && !lines.length;
    const rows = lines.map((line, i) => ({
      product: [line.product, ...(line.modifiers ?? []).map((m) => m.name)].join(' · '),
      quantity: line.quantity,
      amount: totals.breakdown[i].payable,
    }));
    const final = completed ? saleTotals(latestReceipt.payload.lines, latestReceipt.payload.discountMinor) : undefined;
    window.counter.updateCustomerDisplay(
      page === 'Sell' && currency && (completed || rows.length)
        ? {
            currency,
            lines: rows,
            total: final?.total ?? totals.total,
            completed,
            credit: completed && latestReceipt.payload.tender === 'credit',
          }
        : null,
    );
  }, [page, currency, latestReceipt, lines, totals]);

  const search = query.trim().toLowerCase();
  const categoryOf = (item: CatalogSnapshotV1['items'][number]) => item.category?.trim() || 'Uncategorized';
  const categories = [...new Set(items.map(categoryOf))].sort((a, b) => a.localeCompare(b));
  const activeCategory = category && categories.includes(category) ? category : null;
  const matches = items
    .filter((item) => !activeCategory || categoryOf(item) === activeCategory)
    .filter(({ product, sku, barcode }) => [product, sku, barcode].some((value) => value.toLowerCase().includes(search)));

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setNotice('');
    setError('');
    try {
      await work();
    } catch (failure) {
      const message = failure instanceof Error ? failure.message.replace(/^.*?Error: /, '').replace(/^Error: /, '') : 'Operation failed';
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  function add(sku: string) {
    const available = items.find((item) => item.sku === sku)?.onHand ?? 0;
    setCart((current) =>
      (current[sku] ?? 0) < Math.min(1000, available)
        ? { ...current, [sku]: Math.min(available, 1000, Math.round(((current[sku] ?? 0) + 1) * 1000) / 1000) }
        : current,
    );
  }

  function count(event: FormEvent<HTMLFormElement>, closing: boolean) {
    event.preventDefault();
    const amount = Math.round(Number(new FormData(event.currentTarget).get('amount')) * (currency ? 100 : 1));
    void run(async () => {
      if (!closing) setState(await window.counter.openShift(amount));
      else {
        const result = await window.counter.closeShift(amount);
        setState(result.state);
        showClose(false);
        setCart({});
        setOptions({});
        setCustomer('');
        setCashPart('');
        setBuyerDetails(blankBuyer);
        setDestination('');
        setOperationId(crypto.randomUUID());
        setNotice(`Shift closed. Expected ${money(result.expected)}. Variance ${money(result.variance)}.`);
      }
    });
  }

  async function complete(
    tenderedMinor: number,
    discountMinor: number,
    approval?: string,
    tender?: 'upi' | 'credit' | 'card',
    cardReference?: string,
  ) {
    if (!state?.shift || !catalog) return;
    let id: string;
    try {
      id = state.pendingCredit
        ? await window.counter.resolveCredit(state.pendingCredit)
        : await window.counter.cashSale({
            operationId,
            shiftId: state.shift.id,
            catalogVersion: catalog.version,
            lines: checkoutLines,
            discountMinor,
            offerCode,
            tenderedMinor,
            approval,
            tender,
            cardReference,
            fallback,
            placeOfSupply,
            buyer,
            customerCode,
          });
    } catch (failure) {
      setState(await window.counter.cashState());
      throw failure;
    }
    setMethod('cash');
    setTender('');
    setReduction('');
    setLastReceipt(id);
    setCart({});
    setOptions({});
    setCustomer('');
    setCashPart('');
    setBuyerDetails(blankBuyer);
    setDestination('');
    setQuery('');
    setDiscount(false);
    setFallback(false);
    setOperationId(crypto.randomUUID());
    const next = await window.counter.cashState();
    setState(next);
    await reloadCatalog();
    const saved = next.receipts.find((item) => item.operationId === id);
    const change = saved ? saved.payload.tenderedMinor - saleTotals(saved.payload.lines, saved.payload.discountMinor).total : 0;
    setNotice(
      tender === 'card'
        ? 'Card sale recorded.'
        : tender === 'credit'
          ? 'Sale charged to customer Khata.'
          : tender
            ? saved?.payload.cashPortionMinor
              ? 'Split sale saved.'
              : 'UPI sale saved.'
            : `Sale saved. Change ${money(change)}.`,
    );
    void window.counter.syncCash().then(setState).catch(() => undefined);
  }

  function sell(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (method === 'credit' && !needsApproval) {
      if (customerCode && !invalidOffer) void run(() => complete(0, discountMinor, undefined, 'credit'));
      return;
    }
    const data = new FormData(event.currentTarget);
    if (method === 'card' && !payment) {
      void run(() => complete(totals.total, discountMinor, String(data.get('approval') ?? '').trim(), 'card', String(data.get('cardReference') ?? '').trim().toUpperCase()));
      return;
    }
    void run(() => complete(Math.round(Number(data.get('tendered')) * 100), discountMinor, String(data.get('approval') ?? '').trim()));
  }

  function checkUpi(create: boolean) {
    if (!state?.shift || !catalog) return;
    const input = {
      operationId,
      cashPortionMinor: Math.round(Number(cashPart) * 100),
      placeOfSupply,
      buyer,
      customerCode,
      shiftId: state.shift.id,
      catalogVersion: catalog.version,
      lines: checkoutLines,
      discountMinor,
      offerCode,
      tenderedMinor: 0,
    };
    void run(async () => {
      try {
        await window.counter.upi(create ? input : undefined);
      } finally {
        setState(await window.counter.cashState());
      }
    });
  }

  const denominations = currency === 'INR' ? [10, 50, 100, 200, 500] : [1, 5, 10, 20, 100];
  const roundedAmounts = denominations.map((note) => Math.ceil(totals.total / (100 * note)) * note);
  const cashSuggestions = [...new Set(roundedAmounts)].filter((amount) => amount * 100 > totals.total).slice(0, 3);

  const browsing = browseOverride ?? (Boolean(search) || !lines.length);
  useEffect(() => setBrowseOverride(undefined), [search, Boolean(lines.length)]);

  const tenderIcons = {
    cash: Banknote,
    upi: Smartphone,
    split: Split,
    credit: BookOpen,
    card: CreditCard,
  } as const;

  return (
    <section aria-labelledby="checkout-title">
      <dialog aria-labelledby="clear-title" ref={clearDialog}>
        <h3 id="clear-title">Clear the current cart?</h3>
        <p style={{ color: 'var(--muted)', marginTop: 0 }}>Any unsaved item selections and modifiers in this cart will be removed.</p>
        <form method="dialog" className="era-row">
          <button autoFocus className="btn-secondary">Keep cart</button>
          <button
            className="btn-danger"
            onClick={() => {
              setCart({});
              setOptions({});
              setCustomer('');
              setCashPart('');
              setBuyerDetails(blankBuyer);
              setDestination('');
              setTender('');
              setReduction('');
              setDiscount(false);
              setOperationId(crypto.randomUUID());
            }}
          >
            Clear cart
          </button>
        </form>
      </dialog>

      <header className="counter-heading">
        <div className="era-row">
          <h2 id="checkout-title">{page === 'Sell' ? 'Billing counter' : page}</h2>
          {state?.shift && page === 'Sell' && (
            <Badge state="synced">Shift open</Badge>
          )}
        </div>
        <div className="era-row">
          {page === 'Sell' && state?.shift && (
            <button type="button" className="btn-secondary" disabled={busy || !!payment} onClick={() => showClose(!close)}>
              {close ? 'Back to checkout' : 'Close shift'} {!close && <kbd>F10</kbd>}
            </button>
          )}
          <button type="button" className="btn-secondary" onClick={() => navigate('Register')}>
            {pending} pending{state?.rejected ? ` ? ${state.rejected} need review` : ''}
          </button>
        </div>
      </header>

      {pendingSales > 0 && (
        <p className="queue-notice" role="status">
          {pendingSales} {pendingSales === 1 ? 'sale waiting' : 'sales waiting'} to sync.
          {lastAttempt && ` Last attempt ${new Date(lastAttempt).toLocaleTimeString()}.`}
        </p>
      )}
      {!!state?.rejected && (
        <p className="queue-rejected" role="alert">
          {state.rejected} sales rejected. Review them in Register.
        </p>
      )}

      <div hidden={page !== 'Sell'}>
        {!state ? (
          <div className="skeleton" role="status" aria-label="Loading checkout" />
        ) : state.pendingCredit ? (
          <section className="panel era-stack" style={{ maxWidth: '30rem', margin: '2rem auto' }}>
            <h3>Credit sale awaiting confirmation</h3>
            <p style={{ margin: 0, color: 'var(--muted)' }}>Receipt <code>{state.pendingCredit}</code></p>
            <button disabled={busy} onClick={() => void run(() => complete(0, 0, undefined, 'credit'))}>
              Check credit sale
            </button>
          </section>
        ) : !state.shift ? (
          <div className="shift-start">
          <div className="shift-context">
            <Store size={28} aria-hidden="true" />
            <h3>{catalog?.merchantName || 'Register overview'}</h3>
            <dl>
              <div><dt>Branch catalog</dt><dd>{catalog ? productCount : 'Awaiting download'}</dd></div>
              <div><dt>Parked sales</dt><dd>{state.parked.length}</dd></div>
            </dl>
          </div>
          <form ref={shiftForm} onSubmit={(event) => count(event, false)} className="shift-float">
            <div>
              <h3>Start your shift</h3>
              <p>Count the cash in your drawer before taking the first sale.</p>
            </div>
            <label>
              Opening cash ({currency ?? 'minor units'})
              <input name="amount" type="number" min="0" step={currency ? '.01' : '1'} required defaultValue="0" />
            </label>
            <button disabled={busy || !state}>
              Open shift <kbd>F8</kbd>
            </button>
          </form>
          </div>
        ) : close ? (
          <form onSubmit={(event) => count(event, true)} className="panel era-stack" style={{ maxWidth: '30rem', margin: '2rem auto' }}>
            <div>
              <h3>Blind cash drawer count</h3>
              <p style={{ margin: 0, color: 'var(--muted)' }}>Count physical cash in the drawer before completing shift reconciliation.</p>
            </div>
            <label>
              Counted cash ({currency ?? 'minor units'})
              <input name="amount" type="number" min="0" step={currency ? '.01' : '1'} required />
            </label>
            <button disabled={busy}>Submit blind count</button>
          </form>
        ) : (
          <div className="sell-grid">
            <div className="panel bill-workspace">
              <div className="catalog-pane">
                <div className="sell-section-title"><Package size={18} aria-hidden="true" /><h3>Product catalog</h3><small>{productCount}</small></div>
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (!search || busy || payment) return;
                    const match = items.find((item) => item.barcode === query.trim()) ??
                      items.find((item) => item.sku.toLowerCase() === search) ??
                      (matches.length === 1 && matches[0].product.toLowerCase().includes(search) ? matches[0] : undefined);
                    if (!match) {
                      setError(matches.length ? 'Choose an item from the results.' : 'No matching item in the catalog.');
                      return;
                    }
                    if ((cart[match.sku] ?? 0) >= Math.min(1000, match.onHand)) {
                      setError('Available quantity reached');
                      return;
                    }
                    setError('');
                    add(match.sku);
                    setQuery('');
                  }}
                >
                  <label className="search-bar-box">
                    <Search size={18} aria-hidden="true" />
                    <input aria-label="Scan barcode or search items" ref={searchInput} value={query} placeholder="Scan barcode or search items" onChange={(event) => setQuery(event.target.value)} />
                    <kbd>F5</kbd>
                  </label>
                </form>

                <button type="button" className="btn-secondary browse-toggle" aria-controls="catalog-results" aria-expanded={browsing} onClick={() => setBrowseOverride(!browsing)}>
                  {browsing ? 'Hide catalog' : 'Browse catalog'}
                </button>
                <div id="catalog-results" className="catalog-browser" hidden={!browsing}>
                  {categories.length > 1 && (
                    <div className="category-strip" role="group" aria-label="Product categories">
                      <button type="button" aria-pressed={!activeCategory} onClick={() => setCategory(null)}>
                        All products
                      </button>
                      {categories.map((name) => (
                        <button key={name} type="button" aria-pressed={activeCategory === name} onClick={() => setCategory(name)}>
                          {name}
                        </button>
                      ))}
                    </div>
                  )}

                  {matches.length ? (
                    <ul className="product-list">
                      {matches.map((item) => (
                        <li key={item.sku}>
                          <button
                            className="product-tile"
                            type="button"
                            aria-label={`Add ${item.product}, ${item.sku}`}
                            disabled={busy || !!payment || (cart[item.sku] ?? 0) >= Math.min(1000, item.onHand)}
                            onClick={() => add(item.sku)}
                          >
                            {item.photo && <img className="product-photo" src={item.photo} alt="" loading="lazy" />}

                            <b>{item.product}</b>
                            <div>
                              <strong>
                                {money(item.priceMinor)}
                                {item.unit && item.unit !== 'pcs' && ' / ' + item.unit}
                              </strong>
                              {item.mrpMinor != null && item.mrpMinor > item.priceMinor && (
                                <span className="mrp-strike">{money(item.mrpMinor)}</span>
                              )}
                            </div>
                            <small>{item.sku} &middot; {item.onHand} on hand</small>
                            {Object.entries(item.attributes).map(([key, value]) => (
                              <small key={key}>{key}: {value}</small>
                            ))}
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <EmptyState
                      title={catalog ? 'No matching products' : 'Catalog not downloaded'}
                      description={catalog ? 'Clear your search or select another category.' : 'Download the branch catalog from Register setup to begin selling.'}
                    />
                  )}
                </div>
              </div>

              <section className="bill-paper" aria-label="Current bill">
                <div className="basket-head">
                  <h3 className="sell-section-title"><ShoppingBasket size={18} aria-hidden="true" />Current bill <small>{lines.length} {lines.length === 1 ? 'line' : 'lines'}</small></h3>
                  {lines.length > 0 && (
                    <button
                      type="button"
                      className="btn-secondary btn-sm"
                      style={{ minHeight: '36px' }}
                      disabled={busy || !!payment || discount}
                      onClick={() =>
                        void run(async () => {
                          setState(await window.counter.parkSale(operationId, checkoutLines, customerCode));
                          setCart({});
                          setOptions({});
                          setCustomer('');
                          setCashPart('');
                          setBuyerDetails(blankBuyer);
                          setDestination('');
                          setTender('');
                          setReduction('');
                          setQuery('');
                          setLastReceipt('');
                          setOperationId(crypto.randomUUID());
                          setNotice('Sale parked on this register.');
                        })
                      }
                    >
                      <PauseCircle size={15} aria-hidden="true" /> Park sale
                    </button>
                  )}
                </div>

                {!lines.length && <p className="empty-cart">Scan a barcode or choose a product to start a sale.</p>}
                {!lines.length &&
                  state.parked.map((draft) => (
                    <button
                      key={draft.id}
                      className="btn-secondary"
                      style={{ justifyContent: 'space-between' }}
                      disabled={busy || !!payment}
                      onClick={() =>
                        void run(async () => {
                          const parked = await window.counter.resumeSale(draft.id);
                          if (parked.some((line) => !items.some((item) => item.sku === line.sku)))
                            throw new Error('A parked product is missing from this catalog');
                          setOptions(Object.fromEntries(parked.map((line) => [line.sku, line.modifierNames ?? []])));
                          setCart(Object.fromEntries(parked.map((line) => [line.sku, line.quantity])));
                          setCustomer(draft.customerCode ?? '');
                          setOperationId(draft.id);
                          setNotice('Parked sale resumed at current catalog prices.');
                        })
                      }
                    >
                      <PlayCircle size={16} aria-hidden="true" />
                      <span>Resume {draft.items} lines &middot; {new Date(draft.parkedAt).toLocaleTimeString()}</span>
                    </button>
                  ))}

                <fieldset className="bill-items" disabled={busy} aria-label="Bill items">
                  {lines.length > 0 && <div className="bill-columns" aria-hidden="true"><span>Item / rate</span><span>Quantity</span><span>Amount</span></div>}
                  <ul className="bill-lines">
                    {lines.map((line, i) => (
                      <li key={line.sku}>
                        <div className="bill-item">
                          <b>{line.product}</b>
                          <small>
                            {line.sku} &middot; {line.mrpMinor != null && <>MRP {money(line.mrpMinor)} &middot; </>}
                            {money(line.unitMinor)} / {line.unit || 'unit'}
                          </small>
                        </div>

                        {items
                          .find((item) => item.sku === line.sku)
                          ?.modifiers?.map((option) => (
                            <label key={option.name}>
                              <input
                                type="checkbox"
                                disabled={!!payment}
                                checked={!!options[line.sku]?.includes(option.name)}
                                onChange={(event) => {
                                  const checked = event.target.checked;
                                  setOptions((current) => ({
                                    ...current,
                                    [line.sku]: checked
                                      ? [...(current[line.sku] ?? []), option.name]
                                      : current[line.sku]?.filter((name) => name !== option.name) ?? [],
                                  }));
                                }}
                              />
                              {option.name} +{money(option.priceMinor)} per unit
                            </label>
                          ))}

                        <div className="basket-qty-row">
                          <button
                            type="button"
                            className="btn-secondary"
                            disabled={!!payment}
                            onClick={() => {
                              if (line.quantity <= 1) setOptions((current) => ({ ...current, [line.sku]: [] }));
                              setCart((current) => ({ ...current, [line.sku]: Math.max(0, current[line.sku] - 1) }));
                            }}
                            aria-label={`Remove one ${line.product}`}
                          >
                            &minus;
                          </button>
                          <label>
                            <input
                              aria-label={`Quantity for ${line.product}`}
                              type="number"
                              min={line.allowDecimal ? '0.001' : '1'}
                              step={line.allowDecimal ? '0.001' : '1'}
                              max={Math.min(1000, items.find(({ sku }) => sku === line.sku)!.onHand)}
                              key={line.quantity}
                              defaultValue={line.quantity}
                              required
                              disabled={!!payment}
                              onKeyDown={(event) => {
                                if (event.key === 'Enter') {
                                  event.preventDefault();
                                  event.currentTarget.blur();
                                }
                              }}
                              onBlur={(event) => {
                                const field = event.currentTarget;
                                const quantity = field.valueAsNumber;
                                if (field.validity.valid) setCart((current) => ({ ...current, [line.sku]: quantity }));
                                else field.value = String(line.quantity);
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            className="btn-secondary"
                            aria-label={`Add one ${line.product}`}
                            disabled={!!payment || line.quantity >= Math.min(1000, items.find((item) => item.sku === line.sku)!.onHand)}
                            onClick={() => add(line.sku)}
                          >
                            +
                          </button>
                        </div>
                        <strong className="bill-amount">{money(totals.breakdown[i].payable)}</strong>
                      </li>
                    ))}
                  </ul>
                </fieldset>
                {lines.length > 0 && (
                  <fieldset disabled={busy} className="bill-options" aria-label="Bill options">
                {!!catalog?.customers?.length && (
                  <details className={method === 'credit' ? 'credit-customer' : undefined} key={operationId} open={method === 'credit' || undefined}>
                    <summary><User size={14} aria-hidden="true" /> {catalog.customers.find((customer) => customer.code === customerCode)?.name || 'Walk-in customer'}</summary>
                    <div className="era-stack">
                      <label>
                        Find customer
                        <input form="collect-bill"
                          type="search"
                          value={customerQuery}
                          disabled={!!payment}
                          onChange={(e) => searchCustomer(e.target.value)}
                          placeholder="Phone, name or code"
                        />
                      </label>
                      <label>
                        Customer
                        <select form="collect-bill" name="customerCode" disabled={!!payment} value={customerCode ?? ''} onChange={(e) => setCustomer(e.target.value)}>
                          <option value="">Walk-in sale</option>
                          {catalog.customers
                            .filter((c) => c.code === customerCode || [c.name, c.code, c.phone].some((v) => v?.toLowerCase().includes(customerQuery.trim().toLowerCase())))
                            .map((customer) => (
                              <option key={customer.code} value={customer.code}>
                                {customer.name} &middot; {customer.code}
                              </option>
                            ))}
                        </select>
                      </label>
                    </div>
                  </details>
                )}

                {lines.some((line) => line.gst) && (
                  <details open={totals.total >= 5000000 || !placeOfSupply || undefined}>
                    <summary>GST invoice details{totals.total >= 5000000 ? ' (required)' : ''}</summary>
                    <label>
                      Place of supply
                      <select form="collect-bill" required disabled={!!payment} value={placeOfSupply ?? ''} onChange={(e) => setDestination(e.target.value)}>
                        {Object.entries(gstStates)
                          .sort()
                          .map(([code, name]) => (
                            <option key={code} value={code}>{code} &middot; {name}</option>
                          ))}
                      </select>
                    </label>
                    <div className="era-stack" style={{ gap: '0.55rem' }}>
                      {(['name', 'address', 'gstin', 'deliveryAddress'] as const).map((key) => (
                        <label key={key}>
                          {{ name: 'Buyer name', address: 'Billing address', gstin: 'Buyer GSTIN (if registered)', deliveryAddress: 'Delivery address (if different)' }[key]}
                          <input form="collect-bill"
                            disabled={!!payment}
                            maxLength={key === 'name' ? 120 : key === 'gstin' ? 15 : 400}
                            value={buyer?.[key] ?? ''}
                            onChange={(e) => setBuyerDetails({ ...buyerDetails, [key]: key === 'gstin' ? e.target.value.toUpperCase() : e.target.value })}
                          />
                        </label>
                      ))}
                    </div>
                  </details>
                )}

                <details>
                  <summary>Bill breakdown</summary>
                  <dl className="totals-list">
                    <dt>Before tax and discount</dt>
                    <dd>{money(totals.total - totals.tax + discountMinor)}</dd>
                    <dt>{lines.some((line) => line.gst) ? 'GST' : 'Tax'}</dt>
                    <dd>{money(totals.tax - totals.cess)}</dd>
                    {totals.cess > 0 && (
                      <>
                        <dt>Cess</dt>
                        <dd>{money(totals.cess)}</dd>
                      </>
                    )}
                    <dt>Discount</dt>
                    <dd>{money(discountMinor)}</dd>
                  </dl>
                </details>
                {totals.savings > 0 && (
                  <Badge state="synced">You saved {money(totals.savings)}</Badge>
                )}

                {!payment && (
                  <>
                    <button
                      type="button"
                      className="btn-secondary"
                      aria-expanded={discount}
                      onClick={() => {
                        setDiscount(!discount);
                        setCoupon('');
                        setReduction('');
                      }}
                    >
                      <Tag size={15} aria-hidden="true" /> {discount ? 'Cancel discount' : 'Request discount'}
                    </button>
                    {discount && (
                      <div className="era-stack" style={{ gap: '0.55rem', padding: '0.75rem', background: 'var(--surface-2)', borderRadius: 'var(--r-sm)' }}>
                        {!!catalog?.discountPolicy?.offers.length && (
                          <label>
                            Coupon code
                            <input form="collect-bill" name="coupon" value={coupon} onChange={(e) => setCoupon(e.target.value.toUpperCase())} />
                          </label>
                        )}
                        {invalidOffer && <p role="alert">Coupon is expired or does not apply to this cart.</p>}
                        {!offerCode && (
                          <label>
                            Discount ({currency})
                            <input form="collect-bill" name="discount" value={reduction} onChange={(e) => setReduction(e.target.value)} type="number" min=".01" step=".01" required />
                          </label>
                        )}
                        {!offerCode && <small>Cashier limit {money(quote.limit)}</small>}
                      </div>
                    )}
                  </>
                )}

                  </fieldset>
                )}
              </section>
            </div>
            <aside className="basket" aria-label="Payment">

              <p className="total"><span>Amount due</span><strong>{money(totals.total)}</strong></p>
              {lines.length > 0 && (
                <form id="collect-bill" ref={saleForm} onSubmit={sell}>
                  <fieldset aria-label="Collect payment" disabled={busy}>

                    {catalog?.currency === 'INR' && !payment && (
                      <div className="payment-methods" aria-label="Payment method">
                        {(['cash', 'upi', 'split', 'credit', 'card'] as const).map((value) => {
                          const Icon = tenderIcons[value];
                          return (
                            <button
                              type="button"
                              key={value}
                              disabled={needsApproval && value !== 'cash' && value !== 'card'}
                              aria-pressed={method === value}
                              onClick={() => {
                                setMethod(value);
                                setCashPart('');
                              }}
                            >
                              <Icon size={15} aria-hidden="true" />
                              {{ cash: 'Cash', upi: 'UPI', split: 'Split', credit: 'Khata', card: 'Card' }[value]}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {catalog?.currency === 'INR' && !payment && !needsApproval && (method === 'upi' || method === 'split') && (
                      <>
                        {method === 'split' && (
                          <label>
                            Cash portion for split payment ({currency})
                            <input name="cashPart" type="number" step=".01" min="0" placeholder="0" value={cashPart} onChange={(e) => setCashPart(e.target.value)} />
                          </label>
                        )}
                        <button
                          disabled={invalidOffer || (method === 'split' && !(Number(cashPart) > 0 && Math.round(Number(cashPart) * 100) < totals.total))}
                          type="button"
                          onClick={() => checkUpi(true)}
                        >
                          {Number(cashPart) > 0 ? 'Start split payment' : 'Start UPI payment'}
                        </button>
                      </>
                    )}

                    {method === 'card' && !payment && (
                      <>
                        <label>
                          Approved terminal slip or RRN
                          <input key={operationId} name="cardReference" required maxLength={32} autoComplete="off" />
                        </label>
                        <button disabled={busy || invalidOffer || totals.total <= 0}>Record card payment {money(totals.total)}</button>
                      </>
                    )}

                    {method === 'credit' && !payment && !needsApproval && (
                      <>
                        <button type="button" disabled={busy || !customerCode || invalidOffer || totals.total <= 0} onClick={() => void run(() => complete(0, discountMinor, undefined, 'credit'))}>
                          Charge {money(totals.total)} to Khata
                        </button>
                        {!customerCode && <p style={{ margin: 0, color: 'var(--muted)' }}>Select a customer for credit checkout.</p>}
                      </>
                    )}

                    {payment && (
                      <div className="upi-qr-card">
                        <Badge state={payment.status === 'paid' ? 'synced' : 'pending'}>
                          UPI {payment.status} &middot; {money(payment.amountMinor)}
                          {payment.cashPortionMinor ? ` · Cash to collect ${money(payment.cashPortionMinor)}` : ''}
                        </Badge>
                        {payment.shortUrl && payment.status === 'pending' && (
                          <>
                            <div className="upi-qr-frame">
                              <QRCodeSVG value={payment.shortUrl} size={184} marginSize={4} title="Scan to pay by UPI" />
                            </div>
                            <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--muted)' }}>
                              {busy ? 'Checking payment…' : `Next payment check in ${seconds}s`}
                            </p>
                          </>
                        )}
                        {payment.shortUrl && payment.status === 'pending' && (
                          <label style={{ width: '100%' }}>
                            Customer payment link
                            <input value={payment.shortUrl} readOnly onFocus={(event) => event.target.select()} />
                          </label>
                        )}
                        {payment.status === 'pending' && (
                          <button type="button" className="btn-secondary" onClick={() => checkUpi(!payment.shortUrl)}>
                            <RefreshCw size={15} aria-hidden="true" /> Check UPI status
                          </button>
                        )}
                        {payment.status === 'paid' ? (
                          <button type="button" onClick={() => void run(() => complete(payment.amountMinor + (payment.cashPortionMinor ?? 0), 0, undefined, 'upi'))}>
                            {payment.cashPortionMinor ? 'Confirm cash collected and record split sale' : 'Record UPI sale'}
                          </button>
                        ) : (
                          <label>
                            <input type="checkbox" checked={fallback} onChange={(event) => setFallback(event.target.checked)} />
                            Accept cash instead. A delayed UPI payment may require a refund.
                          </label>
                        )}
                      </div>
                    )}

                    {needsApproval && (!payment || fallback) && (
                      <div className="era-stack" style={{ gap: '0.5rem', padding: '0.75rem', background: 'var(--warn-bg)', borderRadius: 'var(--r-sm)' }}>
                        <p style={{ margin: 0 }}>
                          Give the owner this sale ID to authorize the discount. <code>{operationId}</code>
                        </p>
                        <button
                          type="button"
                          className="btn-secondary btn-sm"
                          onClick={() =>
                            void run(async () => {
                              await navigator.clipboard.writeText(operationId);
                              setNotice('Sale ID copied.');
                            })
                          }
                        >
                          <Copy size={14} aria-hidden="true" /> Copy sale ID
                        </button>
                        <label>
                          Owner approval code
                          <input name="approval" required autoComplete="off" />
                        </label>
                      </div>
                    )}

                    {((!payment && ((needsApproval && method !== 'card') || method === 'cash' || catalog?.currency !== 'INR')) ||
                      (payment && fallback && payment.status !== 'paid')) && (
                      <>
                        <label>
                          Cash tendered ({currency})
                          <input name="tendered" value={tender} onChange={(e) => setTender(e.target.value)} type="number" min={(totals.total / 100).toFixed(2)} step=".01" required />
                        </label>
                        <div className="quick-tender-row">
                          <button type="button" className="btn-secondary btn-sm" onClick={() => setTender((totals.total / 100).toFixed(2))}>
                            Exact
                          </button>
                          {cashSuggestions.map((amount) => (
                            <button
                              key={amount}
                              type="button"
                              className="btn-secondary btn-sm"
                              onClick={() => setTender(String(amount))}
                            >
                              {money(amount * 100)}
                            </button>
                          ))}
                        </div>

                        {tender && (
                          <p style={{ margin: 0, fontWeight: 700, color: 'var(--pine)' }}>
                            Change {money(Math.max(0, Math.round(Number(tender) * 100) - totals.total))}
                          </p>
                        )}
                        <button disabled={invalidOffer}>
                          Complete cash sale <kbd>F9</kbd>
                        </button>
                      </>
                    )}
                  </fieldset>
                </form>
              )}
            </aside>
          </div>
        )}
      </div>

      {notice && <p className="checkout-toast" role="status">{notice}</p>}
      {error && <p role="alert">{error}</p>}

      {state && (
        <>
          <div className="era-stack" hidden={page !== 'Register'}>
            <div className="era-card era-between">
              <div>
                <h3 style={{ margin: 0 }}>Customer display &amp; sync status</h3>
                <p style={{ margin: '0.2rem 0 0', color: 'var(--muted)', fontSize: '0.9rem' }}>
                  {state.pending} pending &middot; {state.rejected} need review
                </p>
              </div>
              <div className="era-row">
                <button type="button" className="btn-secondary" onClick={() => void run(() => window.counter.openCustomerDisplay())}>
                  Open customer display
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      setState(await window.counter.syncCash());
                      setNotice('Sync checked.');
                    })
                  }
                >
                  <RefreshCw size={15} aria-hidden="true" /> Sync sales
                </button>
              </div>
            </div>

            <div className="era-card era-stack">
              <div className="era-card-header" style={{ marginBottom: 0 }}>
                <h3>Sync queue</h3>
                <Badge state={state.rejected ? 'rejected' : state.pending ? 'pending' : 'synced'}>
                  {state.rejected ? `${state.rejected} rejected` : state.pending ? `${state.pending} pending` : 'All synced'}
                </Badge>
              </div>
              {state.queue.length ? (
                <div className="era-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>Operation</th>
                        <th>Status</th>
                        <th>Attempts</th>
                        <th>Last error</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {state.queue.map((entry) => (
                        <tr key={entry.id}>
                          <td><code>{entry.id}</code></td>
                          <td><span className="status-pill" data-state={entry.status}>{entry.status}</span></td>
                          <td>
                            {entry.attempts} sync attempts
                            {entry.attemptedAt && <small>{new Date(entry.attemptedAt).toLocaleString()}</small>}
                          </td>
                          <td>{entry.error || '—'}</td>
                          <td>
                            <div className="era-row">
                              <button
                                type="button"
                                className="btn-secondary btn-sm"
                                disabled={busy}
                                onClick={() =>
                                  void run(async () => {
                                    try {
                                      await window.counter.syncCash(entry.id);
                                    } finally {
                                      setState(await window.counter.cashState());
                                    }
                                  })
                                }
                              >
                                Retry now
                              </button>
                              {entry.status === 'rejected' && (
                                <button
                                  type="button"
                                  className="btn-danger btn-sm"
                                  disabled={busy}
                                  onClick={() => void run(async () => setState(await window.counter.clearRejected(entry.id)))}
                                >
                                  Clear reviewed rejection
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="Outbox is clear" description="All local sales and shift closes have synced to the cloud." />
              )}
            </div>
          </div>

          {page === 'Sell' && lastReceipt && (
            <div className="panel era-stack" style={{ marginTop: '1rem' }}>
              {latestReceipt && (
                <>
                  <SaleReceipt sale={latestReceipt} />
                  {registrationForm(latestReceipt)}
                  <SendReceipt key={lastReceipt} id={lastReceipt} />
                </>
              )}
              <div className="era-row">
                <button disabled={busy} onClick={() => void run(() => window.counter.printReceipt(lastReceipt, true))}>
                  <Printer size={16} aria-hidden="true" /> Print receipt
                </button>
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setLastReceipt('');
                    setNotice('');
                    searchInput.current?.focus();
                  }}
                >
                  Next sale <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          <div className="era-stack" hidden={page !== 'Receipts'}>
            <div className="era-card">
              <form
                className="era-row"
                style={{ alignItems: 'end' }}
                onSubmit={(event) => {
                  event.preventDefault();
                  const fields = new FormData(event.currentTarget);
                  const amount = String(fields.get('amount') ?? '');
                  void run(() =>
                    findReceipts({
                      id: String(fields.get('receipt')).trim(),
                      date: String(fields.get('date')),
                      ...(amount && { amountMinor: Math.round(Number(amount) * 100) }),
                    }),
                  );
                }}
              >
                <label style={{ flex: 1, minWidth: '12rem' }}>Receipt ID<input name="receipt" maxLength={80} placeholder="UUID or prefix" /></label>
                <label>Business date<input name="date" type="date" /></label>
                <label>Amount ({currency})<input name="amount" type="number" min="0" step="0.01" /></label>
                <button disabled={busy}><Search size={15} aria-hidden="true" /> Search receipts</button>
                {history && (
                  <button type="reset" className="btn-secondary" onClick={() => setHistory(undefined)}>
                    Show recent receipts
                  </button>
                )}
              </form>
            </div>

            {!visibleReceipts.length ? (
              <EmptyState
                title={history ? 'No matching receipts.' : 'No saved receipts yet.'}
                description="Completed sales on this register appear here even while offline."
              />
            ) : (
              <div className="counter-split-grid">
                <div className="era-card era-stack">
                  <div className="era-card-header" style={{ marginBottom: 0 }}>
                    <h3>{history ? 'Matching receipts' : 'Recent receipts'}</h3>
                    <span style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>{visibleReceipts.length} shown</span>
                  </div>
                  <div className="receipt-list">
                    {visibleReceipts.map((sale) => {
                      const activeSale = (visibleReceipts.find((r) => r.operationId === selectedReceiptId) ?? visibleReceipts[0])?.operationId === sale.operationId;
                      return (
                        <button
                          key={sale.operationId}
                          type="button"
                          className="receipt-row-btn"
                          aria-current={activeSale ? 'true' : undefined}
                          onClick={() => setSelectedReceiptId(sale.operationId)}
                        >
                          <div>
                            <strong>{money(saleTotals(sale.payload.lines, sale.payload.discountMinor).total, sale.payload.currency)}</strong>
                            <small style={{ color: 'var(--muted)' }}>
                              {new Date(sale.occurredAt).toLocaleString(undefined, { timeZone: catalog?.timezone })} &middot; {sale.registerId}
                            </small>
                            <small style={{ color: 'var(--subtle)' }}><code>{sale.operationId}</code></small>
                          </div>
                          <div className="era-stack" style={{ gap: '0.25rem', justifyItems: 'end' }}>
                            <Badge state={sale.status}>{sale.status}</Badge>
                            {sale.registration && <Badge state="info">IRN</Badge>}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {history && (
                    <nav className="era-between" aria-label="Receipt pages">
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={busy || !history.filter.offset}
                        onClick={() => void run(() => findReceipts({ ...history.filter, offset: (history.filter.offset ?? 0) - 20 }))}
                      >
                        Previous page
                      </button>
                      <button
                        type="button"
                        className="btn-secondary btn-sm"
                        disabled={busy || history.rows.length <= 20}
                        onClick={() => void run(() => findReceipts({ ...history.filter, offset: (history.filter.offset ?? 0) + 20 }))}
                      >
                        Next page
                      </button>
                    </nav>
                  )}
                </div>

                {(() => {
                  const active = visibleReceipts.find((r) => r.operationId === selectedReceiptId) ?? visibleReceipts[0];
                  if (!active) return null;
                  return (
                    <div className="era-card era-stack">
                      <div className="era-between">
                        <div className="era-row">
                          <button type="button" disabled={busy} onClick={() => void run(() => window.counter.printReceipt(active.operationId))}>
                            <Printer size={15} aria-hidden="true" /> Reprint receipt
                          </button>
                          {state.shift && (
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => {
                                setReturnId(active.operationId);
                                navigate('Returns');
                              }}
                            >
                              Start return
                            </button>
                          )}
                        </div>
                        <Badge state={active.status}>{active.status}</Badge>
                      </div>
                      <SaleReceipt sale={active} />
                      {registrationForm(active)}
                      <SendReceipt id={active.operationId} />
                    </div>
                  );
                })()}
              </div>
            )}
          </div>
        </>
      )}
      {page === 'Returns' && <Returns initialId={returnId} open={!!state?.shift} />}
    </section>
  );
}
