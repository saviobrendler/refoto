// Borracha mágica: preenchimento por "PatchMatch" em várias escalas
// (o mesmo princípio do "preenchimento sensível ao conteúdo"). Copia textura
// real de outras partes da própria foto, então não inventa nada. Roda num
// Worker para não travar a tela.
const R = 3; // retalho 7x7
const AREA = (2 * R + 1) * (2 * R + 1);

self.onmessage = (e) => {
  const { id, rgba, mask, w, h } = e.data;
  try {
    const out = inpaint(rgba, mask, w, h, (p) => self.postMessage({ id, progress: p }));
    self.postMessage({ id, result: out }, [out.buffer]);
  } catch (err) {
    self.postMessage({ id, error: String((err && err.message) || err) });
  }
};

function inpaint(rgba, mask, W, H, progress) {
  const img0 = new Float32Array(W * H * 3);
  for (let i = 0; i < W * H; i++) { img0[i * 3] = rgba[i * 4]; img0[i * 3 + 1] = rgba[i * 4 + 1]; img0[i * 3 + 2] = rgba[i * 4 + 2]; }
  const levels = [{ w: W, h: H, img: img0, m: Uint8Array.from(mask) }];
  for (;;) {
    const L = levels[levels.length - 1];
    if (Math.min(L.w, L.h) < 40) break;
    const w2 = L.w >> 1, h2 = L.h >> 1;
    const img = new Float32Array(w2 * h2 * 3), m = new Uint8Array(w2 * h2);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      let n = 0, hole = 0, s0 = 0, s1 = 0, s2 = 0;
      for (let dy = 0; dy < 2; dy++) for (let dx = 0; dx < 2; dx++) {
        const i = (2 * y + dy) * L.w + 2 * x + dx;
        if (L.m[i]) hole = 1; else { n++; s0 += L.img[i * 3]; s1 += L.img[i * 3 + 1]; s2 += L.img[i * 3 + 2]; }
      }
      const j = y * w2 + x;
      m[j] = hole;
      if (n) { img[j * 3] = s0 / n; img[j * 3 + 1] = s1 / n; img[j * 3 + 2] = s2 / n; }
    }
    levels.push({ w: w2, h: h2, img, m });
  }
  const nL = levels.length;
  diffuse(levels[nL - 1]);
  let prev = null;
  const emPlan = levels.map((_, l) => (l === nL - 1 ? 6 : l === 0 ? 2 : 3));
  const total = emPlan.reduce((a, b) => a + b, 0);
  let done = 0;
  for (let l = nL - 1; l >= 0; l--) {
    const L = levels[l];
    if (l < nL - 1) {
      const C = levels[l + 1];
      for (let y = 0; y < L.h; y++) for (let x = 0; x < L.w; x++) {
        const i = y * L.w + x;
        if (!L.m[i]) continue;
        const j = Math.min(C.h - 1, y >> 1) * C.w + Math.min(C.w - 1, x >> 1);
        L.img[i * 3] = C.img[j * 3]; L.img[i * 3 + 1] = C.img[j * 3 + 1]; L.img[i * 3 + 2] = C.img[j * 3 + 2];
      }
    }
    const ctx = prepare(L);
    if (!ctx.sources.length || !ctx.targets.length) { if (l === nL - 1) diffuse(L); done += emPlan[l]; continue; }
    const nnf = new Int32Array(L.w * L.h).fill(-1);
    const nd = new Float32Array(L.w * L.h);
    const S = ctx.sources;
    for (const p of ctx.targets) {
      let q = -1;
      if (prev) {
        const C = levels[l + 1];
        const px = p % L.w, py = (p / L.w) | 0;
        const pc = Math.min(C.h - 1, py >> 1) * C.w + Math.min(C.w - 1, px >> 1);
        const qc = prev[pc];
        if (qc >= 0) {
          const qx = (qc % C.w) * 2 + (px & 1), qy = ((qc / C.w) | 0) * 2 + (py & 1);
          if (qx < L.w && qy < L.h && ctx.valid[qy * L.w + qx]) q = qy * L.w + qx;
        }
      }
      if (q < 0) q = S[(Math.random() * S.length) | 0];
      nnf[p] = q;
    }
    for (let em = 0; em < emPlan[l]; em++) {
      for (const p of ctx.targets) nd[p] = dist(L, p, nnf[p], Infinity);
      for (let it = 0; it < 4; it++) pmPass(L, ctx, nnf, nd, it % 2 === 1);
      vote(L, ctx, nnf, nd);
      done++;
      progress(done / total);
    }
    prev = nnf;
  }
  const out = new Uint8ClampedArray(rgba);
  const F = levels[0];
  for (let i = 0; i < W * H; i++) if (F.m[i]) { out[i * 4] = F.img[i * 3]; out[i * 4 + 1] = F.img[i * 3 + 1]; out[i * 4 + 2] = F.img[i * 3 + 2]; out[i * 4 + 3] = 255; }
  return out;
}

function dilate(m, w, h, r) {
  const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    let run = -1e9;
    for (let x = 0; x < w; x++) { if (m[y * w + x]) run = x; if (x - run <= r) tmp[y * w + x] = 1; }
    run = 1e9;
    for (let x = w - 1; x >= 0; x--) { if (m[y * w + x]) run = x; if (run - x <= r) tmp[y * w + x] = 1; }
  }
  for (let x = 0; x < w; x++) {
    let run = -1e9;
    for (let y = 0; y < h; y++) { if (tmp[y * w + x]) run = y; if (y - run <= r) out[y * w + x] = 1; }
    run = 1e9;
    for (let y = h - 1; y >= 0; y--) { if (tmp[y * w + x]) run = y; if (run - y <= r) out[y * w + x] = 1; }
  }
  return out;
}

