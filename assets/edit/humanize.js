// Humanizar: tira o aspecto "plástico" de imagens geradas por IA devolvendo
// o que uma câmera de verdade registra: textura de pele, ruído de sensor,
// luz menos "polida", cor menos perfeita e as imperfeições da lente.
// Não mexe em marcas d'água invisíveis nem tenta enganar detectores: é
// acabamento fotográfico.
//
// Pele (v2): em vez de "ruído por cima", modela o relevo da pele e ilumina:
//  1. tira a microtextura falsa da IA (trama regular, granulado de JPEG),
//     preservando bordas fortes (pelos, pintas, rugas);
//  2. monta um mapa de altura: poros espalhados ao acaso (cavidades com
//     tamanho e profundidade variados) + sulcos finos que se cruzam em
//     losangos, como na pele de verdade + grão fino;
//  3. ilumina esse relevo com a direção de luz da própria foto, com menos
//     contraste no vermelho (a luz se espalha dentro da pele).
// Nada usa grade alinhada aos eixos, então não aparece trama ao dar zoom.
import { g2d, blurCanvas, copyCanvas } from './util.js';

export const zeroHuman = () => ({ spots: 0, degrain: 0, skin: 0, noise: 0, glow: 0, color: 0, lens: 0, hair: 0, seed: 11 });
export const HUMAN_PRESET = { spots: 70, degrain: 55, skin: 55, noise: 18, glow: 35, color: 30, lens: 25, hair: 30 };
export const humanIsIdentity = (h) => !h.spots && !h.degrain && !h.skin && !h.noise && !h.glow && !h.color && !h.lens && !h.hair;

// textura fina medida na pele (níveis): abaixo de LO é pele de borracha, acima de HI é foto real
// (medido: pele de borracha 0,3–0,65; fotos reais 1,8–3,0)
let NEED_LO = 0.7, NEED_HI = 1.8;
export const _calib = (lo, hi) => { NEED_LO = lo; NEED_HI = hi; };
const sstep = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function hashU(ix, iy, seed) {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed + 1, 982451653);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822519);
  return (h ^ (h >>> 15)) >>> 0;
}
const rnd = (ix, iy, seed) => hashU(ix, iy, seed) / 4294967296; // [0, 1)
const gauss = (x, y, seed) => (rnd(x, y, seed) + rnd(x, y, seed + 17) + rnd(x, y, seed + 29) - 1.5) * 2;

// ruído de gradiente (Perlin) sem tabela: suave, sem blocos
const GX = [1, -1, 0, 0, 0.7071, -0.7071, 0.7071, -0.7071];
const GY = [0, 0, 1, -1, 0.7071, 0.7071, -0.7071, -0.7071];
function perlin(x, y, seed) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  let h = hashU(ix, iy, seed) & 7; const a = GX[h] * fx + GY[h] * fy;
  h = hashU(ix + 1, iy, seed) & 7; const b = GX[h] * (fx - 1) + GY[h] * fy;
  h = hashU(ix, iy + 1, seed) & 7; const c = GX[h] * fx + GY[h] * (fy - 1);
  h = hashU(ix + 1, iy + 1, seed) & 7; const d = GX[h] * (fx - 1) + GY[h] * (fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.41;
}

// avalia fn numa grade de passo `step` e devolve uma leitura com interpolação bilinear
function coarse(x0, y0, bw, bh, step, fn) {
  const gw = Math.ceil(bw / step) + 2, gh = Math.ceil(bh / step) + 2;
  const v = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) v[j * gw + i] = fn(x0 + i * step, y0 + j * step);
  const inv = 1 / step;
  return (x, y) => {
    const fx = (x - x0) * inv, fy = (y - y0) * inv;
    const i = Math.min(gw - 2, Math.max(0, fx | 0)), j = Math.min(gh - 2, Math.max(0, fy | 0));
    const tx = fx - i, ty = fy - j, k = j * gw + i;
    const a = v[k] + (v[k + 1] - v[k]) * tx, b = v[k + gw] + (v[k + gw + 1] - v[k + gw]) * tx;
    return a + (b - a) * ty;
  };
}

function maskData(mask, W, H, blurPx) {
  if (!mask) return null;
  const m = copyCanvas(mask, W, H);
  return g2d(blurPx > 0.5 ? blurCanvas(m, blurPx) : m).getImageData(0, 0, W, H).data;
}

