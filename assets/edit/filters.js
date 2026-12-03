// Cor e luz: ajustes básicos, HSL, tom dividido, tom de pele, claridade e
// filtros prontos. Tudo pixel a pixel, em JavaScript puro.

export const ADJ_DEFS = [
  ['exposure', 'Exposição', -100, 100],
  ['contrast', 'Contraste', -100, 100],
  ['highlights', 'Realces', -100, 100],
  ['shadows', 'Sombras', -100, 100],
  ['whites', 'Brancos', -100, 100],
  ['blacks', 'Pretos', -100, 100],
  ['clarity', 'Claridade', -100, 100],
  ['saturation', 'Saturação', -100, 100],
  ['vibrance', 'Vibração', -100, 100],
  ['warmth', 'Temperatura', -100, 100],
  ['tint', 'Tonalidade', -100, 100],
  ['fade', 'Esmaecer', 0, 100],
  ['sharpen', 'Nitidez', 0, 100],
  ['vignette', 'Vinheta', -100, 100],
];
export const HSL_BANDS = [
  ['red', 'Vermelho', 0, '#e5484d'], ['orange', 'Laranja', 30, '#f76b15'], ['yellow', 'Amarelo', 58, '#ffc53d'],
  ['green', 'Verde', 120, '#30a46c'], ['aqua', 'Ciano', 180, '#12a594'], ['blue', 'Azul', 222, '#3e63dd'],
  ['purple', 'Roxo', 272, '#8e4ec6'], ['magenta', 'Magenta', 318, '#d6409f'],
];
export const zeroAdj = () => Object.fromEntries(ADJ_DEFS.map((d) => [d[0], 0]));
export const zeroHsl = () => Object.fromEntries(HSL_BANDS.map((b) => [b[0], [0, 0, 0]]));
export const zeroSplit = () => ({ shHue: 210, shSat: 0, hiHue: 35, hiSat: 0, balance: 0 });
export const zeroSkin = () => ({ hue: 0, sat: 0, lum: 0 });