function prepare(L) {
  const { w, h, m } = L;
  const dil = dilate(m, w, h, R);
  const valid = new Uint8Array(w * h);
  const sources = [], targets = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (dil[i]) targets.push(i);
    else if (x >= R && x < w - R && y >= R && y < h - R) { valid[i] = 1; sources.push(i); }
  }
  return { valid, sources: Int32Array.from(sources), targets: Int32Array.from(targets) };
}

function dist(L, p, q, best) {
  const w = L.w, h = L.h, img = L.img;
  const px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0;
  let s = 0, n = 0;
  for (let dy = -R; dy <= R; dy++) {
    const y = py + dy;
    if (y < 0 || y >= h) continue;
    const rowA = y * w, rowB = (qy + dy) * w;
    for (let dx = -R; dx <= R; dx++) {
      const x = px + dx;
      if (x < 0 || x >= w) continue;
      const a = (rowA + x) * 3, b = (rowB + qx + dx) * 3;
      const d0 = img[a] - img[b], d1 = img[a + 1] - img[b + 1], d2 = img[a + 2] - img[b + 2];
      s += d0 * d0 + d1 * d1 + d2 * d2;
      n++;
    }
    if (s >= best) return Infinity;
  }
  return n ? (s / n) * AREA : Infinity;
}

function pmPass(L, ctx, nnf, nd, reverse) {
  const { targets, valid } = ctx;
  const w = L.w, N = L.w * L.h;
  const maxR = Math.max(L.w, L.h);
  const n = targets.length;
  const st = reverse ? 1 : -1;
  for (let k = 0; k < n; k++) {
    const p = targets[reverse ? n - 1 - k : k];
    let q = nnf[p], best = nd[p];
    for (const off of [st, st * w]) {
      const nb = p + off;
      if (nb < 0 || nb >= N) continue;
      const qn = nnf[nb];
      if (qn < 0) continue;
      const c = qn - off;
      if (c < 0 || c >= N || !valid[c] || c === q) continue;
      const d = dist(L, p, c, best);
      if (d < best) { best = d; q = c; }
    }
    const qx0 = q % w, qy0 = (q / w) | 0;
    for (let rad = maxR; rad >= 1; rad >>= 1) {
      const cx = qx0 + Math.round((Math.random() * 2 - 1) * rad), cy = qy0 + Math.round((Math.random() * 2 - 1) * rad);
      if (cx < 0 || cy < 0 || cx >= w || cy >= L.h) continue;
      const c = cy * w + cx;
      if (!valid[c]) continue;
      const d = dist(L, p, c, best);
      if (d < best) { best = d; q = c; }
    }
    nnf[p] = q; nd[p] = best;
  }
}

function vote(L, ctx, nnf, nd) {
  const { w, h, img, m } = L;
  const { targets } = ctx;
  const acc = new Float32Array(w * h * 3), ws = new Float32Array(w * h);
  const sample = [];
  for (let k = 0; k < targets.length; k += Math.max(1, (targets.length / 800) | 0)) { const v = nd[targets[k]]; if (isFinite(v)) sample.push(v); }
  sample.sort((a, b) => a - b);
  const s2 = (sample[(sample.length * 0.5) | 0] || 1) + 1;
  for (const p of targets) {
    const q = nnf[p];
    if (q < 0) continue;
    const wgt = Math.exp(-nd[p] / (2 * s2));
    const px = p % w, py = (p / w) | 0, qx = q % w, qy = (q / w) | 0;
    for (let dy = -R; dy <= R; dy++) {
      const y = py + dy;
      if (y < 0 || y >= h) continue;
      for (let dx = -R; dx <= R; dx++) {
        const x = px + dx;
        if (x < 0 || x >= w) continue;
        const i = y * w + x;
        if (!m[i]) continue;
        const j = ((qy + dy) * w + qx + dx) * 3;
        acc[i * 3] += img[j] * wgt; acc[i * 3 + 1] += img[j + 1] * wgt; acc[i * 3 + 2] += img[j + 2] * wgt;
        ws[i] += wgt;
      }
    }
  }
  for (let i = 0; i < w * h; i++) if (m[i] && ws[i] > 0) { img[i * 3] = acc[i * 3] / ws[i]; img[i * 3 + 1] = acc[i * 3 + 1] / ws[i]; img[i * 3 + 2] = acc[i * 3 + 2] / ws[i]; }
}

function diffuse(L) {
  const { w, h, img, m } = L;
  const known = new Uint8Array(w * h);
  let left = 0;
  for (let i = 0; i < w * h; i++) { known[i] = m[i] ? 0 : 1; if (m[i]) left++; }
  if (left === w * h) { img.fill(128); return; }
  let guard = w + h + 5;
  while (left > 0 && guard-- > 0) {
    const add = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (known[i]) continue;
      let n = 0, s0 = 0, s1 = 0, s2 = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const xx = x + dx, yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (!known[j]) continue;
        n++; s0 += img[j * 3]; s1 += img[j * 3 + 1]; s2 += img[j * 3 + 2];
      }
      if (n) { img[i * 3] = s0 / n; img[i * 3 + 1] = s1 / n; img[i * 3 + 2] = s2 / n; add.push(i); }
    }
    for (const i of add) known[i] = 1;
    left -= add.length;
    if (!add.length) break;
  }
  for (let it = 0; it < 40; it++) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (!m[i]) continue;
    let n = 0, s0 = 0, s1 = 0, s2 = 0;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const j = yy * w + xx;
      n++; s0 += img[j * 3]; s1 += img[j * 3 + 1]; s2 += img[j * 3 + 2];
    }
    img[i * 3] = s0 / n; img[i * 3 + 1] = s1 / n; img[i * 3 + 2] = s2 / n;
  }
}