// direção de onde vem a luz no rosto (pelo degradê geral da pele)
function lightDir(src, sm, W, H) {
  const s = Math.min(1, 96 / Math.max(W, H));
  const w = Math.max(4, Math.round(W * s)), h = Math.max(4, Math.round(H * s));
  const lum = g2d(blurCanvas(copyCanvas(src, w, h), 3)).getImageData(0, 0, w, h).data;
  let gx = 0, gy = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const X = Math.min(W - 1, Math.round(x / s)), Y = Math.min(H - 1, Math.round(y / s));
    const a = sm[(Y * W + X) * 4 + 3] / 255;
    if (a < 0.5) continue;
    const L = (i) => lum[i] * 0.3 + lum[i + 1] * 0.59 + lum[i + 2] * 0.11;
    const i = (y * w + x) * 4;
    gx += (L(i + 4) - L(i - 4)) * a;
    gy += (L(i + w * 4) - L(i - w * 4)) * a;
  }
  const n = Math.hypot(gx, gy);
  // sem degradê claro: luz de cima e um pouco da esquerda (o mais comum)
  if (n < 1e-3) return [0.45, 0.89];
  return [gx / n, gy / n];
}

// Manchas da IA na pele: pontinhos e contornos brancos brilhantes ("suor"
// desenhado), placas acinzentadas ou esverdeadas. Compara cada pixel com a
// cor da pele em volta (média só da pele, sem os próprios defeitos) e puxa de
// volta o que for bem mais claro e mais branco, ou de cor estranha. O que é
// mais escuro que a pele (pintas, tatuagem, barba, sombra) não é tocado.
function fixSpots(out, img, P, skinC, faceW) {
  const W = img.width, H = img.height, d = img.data;
  const k = P.spots / 100;
  const tight = g2d(copyCanvas(skinC, W, H)).getImageData(0, 0, W, H).data;
  // só dentro da pele (sem vazar para fundo, olhos e dentes, que já ficam fora do recorte)
  const wide = maskData(skinC, W, H, 1);
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (wide[(y * W + x) * 4 + 3] > 3) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return;
  x1 = Math.min(W - 1, x1 + 2); y1 = Math.min(H - 1, y1 + 2);
  const g = g2d(out);
  // média ponderada só pela pele (sem os pixels excluídos), feita em JS com
  // duas passadas de caixa ≈ gaussiana: igual em qualquer navegador (o Safari
  // do iPhone não tem desfoque de canvas)
  const pad = Math.ceil(Math.max(4, faceW / 18) * 2.6);
  const bx0 = Math.max(0, x0 - pad), by0 = Math.max(0, y0 - pad), bx1 = Math.min(W - 1, x1 + pad), by1 = Math.min(H - 1, y1 + pad);
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1, n = bw * bh;
  const weighted = (exclude, r) => {
    const b = Math.max(1, Math.round(r * 1.2));
    const ch = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const p = (y + by0) * W + x + bx0, i = p * 4, j = y * bw + x;
      const a = exclude && exclude[p] ? 0 : tight[i + 3];
      ch[0][j] = d[i] * a; ch[1][j] = d[i + 1] * a; ch[2][j] = d[i + 2] * a; ch[3][j] = a;
    }
    const s = ch.map((c) => boxMean(boxMean(c, bw, bh, b), bw, bh, b));
    const res = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const j = y * bw + x, i = ((y + by0) * W + x + bx0) * 4, a = s[3][j];
      if (a < 0.5) continue;
      res[i] = s[0][j] / a; res[i + 1] = s[1][j] / a; res[i + 2] = s[2][j] / a; res[i + 3] = a;
    }
    return res;
  };
  const lum = (a, i) => a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11;
  const sat = (a, i) => Math.max(a[i], a[i + 1], a[i + 2]) - Math.min(a[i], a[i + 1], a[i + 2]);
  // Escala pequena: o defeito da IA é miúdo e de borda dura; o brilho natural
  // (testa, nariz, maçã do rosto) é largo e suave e não destoa da vizinhança
  const rs = Math.max(1.6, faceW / 70), rl = Math.max(4, faceW / 18);
  const b1 = weighted(null, rs);
  const flag = new Uint8Array(W * H);
  for (let y = y0; y <= y1; y++) for (let x = x0, i = (y * W + x0) * 4; x <= x1; x++, i += 4) {
    if (wide[i + 3] < 3 || b1[i + 3] < 25) continue;
    if (lum(d, i) - lum(b1, i) > 7 + 0.035 * lum(b1, i)) flag[i >> 2] = 1;
  }
  // região do defeito: em volta dos núcleos duros (brilho natural não tem núcleo)
  const near = dilate(flag, W, H, Math.max(1, Math.round(rs * 1.2)));
  // cor da pele sem os defeitos: perto (segue a sombra do rosto) e, onde o
  // defeito é grande demais, de mais longe
  const bs = weighted(near, rs * 2.2), bl = weighted(near, rl);
  const base = new Uint8ClampedArray(d.length);
  const wmap = new Float32Array(W * H), has = new Uint8Array(W * H);
  for (let y = y0; y <= y1; y++) for (let x = x0, i = (y * W + x0) * 4; x <= x1; x++, i += 4) {
    const a = sstep(0.1, 0.5, wide[i + 3] / 255) * k;
    if (a < 0.01 || bl[i + 3] < 12) continue;
    has[i >> 2] = 1;
    const t = sstep(15, 110, bs[i + 3]);
    for (let c = 0; c < 3; c++) base[i + c] = bl[i + c] + (bs[i + c] - bl[i + c]) * t;
    const L = lum(d, i), Lb = lum(base, i);
    const T = 8 + 0.05 * Lb;
    const whiter = sstep(-8, 18, sat(base, i) - sat(d, i));
    // só onde há pele limpa bem perto (faixas e pontinhos); uma área grande de
    // brilho não vira mancha chapada
    let w = near[i >> 2] ? sstep(T * 0.45, T * 1.5, L - Lb) * (0.6 + 0.4 * whiter) * sstep(6, 55, bs[i + 3]) : 0;
    if (L - Lb > -12) {
      // cor estranha: mais cinza, verde ou azulada que a pele (vermelhidão natural fica)
      const c1 = Math.min(0, (d[i] - d[i + 1]) - (base[i] - base[i + 1]));
      const c2 = Math.max(0, (d[i + 2] - (d[i] + d[i + 1]) / 2) - (base[i + 2] - (base[i] + base[i + 1]) / 2));
      w = Math.max(w, sstep(12, 30, Math.hypot(c1, c2)) * 0.75);
    }
    wmap[i >> 2] = Math.min(1, w * a * 1.4);
  }
  // espalha 1 px (pega o halo dos pontinhos) e aplica a cor da pele
  for (let y = Math.max(1, y0); y <= Math.min(H - 2, y1); y++) for (let x = Math.max(1, x0); x <= Math.min(W - 2, x1); x++) {
    const j = y * W + x;
    const i = j * 4;
    if (!has[j]) continue; // sem cor de referência confiável aqui
    const w = Math.max(wmap[j], 0.7 * Math.max(wmap[j - 1], wmap[j + 1], wmap[j - W], wmap[j + W]));
    if (w < 0.01) continue;
    for (let c = 0; c < 3; c++) d[i + c] += (base[i + c] - d[i + c]) * w;
  }
  g.putImageData(img, 0, 0);
}

