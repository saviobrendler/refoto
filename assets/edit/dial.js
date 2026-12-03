// Régua de ajuste + fileira de ferramentas (padrão dos apps de foto do celular).
// Uma régua por grupo: escolhe a ferramenta na fileira e arrasta a régua.
// Funciona com dedo, mouse (arrastar e rodinha) e teclado (setas).

// Ícones de linha, grade 24, traço 1.7 — todos no mesmo estilo
const P = {
  sun: '<circle cx="12" cy="12" r="3.6"/><path d="M12 3.2v2.1M12 18.7v2.1M3.2 12h2.1M18.7 12h2.1M5.8 5.8l1.5 1.5M16.7 16.7l1.5 1.5M5.8 18.2l1.5-1.5M16.7 7.3l1.5-1.5"/>',
  contrast: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8a8.2 8.2 0 0 1 0 16.4z" fill="currentColor" stroke="none"/>',
  highlights: '<circle cx="12" cy="12" r="8.2"/><path d="M5.2 8.6h13.6M4 12h16"/>',
  shadows: '<circle cx="12" cy="12" r="8.2"/><path d="M4 12h16M5.2 15.4h13.6"/>',
  whites: '<circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="3.4"/>',
  blacks: '<circle cx="12" cy="12" r="8.2"/><circle cx="12" cy="12" r="3.6" fill="currentColor" stroke="none"/>',
  clarity: '<path d="M12 3.5l8.5 8.5-8.5 8.5-8.5-8.5z"/><path d="M12 8.2l3.8 3.8-3.8 3.8"/>',
  drop: '<path d="M12 3.6c3.3 4.1 6 7.3 6 10.8a6 6 0 0 1-12 0c0-3.5 2.7-6.7 6-10.8z"/>',
  vibrance: '<path d="M12 3.6c3.3 4.1 6 7.3 6 10.8a6 6 0 0 1-12 0c0-3.5 2.7-6.7 6-10.8z"/><path d="M8.6 14.6c1.2-1 2.3-1 3.4 0s2.2 1 3.4 0"/>',
  temp: '<path d="M10 13.6V5.5a2 2 0 0 1 4 0v8.1a4.2 4.2 0 1 1-4 0z"/><path d="M12 16.2V9"/>',
  tint: '<circle cx="12" cy="12" r="8.2"/><path d="M12 3.8v16.4"/><path d="M12 3.8a8.2 8.2 0 0 0 0 16.4z" fill="currentColor" fill-opacity=".28" stroke="none"/>',
  fade: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M4.5 15.5l11-11M8.5 19.5l11-11" stroke-opacity=".55"/>',
  sharpen: '<path d="M12 4.2l8.2 14.6H3.8z"/><path d="M12 10v4.2"/>',
  vignette: '<rect x="3.6" y="5" width="16.8" height="14" rx="3.5"/><ellipse cx="12" cy="12" rx="4.8" ry="3.6"/>',
  amount: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  grain: '<circle cx="7" cy="7.5" r="1.1"/><circle cx="12.5" cy="6" r="1.1"/><circle cx="17.5" cy="8.5" r="1.1"/><circle cx="9" cy="12.5" r="1.1"/><circle cx="15" cy="13" r="1.1"/><circle cx="6.5" cy="17.5" r="1.1"/><circle cx="12" cy="18" r="1.1"/><circle cx="17.5" cy="17.5" r="1.1"/>',
  grainSize: '<circle cx="7.5" cy="8" r="2.4"/><circle cx="16" cy="7.5" r="1.2"/><circle cx="15.5" cy="15.5" r="2.9"/><circle cx="7.5" cy="16.5" r="1.2"/>',
  grainColor: '<circle cx="8" cy="8" r="2.4"/><circle cx="16" cy="8" r="2.4" fill="currentColor" fill-opacity=".3"/><circle cx="12" cy="15.5" r="2.4" fill="currentColor" fill-opacity=".6"/>',
  bloom: '<circle cx="12" cy="12" r="3.2"/><circle cx="12" cy="12" r="7.4" stroke-dasharray="1.6 2.6"/>',
  halation: '<circle cx="12" cy="12" r="3.4"/><circle cx="12" cy="12" r="6.6"/><circle cx="12" cy="12" r="9" stroke-opacity=".4"/>',
  flare: '<circle cx="7" cy="7" r="2.6"/><path d="M9 9l10.5 10.5" stroke-opacity=".5"/><circle cx="14" cy="14" r="1.5"/><circle cx="18.2" cy="18.2" r="1"/>',
  moveX: '<path d="M4 12h16M7.5 8.5L4 12l3.5 3.5M16.5 8.5L20 12l-3.5 3.5"/>',
  moveY: '<path d="M12 4v16M8.5 7.5L12 4l3.5 3.5M8.5 16.5L12 20l3.5-3.5"/>',
  leak: '<path d="M4 4h6.5A9.5 9.5 0 0 1 4 10.5z" fill="currentColor" fill-opacity=".3"/><path d="M4 4l7 7M4 9.5l5 5M9.5 4l5 5"/>',
  burn: '<path d="M12 3.5c.7 3.2 4.8 5 4.8 9.6a4.8 4.8 0 0 1-9.6 0c0-2.2 1.2-3.5 2.2-4.6.2 1.6.9 2.5 1.8 2.9-.2-3 .1-5.6.8-7.9z"/>',
  dust: '<circle cx="6.5" cy="8" r=".9"/><circle cx="11" cy="5.5" r=".6"/><circle cx="16.5" cy="9" r="1.3"/><circle cx="9" cy="14" r="1.4"/><circle cx="15" cy="16.5" r=".8"/><circle cx="18.5" cy="14" r=".5"/><circle cx="6" cy="18.5" r=".7"/>',
  scratch: '<path d="M6 4.5c1.5 5-1 9 1 15M12.5 4c-1 4.5 1.5 8.5 0 16M18 5c1 3.5-.8 7 .5 10"/>',
  degrain: '<circle cx="8" cy="8" r="1.1"/><circle cx="13" cy="6.5" r="1.1"/><circle cx="7" cy="13" r="1.1"/><path d="M4 20L20 4"/><path d="M14 13.5h6M14 17h6M14 20.5h6"/>',
  spot: '<rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-45 12 12)"/><path d="M10.2 10.2l3.6 3.6M13.8 10.2l-3.6 3.6" stroke-opacity=".55"/>',
  pores: '<circle cx="12" cy="12" r="8.6"/><circle cx="8.5" cy="9.5" r=".9" fill="currentColor"/><circle cx="14.5" cy="8.5" r=".7" fill="currentColor"/><circle cx="11.5" cy="13.5" r=".9" fill="currentColor"/><circle cx="15.8" cy="14.5" r=".6" fill="currentColor"/><circle cx="8.6" cy="16" r=".6" fill="currentColor"/>',
  hair: '<path d="M7 20c-1.5-5 2-9 0-16M12 20c-1.5-5 2-9 0-16M17 20c-1.5-5 2-9 0-16"/>',
  glow: '<circle cx="12" cy="12" r="4"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2"/><path d="M9.6 12h4.8"/>',
  palette: '<path d="M12 3.6a8.4 8.4 0 0 0 0 16.8c1.3 0 1.9-.9 1.6-2-.4-1.4.4-2.6 1.9-2.6h1.7a3.3 3.3 0 0 0 3.2-3.4A8.6 8.6 0 0 0 12 3.6z"/><circle cx="8" cy="11" r="1"/><circle cx="10.5" cy="7.3" r="1"/><circle cx="15" cy="8" r="1"/>',
  lens: '<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6l3 6.2M20.2 10l-6.8 1.1M16.6 19l-4.3-5M7.4 19.2l1.9-6.5M3.8 10.4l6.4 2.4M7.6 4.9L9.4 11"/>',
  noise: '<rect x="4" y="4" width="16" height="16" rx="3.5"/><path d="M7.5 8h.01M11 7.5h.01M15 8.5h.01M8.5 12h.01M12.5 11.5h.01M16 12.5h.01M7.5 16h.01M11.5 16.5h.01M15.5 16h.01" stroke-width="2.4"/>',
  smooth: '<circle cx="12" cy="12" r="8.4"/><path d="M9 10.3v.4M15 10.3v.4M8.8 14.4c1.8 1.7 4.6 1.7 6.4 0"/><path d="M18.5 3.5l.5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5z" fill="currentColor"/>',
  eye: '<path d="M2.8 12s3.4-6 9.2-6 9.2 6 9.2 6-3.4 6-9.2 6-9.2-6-9.2-6z"/><circle cx="12" cy="12" r="2.8"/>',
  teeth: '<path d="M5 9.5c0-2.2 3.1-3.5 7-3.5s7 1.3 7 3.5c0 4.2-1.7 8.5-3.4 8.5-1.3 0-1.6-3.4-3.6-3.4s-2.3 3.4-3.6 3.4C6.7 18 5 13.7 5 9.5z"/>',
  brush: '<circle cx="12" cy="12" r="8" stroke-dasharray="2 2.4"/><circle cx="12" cy="12" r="3" fill="currentColor" fill-opacity=".35"/>',
  strength: '<path d="M13 3.5L6 13.2h5.2L10.4 20.5 18 10.6h-5.3z"/>',
  blur: '<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="6" stroke-opacity=".55"/><circle cx="12" cy="12" r="9" stroke-opacity=".25"/>',
  feather: '<path d="M19 5c-6 0-11 4.6-11 11v3"/><path d="M19 5c0 6.5-3.8 11-10.6 11"/><path d="M8 19L4.5 22.5"/>',
  angle: '<path d="M3.5 17.5L20.5 10"/><path d="M4 12.5h7" stroke-opacity=".5"/><path d="M11.8 12.6a4 4 0 0 0-.6-2.6" />',
  zoom: '<circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5M10.5 8v5M8 10.5h5"/>',
  persV: '<path d="M7 5h10l3 14H4z"/><path d="M12 5v14" stroke-opacity=".45"/>',
  persH: '<path d="M5 7v10l14 3V4z"/><path d="M5 12h14" stroke-opacity=".45"/>',
  border: '<rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><rect x="7.5" y="7.5" width="9" height="9" rx="1"/>',
  size: '<path d="M4 18L9 6l5 12M5.8 14h6.4"/><path d="M15.5 18l2.5-6 2.5 6M16.3 16.2h3.4"/>',
  rotate: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.2h-4.2"/>',
  opacity: '<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6v16.8M12 7h6.6M12 11h8.4M12 15h7.6M12 19h4" stroke-opacity=".6"/>',
  hue: '<circle cx="12" cy="12" r="8.4"/><path d="M12 3.6V12l7.3-4.2M12 12l7.3 4.2M12 12v8.4M12 12l-7.3 4.2M12 12L4.7 7.8"/>',
  lum: '<circle cx="12" cy="12" r="4.2"/><path d="M12 3.5v2M12 18.5v2M3.5 12h2M18.5 12h2M6 6l1.4 1.4M16.6 16.6L18 18M6 18l1.4-1.4M16.6 7.4L18 6"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  balance: '<path d="M12 4v16M7 20h10M5 8h14"/><path d="M5 8l-2.5 6h5zM19 8l-2.5 6h5z"/>',
  face: '<circle cx="12" cy="12" r="8.4"/><path d="M9 10.3v.4M15 10.3v.4M8.8 14.4c1.8 1.7 4.6 1.7 6.4 0"/>',
  wand: '<path d="M4.5 19.5L15 9"/><path d="M15.5 3.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z"/><path d="M19.5 11.5l.5 1.2 1.2.5-1.2.5-.5 1.2-.5-1.2-1.2-.5 1.2-.5z"/>',
  camera: '<path d="M4 8.5A2.5 2.5 0 0 1 6.5 6h1.7l1.5-2h4.6l1.5 2h1.7A2.5 2.5 0 0 1 20 8.5v9a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5z"/><circle cx="12" cy="13" r="3.5"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="8.8" cy="8.8" r="1" fill="currentColor"/><circle cx="15.2" cy="15.2" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/>',
  pen: '<path d="M14.5 5.5l4 4L8 20H4v-4z"/><path d="M12.5 7.5l4 4"/>',
  lasso: '<path d="M7 16.5C4.6 15.3 3.5 13.6 3.5 11.5c0-4 3.8-7 8.5-7s8.5 3 8.5 7-3.8 7-8.5 7c-1.1 0-2.2-.2-3.2-.5"/><path d="M8.8 18c0 1.5-1 2.5-2.5 2.5"/><circle cx="8.8" cy="17" r="1.6"/>',
  rotL: '<path d="M5 9.5A7.5 7.5 0 1 1 6.6 17"/><path d="M4.5 4.5v5h5"/>',
  rotR: '<path d="M19 9.5A7.5 7.5 0 1 0 17.4 17"/><path d="M19.5 4.5v5h-5"/>',
  flipH: '<path d="M12 3.5v17" stroke-dasharray="2 2"/><path d="M9 7L4 17h5zM15 7l5 10h-5z"/>',
  flipV: '<path d="M3.5 12h17" stroke-dasharray="2 2"/><path d="M7 9L17 4v5zM7 15l10 5v-5z"/>',
  free: '<path d="M4 9V5.5A1.5 1.5 0 0 1 5.5 4H9M15 4h3.5A1.5 1.5 0 0 1 20 5.5V9M20 15v3.5a1.5 1.5 0 0 1-1.5 1.5H15M9 20H5.5A1.5 1.5 0 0 1 4 18.5V15"/>',
  orig: '<rect x="3.5" y="5.5" width="17" height="13" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M20.5 15.5l-4.5-4-7 7"/>',
  sq: '<rect x="5" y="5" width="14" height="14" rx="2"/>',
  port: '<rect x="6" y="4" width="12" height="16" rx="2"/>',
  story: '<rect x="7.5" y="3" width="9" height="18" rx="2"/>',
  wide: '<rect x="3" y="7" width="18" height="10" rx="2"/>',
  haze: '<path d="M4 9h12M4 13h16M8 17h12"/><path d="M17 6a3 3 0 0 1 3 3"/>',
  restore: '<rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M7 15l3.5-3.5 2.5 2.5 2-2L18 15"/><path d="M16 3v4M14 5h4"/>',
  upscale: '<path d="M14 4h6v6M20 4l-7 7"/><rect x="4" y="12" width="8" height="8" rx="1.5"/>',
  copyStyle: '<rect x="3.5" y="7.5" width="10" height="13" rx="2"/><path d="M8 4h10.5a2 2 0 0 1 2 2v10.5"/><path d="M6.5 16l2.2-2.2 1.6 1.6 1.2-1.2 1.5 1.8"/>',
  person: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.8 3.6-6 7-6s6.2 2.2 7 6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4.5 7h15M10 4h4M6.5 7l1 12.5h9l1-12.5"/>',
  sunUp: '<circle cx="12" cy="13" r="4"/><path d="M12 4v2M4.5 13h2M17.5 13h2M6.7 7.7l1.4 1.4M15.9 9.1l1.4-1.4M7 20h10"/>',
  moonDown: '<path d="M18.5 14A6.5 6.5 0 0 1 10 5.5a6.5 6.5 0 1 0 8.5 8.5z"/><path d="M7 20h10"/>',
  eraserB: '<path d="M14.5 4.5l5 5-8.5 8.5H6.5l-2.5-2.5a1.5 1.5 0 0 1 0-2.1z"/><path d="M12 18h8"/>',
  keep: '<path d="M12 5v14M5 12h14"/><circle cx="12" cy="12" r="8.4"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.7"/><path d="M20.5 15.5l-4.5-4.2-8 7.7"/>',
  none: '<circle cx="12" cy="12" r="8.4"/><path d="M6 18L18 6"/>',
  blurBg: '<circle cx="12" cy="9" r="3"/><path d="M6.5 19c.6-3 2.8-4.8 5.5-4.8s4.9 1.8 5.5 4.8"/><path d="M3.5 6v12M20.5 6v12" stroke-dasharray="1.5 2.5"/>',
  fill: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 14l6-5 10 8" stroke-opacity=".5"/>',
  cut: '<circle cx="6.5" cy="17.5" r="2.5"/><circle cx="17.5" cy="17.5" r="2.5"/><path d="M8.3 15.7L18 4M15.7 15.7L6 4"/>',
};

