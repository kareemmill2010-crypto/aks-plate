// AK's Plate: a photo calorie log. Everything stays on this phone except barcode numbers, which are looked up on Open Food Facts.
import { parseBrands, parseLabel, asFood, zeroName, SUGARY, DRINK } from './labels.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n0 = x => Math.round(x).toLocaleString('en'), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const ic = id => `<svg><use href="#i-${id}"/></svg>`;
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const dayKey = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const keyDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (k, n) => { const d = keyDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
const timeOf = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const ART = { rice: 'rice', noodles: 'noodles', bread: 'bread', meat: 'meat', seafood: 'seafood', egg: 'egg', veg: 'veg', soup: 'soup', snack: 'snack', fastfood: 'fast', pasta: 'pasta', breakfast: 'egg', dairy: 'sauce', dessert: 'dessert', fruit: 'fruit', drink: 'drink', sauce: 'sauce', pack: 'snack', rest: 'rest' };
const SWEET = /^(chewing gum|mints|gummies|candy|lollipop|marshmallows|m&m's|chocolate|dark chocolate|snickers|kitkat|twix)$/i, CAN = /^(cola|soft drink|diet soft drink|energy drink|sports drink|packet drink|beer)$/i, art = c => c?.n && /pizza/i.test(c.n) ? 'art/c_pizza.webp' : c?.cat === 'drink' && (/water/i.test(c.n) && !/coconut|soda/i.test(c.n)) ? 'art/c_water.webp' : c?.cat === 'drink' && (c.lab || CAN.test(c.n)) ? 'art/c_can.webp' : c?.lab && c.cat === 'dessert' ? 'art/c_sweet.webp' : c?.n && SWEET.test(c.n) ? 'art/c_sweet.webp' : `art/c_${ART[c?.cat || c] || 'rice'}.webp`;

/* ---------- storage ---------- */
let db;
const open = () => new Promise((res, rej) => { const r = indexedDB.open('aks-plate', 1); r.onupgradeneeded = () => { const d = r.result; const m = d.createObjectStore('meals', { keyPath: 'id' }); m.createIndex('day', 'day'); d.createObjectStore('mem', { keyPath: 'id' }); d.createObjectStore('own', { keyPath: 'id' }); d.createObjectStore('kv'); }; r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const tx = (st, mode, fn) => new Promise((res, rej) => { const t = db.transaction(st, mode), q = fn(t.objectStore(st)); t.oncomplete = () => res(q && q.result); t.onerror = t.onabort = () => rej(t.error); });
const all = st => tx(st, 'readonly', s => s.getAll()), put = (st, v, k) => tx(st, 'readwrite', s => k === undefined ? s.put(v) : s.put(v, k)), del = (st, k) => tx(st, 'readwrite', s => s.delete(k)), kv = k => tx('kv', 'readonly', s => s.get(k));

/* ---------- foods ---------- */
let PACK = new Set(), NONE = [], F = [], BY = {}, OWN = [], MEALS = [], MEM = [], USE = {}, BR = null, LABF = [];
const SODA = new Set(['Cola', 'Soft drink', 'Energy drink', 'Sports drink']);
function readBrands(t) { BR = parseBrands(t); const seen = new Set(); for (const r of BR.brands) for (const z of SUGARY.has(r.kind) ? [0, 1] : [0]) { const f = asFood({ ...r, n: z ? zeroName(r.n) : r.n, kcal: z ? 1 : r.kcal, zero: !!z, usual: r.g, drink: DRINK.has(r.kind) }, BY); if (seen.has(f.id)) continue; seen.add(f.id); LABF.push(f); BY[f.id] ||= f; } }
function readFoods(a) { F = a.map((r, i) => ({ i, id: r[0], n: r[0], cat: r[1], u: r[2], g: r[3], c: r[4], k: r[5], p: r[6], cb: r[7], f: r[8], q: r[9], x: r[10], al: r[11], ing: r[12], w: r[13] })); PACK = new Set(F.filter(f => f.w === 0 && f.cat !== 'sauce').map(f => f.id)); F.forEach(f => { if (SODA.has(f.n)) f.q = 4; BY[f.id] = f; }); }
const addOwn = o => { OWN = OWN.filter(x => x.id !== o.id); OWN.push(o); BY[o.id] = o; };
const Q = { 1: { t: 'Sweetness', o: [['None', 0], ['Less', .5], ['Usual', 1], ['Extra', 1.4]] }, 2: { t: 'Oil', o: [['Light', .5], ['Usual', 1], ['Oily', 1.6]] }, 4: { t: 'Which one', o: [['Zero sugar', 0], ['Regular', 1]] }, 3: { t: 'Soup', o: [['Left it', .3], ['Some', .65], ['Drank it', 1]] } };
// what one item comes to: per-100 g values, corrected for the sugar, oil or soup answer
function nut(it) {
  const f = it.o || BY[it.id]; if (!f) return { k: it.k || 0, p: it.p || 0, cb: it.cb || 0, f: it.f || 0 };
  const m = it.m ?? 1, w = it.g / 100; let k = f.k, cb = f.cb, ft = f.f;
  if (f.q === 4) { k *= m || .03; cb *= m; } else if (f.q === 1) { const d = f.x * (m - 1); cb += d; k += d * 3.88; } else if (f.q) { const d = f.x * (m - 1); ft += d; k += d * 8.86; }
  return { k: Math.max(0, k * w), p: f.p * w, cb: Math.max(0, cb * w), f: Math.max(0, ft * w) };
}
const sum = its => its.reduce((a, x) => { const n = nut(x); a.k += n.k; a.p += n.p; a.cb += n.cb; a.f += n.f; return a; }, { k: 0, p: 0, cb: 0, f: 0 });
function usualG(id) { const u = USE[id]; if (!u || !u.g.length) return null; const a = u.g.slice(-5).sort((x, y) => x - y); return a[a.length >> 1]; }
const mk = (id, g) => { const f = BY[id]; return { id, g: Math.round(g || usualG(id) || f.g * f.c), m: 1 }; };
const plur = (u, n) => n === 1 || /^(tbsp|tsp)$/.test(u) ? u : /(ch|sh|s|x)$/.test(u) ? u + 'es' : u === 'half' ? 'halves' : u === 'loaf' ? 'loaves' : u + 's';
const FR = { .25: '¼', .5: '½', .75: '¾' };
function qty(it) { const f = it.o || BY[it.id]; if (!f) return { t: '', n: 1 }; const n = Math.round(it.g / f.g * 4) / 4, w = Math.floor(n), r = FR[n - w] || ''; return { n, t: n < .25 ? `${it.g} ${f.cat === 'drink' ? 'ml' : 'g'}` : `${w || ''}${r} ${plur(f.u, n > 1 ? 2 : 1)}` }; }
function rebuild() { USE = {}; for (const m of [...MEALS].sort((a, b) => a.t - b.t)) for (const x of m.items) { if (x.id === 'rest') continue; const u = USE[x.id] ||= { n: 0, g: [], t: 0 }; u.n++; u.g.push(x.g); u.t = m.t; } }

/* ---------- scanner ---------- */
let W, wid = 0; const wait = {};
function work(op, px, more) { if (!W) { W = new Worker('worker.js', { type: 'module' }); W.onmessage = e => { const w = wait[e.data.id]; delete wait[e.data.id]; if (w) e.data.err ? w[1](new Error(e.data.err)) : w[0](e.data); }; W.onerror = e => { for (const k in wait) { wait[k][1](new Error(e.message || 'The scanner stopped')); delete wait[k]; } W.terminate(); W = null; }; } return new Promise((a, b) => { const id = ++wid; wait[id] = [a, b]; W.postMessage({ id, op, px: more ? px.buffer : px, ...more }, px ? [px.buffer] : []); }); }
async function scannerReady() { try { const c = await caches.open('model-v1'), m = await c.match('model/manifest.json'); if (!m) return false; const j = await m.json(); for (const p of j.parts) if (!await c.match('model/' + p)) return false; return true; } catch { return false; } }
async function fetchScanner(tick) {
  const c = await caches.open('model-v1'), man = await (await fetch('model/manifest.json', { cache: 'no-store' })).json(); let got = 0; const old = await c.match('model/manifest.json'); if (old && (await old.json()).id !== man.id) for (const k of await c.keys()) await c.delete(k);
  for (const p of man.parts) {
    const h = await c.match('model/' + p); if (h) { got += +h.headers.get('x-len') || man.size / man.parts.length; tick(got, man.size); continue; }
    const r = await fetch('model/' + p); if (!r.ok) throw new Error('download ' + r.status);
    const rd = r.body.getReader(), bits = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; bits.push(value); n += value.length; got += value.length; tick(got, man.size); }
    await c.put('model/' + p, new Response(new Blob(bits), { headers: { 'x-len': n, 'content-type': 'application/octet-stream' } }));
  }
  await c.put('model/manifest.json', new Response(JSON.stringify(man))); try { await navigator.storage?.persist?.(); } catch { }
}
const S = 256;
async function decode(file) { // photo → square-safe canvas, max 1400 px
  const url = URL.createObjectURL(file); try { const im = new Image(); im.src = url; await im.decode(); const r = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * r); c.height = Math.round(im.naturalHeight * r); const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); return c; } finally { URL.revokeObjectURL(url); }
}
function crop(c, x, y, s) { // area-true downscale of a square crop to model input
  let src = c, sx = x, sy = y, ss = s; while (ss >= S * 2) { const h = Math.round(ss / 2), t = document.createElement('canvas'); t.width = t.height = h; const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, sx, sy, ss, ss, 0, 0, h, h); src = t; sx = sy = 0; ss = h; }
  const t = document.createElement('canvas'); t.width = t.height = S; const g = t.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(src, sx, sy, ss, ss, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data, o = new Float32Array(3 * S * S), N = S * S; for (let i = 0; i < N; i++) { o[i] = d[i * 4] / 127.5 - 1; o[i + N] = d[i * 4 + 1] / 127.5 - 1; o[i + 2 * N] = d[i * 4 + 2] / 127.5 - 1; } return o;
}
const sq = c => { const s = Math.min(c.width, c.height); return { s, x: (c.width - s) / 2, y: (c.height - s) / 2 }; };
const thumb = (c, px = 260) => { const { s, x, y } = sq(c), t = document.createElement('canvas'); t.width = t.height = px; const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, x, y, s, s, 0, 0, px, px); return t.toDataURL('image/jpeg', .82); };
function probs(s, T = 112) { let m = -9; for (const v of s) if (v > m) m = v; const p = s.map(v => Math.exp(T * (v - m))); let z = 0; for (const v of p) z += v; return p.map(v => v / z); }
const cos = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
const TUNE = { k: .6, g: .2, u: .2, lo: .3, hi: 3 };
// Reads the label. A second look (words running up the bottle, then smaller print) only when the first leaves a doubt.
async function readLabel(canvas, deep) {
  const w = canvas.width, h = canvas.height, g = canvas.getContext('2d'), go = async how => (await work('read', g.getImageData(0, 0, w, h).data, { w, h, how })).lines, doubt = r => !r || r.none || (SUGARY.has(r.kind) && !r.zero);
  let L = await go(), r = parseLabel(L, BR); for (const how of ['turn', 'fine']) { if (!deep || !doubt(r) || how === 'turn' && L.length > 9) continue; L = [...L, ...await go(how)]; r = parseLabel(L, BR); } return r;
}
const packed = f => trust(f) === 0 || /^(Potato chips|Popcorn|Crackers|Cookies|Tortilla chips|Pretzel|Nuts|Peanuts|Yogurt|Sandwich cookies|Ice cream|Bread)$/.test(f.n);
let turn = 0; async function scan(canvas, onFirst, tell = () => { }) {
  const me = ++turn, gone = () => me !== turn || !$('#over .ov'); // the photo was closed or replaced: stop working on it
  const { s, x, y } = sq(canvas), A = await work('embed', crop(canvas, x, y, s)), B = await work('embed', crop(canvas, x + s * .1, y + s * .1, s * .8));
  const sc = A.s.map((v, i) => (v + B.s[i]) / 2);
  // foods AK logs often get a small head start; a near-identical earlier photo wins outright
  F.forEach((f, i) => { const u = USE[f.id]; if (u) sc[i] += Math.min(.006, .002 * Math.log2(1 + u.n)); });
  const p = probs(sc), ord = [...p.keys()].sort((a, b) => p[b] - p[a]); const foods = ord.filter(i => i < F.length);
  let known = null; for (const m of MEM) { const c = cos(A.e, m.e); if (c > .88 && (!known || c > known.c) && m.ids.every(id => BY[id])) known = { c, ...m }; }
  const none = p.slice(F.length).reduce((a, b) => a + b, 0), nb = F.length + p.slice(F.length).reduce((b, v, i, a) => v > a[b] ? i : b, 0), what = NONE[nb - F.length], wrapper = nb - F.length === 0 && none > .3 && none <= .97, notFood = none > .5 && !wrapper, unsure = !notFood && p[foods[0]] / (1 - none + 1e-9) < .16;
  const g = A.g.map((v, i) => (v + B.g[i]) / 2);
  const out = { emb: A.e, top: notFood && p[foods[0]] < .05 ? [] : foods.slice(0, 7).map(i => F[i].id), conf: p[foods[0]], margin: p[foods[0]] + p[foods[1]] + p[foods[2]], known, notFood, wrapper, unsure, what: (notFood || wrapper) && p[nb] > .35 ? what : '', photo: { g: Math.exp(g[0]), k: Math.exp(g[1]) }, also: [] };
  if (known) { out.top = [...new Set([...known.ids, ...out.top])].slice(0, 8); out.conf = .95; }
  // Packets, bottles, cans and anything unclear: what is printed on it decides
  let looks = none; F.forEach((f, i) => { if (packed(f)) looks += p[i]; }); const plated = 1 - looks, first = looks > .3 || unsure || notFood; let lab = null;
  const product = r => { const f = asFood(r, BY); if (!BY[f.id] || Math.abs(BY[f.id].k - f.k) > 2 || r.size && BY[f.id].g !== f.g) { addOwn(f); put('own', f).catch(() => { }); } return { id: f.id, g: Math.round(f.g * f.c) }; };
  if (first && BR) { tell('Reading the label.'); try { lab = await readLabel(canvas, looks > .3); } catch (e) { console.warn(e); } }
  if (lab) {
    out.read = lab.read || '';
    if (!lab.none && (plated < .5 || lab.h > .09) && !(notFood && none > .97 && !lab.brand)) {
      const it = product(lab), P = n => p[F.findIndex(f => f.n === n)] || 0, cola = lab.kind === 'cola' && !lab.zero, diet = P('Diet soft drink') / (P('Diet soft drink') + P('Cola') + P('Soft drink') + 1e-9);
      out.label = { ...it, m: cola && diet > .35 ? 0 : 1 }; if (known && known.ids[0] !== it.id) out.known = null; out.top = [it.id, ...out.top.filter(i => i !== it.id && i !== 'Bottled water' && i !== 'Water')].slice(0, 7); out.notFood = false; out.unsure = false; out.what = wrapper ? what : ''; out.conf = lab.brand && lab.q > .8 && !(cola && diet > .3) ? .9 : .5;
    } else if (lab.none && lab.zero && !known && SODA.has(F[foods[0]].n)) { out.top = ['Diet soft drink', ...out.top.filter(i => i !== 'Diet soft drink')]; out.conf = .5; }
    else if (/^(Bottled water|Water)$/.test(F[foods[0]].n) && lab.none && lab.read) out.conf = Math.min(out.conf, .3); // words on it, none of them about water
    else if (!lab.none) out.top = [...new Set([product(lab).id, ...out.top])].slice(0, 7);
  }
  onFirst(out); if (out.notFood && !out.known || out.label) return out;
  const seen = new Set([out.top[0]]); // look closer at four corners for other foods
  for (const [qx, qy] of [[.12, .12], [.88, .12], [.12, .88], [.88, .88]]) { if (gone()) return out;
    const cs = s * .45, r = await work('embed', crop(canvas, x + (s - cs) * qx, y + (s - cs) * qy, cs)), q = probs(r.s); let b = 0; for (let i = 0; i < q.length; i++) if (q[i] > q[b]) b = i;
    if (b < F.length && trust(F[b]) && q[b] > .4 && !seen.has(F[b].id)) { seen.add(F[b].id); out.also.push({ id: F[b].id, x: (qx * (s - cs) + cs / 2) / s, y: (qy * (s - cs) + cs / 2) / s }); }
  }
  if (!first && BR && !gone()) try { const r = parseLabel((await work('read', canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data, { w: canvas.width, h: canvas.height, how: 'fine' })).lines, BR); if (r?.brand && r.q > .8 && r.drink) out.also.push({ id: product(r).id, x: .5, y: .5, no: 1 }); } catch (e) { console.warn(e); } // a can or bottle next to the plate
  return out;
}
// Amounts: mix what the photo suggests (calories, and grams times this food's calories per gram) with a usual serving.
// The whole plate shares the photo's total, so adding a second food splits it instead of piling on top.
// Foods set by hand keep their amount. The photo part never saw drinks, spreads or big bowls of soup, so it counts less there.
const trust = f => f.w ?? 0;
function fit(st) {
  st.items = st.items.filter(i => i.id !== 'rest'); fitAmounts(st); const ph = st.scan?.photo, I = st.items;
  // Photo shows clearly more than the named foods add up to: keep the gap as its own line until AK names it.
  // On weighed plates another food really was there 9 times in 10 when this showed.
  if (!ph || st.noRest || !I.length || I.some(i => i.hand || i.known || usualG(i.id) || !BY[i.id] || trust(BY[i.id]) < 1)) return;
  const k = sum(I).k; if (ph.k > 1.4 * k && ph.k - k > 40) I.push(gap(ph.k - k));
}
const gap = k => ({ id: 'rest', g: 100, m: 1, src: null, o: { id: 'rest', n: 'Not named yet', cat: 'rest', u: 'serving', g: 100, c: 1, k: Math.round(k), p: 0, cb: 0, f: 0, q: 0 } });
function fitAmounts(st) {
  const ph = st.scan?.photo, A = st.items.filter(i => !i.hand && !i.known && BY[i.id] && trust(BY[i.id])); if (!ph || !A.length) return;
  const use = A.map(i => { const f = BY[i.id]; return usualG(i.id) || f.g * f.c; }), kc = A.map((i, n) => use[n] * BY[i.id].k / 100), U = kc.reduce((a, b) => a + b, 0), W = use.reduce((a, b) => a + b, 0); if (U < 1) return;
  const mine = A.every(i => usualG(i.id)), t = A.reduce((a, i, n) => a + trust(BY[i.id]) * kc[n], 0) / U * (mine ? .5 : 1), rest = Math.max(.25, 1 - sum(st.items.filter(i => i.hand && trust(BY[i.id] || {}))).k / ph.k);
  const want = Math.exp(TUNE.k * Math.log(ph.k * rest) + TUNE.g * Math.log(ph.g * rest * U / W) + TUNE.u * Math.log(U)), x = clamp((want / U) ** t, TUNE.lo, TUNE.hi);
  A.forEach((i, n) => { const f = BY[i.id], w = use[n] * x; i.g = f.c > 1 && f.g < 90 ? Math.max(1, Math.round(w / f.g)) * f.g : Math.max(1, Math.round(w / 5) * 5 || Math.round(w)); i.g = Math.round(i.g); i.seen = x; });
}