// soma de caixa (2r+1)² via imagem integral, dentro de uma área bw×bh
function boxMean(src, bw, bh, r) {
  const ii = new Float64Array((bw + 1) * (bh + 1)), out = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) {
    let row = 0;
    for (let x = 0; x < bw; x++) { row += src[y * bw + x]; ii[(y + 1) * (bw + 1) + x + 1] = ii[y * (bw + 1) + x + 1] + row; }
  }
  for (let y = 0; y < bh; y++) {
    const ya = Math.max(0, y - r), yb = Math.min(bh, y + r + 1);
    for (let x = 0; x < bw; x++) {
      const xa = Math.max(0, x - r), xb = Math.min(bw, x + r + 1);
      const s = ii[yb * (bw + 1) + xb] - ii[ya * (bw + 1) + xb] - ii[yb * (bw + 1) + xa] + ii[ya * (bw + 1) + xa];
      out[y * bw + x] = s / ((yb - ya) * (xb - xa));
    }
  }
  return out;
}

// Granulado da IA: a pele sai "de réptil" ou "molhada", com bolinhas em relevo
// e redemoinhos de brilho. Separa três escalas da luminância da pele:
//  fina  (poros, ruído de câmera)            → fica sempre (é o que dá vida)
//  média (bolinhas e redemoinhos da IA)      → é reduzida
//  grande (luz, sombra, contornos do rosto)  → fica (filtro guiado preserva bordas)
// need: quanto a pele está sem textura fina (0 = foto real, 1 = pele de borracha)
// Tudo aqui corta só o que PASSA de um limite (alguns níveis de brilho): a pele
// de verdade quase nunca passa, então foto real fica como está; as bolinhas e
// os fios de brilho da IA passam muito e são cortados.
function degrain(img, P, sm, faceW) {
  const k = P.degrain / 100;
  const W = img.width, H = img.height, d = img.data;
  const r1 = Math.max(1, Math.round(faceW / 420)), r2 = Math.max(3, Math.round(faceW / 38));
  const eps = (16 + 14 * k) ** 2;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (sm[(y * W + x) * 4 + 3] > 3) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return;
  const pad = r2 * 2;
  x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(W - 1, x1 + pad); y1 = Math.min(H - 1, y1 + pad);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, n = bw * bh;
  const I = new Float32Array(n), SAT = new Float32Array(n);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = ((y + y0) * W + x + x0) * 4;
    I[y * bw + x] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
    SAT[y * bw + x] = Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]);
  }
  const mSAT = boxMean(SAT, bw, bh, r2);
  // abertura (erosão + dilatação): o que sobra acima dela são estruturas claras
  // mais finas que 2ρ — bolinhas e fios de brilho "molhado". Bordas e formas
  // grandes passam iguais; o escuro (poro, barba, pinta) nem entra na conta.
  const rho = Math.max(2, Math.round(faceW / 110));
  const OPEN = boxMean(morph(morph(I, bw, bh, rho, false), bw, bh, rho, true), bw, bh, Math.max(1, rho >> 1));
  // tira a escala fina (fica guardada e volta no fim)
  const S1 = boxMean(boxMean(I, bw, bh, r1), bw, bh, r1);
  // base: filtro guiado sobre a imagem sem a escala fina
  const SS = new Float32Array(n);
  for (let j = 0; j < n; j++) SS[j] = S1[j] * S1[j];
  const mI = boxMean(S1, bw, bh, r2), mII = boxMean(SS, bw, bh, r2);
  const A = new Float32Array(n), B = new Float32Array(n);
  for (let j = 0; j < n; j++) {
    const v = Math.max(0, mII[j] - mI[j] * mI[j]), a = v / (v + eps); // variação > eps = borda real
    A[j] = a; B[j] = mI[j] * (1 - a);
  }
  const mA = boxMean(A, bw, bh, r2), mB = boxMean(B, bw, bh, r2);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const j = y * bw + x, i = ((y + y0) * W + x + x0) * 4;
    const a = sm[i + 3] / 255;
    if (a < 0.01) continue;
    const v = I[j], s1 = S1[j], base = mA[j] * s1 + mB[j];
    const band = s1 - base, fine = v - s1;
    // brilho (bolinha, redemoinho) sai mais; escuro forte (barba, pinta) fica
    // escala média: só o excesso acima de 4 níveis (claro) ou 10 (escuro fraco)
    let nb = band;
    if (band > 4) nb = 4 + (band - 4) * (1 - 0.9 * k);
    else if (band < -10) nb = -10 + (band + 10) * (1 - 0.5 * k * (1 - sstep(14, 34, -band)));
    let target = base + nb + fine;
    // brilho "molhado": mais claro E mais branco que a pele em volta. O filtro
    // guiado o protege como se fosse contorno; a cor denuncia que é reflexo.
    const up = s1 - mI[j];
    if (up > 6) {
      const wh = sstep(-4, 22, mSAT[j] - SAT[j]);
      target = Math.min(target, v - (up - 6) * 0.85 * Math.min(1, k * 1.3) * wh);
    }
    // fios e bolinhas de brilho (top-hat): o que passa de 6 níveis sai quase todo
    const top = s1 - OPEN[j];
    if (top > 6) target = Math.min(target, v - (top - 6) * Math.min(0.92, k * 1.5));
    const f = 1 + ((target - v) / Math.max(8, v)) * a;
    d[i] *= f; d[i + 1] *= f; d[i + 2] *= f;
  }
}

