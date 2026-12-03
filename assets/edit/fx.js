// Efeitos de filme gerados por código (sem imagens de terceiros):
// grão, bloom, halation, vazamento de luz, reflexo de lente, poeira,
// arranhões, queimado, molduras de filme e bordas.
import { makeCanvas, g2d, blurCanvas, copyCanvas } from './util.js';

export const zeroFx = () => ({
  grain: 0, grainSize: 30, grainColor: 0,
  bloom: 0, halation: 0,
  leak: 'none', leakAmt: 60, flare: 0, flareX: 0.75, flareY: 0.22,
  dust: 0, scratch: 0, burn: 0, seed: 7,
});
export const zeroFrame = () => ({ frame: 'none', border: 0, borderColor: '#ffffff', borderAspect: 'none' });

export const LEAKS = [
  ['none', 'Nenhum'], ['sol', 'Sol da tarde'], ['rosa', 'Rosa'], ['ambar', 'Âmbar'], ['azul', 'Azul frio'], ['arco', 'Arco-íris'], ['borda', 'Borda queimada'],
];
export const FRAMES = [['none', 'Nenhuma'], ['35mm', '35 mm'], ['16mm', '16 mm'], ['8mm', '8 mm'], ['instant', 'Instantânea'], ['scan', 'Negativo escaneado']];

const rand = (seed) => { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; };

// mistura "tela" de uma camada sobre o canvas
function screen(dst, layer, alpha = 1) {
  const g = g2d(dst);
  g.save();
  g.globalAlpha = alpha;
  g.globalCompositeOperation = 'screen';
  g.drawImage(layer, 0, 0, dst.width, dst.height);
  g.restore();
}

