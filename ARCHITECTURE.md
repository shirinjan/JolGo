# Architecture and API

## Components and storage

React + Vite build a static frontend. Leaflet displays bundled overview geometry. A same-origin Node HTTP API uses built-in node:sqlite. A one-second worker processes check-in deadlines transactionally; session reads and check-in writes also refresh state.

SQLite uses WAL, foreign keys and a busy timeout. Startup validates integrity and schema version. Tables: sessions, plans, bookings, checkins, notifications. Events have a unique `(checkin_id, kind, episode)` key. A state index excludes finished check-ins from periodic scans. State changes and their events commit in one transaction.

## Session and protection

GET /api/session creates a random 256-bit session with a 30-day HttpOnly, SameSite=Lax cookie. Records are scoped to that session; the session ID is not exposed in API records. Mutations require the cookie, application/json and X-JolGo-Client: web. If Origin exists, it must match Host. The custom header is not authentication; ownership is determined by the server cookie.

The JSON body limit is 32 KiB measured in UTF-8 bytes. Rate limiting allows 600 API requests/minute per socket address; X-Forwarded-For is not trusted. Behind a proxy this becomes a shared limit and needs a trusted proxy-aware design before public scale. Health is exempt. API responses are no-store. Static responses include CSP, X-Frame-Options, nosniff and a permissions policy. Hidden files are not served.

## Contract

Amounts are integer KGS. Check-in timestamps are Unix milliseconds; normal creation accepts ISO 8601 with a timezone. Booking dates use YYYY-MM-DD, excluding checkout. Errors: `{"error":"CODE"}`.

| Method and path | Payload or result |
| --- | --- |
| GET /api/live | Process status, version, mode |
| GET /api/health | 200/503 based on database and worker health |
| GET /api/catalog | Demo places, events, fixed exchange rate |
| GET /api/session | Current session plan, bookings, check-in, events, serverTime |
| PUT /api/plan | startDate, days 1–14, people 1–20, transport 0–10000000, up to 100 items |
| POST /api/bookings | item, start, end, people, unique key 8–100 characters |
| PATCH /api/bookings/:id | status: CONFIRMED / REJECTED / CANCELLED |
| POST /api/checkins | placeId, fictional contact, consent:true, location, returnAt, notifyAt; or accelerated:true |
| PATCH /api/checkins/:id | Current version and action: complete / cancel / extend / location |

Plan item: `{"id":"unique-within-plan","placeId":"burana","day":1}`. Extensions need new returnAt and notifyAt values. Location: `{"lat":42.55,"lng":74.48,"accuracy":20,"timestamp":1796980000000}` or null. This example is not actual GPS: never substitute it for a user's measured position.

HTTP errors: 400 invalid input; 401 no session; 403 origin/header rejection; 404 missing or foreign record; 409 version/state/idempotency/quota conflict; 413 oversized body; 429 rate limit; 500 internal error.

## Check-in

ACTIVE → GRACE → OVERDUE. Return creates COMPLETED; early cancellation creates CANCELLED. Cancellation is disallowed once grace begins; the visitor can return or extend. Extension creates a new episode and retains earlier history. Stale writes return VERSION_CONFLICT; the UI refreshes and the user retries.

REMINDER is created ten minutes before notifyAt; OVERDUE at notifyAt. If downtime misses both, startup creates the current overdue event without a retrospective reminder. The accelerated demo uses return at 15 seconds and notification at 30 seconds; its reminder appears immediately. All deliveries are SIMULATED on channel demo. No external sender exists.

Return requires server acknowledgement. A lost response may follow a successful write, so refresh status before assuming failure. One active check-in is allowed per session; history is limited to 100 check-ins and 100 bookings. A new browser profile starts a fresh demonstration session.

## Bookings

The server computes and snapshots catalogue prices. Reusing a session-specific key with the same body returns the same booking; a changed body conflicts. Confirmation checks each night's quota atomically. Cancellation releases quota once. Inventory and supplier decisions are demonstrations, isolated per visitor; they do not reserve real accommodation.

## Plan and offline data

The plan persists locally and is sent in a serialized, debounced queue. A failed request does not stop later writes; a stale response cannot mark a newer edit saved. Concurrent multi-tab/device editing is unsupported: the last server write wins.

A service worker caches the shell. The full package includes photos, fonts, GeoJSON and build assets with per-file SHA-256 hashes. Only a complete verified download atomically replaces the active cache. Failure preserves the previous package; API responses are never cached. Hashes detect corruption/inconsistent releases, not publisher authenticity. Offline catalogue/map viewing and local plan editing work; bookings and check-in mutations require the server.

Tests demonstrate the documented demo behaviour, not 99.9% availability, delivery guarantees or suitability for rescue operations.