/* ---------- the big AI (optional) ---------- */
// A large vision model at Groq reads the photo when AK has put their own key in Settings. The key lives only in this phone's
// storage: never in this code, the address or a backup file. Calories still come from the food list whenever a food is on it.
const AIURL = 'https://api.groq.com/openai/v1/'; let AIKEY = '', AIMODEL = 'qwen/qwen3.8-27b';
class AIError extends Error { constructor(why) { super(why); this.why = why; } }
async function aiCall(path, body, ms = 25000, key = AIKEY) {
  let r; try { r = await fetch(AIURL + path, { method: body ? 'POST' : 'GET', headers: { Authorization: 'Bearer ' + key, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined, credentials: 'omit', referrerPolicy: 'no-referrer' }); } catch { throw new AIError('net'); }
  if (r.ok) return r.json(); const j = await r.json().catch(() => ({})), c = j.error?.code || '';
  throw new AIError(r.status === 401 || r.status === 403 ? 'key' : r.status === 429 ? 'limit' : r.status === 404 || /model/.test(c) ? 'model' : 'busy');
}
const AIWHY = { net: 'I couldn’t reach the big AI, so the scanner on your phone read this one.', key: 'The big AI didn’t accept your key. Check it in Settings. The scanner on your phone read this one.', limit: 'You’ve used up the big AI’s free photos for now, so the scanner on your phone read this one.', model: 'The big AI has changed. The scanner on your phone read this one.', busy: 'The big AI had a problem, so the scanner on your phone read this one.' };
const aiPrompt = () => `You look at one photo for a personal food log and answer with JSON only.
Say what is really there, even when it is not a meal. First read every logo and every word printed on bottles, cans and packets, small print too, and let that text decide the name. Never force it to be food.
JSON shape: {"what": "2 to 6 plain words for what the photo shows", "kind": "food" | "wrapper" | "not_food", "foods": [{"name": string, "count": number, "unit": string, "grams": number, "kcal_per_100g": number, "protein_per_100g": number, "carbs_per_100g": number, "fat_per_100g": number, "sure": number from 0 to 1}], "maybe": [up to 5 other names it could be]}
Rules:
- "wrapper" means only an empty or used packet, wrapper, can, cup or plate is left. Still fill "foods" with what was in it, one usual serving.
- "not_food": leave "foods" empty.
- List each different food on the plate once, biggest first, at most 8. Include visible sauces and fried egg.
- "grams" is your best estimate of the edible amount in the photo. Use plates, cutlery, hands and packets for scale. One stick of gum is 3 g, a sweet 5 g. For a sealed packet use one packet or its printed weight. For a drink use ml.
- For a packaged thing give the brand and the exact version in "name", such as "Sprite Zero" or "Twisties cheese". "Zero", "diet", "light", "sugar free" and "tanpa gula" mean almost no calories. Never call a branded soft drink water. If calories or a size are printed, use those numbers.
- Be careful with small things: do not turn them into a meal.
- For food that is not packaged, if a name in this list fits, copy it exactly. If none fits, use your own short name.
LIST: ${F.map(f => f.n).join('; ')}`;
const num = (x, a, b, d) => { x = +x; return Number.isFinite(x) ? clamp(x, a, b) : d; };
async function aiPick() { const j = await aiCall('models', null, 12000), ids = (j.data || []).filter(m => m.active !== false).map(m => m.id); return [/^qwen\/.*3\.8/i, /qwen.*(vl|omni|[3-9]\.\d+-\d+b)/i, /(vl|vision|scout|maverick|muse|gemma)/i].map(q => ids.find(i => q.test(i))).find(Boolean); }
async function aiLook(canvas) {
  const m = Math.min(1, 1024 / Math.max(canvas.width, canvas.height)), t = document.createElement('canvas'); t.width = Math.round(canvas.width * m); t.height = Math.round(canvas.height * m); const g = t.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(canvas, 0, 0, t.width, t.height);
  const ask = model => aiCall('chat/completions', { model, temperature: .1, max_completion_tokens: 1200, reasoning_effort: 'none', response_format: { type: 'json_object' }, messages: [{ role: 'system', content: aiPrompt() }, { role: 'user', content: [{ type: 'text', text: 'What is in this photo? JSON only.' }, { type: 'image_url', image_url: { url: t.toDataURL('image/jpeg', .82) } }] }] });
  let r; try { r = await ask(AIMODEL); } catch (e) { if (e.why !== 'model') throw e; const n = await aiPick(); if (!n || n === AIMODEL) throw e; r = await ask(n); AIMODEL = n; put('kv', n, 'aimodel'); }
  let j; try { j = JSON.parse(String(r.choices[0].message.content).replace(/^[^{]*/, '').replace(/[^}]*$/, '')); } catch { throw new AIError('busy'); }
  return aiRead(j);
}
const same = n => { const k = String(n || '').trim().toLowerCase(); return k && (F.find(f => f.n.toLowerCase() === k) || OWN.find(f => f.n.toLowerCase() === k) || LABF.find(f => f.n.toLowerCase() === k)); };
function aiRead(j) { // answer → the same shape the phone's scanner gives, with every value checked
  const txt = (x, n) => String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, n), kind = ['food', 'wrapper', 'not_food'].includes(j.kind) ? j.kind : 'food', items = [], extra = []; let sure = 1;
  for (const a of (Array.isArray(j.foods) ? j.foods : []).slice(0, 8)) {
    const name = txt(a?.name, 48); if (!name) continue; let f = same(name); const g = num(a.grams, 1, 3000, f ? f.g * f.c : 100);
    if (!f) { const k = num(a.kcal_per_100g, 0, 900, NaN); if (!Number.isFinite(k)) continue; const c = num(a.count, 1, 50, 1); f = { id: 'ai:' + name.toLowerCase(), n: name[0].toUpperCase() + name.slice(1), cat: 'rest', u: txt(a.unit, 12).toLowerCase().replace(/[^a-z]/g, '') || 'serving', g: Math.max(1, Math.round(g / c)), c, k, p: num(a.protein_per_100g, 0, 100, 0), cb: num(a.carbs_per_100g, 0, 100, 0), f: num(a.fat_per_100g, 0, 100, 0), q: 0, x: 0, al: '', ai: 1 }; extra.push(f); addOwn(f); }
    if (items.some(i => i.id === f.id)) continue; sure = Math.min(sure, items.length ? Math.max(sure, 0) : num(a.sure, 0, 1, .5)); items.push({ id: f.id, g: Math.round(g), m: 1, src: null });
  }
  const what = txt(j.what, 60), maybe = [...new Set((Array.isArray(j.maybe) ? j.maybe : []).map(same).filter(Boolean).map(f => f.id))].filter(id => !items.some(i => i.id === id)).slice(0, 6);
  return { items: kind === 'not_food' ? [] : items, extra, scan: { ai: 1, what, kind, top: maybe, conf: items.length ? sure : 0, known: null, notFood: kind === 'not_food' || !items.length, wrapper: kind === 'wrapper', photo: null, also: [], done2: true } };
}

