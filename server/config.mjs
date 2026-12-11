import { resolve } from "node:path";
export function readConfig(env = process.env) {
  const port = Number(env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be an integer from 1 to 65535");
  if (env.COOKIE_SECURE && !["true", "false"].includes(env.COOKIE_SECURE))
    throw new Error("COOKIE_SECURE must be true or false");
  return {
    port,
    host: env.HOST || "127.0.0.1",
    dataDir: resolve(env.DATA_DIR || "data"),
    dist: resolve(env.DIST_DIR || "dist"),
    secureCookie: env.COOKIE_SECURE === "true",
  };
}
