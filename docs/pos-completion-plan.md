# ERA POS completion plan

This plan covers the gaps identified in the product and UI reviews of the November 29, 2026 working tree, including the in-progress e-invoice implementation. The immediate priorities are preventing money-entry mistakes, helping cashiers find receipts, surfacing pending returns, and recovering invoices after an uncertain provider response.

The UI findings came from source inspection. Capture the affected screens at the start of each UI change and repeat the same task afterward on the pilot viewport. The prior review verified workspace typechecking. Integration, provider, and hardware outcomes need their own evidence.

## Indian counter pilot priorities, 2 December 2026

The Sell screen now groups product lookup and editable bill lines together, with amount due and payment alongside them on wider tills. Exact barcode and SKU entry, weighed quantities, parked sales, cash, UPI, split payment, card reference capture and customer Khata are available in the counter. Use the following sequence for the first grocery or general-store pilot.

| Order | Pending work and owner | Evidence to finish |
|---|---|---|
| 1. Validate billing at the till | The store lead and two cashiers run the same mixed basket on the pilot screen with their scanner. Include a loose item, two similar product names, repeated scans, a quantity correction, a parked bill and cash change. Record time, wrong selections and any step that needs help. | Each cashier completes and reprints the bill unaided. Compare the total and change with the expected basket. Resolve observed blockers before rollout. |
| 2. Reconcile payments and recovery | The release owner exercises a delayed UPI confirmation, cash and UPI split, a card slip and a Khata sale and repayment. Disconnect during a cash sale, restart, reconnect and close the shift. | Link each receipt to exactly one sale and its tender entries. Match cash to the drawer, UPI and card to provider records, and credit to the customer ledger. Use the [pilot runbook](pilot-rehearsal.md). |
| 3. Verify hardware and language | Record the scanner, scale, printer, paper width and cashier language. The counter developer adds scale input after the device is selected and externalizes labels for the selected languages. | Bill a known weight manually and from the scale, unplug and reconnect it, and read the item, quantity and total on a physical receipt in each pilot language. |
| 4. Confirm stock and accounting requirements | The merchant identifies products requiring lot and expiry tracking. The inventory developer traces lots from receiving through sale and return. The accountant reviews a branch-period export and the provider rehearsal for any required e-invoices. | Trace one returned unit to its lot, reconcile the sample export to receipts and credit notes, and record provider and accountant sign-off where applicable. |

## 1. First release — money entry, receipts, returns, and invoice recovery

**November 30 implementation and verification.** All four Phase 1 workflows are implemented. The production build, workspace typechecks, lint, 19 integration tests using disposable PostgreSQL and local SQLite, and the merchant and Windows counter Electron smoke suites passed. The counter smoke passed on retry after its local debugger connection reset during restart.