/* ---------- views ---------- */
let page = 'home', day = dayKey(Date.now());
const dayName = k => { const t = dayKey(Date.now()); return k === t ? 'Today' : k === shift(t, -1) ? 'Yesterday' : keyDate(k).toLocaleDateString([], { weekday: 'long' }); };
const mealsOf = k => MEALS.filter(m => m.day === k).sort((a, b) => a.t - b.t);
const nm = it => { const f = it.o || BY[it.id] || { n: it.n }; return f.q === 4 && it.m === 0 ? zeroName(f.n) : f.n; };
function countUp(el, to) { if (!el) return; const t0 = performance.now(), from = +el.dataset.v || 0; el.dataset.v = to; if (matchMedia('(prefers-reduced-motion:reduce)').matches) { el.textContent = n0(to); return; } const step = t => { const q = clamp((t - t0) / 550, 0, 1), e = 1 - (1 - q) ** 3; el.textContent = n0(from + (to - from) * e); if (q < 1 && el.isConnected && +el.dataset.v === to) requestAnimationFrame(step); }; requestAnimationFrame(step); setTimeout(() => { if (+el.dataset.v === to) el.textContent = n0(to); }, 700); }
function home() {
  const ms = mealsOf(day), t = ms.reduce((a, m) => { const s = sum(m.items); a.k += s.k; a.p += s.p; a.cb += s.cb; a.f += s.f; return a; }, { k: 0, p: 0, cb: 0, f: 0 }), today = dayKey(Date.now()), tot = t.p * 4 + t.cb * 4 + t.f * 9 || 1, R = 41;
  const bits = ms.slice(-9).map((m, i, a) => { const an = (a.length < 2 ? -90 : -90 + (i - (a.length - 1) / 2) * Math.min(38, 236 / (a.length - 1))) * Math.PI / 180; return `<button class="bit ${m.ph ? '' : 'art'}" data-meal="${m.id}" aria-label="${esc(m.items.map(nm).join(', '))}" style="left:calc(50% + ${Math.cos(an).toFixed(3)}*min(${R}vw,172px) - 29px);top:calc(50% + ${Math.sin(an).toFixed(3)}*min(${R}vw,172px) - 29px);animation-delay:${.25 + i * .05}s"><img src="${m.ph || art((BY[m.items[0]?.id] || m.items[0]?.o || {}))}" alt=""></button>`; }).join('');
  $('#view').innerHTML = `<header class="top"><div class="row"><button class="ic" data-d="-1" aria-label="Day before">${ic('l')}</button><div class="day"><b>${dayName(day)}</b><span>${keyDate(day).toLocaleDateString([], { day: 'numeric', month: 'long' })}</span></div><button class="ic" data-d="1" ${day >= today ? 'disabled' : ''} aria-label="Next day">${ic('r')}</button><button class="ic" id="gear" style="position:absolute;right:-6px;top:52px" aria-label="Settings">${ic('gear')}</button></div>
  <div class="hero"><img class="leaf" src="art/leaf.webp" alt=""><img class="plate" src="art/plate.webp" alt=""><div class="num"><b id="tot">0</b><span>${ms.length ? 'kcal, about' : 'kcal'}</span></div>${bits}</div></header>
  <section class="sheet"><div class="mac">${[['Protein', t.p, 4, 'p'], ['Carbs', t.cb, 4, 'c'], ['Fat', t.f, 9, 'f']].map(([l, g, m, c]) => `<div style="--k:var(--${c});--w:${Math.round(g * m / tot * 100)}%"><b>${n0(g)} g</b><small>${l}</small><i></i></div>`).join('')}</div>
  ${ms.length ? `<h2>${ms.length === 1 ? '1 thing' : ms.length + ' things'} on the plate</h2><div class="list">${ms.map((m, i) => { const s = sum(m.items); return `<button class="meal" data-meal="${m.id}" style="--i:${i}"><span class="ph ${m.ph ? '' : 'art'}"><img src="${m.ph || art((BY[m.items[0]?.id] || m.items[0]?.o || {}))}" alt=""></span><span><h3>${esc(m.items.map(nm).join(', '))}</h3><p>${timeOf(m.t)}</p></span><span class="k">${n0(s.k)}<small>kcal</small></span></button>`; }).join('')}</div>` : `<div class="none" style="margin-top:18px"><h2>${day === today ? 'Nothing on the plate yet' : 'Nothing logged this day'}</h2><p>${day === today ? 'Take a photo of your food with the red button.' : 'You can still add something by hand.'}</p></div>`}</section>`;
  countUp($('#tot'), t.k);
}
function days() {
  const t = dayKey(Date.now()), ks = Array.from({ length: 14 }, (_, i) => shift(t, i - 13)), by = {}; for (const m of MEALS) { (by[m.day] ||= { k: 0, n: 0 }).k += sum(m.items).k; by[m.day].n++; } const mx = Math.max(1, ...ks.map(k => by[k]?.k || 0)); const old = Object.keys(by).sort().reverse();
  $('#view').innerHTML = `<div class="pg"><h1>Days</h1><div class="bars" role="group" aria-label="Last 14 days">${ks.map((k, i) => `<button data-day="${k}" class="${k === t ? 't' : ''}" style="--h:${(by[k]?.k || 0) / mx * 100}%;--i:${i}" aria-label="${keyDate(k).toDateString()}: ${n0(by[k]?.k || 0)} kcal"><i></i>${keyDate(k).toLocaleDateString([], { weekday: 'narrow' })}</button>`).join('')}</div><p class="src">Calories each day, last 14 days. The tallest is ${n0(mx > 1 ? mx : 0)} kcal.</p><h2>Every day you logged</h2>${old.length ? old.map(k => `<button class="f" style="grid-template-columns:1fr auto" data-day="${k}"><span><b>${dayName(k)}</b><span>${keyDate(k).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' })}, ${by[k].n} logged</span></span><em>${n0(by[k].k)} kcal</em></button>`).join('') : '<p class="src">Your days show up here once you log something.</p>'}</div>`;
}
const words = s => s.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
function find(q) { const w = words(q); const A = [...OWN, ...F, ...LABF.filter(f => !OWN.some(o => o.id === f.id))]; if (!w.length) return []; return A.map(f => { const n = f.n.toLowerCase(), hay = n + ' ' + (f.al || ''); let s = 0; for (const x of w) { if (n.startsWith(x)) s += 6; else if (n.includes(' ' + x)) s += 4; else if ((' ' + hay).includes(' ' + x)) s += 2; else if (x.length > 3 && hay.includes(x)) s += 1; else return null; } if (n === q.toLowerCase().trim()) s += 9; return [s + Math.min(2, (USE[f.id]?.n || 0) * .4) - n.length * .01, f]; }).filter(Boolean).sort((a, b) => b[0] - a[0]).slice(0, 40).map(r => r[1]); }
const frow = f => `<button class="f" data-food="${esc(f.id)}"><img src="${art(f)}" alt="" loading="lazy"><span><b>${esc(f.n)}</b><span>${qty({ id: f.id, o: f, g: usualG(f.id) || f.g * f.c }).t}, ${Math.round(usualG(f.id) || f.g * f.c)} g</span></span><em>${n0(f.k * (usualG(f.id) || f.g * f.c) / 100)}</em></button>`;
function usuals() { const a = Object.entries(USE).filter(([id]) => BY[id]).sort((x, y) => y[1].n - x[1].n || y[1].t - x[1].t).slice(0, 14).map(([id]) => BY[id]); return a; }
function searchUI(el, title, pick) {
  el.innerHTML = `<h1>${title}</h1><label class="srch">${ic('find')}<input id="q" type="search" placeholder="Nasi lemak, teh tarik, banana" autocomplete="off" autocorrect="off" aria-label="Search foods"></label><div class="g2" style="gap:10px"><button class="btn alt" id="own" style="font-size:16px;min-height:48px">Type my own</button><button class="btn alt" id="bc" style="font-size:16px;min-height:48px">Scan a barcode</button></div><div id="fl"></div>`;
  const draw = () => { const q = el.querySelector('#q').value, r = q.trim() ? find(q) : [], u = usuals(); el.querySelector('#fl').innerHTML = q.trim() ? (r.length ? r.map(frow).join('') : `<p class="src" style="margin:18px 0">No match for “${esc(q)}”. You can type your own.</p>`) : (u.length ? `<h2>Your usuals</h2>${u.map(frow).join('')}` : '') + `<h2>${u.length ? 'More foods' : 'Common foods'}</h2>` + F.slice(0, 60).filter(f => !u.includes(f)).map(frow).join(''); };
  el.querySelector('#q').oninput = draw; draw(); el.querySelector('#fl').onclick = e => { const b = e.target.closest('[data-food]'); if (b) pick(b.dataset.food); };
  el.querySelector('#own').onclick = () => ownForm(el.querySelector('#q').value, pick); el.querySelector('#bc').onclick = () => { afterCode = pick; $('#fCam').click(); };
}
let afterCode = null;
function ownForm(name = '', pick, code) {
  const p = popup(`<h2>${code ? 'New packet' : 'Your own food'}</h2><p class="src">${code ? 'Copy these from the label. The app remembers this barcode.' : 'It stays in your list for next time.'}</p><label class="fld"><span>Name</span><input id="on" value="${esc(name)}" maxlength="60"></label><div class="g2"><label class="fld"><span>Calories in one serving</span><input id="ok" inputmode="decimal"></label><label class="fld"><span>Grams in one serving</span><input id="og" inputmode="decimal" placeholder="100"></label><label class="fld"><span>Protein, g</span><input id="op" inputmode="decimal" placeholder="0"></label><label class="fld"><span>Carbs, g</span><input id="oc" inputmode="decimal" placeholder="0"></label><label class="fld"><span>Fat, g</span><input id="of" inputmode="decimal" placeholder="0"></label></div><button class="btn" style="margin-top:18px" id="os">Use this food</button>`);
  const v = id => parseFloat(p.querySelector(id).value.replace(',', '.')) || 0;
  p.querySelector('#os').onclick = async () => { const n = p.querySelector('#on').value.trim(), k = v('#ok'); if (!n || !(k >= 0) || p.querySelector('#ok').value === '') { toast('Add a name and the calories first.'); return; } const g = v('#og') || 100, h = 100 / g; const o = { id: code ? 'bar:' + code : 'own:' + uid(), n, cat: 'pack', u: 'serving', g, c: 1, k: k * h, p: v('#op') * h, cb: v('#oc') * h, f: v('#of') * h, q: 0, x: 0, al: '', label: 1 }; await put('own', o); addOwn(o); closePop(); pick(o.id); };
}
function add() { $('#view').innerHTML = '<div class="pg" id="sr"></div>'; searchUI($('#sr'), 'Add by hand', id => editor({ items: [mk(id)], ph: null, t: stamp() })); }
const stamp = () => { const n = Date.now(); if (dayKey(n) === day) return n; const d = keyDate(day); d.setHours(12, 0, 0, 0); return +d; };
function render() { ({ home, days, add })[page](); $$('#bar [data-go]').forEach(b => b.classList.toggle('on', b.dataset.go === page)); }
const go = p => { if (p === 'home' && page === 'home') day = dayKey(Date.now()); page = p; scrollTo(0, 0); render(); };

/* ---------- popups ---------- */
function popup(html) { closePop(); const d = document.createElement('div'); d.className = 'dim'; d.innerHTML = `<div class="pop" role="dialog" aria-modal="true">${html}</div>`; d.onclick = e => { if (e.target === d) closePop(); }; document.body.append(d); return d.firstChild; }
const closePop = () => $$('.dim').forEach(d => d.remove());
let tt; function toast(msg, act, fn) { const t = $('#toast'); t.innerHTML = `<span>${esc(msg)}</span>${act ? `<button>${esc(act)}</button>` : ''}`; if (act) t.querySelector('button').onclick = () => { t.classList.remove('on'); fn(); }; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => t.classList.remove('on'), act ? 6000 : 3600); }
function closeOver() { const o = $('#over .ov'); if (!o) return; o.classList.add('out'); setTimeout(() => o.remove(), 190); }