// mínimo (erosão) ou máximo (dilatação) num quadrado de raio R — van Herk,
// custo constante por pixel; separável (linhas e depois colunas)
function morph(src, bw, bh, R, isMax) {
  const w = 2 * R + 1, out = new Float32Array(bw * bh), tmp = new Float32Array(bw * bh);
  const n = Math.max(bw, bh), a = new Float32Array(n), g = new Float32Array(n), h = new Float32Array(n);
  const op = isMax ? Math.max : Math.min;
  const pass = (from, to, len, count, idx) => {
    for (let c = 0; c < count; c++) {
      for (let i = 0; i < len; i++) a[i] = from[idx(c, i)];
      for (let i = 0; i < len; i++) g[i] = i % w === 0 ? a[i] : op(g[i - 1], a[i]);
      for (let i = len - 1; i >= 0; i--) h[i] = (i + 1) % w === 0 || i === len - 1 ? a[i] : op(h[i + 1], a[i]);
      for (let i = 0; i < len; i++) to[idx(c, i)] = op(h[Math.max(0, i - R)], g[Math.min(len - 1, i + R)]);
    }
  };
  pass(src, tmp, bw, bh, (y, x) => y * bw + x);
  pass(tmp, out, bh, bw, (x, y) => y * bw + x);
  return out;
}

