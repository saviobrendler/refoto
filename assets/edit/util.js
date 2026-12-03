export function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}
export const g2d = (c) => c.getContext('2d', { willReadFrequently: true });

export function copyCanvas(src, w = src.width, h = src.height) {
  const c = makeCanvas(w, h);
  const g = g2d(c);
  g.imageSmoothingQuality = 'high';
  g.drawImage(src, 0, 0, c.width, c.height);
  return c;
}

export const FILTER_OK = (() => {
  // ?semfiltro simula o Safari do iPhone (sem desfoque de canvas) para teste
  if (typeof location !== 'undefined' && /[?&]semfiltro/.test(location.search)) return false;
  try { const g = makeCanvas(1, 1).getContext('2d'); g.filter = 'blur(1px)'; return g.filter === 'blur(1px)'; } catch { return false; }
})();

// Desfoque rápido: usa o filtro do canvas (GPU); sem ele, reduz e amplia.
export function blurCanvas(src, r) {
  const out = makeCanvas(src.width, src.height);
  const g = g2d(out);
  if (r <= 0.3) { g.drawImage(src, 0, 0); return out; }
  if (FILTER_OK) {
    // borda espelhada para o desfoque não escurecer os cantos
    const pad = Math.ceil(r * 2);
    const big = makeCanvas(src.width + pad * 2, src.height + pad * 2);
    const bg = g2d(big);
    bg.drawImage(src, pad, pad);
    bg.drawImage(src, 0, 0, 1, src.height, 0, pad, pad, src.height);
    bg.drawImage(src, src.width - 1, 0, 1, src.height, src.width + pad, pad, pad, src.height);
    bg.drawImage(big, 0, pad, big.width, 1, 0, 0, big.width, pad);
    bg.drawImage(big, 0, pad + src.height - 1, big.width, 1, 0, pad + src.height, big.width, pad);
    g.filter = `blur(${r}px)`;
    g.drawImage(big, -pad, -pad);
    g.filter = 'none';
    return out;
  }
  const k = Math.max(1.5, r / 1.2);
  const small = makeCanvas(src.width / k, src.height / k);
  const sg = g2d(small);
  sg.imageSmoothingQuality = 'high';
  sg.drawImage(src, 0, 0, small.width, small.height);
  g.imageSmoothingQuality = 'high';
  g.drawImage(small, 0, 0, out.width, out.height);
  return out;
}

export function polyPath(g, pts) {
  g.beginPath();
  pts.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
}

export function scalePoly(pts, sx, sy = sx) {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;
  return pts.map((p) => ({ x: cx + (p.x - cx) * sx, y: cy + (p.y - cy) * sy }));
}

export function canvasToBlob(c, type = 'image/jpeg', q = 0.95) {
  return new Promise((res) => c.toBlob(res, type, q));
}
