# JolGo

[English](README.md) · [Кыргызча](README.ky.md) · [Русский](README.ru.md)

A responsive travel guide for Kyrgyzstan: places, trips, a budget planner, demo bookings, events, an offline overview map and server-managed return check-ins. UI: Kyrgyz, Russian and English. Currency: KGS and USD.

**Hackathon MVP 0.2.0.** Photos, fonts and map data are bundled. SMS/email delivery, payments and supplier confirmations are simulated; this is not a rescue service. See [scope](SCOPE.md).

## Run with Docker

Requires Docker Engine with Compose v2, or Docker Desktop. From this folder:

```bash
docker compose up -d --build --wait --wait-timeout 90
```

Open **http://localhost:3000**. The first build downloads dependencies, runs tests and builds the frontend. Data persists in a named volume.

```bash
docker compose logs -f --tail 100 app
docker compose stop
```

Use `docker compose up -d --wait` to resume. Avoid `down -v`: it deletes the database volume. For an IP-based demo server, use `BIND_ADDRESS=0.0.0.0 PORT=3000 docker compose up -d --build --wait`. GPS and offline caching require localhost or HTTPS.

## Stack and development

React, Vite, Leaflet, Node.js HTTP API, SQLite WAL and Docker Compose. Node **24.13+** is required outside Docker; the container pins Node 24.24.0.

```bash
npm ci
npm run dev
npm run verify
```

Development UI: http://localhost:5173. API: http://localhost:3000. `verify` runs tests with coverage thresholds and builds the app. The included `dist/` also supports `npm start` without installing dependencies.

## Documentation

- [Demo](DEMO.md) · [Кыргызча демо](DEMO.ky.md)
- [Operations, HTTPS, backup and restore](OPERATIONS.md)
- [Architecture and API](ARCHITECTURE.md)
- [Test results and reproducible checks](TESTING.md)
- [Implemented scope and limitations](SCOPE.md)

`src/` contains the UI, `server/` the API and worker, `shared/` business rules, `tests/` automated tests and `scripts/` operational tools. `docs/` includes the original specification and test evidence. Run `npm run package` to create a clean handoff ZIP.

Photos retain their credits in `public/image-credits.json`. Map boundaries: Natural Earth, public domain; the map is an overview, not trail navigation. Manrope: SIL Open Font License in `public/fonts/OFL.txt`.