// textura fina que a pele já tem (média do detalhe de 1-2 px, só na pele)
function fineTexture(img, sm, faceW) {
  const W = img.width, H = img.height, d = img.data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (sm[(y * W + x) * 4 + 3] > 200) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return { e: 0 };
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1, I = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const i = ((y + y0) * W + x + x0) * 4;
    I[y * bw + x] = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
  }
  const b = Math.max(1, Math.round((faceW / 350) * 1.2));
  const F = boxMean(boxMean(I, bw, bh, b), bw, bh, b);
  let s = 0, n = 0;
  for (let y = 0; y < bh; y += 2) for (let x = 0; x < bw; x += 2) {
    const j = y * bw + x, i = ((y + y0) * W + x + x0) * 4;
    if (sm[i + 3] < 200 || I[j] < 40 || I[j] > 235) continue;
    s += Math.min(12, Math.abs(I[j] - F[j])); n++;
  }
  return { e: n ? s / n : 0 };
}

// dilata um mapa 0/1 por um quadrado de raio R (somas acumuladas, rápido)
function dilate(m, W, H, R) {
  const tmp = new Uint8Array(W * H), out = new Uint8Array(W * H), acc = new Int32Array(Math.max(W, H) + 1);
  for (let y = 0; y < H; y++) {
    const o = y * W;
    for (let x = 0; x < W; x++) acc[x + 1] = acc[x] + m[o + x];
    for (let x = 0; x < W; x++) tmp[o + x] = acc[Math.min(W, x + R + 1)] - acc[Math.max(0, x - R)] > 0 ? 1 : 0;
  }
  for (let x = 0; x < W; x++) {
    for (let y = 0; y < H; y++) acc[y + 1] = acc[y] + tmp[y * W + x];
    for (let y = 0; y < H; y++) out[y * W + x] = acc[Math.min(H, y + R + 1)] - acc[Math.max(0, y - R)] > 0 ? 1 : 0;
  }
  return out;
}

