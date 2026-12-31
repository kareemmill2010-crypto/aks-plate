// Runs the food model on the phone. No network calls except loading its own files.
import * as ort from './lib/ort.wasm.bundle.min.mjs';
import { read, quarter } from './read.js';
ort.env.wasm.numThreads = 1;
ort.env.wasm.proxy = false;
ort.env.wasm.wasmPaths = { wasm: new URL('./lib/ort-wasm-simd-threaded.wasm', import.meta.url).href };
const PARTS = 'model-v1';
let sess = null, loading = null, T = null;

async function loadText() {
  if (T) return T;
  const b = await (await fetch('./data/foods.bin')).arrayBuffer();
  const [n, d, nf, nn] = new Uint32Array(b, 0, 4);
  let o = 16; const own = new Uint16Array(b, o, n); o += n * 2; o += (4 - (n * 2) % 4) % 4;
  const norm = new Float32Array(b, o, n); o += n * 4;
  const vec = new Int8Array(b, o, n * d);
  const cnt = new Uint16Array(nn); for (const i of own) cnt[i]++;
  const h = await (await fetch('./data/portion.bin')).arrayBuffer();
  const H = new Uint32Array(h, 0, 3); // in, hidden, out
  let p = 12; const take = k => { const a = new Float32Array(h, p, k); p += k * 4; return a; };
  const head = { nin: H[0], nh: H[1], no: H[2] };
  head.w1 = take(H[0] * H[1]); head.b1 = take(H[1]); head.w2 = take(H[1] * H[2]); head.b2 = take(H[2]);
  return T = { n, d, nf, nn, own, norm, vec, cnt, head };
}
async function load() {
  if (sess) return sess;
  if (loading) return loading;
  loading = (async () => {
    await loadText();
    const c = await caches.open(PARTS);
    const man = await (await c.match('model/manifest.json')).json();
    const buf = new Uint8Array(man.size); let at = 0;
    for (const f of man.parts) { const r = await c.match('model/' + f); if (!r) throw new Error('missing part'); const a = new Uint8Array(await r.arrayBuffer()); buf.set(a, at); at += a.length; }
    if (at !== man.size) throw new Error('bad size');
    sess = await ort.InferenceSession.create(buf, { executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: true });
    return sess;
  })();
  try { return await loading; } finally { loading = null; }
}
async function embed(px) {
  const s = await load();
  const t = new ort.Tensor('float32', px, [1, 3, 256, 256]);
  const r = await s.run({ pixels: t }); const e = Float32Array.from(r.emb.data); t.dispose?.(); r.emb.dispose?.(); return e;
}
function scores(e) { // average of best wording and mean wording, per food
  const { n, d, nn, own, norm, vec, cnt } = T; const mx = new Float32Array(nn).fill(-9), sm = new Float32Array(nn);
  for (let i = 0; i < n; i++) { let s = 0; const o = i * d; for (let k = 0; k < d; k++) s += e[k] * vec[o + k]; s /= norm[i]; const w = own[i]; if (s > mx[w]) mx[w] = s; sm[w] += s; }
  for (let w = 0; w < nn; w++) mx[w] = (mx[w] + sm[w] / cnt[w]) / 2; return mx;
}
function portion(e) { // learned from photos of about 2,600 weighed plates (Nutrition5k): log(grams), log(kcal)
  const h = T.head, a = new Float32Array(h.nh);
  for (let j = 0; j < h.nh; j++) { let s = h.b1[j]; for (let i = 0; i < h.nin; i++) s += e[i] * h.w1[i * h.nh + j]; a[j] = s > 0 ? s : 0; }
  const o = []; for (let k = 0; k < h.no; k++) { let s = h.b2[k]; for (let j = 0; j < h.nh; j++) s += a[j] * h.w2[j * h.no + k]; o.push(s); } return o;
}
// The label reader: two small models, kept apart from the big one so it can be added without a new download of that
let RD = null, rdl = null;
async function reader() {
  if (RD) return RD; if (rdl) return rdl;
  rdl = (async () => { const c = await caches.open('read-v1'), get = async f => { let r = await c.match('model/read/' + f); if (!r) { r = await fetch('model/read/' + f); if (!r.ok) throw new Error('reader ' + r.status); await c.put('model/read/' + f, r.clone()); } return r; };
    const chars = await (await get('chars.json')).json(), o = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' }, det = await ort.InferenceSession.create(new Uint8Array(await (await get('det.bin')).arrayBuffer()), o), rec = await ort.InferenceSession.create(new Uint8Array(await (await get('rec.bin')).arrayBuffer()), o); return RD = { chars, det, rec }; })();
  try { return await rdl; } finally { rdl = null; }
}
async function readWords(px, w, h, how) {
  const R = await reader(), run = async (k, p, dims) => { const s = R[k], t = new ort.Tensor('float32', p, dims), r = await s.run({ [s.inputNames[0]]: t }), o = r[s.outputNames[0]], y = { data: Float32Array.from(o.data), dims: o.dims }; t.dispose?.(); o.dispose?.(); return y; };
  const a = new Uint8ClampedArray(px); return how === 'turn' ? read(quarter(a, w, h), h, w, run, R.chars) : read(a, w, h, run, R.chars, { side: how === 'fine' ? 1216 : 832 });
}
self.onmessage = async ev => {
  const { id, op, px, w, h, how } = ev.data;
  try {
    if (op === 'read') { postMessage({ id, ok: 1, lines: await readWords(px, w, h, how) }); return; }
    if (op === 'reader') { await reader(); postMessage({ id, ok: 1 }); return; }
    if (op === 'load') { await load(); postMessage({ id, ok: 1 }); return; }
    const e = await embed(px); await loadText();
    postMessage({ id, ok: 1, e, s: scores(e), g: portion(e) });
  } catch (err) { postMessage({ id, err: String(err && err.message || err) }); }
};
