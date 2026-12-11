import test from "node:test";
import assert from "node:assert/strict";
import {
  load,
  persist,
  kgDate,
  kgInput,
  fromKgInput,
  plusDays,
  formatDate,
  formatTime,
  money,
  dayCount,
  api,
  getPosition,
  downloadFile,
} from "../src/lib.js";
import { offlineStatus, saveOffline, removeOffline } from "../src/offline.js";
function global(t, key, value) {
  const descriptor = Object.getOwnPropertyDescriptor(globalThis, key);
  Object.defineProperty(globalThis, key, {
    value,
    configurable: true,
    writable: true,
  });
  t.after(() => {
    if (descriptor) Object.defineProperty(globalThis, key, descriptor);
    else delete globalThis[key];
  });
}
test("storage corruption and denied/quota writes do not crash the application", (t) => {
  const values = new Map();
  global(t, "localStorage", {
    getItem: (k) => values.get(k),
    setItem: (k, v) => values.set(k, v),
  });
  assert.deepEqual(load("missing", []), []);
  assert.equal(persist("x", { a: 1 }), true);
  assert.deepEqual(load("x", null), { a: 1 });
  values.set("x", "bad");
  assert.equal(load("x", 42), 42);
  globalThis.localStorage.setItem = () => {
    throw new Error("quota");
  };
  assert.equal(persist("x", {}), false);
});
test("Bishkek date calculations handle midnight, leap days and year rollover", () => {
  const at = Date.parse("2026-12-31T19:01:00Z");
  assert.equal(kgDate(at), "2027-01-01");
  assert.equal(kgInput(at), "2027-01-01T01:01");
  assert.equal(fromKgInput("2027-01-01T01:01"), "2026-12-31T19:01:00.000Z");
  assert.equal(plusDays("2028-02-28", 1), "2028-02-29");
  assert.equal(plusDays("bad", 1), "");
  assert.equal(plusDays("2026-12-31", 1), "2027-01-01");
  assert.match(formatDate(at, "ky", { year: "numeric" }), /1 январь 2027/);
  assert.equal(formatDate(at, "ky", { day: undefined }), "январь");
  assert.match(formatDate(at, "en"), /January/);
  assert.equal(formatTime(at, "en"), "01:01:00");
});
test("currency and day labels are correct in all three languages", () => {
  assert.equal(money(875, "USD", "en"), "10 $");
  assert.equal(money(500, "KGS", "en"), "500 KGS");
  assert.equal(money(500, "KGS", "ky"), "500 сом");
  for (const [n, label] of [
    [1, "день"],
    [2, "дня"],
    [5, "дней"],
    [11, "дней"],
    [21, "день"],
  ])
    assert.equal(dayCount(n, "ru"), `${n} ${label}`);
  assert.equal(dayCount(1, "en"), "1 day");
  assert.equal(dayCount(2, "en"), "2 days");
  assert.equal(dayCount(2, "ky"), "2 күн");
});
test("API client authenticates mutations, surfaces server error codes and network failures", async (t) => {
  const calls = [];
  global(t, "fetch", async (...args) => {
    calls.push(args);
    return new Response(JSON.stringify({ ok: true }));
  });
  await api("/session");
  await api("/plan", "PUT", { people: 2 });
  assert.equal(calls[0][0], "/api/session");
  assert.equal(calls[0][1].body, undefined);
  assert.equal(calls[1][1].credentials, "same-origin");
  assert.equal(calls[1][1].headers["X-JolGo-Client"], "web");
  assert.equal(JSON.parse(calls[1][1].body).people, 2);
  globalThis.fetch = async () =>
    new Response('{"error":"VERSION_CONFLICT"}', { status: 409 });
  await assert.rejects(
    api("/checkins", "PATCH", {}),
    (e) => e.code === "VERSION_CONFLICT",
  );
  globalThis.fetch = async () => new Response("{}", { status: 500 });
  await assert.rejects(api("/session"), /SERVER_ERROR/);
  globalThis.fetch = async () => {
    throw new Error("network");
  };
  await assert.rejects(api("/session"), /network/);
});
test("foreground GPS preserves measurement age and precision and handles permission denial", async (t) => {
  global(t, "navigator", {});
  await assert.rejects(getPosition(), /unavailable/);
  globalThis.navigator.geolocation = {
    getCurrentPosition(resolve) {
      resolve({
        coords: { latitude: 42, longitude: 74, accuracy: 12 },
        timestamp: 1234,
      });
    },
  };
  assert.deepEqual(await getPosition(), {
    lat: 42,
    lng: 74,
    accuracy: 12,
    timestamp: 1234,
  });
  globalThis.navigator.geolocation.getCurrentPosition = (_, reject) =>
    reject(new Error("denied"));
  await assert.rejects(getPosition(), /denied/);
});
test("trip export creates a downloadable blob and releases its object URL", (t) => {
  let clicked = false,
    revoked = false;
  const link = {
    click() {
      clicked = true;
    },
  };
  global(t, "document", { createElement: () => link });
  t.mock.method(URL, "createObjectURL", () => "blob:test");
  t.mock.method(URL, "revokeObjectURL", () => {
    revoked = true;
  });
  global(t, "setTimeout", (fn) => fn());
  downloadFile("trip.txt", "plan");
  assert.equal(link.download, "trip.txt");
  assert.equal(link.href, "blob:test");
  assert.equal(clicked, true);
  assert.equal(revoked, true);
});
function offlineFixture(t) {
  const all = new Map();
  global(t, "caches", {
    async open(name) {
      if (!all.has(name)) all.set(name, new Map());
      const map = all.get(name);
      return {
        async match(key) {
          return map.get(key)?.clone();
        },
        async put(key, res) {
          map.set(key, res.clone());
        },
      };
    },
    async keys() {
      return [...all.keys()];
    },
    async delete(key) {
      return all.delete(key);
    },
  });
  global(t, "window", { isSecureContext: true });
  global(t, "navigator", {
    serviceWorker: { register: async () => {}, ready: Promise.resolve() },
  });
  const bodies = {
    "/index.html": "<h1>JolGo</h1>",
    "/region.geojson": '{"type":"FeatureCollection"}',
  };
  let manifest,
    fail = null;
  async function update(version = "one") {
    const hashes = {};
    for (const [path, body] of Object.entries(bodies)) {
      hashes[path] = Buffer.from(
        await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)),
      ).toString("hex");
    }
    manifest = { version, files: Object.keys(bodies), hashes };
  }
  global(t, "fetch", async (path) => {
    if (path === fail) throw new Error("disconnected");
    if (path === "/offline-manifest.json")
      return new Response(JSON.stringify(manifest));
    return new Response(bodies[path]);
  });
  return { all, bodies, update, fail: (p) => (fail = p) };
}
test("offline readiness requires a complete verified pack, and removal clears it", async (t) => {
  const f = offlineFixture(t);
  await f.update();
  assert.equal(await offlineStatus(), false);
  assert.equal(await saveOffline(), true);
  assert.equal(await offlineStatus(), true);
  const pack = [...f.all.keys()].find((k) => k.startsWith("jolgo-region-"));
  f.all.get(pack).delete("/region.geojson");
  assert.equal(await offlineStatus(), false);
  await removeOffline();
  assert.equal(f.all.size, 0);
});
test("failed offline update preserves previous complete pack; tampered bytes are rejected", async (t) => {
  const f = offlineFixture(t);
  await f.update();
  await saveOffline();
  const before = await (
    await (await caches.open("jolgo-offline-meta")).match("/__offline_ready__")
  ).json();
  await f.update("two");
  assert.equal(await offlineStatus(), false);
  f.bodies["/region.geojson"] = "changed after manifest";
  await assert.rejects(saveOffline(), /integrity/);
  const after = await (
    await (await caches.open("jolgo-offline-meta")).match("/__offline_ready__")
  ).json();
  assert.equal(after.cacheName, before.cacheName);
  assert.equal(
    [...f.all.keys()].filter((k) => k.startsWith("jolgo-region-")).length,
    1,
  );
  f.fail("/offline-manifest.json");
  assert.equal(await offlineStatus(), true);
});
test("offline feature refuses insecure contexts and unavailable downloads", async (t) => {
  const f = offlineFixture(t);
  await f.update();
  window.isSecureContext = false;
  await assert.rejects(saveOffline(), /OFFLINE_UNAVAILABLE/);
  window.isSecureContext = true;
  f.fail("/region.geojson");
  await assert.rejects(saveOffline(), /disconnected/);
  assert.equal(await offlineStatus(), false);
});

import { eventDate, events } from "../shared/catalog.mjs";
test("event dates use the Kyrgyz calendar across year and day boundaries", () => {
  assert.equal(
    eventDate(events[0], new Date("2026-07-18T10:00:00Z")),
    "2026-07-18",
  );
  assert.equal(
    eventDate(events[0], new Date("2026-07-18T19:00:00Z")),
    "2027-07-18",
  );
  assert.equal(
    eventDate(events[0], new Date("2026-12-31T19:00:00Z")),
    "2027-07-18",
  );
});
