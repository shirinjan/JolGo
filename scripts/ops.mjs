import { execFileSync } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdirSync, existsSync, chmodSync, readFileSync } from "node:fs";
const cwd = fileURLToPath(new URL("..", import.meta.url));
const [action, file] = process.argv.slice(2);
const compose = (...args) =>
  execFileSync("docker", ["compose", ...args], {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  }).trim();
try {
  if (action === "backup") {
    const name =
      "jolgo-" + new Date().toISOString().replace(/[:.]/g, "-") + ".sqlite";
    const destination = resolve(file || resolve(cwd, "backups", name));
    if (existsSync(destination))
      throw new Error("Destination exists; choose another filename");
    mkdirSync(dirname(destination), { recursive: true, mode: 0o700 });
    const internal = "/app/data/backups/" + name;
    compose(
      "exec",
      "-T",
      "app",
      "node",
      "scripts/database.mjs",
      "backup",
      internal,
    );
    compose("cp", "app:" + internal, destination);
    chmodSync(destination, 0o600);
    console.log(destination);
  } else if (action === "restore" && file) {
    if (compose("ps", "--status", "running", "-q", "app"))
      throw new Error("Stop the app first: docker compose stop app");
    const source = resolve(file);
    if (!existsSync(source)) throw new Error("Backup file does not exist");
    console.log(
      execFileSync(
        "docker",
        [
          "compose",
          "run",
          "--rm",
          "--no-deps",
          "-T",
          "app",
          "node",
          "scripts/database.mjs",
          "restore-stdin",
          "--replace-existing",
        ],
        { cwd, input: readFileSync(source), encoding: "utf8", timeout: 120000 },
      ).trim(),
    );
    console.log("Restore finished. Start the app: docker compose up -d --wait");
  } else
    throw new Error(
      "Usage: node scripts/ops.mjs backup [file] | restore <file>",
    );
} catch (error) {
  console.error(error.message);
  if (error.stderr) console.error(String(error.stderr));
  process.exitCode = 1;
}