// caminho do ajuste → ícone
const BY_KEY = {
  exposure: 'sun', contrast: 'contrast', highlights: 'highlights', shadows: 'shadows', whites: 'whites', blacks: 'blacks',
  clarity: 'clarity', saturation: 'drop', vibrance: 'vibrance', warmth: 'temp', tint: 'tint', fade: 'fade', sharpen: 'sharpen',
  vignette: 'vignette', amount: 'amount', grain: 'grain', grainSize: 'grainSize', grainColor: 'grainColor', bloom: 'bloom',
  halation: 'halation', flare: 'flare', flareX: 'moveX', flareY: 'moveY', leakAmt: 'leak', burn: 'burn', dust: 'dust',
  scratch: 'scratch', degrain: 'degrain', spots: 'spot', hair: 'hair', glow: 'glow', color: 'palette', lens: 'lens',
  noise: 'noise', smooth: 'smooth', eyes: 'eye', teeth: 'teeth', brush: 'brush', strength: 'strength', blur: 'blur',
  feather: 'feather', angle: 'angle', zoom: 'zoom', persV: 'persV', persH: 'persH', border: 'border', size: 'size',
  rot: 'rotate', opacity: 'opacity', shHue: 'moon', shSat: 'moon', hiHue: 'sun', hiSat: 'sun', balance: 'balance',
};
export function iconFor(path, hint) {
  const name = hint || BY_KEY[path.split('.').pop()] || (path.startsWith('hsl.') ? ['hue', 'drop', 'lum'][+path.split('.').pop()] : null)
    || (path.startsWith('skin.') ? 'face' : path === 'human.skin' ? 'pores' : 'amount');
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.amount}</svg>`;
}
export const ICONS = P;
export const icon = (name, sw = 1.7) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

// items: [{ k: caminho, label, min, max, step, unit, icon, swatch }]
export function dialHTML(id, items, sel) {
  const cur = items.find((i) => i.k === sel) || items[0];
  return `<div class="dial${items.length === 1 ? ' single' : ''}" data-dial="${id}" data-sel="${esc(cur.k)}">
    <div class="dial-top"><b class="dial-name"></b><output class="dial-val"></output></div>
    <div class="ruler" tabindex="0" role="slider" aria-label="${esc(cur.label)}"><canvas></canvas><i class="ruler-pin" aria-hidden="true"></i></div>
    <div class="dtools" role="toolbar">${items.map((it) => `<button class="dtool" type="button" data-k="${esc(it.k)}" data-min="${it.min}" data-max="${it.max}" data-step="${it.step || 1}" data-unit="${esc(it.unit || '')}" data-label="${esc(it.label)}" aria-pressed="${it.k === cur.k}"><span class="dtool-c">${it.swatch ? `<i class="dtool-sw" style="background:${it.swatch}"></i>` : iconFor(it.k, it.icon)}<em></em></span><span class="dtool-l">${esc(it.label)}</span></button>`).join('')}</div>
  </div>`;
}

const fmt = (v, step, unit, signed) => {
  const d = step < 1 ? (step < 0.1 ? 2 : 1) : 0;
  const s = Number(v).toFixed(d);
  return (signed && v > 0 ? '+' : '') + s + unit;
};

// api: { get(k), set(k, v), def(k), input(k, v), commit(k), select(k) }
export function bindDial(root, api) {
  const dial = root.querySelector('.dial');
  if (!dial) return;
  const ruler = dial.querySelector('.ruler'), canvas = ruler.querySelector('canvas');
  const nameEl = dial.querySelector('.dial-name'), valEl = dial.querySelector('.dial-val');
  const tools = [...dial.querySelectorAll('.dtool')];
  let cur = tools.find((t) => t.getAttribute('aria-pressed') === 'true') || tools[0];
  const spec = (t) => ({ k: t.dataset.k, min: +t.dataset.min, max: +t.dataset.max, step: +t.dataset.step, unit: t.dataset.unit, label: t.dataset.label });
  const snap = (v, s) => { const r = Math.round((v - s.min) / s.step) * s.step + s.min; return Math.max(s.min, Math.min(s.max, +r.toFixed(4))); };
  const ppu = (s) => Math.max(2.6, Math.min(9, 520 / ((s.max - s.min) / s.step))); // px por passo

  function paintTool(t) {
    const s = spec(t), v = api.get(s.k), d = api.def(s.k);
    const changed = d != null && Math.abs(v - d) > 1e-9;
    t.classList.toggle('changed', changed);
    t.querySelector('em').textContent = t === cur ? fmt(v, s.step, '', s.min < 0) : '';
  }
  function draw() {
    const s = spec(cur), v = api.get(s.k), d = api.def(s.k);
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const w = ruler.clientWidth, h = ruler.clientHeight;
    if (!w) return;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
    const g = canvas.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    const u = ppu(s), cx = w / 2;
    // marca a cada N passos para nunca ficar apertado (mínimo 7 px entre traços)
    let every = 1;
    for (const e of [1, 2, 5, 10, 20, 25, 50, 100]) { every = e; if (u * e >= 7) break; }
    const first = Math.ceil((s.min - s.min) / s.step / every) * every;
    const total = Math.round((s.max - s.min) / s.step);
    const css = getComputedStyle(ruler);
    const cMinor = css.getPropertyValue('--tick').trim() || '#c9c9cf', cMajor = css.getPropertyValue('--tick-major').trim() || '#8d8d95';
    const cAcc = css.getPropertyValue('--tick-acc').trim() || '#ff5a2c';
    const y0 = h / 2;
    for (let i = first; i <= total; i += every) {
      const val = s.min + i * s.step;
      const x = cx + ((val - v) / s.step) * u;
      if (x < -2 || x > w + 2) continue;
      const major = Math.round(i / every) % 5 === 0;
      const isDef = d != null && Math.abs(val - d) < s.step / 2;
      const len = isDef ? 18 : major ? 14 : 8;
      g.strokeStyle = isDef ? cAcc : major ? cMajor : cMinor;
      g.lineWidth = isDef || major ? 1.5 : 1;
      g.beginPath();
      g.moveTo(Math.round(x) + 0.5, y0 - len / 2);
      g.lineTo(Math.round(x) + 0.5, y0 + len / 2);
      g.stroke();
    }
    // trecho entre o padrão e o valor atual, em laranja
    if (d != null && Math.abs(v - d) > 1e-9) {
      const xd = cx + ((d - v) / s.step) * u;
      g.strokeStyle = cAcc; g.lineWidth = 3; g.lineCap = 'round';
      g.beginPath(); g.moveTo(Math.max(0, Math.min(w, xd)), h - 3); g.lineTo(cx, h - 3); g.stroke();
    }
  }
  function head() {
    const s = spec(cur), v = api.get(s.k);
    nameEl.textContent = s.label;
    valEl.textContent = fmt(v, s.step, s.unit, s.min < 0);
    ruler.setAttribute('aria-label', s.label);
    ruler.setAttribute('aria-valuemin', s.min); ruler.setAttribute('aria-valuemax', s.max); ruler.setAttribute('aria-valuenow', v);
    ruler.setAttribute('aria-valuetext', valEl.textContent);
  }
  function refresh() { head(); tools.forEach(paintTool); draw(); }
  function setVal(v, live = true) {
    const s = spec(cur);
    const nv = snap(v, s);
    if (nv === api.get(s.k)) return;
    api.set(s.k, nv);
    head(); paintTool(cur); draw();
    if (live) api.input(s.k, nv);
  }
  tools.forEach((t) => {
    t.addEventListener('click', () => {
      if (t === cur) return;
      const prev = cur; cur = t;
      tools.forEach((x) => x.setAttribute('aria-pressed', String(x === cur)));
      dial.dataset.sel = cur.dataset.k;
      paintTool(prev); refresh();
      api.select?.(cur.dataset.k);
      center(t, true);
    });
    t.addEventListener('dblclick', () => { if (t !== cur) return; const d = api.def(cur.dataset.k); if (d != null) { setVal(d); api.commit(cur.dataset.k); } });
  });

  // arrastar a régua: puxar para a esquerda aumenta (como girar um anel)
  let drag = null;
  ruler.addEventListener('pointerdown', (e) => {
    const s = spec(cur);
    drag = { x: e.clientX, v: api.get(s.k), moved: false, id: e.pointerId };
    ruler.setPointerCapture?.(e.pointerId);
    ruler.classList.add('dragging');
  });
  ruler.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const s = spec(cur), dx = e.clientX - drag.x;
    if (Math.abs(dx) > 2) drag.moved = true;
    let v = drag.v - (dx / ppu(s)) * s.step;
    // "ímã" no valor padrão: fácil voltar ao zero
    const d = api.def(s.k);
    if (d != null && Math.abs(v - d) < s.step * 2.5 && Math.abs(drag.v - d) > s.step * 2.5) {
      if (api.get(s.k) !== d && navigator.vibrate) navigator.vibrate(6);
      v = d;
    }
    setVal(v);
  });
  const end = () => { if (!drag) return; const moved = drag.moved; drag = null; ruler.classList.remove('dragging'); if (moved) api.commit(cur.dataset.k); };
  ruler.addEventListener('pointerup', end);
  ruler.addEventListener('pointercancel', end);
  ruler.addEventListener('dblclick', () => { const d = api.def(cur.dataset.k); if (d != null) { setVal(d); api.commit(cur.dataset.k); } });
  let wheelT = 0;
  ruler.addEventListener('wheel', (e) => {
    e.preventDefault();
    const s = spec(cur), dir = (Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY) > 0 ? 1 : -1;
    setVal(api.get(s.k) + dir * s.step * (e.shiftKey ? 10 : 1));
    clearTimeout(wheelT); wheelT = setTimeout(() => api.commit(s.k), 350);
  }, { passive: false });
  ruler.addEventListener('keydown', (e) => {
    const s = spec(cur), v = api.get(s.k);
    const map = { ArrowRight: s.step, ArrowUp: s.step, ArrowLeft: -s.step, ArrowDown: -s.step, PageUp: s.step * 10, PageDown: -s.step * 10 };
    if (e.key in map) setVal(v + map[e.key]);
    else if (e.key === 'Home') setVal(s.min);
    else if (e.key === 'End') setVal(s.max);
    else if (e.key === 'Delete' || e.key === 'Backspace') { const d = api.def(s.k); if (d != null) setVal(d); }
    else return;
    e.preventDefault();
    clearTimeout(wheelT); wheelT = setTimeout(() => api.commit(s.k), 350);
  });
  if (window.ResizeObserver) new ResizeObserver(draw).observe(ruler);
  refresh();
  center(cur, false);
  return { refresh };
  // centraliza a ferramenta na fileira (só rola a fileira, nunca a página)
  function center(t, smooth) {
    const row = t.parentElement;
    if (row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: t.offsetLeft - row.clientWidth / 2 + t.offsetWidth / 2, behavior: smooth ? 'smooth' : 'auto' });
  }
}
