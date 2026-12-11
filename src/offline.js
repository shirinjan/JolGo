const POINTER = "jolgo-offline-meta";
const MARKER = "/__offline_ready__";
export async function offlineStatus() {
  if (!("caches" in globalThis)) return false;
  const marker = await (await caches.open(POINTER)).match(MARKER);
  if (!marker) return false;
  const { cacheName, manifest } = await marker.json();
  const current = await fetch("/offline-manifest.json")
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (current && current.version !== manifest.version) return false;
  const cache = await caches.open(cacheName);
  return (
    await Promise.all(manifest.files.map((path) => cache.match(path)))
  ).every(Boolean);
}
export async function saveOffline() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext)
    throw new Error("OFFLINE_UNAVAILABLE");
  await navigator.serviceWorker.register("/sw.js");
  await navigator.serviceWorker.ready;
  const response = await fetch("/offline-manifest.json", { cache: "no-store" });
  if (!response.ok) throw new Error("manifest");
  const manifest = await response.json();
  if (
    !Array.isArray(manifest.files) ||
    !manifest.files.length ||
    !manifest.hashes
  )
    throw new Error("manifest");
  const cacheName =
    "jolgo-region-" + manifest.version + "-" + crypto.randomUUID();
  const staging = await caches.open(cacheName);
  try {
    for (const path of manifest.files) {
      if (!path.startsWith("/") || path.startsWith("//"))
        throw new Error("manifest");
      const file = await fetch(path, { cache: "no-store" });
      if (!file.ok) throw new Error("incomplete");
      const hash = Array.from(
        new Uint8Array(
          await crypto.subtle.digest(
            "SHA-256",
            await file.clone().arrayBuffer(),
          ),
        ),
        (byte) => byte.toString(16).padStart(2, "0"),
      ).join("");
      if (hash !== manifest.hashes[path]) throw new Error("integrity");
      await staging.put(path, file);
    }
    // Switch one pointer only after every byte was verified. A failed download preserves the old pack.
    await (
      await caches.open(POINTER)
    ).put(MARKER, new Response(JSON.stringify({ cacheName, manifest })));
  } catch (error) {
    await caches.delete(cacheName);
    throw error;
  }
  for (const name of await caches.keys())
    if (name.startsWith("jolgo-region-") && name !== cacheName)
      await caches.delete(name);
  return true;
}
export async function removeOffline() {
  await caches.delete(POINTER);
  for (const name of await caches.keys())
    if (name.startsWith("jolgo-region-")) await caches.delete(name);
}
