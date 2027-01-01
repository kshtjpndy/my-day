"use strict";
/* Keeps the whole app on the device, so that it opens without a connection. tools/phone.js fills in the version and the fingerprint of every file.
   A new version is taken only when every file has arrived and has the right fingerprint. Until then the old one goes on working. It never sees or keeps notes.
   The version before stays as well: a page that was opened from it still finds its own files, also when the new one takes over in that very moment. */
const VERSION = "874f5254dbcf", FILES = {"all.js":"9510ea0a143cc0da3f88f8f91ece4d0c815e2929f3d5216e603870ccd1140d58","all.css":"02ed7118a0972a208647e0780dda30b463161d94b9781da3ea387f264622a2ee","vendor/LICENSE-ocr.txt":"2035efff9b8e54eb7df19a93ed8f6565313d6f87c6d6b186c1c17cb299b0bf2a","vendor/LICENSE-openxmlsdk.txt":"cfc21f5e8bd655ae997eec916138b707b1d290b83272c02a95c9f821b8c87310","vendor/LICENSE-phosphor.txt":"ddbe6082ec3cf979db47e5af549d2849c5d6182b3e005ef91ce1dbb9eb122f11","vendor/LICENSE-pptxgen.txt":"da379c1427b5edcd6897abd710468a8f53abc5a5165653a926f3022f2a858bd7","vendor/LICENSE.txt":"0d542e0c8804e39aa7f37eb00da5a762149dc682d7829451287e11b938e94594","vendor/ocr-core.js":"c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38","vendor/ocr-words.js":"bb273b67c4d294551a2f227dbd0bb160de4c196de57aab5f4194c6ed40f03217","vendor/ocr-worker.min.js":"7c7f228bcbe29804432155cf4093367c12ef632703872e1394508a0c0200544d","vendor/ocr.min.js":"6795ee3bde03681e64fa4ddd747c4d9acb388bb9f5e35870fe71dd22feaa1ea1","vendor/pdf6.min.js":"522ad2c83bc8a0010e7f0cc60d0892b77c8d2bf2c9702dc12288311d94270f42","vendor/pdf6.worker.min.js":"b4c8353ded0d88d2e2009574a29eb4e0c3ff7e942ecdf51ef5f71566a9667f31","vendor/pptxgen.min.js":"f5a38b9844f8f0e1595019c3d1f360ff222f898d4b8dd43906bd43e94ad0c81b","vendor/smartart.js":"ffea92dc85eefc6be294c62037b5cf9b1815fe2084c54a1036a7ec377c60e986","manifest.webmanifest":"02a6223ead7ce6accea42418f7d552f9d7fcaef777877749ead482f524f040a2","icon-180.png":"82d6fbe0c130587b87276ef4ab77f60c42162d91a78c5baee4cbaa08d36f46cc","icon-192.png":"f770a876db525e75b6f646165c425311548136e4cefae0c9d60b183420435e52","icon-512.png":"2d9b7fe0e9e468bd9a27d4695837a64d0f5990e6ea887e42af44a8ad390e7a79","index.html":"0fe0a0189fafce64ab5a8548d44c8d7475333bfa1cea5060b8bb485106a15663"}, HERE = "my-day-app:";
/* The other versions on this device, the last one used first. Each one notes when it took over, because after going back to an earlier version the order in which they came says nothing. */
const others = async () => { const all = []; for (const name of await caches.keys()) if (name.startsWith(HERE) && name !== HERE + VERSION) { const at = await caches.match("taken-over", { cacheName: name }); all.unshift([name, at ? Number(await at.text()) : 0]); } return all.sort((a, b) => b[1] - a[1]).map((x) => x[0]); };
const print = async (body) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", body))].map((x) => x.toString(16).padStart(2, "0")).join("");
addEventListener("install", (event) => event.waitUntil((async () => {
  const place = await caches.open(HERE + VERSION), old = await caches.keys(), todo = Object.entries(FILES);
  const take = async () => { for (let one = todo.pop(); one; one = todo.pop()) { const [file, want] = one; let answer = null;
    for (const name of old) { const had = await caches.match(file, { cacheName: name }); if (had && await print(await had.clone().arrayBuffer()) === want) { answer = had; break; } }
    if (!answer) { answer = await fetch(`${file}?v=${VERSION}`, { cache: "no-store" }); if (!answer.ok || await print(await answer.clone().arrayBuffer()) !== want) throw new Error(`${file} isn't complete`); }
    await place.put(file, new Response(await answer.arrayBuffer(), { headers: { "content-type": answer.headers.get("content-type") || "application/octet-stream" } })); } };
  try { await Promise.all(Array.from({ length: 6 }, take)); } catch (error) { await caches.delete(HERE + VERSION); throw error; }
  await skipWaiting(); /* now, while the page stands still. Later could be the very moment in which a page is opened, and then a browser may leave this file out */
})()));
addEventListener("activate", (event) => event.waitUntil((async () => { await (await caches.open(HERE + VERSION)).put("taken-over", new Response(String(Date.now()))); for (const name of (await others()).slice(1)) await caches.delete(name); await clients.claim(); })()));
addEventListener("message", (event) => { if (event.data === "go") skipWaiting(); });
addEventListener("fetch", (event) => {
  const url = new URL(event.request.url), root = new URL("./", location.href); if (event.request.method !== "GET" || !url.href.startsWith(root.href)) return;
  const file = event.request.mode === "navigate" ? "index.html" : url.pathname.slice(root.pathname.length) || "index.html", print1 = url.searchParams.get("v"), own = Object.hasOwn(FILES, file), mine = own && (!print1 || FILES[file].startsWith(print1));
  event.respondWith((async () => {
    const from = (name) => caches.match(file, { cacheName: name }), /* never caches.open here: it would bring back one that is just being cleared away */ before = async () => { for (const name of await others()) { const had = await from(name); if (had) return had; } };
    return (mine && await from(HERE + VERSION)) || (await before()) || (own && await from(HERE + VERSION)) || fetch(event.request);
  })());
});
