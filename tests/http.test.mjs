import test from "node:test";
import assert from "node:assert/strict";
import { createStore } from "../server/store.mjs";
import { createApp } from "../server/app.mjs";
import { once } from "node:events";

test("HTTP sessions, isolation, CSRF, validation and private response headers", async (t) => {
  const store = createStore(),
    app = createApp(store);
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(async () => {
    app.closeAllConnections();
    await new Promise((resolve) => app.close(resolve));
    store.close();
  });
  const base = `http://127.0.0.1:${app.address().port}`;
  const response = await fetch(base + "/api/session");
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  const cookie = response.headers.get("set-cookie");
  assert.ok(cookie.includes("HttpOnly"));
  assert.ok(cookie.includes("SameSite=Lax"));
  const auth = cookie.split(";")[0];
  const input = {
    placeId: "ala-archa",
    contact: "HTTP demo",
    consent: true,
    accelerated: true,
    location: null,
  };
  const send = (
    headers,
    body = JSON.stringify(input),
    method = "POST",
    path = "/api/checkins",
  ) =>
    fetch(base + path, {
      method,
      headers: { cookie: auth, "Content-Type": "application/json", ...headers },
      body,
    });
  assert.equal((await send({})).status, 403);
  assert.equal(
    (await send({ "X-JolGo-Client": "web", Origin: "https://other.example" }))
      .status,
    403,
  );
  assert.equal((await send({ "X-JolGo-Client": "web" }, "{oops")).status, 400);
  const created = await send({ "X-JolGo-Client": "web" });
  assert.equal(created.status, 201);
  const checkin = await created.json();
  assert.equal(checkin.state, "ACTIVE");
  assert.equal(checkin.session, undefined);
  const other = await fetch(base + "/api/session");
  const otherCookie = other.headers.get("set-cookie").split(";")[0];
  const result = await fetch(base + "/api/checkins/" + checkin.id, {
    method: "PATCH",
    headers: {
      cookie: otherCookie,
      "Content-Type": "application/json",
      "X-JolGo-Client": "web",
    },
    body: JSON.stringify({ action: "complete", version: 1 }),
  });
  assert.equal(result.status, 404);
  assert.equal(
    (
      await fetch(base + "/api/checkins", {
        method: "DELETE",
        headers: { cookie: auth },
      })
    ).status,
    405,
  );
  const old = await fetch(base + "/api/session", { headers: { cookie: auth } });
  assert.equal((await old.json()).checkins.length, 1);
  assert.equal((await fetch(base + "/.env")).status, 404);
});