/* ---------- result and edit screen ---------- */
// range width comes from the measured miss on weighed plates (see Settings, How accurate is it)
// ranges that held for about 7 in 10 weighed test plates
const SPREAD = { scan: [[.62, 1.55], [.7, 1.45], [.75, 1.4]], fixed: [.7, 1.3], typed: [.85, 1.35], label: [.97, 1.03] };
function range(st) { let lo = 0, hi = 0; for (const it of st.items) { const k = nut(it).k, s = (it.o || BY[it.id])?.label ? SPREAD.label : it.src === 'typed' ? SPREAD.typed : it.src === 'fixed' || !st.scan ? SPREAD.fixed : SPREAD.scan[st.scan.known ? 2 : st.scan.conf > TH[1] ? 2 : st.scan.conf > TH[0] ? 1 : 0]; lo += k * s[0]; hi += k * s[1]; } const r = x => Math.round(x / 10) * 10; return [r(lo), r(hi)]; }
function editor(st) {
  $('#over').innerHTML = `<div class="ov"></div>`; const o = $('#over .ov'), old = st.id && MEALS.find(m => m.id === st.id); st.spots ||= [];
  const scn = st.scan; let first = true, swapped = false;
  const draw = () => {
    const [lo, hi] = range(st), T = sum(st.items), y = o.scrollTop; const c = scn ? (scn.known ? 3 : scn.conf > TH[1] ? 3 : scn.conf > TH[0] ? 2 : 1) : 0; const touched = st.items.length && st.items.every(i => i.src || i.id === 'rest');
    const alt = scn && !scn.done ? scn.top.filter(id => !st.items.some(i => i.id === id)).slice(0, 6) : [], also = scn ? scn.also.filter(a => !st.items.some(i => i.id === a.id)) : [];
    o.innerHTML = `${st.big || st.ph ? `<div class="shot"><img id="shot" src="${st.big || st.ph}" alt="Your food">${st.spots.map(s => `<i class="spot" style="left:${s.x * 100}%;top:${s.y * 100}%"></i>`).join('')}<button class="ic" id="cx" aria-label="Close">${ic('x')}</button>${st.big ? '<span class="hint">Tap any food in the photo to add it</span>' : ''}</div>` : `<div class="pg" style="padding-bottom:26px"><button class="ic" id="cx" aria-label="Close" style="margin-left:-10px">${ic('x')}</button></div>`}
    <div class="res"${first ? '' : ' style="animation:none"'}>${st.items.length ? `<div class="big"><b id="bk" data-v="${st.last || 0}">${n0(st.last || 0)}</b><span>kcal, about</span></div><p class="rng">${hi <= 10 ? 'Next to nothing' : `Most likely between ${n0(lo)} and ${n0(hi)}`}</p>` : `<h2 style="margin:0">${scn?.notFood ? 'That doesn’t look like food' : scn?.unsure ? 'I’m not sure what this is' : 'What did you have?'}</h2><p class="rng">${scn?.what ? `It looks like ${esc(scn.what)}. ` : ''}${scn?.notFood ? 'Nothing was added. If you did eat something, pick it below.' : 'Pick it below, or add it by name.'}</p>`}
    ${scn && st.items.length ? `<div class="sure" style="--sc:${touched ? 'var(--table)' : ['', 'var(--f)', 'var(--c)', 'var(--table)'][c]}"><i>${[1, 2, 3].map(i => `<u class="${i <= (touched ? 3 : c) ? 'y' : ''}"></u>`).join('')}</i>${touched ? 'You checked it' : scn.known ? 'You had this before' : scn.ai && c === 3 ? 'Read by the big AI' : ['', 'Just a guess, please check the name', 'Not sure, please check the name', 'Pretty sure'][c]}</div>` : ''}
    ${scn?.label && scn.read && st.items.some(i => i.id === scn.label.id) ? `<p class="tip">It says “${esc(scn.read)}”.${(BY[scn.label.id] || {}).q === 4 && !touched ? ' I didn’t see “zero” or “diet” on it. If it is, tap Zero sugar.' : ''}</p>` : ''}${scn?.wrapper && st.items.length ? `<p class="tip">This looks like ${esc(scn.what || 'an empty wrapper')}. If you didn’t eat what was in it, bin it below.</p>` : ''}${st.items.map((it, i) => card(it, i)).join('')}
    ${scn && !scn.ai && st.items.some(i => PACK.has(i.id) || BY[i.id]?.lab) ? '<p class="tip">Is there a barcode? A photo of it gives the exact numbers.</p>' : ''}
    ${alt.length ? `<p class="lab">${st.items.length ? `Not ${esc(nm(st.items[0]).toLowerCase())}? Tap the right one` : 'It could be'}</p><div class="chips">${alt.map(id => `<button class="chip" data-alt="${esc(id)}"><img src="${art(BY[id])}" alt="">${esc(BY[id].n)}</button>`).join('')}</div>` : ''}
    ${also.length ? `<p class="lab">Also on the plate? Tap to add</p><div class="chips">${also.map(a => `<button class="chip" data-also="${esc(a.id)}"><img src="${art(BY[a.id])}" alt="">${esc(BY[a.id].n)}</button>`).join('')}</div>` : scn && !scn.done2 ? '<p class="rng" style="margin-top:18px">Looking for other foods…</p>' : ''}
    <button class="btn alt" id="more" style="margin-top:16px;font-size:17px;min-height:52px">Add another food</button>
    ${old ? `<label class="fld"><span>Time</span><input type="datetime-local" id="tm" value="${dayKey(st.t)}T${new Date(st.t).toTimeString().slice(0, 5)}"></label>` : ''}</div>
    <div class="save">${old ? `<button class="btn alt del" id="rm" aria-label="Delete">${ic('bin')}</button>` : ''}<button class="btn" id="sv" ${st.items.length ? '' : 'disabled'}>${old ? 'Save changes' : day === dayKey(Date.now()) ? 'Add to today' : 'Add to ' + dayName(day)}</button></div>`;
    o.scrollTop = y; countUp(o.querySelector('#bk'), T.k); st.last = T.k; first = false;
    const tm = o.querySelector('#tm'); if (tm) tm.onchange = () => { const t = +new Date(tm.value); if (t && t < Date.now() + 6e4) st.t = t; };
  };
  const card = (it, i) => { const f = it.o || BY[it.id] || { n: it.n, cat: 'rice', q: 0 }, q = qty(it), N = nut(it), z = Q[f.q]; if (it.id === 'rest') return `<div class="item gap" style="--i:${i}${swapped || !first ? ';animation:none' : ''}"><div class="hd"><img src="${art('rest')}" alt=""><button class="nm" data-more="1"><b>Something else</b><span>Name it</span></button><div class="kc">${n0(N.k)}<small>kcal</small></div><button class="ic" data-rm="${i}" aria-label="Nothing else is there">${ic('bin')}</button></div><p>The photo looks like more food than ${st.items.length > 2 ? 'the names above' : 'just ' + esc(nm(st.items[0]).toLowerCase())}. Name the rest, or bin this if that’s all.</p></div>`; return `<div class="item" style="--i:${i}${swapped || !first ? ';animation:none' : ''}"><div class="hd"><img src="${art(f)}" alt=""><button class="nm" data-name="${i}"><b>${esc(nm(it))}</b><span>Change</span></button><div class="kc">${n0(N.k)}<small>kcal</small></div></div><div class="step"><button class="pm" data-pm="-1" data-i="${i}" aria-label="Less">−</button><div class="q"><button data-g="${i}" aria-label="Portion, tap to type grams"><b>${q.t}</b><small>${it.g} ${f.cat === 'drink' ? 'ml' : 'g'}${it.src || !scn ? '' : it.seen ? `, ${it.seen > 1.12 ? 'looks bigger than usual' : it.seen < .88 ? 'looks smaller than usual' : 'looks like a usual serving'}` : ''}</small></button></div><button class="pm" data-pm="1" data-i="${i}" aria-label="More">+</button><button class="ic" data-rm="${i}" aria-label="Remove ${esc(f.n)}">${ic('bin')}</button></div>${z ? `<div class="seg" role="group" aria-label="${z.t}"><span>${z.t}</span>${z.o.map(([t, v]) => `<button data-m="${v}" data-i="${i}" class="${(it.m ?? 1) === v ? 'on' : ''}">${t}</button>`).join('')}</div>` : ''}</div>`; };
  const set = (i, id) => { const was = st.items[i]; st.items[i] = { ...mk(id), src: 'fixed' }; if (was && scn) scn.fixed = true; fit(st); };
  st.refresh = draw; draw();
  o.onclick = async e => {
    const b = e.target.closest('button,#shot'); if (!b) return; const i = +b.dataset.i;
    if (b.id === 'cx') { closeOver(); return; }
    if (b.id === 'shot') { if (st.big) spotAt(st, e, draw); return; }
    if (b.dataset.pm) { const it = st.items[i], f = it.o || BY[it.id], unit = f.c > 1 && f.g < 90 ? f.g : f.g / 4, n = Math.round(it.g / unit) + +b.dataset.pm; it.g = Math.max(Math.round(unit / 2), Math.round(n * unit)); it.src = 'fixed'; it.hand = 1; st.items = st.items.filter(x => x.id !== 'rest'); draw(); }
    else if (b.dataset.m) { st.items[i].m = +b.dataset.m; st.items[i].src ||= 'fixed'; draw(); }
    else if (b.dataset.rm) { if (st.items.splice(+b.dataset.rm, 1)[0]?.id === 'rest') st.noRest = 1; else fit(st); draw(); }
    else if (b.dataset.g) { const it = st.items[+b.dataset.g]; const p = popup(`<h2>How ${(it.o || BY[it.id])?.cat === 'drink' ? 'many ml' : 'many grams'}?</h2><p class="src">${(it.o || BY[it.id])?.cat === 'drink' ? 'It’s printed on the bottle or can.' : 'Kitchen scales make this exact.'}</p><label class="fld"><span>${esc(nm(it))}</span><input id="gg" inputmode="numeric" value="${it.g}"></label><button class="btn" id="gs" style="margin-top:16px">Set</button>`); const inp = p.querySelector('#gg'); inp.focus(); inp.select(); p.querySelector('#gs').onclick = () => { const g = parseFloat(inp.value.replace(',', '.')); if (g > 0 && g < 5000) { it.g = Math.round(g); it.src = 'typed'; it.hand = 1; st.items = st.items.filter(x => x.id !== 'rest'); } closePop(); draw(); }; }
    else if (b.dataset.alt) { if (st.items.length) set(0, b.dataset.alt); else { st.items.push(mk(b.dataset.alt)); set(0, b.dataset.alt); } swapped = true; draw(); }
    else if (b.dataset.also) { const a = scn.also.find(x => x.id === b.dataset.also); st.items.push({ ...mk(a.id), src: 'fixed' }); if (!a.no) st.spots.push(a); fit(st); draw(); }
    else if (b.dataset.name) { const k = +b.dataset.name; const p = popup('<div></div>'); searchUI(p.firstChild, 'Change food', id => { closePop(); set(k, id); swapped = true; draw(); }); }
    else if (b.id === 'more' || b.dataset.more) { const p = popup('<div></div>'); searchUI(p.firstChild, 'Add food', id => { closePop(); st.items.push({ ...mk(id), src: 'fixed' }); fit(st); draw(); }); }
    else if (b.id === 'rm') { await del('meals', st.id); const m = old; MEALS = MEALS.filter(x => x.id !== st.id); rebuild(); closeOver(); render(); toast('Deleted.', 'Undo', async () => { await put('meals', m); MEALS.push(m); rebuild(); render(); }); }
    else if (b.id === 'sv') save(st);
  };
  return draw;
}
async function save(st) {
  const m = { id: st.id || uid(), t: st.t, day: dayKey(st.t), ph: st.ph || null, items: st.items.map(it => { const f = it.o || BY[it.id], n = nut(it); return { id: it.id, n: f ? nm(it) : it.n, g: it.g, m: it.m ?? 1, src: it.src || null, k: n.k, p: n.p, cb: n.cb, f: n.f }; }) };
  try { await put('meals', m); } catch (e) { toast('Your phone would not save that. It may be out of space.'); return; }
  MEALS = MEALS.filter(x => x.id !== m.id); MEALS.push(m); rebuild();
  if (st.scan?.emb) { const r = { id: m.id, e: st.scan.emb, ids: m.items.filter(i => i.id !== 'rest').map(i => i.id), gs: m.items.filter(i => i.id !== 'rest').map(i => i.g), t: m.t }; MEM.push(r); put('mem', r).catch(() => { }); if (MEM.length > 500) { const x = MEM.shift(); del('mem', x.id); } }
  day = m.day; page = 'home'; closeOver(); scrollTo(0, 0); render(); toast(st.id ? 'Changes saved.' : `Added ${n0(sum(m.items).k)} kcal.`);
}
const TH = [.35, .75]; // how sure the name is: measured on the test plates
async function spotAt(st, e, draw) {
  const r = e.target.getBoundingClientRect(), c = st.canvas; if (!c) return; const s = Math.max(r.width / c.width, r.height / c.height), px = (e.clientX - r.left - (r.width - c.width * s) / 2) / s, py = (e.clientY - r.top - (r.height - c.height * s) / 2) / s; const sp = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; st.spots.push(sp); draw();
  const cs = sq(c).s * .34, x = clamp(px - cs / 2, 0, c.width - cs), y = clamp(py - cs / 2, 0, c.height - cs);
  try { const a = await work('embed', crop(c, x, y, cs)); const p = probs(a.s), o = [...p.keys()].filter(i => i < F.length).sort((q, w) => p[w] - p[q]).slice(0, 6); const pop = popup(`<h2>What is this?</h2><p class="src">Best guesses for the spot you tapped.</p><div class="list" style="margin-top:12px">${o.map(i => frow(F[i])).join('')}</div><button class="btn alt" id="oth" style="margin-top:14px">Something else</button>`); pop.onclick = ev => { const b = ev.target.closest('[data-food],#oth'); if (!b) return; if (b.id === 'oth') { searchUI(pop, 'Add food', id => { closePop(); st.items.push({ ...mk(id), src: 'fixed' }); fit(st); draw(); }); return; } closePop(); st.items.push({ ...mk(b.dataset.food), src: 'fixed' }); fit(st); draw(); }; } catch (err) { st.spots.pop(); draw(); toast('The scanner stopped. Try that again.'); }
}

