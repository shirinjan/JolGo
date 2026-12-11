# MVP scope — 0.2.0

This is the hackathon web implementation. Specification 1.3 describes future product requirements, not a claim that this build meets every acceptance criterion.

| Area | Implemented | Later operational stage |
| --- | --- | --- |
| Platform | Responsive web UI and manifest | Native Android/iOS and stores |
| Catalogue | 10 demo places/offers, search, regions, categories, details, favourites | Verified content, editor, current prices and richer season/price filters |
| Languages/currency | KY / RU / EN; KGS / USD with a fixed demo rate | Editorial review and a live rate source |
| Plan | Days, people, stops, transport, budget, export, local + server storage | Accounts and cross-device conflict resolution |
| Tours/lodging | Requests, server-calculated price, demo confirmation, nightly quota, cancellation | Real shared inventory, suppliers and email delivery |
| Events | 3 sample events, region/date filtering and adding to plan | Verified organizer calendar, changes and cancellations |
| Map | Local overview, points, straight stop sequence and on-demand GPS | Verified trails and licensed detailed offline packages |
| Offline | Complete asset download, SHA-256 and atomic cache activation; local plan | Resumable regional packages and signed versions |
| Check-in | ACTIVE, GRACE, OVERDUE, COMPLETED, CANCELLED; server worker, versions, restart persistence, event log, extensions | Verified/revocable contacts, real channels, delivery states/retries, administrative closure and on-call operations |
| Location | Explicit foreground request with accuracy and measurement time | Background tracking and device trials |
| Identity | Anonymous HttpOnly session cookie and ownership isolation | Accounts, roles and admin MFA |
| Infrastructure | Single Node process, SQLite WAL, Docker, tests, health, backup/restore and crash recovery checks | Monitoring, scheduled backups, HA/PostgreSQL, measured SLOs and field tests |

No endpoint sends SMS, email or messages to suppliers/rescuers. There is no production-notification toggle. Worker processing stops when the server is down and catches overdue deadlines after restart. A return is confirmed only after a server response; if the result is unclear, refresh after reconnecting. An extension preserves earlier overdue events.

Demo inventory belongs to each session. Cookies last up to 30 days but are not account recovery; server data is not automatically erased. Use fictional data. Before a public pilot, define retention, deletion, consent and operational ownership. The database has no application-level encryption.

Service workers/GPS require localhost or HTTPS. The map is not terrain navigation. This small SQLite deployment makes no 99.9%, RPO/RTO or A01–A20 conformance claim.

After the hackathon, approve the decisions in specification section 16 and perform its initial technical checks. The presentation's one-person, eight-week validation pilot is a smaller learning stage, not a replacement for the original full-product estimate. Real contact messaging requires consent, dependable delivery, monitoring and operational coverage.
