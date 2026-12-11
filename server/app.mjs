import { createServer } from "node:http";
import { randomBytes } from "node:crypto";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { catalog, events, exchange } from "../shared/catalog.mjs";
import { AppError } from "./store.mjs";

const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".geojson": "application/geo+json",
  ".svg": "image/svg+xml",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".txt": "text/plain; charset=utf-8",
  ".webmanifest": "application/manifest+json",
};
export function createApp(
  store,
  {
    dist = resolve("dist"),
    secureCookie = false,
    workerHealthy = () => true,
    rateLimit = 600,
  } = {},
) {
  const rate = new Map();
  function json(res, status, data) {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  }
  async function body(req) {
    const chunks = [];
    let size = 0;
    for await (const chunk of req) {
      size += chunk.length;
      chunks.push(chunk);
      if (size > 32768) throw new AppError("REQUEST_TOO_LARGE", 413);
    }
    try {
      return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
    } catch {
      throw new AppError("INVALID_JSON");
    }
  }
  return createServer(async (req, res) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "same-origin");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader(
      "Permissions-Policy",
      "geolocation=(self), camera=(), microphone=()",
    );
    try {
      const url = new URL(req.url, "http://localhost"),
        path = url.pathname;
      if (path === "/api/health" || path === "/api/live") {
        if (req.method !== "GET" && req.method !== "HEAD")
          throw new AppError("METHOD_NOT_ALLOWED", 405);
        let database = false;
        try {
          database = store.healthy();
        } catch {}
        const worker = workerHealthy();
        const ready = database && worker;
        return json(res, path === "/api/live" || ready ? 200 : 503, {
          ok: path === "/api/live" || ready,
          database,
          worker,
          mode: "demo",
          version: "0.2.0",
        });
      }
      if (path.startsWith("/api/")) {
        const ip = req.socket.remoteAddress || "unknown",
          at = Date.now();
        if (rate.size > 5000)
          for (const [k, v] of rate) if (at - v.start > 60000) rate.delete(k);
        const bucket = rate.get(ip) || { start: at, n: 0 };
        if (at - bucket.start > 60000) {
          bucket.start = at;
          bucket.n = 0;
        }
        bucket.n++;
        rate.set(ip, bucket);
        if (bucket.n > rateLimit) {
          res.setHeader("Retry-After", "60");
          throw new AppError("RATE_LIMIT", 429);
        }
        if (!["GET", "POST", "PUT", "PATCH"].includes(req.method))
          throw new AppError("METHOD_NOT_ALLOWED", 405);
        if (req.method !== "GET") {
          if (
            req.headers["x-jolgo-client"] !== "web" ||
            !req.headers["content-type"]?.startsWith("application/json")
          )
            throw new AppError("FORBIDDEN", 403);
          if (req.headers.origin) {
            let origin;
            try {
              origin = new URL(req.headers.origin);
            } catch {
              throw new AppError("FORBIDDEN", 403);
            }
            if (
              !["http:", "https:"].includes(origin.protocol) ||
              origin.host !== req.headers.host
            )
              throw new AppError("FORBIDDEN", 403);
          }
        }
        if (path === "/api/catalog" && req.method === "GET")
          return json(res, 200, { catalog, events, exchange, mode: "demo" });
        const cookies = (req.headers.cookie || "")
          .split(";")
          .map((c) => c.trim().split("="));
        let session = cookies.find(([k]) => k === "jolgo_session")?.[1];
        if (
          !session ||
          !/^[a-f0-9]{64}$/.test(session) ||
          !store.hasSession(session)
        ) {
          if (path !== "/api/session" || req.method !== "GET")
            throw new AppError("SESSION_REQUIRED", 401);
          session = randomBytes(32).toString("hex");
          store.createSession(session);
          res.setHeader(
            "Set-Cookie",
            `jolgo_session=${session}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${secureCookie ? "; Secure" : ""}`,
          );
        }
        if (path === "/api/session" && req.method === "GET")
          return json(res, 200, {
            mode: "demo",
            plan: store.getPlan(session),
            bookings: store.bookings(session),
            checkins: store.checkins(session),
            notifications: store.notifications(session),
            serverTime: Date.now(),
          });
        if (path === "/api/plan" && req.method === "PUT")
          return json(res, 200, store.savePlan(session, await body(req)));
        if (path === "/api/bookings" && req.method === "POST")
          return json(res, 201, store.createBooking(session, await body(req)));
        if (path === "/api/checkins" && req.method === "POST")
          return json(res, 201, store.createCheckin(session, await body(req)));
        const checkin = path.match(/^\/api\/checkins\/([a-z0-9-]+)$/);
        if (checkin && req.method === "PATCH")
          return json(
            res,
            200,
            store.changeCheckin(session, checkin[1], await body(req)),
          );
        const booking = path.match(/^\/api\/bookings\/([a-z0-9-]+)$/);
        if (booking && req.method === "PATCH")
          return json(
            res,
            200,
            store.bookingDecision(
              session,
              booking[1],
              (await body(req))?.status,
            ),
          );
        throw new AppError("NOT_FOUND", 404);
      }
      if (req.method !== "GET" && req.method !== "HEAD")
        throw new AppError("METHOD_NOT_ALLOWED", 405);
      let decoded;
      try {
        decoded = decodeURIComponent(path);
      } catch {
        throw new AppError("INVALID_URL");
      }
      if (decoded.split("/").some((part) => part.startsWith(".")))
        throw new AppError("NOT_FOUND", 404);
      let target = resolve(dist, "." + decoded);
      if (!target.startsWith(dist + sep) && target !== dist)
        throw new AppError("NOT_FOUND", 404);
      let found = await stat(target).catch(() => null);
      if (found?.isDirectory()) {
        target = resolve(target, "index.html");
        found = await stat(target).catch(() => null);
      }
      if (!found?.isFile()) {
        if (extname(path)) throw new AppError("NOT_FOUND", 404);
        target = resolve(dist, "index.html");
        found = await stat(target).catch(() => null);
      }
      if (!found?.isFile()) {
        res.writeHead(503, { "Content-Type": "text/plain; charset=utf-8" });
        return res.end(
          "JolGo: run npm run build first, or open http://localhost:5173 in development.",
        );
      }
      res.setHeader(
        "Content-Type",
        mime[extname(target)] || "application/octet-stream",
      );
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'",
      );
      res.setHeader(
        "Cache-Control",
        target.includes(sep + "assets" + sep)
          ? "public, max-age=31536000, immutable"
          : "no-cache",
      );
      res.setHeader("Content-Length", found.size);
      res.writeHead(200);
      res.end(req.method === "HEAD" ? undefined : await readFile(target));
    } catch (error) {
      if (res.headersSent) {
        res.end();
        return;
      }
      const known = error instanceof AppError;
      if (!known) console.error("Request failed:", error.message);
      json(res, known ? error.status : 500, {
        error: known ? error.code : "SERVER_ERROR",
      });
    }
  });
}
