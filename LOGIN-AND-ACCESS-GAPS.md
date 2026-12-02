# ERA POS login and access gaps

## Implementation and verification

ERA Admin uses an invitation-only Cognito pool with required authenticator MFA. Operators retain their original IDs and receive explicitly assigned duties. The operator CLI now manages identity bindings, duties, and disablement. Store Admin uses single-use email codes and a verified store picker. First-time signup, invitations, and register pairing remain available.

The API, browser, and paired-counter smoke suites exercise the four phases locally. They cover returning paid and invited owners, branch employees, multiple stores, finance restrictions, operator recovery with an assigned incident, diagnostic consent, session revocation, and offline cashier unlock. Browser and API tests simulate external identity and email providers. The setup and recovery procedures are in [development.md](docs/development.md).

**Production verification is pending.** Apply migrations 033 and 034, configure the exact merchant and admin origins, Cognito callback, MFA and email sender, and bind each existing operator UUID before staff cutover. Verify TLS and the complete login, recovery, disablement, and counter-refresh journeys on the deployed hosts with a test tenant. The checked-in Caddy configuration uses example domains.

## Original review

Reviewed against `team/ed` at `81307c0` on 2 December 2026. This review covers ERA Admin, Store Admin, and cashier counter access.

**The main gap is returning access.** Operations and Support already ship in one ERA Admin app, but each screen asks for its own operator token. The merchant app can enroll a store owner or employee, but it lacks a general sign-in flow for an existing membership. The paired counter already supports cashier PIN unlock.

## Who signs in where

| Entry point | People | Intended access |
| --- | --- | --- |
| ERA Admin at `admin.<domain>` | ERA employees with admin, finance, or support duties | One staff sign-in. Operations and Support share the platform. The API enforces permissions for each action. |
| Store Admin at `app.<domain>` | Store owner and invited team members | Merchant workspace for their store and assigned branches. Owner, manager, accountant, and cashier retain their existing scopes. |
| Paired counter | Branch staff with an enabled PIN | Local cashier unlock on the paired register, including offline work. |

## Phase 1 — One ERA staff login

| Gap observed | Acceptance criterion |
| --- | --- |
| Operations and Support each own a token prompt and keep the token in component state. Following a link to the other section unmounts the current screen. | A staff member signs in at one entry point. Navigation and page reload restore the authorized workspace for the lifetime of the session. |
| Both links appear before authentication. The platform role is a single value. Operations accepts admin or finance for billing access, and the support queue requires the support role. | Load the staff identity and permissions once. Show the sections available to that identity. Test direct links and API calls for each role, including finance-only actions and support diagnostics that require a merchant grant. |
| The operator CLI creates a new operator ID and an eight-hour token on every invocation. Reusing a display name creates another identity, which matters for assigned incidents and audit history. | Returning staff authenticate as the same operator. After expiry or recovery, their incident assignments and audit attribution still resolve to that ID. |
| The staff UI offers token entry. Staff enrollment, account recovery, MFA, and offboarding have no corresponding sign-in workflow. | Choose the staff identity provider and MFA policy. Verify enrollment, repeat login, recovery, and disabling an operator with an active session. |

**Confirmed scope.** ERA Admin is the exclusive home for the Operations console and the staff Support queue. An ERA employee assigned both duties can switch between them in one session. Store Admin gives store owners access to their own tickets, history, and diagnostic consent. Cross-merchant queues, incident assignment, and operator diagnostics belong in ERA Admin.

### Implementation sequence for the shared admin platform

1. **Support multiple duties per employee.** Extend operator role assignment so one operator ID can hold both admin and support roles. Migrate each existing operator with their current role and preserve ticket assignments and audit references. Assign additional roles explicitly. Finance-only actions continue to require the finance role.
2. **Authorize each API action.** Resolve the signed-in ERA operator and their assigned roles on the server. Apply those checks to provisioning, billing, the support queue, heartbeat monitoring, and diagnostics. A dual-role operator still needs the ticket assignment and a current merchant grant to read protected diagnostics. Store memberships authorize only merchant-scoped actions.
3. **Move sign-in into the ERA Admin app shell.** After one login, load the employee's allowed sections. Show both navigation links to a dual-role employee. Restore an authorized deep link after login or reload. Use one sign-out action for both consoles. Keep the merchant's own support requests and consent controls in Store Admin.
4. **Test the boundary before rollout.** Sign in once as a dual-role employee, open Operations, switch to Support, claim a test incident, and return to Operations. Verify the same operator ID in both audit trails. Repeat with operations-only, support-only, and finance-only staff to verify each restricted action. Sign in as a store owner and verify access to their own ticket and denial at both staff APIs, including direct requests. Confirm the merchant production bundle contains neither staff console.

