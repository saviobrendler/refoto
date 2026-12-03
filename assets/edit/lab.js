// "Lab": ferramentas de uma vez só, que reescrevem a foto (com desfazer).
// Algoritmos clássicos de processamento de imagem, rodando no aparelho.
import { makeCanvas, g2d, blurCanvas, copyCanvas } from './util.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Tirar neblina: "dark channel prior" (He et al.)
export function dehaze(src, amount = 0.8) {
  const W = src.width, H = src.height;
  const k = Math.min(1, 640 / Math.max(W, H));
  const sw = Math.max(8, Math.round(W * k)), sh = Math.max(8, Math.round(H * k));
  const small = copyCanvas(src, sw, sh);
  const sd = g2d(small).getImageData(0, 0, sw, sh).data;
  const dark = new Float32Array(sw * sh);
  for (let i = 0; i < sw * sh; i++) dark[i] = Math.min(sd[i * 4], sd[i * 4 + 1], sd[i * 4 + 2]) / 255;
  // mínimo numa janela (erosão separável)
  const r = Math.max(2, Math.round(Math.max(sw, sh) * 0.012));
  const tmp = new Float32Array(sw * sh), dc = new Float32Array(sw * sh);
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let m = 1; for (let d = -r; d <= r; d++) { const xx = clamp(x + d, 0, sw - 1); const v = dark[y * sw + xx]; if (v < m) m = v; } tmp[y * sw + x] = m; }
  for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) { let m = 1; for (let d = -r; d <= r; d++) { const yy = clamp(y + d, 0, sh - 1); const v = tmp[yy * sw + x]; if (v < m) m = v; } dc[y * sw + x] = m; }
  // luz atmosférica: média dos 0,1% mais claros do canal escuro
  const idx = Array.from(dc.keys()).sort((a, b) => dc[b] - dc[a]).slice(0, Math.max(10, Math.round(sw * sh * 0.001)));
  const A = [0, 0, 0];
  for (const i of idx) { A[0] += sd[i * 4]; A[1] += sd[i * 4 + 1]; A[2] += sd[i * 4 + 2]; }
  for (let c = 0; c < 3; c++) A[c] = Math.max(120, A[c] / idx.length) / 255;
  const tC = makeCanvas(sw, sh);
  const tg = g2d(tC);
  const timg = tg.createImageData(sw, sh);
  const Am = Math.max(A[0], A[1], A[2]);
  for (let i = 0; i < sw * sh; i++) {
    const t = 1 - 0.92 * amount * (dc[i] / Am);
    timg.data[i * 4] = timg.data[i * 4 + 1] = timg.data[i * 4 + 2] = clamp(t, 0, 1) * 255;
    timg.data[i * 4 + 3] = 255;
  }
  tg.putImageData(timg, 0, 0);
  const tUp = g2d(copyCanvas(blurCanvas(tC, r * 1.5), W, H)).getImageData(0, 0, W, H).data;
  const out = copyCanvas(src);
  const og = g2d(out);
  const img = og.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < W * H; i++) {
    const t = Math.max(0.18, tUp[i * 4] / 255);
    for (let c = 0; c < 3; c++) {
      const v = d[i * 4 + c] / 255;
      d[i * 4 + c] = clamp(((v - A[c]) / t + A[c]) * 255, 0, 255);
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

// Reduzir ruído: suaviza só diferenças pequenas na luz e bem mais na cor
export function denoise(src, amount = 0.6) {
  const W = src.width, H = src.height;
  const r = Math.max(1, Math.max(W, H) / 900);
  const b1 = g2d(blurCanvas(src, r * (0.8 + amount))).getImageData(0, 0, W, H).data;
  const b2 = g2d(blurCanvas(src, r * 3.5)).getImageData(0, 0, W, H).data;
  const out = copyCanvas(src);
  const og = g2d(out);
  const img = og.getImageData(0, 0, W, H);
  const d = img.data;
  const sig2 = 2 * (14 + amount * 22) ** 2;
  for (let i = 0; i < d.length; i += 4) {
    const Y = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const Yb = 0.299 * b1[i] + 0.587 * b1[i + 1] + 0.114 * b1[i + 2];
    const dy = Yb - Y;
    const wl = amount * 0.9 * Math.exp(-(dy * dy) / sig2);
    const Yn = Y + dy * wl;
    // cor: pega a crominância do desfoque largo
    const Yc = 0.299 * b2[i] + 0.587 * b2[i + 1] + 0.114 * b2[i + 2];
    const wc = Math.min(1, amount * 1.2);
    for (let c = 0; c < 3; c++) {
      const chroma = (d[i + c] - Y) * (1 - wc) + (b2[i + c] - Yc) * wc;
      d[i + c] = clamp(Yn + chroma, 0, 255);
    }
  }
  og.putImageData(img, 0, 0);
  return out;
}

// Ampliar 2x ou 4x: interpolação em etapas + realce de detalhe suave
export function upscale(src, factor = 2) {
  const maxSide = 8192;
  const f = Math.min(factor, maxSide / Math.max(src.width, src.height));
  let c = src;
  let cur = 1;
  while (cur < f - 0.01) {
    const step = Math.min(2, f / cur);
    c = copyCanvas(c, c.width * step, c.height * step);
    cur *= step;
  }
  const W = c.width, H = c.height;
  const bl = g2d(blurCanvas(c, Math.max(1, f * 0.9))).getImageData(0, 0, W, H).data;
  const g = g2d(c);
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) {
    const diff = d[i + k] - bl[i + k];
    d[i + k] = clamp(d[i + k] + diff * 0.7 * Math.min(1, 30 / (Math.abs(diff) + 10)), 0, 255);
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Restaurar foto antiga: tira poeira/arranhões, ruído e devolve cor e contraste
export function restore(src) {
  const W = src.width, H = src.height;
  const c = copyCanvas(src);
  const g = g2d(c);
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const L = new Float32Array(W * H);
  for (let i = 0; i < W * H; i++) L[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  // pontos que fogem muito da mediana 3x3 (em 2 passos de distância) = sujeira
  const R = 2;
  const out = new Uint8ClampedArray(d);
  const win = new Float32Array(9);
  for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) {
    const i = y * W + x;
    let k = 0;
    for (let dy = -R; dy <= R; dy += R) for (let dx = -R; dx <= R; dx += R) win[k++] = L[i + dy * W + dx];
    // mediana de 9 por seleção parcial
    for (let a = 0; a < 5; a++) { let m = a; for (let b = a + 1; b < 9; b++) if (win[b] < win[m]) m = b; const t = win[a]; win[a] = win[m]; win[m] = t; }
    const med = win[4];
    if (Math.abs(L[i] - med) > 38) {
      const k = med / Math.max(1, L[i]);
      for (let ch = 0; ch < 3; ch++) out[i * 4 + ch] = clamp(d[i * 4 + ch] * k, 0, 255);
    }
  }
  img.data.set(out);
  g.putImageData(img, 0, 0);
  let r2 = denoise(c, 0.45);
  // níveis automáticos por canal (desbota e amarela menos)
  const g2 = g2d(r2);
  const im2 = g2.getImageData(0, 0, W, H);
  const d2 = im2.data;
  const lo = [255, 255, 255], hi = [0, 0, 0];
  for (let ch = 0; ch < 3; ch++) {
    const hist = new Uint32Array(256);
    for (let i = ch; i < d2.length; i += 16) hist[d2[i]]++;
    const tot = hist.reduce((a, b) => a + b, 0);
    let acc = 0;
    for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > tot * 0.004) { lo[ch] = v; break; } }
    acc = 0;
    for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > tot * 0.004) { hi[ch] = v; break; } }
  }
  for (let i = 0; i < d2.length; i += 4) {
    for (let ch = 0; ch < 3; ch++) d2[i + ch] = clamp(((d2[i + ch] - lo[ch]) / Math.max(30, hi[ch] - lo[ch])) * 255, 0, 255);
    const Y = 0.299 * d2[i] + 0.587 * d2[i + 1] + 0.114 * d2[i + 2];
    for (let ch = 0; ch < 3; ch++) d2[i + ch] = clamp(Y + (d2[i + ch] - Y) * 1.18, 0, 255);
  }
  g2.putImageData(im2, 0, 0);
  return r2;
}

