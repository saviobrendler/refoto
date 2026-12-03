// Refoto — motor de retoque que roda 100% no navegador.
// Detecta rostos com o MediaPipe Face Landmarker (modelo aberto do Google),
// avalia olhos/sorriso/nitidez e troca olhos, boca ou o rosto inteiro usando
// as suas próprias fotos de referência. Nenhuma imagem sai do aparelho.

const VISION_VER = '0.10.14';
const VISION_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VISION_VER}`;
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

// Índices da malha de 478 pontos do MediaPipe
export const IDX = {
  eyeL: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  eyeR: [362, 382, 381, 380, 374, 373, 390, 249, 263, 466, 388, 387, 386, 385, 384, 398],
  lips: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185],
  lipsInner: [78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308, 324, 318, 402, 317, 14, 87, 178, 88, 95],
  browL: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  browR: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
  oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  stable: [1, 4, 6, 168, 197, 195, 5, 2, 98, 327, 33, 133, 362, 263, 234, 454, 93, 323, 132, 361, 58, 288, 172, 397, 136, 365, 150, 379, 152, 10, 109, 338, 67, 297, 21, 251, 127, 356, 162, 389],
};

// Cada parte é alinhada só por pontos que não mudam com a expressão
// (cantos dos olhos, nariz, bochechas), para que um olho aberto não seja
// "achatado" na forma do olho fechado.
const PARTS = {
  eyeL: { poly: IDX.eyeL, anchors: [33, 133, 130, 243, 168, 6, 117, 119, 101], sx: 1.4, sy: 2.1, size: [33, 133], feather: 0.26 },
  eyeR: { poly: IDX.eyeR, anchors: [263, 362, 359, 463, 168, 6, 346, 348, 330], sx: 1.4, sy: 2.1, size: [362, 263], feather: 0.26 },
  mouth: { poly: IDX.lips, anchors: [2, 98, 327, 164, 205, 425, 206, 426, 1], sx: 1.28, sy: 1.6, size: [61, 291], feather: 0.22 },
  face: { poly: IDX.oval, anchors: [234, 454, 10, 152, 1, 168, 6, 33, 263, 133, 362], sx: 0.86, sy: 0.86, size: [234, 454], feather: 0.075 },
};

export const REGIONS = {
  eyes: { parts: ['eyeL', 'eyeR'], label: 'Olhos' },
  mouth: { parts: ['mouth'], label: 'Sorriso' },
  'eyes+mouth': { parts: ['eyeL', 'eyeR', 'mouth'], label: 'Olhos + sorriso' },
  face: { parts: ['face'], label: 'Rosto inteiro' },
};
const FIX_REGIONS = ['eyes', 'mouth', 'eyes+mouth', 'face'];

// ---------- utilidades ----------
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
const ctx2d = (c, opts) => c.getContext('2d', opts);

// ---------- modelo ----------
let landmarkerPromise = null;
export function loadModel() {
  if (!landmarkerPromise) {
    landmarkerPromise = (async () => {
      const vision = await import(/* @vite-ignore */ `${VISION_BASE}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${VISION_BASE}/wasm`);
      const make = (delegate) => vision.FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: MODEL_URL, delegate },
        runningMode: 'IMAGE',
        numFaces: 20,
        outputFaceBlendshapes: true,
        minFaceDetectionConfidence: 0.35,
        minFacePresenceConfidence: 0.35,
      });
      try { return await make('GPU'); }
      catch (e) { console.warn('[refoto] GPU indisponível, usando CPU', e); return await make('CPU'); }
    })().catch((e) => { landmarkerPromise = null; throw e; });
  }
  return landmarkerPromise;
}

// ---------- recorte de pessoa (fundo) ----------
// Modelo aberto "selfie multiclass" do MediaPipe: separa fundo, cabelo,
// pele, roupa. Usado para remover, desfocar ou trocar o fundo.
const SEG_MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite';
let segmenterPromise = null;
export function loadSegmenter() {
  if (!segmenterPromise) {
    segmenterPromise = (async () => {
      const vision = await import(/* @vite-ignore */ `${VISION_BASE}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${VISION_BASE}/wasm`);
      const make = (delegate) => vision.ImageSegmenter.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: SEG_MODEL_URL, delegate },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });
      try { return await make('GPU'); }
      catch (e) { console.warn('[refoto] GPU indisponível no recorte, usando CPU', e); return await make('CPU'); }
    })().catch((e) => { segmenterPromise = null; throw e; });
  }
  return segmenterPromise;
}

// Classes do modelo: 0 fundo, 1 cabelo, 2 pele do corpo, 3 pele do rosto,
// 4 roupa, 5 outros. Devolve as confianças de cada classe por pixel.
export async function segmentClasses(canvas, maxSide = 1024) {
  const seg = await loadSegmenter();
  const s = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
  let input = canvas;
  if (s < 1) {
    input = makeCanvas(canvas.width * s, canvas.height * s);
    const g = ctx2d(input);
    g.imageSmoothingQuality = 'high';
    g.drawImage(canvas, 0, 0, input.width, input.height);
  }
  const res = seg.segment(input);
  const w = res.confidenceMasks[0].width, h = res.confidenceMasks[0].height;
  const maps = res.confidenceMasks.map((m) => Float32Array.from(m.getAsFloat32Array()));
  if (res.close) res.close();
  return { w, h, maps };
}

// Devolve a chance de cada pixel ser pessoa (0..1), no tamanho do canvas
export async function segmentPerson(canvas) {
  const seg = await loadSegmenter();
  const res = seg.segment(canvas);
  const bgMask = res.confidenceMasks[0];
  const w = bgMask.width, h = bgMask.height;
  const bg = bgMask.getAsFloat32Array();
  const fg = new Float32Array(w * h);
  for (let i = 0; i < fg.length; i++) fg[i] = 1 - bg[i];
  if (res.close) res.close();
  return { w, h, fg };
}

// ---------- imagens ----------
export async function loadImage(file, maxSide = 3200) {
  let bmp;
  try {
    bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    bmp = await new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => res(img);
      img.onerror = () => rej(new Error('Formato de imagem não suportado neste navegador (HEIC? converta para JPG).'));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = bmp.width || bmp.naturalWidth, h = bmp.height || bmp.naturalHeight;
  const s = Math.min(1, maxSide / Math.max(w, h));
  const c = makeCanvas(w * s, h * s);
  ctx2d(c).drawImage(bmp, 0, 0, c.width, c.height);
  if (bmp.close) bmp.close();
  return c;
}

// ---------- detecção ----------
export async function detectFaces(img) {
  const lm = await loadModel();
  const W = img.width, H = img.height;
  const raw = [];
  const run = (rect, isTile) => {
    let src = img;
    if (isTile) {
      src = makeCanvas(rect.w, rect.h);
      ctx2d(src).drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, src.width, src.height);
    }
    const r = lm.detect(src);
    r.faceLandmarks.forEach((pts, i) => {
      const P = pts.map((p) => ({ x: rect.x + p.x * rect.w, y: rect.y + p.y * rect.h, z: p.z * rect.w }));
      const bs = {};
      (r.faceBlendshapes?.[i]?.categories || []).forEach((c) => { bs[c.categoryName] = c.score; });
      const box = bbox(P);
      if (isTile) {
        // rosto cortado na borda do pedaço gera pontos ruins: descarta
        const m = 0.02 * Math.max(rect.w, rect.h);
        if (box.x < rect.x + m || box.y < rect.y + m || box.x + box.w > rect.x + rect.w - m || box.y + box.h > rect.y + rect.h - m) return;
      }
      raw.push({ pts: P, bs, box });
    });
  };
  run({ x: 0, y: 0, w: W, h: H }, false);
  // fotos grandes de grupo: o detector perde rostos pequenos, então também
  // procura em 4 pedaços sobrepostos
  if (Math.max(W, H) > 1400) {
    const tw = Math.round(W * 0.6), th = Math.round(H * 0.6);
    for (const x of [0, W - tw]) for (const y of [0, H - th]) run({ x, y, w: tw, h: th }, true);
  }
  const faces = [];
  for (const f of raw) {
    const c = { x: f.box.x + f.box.w / 2, y: f.box.y + f.box.h / 2 };
    const dup = faces.find((g) => Math.hypot(g.box.x + g.box.w / 2 - c.x, g.box.y + g.box.h / 2 - c.y) < 0.4 * Math.max(g.box.w, f.box.w));
    if (!dup) faces.push(f);
  }
  faces.sort((a, b) => a.box.x - b.box.x);
  return faces.map((f, i) => analyze(img, f, i));
}

function bbox(P) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of P) { if (p.x < x0) x0 = p.x; if (p.y < y0) y0 = p.y; if (p.x > x1) x1 = p.x; if (p.y > y1) y1 = p.y; }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function analyze(img, f, index) {
  const p = f.pts, bs = f.bs;
  const earL = dist(p[159], p[145]) / Math.max(1e-6, dist(p[33], p[133]));
  const earR = dist(p[386], p[374]) / Math.max(1e-6, dist(p[362], p[263]));
  const earScore = (e) => clamp((e - 0.1) / (0.24 - 0.1));
  const blink = Math.max(bs.eyeBlinkLeft ?? 0, bs.eyeBlinkRight ?? 0);
  const eyesOpen = 0.5 * (1 - blink) + 0.5 * earScore(Math.min(earL, earR));
  const smile = ((bs.mouthSmileLeft ?? 0) + (bs.mouthSmileRight ?? 0)) / 2;
  const span = p[454].x - p[234].x;
  const yaw = span ? ((p[1].x - p[234].x) / span - 0.5) * 2 : 0;
  const roll = Math.atan2(p[263].y - p[33].y, p[263].x - p[33].x);
  const eyeMidY = (p[33].y + p[263].y) / 2;
  const pitch = (p[1].y - eyeMidY) / Math.max(1e-6, p[152].y - eyeMidY);
  const sharpVar = sharpness(img, f.box);
  const sharp = clamp((Math.log10(Math.max(1, sharpVar)) - 1.2) / 1.3);
  const quality = 0.55 * eyesOpen + 0.25 * Math.min(1, smile * 1.6) + 0.2 * sharp;
  const issues = [];
  if (eyesOpen < 0.45) issues.push({ key: 'eyes', label: 'Olhos fechados' });
  else if (eyesOpen < 0.65) issues.push({ key: 'eyes', label: 'Olhos semicerrados' });
  if (smile < 0.15) issues.push({ key: 'mouth', label: 'Sem sorriso', soft: true });
  if (sharp < 0.25) issues.push({ key: 'blur', label: 'Rosto tremido', soft: true });
  return {
    index, pts: p, bs, box: f.box,
    cx: (f.box.x + f.box.w / 2) / img.width, cy: (f.box.y + f.box.h / 2) / img.height,
    eyesOpen, smile, yaw, roll, pitch, sharp, quality, issues,
    desc: descriptor(p, roll),
  };
}

function sharpness(img, box) {
  const S = 96;
  const c = makeCanvas(S, S);
  const g = ctx2d(c, { willReadFrequently: true });
  g.drawImage(img, box.x, box.y, Math.max(1, box.w), Math.max(1, box.h), 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S).data;
  const gray = new Float32Array(S * S);
  for (let i = 0; i < S * S; i++) gray[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
  let sum = 0, sum2 = 0, n = 0;
  for (let y = 1; y < S - 1; y++) for (let x = 1; x < S - 1; x++) {
    const i = y * S + x;
    const l = 4 * gray[i] - gray[i - 1] - gray[i + 1] - gray[i - S] - gray[i + S];
    sum += l; sum2 += l * l; n++;
  }
  const m = sum / n;
  return sum2 / n - m * m;
}

// Forma do rosto normalizada (sem posição, escala e inclinação): ajuda a
// achar a mesma pessoa nas outras fotos
function descriptor(p, roll) {
  const pts = IDX.stable.map((i) => p[i]);
  const mx = pts.reduce((s, q) => s + q.x, 0) / pts.length;
  const my = pts.reduce((s, q) => s + q.y, 0) / pts.length;
  const sc = dist(p[33], p[263]) || 1;
  const c = Math.cos(-roll), s = Math.sin(-roll);
  return pts.map((q) => {
    const x = (q.x - mx) / sc, y = (q.y - my) / sc;
    return [x * c - y * s, x * s + y * c];
  });
}

export function matchScore(T, S) {
  let e = 0;
  for (let i = 0; i < T.desc.length; i++) e += (T.desc[i][0] - S.desc[i][0]) ** 2 + (T.desc[i][1] - S.desc[i][1]) ** 2;
  const rms = Math.sqrt(e / T.desc.length);
  const geom = Math.exp(-rms / 0.09);
  const pos = Math.exp(-Math.hypot(T.cx - S.cx, T.cy - S.cy) / 0.12);
  const yawDiff = Math.abs(T.yaw - S.yaw);
  return { geom, pos, yawDiff, score: 0.55 * geom + 0.45 * pos - 0.3 * yawDiff };
}

// Escolhe, para cada rosto da foto principal, quais rostos das referências
// provavelmente são da mesma pessoa (no máximo um por foto)
export function defaultPicks(base, refs) {
  const picks = base.faces.map(() => []);
  refs.forEach((ref, r) => {
    if (!ref.faces?.length) return;
    if (ref.faces.length === 1) {
      const S = ref.faces[0];
      let best = 0, bestG = -1;
      base.faces.forEach((T, t) => { const g = matchScore(T, S).geom; if (g > bestG) { bestG = g; best = t; } });
      picks[best].push({ ref: r, face: 0 });
      return;
    }
    base.faces.forEach((T, t) => {
      let best = -1, bestS = -Infinity;
      ref.faces.forEach((S, f) => { const m = matchScore(T, S).score; if (m > bestS) { bestS = m; best = f; } });
      if (best >= 0 && bestS > 0.3) picks[t].push({ ref: r, face: best });
    });
  });
  return picks;
}

// Gera as versões para um rosto: cada referência × cada região
export function buildVariants(base, refs, t, picks) {
  const T = base.faces[t];
  const out = [];
  for (const pk of picks) {
    const ref = refs[pk.ref];
    const S = ref.faces[pk.face];
    const m = matchScore(T, S);
    for (const region of FIX_REGIONS) {
      const hasEyes = region !== 'mouth';
      const hasMouth = region !== 'eyes';
      if (region === 'mouth' && S.smile < T.smile + 0.08) continue;
      const eyes = hasEyes ? S.eyesOpen : T.eyesOpen;
      const smile = hasMouth ? S.smile : T.smile;
      const sharp = region === 'face' ? S.sharp : (T.sharp + S.sharp) / 2;
      const risk = (region === 'face' ? 0.45 : 0.25) * m.yawDiff + 0.15 * (1 - m.geom);
      const score = clamp(0.55 * eyes + 0.28 * Math.min(1, smile * 1.6) + 0.17 * sharp - risk);
      out.push({
        id: `${t}-${pk.ref}-${pk.face}-${region}`,
        label: `${REGIONS[region].label} da foto ${pk.ref + 1}`,
        region, score,
        steps: [{ T, S, src: ref.canvas, region }],
      });
    }
  }
  out.sort((a, b) => b.score - a.score);
  return out;
}

// ---------- geometria ----------
export function similarity(src, dst) {
  const n = src.length;
  let msx = 0, msy = 0, mdx = 0, mdy = 0;
  for (let i = 0; i < n; i++) { msx += src[i].x; msy += src[i].y; mdx += dst[i].x; mdy += dst[i].y; }
  msx /= n; msy /= n; mdx /= n; mdy /= n;
  let ss = 0, a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const sx = src[i].x - msx, sy = src[i].y - msy, dx = dst[i].x - mdx, dy = dst[i].y - mdy;
    ss += sx * sx + sy * sy;
    a += sx * dx + sy * dy;
    b += sx * dy - sy * dx;
  }
  a /= ss || 1; b /= ss || 1;
  return { a, b, tx: mdx - (a * msx - b * msy), ty: mdy - (b * msx + a * msy) };
}
export const applyM = (M, p) => ({ x: M.a * p.x - M.b * p.y + M.tx, y: M.b * p.x + M.a * p.y + M.ty });

function hull(points) {
  const P = points.map((p) => [p.x, p.y]).sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (P.length < 3) return points;
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower = [], upper = [];
  for (const p of P) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p); }
  for (let i = P.length - 1; i >= 0; i--) { const p = P[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p); }
  upper.pop(); lower.pop();
  return lower.concat(upper).map(([x, y]) => ({ x, y }));
}

function expand(poly, sx, sy, roll) {
  const cx = poly.reduce((s, p) => s + p.x, 0) / poly.length;
  const cy = poly.reduce((s, p) => s + p.y, 0) / poly.length;
  const c = Math.cos(roll), s = Math.sin(roll);
  return poly.map((p) => {
    const x = p.x - cx, y = p.y - cy;
    const u = (x * c + y * s) * sx, v = (-x * s + y * c) * sy;
    return { x: cx + u * c - v * s, y: cy + u * s + v * c };
  });
}

const FILTER_OK = (() => { try { const g = makeCanvas(1, 1).getContext('2d'); g.filter = 'blur(1px)'; return g.filter === 'blur(1px)'; } catch { return false; } })();

function softMask(rw, rh, polys, r) {
  const pc = makeCanvas(rw, rh);
  const pg = ctx2d(pc);
  pg.fillStyle = '#fff';
  for (const poly of polys) {
    pg.beginPath();
    poly.forEach((p, i) => (i ? pg.lineTo(p.x, p.y) : pg.moveTo(p.x, p.y)));
    pg.closePath();
    pg.fill();
  }
  const mc = makeCanvas(rw, rh);
  const mg = ctx2d(mc, { willReadFrequently: true });
  if (FILTER_OK) {
    mg.filter = `blur(${Math.max(0.5, r)}px)`;
    mg.drawImage(pc, 0, 0);
  } else {
    // sem ctx.filter (Safari antigo): reduz e amplia para suavizar a borda
    const k = Math.max(2, r / 1.5);
    const sc = makeCanvas(rw / k, rh / k);
    const sg = ctx2d(sc);
    sg.imageSmoothingQuality = 'high';
    sg.drawImage(pc, 0, 0, sc.width, sc.height);
    mg.imageSmoothingQuality = 'high';
    mg.drawImage(sc, 0, 0, rw, rh);
  }
  return mg.getImageData(0, 0, rw, rh).data;
}

// Iguala nitidez e granulação do pedaço colado com a foto de destino.
// É o que evita o aspecto "colado"/"de IA": um rosto nítido demais numa foto
// com grão, ou liso demais numa foto nítida, denuncia a montagem.
function hfStd(A, M, w, h) {
  let s = 0, n = 0;
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x += 2) {
    const i = y * w + x;
    const m = M[i * 4 + 3];
    if (m < 15 || m > 150 || A[i * 4 + 3] < 250) continue;
    const L = (k) => 0.299 * A[k * 4] + 0.587 * A[k * 4 + 1] + 0.114 * A[k * 4 + 2];
    const mean = (L(i - 1) + L(i + 1) + L(i - w) + L(i + w) + L(i - w - 1) + L(i - w + 1) + L(i + w - 1) + L(i + w + 1)) / 8;
    const d = L(i) - mean;
    s += d * d; n++;
  }
  return n > 60 ? Math.sqrt(s / n) : null;
}
function boxBlur3(A, w, h) {
  const t = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const a = x > 0 ? x - 1 : x, b = x < w - 1 ? x + 1 : x;
    t[(y * w + x) * 3 + c] = (A[(y * w + a) * 4 + c] + A[(y * w + x) * 4 + c] + A[(y * w + b) * 4 + c]) / 3;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    const a = y > 0 ? y - 1 : y, b = y < h - 1 ? y + 1 : y;
    A[(y * w + x) * 4 + c] = (t[(a * w + x) * 3 + c] + t[(y * w + x) * 3 + c] + t[(b * w + x) * 3 + c]) / 3;
  }
}
function matchTexture(W, D, M, w, h) {
  const tD = hfStd(D, M, w, h);
  let tW = hfStd(W, M, w, h);
  if (!tD || !tW) return;
  for (let it = 0; it < 3 && tW > tD * 1.2; it++) { boxBlur3(W, w, h); tW = hfStd(W, M, w, h) || tW; }
  if (tD > tW * 1.2) {
    const sd = Math.sqrt(tD * tD - tW * tW) * 0.85;
    let seed = 1234567;
    const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    for (let i = 0; i < w * h; i++) {
      if (W[i * 4 + 3] < 10 || M[i * 4 + 3] < 3) continue;
      const nz = (rnd() + rnd() + rnd() - 1.5) * 2 * sd;
      W[i * 4] += nz; W[i * 4 + 1] += nz; W[i * 4 + 2] += nz;
    }
  }
}

function applyPart(out, view, scale, step, partKey, opts) {
  const part = PARTS[partKey];
  const { T, S, src } = step;
  const M = similarity(part.anchors.map((i) => S.pts[i]), part.anchors.map((i) => T.pts[i]));
  const toOut = (p) => ({ x: (p.x - view.x) * scale, y: (p.y - view.y) * scale });
  const polyT = expand(hull(part.poly.map((i) => T.pts[i])), part.sx, part.sy, T.roll).map(toOut);
  const polyS = expand(hull(part.poly.map((i) => applyM(M, S.pts[i]))), part.sx, part.sy, T.roll).map(toOut);
  const size = dist(T.pts[part.size[0]], T.pts[part.size[1]]) * scale;
  const r = Math.max(1, part.feather * size * (opts.feather ?? 1));
  const all = polyT.concat(polyS);
  const b = bbox(all);
  const rx = Math.max(0, Math.floor(b.x - 2.5 * r));
  const ry = Math.max(0, Math.floor(b.y - 2.5 * r));
  const rx1 = Math.min(out.width, Math.ceil(b.x + b.w + 2.5 * r));
  const ry1 = Math.min(out.height, Math.ceil(b.y + b.h + 2.5 * r));
  const rw = rx1 - rx, rh = ry1 - ry;
  if (rw < 2 || rh < 2) return;

  const shift = (poly) => poly.map((p) => ({ x: p.x - rx, y: p.y - ry }));
  const polys = [shift(polyT), shift(polyS)];
  const mask = softMask(rw, rh, polys, r);

  const wc = makeCanvas(rw, rh);
  const wg = ctx2d(wc, { willReadFrequently: true });
  wg.imageSmoothingQuality = 'high';
  wg.setTransform(scale * M.a, scale * M.b, -scale * M.b, scale * M.a, scale * (M.tx - view.x) - rx, scale * (M.ty - view.y) - ry);
  wg.drawImage(src, 0, 0);
  const W = wg.getImageData(0, 0, rw, rh).data;

  const og = ctx2d(out, { willReadFrequently: true });
  const O = og.getImageData(rx, ry, rw, rh);
  const D = O.data;

  // ajuste de cor: compara só a pele da borda (onde a máscara está a meio
  // caminho), para que o branco do olho aberto não distorça o tom
  const n = rw * rh;
  const st = new Float64Array(12);
  let cnt = 0;
  for (let i = 0; i < n; i++) {
    const m = mask[i * 4 + 3] / 255;
    if (m > 0.06 && m < 0.6 && W[i * 4 + 3] > 250) {
      for (let c = 0; c < 3; c++) {
        const w = W[i * 4 + c], o = D[i * 4 + c];
        st[c] += w; st[3 + c] += w * w; st[6 + c] += o; st[9 + c] += o * o;
      }
      cnt++;
    }
  }
  const gain = [1, 1, 1], off = [0, 0, 0];
  if (cnt > 40 && opts.color !== false) {
    for (let c = 0; c < 3; c++) {
      const mw = st[c] / cnt, mo = st[6 + c] / cnt;
      const sw = Math.sqrt(Math.max(1, st[3 + c] / cnt - mw * mw));
      const so = Math.sqrt(Math.max(1, st[9 + c] / cnt - mo * mo));
      gain[c] = clamp(so / sw, 0.75, 1.33);
      off[c] = mo - mw * gain[c];
    }
  }
  if (opts.texture !== false) matchTexture(W, D, mask, rw, rh);
  for (let i = 0; i < n; i++) {
    const a = (mask[i * 4 + 3] / 255) * (W[i * 4 + 3] / 255);
    if (a <= 0.002) continue;
    for (let c = 0; c < 3; c++) {
      const w = clamp(W[i * 4 + c] * gain[c] + off[c], 0, 255);
      D[i * 4 + c] = D[i * 4 + c] * (1 - a) + w * a;
    }
  }
  og.putImageData(O, rx, ry);
}

// Desenha a foto principal com as trocas aplicadas.
// view = recorte da foto (em pixels), scale = fator de saída
export function render(base, steps, view, scale = 1, opts = {}) {
  view = view || { x: 0, y: 0, w: base.width, h: base.height };
  const out = makeCanvas(view.w * scale, view.h * scale);
  const g = ctx2d(out, { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  g.drawImage(base, view.x, view.y, view.w, view.h, 0, 0, out.width, out.height);
  for (const step of steps) for (const p of REGIONS[step.region].parts) applyPart(out, view, scale, step, p, opts);
  return out;
}

export function faceView(img, face, margin = 0.55) {
  const b = face.box;
  const m = Math.max(b.w, b.h) * margin;
  const side = Math.max(b.w, b.h) + 2 * m;
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  const x = clamp(cx - side / 2, 0, Math.max(0, img.width - side));
  const y = clamp(cy - side / 2, 0, Math.max(0, img.height - side));
  return { x, y, w: Math.min(side, img.width), h: Math.min(side, img.height) };
}

export function crop(img, view, size) {
  const s = size / Math.max(view.w, view.h);
  const c = makeCanvas(view.w * s, view.h * s);
  ctx2d(c).drawImage(img, view.x, view.y, view.w, view.h, 0, 0, c.width, c.height);
  return c;
}
