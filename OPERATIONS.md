# Operations — JolGo 0.2.0

## Runtime

One Node process serves the static UI, HTTP API and check-in worker. SQLite WAL lives in `/app/data` on a named volume. Run one application instance per database. Horizontal scaling is outside this MVP.

The multi-stage Dockerfile installs locked dependencies, runs tests and builds the UI. Runtime contains Node, the server and static assets; no build tools or node_modules. The multi-architecture base image is pinned by digest. Compose uses UID 1000, a read-only root filesystem, no added capabilities, no privilege escalation, 256 MiB memory, 1 CPU and 100 PIDs. The data volume and a 32 MiB tmpfs remain writable. Logs rotate at 3 × 10 MiB. The process has a 10-second shutdown window; Compose waits 15 seconds.

References: [Docker build practices](https://docs.docker.com/build/building/best-practices/) and [Node SQLite backup API](https://nodejs.org/api/sqlite.html#sqlitebackupsource-db-path-options).

## Configuration

```bash
cp .env.example .env
docker compose config --quiet
docker compose up -d --build --wait --wait-timeout 90
```

| Variable | Default | Purpose |
| --- | --- | --- |
| BIND_ADDRESS | 127.0.0.1 | Published Docker port address; 0.0.0.0 exposes all interfaces |
| PORT | 3000 | Published port; Node port when running directly |
| COOKIE_SECURE | false | Set true only with HTTPS |
| HOST | 127.0.0.1 outside Docker | Node bind address; Compose uses 0.0.0.0 internally |
| DATA_DIR | ./data outside Docker | SQLite directory; /app/data in Compose |
| DIST_DIR | ./dist | Static frontend directory |
| COMPOSE_PROJECT_NAME | jolgo | Keep unchanged across updates to reuse the same volume |

Serve the app at the root of an origin with UI and API on the same host/port. Synchronize server time. User-facing dates use Asia/Bishkek, UTC+6.

## Health

```bash
docker compose ps
docker compose logs --tail 100 app
curl --fail http://localhost:3000/api/health
```

`/api/live` checks the HTTP process. `/api/health` returns 200 only if the database is readable and the worker has recently succeeded; otherwise 503. The container checks every 15 seconds and becomes unhealthy after three failures. The worker retries temporary errors. **Compose does not restart a container just because it is unhealthy.** The restart policy applies when the process exits. Inspect logs, storage and volume permissions before restarting. External monitoring is not configured.

## Backup

With Node on the host:

```bash
node scripts/ops.mjs backup
```

This creates a consistent SQLite snapshot and copies it to host `backups/` with mode 0600. Use the same COMPOSE_PROJECT_NAME as the running installation. Keep another copy off the server.

Docker-only alternative:

```bash
docker compose exec -T app node scripts/database.mjs backup /app/data/backups/before-update.sqlite
docker compose cp app:/app/data/backups/before-update.sqlite ./before-update.sqlite
```

Use a new filename: existing backups are not overwritten. Integrity and foreign keys are checked. Never copy only the live `.sqlite` file while WAL is active. No backup schedule is installed; back up before the presentation and each update, and define retention before longer hosting. Backups contain visitor data.

## Restore

Stop the only application instance first. The wrapper refuses a restore over a running Compose service:

```bash
docker compose stop app
node scripts/ops.mjs restore ./backups/BACKUP_NAME.sqlite
docker compose up -d --wait --wait-timeout 90
curl --fail http://localhost:3000/api/health
```

Replace BACKUP_NAME with the actual backup filename. Docker-only alternative (bash/zsh):

```bash
docker compose stop app
docker compose run --rm --no-deps -T app node scripts/database.mjs restore-stdin --replace-existing < ./before-update.sqlite
docker compose up -d --wait --wait-timeout 90
```

The streaming path avoids host/container UID conflicts. Input is limited to 64 MiB. The backup is validated; the existing database is retained as `jolgo.sqlite.before-restore-*`, then replaced atomically. Direct `database.mjs restore` does not stop Docker itself. Check plans, bookings and event history after restoring. Overdue check-ins are processed at startup; changes made after the backup cannot be recovered from it.

## Update and rollback

1. Make an off-host backup. Keep the old ZIP and image: `docker image tag jolgo-mvp:0.2.0 jolgo-mvp:previous`.
2. Unpack updated sources while retaining `.env`, Compose project name and volume.
3. Run `docker compose build`, then `docker compose up -d --wait --wait-timeout 90`.
4. Check health, catalogue, plan and demo check-in. Refresh the browser offline package.
5. On failure, restore the previous source/Compose/image. If schema changes are incompatible, stop the app and restore the pre-update backup.

Current schema user_version is 1. A newer schema is rejected. Update the base-image digest separately and rerun the Docker smoke test.

## HTTPS with a domain

`compose.https.yaml` adds Caddy. It requires a domain with DNS pointing to the server, reachable ports 80/443 and a valid public certificate. Set your actual `SITE_ADDRESS` in `.env`; retain `BIND_ADDRESS=127.0.0.1` for the direct app port.

```bash
docker compose -f compose.yaml -f compose.https.yaml config --quiet
docker compose -f compose.yaml -f compose.https.yaml up -d --build --wait --wait-timeout 120
```

[Caddy automatic HTTPS](https://caddyserver.com/docs/automatic-https) proxies to app:3000 and stores certificates in a separate volume. The override enables Secure cookies. Switching from HTTP to HTTPS creates a new browser session. Configuration was validated locally; actual certificate issuance awaits the real domain/server.

## Troubleshooting

| Symptom | Action |
| --- | --- |
| Docker unavailable | Start Docker Desktop/service and check docker info |
| Port occupied | Select another PORT, e.g. 8080; keep unrelated services running |
| Build cannot fetch packages | Check Docker Hub/npm connectivity and DNS |
| Read-only database | Check UID 1000 volume access; configure permissions before using bind mounts |
| Unhealthy | Read logs; check disk and database; do not delete the data volume |
| GPS/offline unavailable on an IP | Use localhost or HTTPS and check browser permission |
| Old UI after update | Reload online; remove the old offline package and download again |
| Plan saved only locally | Restore connectivity and save; keep browser data until synchronized |
| Another browser has no trip | Sessions are anonymous cookies; cross-device accounts are not implemented |

Use fictional contact data for demos. Application-level database encryption, scheduled backups and external monitoring are not included. Exclude databases, backups and .env from Git/ZIP. Do not use Docker prune or down -v for ordinary maintenance.