// Filtros próprios, inspirados em estilos clássicos de filme (nomes próprios)
export const FILTERS = [
  { id: 'none', name: 'Original', group: 'Básico' },
  { id: 'vivid', name: 'Vívido', group: 'Básico', adj: { saturation: 26, vibrance: 22, contrast: 14 } },
  { id: 'clean', name: 'Limpo', group: 'Básico', adj: { exposure: 6, contrast: 8, vibrance: 14, clarity: 10 } },
  { id: 'warm', name: 'Quente', group: 'Básico', adj: { warmth: 38, saturation: 8, exposure: 4 } },
  { id: 'cool', name: 'Frio', group: 'Básico', adj: { warmth: -36, tint: -6, contrast: 6 } },
  { id: 'p400', name: 'Retrato 400', group: 'Filme', adj: { exposure: 6, contrast: -8, saturation: -10, warmth: 10, fade: 12, highlights: -14 }, split: { sh: [0.42, 0.5, 0.56], hi: [0.6, 0.53, 0.45], amt: 0.25 } },
  { id: 'g200', name: 'Dourado 200', group: 'Filme', adj: { warmth: 24, saturation: 6, contrast: 10, fade: 8 }, split: { sh: [0.45, 0.42, 0.4], hi: [0.66, 0.56, 0.38], amt: 0.3 } },
  { id: 'slide', name: 'Diapositivo', group: 'Filme', adj: { contrast: 28, saturation: 24, blacks: -12, warmth: -4 }, split: { sh: [0.36, 0.42, 0.58], hi: [0.56, 0.52, 0.44], amt: 0.2 } },
  { id: 'chrome', name: 'Crômico', group: 'Filme', adj: { contrast: 22, saturation: 10, highlights: -18, shadows: 6 }, hsl: { red: [0, 18, -6], blue: [-6, 16, -10], yellow: [-4, 8, 0] } },
  { id: 'superia', name: 'Verde Superia', group: 'Filme', adj: { contrast: 12, saturation: 4, tint: -10, fade: 8 }, split: { sh: [0.4, 0.52, 0.48], hi: [0.55, 0.56, 0.46], amt: 0.25 } },
  { id: 'expired', name: 'Vencido', group: 'Filme', adj: { fade: 30, saturation: -18, contrast: -10, warmth: 18, tint: 12 }, split: { sh: [0.52, 0.4, 0.5], hi: [0.62, 0.55, 0.4], amt: 0.35 } },
  { id: 'film', name: 'Filme', group: 'Filme', adj: { fade: 30, warmth: 12, saturation: -12, contrast: 8 }, split: { sh: [0.05, 0.25, 0.3], hi: [1, 0.82, 0.55], amt: 0.16 } },
  { id: 'tungsten', name: 'Tungstênio', group: 'Cinema', adj: { warmth: -30, contrast: 14, saturation: -6, fade: 10 }, split: { sh: [0.3, 0.45, 0.62], hi: [0.6, 0.55, 0.48], amt: 0.3 } },
  { id: 'cinema', name: 'Cinema', group: 'Cinema', adj: { contrast: 16, saturation: -6, shadows: -6 }, split: { sh: [0, 0.32, 0.38], hi: [1, 0.72, 0.42], amt: 0.24 } },
  { id: 'noite', name: 'Noite', group: 'Cinema', adj: { exposure: -10, contrast: 20, saturation: -20, warmth: -20, blacks: -10 }, split: { sh: [0.25, 0.4, 0.62], hi: [0.55, 0.52, 0.46], amt: 0.3 } },
  { id: 'sunset', name: 'Pôr do sol', group: 'Cinema', adj: { warmth: 44, tint: 14, highlights: -14, saturation: 10 }, split: { sh: [0.35, 0.1, 0.42], hi: [1, 0.62, 0.3], amt: 0.14 } },
  { id: 'mood', name: 'Ferrugem', group: 'Humor', adj: { exposure: 8, warmth: 22, saturation: -22, contrast: -6, fade: 14 }, hsl: { orange: [-4, -10, 6], blue: [0, -30, 0], green: [10, -30, 0] } },
  { id: 'moss', name: 'Musgo', group: 'Humor', adj: { saturation: -14, contrast: 10, fade: 10, tint: -8 }, hsl: { green: [-12, -18, -10], yellow: [-10, -10, 0], blue: [0, -20, 0] } },
  { id: 'dusk', name: 'Crepúsculo', group: 'Humor', adj: { exposure: -4, contrast: 6, saturation: -12, tint: 16 }, split: { sh: [0.48, 0.38, 0.6], hi: [0.62, 0.5, 0.48], amt: 0.3 } },
  { id: 'pastel', name: 'Pastel', group: 'Humor', adj: { saturation: -28, fade: 38, exposure: 10, contrast: -12 } },
  { id: 'summer', name: 'Verão', group: 'Humor', adj: { exposure: 10, saturation: 22, warmth: 16, highlights: -12 } },
  { id: 'fresh', name: 'Fresco', group: 'Humor', adj: { exposure: 8, tint: -8, vibrance: 24, warmth: -8 } },
  { id: 'drama', name: 'Dramático', group: 'Humor', adj: { contrast: 38, saturation: -18, highlights: -26, shadows: -10, vignette: 42, clarity: 20 } },
  { id: 'duo-azul', name: 'Duotom azul', group: 'Gradação', adj: { saturation: -80, contrast: 12 }, split: { sh: [0.15, 0.3, 0.75], hi: [0.85, 0.85, 0.7], amt: 0.7 } },
  { id: 'duo-ouro', name: 'Duotom ouro', group: 'Gradação', adj: { saturation: -80, contrast: 10 }, split: { sh: [0.3, 0.2, 0.12], hi: [1, 0.85, 0.55], amt: 0.7 } },
  { id: 'cg-verde', name: 'Gradação verde', group: 'Gradação', adj: { contrast: 10 }, split: { sh: [0.25, 0.5, 0.42], hi: [0.6, 0.6, 0.48], amt: 0.4 } },
  { id: 'retro', name: 'Retrô', group: 'Vintage', adj: { fade: 22, contrast: -6, vignette: 32 }, sepia: 0.55 },
  { id: 'sepia', name: 'Sépia', group: 'Vintage', adj: { contrast: 6, fade: 10 }, sepia: 1 },
  { id: '90s', name: 'Anos 90', group: 'Vintage', adj: { saturation: 14, contrast: 18, warmth: 10, fade: 12, tint: 8 }, split: { sh: [0.4, 0.5, 0.45], hi: [0.62, 0.55, 0.42], amt: 0.3 } },
  { id: 'bw', name: 'P&B', group: 'P&B', adj: { saturation: -100, contrast: 14 } },
  { id: 'bw-soft', name: 'P&B suave', group: 'P&B', adj: { saturation: -100, contrast: -10, fade: 24, exposure: 6 } },
  { id: 'noir', name: 'Noir', group: 'P&B', adj: { saturation: -100, contrast: 48, vignette: 40, blacks: -16 } },
  { id: 'bw-warm', name: 'P&B quente', group: 'P&B', adj: { saturation: -100, contrast: 18 }, sepia: 0.3 },
];