function highlights(src, thresh, tint = null) {
  const c = copyCanvas(src);
  const g = g2d(c);
  const img = g.getImageData(0, 0, c.width, c.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const L = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    const k = Math.max(0, (L - thresh) / (1 - thresh));
    const kk = k * k;
    if (tint) { d[i] = 255 * tint[0] * kk; d[i + 1] = 255 * tint[1] * kk; d[i + 2] = 255 * tint[2] * kk; }
    else { d[i] *= kk; d[i + 1] *= kk; d[i + 2] *= kk; }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function grain(c, P) {
  const amt = P.grain / 100;
  const size = 0.6 + (P.grainSize / 100) * 2.6; // em pixels da imagem final, relativo a 1500px
  const scale = Math.max(1, c.width / 1500) * size;
  const gw = Math.max(1, Math.round(c.width / scale)), gh = Math.max(1, Math.round(c.height / scale));
  const n = makeCanvas(gw, gh);
  const ng = g2d(n);
  const img = ng.createImageData(gw, gh);
  const r = rand(P.seed * 7919 + 1);
  const col = P.grainColor / 100;
  for (let i = 0; i < gw * gh; i++) {
    const m = (r() + r() + r() - 1.5) * 1.15;
    const k = i * 4;
    if (col) {
      img.data[k] = 128 + 128 * (m * (1 - col) + (r() - 0.5) * 1.6 * col);
      img.data[k + 1] = 128 + 128 * (m * (1 - col) + (r() - 0.5) * 1.6 * col);
      img.data[k + 2] = 128 + 128 * (m * (1 - col) + (r() - 0.5) * 1.6 * col);
    } else img.data[k] = img.data[k + 1] = img.data[k + 2] = 128 + 128 * m;
    img.data[k + 3] = 255;
  }
  ng.putImageData(img, 0, 0);
  const up = makeCanvas(c.width, c.height);
  const ug = g2d(up);
  ug.imageSmoothingEnabled = scale > 1.4;
  ug.drawImage(n, 0, 0, c.width, c.height);
  const nd = ug.getImageData(0, 0, c.width, c.height).data;
  const g = g2d(c);
  const out = g.getImageData(0, 0, c.width, c.height);
  const d = out.data;
  for (let i = 0; i < d.length; i += 4) {
    const L = (0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255;
    const w = amt * 0.32 * (0.35 + 2.6 * L * (1 - L)); // grão de filme aparece mais nos meios-tons
    d[i] += (nd[i] - 128) * w; d[i + 1] += (nd[i + 1] - 128) * w; d[i + 2] += (nd[i + 2] - 128) * w;
  }
  g.putImageData(out, 0, 0);
}

function leak(c, kind, amt, seed) {
  const w = c.width, h = c.height, L = makeCanvas(w, h), g = g2d(L);
  const r = rand(seed + 31);
  const blob = (x, y, rad, color) => {
    const gr = g.createRadialGradient(x, y, 0, x, y, rad);
    gr.addColorStop(0, color); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  };
  const S = Math.max(w, h);
  if (kind === 'sol') { blob(w * 0.95, h * 0.1, S * 0.7, 'rgba(255,170,60,0.9)'); blob(w * 0.8, h * 0.0, S * 0.35, 'rgba(255,240,200,0.8)'); }
  if (kind === 'rosa') { blob(w * 0.05, h * 0.2, S * 0.6, 'rgba(255,80,140,0.85)'); blob(w * 0.0, h * 0.7, S * 0.4, 'rgba(255,150,90,0.7)'); }
  if (kind === 'ambar') { blob(w * 0.0, h * 0.5, S * 0.55, 'rgba(255,120,20,0.9)'); blob(w * 1.0, h * 0.9, S * 0.4, 'rgba(255,60,20,0.6)'); }
  if (kind === 'azul') { blob(w * 1.0, h * 0.3, S * 0.6, 'rgba(80,140,255,0.8)'); blob(w * 0.9, h * 0.9, S * 0.4, 'rgba(140,90,255,0.6)'); }
  if (kind === 'arco') {
    const gr = g.createLinearGradient(0, 0, w, h * 0.3);
    ['rgba(255,60,60,0)', 'rgba(255,80,60,.55)', 'rgba(255,200,60,.5)', 'rgba(80,220,120,.4)', 'rgba(70,140,255,.5)', 'rgba(170,80,255,0)'].forEach((col, i, a) => gr.addColorStop(i / (a.length - 1), col));
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'destination-in';
    const m = g.createLinearGradient(0, 0, 0, h);
    m.addColorStop(0, 'rgba(0,0,0,1)'); m.addColorStop(0.6, 'rgba(0,0,0,0)');
    g.fillStyle = m; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  }
  if (kind === 'borda') {
    const side = r() > 0.5;
    const gr = g.createLinearGradient(side ? w : 0, 0, side ? w * 0.6 : w * 0.4, 0);
    gr.addColorStop(0, 'rgba(255,240,220,1)'); gr.addColorStop(0.12, 'rgba(255,110,30,0.95)'); gr.addColorStop(0.45, 'rgba(200,30,10,0.45)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  }
  screen(c, blurCanvas(L, S * 0.02), amt);
}

function flare(c, amt, fx, fy) {
  const w = c.width, h = c.height, S = Math.max(w, h);
  const L = makeCanvas(w, h), g = g2d(L);
  const x = fx * w, y = fy * h;
  const glow = g.createRadialGradient(x, y, 0, x, y, S * 0.35);
  glow.addColorStop(0, 'rgba(255,250,235,1)'); glow.addColorStop(0.08, 'rgba(255,220,170,.85)'); glow.addColorStop(0.4, 'rgba(255,150,80,.25)'); glow.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = glow; g.fillRect(0, 0, w, h);
  // fantasmas ao longo da linha até o centro oposto
  const dx = w / 2 - x, dy = h / 2 - y;
  [[0.5, 0.05, 'rgba(120,200,255,.35)'], [0.9, 0.03, 'rgba(255,190,120,.35)'], [1.25, 0.08, 'rgba(160,255,190,.22)'], [1.6, 0.035, 'rgba(255,120,200,.3)']].forEach(([t, rr, col]) => {
    const gx = x + dx * t * 2, gy = y + dy * t * 2;
    const gr = g.createRadialGradient(gx, gy, 0, gx, gy, S * rr);
    gr.addColorStop(0, col); gr.addColorStop(0.7, col); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(gx, gy, S * rr, 0, Math.PI * 2); g.fill();
  });
  // estrias
  g.save(); g.translate(x, y); g.globalAlpha = 0.5;
  for (let a = 0; a < 6; a++) {
    g.rotate(Math.PI / 6);
    const s = g.createLinearGradient(-S * 0.25, 0, S * 0.25, 0);
    s.addColorStop(0, 'rgba(255,255,255,0)'); s.addColorStop(0.5, 'rgba(255,245,230,.8)'); s.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = s; g.fillRect(-S * 0.25, -S * 0.0015, S * 0.5, S * 0.003);
  }
  g.restore();
  screen(c, L, amt);
}

function dust(c, amt, seed) {
  const w = c.width, h = c.height, S = Math.max(w, h);
  const g = g2d(c);
  const r = rand(seed + 101);
  const n = Math.round(40 + amt * 260);
  g.save();
  for (let i = 0; i < n; i++) {
    const light = r() > 0.35;
    g.fillStyle = light ? `rgba(255,255,245,${0.25 + r() * 0.5})` : `rgba(20,15,10,${0.2 + r() * 0.4})`;
    const x = r() * w, y = r() * h, rad = S * (0.0006 + r() * 0.0022);
    g.beginPath(); g.ellipse(x, y, rad, rad * (0.5 + r()), r() * 3, 0, Math.PI * 2); g.fill();
  }
  // fios de cabelo
  for (let i = 0; i < Math.round(2 + amt * 8); i++) {
    g.strokeStyle = `rgba(255,255,250,${0.25 + r() * 0.35})`;
    g.lineWidth = S * 0.0007;
    const x = r() * w, y = r() * h, l = S * (0.02 + r() * 0.05);
    g.beginPath(); g.moveTo(x, y);
    g.bezierCurveTo(x + l * (r() - 0.5), y + l * (r() - 0.5), x + l * (r() - 0.5), y + l * r(), x + l * (r() - 0.5), y + l * (r() - 0.2));
    g.stroke();
  }
  g.restore();
}

function scratches(c, amt, seed) {
  const w = c.width, h = c.height, S = Math.max(w, h);
  const g = g2d(c);
  const r = rand(seed + 202);
  g.save();
  for (let i = 0; i < Math.round(3 + amt * 14); i++) {
    const x = r() * w;
    g.strokeStyle = r() > 0.3 ? `rgba(255,255,250,${0.18 + r() * 0.3})` : `rgba(10,8,6,${0.2 + r() * 0.3})`;
    g.lineWidth = S * (0.0004 + r() * 0.0012);
    g.beginPath();
    const y0 = r() * h * 0.5, y1 = y0 + h * (0.3 + r() * 0.7);
    g.moveTo(x, y0);
    g.quadraticCurveTo(x + (r() - 0.5) * S * 0.01, (y0 + y1) / 2, x + (r() - 0.5) * S * 0.02, y1);
    g.stroke();
  }
  g.restore();
}

// Aplica os efeitos (in place) e devolve o canvas
export function applyFx(c, P) {
  if (P.bloom) {
    const hl = highlights(c, 0.6);
    screen(c, blurCanvas(hl, Math.max(c.width, c.height) * 0.025), Math.min(1, P.bloom / 70));
  }
  if (P.halation) {
    const hl = highlights(c, 0.72, [1, 0.32, 0.12]);
    screen(c, blurCanvas(hl, Math.max(c.width, c.height) * 0.008), Math.min(1, P.halation / 55));
  }
  if (P.leak !== 'none' && P.leakAmt) leak(c, P.leak, P.leakAmt / 100, P.seed);
  if (P.flare) flare(c, P.flare / 100, P.flareX, P.flareY);
  if (P.burn) leak(c, 'borda', P.burn / 100, P.seed + 5);
  if (P.dust) dust(c, P.dust / 100, P.seed);
  if (P.scratch) scratches(c, P.scratch / 100, P.seed);
  if (P.grain) grain(c, P);
  return c;
}
export const fxIsIdentity = (P) => !P.grain && !P.bloom && !P.halation && (P.leak === 'none' || !P.leakAmt) && !P.flare && !P.burn && !P.dust && !P.scratch;

const ASP = { '1:1': 1, '4:5': 4 / 5, '5:4': 5 / 4, '9:16': 9 / 16, '16:9': 16 / 9, '3:2': 3 / 2, '2:3': 2 / 3 };

// Molduras e bordas: devolvem um canvas novo (maior que a foto)
export function applyFrame(src, F) {
  let c = src;
  if (F.frame && F.frame !== 'none') c = filmFrame(c, F.frame);
  if (F.border || F.borderAspect !== 'none') {
    const pad = Math.round((F.border / 100) * 0.12 * Math.max(c.width, c.height));
    let W = c.width + pad * 2, H = c.height + pad * 2;
    const a = ASP[F.borderAspect];
    if (a) { if (W / H > a) H = Math.round(W / a); else W = Math.round(H * a); }
    const out = makeCanvas(W, H);
    const g = g2d(out);
    g.fillStyle = F.borderColor;
    g.fillRect(0, 0, W, H);
    g.drawImage(c, Math.round((W - c.width) / 2), Math.round((H - c.height) / 2));
    c = out;
  }
  return c;
}
export const frameIsIdentity = (F) => (!F.frame || F.frame === 'none') && !F.border && F.borderAspect === 'none';

function filmFrame(src, kind) {
  const w = src.width, h = src.height, S = Math.max(w, h);
  if (kind === 'instant') {
    const side = Math.round(S * 0.06), bottom = Math.round(S * 0.22);
    const out = makeCanvas(w + side * 2, h + side + bottom);
    const g = g2d(out);
    g.fillStyle = '#f7f4ee'; g.fillRect(0, 0, out.width, out.height);
    g.drawImage(src, side, side);
    g.fillStyle = 'rgba(0,0,0,.08)'; g.fillRect(side, side, w, Math.max(1, S * 0.003));
    return out;
  }
  const horizontal = w >= h;
  const edge = Math.round(S * (kind === '8mm' ? 0.11 : kind === '16mm' ? 0.09 : 0.075));
  const out = makeCanvas(horizontal ? w + S * 0.03 : w + edge * 2, horizontal ? h + edge * 2 : h + S * 0.03);
  const g = g2d(out);
  g.fillStyle = kind === 'scan' ? '#1c120b' : '#0d0c0b';
  g.fillRect(0, 0, out.width, out.height);
  const ox = horizontal ? S * 0.015 : edge, oy = horizontal ? edge : S * 0.015;
  g.drawImage(src, ox, oy);
  // perfurações
  g.fillStyle = kind === 'scan' ? 'rgba(255,190,120,.85)' : 'rgba(235,230,220,.9)';
  const hole = edge * (kind === '35mm' ? 0.32 : 0.42);
  const pitch = kind === '35mm' ? hole * 1.9 : kind === '16mm' ? hole * 3.2 : hole * 2.2;
  const len = horizontal ? out.width : out.height;
  for (let t = pitch / 2; t < len; t += pitch) {
    for (const off of kind === '35mm' ? [edge * 0.34, (horizontal ? out.height : out.width) - edge * 0.34] : [edge * 0.5]) {
      const x = horizontal ? t : off, y = horizontal ? off : t;
      const rw = horizontal ? hole * 0.75 : hole, rh = horizontal ? hole : hole * 0.75;
      g.beginPath();
      g.roundRect ? g.roundRect(x - rw / 2, y - rh / 2, rw, rh, hole * 0.15) : g.rect(x - rw / 2, y - rh / 2, rw, rh);
      g.fill();
    }
  }
  // marcações na borda
  g.fillStyle = kind === 'scan' ? 'rgba(255,170,80,.9)' : 'rgba(255,170,40,.85)';
  g.font = `700 ${Math.round(edge * 0.2)}px monospace`;
  const label = { '35mm': 'REFOTO 400  ▸ 14A', '16mm': 'REFOTO 16  ▸ 07', '8mm': 'REFOTO SUPER 8', scan: 'REFOTO NEG ▸ 22' }[kind];
  if (horizontal) { g.fillText(label, out.width * 0.08, edge * (kind === '35mm' ? 0.85 : 0.88)); g.fillText(label.replace('▸', '◂'), out.width * 0.62, out.height - edge * 0.12); }
  else { g.save(); g.translate(edge * 0.85, out.height * 0.1); g.rotate(Math.PI / 2); g.fillText(label, 0, 0); g.restore(); }
  return out;
}
