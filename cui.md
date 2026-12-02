Redesign the existing ERA POS billing counter as a premium, barcode-first
desktop checkout for retail stores with 1,000+ SKUs and many variants.

Use the attached ERA POS screenshots as the source of truth for the current
workflow. Preserve the ERA brand and existing billing, payment, discount,
park-sale, shift, receipt, return, and register functionality. Update the
existing checkout rather than building a separate demo app.

DEFAULT SCREEN — SCAN CHECKOUT

Give the live bill roughly 70–75% of the usable workspace and keep a fixed
payment panel on the right. Keep navigation compact so it leaves room for
products and transaction details.

At the top of the bill, show a focused input labeled “Scan barcode or enter
item code” with the existing F5 shortcut. Place a secondary “Find product”
button beside it.

SUPPORT SCANNING AND MANUAL ENTRY

- A barcode scanner that sends Enter and a cashier typing a barcode or item
  code then pressing Enter should use the same lookup and add flow.
- An exact match adds the specific sellable variant. Scanning that variant
  again increments its quantity. A different size, colour, or pack size
  appears on a separate bill line.
- After a successful scan or manual lookup, highlight the updated row, bring
  it into view, and return focus to the scan field.
- If a code is unknown or ambiguous, keep the bill intact. Show an inline
  message and allow the cashier to retry or open Find product.
- Do not steal focus while the cashier is editing quantity, entering cash,
  or using another control.

DESIGN FOR LONG BILLS

- Use a compact table with columns for line number, item and variant, item
  code, quantity, unit rate, and line amount. Show the variant in plain text,
  for example “Cotton tee · Navy / M” or “Rolled oats · 500 g”.
- Keep the table header fixed and scroll only the bill rows. Keep the scan
  field, item count, amount due, and payment action visible while scrolling.
- Make quantity easy to edit by mouse or keyboard. Use subtle blue to mark
  the latest updated row so the cashier can verify the scan at a glance.
- Design the main preview with 20 distinct bill lines. Show rows 9–20 in the
  scroll area and highlight line 20. Also check the layout with a 50-line bill.

FIND PRODUCT — CATALOG LOOKUP

- Open Find product only when requested, in a separate browse view or drawer
  that preserves the current sale. Keep the live bill or its summary visible.
- Search the full catalog by product name, barcode, SKU, or item code.
  Let cashiers narrow results by category, size, colour, or pack size.
- Show the exact variant, SKU, stock, price, and a quick Add action per result.
  Prioritize exact code matches. Support arrow keys and Enter for selection.
- Use paginated or virtualized results so the interface remains responsive
  with 1,000+ SKUs. After a product is added, keep browsing available and
  provide an easy keyboard path back to scanning.

PAYMENT AND VISUAL STYLE

- Keep the amount due prominent. Preserve Cash, UPI, Card, Split, and Khata.
  For cash, show the amount received and calculated change before completion.
  Keep the existing F9 completion shortcut.
- Retain ERA’s navy header and gold barcode mark. Use white and cool-gray
  surfaces, subtle borders, and cobalt for the primary action and focus.
- Use consistent spacing, compact readable rows, and right-aligned tabular
  numbers for ₹ amounts. Make the amount due and the primary action the
  strongest elements in the payment panel.

Acceptance scenario
Scan 20 distinct variants, rescan one and verify its quantity increases,
manually enter another item's code, then use Find product to add a specific
pack size. Verify the totals, latest-row highlight, and keyboard focus after
each addition. Complete a cash sale and verify the change due.
## Delivery phases

1. Establish the counter baseline. Capture the existing Sell and shift-entry revisions with this brief. Verify the counter compiles before changing checkout behavior.
2. Build the scan-first bill. Resolve exact barcode and SKU matches through one path, preserve insertion order, reveal the updated variant, and keep tender and scan controls visible alongside a scrollable bill. Verify the counter build.
3. Build on-demand catalog lookup. Add variant filters, exact-code ranking, keyboard selection and bounded result pages. Verify desktop build and type checks.
4. Exercise the renderer with a large catalog. Check the 20- and 50-line layouts, quantity, manual entry, pack selection, focus, totals and cash change. Capture the populated preview and run the existing counter smoke checks.

Commit each verified phase on team/ed and push before continuing.

## Verified preview

![Electron checkout with bill rows 9–20 visible and line 20 highlighted](docs/retail-interface/scan-checkout-20.png)

Run `npm run build -w @era/counter` followed by `npm run smoke:counter -- --long-bill` to reproduce the populated checkout. The isolated fixture contains 1,025 SKUs. The scenario checks exact and ambiguous codes, repeat scans, pack selection, focus, and cash completion for a 50-line bill.
