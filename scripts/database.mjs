import { DatabaseSync, backup } from "node:sqlite";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";

export function verifyDatabase(path) {
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    if (db.prepare("PRAGMA integrity_check").all()[0].integrity_check !== "ok")
      throw new Error("Database integrity check failed");
    if (db.prepare("PRAGMA foreign_key_check").all().length)
      throw new Error("Database foreign key check failed");
    const version = db.prepare("PRAGMA user_version").all()[0].user_version;
    if (version > 1) throw new Error("Unsupported database schema: " + version);
    for (const table of [
      "sessions",
      "plans",
      "checkins",
      "bookings",
      "notifications",
    ])
      db.prepare(`SELECT 1 FROM ${table} LIMIT 1`).all();
    return version;
  } finally {
    db.close();
  }
}
export async function backupDatabase(source, destination) {
  source = resolve(source);
  destination = resolve(destination);
  if (source === destination || (await stat(destination).catch(() => null)))
    throw new Error("Backup destination already exists");
  verifyDatabase(source);
  await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
  const temporary = destination + "." + randomUUID() + ".tmp";
  const db = new DatabaseSync(source, { readOnly: true });
  try {
    await backup(db, temporary);
    verifyDatabase(temporary);
    await rename(temporary, destination);
  } finally {
    db.close();
    await rm(temporary, { force: true });
  }
  return destination;
}
export async function restoreDatabase(
  source,
  destination,
  { replace = false } = {},
) {
  source = resolve(source);
  destination = resolve(destination);
  if (source === destination)
    throw new Error("Source and destination must differ");
  verifyDatabase(source);
  const exists = await stat(destination).catch(() => null);
  if (exists && !replace)
    throw new Error("Database exists; stop the app and use --replace-existing");
  // Caller must stop the app first. Restore operates on a single stopped SQLite volume.
  let previous = null;
  if (exists)
    previous = await backupDatabase(
      destination,
      destination + ".before-restore-" + randomUUID(),
    );
  const temporary = destination + "." + randomUUID() + ".restore";
  try {
    await backupDatabase(source, temporary);
    await rm(destination + "-wal", { force: true });
    await rm(destination + "-shm", { force: true });
    await rename(temporary, destination);
  } finally {
    await rm(temporary, { force: true });
  }
  return { destination, previous };
}
export async function restoreStream(stream, destination, options = {}) {
  await mkdir(dirname(destination), { recursive: true, mode: 0o700 });
  const incoming = destination + "." + randomUUID() + ".incoming";
  try {
    await pipeline(
      stream,
      async function* (source) {
        let size = 0;
        for await (const chunk of source) {
          size += chunk.length;
          if (size > 64 * 1024 * 1024)
            throw new Error("Restore input exceeds 64 MiB");
          yield chunk;
        }
      },
      createWriteStream(incoming, { flags: "wx", mode: 0o600 }),
    );
    return await restoreDatabase(incoming, destination, options);
  } finally {
    for (const suffix of ["", "-wal", "-shm"])
      await rm(incoming + suffix, { force: true });
  }
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  process.umask(0o077);
  const database = resolve(process.env.DATA_DIR || "data", "jolgo.sqlite");
  const [command, path, flag] = process.argv.slice(2);
  try {
    if (command === "backup")
      console.log(
        JSON.stringify({
          backup: await backupDatabase(
            database,
            path ||
              resolve(dirname(database), "backups", Date.now() + ".sqlite"),
          ),
        }),
      );
    else if (command === "restore-stdin")
      console.log(
        JSON.stringify(
          await restoreStream(process.stdin, database, {
            replace: path === "--replace-existing",
          }),
        ),
      );
    else if (command === "restore" && path)
      console.log(
        JSON.stringify(
          await restoreDatabase(path, database, {
            replace: flag === "--replace-existing",
          }),
        ),
      );
    else
      throw new Error(
        "Usage: node scripts/database.mjs backup [path] | restore <path> [--replace-existing] (app must be stopped)",
      );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
