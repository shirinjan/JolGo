import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createStore } from "../server/store.mjs";
import { createWorker } from "../server/worker.mjs";
import { readConfig } from "../server/config.mjs";
import {
  backupDatabase,
  restoreDatabase,
  verifyDatabase,
} from "../scripts/database.mjs";
import { serialWriter } from "../shared/serial-writer.mjs";
const start = Date.parse("2026-12-11T10:00:00Z");
const checkin = {
  placeId: "ala-archa",
  contact: "Test",
  consent: true,
  accelerated: true,
};
function fixture(t) {
  let now = start;
  const store = createStore(":memory:", () => now);
  store.createSession("a");
  t.after(() => store.close());
  return { store, setTime: (n) => (now = n) };
}
const fails = (fn, code) => assert.throws(fn, (e) => e.code === code);

test("ten-minute reminder fires exactly at boundary once, before overdue", (t) => {
  const { store, setTime } = fixture(t);
  store.createCheckin("a", {
    ...checkin,
    accelerated: false,
    returnAt: new Date(start + 3600000).toISOString(),
    notifyAt: new Date(start + 5400000).toISOString(),
  });
  setTime(start + 4799999);
  store.tick();
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "REMINDER").length,
    0,
  );
  setTime(start + 4800000);
  store.tick();
  store.tick();
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "REMINDER").length,
    1,
  );
  setTime(start + 5400000);
  assert.equal(store.checkins("a")[0].state, "OVERDUE");
});
test("cancellation ends monitoring; terminal and invalid actions cannot mutate records", (t) => {
  const { store, setTime } = fixture(t);
  let c = store.createCheckin("a", checkin);
  fails(
    () => store.changeCheckin("a", c.id, { action: "unknown", version: 1 }),
    "INVALID_ACTION",
  );
  fails(() => store.changeCheckin("a", c.id, null), "INVALID_REQUEST");
  c = store.changeCheckin("a", c.id, { action: "cancel", version: 1 });
  assert.equal(c.state, "CANCELLED");
  fails(
    () =>
      store.changeCheckin("a", c.id, {
        action: "complete",
        version: c.version,
      }),
    "INVALID_STATE",
  );
  setTime(start + 60000);
  store.tick();
  assert.equal(
    store.notifications("a").some((n) => n.kind === "OVERDUE"),
    false,
  );
  assert.equal(store.createCheckin("a", checkin).state, "ACTIVE");
});
test("invalid GPS and extension roll back without changing version or notifications", (t) => {
  const { store } = fixture(t);
  const c = store.createCheckin("a", checkin);
  for (const location of [
    { lat: 91, lng: 1, accuracy: 1, timestamp: start },
    { lat: 42, lng: 74, accuracy: -1, timestamp: start },
    { lat: 42, lng: 74, accuracy: 1, timestamp: "now" },
  ])
    fails(
      () =>
        store.changeCheckin("a", c.id, {
          action: "location",
          version: 1,
          location,
        }),
      "INVALID_LOCATION",
    );
  fails(
    () =>
      store.changeCheckin("a", c.id, {
        action: "extend",
        version: 1,
        returnAt: "bad",
        notifyAt: "bad",
      }),
    "INVALID_DEADLINE",
  );
  assert.equal(store.checkins("a")[0].version, 1);
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "EXTENDED").length,
    0,
  );
});
test("booking rejection is final and server computes price ignoring supplied totals", (t) => {
  const { store } = fixture(t);
  const b = store.createBooking("a", {
    item: "yurt-songkol",
    start: "2026-12-20",
    end: "2026-12-21",
    people: 2,
    key: "rejection-1",
    total: 1,
  });
  assert.equal(b.total, 7000);
  fails(() => store.bookingDecision("a", b.id, "FAKE"), "INVALID_ACTION");
  assert.equal(store.bookingDecision("a", b.id, "REJECTED").status, "REJECTED");
  assert.equal(store.bookingDecision("a", b.id, "REJECTED").status, "REJECTED");
  fails(() => store.bookingDecision("a", b.id, "CONFIRMED"), "INVALID_STATE");
  fails(() => store.createBooking("a", null), "INVALID_REQUEST");
});
test("plans reject duplicate IDs, excessive groups, malformed values; invalid writes preserve saved data", (t) => {
  const { store } = fixture(t);
  const p = {
    days: 1,
    people: 2,
    startDate: "2026-12-20",
    transport: 1.6,
    items: [{ id: "one", placeId: "ala-archa", day: 1 }],
  };
  assert.equal(store.savePlan("a", p).transport, 2);
  for (const change of [
    { items: [p.items[0], p.items[0]] },
    { people: 21 },
    { transport: -1 },
    { days: 1.5 },
    { startDate: "2026-02-30" },
    { items: [null] },
    { items: Array(101).fill(p.items[0]) },
  ])
    fails(() => store.savePlan("a", { ...p, ...change }), "INVALID_PLAN");
  assert.equal(store.getPlan("a").transport, 2);
});
test("per-session record limits are enforced", (t) => {
  const { store } = fixture(t);
  for (let i = 0; i < 100; i++) {
    const c = store.createCheckin("a", checkin);
    store.changeCheckin("a", c.id, { action: "cancel", version: 1 });
    store.createBooking("a", {
      item: "yurt-songkol",
      start: "2026-12-20",
      end: "2026-12-21",
      people: 1,
      key: "record-" + String(i).padStart(4, "0"),
    });
  }
  fails(() => store.createCheckin("a", checkin), "LIMIT_REACHED");
  fails(
    () =>
      store.createBooking("a", {
        item: "yurt-songkol",
        start: "2026-12-20",
        end: "2026-12-21",
        people: 1,
        key: "record-final",
      }),
    "LIMIT_REACHED",
  );
});
test("worker health becomes unhealthy on errors, stale progress and stop, and recovers on success", (t) => {
  let now = 0,
    fail = false,
    calls = 0;
  const worker = createWorker(
    {
      tick() {
        calls++;
        if (fail) throw new Error("disk");
      },
    },
    { clock: () => now, interval: 60000, onError: () => {} },
  );
  t.after(() => worker.stop());
  assert.equal(worker.healthy(), true);
  now = 6000;
  assert.equal(worker.healthy(), false);
  worker.tick();
  assert.equal(worker.healthy(), true);
  fail = true;
  worker.tick();
  assert.equal(worker.healthy(), false);
  fail = false;
  worker.tick();
  assert.equal(worker.healthy(), true);
  worker.stop();
  const before = calls;
  worker.tick();
  assert.equal(calls, before);
  assert.equal(worker.healthy(), false);
});
test("configuration fails early on unsafe malformed values", () => {
  assert.equal(readConfig({}).host, "127.0.0.1");
  assert.equal(
    readConfig({ PORT: "3100", COOKIE_SECURE: "true" }).secureCookie,
    true,
  );
  for (const PORT of ["-1", "0", "65536", "abc", "1.1"])
    assert.throws(() => readConfig({ PORT }), /PORT/);
  assert.throws(() => readConfig({ COOKIE_SECURE: "yes" }), /COOKIE_SECURE/);
});
test("serial plan writes preserve order and a failed request does not block retry", async () => {
  const order = [];
  let release;
  const gate = new Promise((r) => (release = r));
  const write = serialWriter(async (n) => {
    order.push("start" + n);
    if (n === 1) await gate;
    if (n === 2) throw new Error("offline");
    order.push("end" + n);
    return n;
  });
  const a = write(1),
    b = write(2),
    c = write(3);
  const rejected = assert.rejects(b, /offline/);
  await Promise.resolve();
  await Promise.resolve();
  assert.deepEqual(order, ["start1"]);
  release();
  assert.equal(await a, 1);
  await rejected;
  assert.equal(await c, 3);
  assert.deepEqual(order, ["start1", "end1", "start2", "start3", "end3"]);
});
test("live WAL backup and offline restore retain plan, booking, deadline and notification deduplication", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jolgo-backup-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "live.sqlite"),
    snapshot = join(dir, "backup.sqlite"),
    dest = join(dir, "restored.sqlite");
  const live = createStore(path, () => start);
  live.createSession("a");
  const c = live.createCheckin("a", checkin);
  live.savePlan("a", {
    days: 1,
    people: 2,
    startDate: "2026-12-20",
    transport: 0,
    items: [],
  });
  live.createBooking("a", {
    item: "yurt-songkol",
    start: "2026-12-20",
    end: "2026-12-21",
    people: 1,
    key: "backup-key",
  });
  await backupDatabase(path, snapshot);
  assert.equal(verifyDatabase(snapshot), 1);
  assert.equal(live.healthy(), true);
  live.close();
  await assert.rejects(backupDatabase(path, snapshot), /already exists/);
  await restoreDatabase(snapshot, dest);
  let restored = createStore(dest, () => start + 60000);
  restored.tick();
  assert.equal(restored.checkins("a")[0].id, c.id);
  assert.equal(restored.checkins("a")[0].state, "OVERDUE");
  assert.equal(restored.bookings("a").length, 1);
  assert.equal(restored.getPlan("a").people, 2);
  restored.close();
  await assert.rejects(restoreDatabase(snapshot, dest), /exists/);
  const result = await restoreDatabase(snapshot, dest, { replace: true });
  assert.ok(result.previous);
  assert.equal(verifyDatabase(result.previous), 1);
  restored = createStore(dest, () => start + 60000);
  restored.tick();
  restored.tick();
  assert.equal(
    restored.notifications("a").filter((n) => n.kind === "OVERDUE").length,
    1,
  );
  restored.close();
  writeFileSync(join(dir, "corrupt.sqlite"), "broken");
  await assert.rejects(
    restoreDatabase(join(dir, "corrupt.sqlite"), dest, { replace: true }),
  );
  assert.equal(verifyDatabase(dest), 1);
  await assert.rejects(
    restoreDatabase(dest, dest, { replace: true }),
    /differ/,
  );
});
test("newer database schemas are refused without downgrading or erasing data", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jolgo-schema-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "db.sqlite");
  const db = new DatabaseSync(path);
  db.exec("PRAGMA user_version=2");
  db.close();
  assert.throws(() => createStore(path), /Unsupported/);
  assert.throws(() => verifyDatabase(path), /Unsupported/);
  const after = new DatabaseSync(path);
  assert.equal(after.prepare("PRAGMA user_version").get().user_version, 2);
  after.close();
});

import { createReadStream, readFileSync } from "node:fs";
import { Readable } from "node:stream";
import { restoreStream } from "../scripts/database.mjs";
test("streamed restore handles portable backups and refuses invalid input without losing the database", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jolgo-stream-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const source = join(dir, "source.sqlite"),
    dest = join(dir, "dest.sqlite");
  const store = createStore(source);
  store.createSession("portable");
  store.close();
  await restoreStream(createReadStream(source), dest);
  assert.equal(verifyDatabase(dest), 1);
  const before = readFileSync(dest);
  await assert.rejects(
    restoreStream(Readable.from(["corrupt"]), dest, { replace: true }),
  );
  assert.deepEqual(readFileSync(dest), before);
});