function skinTexture(out, img, P, sm, faceW, seed, need) {
  const W = img.width, H = img.height, d = img.data;
  const k = P.skin / 100;
  const sp = Math.max(2.4, faceW / 112); // distância média entre poros
  // área da pele (caixa) para não percorrer a foto toda
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) if (sm[(y * W + x) * 4 + 3] > 3) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  if (x1 < 0) return;
  x0 = Math.max(1, x0 - 3); y0 = Math.max(1, y0 - 3); x1 = Math.min(W - 2, x1 + 3); y1 = Math.min(H - 2, y1 + 3);
  const bw = x1 - x0 + 1, bh = y1 - y0 + 1;

  // 1. tira a microtextura falsa (só o que é fraco; bordas fortes ficam)
  const g = g2d(out);
  g.putImageData(img, 0, 0);
  const fb = g2d(blurCanvas(out, Math.max(0.7, sp * 0.32))).getImageData(0, 0, W, H).data;
  // need (medido antes de tudo): quanto falta de textura. Foto real (ou já
  // tratada) quase não ganha nada: assim não aparecem poros carimbados.
  // limpeza da microtextura falsa: leve, e nenhuma se a pele já é de verdade
  const kill = (P.degrain ? 0.12 + k * 0.25 : 0.3 + k * 0.6) * need;
  for (let y = y0; y <= y1; y++) for (let x = x0, i = (y * W + x0) * 4; x <= x1; x++, i += 4) {
    const a = (sm[i + 3] / 255) * kill;
    if (a < 0.01) continue;
    const dl = (d[i] - fb[i]) * 0.3 + (d[i + 1] - fb[i + 1]) * 0.59 + (d[i + 2] - fb[i + 2]) * 0.11;
    const w = a * Math.exp(-(dl * dl) / 64); // diferença > ~10 níveis = estrutura real, fica
    d[i] += (fb[i] - d[i]) * w; d[i + 1] += (fb[i + 1] - d[i + 1]) * w; d[i + 2] += (fb[i + 2] - d[i + 2]) * w;
  }

  // 2. mapa de altura
  const hgt = new Float32Array(bw * bh);
  // 2a. poros: um por célula (às vezes nenhum), com posição, tamanho, formato
  // e fundura sorteados; a densidade varia em manchas (pele real não é uniforme)
  const fd = 1 / (sp * 7);
  for (let cy = Math.floor(y0 / sp) - 1; cy <= Math.floor(y1 / sp) + 1; cy++) {
    for (let cx = Math.floor(x0 / sp) - 1; cx <= Math.floor(x1 / sp) + 1; cx++) {
      const h1 = hashU(cx, cy, seed + 501);
      const dens = 150 + 95 * perlin(cx * sp * fd, cy * sp * fd, seed + 509);
      if ((h1 & 255) > dens) continue;
      const h2 = hashU(cx, cy, seed + 502), h3 = hashU(cx, cy, seed + 503);
      const px = (cx + (h2 & 0xffff) / 65536) * sp, py = (cy + (h2 >>> 16) / 65536) * sp;
      const big = ((h1 >>> 8) & 255) < 10;
      const r = sp * (0.12 + 0.14 * (((h1 >>> 16) & 255) / 255)) * (big ? 1.35 : 1);
      const dep = 0.35 + 0.5 * (((h1 >>> 24) & 255) / 255);
      const th = (h3 & 0xffff) / 65536 * Math.PI, e = 1 + ((h3 >>> 16) / 65536) * 0.3; // levemente oval
      const ct = Math.cos(th), st = Math.sin(th), ia = 1 / (r * r * e * e), ib = (e * e) / (r * r);
      const R = Math.ceil(r * e * 2.6);
      const ix = Math.round(px), iy = Math.round(py);
      for (let yy = Math.max(y0, iy - R); yy <= Math.min(y1, iy + R); yy++) {
        const dy = yy - py, row = (yy - y0) * bw - x0;
        for (let xx = Math.max(x0, ix - R); xx <= Math.min(x1, ix + R); xx++) {
          const dx = xx - px, u = dx * ct + dy * st, v = -dx * st + dy * ct;
          const q = u * u * ia + v * v * ib;
          if (q < 6.5) hgt[row + xx] -= dep * Math.exp(-q);
        }
      }
    }
  }
  // 2b. sulcos finos em duas direções, entortados pelo rosto (losangos sutis) + grão
  const a1 = 0.55 + (seed % 9) * 0.04, a2 = a1 + 1.15;
  const c1 = Math.cos(a1), s1 = Math.sin(a1), c2 = Math.cos(a2), s2 = Math.sin(a2);
  const fl = 1 / (sp * 1.9), fn = 1 / (sp * 1.1), fg = 1 / (sp * 0.5);
  const warp = coarse(x0, y0, bw, bh, 4, (x, y) => perlin(x / (sp * 9), y / (sp * 9), seed + 599) * sp * 2.2);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    if (sm[(y * W + x) * 4 + 3] < 3) continue;
    const wv = warp(x, y), X = x + wv, Y = y - wv * 0.6;
    const g1 = 1 - Math.min(1, Math.abs(perlin((X * c1 + Y * s1) * fl, (-X * s1 + Y * c1) * fn, seed + 601)) * 3);
    const g2 = 1 - Math.min(1, Math.abs(perlin((X * c2 + Y * s2) * fl, (-X * s2 + Y * c2) * fn, seed + 611)) * 3);
    hgt[(y - y0) * bw + (x - x0)] += -0.06 * (g1 * g1 + g2 * g2) + 0.26 * perlin(x * fg, y * fg, seed + 621) + 0.18 * perlin(x * fg * 2.3, y * fg * 2.3, seed + 623) + 0.12 * (rnd(x, y, seed + 622) - 0.5);
  }

  // 3. ilumina o relevo com a luz da foto
  const [lx, ly] = lightDir(out, sm, W, H);
  const gs = sp * 0.5;
  const fm = 1 / (faceW / 20), fr = 1 / (faceW / 7);
  // camadas suaves (manchas e vermelhidão) calculadas numa grade grossa
  const mot = coarse(x0, y0, bw, bh, 4, (x, y) => perlin(x * fm, y * fm, seed + 701) * 0.6 + perlin(x * fm * 0.45, y * fm * 0.45, seed + 702) * 0.4);
  const redF = coarse(x0, y0, bw, bh, 6, (x, y) => perlin(x * fr, y * fr, seed + 703));
  for (let y = y0 + 1; y < y1; y++) for (let x = x0 + 1, i = (y * W + x) * 4; x < x1; x++, i += 4) {
    const a = (sm[i + 3] / 255) * k * need;
    if (a < 0.01) continue;
    const j = (y - y0) * bw + (x - x0);
    const hv = hgt[j];
    const slope = ((hgt[j + 1] - hgt[j - 1]) * lx + (hgt[j + bw] - hgt[j - bw]) * ly) * gs;
    const L = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
    const vis = 0.3 + 0.9 * sstep(0.08, 0.6, L); // some na sombra, aparece na luz
    // a parede da cavidade virada para a luz escurece do lado oposto (normal · luz)
    let m = (-slope * 0.02 + hv * 0.05) * vis;
    m += mot(x, y) * 0.03; // pele não é lisa por igual
    m *= a;
    const red = redF(x, y) * a; // vermelhidão suave, em manchas grandes
    d[i] = d[i] * (1 + m * 0.72) + red * 4;
    d[i + 1] = d[i + 1] * (1 + m) - red * 1.2;
    d[i + 2] = d[i + 2] * (1 + m * 1.08) - red * 0.6;
  }
}