/* ---------- photo in ---------- */
async function onPhoto(file) {
  const cb = afterCode; afterCode = null; if (!file) return; let c; try { c = await decode(file); } catch { toast('That picture would not open. Try another one.'); return; }
  const big = c.toDataURL('image/jpeg', .85), ph = thumb(c); $('#over').innerHTML = `<div class="ov"><div class="shot scan" style="height:62vh;position:relative"><img src="${big}" alt="Your photo"></div><div class="res" style="min-height:40vh"><h2 style="margin:0">Looking at your food</h2><p class="rng" id="sm">Reading the photo on your phone.</p></div></div>`; $('#over .ov').scrollTop = 0; const o = $('#over .ov');
  const code = await barcode(c).catch(() => null); if (code) { await packet(code, cb, ph); return; }
  if (cb) { closeOver(); toast('No barcode found in that photo. Fill the frame with it and try again.'); return; }
  if (AIKEY && navigator.onLine !== false) {
    $('#sm').textContent = 'The big AI is reading your photo.'; const local = scannerReady().then(ok => ok ? work('embed', crop(c, sq(c).x, sq(c).y, sq(c).s)) : null).catch(() => null);
    try { const a = await aiLook(c); if (!o.isConnected) return; for (const f of a.extra) put('own', f).catch(() => { }); const st = { items: a.items, ph, big, canvas: c, t: stamp(), scan: a.scan }; editor(st); local.then(e => { if (e) a.scan.emb = e.e; }); return; } catch (e) { console.warn(e); if (!o.isConnected) return; toast(AIWHY[e.why] || AIWHY.busy); $('#sm').textContent = 'Reading the photo on your phone.'; }
  }
  if (!await scannerReady()) { o.querySelector('.scan').classList.remove('scan'); editor({ items: [], ph, big, canvas: c, t: stamp() }); toast('The photo scanner isn’t downloaded yet.', 'Get it', getScanner); return; }
  const slow = setTimeout(() => { const s = $('#sm'); if (s) s.textContent = 'Waking the scanner up. The first photo takes longest.'; }, 2500);
  let st, draw; const run = () => scan(c, r => { clearTimeout(slow); if (!o.isConnected) return; const ids = (r.notFood || r.unsure) && !r.known ? [] : r.known ? r.known.ids : [r.top[0]]; const items = ids.map((id, i) => { const it = mk(id, r.known ? r.known.gs[i] : r.label ? r.label.g : 0); if (r.label) it.m = r.label.m; it.src = null; if (r.known) it.known = 1; return it; }); st = { items, ph, big, canvas: c, t: stamp(), scan: r }; fit(st); draw = editor(st); }, t => { clearTimeout(slow); const s = $('#sm'); if (s) s.textContent = t; });
  try { let r; try { r = await run(); } catch (e) { if (st) throw e; W?.terminate(); W = null; r = await run(); } r.done2 = true; if (st && $('#over .ov') && $('#shot')) st.refresh(); } catch (e) { clearTimeout(slow); console.warn(e); if (!st) { editor({ items: [], ph, big, canvas: c, t: stamp() }); toast('The scanner ran out of memory. Close other apps, or add it by name.'); } else st.scan.done2 = true; }
}
let zx; async function barcode(c) { zx ||= import('./lib/zxing.js').then(m => { m.prepareZXingModule({ overrides: { locateFile: () => new URL('lib/zxing_reader.wasm', document.baseURI).href } }); return m; }); const m = await zx, d = c.getContext('2d').getImageData(0, 0, c.width, c.height); const r = await m.readBarcodes(d, { formats: ['EAN13', 'EAN8', 'UPCA', 'UPCE'], tryHarder: true, maxNumberOfSymbols: 1 }); return r.find(x => x.isValid && /^\d{8,14}$/.test(x.text))?.text || null; }
async function packet(code, cb, ph) {
  const use = id => { if (cb) { closeOver(); cb(id); } else editor({ items: [{ ...mk(id), src: 'fixed' }], ph, t: stamp() }); }; const id = 'bar:' + code; if (BY[id]) return use(id);
  const s = $('#sm'); if (s) { s.previousElementSibling.textContent = 'Found a barcode'; s.textContent = 'Looking up ' + code + '.'; }
  let p = null, off = false; try { const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=product_name,product_name_en,brands,nutriments,serving_quantity,serving_quantity_unit`, { signal: AbortSignal.timeout ? AbortSignal.timeout(9000) : undefined, credentials: 'omit' }); if (r.ok) p = (await r.json()).product; else if (r.status !== 404) off = true; } catch { off = true; }
  const N = p?.nutriments || {}, k = +(N['energy-kcal_100g'] ?? (N['energy-kj_100g'] ?? N.energy_100g) / 4.184), name = [p?.product_name_en || p?.product_name, (p?.brands || '').split(',')[0]].filter(Boolean).join(', ').slice(0, 60);
  if (k >= 0 && k < 950 && name) { const g = +p.serving_quantity > 0 && +p.serving_quantity < 1500 ? +p.serving_quantity : 100; const o = { id, n: name, cat: 'pack', u: 'serving', g, c: 1, k, p: +N.proteins_100g || 0, cb: +N.carbohydrates_100g || 0, f: +N.fat_100g || 0, q: 0, x: 0, al: '', label: 1 }; await put('own', o); addOwn(o); return use(id); }
  closeOver(); toast(off ? 'I couldn’t reach the packet list, so copy the label in.' : 'That packet isn’t in the list yet, so copy the label in.'); setTimeout(() => ownForm(name, x => cb ? cb(x) : editor({ items: [{ ...mk(x), src: 'fixed' }], ph, t: stamp() }), code), 260);
}

/* ---------- scanner download, settings, backup ---------- */
const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches, isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent);
async function getScanner() {
  const p = popup(`<div style="text-align:center"><div class="spin"></div><h2>Get the photo scanner</h2><p class="src">126 MB, once. Use Wi-Fi and keep this open. After that, scanning is free, works with no signal, and your photos stay on this phone.</p><div class="prog"><i></i></div><p class="src" id="pt">Ready when you are</p><button class="btn" id="dl" style="margin-top:12px">Download</button></div>`);
  p.querySelector('#dl').onclick = async e => { const b = e.target; b.disabled = true; let lock; try { lock = await navigator.wakeLock?.request('screen'); } catch { } try { await fetchScanner((a, z) => { if (!p.isConnected) return; p.querySelector('.prog i').style.width = a / z * 100 + '%'; p.querySelector('#pt').textContent = `${n0(a / 1e6)} of ${n0(z / 1e6)} MB`; }); p.querySelector('#pt').textContent = 'Adding the label reader'; await work('load').then(() => work('reader')).catch(() => { }); closePop(); toast('The scanner is ready. Take a photo of your food.'); render(); } catch (err) { b.disabled = false; b.textContent = 'Try again'; p.querySelector('#pt').textContent = 'The download stopped. It carries on from where it was.'; } finally { lock?.release?.(); } };
}
function install() { popup(`<h2>Put it on your Home Screen</h2><p class="src">Do this first, so your log and the scanner are kept in the app itself.</p><ol class="steps"><li><span>Tap <b>Share</b> ${ic('share')} in Safari. If you don’t see it, tap the three dots first.</span></li><li><span>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</span></li><li><span>Open <b>AK’s Plate</b> from your Home Screen.</span></li></ol><button class="btn alt" id="here">Just look around here</button>`).querySelector('#here').onclick = closePop; }
async function settings() {
  const ready = await scannerReady(), last = await kv('backup'); $('#over').innerHTML = `<div class="ov"><div class="pg"><button class="ic" id="cx" aria-label="Close" style="margin-left:-10px">${ic('x')}</button><h1>Settings</h1>
  <div class="card"><h3>The AI on your phone</h3><p>${ready ? 'Ready, no key needed. It names the food and reads the words on packets, bottles and cans. It runs on this phone, so scans are free and photos never leave it.' : 'Not downloaded yet. 126 MB, once.'}</p>${ready ? '' : '<button class="btn" id="gs">Get the scanner</button>'}</div>
  <div class="card"><h3>Back up your log</h3><p>Your log lives only on this phone. Deleting the app from your Home Screen erases it, so save a copy now and then. ${last ? 'Last backup: ' + new Date(last).toLocaleDateString([], { day: 'numeric', month: 'long' }) + '.' : 'No backup yet.'}</p><button class="btn" id="bk1">Save a backup</button><button class="btn alt" id="bk2">Bring back a backup</button></div>
  <div class="card"><h3>How accurate is it?</h3><p>Every number is an estimate. I checked the scanner on your phone on photos of 656 plates that were weighed food by food, none of which the scanner had learned from. They held about 260 kcal on average.</p>
  <dl class="acc"><dt>Photo only, nothing changed</dt><dd>off by about 85 kcal</dd><dt>You name every food</dt><dd>about 70 kcal</dd><dt>You also weigh it</dt><dd>about 40 kcal</dd><dt>Barcode or packet label</dt><dd>as good as the label</dd></dl>
  <p>With no changes, about 1 plate in 7 was off by double or more. A usual serving size with no look at the photo missed by about 155 kcal on the same plates.</p><p>Those plates were American canteen food seen from a fixed camera. No weighed Malaysian plates were available, so for nasi lemak and friends the real miss is unknown. On 63 photos of Malaysian dishes the first name was right 6 times in 10, and the right one was among the first five 9 times in 10. On 77 photos of gum, sweets, chocolate, crisps, cans and noodle packets it was right first 67 times. On 57 photos of bottles, cans and packets with a brand on them, reading the label brought 22 of 23 zero sugar drinks to nearly 0 kcal. Without it, that was 11.</p><p>The big AI hasn’t been measured this way yet.</p></div>
  <div class="card"><h3>Where the numbers come from</h3><p>Calories per gram come from a food list, not from the AI. The scanner only names the food and judges how much there is. Dishes are worked out from their ingredients with values based on USDA FoodData Central (public domain) through Google’s Nutrition5k dataset (CC BY 4.0), which also taught the scanner about amounts. Packets use Open Food Facts (ODbL); only the barcode number is sent there.</p><p>The scanner is Google’s SigLIP 2 (Apache 2.0) and labels are read with PP-OCRv6 by PaddlePaddle (Apache 2.0), both run with ONNX Runtime (MIT). Calories for brands are typical values, so the barcode or the label itself is closer. Barcodes are read with ZXing (MIT, Apache 2.0). The lettering is Gabarito (OFL).</p></div>
  <div class="card"><h3>Extra AI, only if you want it</h3><p>${AIKEY ? 'On. A large AI model reads your photos, and the scanner on your phone takes over when there’s no signal.' : 'Off, and the app works without it. A large AI model on the internet can read your photos instead. It’s free, but it needs a key of your own from Groq, and Groq’s rules say 18 or older.'}</p>${AIKEY ? '<button class="btn alt" id="aioff">Turn it off and forget the key</button>' : '<label class="fld"><span>Your Groq key</span><input id="aik" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="gsk_"></label><button class="btn" id="aion">Turn it on</button>'}<p>While it’s on, each food photo goes to Groq to be read. Groq says it doesn’t train on them. The key stays on this phone and isn’t in your backup.</p></div>
  <div class="card"><h3>Start over</h3><p>Erases every meal and everything the app has learned from you.</p><button class="btn alt" id="wipe">Erase everything</button></div></div></div>`;
  $('#over .ov').onclick = async e => { const b = e.target.closest('button'); if (!b) return; if (b.id === 'cx') closeOver();
    if (b.id === 'aion') { const k = $('#aik').value.replace(/\s+/g, ''); if (!k) { toast('Paste your key first.'); return; } b.disabled = true; b.textContent = 'Checking'; try { await aiCall('models', null, 12000, k); AIKEY = k; await put('kv', k, 'aikey'); try { const n = await aiPick(); if (n) { AIMODEL = n; await put('kv', n, 'aimodel'); } } catch { } toast('The big AI is on. Take a photo.'); settings(); } catch (err) { b.disabled = false; b.textContent = 'Turn it on'; toast(err.why === 'key' ? 'Groq didn’t accept that key. Copy it again, all of it.' : err.why === 'limit' ? 'Groq says to slow down. Try again in a minute.' : 'I couldn’t reach Groq. Check your signal and try again.'); } }
    if (b.id === 'aioff') { AIKEY = ''; await del('kv', 'aikey'); toast('The big AI is off and the key is gone from this phone.'); settings(); }
    if (b.id === 'gs') getScanner(); if (b.id === 'bk1') backup(); if (b.id === 'bk2') $('#fBak').click(); if (b.id === 'wipe') { const p = popup('<h2>Erase everything?</h2><p class="src">This can’t be undone. Save a backup first if you might want it.</p><button class="btn" id="y" style="margin-top:16px">Erase it all</button><button class="btn alt" id="n" style="margin-top:10px">Keep it</button>'); p.querySelector('#n').onclick = closePop; p.querySelector('#y').onclick = async () => { for (const s of ['meals', 'mem', 'own']) await tx(s, 'readwrite', x => x.clear()); await del('kv', 'aikey'); AIKEY = ''; MEALS = []; MEM = []; OWN = []; rebuild(); closePop(); closeOver(); render(); }; } };
}
const b64 = e => { const q = new Int8Array(e.length); for (let i = 0; i < e.length; i++) q[i] = clamp(Math.round(e[i] * 600), -127, 127); return btoa(String.fromCharCode(...new Uint8Array(q.buffer))); }, unb = s => { const q = new Int8Array(Uint8Array.from(atob(s), c => c.charCodeAt(0)).buffer), e = Float32Array.from(q); let z = 0; for (const v of e) z += v * v; z = Math.sqrt(z) || 1; return e.map(v => v / z); };
async function backup() {
  const j = JSON.stringify({ app: 'aks-plate', v: 1, at: Date.now(), meals: MEALS, own: OWN, mem: MEM.map(m => ({ ...m, e: b64(m.e) })) }), name = `AKs-Plate-backup-${dayKey(Date.now())}.json`, f = new File([j], name, { type: 'application/json' });
  try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f] }); else { const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4); } await put('kv', Date.now(), 'backup'); toast('Backup made. Keep it in Files or send it to yourself.'); } catch (e) { if (e.name !== 'AbortError') toast('The backup didn’t work. Try again.'); }
}
async function restore(file) {
  try { const j = JSON.parse(await file.text()); if (j.app !== 'aks-plate' || !Array.isArray(j.meals)) throw 0; let n = 0; for (const o of j.own || []) if (o && typeof o.id === 'string' && +o.g > 0) { await put('own', o); addOwn(o); } for (const m of j.meals) { if (!m || !m.id || !Array.isArray(m.items) || !/^\d{4}-\d\d-\d\d$/.test(m.day) || (m.ph && !/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(m.ph)) || !/^[a-z0-9]+$/.test(m.id)) continue; m.items = m.items.map(i => ({ ...i, g: +i.g || 0, m: +(i.m ?? 1), k: +i.k || 0, p: +i.p || 0, cb: +i.cb || 0, f: +i.f || 0 })); await put('meals', m); MEALS = MEALS.filter(x => x.id !== m.id); MEALS.push(m); n++; } for (const m of j.mem || []) { const r = { ...m, e: unb(m.e) }; await put('mem', r); MEM = MEM.filter(x => x.id !== r.id); MEM.push(r); } rebuild(); closeOver(); render(); toast(`${n} meals are back.`); } catch { toast('That file isn’t a backup from this app.'); }
}

/* ---------- start ---------- */
document.addEventListener('click', e => { const b = e.target.closest('[data-go],[data-d],[data-meal],[data-day],#gear,#pickCam,#pickLib'); if (!b || b.closest('#over,.dim')) return; const d = b.dataset; if (d.go) go(d.go); else if (d.d) { day = shift(day, +d.d); render(); } else if (d.day) { day = d.day; page = 'home'; scrollTo(0, 0); render(); } else if (d.meal) { const m = MEALS.find(x => x.id === d.meal); if (m) editor({ ...m, items: m.items.map(i => i.id === 'rest' ? gap(i.k) : ({ ...i })) }); } else if (b.id === 'gear') settings(); else { afterCode = null; warm(); $(b.id === 'pickCam' ? '#fCam' : '#fLib').click(); } });
async function warm() { if (await scannerReady()) work('load').then(() => work('reader')).catch(() => { }); }
const readerReady = async () => { try { return !!await (await caches.open('read-v1')).match('model/read/rec.bin'); } catch { return false; } };
for (const id of ['#fCam', '#fLib']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; onPhoto(f); };
$('#fBak').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) restore(f); };
document.addEventListener('visibilitychange', () => { if (!document.hidden && page === 'home' && !$('#over .ov')) { const t = dayKey(Date.now()); if (t !== lastDay) { lastDay = t; day = t; render(); } } }); let lastDay = dayKey(Date.now());
(async () => {
  const [foods, brands] = await Promise.all([fetch('data/foods.json').then(r => r.json()), fetch('data/brands.txt').then(r => r.text()).catch(() => ''), open().then(d => db = d).catch(() => null)]); readFoods(foods.f); NONE = foods.n; if (brands) readBrands(brands);
  if (db) { [MEALS, MEM, OWN] = await Promise.all([all('meals'), all('mem'), all('own')]); OWN.forEach(o => BY[o.id] = o); MEM.sort((a, b) => a.t - b.t); } if (db) { AIKEY = await kv('aikey') || ''; AIMODEL = await kv('aimodel') || AIMODEL; } rebuild(); render();
  if (!db) toast('This browser won’t save a log. Turn off Private Browsing.');
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(r => { r.addEventListener('updatefound', () => { const w = r.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) toast('A new version is ready.', 'Reload', () => { w.postMessage('go'); setTimeout(() => location.reload(), 400); }); }); }); }).catch(() => { });
  if (isIOS() && !standalone()) install(); else if (!await scannerReady() && !await kv('later')) { getScanner(); } else if (await scannerReady() && !await readerReady() && navigator.onLine !== false) work('reader').catch(() => { }); // phones that have the scanner get the label reader by themselves, 8 MB
})();
