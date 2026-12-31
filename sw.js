const V = 'shell-c79edbf296';
const FILES = ["app.css", "app.js", "art/c_bread.webp", "art/c_can.webp", "art/c_dessert.webp", "art/c_drink.webp", "art/c_egg.webp", "art/c_fast.webp", "art/c_fruit.webp", "art/c_meat.webp", "art/c_noodles.webp", "art/c_pasta.webp", "art/c_pizza.webp", "art/c_rest.webp", "art/c_rice.webp", "art/c_sauce.webp", "art/c_seafood.webp", "art/c_snack.webp", "art/c_soup.webp", "art/c_sweet.webp", "art/c_veg.webp", "art/c_water.webp", "art/icon-180.png", "art/icon-192.png", "art/icon-512.png", "art/leaf.webp", "art/plate.webp", "art/spin.webp", "data/brands.txt", "data/foods.bin", "data/foods.json", "data/portion.bin", "index.html", "labels.js", "lib/gabarito.woff2", "lib/ort-wasm-simd-threaded.wasm", "lib/ort.wasm.bundle.min.mjs", "lib/zxing-share.js", "lib/zxing.js", "lib/zxing_reader.wasm", "manifest.webmanifest", "read.js", "worker.js"];
self.addEventListener('install', e => e.waitUntil((async () => { const c = await caches.open(V); await Promise.all(FILES.map(async f => { const r = await fetch(f, { cache: 'reload' }); if (!r.ok) throw new Error(f); await c.put(f, r); })); })()));
self.addEventListener('activate', e => e.waitUntil((async () => { for (const k of await caches.keys()) if (k.startsWith('shell-') && k !== V) await caches.delete(k); await self.clients.claim(); })()));
self.addEventListener('message', e => { if (e.data === 'go') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const base = new URL('./', location).pathname; let p = u.pathname.startsWith(base) ? u.pathname.slice(base.length) : null;
  if (p === null || p.startsWith('model/')) return;
  if (p === '' ) p = 'index.html';
  e.respondWith((async () => { const c = await caches.open(V); return (await c.match(p)) || fetch(e.request); })());
});
