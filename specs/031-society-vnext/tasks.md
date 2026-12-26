# Society vNext execution

## Foundation

- [x] Inspect current source and issues; preserve independent open PRs.
- [x] Establish the full vNext behavior, authorization and delivery contract.
- [x] Implement password KDF, durable sessions, companion guard and auth routes.
- [x] Implement browser-authorized private vNext download facade.
- [x] Verify focused authentication/release and retained boundary regressions.
- [x] Verify viewer login, renewal, logout, expiry, Origin rejection, and role separation through a disposable Functions host and Azure Tables emulator.
- [x] Qualify prehashed migration verifier and provision it through Fleet without exposing password material.

## Experience and data

- [x] Public journal layout, explicit password entry, posts/archive/species views.
- [x] Isolated Vector Edge shell, routes, keyboard/pointer resize and phone collapse.
- [x] Private vNext download card, immutable artifact links and installation guidance.
- [x] Secret-free phone-page handoff, mobile deep-link login and explicit release check.
- [x] Explicit Admin login in the operator workspace; no automatic Entra prompt.
- [ ] Password-authorized read-only shared entity listing and evidence inspector.
- [ ] Verify Entra-only admin actions and viewer entity reads in integrated live pilot.
- [ ] Populate the journal through private owner import/authoring/publication.
- [ ] Complete public canonical metadata, RSS/sitemap, media and publication coverage.
- [ ] Integrate data-driven inspector, panel behavior and full desktop accessibility.
- [ ] Compatible browser shared-dataset reader and Android parity fixtures.
- [x] Read-only same-origin dataset transport with current signed-roster checks.
- [x] Signed v1/v2 wire codec and actual Kotlin-producer/Chromium-worker fixtures.
- [x] Verifying browser worker, bounded canonical admission and explicit refresh controls.
- [ ] Full Android Room admission/projection parity at the pinned producer revision.
- [ ] Map controls, Encounters, Trips, timeline and shared inspector.
- [x] Initial bounded receiver-fix map with explicit opt-in basemap.
- [ ] Private bird import/preview/publication and supported sync feasibility.
- [x] Bounded, owner-only candidate CSV preview endpoint (spec 032).
- [ ] Owner correction compatibility and friend onboarding/update experience.

## Cleanup cost qualification

- [x] Change the bounded session cleanup schedule to hourly while retaining immediate expiry checks.
- [ ] Qualify and deploy the exact Functions image; verify timer execution, authorization and cleanup backlog.

## Qualification

- [ ] Real browser visual/accessibility/performance evidence.
- [x] Stage the released Node 24 backend and apply protected password configuration.
- [x] Deploy the matching frontend, link the backend and verify canonical public/private routing.
- [ ] Valid-password session lifecycle, Entra admin and private release acceptance.
- [x] Prepare deterministic tracked-source frontend candidate for a linked backend.
- [x] Add matching frontend packaging and attestation to the release workflow.
- [x] Publish and verify matching frontend/backend artifacts for cutover.
- [ ] Physical installation/update and multi-phone/browser convergence.
- [ ] Cutover operations and issue acceptance reconciliation.

Release publication, protected backend configuration and canonical site cutover
are complete as recorded below. Positive authentication/download, bird account
connection and physical acceptance remain open. The owner waived rollback
planning/rehearsal for this no-users cutover on 2026-11-10 Pacific;
authentication/privacy criteria remain.

## Sign-in repair — 2026-11-11 UTC

The owner reported that the password was not accepted and owner Entra sign-in
stalled after the initial cutover. Earlier anonymous denials and public-route
checks did not exercise a successful login and cannot close this report.

- [x] Reproduce and repair the unbounded owner-entry requests and stale-restore race.
- [x] Distinguish `invalid_password` from platform/session failures in the dialog.
- [x] Verify the entry repairs in the hosted Chromium suite and deploy the exact release.
- [x] Inspect protected hosting/storage diagnostics without exposing credentials.
- [ ] Compare cold and warm API timing through the existing protected diagnostic.
- [ ] Verify successful password session creation/restoration and completed Entra login.

Before the v1.1.2 deployment, anonymous canonical probes reached the normal
Microsoft account picker; an empty password request returned the expected
400 `invalid_request`. The migration producer and API verifier agree on synthetic
inputs. None of these observations proves that either reported positive sign-in
failure is repaired.