// ctx: { skin, hair: canvases-máscara (alfa = área), faceW: largura do rosto em px desta imagem }
export function humanize(src, P, ctx = {}) {
  if (humanIsIdentity(P)) return src;
  const W = src.width, H = src.height;
  const S = Math.max(W, H);
  const faceW = ctx.faceW || S / 6;
  const out = copyCanvas(src);
  const g = g2d(out);
  const img = g.getImageData(0, 0, W, H);
  const d = img.data;
  const seed = P.seed || 11;

  // 1. luz menos "polida": menos HDR e menos halo nos realces
  if (P.glow) {
    const k = P.glow / 100;
    const bl = g2d(blurCanvas(src, S / 38)).getImageData(0, 0, W, H).data;
    const hlC = copyCanvas(src, Math.max(1, Math.round(W / 4)), Math.max(1, Math.round(H / 4)));
    const hg = g2d(hlC);
    const hi = hg.getImageData(0, 0, hlC.width, hlC.height);
    for (let i = 0; i < hi.data.length; i += 4) {
      const L = (0.299 * hi.data[i] + 0.587 * hi.data[i + 1] + 0.114 * hi.data[i + 2]) / 255;
      const v = Math.max(0, L - 0.68) * 255 * 2.2;
      hi.data[i] = hi.data[i + 1] = hi.data[i + 2] = v;
    }
    hg.putImageData(hi, 0, 0);
    const glow = g2d(copyCanvas(blurCanvas(hlC, S / 220), W, H)).getImageData(0, 0, W, H).data;
    let mean = 0;
    for (let i = 0; i < d.length; i += 64) mean += 0.299 * bl[i] + 0.587 * bl[i + 1] + 0.114 * bl[i + 2];
    mean /= d.length / 64;
    for (let i = 0; i < d.length; i += 4) {
      for (let c = 0; c < 3; c++) {
        const base = bl[i + c], detail = d[i + c] - base;
        d[i + c] = mean + (base - mean) * (1 + 0.18 * k) + detail * (1 - 0.24 * k) - glow[i] * 0.22 * k;
      }
    }
  }

  // 0. manchas e brilhos falsos na pele (antes de tudo, para o resto partir da pele limpa)
  if (P.spots && ctx.skin) fixSpots(out, img, P, ctx.skin, faceW);

  // 2. pele com relevo de verdade (antes, tira o granulado da IA)
  const sm = (P.skin || P.degrain) && ctx.skin ? maskData(ctx.skin, W, H, Math.max(1, faceW / 120)) : null;
  // quanta textura fina a pele já tem (foto real tem; pele de borracha não)
  if (sm && P.degrain) degrain(img, P, sm, faceW);
  // depois de limpar: quanta textura fina sobrou? Pele lisa (borracha ou cera)
  // ganha poros; pele que ainda tem textura quase não ganha nada
  const fe = sm ? fineTexture(img, sm, faceW).e : 0;
  const need = sm ? 1 - 0.88 * sstep(NEED_LO, NEED_HI, fe) : 1;
  out.refotoFine = fe;
  out.refotoNeed = need; // para conferência nos testes
  if (sm && P.skin) skinTexture(out, img, P, sm, faceW, seed, need);

  // 3. cabelo com fios em vez de massa lisa
  const hm = P.hair ? maskData(ctx.hair, W, H, 1) : null;
  if (hm) {
    const k = P.hair / 100;
    const bh = g2d(blurCanvas(src, Math.max(1, faceW / 300))).getImageData(0, 0, W, H).data;
    // cabelo e barba que já têm fios (foto real) quase não são tocados: mexer
    // neles é o que deixa "pelo de plástico"; só a massa lisa da IA ganha fios
    let es = 0, en = 0;
    for (let i = 0; i < d.length; i += 32) if (hm[i + 3] > 200) {
      es += Math.min(20, Math.abs((d[i] - bh[i]) * 0.3 + (d[i + 1] - bh[i + 1]) * 0.59 + (d[i + 2] - bh[i + 2]) * 0.11)); en++;
    }
    const needH = 1 - 0.9 * sstep(1.5, 5, en ? es / en : 0);
    const fx = 1 / Math.max(1.2, faceW / 260), fy = fx / 6;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const a = (hm[i + 3] / 255) * k * needH;
      if (a < 0.01) continue;
      // variação alongada e multiplicativa (no escuro não vira "areia"), e só um
      // pouco mais de definição dos fios que já existem
      const n = perlin(x * fx, y * fy, seed + 41) * 0.7 + perlin(x * fx * 2.2, y * fy * 2.2, seed + 42) * 0.3;
      const m = 1 + n * 0.1 * a;
      for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] + (d[i + c] - bh[i + c]) * a * 0.18) * m;
    }
  }

  // 4. cor de câmera, não de catálogo
  if (P.color) {
    const k = P.color / 100;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i], gg = d[i + 1], b = d[i + 2];
      const L = 0.299 * r + 0.587 * gg + 0.114 * b;
      const mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), sat = (mx - mn) / 255;
      const cs = 1 - k * (0.07 + 0.3 * sstep(0.25, 0.85, sat));
      r = L + (r - L) * cs; gg = L + (gg - L) * cs; b = L + (b - L) * cs;
      const l = L / 255;
      if (l < 0.5 && b > r) b -= (b - r) * 0.28 * k * (1 - l * 2); // sombras menos "teal"
      if (l > 0.55 && r > b) r -= (r - b) * 0.12 * k * (l - 0.55) * 2.2; // realces menos laranja
      d[i] = r * (1 - 0.025 * k) + 6 * k; d[i + 1] = gg * (1 - 0.025 * k) + 6 * k; d[i + 2] = b * (1 - 0.025 * k) + 6 * k;
    }
  }

  // 5. lente: vinheta, aberração cromática e cantos menos nítidos
  if (P.lens) {
    const k = P.lens / 100;
    const copy = new Uint8ClampedArray(d);
    g.putImageData(img, 0, 0); // o desfoque dos cantos parte do que já foi ajustado
    const soft = g2d(blurCanvas(out, Math.max(1, S / 900))).getImageData(0, 0, W, H).data;
    const cx = W / 2, cy = H / 2, inv = 1 / (cx * cx + cy * cy);
    const ca = 0.0022 * k;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const dx = x - cx, dy = y - cy, r2 = (dx * dx + dy * dy) * inv;
      const sr = 1 + ca * r2, sb = 1 - ca * r2;
      const xr = Math.round(cx + dx * sr), yr = Math.round(cy + dy * sr), xb = Math.round(cx + dx * sb), yb = Math.round(cy + dy * sb);
      if (xr >= 0 && yr >= 0 && xr < W && yr < H) d[i] = copy[(yr * W + xr) * 4];
      if (xb >= 0 && yb >= 0 && xb < W && yb < H) d[i + 2] = copy[(yb * W + xb) * 4 + 2];
      const ws = 0.75 * k * sstep(0.45, 1, r2);
      const vg = 1 - 0.24 * k * sstep(0.3, 1.05, r2);
      for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] * (1 - ws) + soft[i + c] * ws) * vg;
    }
  }

  // 6. ruído de sensor: fino na luminância, cor só em manchas suaves (como celular de verdade)
  if (P.noise) {
    const k = P.noise / 100;
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i += 4) {
      const L = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
      const sh = 1 - Math.min(1, L);
      const amp = k * 12 * (0.3 + 0.9 * sh * Math.sqrt(sh));
      const n = gauss(x, y, seed + 101) * amp;
      const hc = hashU(x, y, seed + 131);
      const cr = ((hc & 0xffff) / 65536 - 0.5) * amp * 0.3, cb = ((hc >>> 16) / 65536 - 0.5) * amp * 0.4;
      d[i] += n + cr;
      d[i + 1] += n - (cr + cb) * 0.4;
      d[i + 2] += n + cb;
    }
  }

  g.putImageData(img, 0, 0);
  return out;
}
