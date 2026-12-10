Redesign the existing ERA POS billing counter as a premium, barcode-first
desktop checkout for retail stores with 1,000+ SKUs and many variants.

Use the attached ERA POS screenshots as the source of truth for the current
workflow. Preserve the ERA brand and existing billing, payment, discount,
park-sale, shift, receipt, return, and register functionality. Update the
existing checkout rather than building a separate demo app.

DEFAULT SCREEN — SCAN CHECKOUT

Give the live bill the full width of the Sell workspace. Keep the amount due,
line count, total quantity, tender selection and completion action in a compact
bar below the bill. Show the customer selector beside Park sale.

In the bill header, show a focused input labeled “Scan barcode or enter
item code” with the existing F5 shortcut. Place Find product in the cashier navigation rail.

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

- Use a compact table with columns for line number, item code, item and variant,
  quantity, MRP, selling rate, and line amount. Show the variant in plain text,
  for example “Cotton tee · Navy / M” or “Rolled oats · 500 g”.
- Keep the table header fixed and scroll only the bill rows. Keep the scan
  field, item count, amount due, and payment action visible while scrolling.
- Make quantity easy to edit by mouse or keyboard. Use subtle blue to mark
  the latest updated row so the cashier can verify the scan at a glance.
- Design the main preview with 20 distinct bill lines. At 1366 x 768, keep line 20
  highlighted and the payment bar visible. Also check the layout with a 50-line bill.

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
each addition. Complete a cash sale and verify the change due. Send the saved
receipt to the printer automatically and focus barcode entry for the next sale.
If printing fails, show Reprint last bill on Sell and retry the saved receipt.
## Delivery phases

1. Give the bill the full workspace width and display all seven column headers from the start of a sale.
2. Move settlement below the bill and keep customer, discount, tax and tender details accessible.
3. Verify both themes, fixed column headers, scanner focus and footer visibility on a 1366 x 768 till. Capture the 20-line bill and complete the 50-line cash sale.

Commit each verified phase on team/ed and push before continuing.

## Verified preview

![Electron checkout with a full-width bill and line 20 highlighted](docs/retail-interface/scan-checkout-20.png)

Run `npm run build -w @era/counter` followed by `npm run smoke:counter -- --long-bill` to reproduce the populated checkout. The isolated fixture contains 1,025 SKUs. The scenario checks exact and ambiguous codes, repeat scans, pack selection, focus, and cash completion for a 50-line bill.
