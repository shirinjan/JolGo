import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { once } from "node:events";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const cwd = fileURLToPath(new URL("..", import.meta.url));
const probe = createServer();
probe.listen(0, "127.0.0.1");
await once(probe, "listening");
const port = probe.address().port;
await new Promise((r) => probe.close(r));
const project = "jolgo-test-" + process.pid + "-" + Date.now();
const environment = {
  ...process.env,
  PORT: String(port),
  BIND_ADDRESS: "127.0.0.1",
  COOKIE_SECURE: "false",
};
function compose(...args) {
  return execFileSync("docker", ["compose", "-p", project, ...args], {
    cwd,
    env: environment,
    encoding: "utf8",
    timeout: 120000,
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
}
const backupDir = mkdtempSync(join(tmpdir(), 'jolgo-docker-backup-'));
const backupFile = join(backupDir, 'copy.sqlite');
const ops = (action) => execFileSync(process.execPath, ['scripts/ops.mjs', action, backupFile], { cwd, env: {...environment, COMPOSE_PROJECT_NAME: project}, encoding: 'utf8', stdio: ['ignore','pipe','pipe'], timeout:120000 });
const base = "http://127.0.0.1:" + port;
let cookie = "";
const passed = [];
const started = Date.now();
function check(name) {
  passed.push(name);
  console.log("PASS " + name);
}
async function request(path, method = "GET", body) {
  const res = await fetch(base + path, {
    method,
    signal: AbortSignal.timeout(5000),
    headers: {
      cookie,
      ...(body
        ? { "Content-Type": "application/json", "X-JolGo-Client": "web" }
        : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  assert.ok(res.ok, `${path}: ${res.status}`);
  if (res.headers.has("set-cookie"))
    cookie = res.headers.get("set-cookie").split(";")[0];
  return res.json();
}
try {
  compose("up", "-d", "--wait", "--wait-timeout", "60");
  const health = await request("/api/health");
  assert.equal(health.database, true);
  assert.equal(health.worker, true);
  check("healthy startup");
  const id = compose("ps", "-q", "app");
  const inspect = JSON.parse(
    execFileSync("docker", ["inspect", id], { encoding: "utf8" }),
  )[0];
  assert.equal(inspect.Config.User, "node");
  assert.equal(inspect.HostConfig.ReadonlyRootfs, true);
  assert.ok(inspect.HostConfig.CapDrop.includes("ALL"));
  assert.ok(inspect.HostConfig.Memory > 0);
  check("non-root, read-only root, dropped capabilities, memory limit");
  await request("/api/session");
  const plan = {
    days: 3,
    people: 2,
    startDate: "2099-07-01",
    transport: 6000,
    items: [{ id: "one", day: 1, placeId: "burana" }],
  };
  await request("/api/plan", "PUT", plan);
  const booking = await request("/api/bookings", "POST", {
    item: "yurt-songkol",
    start: "2099-07-01",
    end: "2099-07-02",
    people: 2,
    key: "docker-smoke-booking",
  });
  await request("/api/bookings/" + booking.id, "PATCH", {
    status: "CONFIRMED",
  });
  const c = await request("/api/checkins", "POST", {
    placeId: "ala-archa",
    contact: "Test contact",
    consent: true,
    accelerated: true,
    location: { lat: 42.55, lng: 74.48, accuracy: 20, timestamp: Date.now() },
  });
  check("plan, booking and check-in API");
  compose("kill", "-s", "SIGKILL", "app");
  compose("up", "-d", "--wait", "--wait-timeout", "60");
  let state = await request("/api/session");
  assert.deepEqual(state.plan, plan);
  assert.equal(state.bookings[0].status, "CONFIRMED");
  assert.equal(state.checkins[0].id, c.id);
  check("SIGKILL recovery and durable data");
  while (Date.now() < c.notifyAt + 500)
    await new Promise((r) =>
      setTimeout(r, Math.min(1000, c.notifyAt + 500 - Date.now())),
    );
  // Observe the worker directly in SQLite BEFORE any GET /session can advance it.
  const workerState = JSON.parse(
    compose(
      "exec",
      "-T",
      "app",
      "node",
      "--input-type=module",
      "-e",
      "import{DatabaseSync}from'node:sqlite';const db=new DatabaseSync('/app/data/jolgo.sqlite',{readOnly:true});console.log(JSON.stringify(db.prepare(\"SELECT json_extract(data,'$.state') AS state FROM checkins\").all()));db.close()",
    ),
  );
  assert.equal(workerState[0].state, "OVERDUE");
  check("deadline worker runs without browser or session polling");
  state = await request("/api/session");
  assert.equal(
    state.notifications.filter((n) => n.kind === "OVERDUE").length,
    1,
  );
  assert.equal(
    state.notifications.find((n) => n.kind === "OVERDUE").status,
    "SIMULATED",
  );
  compose("up", "-d", "--force-recreate", "--wait", "--wait-timeout", "60");
  state = await request("/api/session");
  assert.equal(
    state.notifications.filter((n) => n.kind === "OVERDUE").length,
    1,
  );
  check("container replacement retains data and does not duplicate alert");
  ops('backup');
  assert.throws(() => ops('restore'), error => String(error.stderr).includes('Stop the app first'));
  check('restore refuses a running service');
  await request('/api/plan', 'PUT', {...plan, people:3});
  compose('stop','app');
  ops('restore');
  compose("up", "-d", "--wait", "--wait-timeout", "60");
  state = await request("/api/session");
  assert.deepEqual(state.plan, plan);
  assert.equal(state.bookings[0].status, "CONFIRMED");
  assert.equal(
    state.notifications.filter((n) => n.kind === "OVERDUE").length,
    1,
  );
  check("portable backup export and streamed restore through ops command");
  const replies = await Promise.all(
    Array.from({ length: 25 }, () =>
      fetch(base + "/api/catalog").then((r) => r.status),
    ),
  );
  assert.ok(replies.every((s) => s === 200));
  check("25 parallel catalog requests");
  compose("stop", "app");
  const stopped = JSON.parse(
    execFileSync("docker", ["inspect", compose("ps", "-aq", "app")], {
      encoding: "utf8",
    }),
  )[0];
  assert.equal(stopped.State.ExitCode, 0);
  check("SIGTERM graceful shutdown");
  const result = {
    passed: passed.length,
    checks: passed,
    durationSeconds: Math.round((Date.now() - started) / 1000),
    version: health.version,
    nodeImage:
      "node:24-alpine@sha256:0b019592717d952c939500c73f855a8441f7b6d0b9ad4b4cdcaf086c7de477c4",
  };
  if (process.env.TEST_REPORT)
    writeFileSync(
      process.env.TEST_REPORT,
      JSON.stringify(result, null, 2) + "\n",
    );
  console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error.message);
  if (error.stderr) console.error(String(error.stderr));
  try {
    console.error(compose("logs", "--tail", "70", "app"));
  } catch {}
  process.exitCode = 1;
} finally {
  try { compose("down", "--volumes", "--remove-orphans"); } finally { rmSync(backupDir,{recursive:true,force:true}); }
}
