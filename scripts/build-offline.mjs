import { readdir, readFile, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
async function walk(path) {
  const all = [];
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const next = join(path, entry.name);
    if (entry.isDirectory()) all.push(...(await walk(next)));
    else all.push(next);
  }
  return all;
}
const paths = (await walk("dist"))
  .filter(
    (path) =>
      !["sw.js", "offline-manifest.json"].some((suffix) =>
        path.endsWith(suffix),
      ),
  )
  .sort();
const digest = createHash("sha256");
let bytes = 0;
const hashes = {};
for (const path of paths) {
  const data = await readFile(path);
  bytes += data.length;
  hashes["/" + path.slice(5)] = createHash("sha256").update(data).digest("hex");
  digest.update(data);
}
const version = digest.digest("hex").slice(0, 14);
const files = paths.map((path) => "/" + path.slice(5));
await writeFile(
  "dist/offline-manifest.json",
  JSON.stringify({ version, bytes, files, hashes }),
);
await writeFile(
  "dist/sw.js",
  `
const SHELL='jolgo-shell-${version}';
const CORE=['/','/index.html','/icon.svg','/manifest.webmanifest','/offline-manifest.json',...${JSON.stringify(files.filter((p) => p.startsWith("/assets/") || p === "/fonts.css"))}];
self.addEventListener('install',event=>event.waitUntil(caches.open(SHELL).then(cache=>cache.addAll(CORE)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(Promise.all([caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('jolgo-shell-')&&k!==SHELL).map(k=>caches.delete(k)))),self.clients.claim()])));
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
  if(event.request.mode==='navigate'){
    event.respondWith(fetch(event.request).catch(async()=>{const shell=await caches.open(SHELL);return await shell.match('/index.html')||new Response('Open JolGo online once to save the app.',{status:503});}));return;
  }
  event.respondWith(fetch(event.request).catch(async()=>{const meta=await caches.open('jolgo-offline-meta');const pointer=await meta.match('/__offline_ready__');if(pointer){const {cacheName}=await pointer.json();const region=await caches.open(cacheName);const local=await region.match(event.request);if(local)return local;}const shell=await caches.open(SHELL);return await shell.match(event.request)||new Response('',{status:503});}));
});
`,
);
console.log(
  `Offline manifest: ${files.length} files, ${(bytes / 1024 / 1024).toFixed(2)} MB, ${version}`,
);
