import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { catalog, events } from "../shared/catalog.mjs";

export class AppError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.code = code;
    this.status = status;
  }
}
const assert = (condition, code, status = 400) => {
  if (!condition) throw new AppError(code, status);
};
const object = (value) =>
  value && typeof value === "object" && !Array.isArray(value);
const int = (value, min, max) =>
  Number.isInteger(value) && value >= min && value <= max;
const text = (value, min, max) =>
  typeof value === "string" &&
  value.trim().length >= min &&
  value.length <= max;
const active = ["ACTIVE", "GRACE", "OVERDUE"];
const dayMs = 86400000;
const publicBooking = ({ session, key, ...booking }) => booking;
function date(value) {
  return (
    typeof value === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}
function location(value) {
  if (value == null) return null;
  assert(
    object(value) &&
      Number.isFinite(value.lat) &&
      Math.abs(value.lat) <= 90 &&
      Number.isFinite(value.lng) &&
      Math.abs(value.lng) <= 180,
    "INVALID_LOCATION",
  );
  assert(
    Number.isFinite(value.timestamp) &&
      Number.isFinite(value.accuracy) &&
      value.accuracy >= 0,
    "INVALID_LOCATION",
  );
  return {
    lat: value.lat,
    lng: value.lng,
    accuracy: value.accuracy,
    timestamp: value.timestamp,
  };
}
export function createStore(path = ":memory:", clock = () => Date.now()) {
  const db = new DatabaseSync(path);
  const schema = db.prepare("PRAGMA user_version").get().user_version;
  if (schema > 1) {
    db.close();
    throw new Error("Unsupported database schema: " + schema);
  }
  if (db.prepare("PRAGMA quick_check").get().quick_check !== "ok") {
    db.close();
    throw new Error("Database integrity check failed");
  }
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY,created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS plans (session TEXT PRIMARY KEY REFERENCES sessions(id) ON DELETE CASCADE,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS bookings (id TEXT PRIMARY KEY,session TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,item TEXT NOT NULL,start TEXT NOT NULL,end TEXT NOT NULL,people INTEGER NOT NULL,total INTEGER NOT NULL,status TEXT NOT NULL,created INTEGER NOT NULL,key TEXT NOT NULL,UNIQUE(session,key));
    CREATE TABLE IF NOT EXISTS checkins (id TEXT PRIMARY KEY,session TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,data TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY,session TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,checkin_id TEXT NOT NULL,kind TEXT NOT NULL,episode INTEGER NOT NULL,created INTEGER NOT NULL,data TEXT NOT NULL,UNIQUE(checkin_id,kind,episode));
    CREATE INDEX IF NOT EXISTS booking_dates ON bookings(item,status,start,end);
    CREATE INDEX IF NOT EXISTS session_checkins ON checkins(session);
    CREATE INDEX IF NOT EXISTS checkin_states ON checkins(json_extract(data,'$.state'));
    PRAGMA user_version=1;
  `);
  const now = () => clock();
  const tx = (fn) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const result = fn();
      db.exec("COMMIT");
      return result;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  const save = (record) =>
    db
      .prepare(
        "INSERT INTO checkins(id,session,data) VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data",
      )
      .run(record.id, record.session, JSON.stringify(record));
  const getCheckin = (session, id) => {
    const row = db
      .prepare("SELECT data FROM checkins WHERE id=? AND session=?")
      .get(id, session);
    assert(row, "NOT_FOUND", 404);
    return JSON.parse(row.data);
  };
  const emit = (record, kind) => {
    const payload = {
      contact: record.contact,
      location: record.location,
      placeId: record.placeId,
      status: "SIMULATED",
      channel: "demo",
      returnAt: record.returnAt,
      notifyAt: record.notifyAt,
    };
    db.prepare("INSERT OR IGNORE INTO notifications VALUES(?,?,?,?,?,?,?)").run(
      randomUUID(),
      record.session,
      record.id,
      kind,
      record.episode,
      now(),
      JSON.stringify(payload),
    );
  };
  function tick() {
    tx(() => {
      for (const row of db
        .prepare(
          "SELECT data FROM checkins WHERE json_extract(data,'$.state') IN ('ACTIVE','GRACE','OVERDUE')",
        )
        .all()) {
        const record = JSON.parse(row.data);
        if (!active.includes(record.state)) continue;
        let changed = false;
        if (record.state === "ACTIVE" && now() >= record.returnAt) {
          record.state = "GRACE";
          changed = true;
        }
        if (record.state !== "OVERDUE" && now() >= record.notifyAt) {
          record.state = "OVERDUE";
          changed = true;
          emit(record, "OVERDUE");
        }
        if (record.state !== "OVERDUE" && now() >= record.notifyAt - 600000)
          emit(record, "REMINDER");
        if (changed) {
          record.version++;
          record.updated = now();
          save(record);
        }
      }
    });
  }
  const today = () =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Bishkek",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(now()));
  return {
    db,
    tick,
    healthy: () => db.prepare("SELECT 1 AS ok").get().ok === 1,
    close: () => db.close(),
    createSession(id) {
      db.prepare("INSERT OR IGNORE INTO sessions VALUES(?,?)").run(id, now());
    },
    hasSession(id) {
      return !!db.prepare("SELECT id FROM sessions WHERE id=?").get(id);
    },
    getPlan(session) {
      const row = db
        .prepare("SELECT data FROM plans WHERE session=?")
        .get(session);
      return row ? JSON.parse(row.data) : null;
    },
    savePlan(session, plan) {
      assert(
        object(plan) &&
          int(plan.people, 1, 20) &&
          int(plan.days, 1, 14) &&
          date(plan.startDate) &&
          Array.isArray(plan.items) &&
          plan.items.length <= 100 &&
          Number.isFinite(plan.transport) &&
          plan.transport >= 0 &&
          plan.transport <= 10000000,
        "INVALID_PLAN",
      );
      assert(
        plan.items.every(
          (r) =>
            object(r) &&
            text(r.id, 1, 80) &&
            int(r.day, 1, plan.days) &&
            [...catalog, ...events].some((p) => p.id === r.placeId),
        ),
        "INVALID_PLAN",
      );
      assert(
        new Set(plan.items.map((r) => r.id)).size === plan.items.length,
        "INVALID_PLAN",
      );
      const data = {
        people: plan.people,
        days: plan.days,
        startDate: plan.startDate,
        transport: Math.round(plan.transport),
        items: plan.items.map((r) => ({
          id: r.id,
          day: r.day,
          placeId: r.placeId,
        })),
      };
      db.prepare(
        "INSERT INTO plans VALUES(?,?) ON CONFLICT(session) DO UPDATE SET data=excluded.data",
      ).run(session, JSON.stringify(data));
      return data;
    },
    bookings(session) {
      return db
        .prepare("SELECT * FROM bookings WHERE session=? ORDER BY created DESC")
        .all(session)
        .map(({ session, key, ...b }) => b);
    },
    createBooking(session, input) {
      assert(object(input) && text(input.key, 8, 100), "INVALID_REQUEST");
      const duplicate = db
        .prepare("SELECT * FROM bookings WHERE session=? AND key=?")
        .get(session, input.key);
      if (duplicate) {
        assert(
          duplicate.item === input.item &&
            duplicate.start === input.start &&
            duplicate.end === input.end &&
            duplicate.people === input.people,
          "IDEMPOTENCY_CONFLICT",
          409,
        );
        const { key, session: _, ...data } = duplicate;
        return data;
      }
      const item = catalog.find((p) => p.id === input.item && p.bookable);
      assert(
        item &&
          date(input.start) &&
          date(input.end) &&
          input.start >= today() &&
          input.end > input.start &&
          int(input.people, 1, item.capacity),
        "INVALID_BOOKING",
      );
      const nights = Math.round(
        (Date.parse(input.end) - Date.parse(input.start)) / dayMs,
      );
      assert(
        nights >= 1 &&
          nights <= 30 &&
          (item.category === "stay" || nights === 1),
        "INVALID_BOOKING",
      );
      assert(
        db
          .prepare("SELECT count(*) AS n FROM bookings WHERE session=?")
          .get(session).n < 100,
        "LIMIT_REACHED",
        429,
      );
      const booking = {
        id: randomUUID(),
        session,
        item: item.id,
        start: input.start,
        end: input.end,
        people: input.people,
        total:
          item.price * input.people * (item.category === "stay" ? nights : 1),
        status: "PENDING",
        created: now(),
        key: input.key,
      };
      db.prepare("INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?,?,?)").run(
        ...Object.values(booking),
      );
      const { session: _, key, ...result } = booking;
      return result;
    },
    bookingDecision(session, id, decision) {
      assert(
        ["CONFIRMED", "REJECTED", "CANCELLED"].includes(decision),
        "INVALID_ACTION",
      );
      return tx(() => {
        const b = db
          .prepare("SELECT * FROM bookings WHERE id=? AND session=?")
          .get(id, session);
        assert(b, "NOT_FOUND", 404);
        if (b.status === decision) return publicBooking(b);
        assert(
          (decision === "CANCELLED" &&
            ["PENDING", "CONFIRMED"].includes(b.status)) ||
            (b.status === "PENDING" && decision !== "CANCELLED"),
          "INVALID_STATE",
          409,
        );
        if (decision === "CONFIRMED") {
          const item = catalog.find((p) => p.id === b.item);
          // Per-session demo inventory keeps one visitor's presentation isolated from another's.
          for (
            let at = Date.parse(b.start);
            at < Date.parse(b.end);
            at += dayMs
          ) {
            const day = new Date(at).toISOString().slice(0, 10);
            const used = db
              .prepare(
                "SELECT coalesce(sum(people),0) AS n FROM bookings WHERE session=? AND item=? AND status='CONFIRMED' AND start<=? AND end>?",
              )
              .get(session, b.item, day, day).n;
            assert(used + b.people <= item.capacity, "NO_CAPACITY", 409);
          }
        }
        db.prepare("UPDATE bookings SET status=? WHERE id=?").run(decision, id);
        return publicBooking({ ...b, status: decision });
      });
    },
    checkins(session) {
      tick();
      return db
        .prepare(
          "SELECT data FROM checkins WHERE session=? ORDER BY rowid DESC",
        )
        .all(session)
        .map((r) => {
          const { session: _, ...data } = JSON.parse(r.data);
          return data;
        });
    },
    createCheckin(session, input) {
      tick();
      assert(
        object(input) &&
          catalog.some((p) => p.id === input.placeId) &&
          text(input.contact, 1, 80) &&
          input.consent === true,
        "INVALID_CHECKIN",
      );
      const all = db
        .prepare("SELECT data FROM checkins WHERE session=?")
        .all(session)
        .map((r) => JSON.parse(r.data));
      assert(!all.some((r) => active.includes(r.state)), "CHECKIN_EXISTS", 409);
      assert(all.length < 100, "LIMIT_REACHED", 429);
      const demo = input.accelerated === true;
      const returnAt = demo ? now() + 15000 : Date.parse(input.returnAt);
      const notifyAt = demo ? now() + 30000 : Date.parse(input.notifyAt);
      assert(
        Number.isFinite(returnAt) &&
          Number.isFinite(notifyAt) &&
          returnAt > now() &&
          notifyAt >= returnAt &&
          notifyAt <= now() + 14 * dayMs,
        "INVALID_DEADLINE",
      );
      const record = {
        id: randomUUID(),
        session,
        placeId: input.placeId,
        contact: input.contact.trim(),
        location: location(input.location),
        returnAt,
        notifyAt,
        state: "ACTIVE",
        version: 1,
        episode: 1,
        created: now(),
        updated: now(),
        accelerated: demo,
      };
      tx(() => {
        save(record);
        emit(record, "STARTED");
      });
      const { session: _, ...result } = record;
      return result;
    },
    changeCheckin(session, id, input) {
      tick();
      assert(object(input), "INVALID_REQUEST");
      return tx(() => {
        const record = getCheckin(session, id);
        assert(record.version === input.version, "VERSION_CONFLICT", 409);
        assert(active.includes(record.state), "INVALID_STATE", 409);
        if (input.action === "complete") {
          record.state = "COMPLETED";
          emit(record, "RETURNED");
        } else if (input.action === "cancel") {
          assert(record.state === "ACTIVE", "INVALID_STATE", 409);
          record.state = "CANCELLED";
          emit(record, "CANCELLED");
        } else if (input.action === "extend") {
          const returnAt = Date.parse(input.returnAt),
            notifyAt = Date.parse(input.notifyAt);
          assert(
            Number.isFinite(returnAt) &&
              Number.isFinite(notifyAt) &&
              returnAt > now() &&
              notifyAt >= returnAt &&
              notifyAt <= now() + 14 * dayMs,
            "INVALID_DEADLINE",
          );
          record.returnAt = returnAt;
          record.notifyAt = notifyAt;
          record.state = "ACTIVE";
          record.episode++;
          record.accelerated = false;
          emit(record, "EXTENDED");
        } else if (input.action === "location") {
          record.location = location(input.location);
        } else throw new AppError("INVALID_ACTION");
        record.version++;
        record.updated = now();
        save(record);
        const { session: _, ...result } = record;
        return result;
      });
    },
    notifications(session) {
      return db
        .prepare(
          "SELECT * FROM notifications WHERE session=? ORDER BY created DESC,rowid DESC LIMIT 100",
        )
        .all(session)
        .map(({ data, session: _, ...n }) => ({ ...n, ...JSON.parse(data) }));
    },
  };
}