const ADJ_KEYS = ADJ_DEFS.map((d) => d[0]);

// Soma ajustes do usuário com os do filtro, na intensidade escolhida
export function effective(state) {
  const { adj, filter = 'none', amount = 100, auto = null, hsl, split, skin } = state;
  const f = FILTERS.find((x) => x.id === filter) || FILTERS[0];
  const a = amount / 100;
  const P = { ...adj };
  for (const [k, v] of Object.entries(f.adj || {})) P[k] = (P[k] || 0) + v * a;
  P.sepia = (f.sepia || 0) * a;
  P.split = f.split ? { ...f.split, amt: f.split.amt * a } : null;
  const H = zeroHsl();
  for (const [k, v] of Object.entries(hsl || {})) H[k] = [...v];
  for (const [k, v] of Object.entries(f.hsl || {})) H[k] = H[k].map((x, i) => x + v[i] * a);
  P.hsl = Object.values(H).some((v) => v[0] || v[1] || v[2]) ? H : null;
  P.userSplit = split && (split.shSat || split.hiSat) ? split : null;
  P.skin = skin && (skin.hue || skin.sat || skin.lum) ? skin : null;
  P.auto = auto;
  return P;
}

export const isIdentity = (P) => !P.auto && !P.sepia && !P.split && !P.hsl && !P.userSplit && !P.skin && ADJ_KEYS.every((k) => !P[k]);
export const needsClarity = (P) => !!P.clarity;

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const sstep = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

function hue2rgb(h) {
  const f = (n) => { const k = (n + h / 30) % 12; return 0.5 - 0.5 * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}

function rgb2hsl(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn;
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  let h;
  if (mx === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}
function hsl2rgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return [r + m, g + m, b + m];
}
const hueDist = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

// Ajuste automático: estica o histograma e neutraliza metade da dominante de cor
export function autoParams(imageData) {
  const d = imageData.data, n = d.length / 4;
  const hist = new Uint32Array(256);
  let sr = 0, sg = 0, sb = 0, cnt = 0;
  const step = Math.max(1, Math.floor(n / 200000));
  for (let i = 0; i < n; i += step) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const L = (0.2126 * r + 0.7152 * g + 0.0722 * b) | 0;
    hist[L]++;
    if (L > 40 && L < 220) { sr += r; sg += g; sb += b; cnt++; }
  }
  const total = hist.reduce((a, b) => a + b, 0);
  let acc = 0, lo = 0, hi = 255;
  for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc > total * 0.005) { lo = i; break; } }
  acc = 0;
  for (let i = 255; i >= 0; i--) { acc += hist[i]; if (acc > total * 0.005) { hi = i; break; } }
  lo = Math.min(lo, 40) / 255; hi = Math.max(hi, 200) / 255;
  let gains = [1, 1, 1];
  if (cnt) { const m = (sr + sg + sb) / 3 / cnt; gains = [sr, sg, sb].map((s) => 1 + ((m / (s / cnt)) - 1) * 0.5); }
  return { lo, hi, gains };
}