import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
async function server(t, options = {}) {
  const store = createStore(),
    app = createApp(store, options);
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  t.after(async () => {
    app.closeAllConnections();
    await new Promise((r) => app.close(r));
    try {
      store.close();
    } catch {}
  });
  const base = `http://127.0.0.1:${app.address().port}`;
  let cookie = "";
  async function request(path, method = "GET", data, extra = {}) {
    const response = await fetch(base + path, {
      method,
      headers: {
        cookie,
        ...(data !== undefined
          ? { "Content-Type": "application/json", "X-JolGo-Client": "web" }
          : {}),
        ...extra,
      },
      body: data === undefined ? undefined : JSON.stringify(data),
    });
    if (response.headers.has("set-cookie"))
      cookie = response.headers.get("set-cookie").split(";")[0];
    return response;
  }
  return { store, app, base, request };
}
test("health checks database and worker; liveness stays available for diagnostics", async (t) => {
  let worker = true;
  const s = await server(t, { workerHealthy: () => worker });
  let r = await s.request("/api/health");
  assert.equal(r.status, 200);
  assert.equal((await r.json()).database, true);
  worker = false;
  assert.equal((await s.request("/api/health")).status, 503);
  assert.equal((await s.request("/api/live")).status, 200);
  worker = true;
  s.store.close();
  assert.equal((await s.request("/api/health")).status, 503);
  assert.equal((await s.request("/api/health", "POST")).status, 405);
});
test("complete HTTP plan and booking flow preserves session and isolates personal records", async (t) => {
  const s = await server(t, { secureCookie: true });
  assert.equal((await s.request("/api/plan", "PUT", {})).status, 401);
  const session = await s.request("/api/session");
  assert.match(session.headers.get("set-cookie"), /Secure/);
  const plan = {
    startDate: "2027-12-20",
    days: 3,
    people: 2,
    transport: 1234,
    items: [{ id: "x", day: 1, placeId: "ala-archa" }],
  };
  assert.deepEqual(
    await (await s.request("/api/plan", "PUT", plan)).json(),
    plan,
  );
  const b = {
    item: "yurt-songkol",
    start: "2099-12-20",
    end: "2099-12-21",
    people: 2,
    key: "http-booking-1",
  };
  const r = await s.request("/api/bookings", "POST", b);
  assert.equal(r.status, 201);
  const booking = await r.json();
  assert.equal(booking.total, 7000);
  const confirmed = await (
    await s.request("/api/bookings/" + booking.id, "PATCH", {
      status: "CONFIRMED",
    })
  ).json();
  assert.equal(confirmed.status, "CONFIRMED");
  assert.equal(confirmed.session, undefined);
  assert.equal(confirmed.key, undefined);
  assert.equal(
    (await (await s.request("/api/session")).json()).bookings.length,
    1,
  );
  assert.deepEqual((await (await s.request("/api/session")).json()).plan, plan);
  const catalog = await (await s.request("/api/catalog")).json();
  assert.equal(catalog.catalog.length, 10);
  assert.equal(catalog.events.length, 3);
  assert.equal((await s.request("/api/missing")).status, 404);
  assert.equal(
    (await s.request("/api/plan", "PUT", plan, { Origin: "null" })).status,
    403,
  );
  assert.equal(
    (await s.request("/api/plan", "PUT", plan, { Origin: "file://localhost" }))
      .status,
    403,
  );
  assert.equal(
    (await s.request("/api/plan", "PUT", plan, { Origin: s.base })).status,
    200,
  );
});
test("API rate limits return a retry hint and do not block health probes", async (t) => {
  const s = await server(t, { rateLimit: 2 });
  await s.request("/api/session");
  await s.request("/api/session");
  const r = await s.request("/api/session");
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("retry-after"), "60");
  assert.equal((await s.request("/api/health")).status, 200);
});
test("static frontend supports HEAD and routing, refuses secrets and supplies CSP/cache headers", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jolgo-http-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, "assets"));
  writeFileSync(join(dir, "index.html"), "<h1>JolGo</h1>");
  writeFileSync(join(dir, "assets", "main.js"), "window.ok=true");
  const s = await server(t, { dist: dir });
  const r = await s.request("/");
  assert.equal(r.status, 200);
  assert.match(
    r.headers.get("content-security-policy"),
    /frame-ancestors 'none'/,
  );
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.equal(await r.text(), "<h1>JolGo</h1>");
  assert.equal((await s.request("/trip")).status, 200);
  const head = await s.request("/", "HEAD");
  assert.equal(await head.text(), "");
  assert.equal(head.headers.get("content-length"), "14");
  assert.match(
    (await s.request("/assets/main.js")).headers.get("cache-control"),
    /immutable/,
  );
  assert.equal((await s.request("/assets/missing.js")).status, 404);
  assert.equal((await s.request("/%2eenv")).status, 404);
  assert.equal((await s.request("/%ZZ")).status, 400);
  assert.equal((await s.request("/", "POST")).status, 405);
});
test("missing frontend returns explicit unavailable status", async (t) => {
  const s = await server(t, {
    dist: join(tmpdir(), "jolgo-nonexistent-build"),
  });
  assert.equal((await s.request("/")).status, 503);
});
test("check-in return is visible through HTTP and reusing a stale version is refused", async (t) => {
  const s = await server(t);
  await s.request("/api/session");
  const c = await (
    await s.request("/api/checkins", "POST", {
      placeId: "ala-archa",
      contact: "Demo",
      consent: true,
      accelerated: true,
    })
  ).json();
  const payload = { action: "complete", version: c.version };
  assert.equal(
    (await s.request("/api/checkins/" + c.id, "PATCH", payload)).status,
    200,
  );
  assert.equal(
    (await s.request("/api/checkins/" + c.id, "PATCH", payload)).status,
    409,
  );
  const state = await (await s.request("/api/session")).json();
  assert.equal(state.checkins[0].state, "COMPLETED");
  assert.equal(
    state.notifications.filter((n) => n.kind === "RETURNED").length,
    1,
  );
});
test("oversized UTF-8 request is rejected by byte size, never saved", async (t) => {
  const s = await server(t);
  await s.request("/api/session");
  const r = await s.request("/api/plan", "PUT", { contact: "я".repeat(17000) });
  assert.equal(r.status, 413);
  assert.equal((await (await s.request("/api/session")).json()).plan, null);
});
