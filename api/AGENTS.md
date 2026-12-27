# Society Functions map

Functions are the authenticated same-origin boundary. Route families are:

- `companion-auth/`, `_lib/viewer-session*`, and `_lib/companion-auth.js` add
  explicit password-mode viewer sessions with scrypt (including the versioned
  prehashed migration format), durable revocation and
  conditional renewal. Only the asynchronous companion guard accepts viewers;
  do not widen the synchronous owner/operator guard. `viewer-session-cleanup/`
  performs bounded expiry cleanup. The public dialog uses these routes.
- `companion-ui/` authorizes before reading its isolated fixed HTML/CSS/module
  allowlist in `_private/companion/`. Viewer access does not extend to retained
  `operator-assets/`. `bird-journal/` projects only approved fields and records
  from `_private/birding/published.json`; its initial real publication is empty.
  Private import/publication and generated feeds remain subsequent work.
  `bird-import-preview/` exposes `_lib/bird-export-preview.js` only to an Entra
  owner through a same-origin, bounded in-memory preview. It neither stores nor
  publishes; the candidate layout still needs private validation against the
  owner's actual export (spec 032). Viewer and legacy credentials are denied.
  `_lib/bird-reconciliation.js` plans draft comparisons in memory; it does not
  publish or assume missing rows are deletions. When explicitly configured,
  the preview reads `_lib/bird-snapshot-store.js` and reports the current draft
  comparison. `bird-import-commit/` accepts explicitly selected draft rows only
  from an owner, rechecks the exact CSV/snapshot/plan fingerprint and commits
  with ETag concurrency control. It requires isolated storage and managed
  identity. The owner UI invokes it only after per-row selection; it cannot publish.
  `_lib/bird-owner-request.js` shares the strict owner, method and Origin guard
  between preview and commit; do not broaden it to viewer or legacy sessions.
  `_lib/bird-publication-plan.js` builds an unconnected sanitized approval or
  unpublish plan. It never writes or exposes private fields; unknown counts are
  not publishable until the public display can distinguish them from presence.
  The same fixed allowlist serves only the four self-hosted MapLibre renderer
  assets required by the viewer, after the companion guard.
- `companion-datasets/` and `_lib/companion-dataset-store.js` provide the
  separately enabled read-only shared-Blob transport. They verify current roster
  authority and bound exact object reads; no device proof, write, SAS or map
  processing is introduced. The shell now uses a private verifying worker for
  explicit reads, admission and refresh status; map/history projections remain
  unfinished. See `docs/companion-dataset-reader.md`.
- `companion-downloads/` authorizes browser viewers/owners before reusing the
  separate development receipt validator for exact immutable APK/FAP grants.
  It never makes browser cookies valid on `wardriver-development/`. Configuration
  and rollout constraints are in `docs/society-vnext-foundation.md`.
- `owner-auth/`, `_lib/owner-*`, `_lib/api-access-token.js`, and
  `_lib/operator-auth.js` establish the owner/operator session and scoped API
  principal. Reject before reading private data.
- `operator-shell/` and `operator-assets/` return the private companion shell
  and fixed asset allowlist. `_private/operator/` is not a public static tree.
- `cybermap-history/`, `operator-signals/`, `cybermap-viewport/`,
  `cybermap-global-viewport/`, `cybermap-tiles/`, `cybermap-entities/`, and
  `world-context/` validate the owner boundary before proxying bounded requests
  to `BACKEND_CYBERMAP_BASE_URL`.
- `cybermap-observations-batch/` is the device ingest proxy. It is not an
  operator-session route: it requires POST plus device, ingest-token, and
  idempotency headers, preserves the JSON body, and requires an HTTPS backend.
- `operator-downloads/` reads a validated private release manifest and returns
  metadata or a short-lived HTTPS read-only Blob SAS; it never reads a tracked APK.
- `wardriver-development/` serves the separate private vNext update index,
  a current JSON receipt, immutable receipts, and APK/FAP grants. It validates a dedicated read-only
  bearer against configured hashes before storage access, pins the APK signer,
  and never accepts an owner session as a development reader credential. An optional,
  separately enabled device update grant is signed after active membership and
  allowlist checks, scoped to the update feed and storage, and expires in five minutes. See
  `specs/028-vnext-private-update-feed/` for the publication/configuration contract.
- `wardriver-sync/` and `_lib/wardriver-sync-*` are the separate device-key
  invitation, CSR client-certificate issuance (`_lib/wardriver-csr-issuer.js`),
  and Blob capability boundary. Pinned owner configuration seeds one private
  group; RS256 challenges/proofs, conditional membership state, and signed
  rosters authorize five-minute dataset read / own create / exact head grants
  and active-member X.509 `clientAuth` certificate issuance/renewal.
  Never accept scan bodies or substitute owner sessions/update-reader tokens.
  `owner-wardriver-invites/` lets an authenticated Entra owner mint/list/revoke
  single-use group invites from `/owner/invites`, and `wardriver-join/` serves
  invite-token-gated preview and APK download grants for `/join`.
  See `specs/029-wardriver-device-sync-access/` and
  `docs/wardriver-device-sync-access.md` for configuration and wire contracts.
- `tzeentch/`, `paper-state/`, and `morning-brief/` stay behind their explicit
  contracts. Paper state is paper-only.

Preserve no-store/private responses, bounded bodies/timeouts, POST bodies for
sensitive coordinates, and redacted logs. Do not accept platform principal
headers or request actors as authorization. New routes must add a focused test
and a Function binding only when the source contract requires it.

Focused checks:

```bash
node --test tests/viewer-session.test.mjs tests/companion-auth.test.mjs tests/companion-downloads.test.mjs tests/passcode-rate-limit.test.mjs
node --test tests/companion-datasets.test.mjs
node --test tests/common-api-auth.test.mjs tests/owner-auth.test.mjs tests/operator-shell-api.test.mjs tests/operator-downloads-api.test.mjs
node --test tests/wardriver-development-api.test.mjs tests/wardriver-development-store.test.mjs
node --test tests/wardriver-sync-auth.test.mjs tests/wardriver-sync-api.test.mjs
node --test tests/cybermap-ingest-api.test.mjs tests/cybermap-viewport-api.test.mjs tests/entity-proxy.test.mjs
npm test --prefix vm/cybermap-api
git diff --check
```