// Aplica tudo sobre um ImageData. blur = ImageData levemente desfocado
// (nitidez), blurL = bem desfocado (claridade). Ambos opcionais.
export function applyTone(img, P, blur = null, blurL = null) {
  const d = img.data, w = img.width, h = img.height;
  const bd = blur ? blur.data : null, bl = blurL ? blurL.data : null;
  const ex = Math.pow(2, (P.exposure || 0) / 100);
  const c = (P.contrast || 0) / 100;
  const cf = 1 + c * (c > 0 ? 0.9 : 0.7);
  const sat = Math.max(0, 1 + (P.saturation || 0) / 100);
  const vib = (P.vibrance || 0) / 100;
  const warm = (P.warmth || 0) / 100, tint = (P.tint || 0) / 100;
  const fade = (P.fade || 0) / 100;
  const sh = (P.shadows || 0) / 100, hiA = (P.highlights || 0) / 100;
  const wh = (P.whites || 0) / 100, bk = (P.blacks || 0) / 100;
  const clar = (P.clarity || 0) / 100 * 0.9;
  const vig = (P.vignette || 0) / 100;
  const sharp = (P.sharpen || 0) / 100 * 1.6;
  const sep = P.sepia || 0, sp = P.split, au = P.auto;
  const us = P.userSplit;
  const usSh = us ? hue2rgb(us.shHue) : null, usHi = us ? hue2rgb(us.hiHue) : null;
  const usBal = us ? us.balance / 100 : 0;
  const hsl = P.hsl ? HSL_BANDS.map(([k, , center]) => [center, ...P.hsl[k].map((v) => v / 100)]) : null;
  const skin = P.skin ? [P.skin.hue / 100, P.skin.sat / 100, P.skin.lum / 100] : null;
  const cx = w / 2, cy = h / 2, inv = 1 / (cx * cx + cy * cy);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i += 4) {
      let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;
      if (bd && sharp) { r += sharp * (r - bd[i] / 255); g += sharp * (g - bd[i + 1] / 255); b += sharp * (b - bd[i + 2] / 255); }
      if (bl && clar) {
        const L0 = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const k = clar * 4 * L0 * (1 - L0);
        r += k * (r - bl[i] / 255); g += k * (g - bl[i + 1] / 255); b += k * (b - bl[i + 2] / 255);
      }
      if (au) { const k = 1 / (au.hi - au.lo); r = (r * au.gains[0] - au.lo) * k; g = (g * au.gains[1] - au.lo) * k; b = (b * au.gains[2] - au.lo) * k; }
      r *= ex; g *= ex; b *= ex;
      r += warm * 0.07 + tint * 0.025; g -= tint * 0.05; b += -warm * 0.07 + tint * 0.025;
      let L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      if (sh || hiA || wh || bk) {
        const ws = 1 - sstep(0, 0.6, L), whh = sstep(0.4, 1, L);
        const dd = sh * 0.3 * ws + hiA * 0.3 * whh + wh * 0.25 * sstep(0.7, 1, L) + bk * 0.2 * (1 - sstep(0, 0.3, L));
        r += dd; g += dd; b += dd;
      }
      if (cf !== 1) { r = (r - 0.5) * cf + 0.5; g = (g - 0.5) * cf + 0.5; b = (b - 0.5) * cf + 0.5; }
      if (hsl || skin) {
        let [hh, ss, ll] = rgb2hsl(clamp01(r), clamp01(g), clamp01(b));
        if (ss > 0.02) {
          let dh = 0, ds = 0, dl = 0;
          if (hsl) for (const [center, vh, vs, vl] of hsl) {
            if (!vh && !vs && !vl) continue;
            const wgt = Math.max(0, 1 - hueDist(hh, center) / 38);
            if (!wgt) continue;
            dh += vh * 24 * wgt; ds += vs * wgt; dl += vl * 0.25 * wgt;
          }
          if (skin) {
            const wgt = Math.max(0, 1 - hueDist(hh, 24) / 26) * sstep(0.08, 0.25, ss) * (1 - sstep(0.75, 0.95, ss));
            dh += skin[0] * 14 * wgt; ds += skin[1] * 0.7 * wgt; dl += skin[2] * 0.15 * wgt;
          }
          if (dh || ds || dl) {
            hh += dh; ss = clamp01(ss * (1 + ds)); ll = clamp01(ll + dl * ss);
            [r, g, b] = hsl2rgb(hh, ss, ll);
          }
        }
      }
      if (sat !== 1 || vib) {
        L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
        const k = sat + (vib > 0 ? vib * (1 - (mx - mn)) : vib);
        r = L + (r - L) * k; g = L + (g - L) * k; b = L + (b - L) * k;
      }
      if (sep) {
        const sr = 0.393 * r + 0.769 * g + 0.189 * b, sg = 0.349 * r + 0.686 * g + 0.168 * b, sb = 0.272 * r + 0.534 * g + 0.131 * b;
        r += (sr - r) * sep; g += (sg - g) * sep; b += (sb - b) * sep;
      }
      if (sp || us) {
        L = clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
        if (sp) {
          const a = sp.amt, ls = (1 - L) * a, lh = L * a;
          r += (sp.sh[0] - 0.5) * ls + (sp.hi[0] - 0.5) * lh;
          g += (sp.sh[1] - 0.5) * ls + (sp.hi[1] - 0.5) * lh;
          b += (sp.sh[2] - 0.5) * ls + (sp.hi[2] - 0.5) * lh;
        }
        if (us) {
          const pivot = 0.5 + usBal * 0.35;
          const ws = (1 - sstep(0, pivot + 0.2, L)) * (us.shSat / 100) * 0.5, whh = sstep(pivot - 0.2, 1, L) * (us.hiSat / 100) * 0.5;
          r += (usSh[0] - 0.5) * ws + (usHi[0] - 0.5) * whh;
          g += (usSh[1] - 0.5) * ws + (usHi[1] - 0.5) * whh;
          b += (usSh[2] - 0.5) * ws + (usHi[2] - 0.5) * whh;
        }
      }
      if (fade) { r = r * (1 - fade * 0.22) + fade * 0.1; g = g * (1 - fade * 0.22) + fade * 0.1; b = b * (1 - fade * 0.22) + fade * 0.1; }
      if (vig) {
        const dx = x - cx, dy = y - cy;
        const f = 1 - vig * 0.62 * sstep(0.2, 1, (dx * dx + dy * dy) * inv);
        r *= f; g *= f; b *= f;
      }
      d[i] = clamp01(r) * 255; d[i + 1] = clamp01(g) * 255; d[i + 2] = clamp01(b) * 255;
    }
  }
  return img;
}