[Protected diagnostic run 42975961097](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42975961097)
inspected v1.1.1 at 06:57:19 UTC. Its table inventory found `viewerSessions` and
`passcodeFailures`; expected secret references matched, with one ready replica
and zero restarts. The aggregate Log Analytics query was unavailable. The opaque
connection secret's target and effective table-write access remain unverified.

### v1.1.2 deployment receipt

- [Society PR #128](https://github.com/pH34r-pH/blue-swallow-society/pull/128)
  contains the entry repairs. [Hosted browser run 42975387319](https://github.com/pH34r-pH/blue-swallow-society/actions/runs/42975387319)
  passed. This is browser-regression evidence, not a completed production login.
- [Release v1.1.2](https://github.com/pH34r-pH/blue-swallow-society/releases/tag/v1.1.2)
  and [publication run 42976370053](https://github.com/pH34r-pH/blue-swallow-society/actions/runs/42976370053)
  published the matching artifacts from source
  `49209af66b705c90935297a5a89c82109b7fe430`.
  Functions image: `ghcr.io/ph34r-ph/blue-swallow-society/functions@sha256:d56cbf05795c7766d353de59698e8624f8a8bf0d2359c37d172da71c03a7731c`.
  Frontend archive SHA-256: `e71bbc06f49fd857edbf5b8939c864c1002041a9c20284c30d385f4499235d61`.
- [Fleet plan 42981706875](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42981706875)
  passed at 07:47:14 UTC. [Fleet apply 42982286860](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42982286860)
  succeeded using Fleet source `197940efaa2e2486901b1b86c96c80979aee8d9e`.
  OpenTofu apply bookkeeping completed at 07:51:49 UTC; backend readiness passed
  at 07:52:47 UTC, followed by exact live-template and unchanged-link readback
  at 07:52:48 UTC. The update retained the existing backend association.
- The matching frontend was published at 07:53:11 UTC. Exact canonical bytes
  and routes passed at 07:53:17 UTC. By 07:53:21 UTC, the workflow verified
  public journal 200, six anonymous private-route denials (401), cross-origin
  login denial (403), and direct backend-origin denial.
- [Post-idle diagnostic 42983479567](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42983479567)
  completed at 07:59:39 UTC after approximately six minutes of inactivity.
  Before probing, the exact v1.1.2 revision (suffix `0000002`) still had one
  ready, started replica and zero restarts. Anonymous probes returned journal
  200 in 208 ms, viewer session 401 `session_expired` in 192 ms, owner session
  401 `signed_out` in 263 ms, and owner initiation 200 in 58 ms with valid
  authorization-host, callback and cookie-attribute checks. This measured a
  warm backend; scale-from-zero was not captured and is not an established
  cause of the reported failures.
- Positive password creation/restoration and completed Entra sign-in remain
  unverified. Cold-start timing is still pending; no scale change or conclusion
  about the reported failures follows from this deployment receipt.

## Release and backend checkpoint — 2026-11-10 Pacific

- [Release v1.1.1](https://github.com/pH34r-pH/blue-swallow-society/releases/tag/v1.1.1)
  packages the Functions image and matching frontend archive from
  `3ed83227f50411734a6d03347825d153d288ecff`. Its Git tree matches merged main
  `f5882ff18d4d01174237c99e4e28cb991bf2b4fa`.
- [Publication run 42945294090](https://github.com/pH34r-pH/blue-swallow-society/actions/runs/42945294090)
  passed, including both artifact attestations and frontend release readback.
- Private Fleet evidence: [backend stage](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42937858753),
  [password migration/readback](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42945545965),
  and [protected configuration](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42947265082)
  passed. Configuration verified v1.1.1 image provenance; the frontend remains
  unlinked at this checkpoint. No protected values are recorded here.
- Independent backend HTTP probes returned a valid empty public journal (200),
  anonymous viewer/owner shell, session and download denials (401), and the same
  denials with forged platform identity headers. One invalid-password request
  returned 401 without a session cookie; private responses were no-store.
- These probes do not establish a valid-password session, canonical-origin
  frontend/API integration, a signed download or physical-phone acceptance.
  The earlier dated source checkpoints below retain their original scope.

## Canonical cutover — 2026-11-10 Pacific

- [Fleet deployment run 42964086317](https://github.com/pH34r-pH/long-haul-fleet/actions/runs/42964086317)
  used Fleet source `ce973919495c17a6ea9d782321e739eb43ce5ffc` and unchanged
  Society v1.1.1. It published the matching frontend at 21:13:23 PST and created
  the backend link at 21:13:59 PST. Apply reported one addition, zero changes
  and zero destroys; exact canonical frontend bytes and companion routing
  passed at 21:14:09 PST.
- The workflow is **failed**, not successful: its first post-link journal probe
  remained 503 beyond the roughly 30-second retry window, ending the job at
  21:14:38 PST after publication and linkage had already completed.
- Subsequent independent read-only checks passed by 21:16 PST without another
  deployment: exact canonical frontend bytes/routing; public journal 200 with
  a valid empty version-1 feed; six private routes 401 despite forged platform
  identities; cross-origin login 403; and direct backend-origin requests 401.
  A second reviewer independently confirmed API routing and direct-origin denial.
- A browser on the canonical origin displayed the new Field journal and explicit
  Password dialog. No credentials were entered. Positive password/Entra sign-in,
  session lifecycle, signed downloads and physical installation/update remain
  unverified. Unfinished product features retain their open tasks above.

## Friend APK handoff checkpoint — 2026-11-10

- Chromium exercises mobile deep-link login and a synthetic APK download through
  an authenticated redirect, including a changed current-release pointer and lock.
- Live root still shows the older password entry; the new download metadata route
  returns 404 anonymously. This source branch has not been deployed.
- Correction: [Wardriver #372](https://github.com/pH34r-pH/blue-swallow-wardriver/issues/372)
  records published/read-back build `0.5-dev-ci.128.1`; the later protected
  run `42893811273` also completed signing and paired publication/readback.
  Society runtime integration and real-phone installation/update remain open.

## Receiver map checkpoint — 2026-11-10

The initial MapLibre view displays bounded, unambiguous receiver fixes after an
explicit data read. It clears on refresh, signed revocation, local clear and
session teardown. OpenStreetMap tiles are requested only after the user selects
the disclosed basemap action. This is not an emitter estimate, encounter or trip
view. Richer filtering, selection/inspector, parity and launch work remain open.
Local Node 24.22.2/Windows evidence: 417 root tests and ten Chromium journeys
passed, including producer fixture, revocation and opt-in tile-request checks.

## Foundation evidence — 2026-11-10

Local Node 24.22.2 on Windows:

- Root CI command (`node --test --test-skip-pattern='^Obscura ' tests/*.test.mjs`):
  374 passed. The separate Obscura CLI is not installed; the CI exclusion remains.
- Playwright Chromium companion, owner-login and Travels journeys: 3 passed.
- API dependency audit after MSAL 7.2.1 update: zero vulnerabilities reported.
- Changed living Markdown: pinned markdownlint 0.18.1 passed; documentation
  guard unit tests: 5 passed. New foundation modules have no warnings under
  the repository's complexity/function-length thresholds.
- VM suite: 234 passed, 4 skipped, 1 failed. The unchanged oversized-upload
  HTTP test receives `ECONNRESET` on Windows rather than the expected 413.
  The isolated unchanged HTTP suite reproduces this; no VM source was changed.
  This remains a regression qualification limitation, not a passing VM claim.

At this foundation checkpoint the public UI and default auth mode were unchanged.
The next checkpoint below integrates public-first entry and the isolated shell.
Owner-only corpus access is not widened by the viewer routes.

## Public and private experience evidence — 2026-11-10

- Root CI contract suite: 377 passed on Node 24.22.2/Windows.
- Seven Chromium journeys passed: retained companion, owner and Travels;
  public-first root with existing cookies; explicit password entry; safe deep
  links; private asset denial; downloads/renewal; cross-tab lock; cancellation;
  expiry; unavailable bootstrap; mobile layout; approved public projection;
  failed logout/retry; Back after revocation.
- Interactive Edge visual inspection exercised the public journal, Login,
  wide desktop shell/inspector, desktop and phone-width downloads and Lock
  returning to the public journal. Preview data and the release were synthetic.
- Public content is initially empty. Real bird history has not been imported
  or published. Map/Encounters/Trips are honest unavailable views pending the
  signed shared-dataset reader; no synthetic observations appear in production.
- Source default auth mode is still Entra during protected configuration rollout;
  password mode is explicit. Retained owner sign-in now lives at `/owner`.
- Browser/hosting performance, full 200% zoom and assistive-technology coverage,
  exact-source live configuration and physical phone acceptance remain open.

## Dataset transport evidence — 2026-11-10

- Reviewed current Wardriver producer source at
  `2b5a526bac6cf2914c967fa61a185b4ff3db70e8`; documented v1/v2 observation
  envelopes separately from unsupported evidence slots and old Cybermap.
- Nine transport tests cover real viewer authorization, configuration and group
  scope, path/method/origin denial, exact bytes, current roster verification,
  authority-change races, revoked-member reads, malformed/oversized/partial
  streams, private-error redaction and timeout/concurrency budgets.
- Full root CI-contract suite: 386 passed on Node 24.22.2/Windows. Focused
  companion/device-auth regressions: 33 passed. New modules pass structural lint.
- Interface commit `7f35ddc61d3e839be428775e64bcc14db6008b25` passed all seven
  hosted workflows, including Society public CI and its Linux VM suite. This
  does not change the previously recorded local Windows VM limitation.
- No transport read used real group storage. The browser worker, verified
  admission/projection and Android golden parity are still unimplemented.

## Wire codec evidence — 2026-11-10

- Pinned exact producer schemas/license at Wardriver
  `2b5a526bac6cf2914c967fa61a185b4ff3db70e8`; static generation reproducibility
  passes with protobufjs 8.8.1 / CLI 2.7.1. API dependency audit: zero vulnerabilities.
- The producer's `DeviceDatasetWireTest` and synthetic golden export test passed
  through its Gradle wrapper on JDK 17/Windows. Golden bytes contain live v2,
  closed v1, retraction, unknown retained observation fields and a clock beyond
  JavaScript safe-integer precision. No private fixture key was exported.
- Seven Node codec tests pass, including adversarial signatures/envelopes,
  scope/version/identity/clock/control checks. Chromium verifies the same producer
  bytes inside a worker under a CSP without unsafe-eval.
- Full root CI-contract suite: 393 passed. All eight Chromium journeys passed.
  Authored codec modules pass the pinned structural lint thresholds.
- Dataset transport commit `519b9fd6e5734cdb6a24012cace5a5dc7620099a` passed all
  seven hosted workflows. This newer wire-codec slice still needs its own CI.
- The full reader remains incomplete: verified roster progression, atomic
  canonical admission/journal continuity, conflicts, withdrawals/cutoffs,
  orchestration, map/history projection and full Android parity are next.

## Admission and worker integration evidence — 2026-11-10

- Signed roster monotonicity, bounded atomic admission, whole control-journal
  continuity, exact-byte/cross-kind conflict quarantine, publisher-scoped
  withdrawal, sticky cutoffs and permanent geometry ambiguity are implemented.
- Nine admission and eight reader tests pass, including tiny-budget fair progress,
  fork/rollback rejection, peer isolation, cancel/resume, clear versus late work,
  capacity limits and redacted/auth failures. Four bridge tests cover bounded
  streams, response authority, fixed destinations and teardown.
- Two integrated Chromium journeys consume actual pinned Kotlin producer bytes
  through the real private asset/API guards and site's CSP: explicit load,
  unchanged-head refresh, cancel/resume, cutoffs, clear, outage retry and Lock
  during a pending request. Worker termination and private asset denial pass.
- Full root CI-contract suite: 414 passed; all ten Chromium journeys passed on
  Node 24.22.2/Windows. Both codec and worker generation reproduce byte-for-byte.
  Authored modules pass pinned structural lint.
- Inspected synthetic desktop and expanded phone-width reader controls in
  Chromium screenshots; controls/status remain legible with no horizontal overflow.
- The preceding codec commit `d0c9630d806ed8359843571b935ebdbc1d102b0e` passed all
  seven hosted workflows. This new reader slice still needs its own hosted CI.
- This completes bounded observation-history reading, not map/encounter/trip
  projection, full Android Room parity, dense performance or live convergence.
  The shell labels that distinction; no real data, hosting change, credentials,
  account connection, release publication or phone acceptance is claimed.

## Invitation presentation

- [x] Hide unavailable join and owner actions, test state changes and self-host fonts.
