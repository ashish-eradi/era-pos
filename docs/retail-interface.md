# ERA POS retail interface

## Billing counter

Design for a cashier who scans several items, corrects a quantity, checks the total with the customer, and collects cash or UPI. These are working assumptions for the Indian retail pilot. Validate them with a cashier during an actual shift.

On a wide till, put Sell, Receipts, Returns and Register in a narrow left rail. Keep the scan field above the current bill and the payment panel to its right. Give item names flexible width and align quantities and amounts in consistent columns. Display the payable amount above tender selection. Keep shortcuts visible, including F1 through F4 for navigation. At smaller widths, move navigation above the bill. On a narrow screen, put payment immediately after bill details. Keep an unobstructed white background behind payment QR codes and use black-on-white output for printed material.

## Visual system

| Use | Light appearance | Reason |
| --- | --- | --- |
| Navigation and headings | Ink navy `#172742` | A stable edge for finding the current workspace |
| Actions and selections | Cobalt `#234EB5` | One recognisable treatment for actions and selected controls |
| Amount due | Marigold `#FFCB66` with navy text | A high-contrast number the cashier can read at a glance |
| Forms and ledgers | White on warm grey `#F5F3EF` | Separate working areas with fine rules and compact spacing |
| Feedback | Green for completed, amber for pending, red for failed | Pair each colour with a plain-language status |

Use local sans-serif fonts with rupee and Indian-script fallbacks, tabular numerals and right-aligned amounts. Use Indian digit grouping for INR. Keep the store currency visible where amounts are entered. Use short field labels, persistent keyboard focus, and labelled icons. Preserve both light and dark appearances and offline operation.

## Store Admin

Make returning sign-in the first action. Group invitation and new-store setup below it. Organise the authenticated rail by daily work, stock and selling, and store settings. Show only permitted sections. Keep branch selection beside the page heading. Use sales, stock alerts, cash movement and returns as entry points into the existing reports. Collapse navigation on phones and let long tables scroll inside their panel.

## ERA Admin

Give staff a single sign-in panel. After login place authorised Operations and Support links in the masthead. Use the page width for the merchant directory and incident queue, with a simple section heading and aligned forms. Keep grant and diagnostic actions inside the selected ticket.

## Acceptance

Exercise a scan-to-payment sale, quantity correction, shift close, offline replay, and customer display. Check merchant sign-in, mobile navigation, branch switching, staff roles, and print-label decoding. Review the billing layout at 1024 and 1366 pixels, the merchant layout at 390 pixels, and both themes. A shop-floor pilot should measure time to locate a product, correct a bill, and confirm the tender.

## Screen previews

These screens use demonstration sales and register data.

[Billing counter at 1366 ? 768](retail-interface/billing-counter.png) ? [Store overview](retail-interface/store-overview.png) ? [Store overview in dark mode](retail-interface/store-overview-dark.png)
