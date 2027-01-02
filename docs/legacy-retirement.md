# Retire the legacy Forestask app

Retirement is the last migration milestone. It means moving the old frontend
traffic to safe replacements after parity is verified. It does not mean
restoring the retired account API, deleting repositories, or deleting data.

## Inventory and acceptance evidence

| Legacy path or capability | Evidence to collect before retiring it |
| --- | --- |
| `/` and the tree artwork | New landing page works on desktop and mobile; animation, pause, reduced motion, and art credits are verified. |
| `/app/`, `/app/login`, and `/app/register` | The replacement supports the agreed onboarding and sign-in flows. Returning students and expired sessions have a clear next step. |
| `/app/home/` and assignment progress | Two synthetic students can use the same assignment ID without sharing data; two devices on the same account see matching assignments, completion, XP, and grove. Failed saves, stale edits, delete/undo, and retries are covered. |
| `/app/home/profile` | The signed-in student can view and edit their own allowed profile fields. Account ownership is verified server-side. |
| `/admin` | Decide explicitly whether to replace or retire this route. Do not restore the legacy admin code just to achieve parity. |
| `/loading`, not-found, and old bookmarks | Confirm safe destination and clear handling of links without direct replacements. |

Record evidence separately from product decisions. A browser QA rehearsal does
not substitute for the agreed student mobile study. An intentional omission
needs an explicit decision, not a checked box implying the feature shipped.

## Prepare the switch

1. **Legacy data decision resolved (2027-01-02).** The project owner
   confirmed that the old app had no users and migration is unnecessary. See
   the [recorded decision](legacy-assignment-migration.md). Start fresh and
   leave sample and legacy data untouched. New-account workflow parity, safe
   routing and rollback still need verification; this decision does not approve
   retirement, deletion or a production traffic switch.
2. Record current production revisions, domains, redirect rules, and recovery
   owners. Decide what gets redirected, remains as a safe read-only reference,
   or is retired. Do not restore the previous GraphQL account API in any option.
3. In a non-production rehearsal, check the old paths, new targets, session
   behavior, mobile use, data counts where applicable, loss of access, and
   rollback. A rollback may restore safe frontend routing, never the exposed
   backend or an earlier unsafe server revision.
4. Review the exact cutover with the owner before changing production. During
   the switch, verify HTTPS, routing, health, and the signed-in synthetic student
   flow. Keep the safe rollback available until the new release is accepted.
5. Retire the old deployment only after the checks pass. Keep source history
   and any approved backups. Deleting a service, shared domain, or stored
   data is a separate decision.