// ---------- copiar estilo de outra foto (transferência de cor em Lab) ----------
function toLab(r, g, b) {
  const f = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
  const R = f(r), G = f(g), B = f(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047, Y = 0.2126 * R + 0.7152 * G + 0.0722 * B, Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const h = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = h(X), fy = h(Y), fz = h(Z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}
function fromLab(L, a, b) {
  const fy = (L + 16) / 116, fx = fy + a / 500, fz = fy - b / 200;
  const h = (t) => (t ** 3 > 0.008856 ? t ** 3 : (t - 16 / 116) / 7.787);
  const X = h(fx) * 0.95047, Y = h(fy), Z = h(fz) * 1.08883;
  const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z, G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z, B = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  const g = (c) => clamp((c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055) * 255, 0, 255);
  return [g(R), g(G), g(B)];
}
function labStats(canvas) {
  const s = Math.min(1, 300 / Math.max(canvas.width, canvas.height));
  const c = copyCanvas(canvas, canvas.width * s, canvas.height * s);
  const d = g2d(c).getImageData(0, 0, c.width, c.height).data;
  const sum = [0, 0, 0], sq = [0, 0, 0];
  const n = d.length / 4;
  for (let i = 0; i < d.length; i += 4) { const lab = toLab(d[i], d[i + 1], d[i + 2]); for (let k = 0; k < 3; k++) { sum[k] += lab[k]; sq[k] += lab[k] * lab[k]; } }
  const m = sum.map((v) => v / n);
  return { m, s: sq.map((v, k) => Math.sqrt(Math.max(1e-6, v / n - m[k] * m[k]))) };
}
export function styleMatch(src, ref, amount = 0.85) {
  const A = labStats(src), B = labStats(ref);
  const out = copyCanvas(src);
  const g = g2d(out);
  const img = g.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  const gain = [0, 1, 2].map((k) => clamp(B.s[k] / A.s[k], 0.5, 2));
  // tabela por cor (32 níveis por canal) para ser rápido em fotos grandes
  const N = 32, cache = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const key = ((d[i] >> 3) << 10) | ((d[i + 1] >> 3) << 5) | (d[i + 2] >> 3);
    let v = cache.get(key);
    if (!v) {
      const lab = toLab((d[i] >> 3) * 8 + 4, (d[i + 1] >> 3) * 8 + 4, (d[i + 2] >> 3) * 8 + 4);
      const t = lab.map((x, k) => (x - A.m[k]) * gain[k] + B.m[k]);
      t[0] = lab[0] + (t[0] - lab[0]) * 0.8; // preserva parte da luz original
      const rgb = fromLab(...t);
      const o = [(d[i] >> 3) * 8 + 4, (d[i + 1] >> 3) * 8 + 4, (d[i + 2] >> 3) * 8 + 4];
      v = rgb.map((x, k) => x - o[k]);
      cache.set(key, v);
    }
    for (let k = 0; k < 3; k++) d[i + k] = clamp(d[i + k] + v[k] * amount, 0, 255);
  }
  g.putImageData(img, 0, 0);
  return out;
}
