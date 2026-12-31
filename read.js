// Reads printed words in a photo (PP-OCRv6 small, Apache 2.0). Plain maths only: find text boxes, straighten each one, decode it.
export function shrink(src, sw, sh, w, h) { // area-average RGBA → RGB floats 0..255
  const o = new Float32Array(w * h * 3), fx = sw / w, fy = sh / h;
  for (let y = 0; y < h; y++) { const y0 = Math.floor(y * fy), y1 = Math.max(y0 + 1, Math.min(sh, Math.ceil((y + 1) * fy))); for (let x = 0; x < w; x++) { const x0 = Math.floor(x * fx), x1 = Math.max(x0 + 1, Math.min(sw, Math.ceil((x + 1) * fx))); let r = 0, g = 0, b = 0, n = 0; for (let j = y0; j < y1; j++) for (let i = x0, p = (j * sw + x0) * 4; i < x1; i++, p += 4) { r += src[p]; g += src[p + 1]; b += src[p + 2]; n++; } const q = (y * w + x) * 3; o[q] = r / n; o[q + 1] = g / n; o[q + 2] = b / n; } }
  return o;
}
function hull(P) { P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = Q => { const h = []; for (const p of Q) { while (h.length > 1 && c(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(P), ...half([...P].reverse())]; }
function rect(P) { // smallest rectangle round the points: centre, half sizes, angle
  const H = hull(P); let best = null; for (let i = 0; i < H.length; i++) { const a = H[i], b = H[(i + 1) % H.length], t = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(t), s = Math.sin(t); let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const p of H) { const u = p[0] * c + p[1] * s, v = -p[0] * s + p[1] * c; if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v; } const A = (u1 - u0) * (v1 - v0); if (!best || A < best.A) { const u = (u0 + u1) / 2, v = (v0 + v1) / 2; best = { A, x: u * c - v * s, y: u * s + v * c, w: (u1 - u0) / 2, h: (v1 - v0) / 2, t }; } }
  while (best.t > Math.PI / 4) { best.t -= Math.PI / 2;[best.w, best.h] = [best.h, best.w]; } while (best.t <= -Math.PI / 4) { best.t += Math.PI / 2;[best.w, best.h] = [best.h, best.w]; } return best;
}
export function boxes(map, w, h, { th = .3, keep = .55, grow = 1.7 } = {}) {
  const seen = new Uint8Array(w * h), out = [], st = new Int32Array(w * h);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || map[s] <= th) continue; let n = 0, k = 0, sum = 0; st[n++] = s; seen[s] = 1; const L = new Map();
    while (k < n) { const p = st[k++], x = p % w, y = (p / w) | 0; sum += map[p]; const e = L.get(y); if (!e) L.set(y, [x, x]); else { if (x < e[0]) e[0] = x; if (x > e[1]) e[1] = x; } for (let dy = -1; dy < 2; dy++) for (let dx = -1; dx < 2; dx++) { const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= w || Y >= h) continue; const q = Y * w + X; if (!seen[q] && map[q] > th) { seen[q] = 1; st[n++] = q; } } }
    if (n < 12 || sum / n < keep) continue; const P = []; for (const [y, [a, b]] of L) P.push([a, y], [b + 1, y], [a, y + 1], [b + 1, y + 1]);
    const r = rect(P); if (Math.min(r.w, r.h) < 1.5) continue; const d = 4 * r.w * r.h * grow / (4 * (r.w + r.h)); r.w += d; r.h += d; r.score = sum / n; out.push(r);
  }
  return out.sort((a, b) => b.w * b.h - a.w * a.h);
}
export function strip(img, sw, sh, r, turn) { // the text box, straightened to 48 high; turn: quarter turns
  let W = r.w, H = r.h, t = r.t; if (turn & 1) [W, H] = [H, W]; t += turn * Math.PI / 2;
  const w = Math.max(16, Math.min(640, Math.round(48 * W / H))), W2 = Math.max(48, Math.ceil(w / 32) * 32), o = new Float32Array(3 * 48 * W2), c = Math.cos(t), s = Math.sin(t), n = W2 * 48, k = 2 * H / 48, m = Math.max(1, Math.min(4, Math.round(k)));
  for (let y = 0; y < 48; y++) for (let x = 0; x < w; x++) { let R = 0, G = 0, B = 0; for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) { const u = ((x + (i + .5) / m) / w * 2 - 1) * W, v = ((y + (j + .5) / m) / 48 * 2 - 1) * H; let X = r.x + u * c - v * s - .5, Y = r.y + u * s + v * c - .5; X = Math.max(0, Math.min(sw - 1.001, X)); Y = Math.max(0, Math.min(sh - 1.001, Y)); const a = X | 0, b = Y | 0, f = X - a, g = Y - b, p = (b * sw + a) * 4, q = p + sw * 4; const w0 = (1 - f) * (1 - g), w1 = f * (1 - g), w2 = (1 - f) * g, w3 = f * g; R += img[p] * w0 + img[p + 4] * w1 + img[q] * w2 + img[q + 4] * w3; G += img[p + 1] * w0 + img[p + 5] * w1 + img[q + 1] * w2 + img[q + 5] * w3; B += img[p + 2] * w0 + img[p + 6] * w1 + img[q + 2] * w2 + img[q + 6] * w3; } const z = m * m * 127.5, e = y * W2 + x; o[e] = B / z - 1; o[e + n] = G / z - 1; o[e + 2 * n] = R / z - 1; }
  return { px: o, w: W2 };
}
export function decode(y, T, C, chars) { let s = '', last = 0, p = 0, n = 0; for (let t = 0; t < T; t++) { let b = 0, m = -1; for (let c = 0, o = t * C; c < C; c++) if (y[o + c] > m) { m = y[o + c]; b = c; } if (b && b !== last) { s += chars[b - 1] ?? ' '; p += m; n++; } last = b; } return { s: s.trim(), p: n ? p / n : 0 }; }
export function quarter(img, w, h) { const o = new Uint8ClampedArray(w * h * 4), a = new Uint32Array(img.buffer, img.byteOffset, w * h), b = new Uint32Array(o.buffer); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) b[x * h + (h - 1 - y)] = a[y * w + x]; return o; } // a quarter turn clockwise, for words running up a bottle
export async function read(img, sw, sh, run, chars, { side = 832, max = 20 } = {}) {
  const q = side / Math.max(sw, sh), w = Math.max(32, Math.round(sw * q / 32) * 32), h = Math.max(32, Math.round(sh * q / 32) * 32), a = shrink(img, sw, sh, w, h), px = new Float32Array(3 * w * h), n = w * h;
  for (let i = 0; i < n; i++) { px[i] = a[i * 3 + 2] / 127.5 - 1; px[i + n] = a[i * 3 + 1] / 127.5 - 1; px[i + 2 * n] = a[i * 3] / 127.5 - 1; }
  const d = await run('det', px, [1, 3, h, w]), B = boxes(d.data, w, h), out = [], fx = sw / w, fy = sh / h;
  for (const r of B.slice(0, max)) {
    const R = { x: r.x * fx, y: r.y * fy, w: r.w * (Math.abs(Math.cos(r.t)) * fx + Math.abs(Math.sin(r.t)) * fy), h: r.h * (Math.abs(Math.cos(r.t)) * fy + Math.abs(Math.sin(r.t)) * fx), t: r.t };
    const go = async turn => { const c = strip(img, sw, sh, R, turn), y = await run('rec', c.px, [1, 3, 48, c.w]); return decode(y.data, y.dims[1], y.dims[2], chars); };
    let best; if (R.h > 1.6 * R.w) { best = await go(1); if (best.p < .93) { const b = await go(3); if (b.p > best.p) best = b; } } else { best = await go(0); if (best.p < .75 && R.w > 2 * R.h) { const b = await go(2); if (b.p > best.p + .1) best = b; } }
    if (best.s && best.p > .5) out.push({ s: best.s, p: best.p, x: R.x / sw, y: R.y / sh, a: 4 * R.w * R.h / (sw * sh), h: 2 * Math.min(R.w, R.h) / Math.max(sw, sh) });
  }
  return out;
}