- Catalog, modifier, and approval forms submit integer minor units. The UI fixture verifies INR and USD conversion and precision. The database-backed suite exercises approval, counter verification, and sale sync.
- The offline receipt test searches 64 stored records, crosses a branch-local midnight, pages through matching amounts, and retrieves the original receipt for printing. Older catalog caches use the till timezone until the next catalog download.
- Return decisions are branch-scoped. Database tests cover an approve/decline race, decline replay, original register status, and stock and refund invariants.
- The e-invoice test uses a simulated provider, lost responses, a failed database write, and concurrent retries. The first submission is recorded before issuance. Subsequent attempts look up the original document. Unresolved lookups direct the operator to ClearTax. The authenticated sandbox rehearsal and physical pilot checks remain outstanding before live issuance. [ClearTax document lookup](https://docs.cleartax.in/cleartax-docs/e-invoicing-api/e-invoicing-api-reference/cleartax-e-invoicing-apis-xml-schema/b2b-e-invoicing-apis/get-invoice-details)

| Work item | Implementation | Acceptance check |
|---|---|---|
| Enter money consistently | Show branch currency in the catalog price and owner discount approval forms. Share conversion and validation at the form boundary. Keep integer minor units in API requests and storage, and leave documented raw CSV formats compatible. [Catalog editor](../apps/web/src/merchant/CatalogImport.tsx) · [Owner approval](../apps/web/src/merchant/MerchantHome.tsx) | Enter ₹50 at the counter and approve ₹50 in the merchant app. Both submit 5000 paise. Reopen a ₹49.95 price, save unchanged, and verify 4995 paise. Exercise USD and reject excess decimal places. |
| Find and inspect an older receipt | Extend local receipt lookup beyond the recent 50. Search by receipt ID, business date, and amount, with a paged result list. Show register, time, total, and sync state. Open a result before choosing reprint or return. [Receipt screen](../apps/counter/src/renderer/Checkout.tsx) · [Local receipt query](../apps/counter/src/main/cash.ts) | Seed more than 50 receipts, including two of the same amount. Offline, find the older sale by date and amount, inspect it, and reprint the original. Start a return from that result when the existing shift and connectivity rules allow. |
| Make the return inbox actionable | Load on entry and refresh after a decision. Distinguish loading, empty, failed, and waiting states. Add a manager decline action with a required reason, actor, and timestamp. Surface the decision at the originating register. [Manager inbox](../apps/web/src/merchant/ReturnApprovals.tsx) · [Return API](../apps/api/src/modules/cash/returns.ts) | A pending cross-store request is visible on entry. Race approval against decline and verify exactly one final decision. A declined request moves no stock or money, releases its reserved quantity, and shows the reason to the cashier. |
| Recover uncertain e-invoice submissions | Build on the existing ClearTax registration path. Persist a stable invoice reference and submission state before calling the provider. Verify the provider's supported lookup procedure. On timeout, duplicate response, or restart, reconcile the original submission before offering another action. Give the operator a manual reconciliation path when the provider cannot establish an outcome. [E-invoice service](../apps/api/src/modules/cash/e-invoice.ts) · [Counter action](../apps/counter/src/renderer/RegisterInvoice.tsx) | Simulate provider acceptance followed by response loss and by a failed local save. Retry from the counter and verify one IRN, the original signed QR, and the same stamped receipt after restart. Repeat the recovery scenario in the provider sandbox before live issuance. |

## 2. Finish the everyday UI

| Work item | Implementation | Acceptance check |
|---|---|---|
| Weighed-item cart controls | Use the SKU's supported quantity precision for adjustments, show the unit beside the quantity, and provide an explicit remove-line action. Preserve invalid input long enough to show a correction. [Checkout](../apps/counter/src/renderer/Checkout.tsx) | Decrement 0.125 kg by the displayed step and keep the line. Enter an unsupported precision and see the correction. Whole-piece SKUs still change by one. |
| Catalog maintenance | Add a single-SKU form and a focused editor for barcode, attributes, and existing editable fields. Add archival and bulk price updates with a preview, branch scope, version checks, and atomic commit. Keep archived lines available on historical receipts. [Catalog UI](../apps/web/src/merchant/CatalogImport.tsx) · [Catalog API](../apps/api/src/modules/catalog/catalog.ts) | Create and edit a SKU, reject a duplicate barcode, preview a bulk change, and reject a stale batch without partially updating prices. After catalog sync, an archived item disappears from new sales and remains on an old reprint. |
| Merchant navigation | Represent section and branch in the URL, restore them on reload, and validate them against the current role and assigned branches. [Workspace router](../apps/web/src/main.tsx) · [Merchant shell](../apps/web/src/merchant/MerchantHome.tsx) | Reload a branch inventory view, use Back and Forward, and open a bookmarked section. An inaccessible branch or section leads to an allowed destination. |
| Form feedback | Give shared forms an action-specific pending label, distinguish success from failure, and retain entered values on failure. Remove duplicate action headings where the surrounding section already names the task. [Shared form](../apps/web/src/onboarding.tsx) | During a delayed save, the user sees what is happening and cannot double-submit. A failed invitation preserves the input, announces the error, and permits retry by keyboard. |
| Operations directory search | Distinguish an empty directory from zero search matches. Show the current search and a clear-search action when nothing matches. [Merchant directory](../apps/web/src/platform/PlatformHome.tsx) | Search for an unknown merchant, clear the search with the keyboard, and see the original list again. A genuinely empty directory points the operator to trial creation. |

For phases 1 and 2, exercise the counter on the pilot till and the merchant workspace at desktop and narrow widths. Capture normal, empty, pending, and error states where applicable. Check keyboard focus, touch targets, readable contrast, and status announcements during the actual tasks.

## 3. Complete Indian invoicing and reporting

| Work item | Implementation | Acceptance check |
|---|---|---|
| Invoice cancellation, shipping addresses, and outstanding e-way bills | After recovery is reliable, add provider-supported cancellation and separate ship-to details. Track e-way bill follow-up independently of the registered invoice. Show status, reason, and next action on receipt details. | Sandbox evidence covers a separate delivery address, cancellation success and refusal, and an issued IRN with an outstanding e-way bill. Follow-up preserves the original IRN. |
| GST reporting across branches | Aggregate by supplier GST registration and filing period across authorized branches. Carry original invoice and note references through exchanges. Surface unresolved nil-rated, exempt, or replacement lines with a reason and source document. [GSTR-1 exporter](../apps/web/src/merchant/gstr1.ts) | Reconcile a two-branch sample sharing one GSTIN against sales and return ledgers. Exclude a third branch using a different GSTIN. Have the accountant review totals and outstanding exceptions. |

## 4. Add retail capabilities in independently releasable increments

| Increment | Implementation and dependency | Acceptance check |
|---|---|---|
| Card checkout | Start with terminal slip reference capture, sale and refund handling, and daily-close reconciliation. Add terminal automation after selecting a provider and obtaining sandbox access. | A card sale, partial refund, duplicate callback, and terminal timeout reconcile to the statement without a second charge. |
| Khata customer credit | Add a per-customer ledger, limits, credit tender, repayments, and return adjustments. Decide offline authorization policy before enabling credit on disconnected registers. | Two registers charging against the same remaining limit cannot overspend. Replayed repayments and returns post once. The displayed balance agrees with the ledger. |
| Batch and expiry | Capture lots and expiry at receiving, preserve lot identity on transfers and returns, and select the earliest expiring eligible stock first. Define how existing unlabelled stock will be handled during migration. | Receive two lots of one SKU, sell from the earlier expiry, transfer part of the other lot, and trace a return to its original delivery. Verify the expiry alert. |
| Scale input | Keep manual weighted entry available. Select a pilot scale, document its connection and units, then integrate stable readings with quantity validation. | Test a known weight, unstable reading, disconnect, and reconnect on the selected device. Confirm the billed quantity and amount on the receipt. |
| Languages and receipts | Externalize cashier-facing and receipt text. Add Hindi and the pilot merchant's selected regional language, including currency and quantity formatting. | Complete a sale and return in each supported language. Verify glyphs, wrapping, and totals on the customer display and a physical receipt. |
| US tax and accounting | Scope to a selected US pilot jurisdiction. Integrate its tax provider, preserve the original tax calculation for refunds, and map sales, fees, and returns to QuickBooks journal entries with stable posting references. | Reconcile a taxable and exempt sale, partial refund, and replayed daily posting against the provider sandbox and an accountant-reviewed test company. |

## 5. Release engineering and pilot verification

Start CI and pairing work alongside phase 1. Run field checks against the release candidate containing the features the pilot merchant will use. Card, credit, and US-market work can ship separately.

| Work item | Completion evidence |
|---|---|
| Pairing and merchant sessions | Add pairing attempt limits with a recoverable cooldown. Implement session refresh and revocation around the existing database-backed sessions. Verify expiry, concurrent refresh, revocation, and continued operation of previously paired counters. [Pairing and sessions](../apps/api/src/modules/onboarding/onboarding.ts) |
| Continuous integration | Run the existing web UI smoke workflow in CI. Measure and enforce the roadmap's 80% coverage target for the named cash, returns, and payments modules. Confirm failures in the web smoke and coverage checks fail the build. [CI workflow](../.github/workflows/foundation.yml) |
| Staging and counter updates | Identify the staging host, release credentials, and signing identity. Deploy the API and worker, migrate a staging database, run post-deploy smoke checks, and rehearse restore. Extend signed counter delivery with shift-aware updates and verify rollback with pending local records preserved. [Release runbook](pilot-rehearsal.md) |
| Paid signup | Have the business owner approve pricing and plan availability, configure the verified email sender and payment account, and perform an end-to-end signup. Verify email delivery, payment reconciliation, and one provisioned merchant after retry. |
| Store rehearsal | Record the release version, hardware models, test date, and result. Two cashiers independently sell, reprint, return, and close. Disconnect and reconnect the scanner and printer, exercise backup and recovery, and reconcile a live payout. Obtain merchant and accountant sign-off on receipts and exports. [Field checklist](pilot-rehearsal.md) |

## Delivery order and tracking

1. Start the currency, receipt, and return UI work with their corresponding backend changes. In parallel, confirm the e-invoice provider's recovery contract and add the failing recovery scenario.
2. Ship those four workflows through staging. Use the same cashier and manager tasks for first-pass visual evidence and regression tests.
3. Finish the remaining UI items. Schedule invoice lifecycle and GST consolidation with the provider and accountant. Develop the retail increments in the order agreed with the pilot store.
4. For each increment, record the responsible person, build or pull request, acceptance result, and any required external sign-off. Track an implemented feature awaiting hardware or provider testing as **awaiting field verification** until that evidence is available.
5. At the end of each numbered phase, run its applicable checks, update this plan with the results, and commit the phase changes. Push the commit to the working branch's upstream and verify the remote commit hash before reporting the phase as pushed.
