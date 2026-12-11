import { mkdirSync, accessSync, constants } from "node:fs";
import { resolve } from "node:path";
import { createStore } from "./store.mjs";
import { createApp } from "./app.mjs";
import { readConfig } from "./config.mjs";
import { createWorker } from "./worker.mjs";
try {
  process.loadEnvFile(".env");
} catch (error) {
  if (error.code !== "ENOENT") throw error;
}
const config = readConfig();
process.umask(0o077);
mkdirSync(config.dataDir, { recursive: true });
accessSync(config.dataDir, constants.W_OK);
if (process.env.NODE_ENV === "production")
  accessSync(resolve(config.dist, "index.html"));
const store = createStore(resolve(config.dataDir, "jolgo.sqlite"));
const worker = createWorker(store);
const app = createApp(store, { ...config, workerHealthy: worker.healthy });
app.requestTimeout = 15000;
app.headersTimeout = 10000;
app.keepAliveTimeout = 5000;
app.maxRequestsPerSocket = 1000;
app.listen(config.port, config.host, () =>
  console.log(
    JSON.stringify({
      event: "listening",
      port: config.port,
      mode: "demo",
      version: "0.2.0",
    }),
  ),
);
app.on("error", (error) => {
  console.error("HTTP server:", error.message);
  worker.stop();
  store.close();
  process.exit(1);
});
let stopping = false;
function stop(signal) {
  if (stopping) return;
  stopping = true;
  worker.stop();
  console.log(JSON.stringify({ event: "shutdown", signal }));
  const deadline = setTimeout(() => {
    app.closeAllConnections();
    process.exit(1);
  }, 10000).unref();
  app.close(() => {
    clearTimeout(deadline);
    store.close();
    process.exit(0);
  });
  app.closeIdleConnections();
}
process.once("SIGINT", () => stop("SIGINT"));
process.once("SIGTERM", () => stop("SIGTERM"));
