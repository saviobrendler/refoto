// Retoque de rosto que preserva textura: suaviza só diferenças pequenas
// (poros, manchas), mantém bordas e detalhes. Nada de "pele de borracha".
import { IDX } from '../engine.js';
import { makeCanvas, g2d, blurCanvas, polyPath, scalePoly } from './util.js';

const pick = (pts, idx, s = 1) => idx.map((i) => ({ x: pts[i].x * s, y: pts[i].y * s }));

export function retouch(canvas, faces, P, scale = 1) {
  const smooth = (P.smooth || 0) / 100, eyes = (P.eyes || 0) / 100, teeth = (P.teeth || 0) / 100;
  if (!faces?.length || (!smooth && !eyes && !teeth)) return canvas;
  const g = g2d(canvas);
  for (const f of faces) {
    const pts = f.pts;
    const xs = pts.map((p) => p.x * scale), ys = pts.map((p) => p.y * scale);
    const fw = Math.max(...xs) - Math.min(...xs);
    const pad = fw * 0.12;
    const rx = Math.max(0, Math.floor(Math.min(...xs) - pad)), ry = Math.max(0, Math.floor(Math.min(...ys) - pad));
    const rx1 = Math.min(canvas.width, Math.ceil(Math.max(...xs) + pad)), ry1 = Math.min(canvas.height, Math.ceil(Math.max(...ys) + pad));
    const rw = rx1 - rx, rh = ry1 - ry;
    if (rw < 8 || rh < 8) continue;
    const local = (idx, sx = 1, sy = sx) => scalePoly(pick(pts, idx, scale), sx, sy).map((p) => ({ x: p.x - rx, y: p.y - ry }));

    const region = makeCanvas(rw, rh);
    const rg = g2d(region);
    rg.drawImage(canvas, rx, ry, rw, rh, 0, 0, rw, rh);
    const O = rg.getImageData(0, 0, rw, rh);
    const D = O.data;

    // máscaras
    const mask = (draw, feather) => {
      const m = makeCanvas(rw, rh);
      const mg = g2d(m);
      mg.fillStyle = '#fff';
      draw(mg);
      return g2d(blurCanvas(m, feather)).getImageData(0, 0, rw, rh).data;
    };

    if (smooth) {
      const skin = mask((mg) => {
        polyPath(mg, local(IDX.oval, 0.94)); mg.fill();
        mg.globalCompositeOperation = 'destination-out';
        for (const [idx, sx, sy] of [[IDX.eyeL, 1.5, 2.3], [IDX.eyeR, 1.5, 2.3], [IDX.browL, 1.15, 1.8], [IDX.browR, 1.15, 1.8], [IDX.lips, 1.12, 1.25]]) { polyPath(mg, local(idx, sx, sy)); mg.fill(); }
      }, fw * 0.035);
      const blurred = g2d(blurCanvas(region, Math.max(1.2, fw * 0.011 * (0.6 + smooth)))).getImageData(0, 0, rw, rh).data;
      const sigma2 = 2 * 0.085 * 0.085 * 255 * 255;
      for (let i = 0; i < rw * rh; i++) {
        const m = skin[i * 4 + 3] / 255;
        if (m < 0.01) continue;
        const k = i * 4;
        const dr = blurred[k] - D[k], dg = blurred[k + 1] - D[k + 1], db = blurred[k + 2] - D[k + 2];
        // diferenças grandes = borda/detalhe real: quase não mexe
        const w = smooth * 0.85 * m * Math.exp(-(dr * dr + dg * dg + db * db) / sigma2);
        D[k] += dr * w; D[k + 1] += dg * w; D[k + 2] += db * w;
      }
    }

    if (eyes) {
      const em = mask((mg) => { for (const idx of [IDX.eyeL, IDX.eyeR]) { polyPath(mg, local(idx, 1.05, 1.15)); mg.fill(); } }, fw * 0.006);
      for (let i = 0; i < rw * rh; i++) {
        const m = em[i * 4 + 3] / 255;
        if (m < 0.01) continue;
        const k = i * 4;
        for (let c = 0; c < 3; c++) {
          const v = D[k + c] / 255;
          // clareia e dá um pouco de contraste local
          const nv = v + eyes * m * (0.16 * (1 - v) + 0.12 * (v - 0.45));
          D[k + c] = Math.max(0, Math.min(255, nv * 255));
        }
      }
    }

    if (teeth) {
      const tm = mask((mg) => { polyPath(mg, local(IDX.lipsInner, 0.98, 1)); mg.fill(); }, fw * 0.005);
      for (let i = 0; i < rw * rh; i++) {
        const m = tm[i * 4 + 3] / 255;
        if (m < 0.01) continue;
        const k = i * 4;
        const r = D[k] / 255, gg = D[k + 1] / 255, b = D[k + 2] / 255;
        const L = 0.2126 * r + 0.7152 * gg + 0.0722 * b;
        // só o que parece dente: claro e pouco vermelho (lábio/gengiva ficam fora)
        const toothy = Math.max(0, Math.min(1, (L - 0.28) * 4)) * Math.max(0, Math.min(1, 1 - (r - b - 0.12) * 4));
        const w = teeth * m * toothy;
        if (w <= 0) continue;
        const y = (r + gg) / 2 - b; // amarelado
        D[k] = Math.min(255, (r + w * (0.05 * (1 - r) - y * 0.15)) * 255);
        D[k + 1] = Math.min(255, (gg + w * (0.06 * (1 - gg) - y * 0.1)) * 255);
        D[k + 2] = Math.min(255, (b + w * (0.07 * (1 - b) + y * 0.45)) * 255);
      }
    }
    rg.putImageData(O, 0, 0);
    g.drawImage(region, rx, ry);
  }
  return canvas;
}
