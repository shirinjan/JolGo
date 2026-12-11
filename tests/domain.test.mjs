import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStore } from "../server/store.mjs";
import { catalog, events, planTotal } from "../shared/catalog.mjs";
import { translations } from "../src/i18n.js";

function fixture(t, path = ":memory:") {
  let time = Date.parse("2026-12-11T10:00:00Z");
  const store = createStore(path, () => time);
  store.createSession("a");
  store.createSession("b");
  t.after(() => {
    try {
      store.close();
    } catch {}
  });
  return {
    store,
    advance: (ms) => {
      time += ms;
    },
    clock: () => time,
  };
}
const input = {
  placeId: "ala-archa",
  contact: "Demo contact",
  consent: true,
  accelerated: true,
  location: null,
};
const booking = {
  item: "yurt-songkol",
  start: "2026-12-20",
  end: "2026-12-22",
  people: 2,
  key: "idempotent-001",
};
const throws = (fn, code) => assert.throws(fn, (error) => error.code === code);

test("server clock advances ACTIVE → GRACE → OVERDUE without a browser and sends once", (t) => {
  const { store, advance } = fixture(t);
  store.createCheckin("a", input);
  advance(16000);
  store.tick();
  assert.equal(store.checkins("a")[0].state, "GRACE");
  advance(15000);
  store.tick();
  store.tick();
  store.tick();
  assert.equal(store.checkins("a")[0].state, "OVERDUE");
  const notices = store.notifications("a").filter((n) => n.kind === "OVERDUE");
  assert.equal(notices.length, 1);
  assert.equal(notices[0].status, "SIMULATED");
  assert.equal(notices[0].location, null);
});
test("return before deadline stops any later overdue event", (t) => {
  const { store, advance } = fixture(t);
  const c = store.createCheckin("a", input);
  store.changeCheckin("a", c.id, { action: "complete", version: c.version });
  advance(60000);
  store.tick();
  assert.equal(store.checkins("a")[0].state, "COMPLETED");
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "OVERDUE").length,
    0,
  );
});
test("return after a missed deadline keeps the earlier alert and adds one return event", (t) => {
  const { store, advance } = fixture(t);
  store.createCheckin("a", input);
  advance(31000);
  const c = store.checkins("a")[0];
  store.changeCheckin("a", c.id, { action: "complete", version: c.version });
  throws(
    () =>
      store.changeCheckin("a", c.id, {
        action: "complete",
        version: c.version,
      }),
    "VERSION_CONFLICT",
  );
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "RETURNED").length,
    1,
  );
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "OVERDUE").length,
    1,
  );
});
test("normal deadlines reject past times, inverted times and more than fourteen days", (t) => {
  const { store, clock } = fixture(t);
  const body = {
    ...input,
    accelerated: false,
    returnAt: new Date(clock() + 3600000).toISOString(),
    notifyAt: new Date(clock() + 7200000).toISOString(),
  };
  throws(
    () =>
      store.createCheckin("a", {
        ...body,
        returnAt: new Date(clock() - 100).toISOString(),
      }),
    "INVALID_DEADLINE",
  );
  throws(
    () =>
      store.createCheckin("a", {
        ...body,
        notifyAt: new Date(clock() + 1000).toISOString(),
      }),
    "INVALID_DEADLINE",
  );
  throws(
    () =>
      store.createCheckin("a", {
        ...body,
        notifyAt: new Date(clock() + 15 * 86400000).toISOString(),
      }),
    "INVALID_DEADLINE",
  );
  assert.equal(store.createCheckin("a", body).state, "ACTIVE");
});
test("confirmation and a single active check-in are enforced server-side", (t) => {
  const { store } = fixture(t);
  throws(
    () => store.createCheckin("a", { ...input, consent: false }),
    "INVALID_CHECKIN",
  );
  store.createCheckin("a", input);
  throws(() => store.createCheckin("a", input), "CHECKIN_EXISTS");
  assert.equal(store.checkins("b").length, 0);
});
test("cancellation is restricted to ACTIVE", (t) => {
  const { store, advance } = fixture(t);
  const c = store.createCheckin("a", input);
  advance(16000);
  const current = store.checkins("a")[0];
  throws(
    () =>
      store.changeCheckin("a", c.id, {
        action: "cancel",
        version: current.version,
      }),
    "INVALID_STATE",
  );
});
test("extension creates a new episode and old deadline cannot trigger it", (t) => {
  const { store, advance, clock } = fixture(t);
  let c = store.createCheckin("a", input);
  c = store.changeCheckin("a", c.id, {
    action: "extend",
    version: c.version,
    returnAt: new Date(clock() + 60000).toISOString(),
    notifyAt: new Date(clock() + 90000).toISOString(),
  });
  advance(31000);
  store.tick();
  assert.equal(store.checkins("a")[0].state, "ACTIVE");
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "OVERDUE").length,
    0,
  );
  advance(60000);
  store.tick();
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "OVERDUE").length,
    1,
  );
  c = store.checkins("a")[0];
  store.changeCheckin("a", c.id, {
    action: "extend",
    version: c.version,
    returnAt: new Date(clock() + 1000).toISOString(),
    notifyAt: new Date(clock() + 2000).toISOString(),
  });
  advance(3000);
  store.tick();
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "OVERDUE").length,
    2,
  );
});
test("unknown owner and stale version cannot update check-in", (t) => {
  const { store } = fixture(t);
  const c = store.createCheckin("a", input);
  throws(
    () => store.changeCheckin("b", c.id, { action: "complete", version: 1 }),
    "NOT_FOUND",
  );
  throws(
    () => store.changeCheckin("a", c.id, { action: "complete", version: 99 }),
    "VERSION_CONFLICT",
  );
});
test("last location and measurement time are retained in the alert", (t) => {
  const { store, advance, clock } = fixture(t);
  const location = {
    lat: 42.556,
    lng: 74.483,
    accuracy: 15,
    timestamp: clock(),
  };
  const c = store.createCheckin("a", input);
  store.changeCheckin("a", c.id, {
    action: "location",
    version: c.version,
    location,
  });
  advance(31000);
  store.tick();
  assert.deepEqual(
    store.notifications("a").find((n) => n.kind === "OVERDUE").location,
    location,
  );
});
test("check-in deadlines survive closing and reopening the database", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "jolgo-test-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const path = join(dir, "test.sqlite");
  let time = Date.parse("2026-12-11T10:00:00Z");
  let store = createStore(path, () => time);
  store.createSession("a");
  store.createCheckin("a", input);
  store.close();
  time += 60000;
  store = createStore(path, () => time);
  store.tick();
  assert.equal(store.checkins("a")[0].state, "OVERDUE");
  assert.equal(
    store.notifications("a").filter((n) => n.kind === "OVERDUE").length,
    1,
  );
  store.close();
});
test("booking retries do not duplicate and a changed payload cannot reuse its key", (t) => {
  const { store } = fixture(t);
  const a = store.createBooking("a", booking),
    b = store.createBooking("a", booking);
  assert.equal(a.id, b.id);
  assert.equal(a.total, 14000);
  assert.equal(store.bookings("a").length, 1);
  throws(
    () => store.createBooking("a", { ...booking, people: 3 }),
    "IDEMPOTENCY_CONFLICT",
  );
});
test("quota is checked for every night; cancellation releases it only once", (t) => {
  const { store } = fixture(t);
  const first = store.createBooking("a", { ...booking, people: 6 });
  store.bookingDecision("a", first.id, "CONFIRMED");
  const second = store.createBooking("a", {
    ...booking,
    key: "idempotent-002",
    people: 3,
    start: "2026-12-21",
    end: "2026-12-23",
  });
  throws(
    () => store.bookingDecision("a", second.id, "CONFIRMED"),
    "NO_CAPACITY",
  );
  assert.equal(
    store.bookings("a").find((b) => b.id === second.id).status,
    "PENDING",
  );
  store.bookingDecision("a", first.id, "CANCELLED");
  store.bookingDecision("a", first.id, "CANCELLED");
  assert.equal(
    store.bookingDecision("a", second.id, "CONFIRMED").status,
    "CONFIRMED",
  );
  throws(() => store.bookingDecision("b", second.id, "CANCELLED"), "NOT_FOUND");
});
test("demo inventories are isolated across sessions", (t) => {
  const { store } = fixture(t);
  for (const session of ["a", "b"]) {
    const b = store.createBooking(session, { ...booking, people: 8 });
    assert.equal(
      store.bookingDecision(session, b.id, "CONFIRMED").status,
      "CONFIRMED",
    );
  }
});
test("booking validation rejects invalid dates, capacity, past dates and non-bookable places", (t) => {
  const { store } = fixture(t);
  for (const change of [
    { start: "2026-02-30" },
    { people: 9 },
    { start: "2025-12-20" },
    { end: "2026-12-20" },
    { item: "song-kol" },
  ])
    throws(
      () => store.createBooking("a", { ...booking, ...change }),
      "INVALID_BOOKING",
    );
});
test("plan preserves all valid entries and rejects unknown locations or invalid days", (t) => {
  const { store } = fixture(t);
  const plan = {
    startDate: "2026-12-20",
    days: 3,
    people: 2,
    transport: 6000,
    items: [{ id: "one", placeId: "karakol-guesthouse", day: 2 }],
  };
  assert.deepEqual(store.savePlan("a", plan), plan);
  assert.deepEqual(store.getPlan("a"), plan);
  assert.equal(store.getPlan("b"), null);
  throws(
    () =>
      store.savePlan("a", {
        ...plan,
        items: [{ id: "bad", placeId: "missing", day: 2 }],
      }),
    "INVALID_PLAN",
  );
  throws(() => store.savePlan("a", { ...plan, days: 1 }), "INVALID_PLAN");
});
test("budget includes travellers, stays, events and group transport once", () => {
  assert.equal(
    planTotal({
      people: 3,
      transport: 6000,
      items: [
        { placeId: "burana" },
        { placeId: "karakol-guesthouse" },
        { placeId: "karakol-food" },
      ],
    }),
    14850,
  );
  assert.equal(
    planTotal({
      people: 2,
      transport: 0,
      items: [{ placeId: "nomad-day" }, { placeId: "song-kol" }],
    }),
    1600,
  );
});
test("every language covers every interface key and every catalog entry", () => {
  const keys = Object.keys(translations.ru).sort();
  assert.deepEqual(Object.keys(translations.en).sort(), keys);
  assert.deepEqual(Object.keys(translations.ky).sort(), keys);
  for (const item of [...catalog, ...events])
    for (const language of ["ru", "en", "ky"]) {
      assert.ok(item.name[language]);
      assert.ok(item.description[language]);
    }
});