Evidence: [admin navigation](apps/admin/src/main.tsx), [Operations console](apps/admin/src/platform/PlatformHome.tsx), [Support console](apps/admin/src/platform/SupportHome.tsx), [operator provisioning](apps/api/src/create-operator.ts), [billing permissions](apps/api/src/modules/merchant/billing.ts), [support permissions and grants](apps/api/src/modules/support/support.ts).

## Phase 2 — Returning store owners and staff

| Gap observed | Acceptance criterion |
| --- | --- |
| The merchant entry screen offers invitation acceptance and signup. Invitations are single-use and valid for 24 hours. Accepting one issues a 12-hour session. A returning invited user has no ordinary sign-in action. | A previously invited owner, manager, accountant, or cashier can sign in after expiry or on a new browser. The same membership, role, and branch assignments are restored without another invitation. |
| Paid signup has email verification and can issue a one-day owner session through activation. That flow is tied to a signup record and does not cover all existing memberships. | Keep first-time signup and invitation acceptance available. Verify that a returning paid owner and an invited owner can both use the returning-user entry without purchasing or provisioning a store again. |
| Memberships are keyed by merchant and subject. An email address alone can correspond to multiple merchant memberships. | Define store selection for a verified identity with multiple memberships. Every session identifies the selected merchant and honors active membership and branch assignments. |
| The entry screen gives returning users no direct recovery path for an expired invitation or loss of access to their sign-in method. | Choose the merchant sign-in and recovery methods. Provide retry and recovery guidance, handle expired or reused codes, and verify throttling and account privacy for the chosen method. |

Evidence: [merchant entry and role navigation](apps/web/src/merchant/MerchantHome.tsx), [invitations and membership sessions](apps/api/src/modules/onboarding/onboarding.ts), [paid signup and activation](apps/api/src/modules/onboarding/signup.ts).

## Phase 3 — Session lifecycle and access boundaries

| Gap observed | Acceptance criterion |
| --- | --- |
| Merchant “End local session” clears browser state. Each operator “Lock console” clears component state. These controls do not invalidate the issued server token. | Define lock and sign-out behavior separately. After sign-out, the API rejects that session. A disabled account loses online access across its active sessions. |
| The merchant app stores its bearer token in local storage, while ERA staff tokens live only in memory. Merchant startup checks for invalid sessions, but there is no shared expiry flow across both operator consoles and merchant actions. | Decide how each web app stores, restores, and expires sessions. An expired session during an action returns the user to the correct login and does not replay the action automatically. |
| The cashier PIN and store membership serve different purposes. The counter caches its staff roster for offline unlock, so a PIN change or disablement reaches a till through roster refresh. | Document when a PIN change takes effect online and offline. Regression-test refresh, local lock, and offline unlock alongside the new web login. Keep device pairing, cashier PINs, merchant sessions, and staff sessions scoped to their intended entry points. |

Evidence: [merchant session handling](apps/web/src/merchant/MerchantHome.tsx), [platform token validation](apps/api/src/modules/onboarding/operator-access.ts), [PIN administration](apps/web/src/merchant/CashierPins.tsx), [counter unlock and roster refresh](apps/counter/src/main/cashier-access.ts).

## Phase 4 — Release verification

- **Browser coverage.** The current smoke test exercises merchant entry and visits both operator headings. Add authenticated journeys for each staff role, a returning store user, page reload, direct links, expiry, recovery, and sign-out. [Browser smoke test](tests/smoke/web-ui.mjs)
- **API coverage.** Extend the existing permission tests with the new sign-in flows. Verify that merchant credentials cannot open ERA staff endpoints, that staff sessions cannot stand in for store memberships, and that a branch user cannot select an unassigned branch. Verify server-side session revocation. [API smoke suite](tests/smoke/api.mjs) and [onboarding permission tests](tests/smoke/onboarding.mjs)
- **Hosts and rollout.** Separate builds, configurable API origins, a CORS allowlist, and a sample reverse proxy already exist. Production DNS, TLS, origin settings, identity-provider configuration, and sign-in on the deployed hosts still need verification. CORS controls browser access; the API role checks enforce permissions. [Proxy example](deploy/Caddyfile.example), [environment settings](.env.example), [API bootstrap](apps/api/src/main.ts)
- **Existing accounts.** Rehearse rollout with an existing store owner, branch employee, operator with an assigned ticket, and paired till. Verify that each keeps its existing IDs, records, and permitted access. Decide when operators can retire the manual token-issuance workflow.
