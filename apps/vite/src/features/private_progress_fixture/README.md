# Private progress transport rehearsal

This feature-local service is **fixture only**. It has no public route, UI,
provider, credential persistence, or automatic retry. The demo does not import it.

| Request | Accepted result | Failure |
| --- | --- | --- |
| Read owner snapshot | A validated list with unique IDs and server-owned XP | Expired session or unavailable |
| Complete/reopen with expected revision | Receipt for the same ID at that revision or one revision newer | Refresh after a conflict or unavailable outcome; never auto-replay |
| Cancel the active session | No result delivered to the caller, even if transport resolves late | A dispatched request may still have committed on the server |

Requests are same-origin and uncached. The caller owns an in-memory session token
and must cancel and discard stale data when changing accounts. The server owns
the actual account, completion clock and XP.

Vitest covers validation, cancellation and error states. The signed loopback
rehearsal calls this client against a disposable replica set with two
fictional students. It checks reopening, reconnecting, retries, and isolation.
This is transport evidence, not a mounted browser UI or live account pilot.
