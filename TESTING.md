# Verification — 0.2.0

Verified on 11 December 2026, Asia/Bishkek. Reference environment: Docker Desktop Engine 27.4.0, Node 24.24.0, Linux arm64. Linux amd64 was also built and tested through emulation on macOS.

## Automated tests

**47 tests passed on both architectures.** Docker build runs test:coverage and fails on test failures or unmet thresholds (lines ≥90%, functions ≥90%, branches ≥80%). Measured coverage: **99.30% lines, 98.95% functions, 93.83% branches** for the selected API/store/config/worker, shared rules and browser utilities. This is not whole-application or JSX coverage.

| Area | Scenarios |
| --- | --- |
| Check-in | ACTIVE/GRACE/OVERDUE, exact ten-minute reminder threshold, timely/late return, cancellation, extension episodes, stale versions, deduplication, limits |
| Recovery | Persistent state, overdue processing after restart, atomic failed changes, failed/stalled worker health and recovery |
| Bookings | Server prices, same-key retry, conflicting body, per-night quota, once-only cancellation, rejection, session isolation, dates and limits |
| Plan | Days/people/item validation, preserving state after errors, budget, group transport charged once, serialized writes and continuation after network failure |
| HTTP | Session/cookie, Origin/CSRF headers, foreign records, invalid JSON, UTF-8 body byte limit, rate limit, private cache, CSP, HEAD, SPA routes, hidden files, health/readiness |
| Database | Consistent live WAL backup, integrity, restore, existing/newer-schema protection, corrupt input, streaming transfer |
| Browser utilities | localStorage errors, UTC+6 dates/leap years, RU/EN/KY, KGS/USD, API errors, GPS refusal, accuracy/time, export |
| Offline | Complete asset list, SHA-256, corrupt download rejection, preserving the previous cache on failure, removal, insecure-context restrictions |

```bash
npm ci
npm test
npm run test:coverage
npm run verify
```

Host Node 26.4.0 also passed the main checks, with a slower backup/restore test. The pinned Docker runtime is the handoff reference. Logs are retained in docs/.

## Docker lifecycle checks

```bash
docker compose build
node scripts/docker-smoke.mjs
```

The script needs Docker and host Node. It creates an isolated project with a random local port and separate volume, then removes only its own test volume.

1. Healthy startup with a readable database and progressing worker.
2. Non-root process, read-only root, capabilities and resource limits.
3. Plan, confirmed demo booking and check-in persisted through HTTP.
4. SIGKILL crash and data recovery.
5. Overdue processing without an open browser or GET /api/session polling, checked directly in SQLite.
6. Container replacement using the same volume, without duplicate overdue events.
7. Restore rejected while the Compose service is running.
8. Portable host backup export, stopped-service streaming restore and recovered data.
9. Twenty-five concurrent catalogue requests.
10. Graceful SIGTERM with exit code zero.

Evidence: [arm64 initial nine-check report](docs/docker-smoke.json) and [amd64 final ten-check report](docs/docker-smoke-amd64.json). The portable ops wrapper was additionally verified on arm64. These are small recovery checks, not production load/SLO tests.

Both base and HTTPS Compose configurations passed validation, and Caddy reported a valid configuration. Actual public TLS issuance remains untested because the real domain/server has not been supplied.

## Browser checks performed

The UI was checked against the Docker-hosted application in the built-in browser:

- Catalogue/filter/details, a six-person yurt request for 21,000 KGS and demo confirmation.
- Rapid plan changes 3 → 4 → 5 people persisted as the last value after reload.
- Complete offline download; with the server stopped, catalogue, photos and map geometry remained available after reload.
- Offline plan edit to six people synchronized and persisted when the server returned.
- Accelerated check-in, server-created overdue event, return confirmation and event history.
- RU/EN/KY and KGS/USD switching.
- No document horizontal overflow at 384 and 1440 CSS-pixel viewport widths; mobile navigation/forms visually checked.
- No JavaScript errors in the final online booking flow. Network errors during intentional server shutdown were expected and reflected in the UI.

These are performed UI checks, not an automated cross-browser E2E suite. Real phones, every browser, system GPS permissions, background push and mountain routes have not been tested. Rehearse on the actual presentation device.

## Dependencies and packaging

`npm audit --omit=dev` reported no known npm dependency vulnerabilities at verification time; it does not audit all OS layers or guarantee future security. Packaging verifies every offline-manifest hash, ZIP CRC and archived/source byte equality. Databases, backups, .env, Git, node_modules and logs are excluded.

A future CI runner can execute `npm ci`, `npm run verify`, `docker compose build`, and `node scripts/docker-smoke.mjs`. The final submission update changes documentation and presentation only; executable application files are compared against the previously verified 0.2.0 archive.