// LUT 3D: o mesmo visual aplicado rápido em vídeo e na câmera ao vivo.
// Não inclui o que depende de vizinhança (nitidez, claridade, vinheta).
export function buildLUT(P, N = 25) {
  const Q = { ...P, sharpen: 0, clarity: 0, vignette: 0 };
  const img = new ImageData(N * N, N);
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const i = ((g) * N * N + b * N + r) * 4;
    img.data[i] = (r / (N - 1)) * 255; img.data[i + 1] = (g / (N - 1)) * 255; img.data[i + 2] = (b / (N - 1)) * 255; img.data[i + 3] = 255;
  }
  applyTone(img, Q);
  const lut = new Uint8ClampedArray(N * N * N * 3);
  for (let b = 0; b < N; b++) for (let g = 0; g < N; g++) for (let r = 0; r < N; r++) {
    const i = (g * N * N + b * N + r) * 4, j = ((b * N + g) * N + r) * 3;
    lut[j] = img.data[i]; lut[j + 1] = img.data[i + 1]; lut[j + 2] = img.data[i + 2];
  }
  return { lut, N };
}

// Interpolação trilinear: sem degraus nos degradês
export function applyLUT(img, { lut, N }) {
  const d = img.data, s = (N - 1) / 255, N2 = N * N, M = N - 1;
  for (let i = 0; i < d.length; i += 4) {
    const fr = d[i] * s, fg = d[i + 1] * s, fb = d[i + 2] * s;
    const r0 = fr | 0, g0 = fg | 0, b0 = fb | 0;
    const r1 = r0 < M ? r0 + 1 : r0, g1 = g0 < M ? g0 + 1 : g0, b1 = b0 < M ? b0 + 1 : b0;
    const tr = fr - r0, tg = fg - g0, tb = fb - b0;
    const i000 = (b0 * N2 + g0 * N + r0) * 3, i100 = (b0 * N2 + g0 * N + r1) * 3, i010 = (b0 * N2 + g1 * N + r0) * 3, i110 = (b0 * N2 + g1 * N + r1) * 3;
    const i001 = (b1 * N2 + g0 * N + r0) * 3, i101 = (b1 * N2 + g0 * N + r1) * 3, i011 = (b1 * N2 + g1 * N + r0) * 3, i111 = (b1 * N2 + g1 * N + r1) * 3;
    for (let c = 0; c < 3; c++) {
      const a = lut[i000 + c] + (lut[i100 + c] - lut[i000 + c]) * tr;
      const bb = lut[i010 + c] + (lut[i110 + c] - lut[i010 + c]) * tr;
      const cc = lut[i001 + c] + (lut[i101 + c] - lut[i001 + c]) * tr;
      const dd = lut[i011 + c] + (lut[i111 + c] - lut[i011 + c]) * tr;
      const e = a + (bb - a) * tg, f = cc + (dd - cc) * tg;
      d[i + c] = e + (f - e) * tb;
    }
  }
  return img;
}
