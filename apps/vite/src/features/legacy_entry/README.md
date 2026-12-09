# Legacy bookmarks

This is an entry boundary, not sign-in or a production cutover. The Vite
router selects a page; a separate user-identity feature will own sessions.
Known older entry paths are routed to an explicit notice rather than the
old account API. The old deployment is unchanged.

| Initial URL | Rendered state | Allowed next action |
| --- | --- | --- |
| `/` | Unchanged landing and browser-only demo | Existing landing actions |
| Legacy onboarding, sign-in, registration, student or profile URL | Account workspace unavailable | Home or explicitly choose the browser-only demo |
| `/admin` | Admin unavailable | Home |
| `/loading` | Loading link moved | Home; no endless spinner |
| Other path reaching the UI | Not found | Home |

**Invariants:** URL selection cannot grant access, request a legacy API, or
forward a query token. All recovery links are fixed same-origin paths.
Hosting rewrites are confined to legacy paths; unrelated assets and host
404s are not rewritten. Only real session wiring may replace the account notice.
The colocated tests assert route mapping, localization and no fake account form.
