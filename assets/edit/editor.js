// Editor de fotos da Refoto. Tudo no navegador: a prévia trabalha numa cópia
// reduzida e a exportação refaz tudo em resolução cheia.
//
// Ordem: foto → retoque → clarear/escurecer → cor e luz → fundo → efeitos de
// filme → corte/perspectiva → moldura/borda → texto
import { detectFaces, segmentPerson, segmentClasses, IDX } from '../engine.js';
import { humanize, zeroHuman, HUMAN_PRESET, humanIsIdentity } from './humanize.js';
import { ADJ_DEFS, HSL_BANDS, FILTERS, zeroAdj, zeroHsl, zeroSplit, zeroSkin, effective, isIdentity, applyTone, autoParams } from './filters.js';
import { zeroFx, zeroFrame, LEAKS, FRAMES, applyFx, fxIsIdentity, applyFrame, frameIsIdentity } from './fx.js';
import { dehaze, denoise, upscale, restore as restoreOld, styleMatch } from './lab.js';
import { retouch } from './retouch.js';
import { makeCanvas, g2d, copyCanvas, blurCanvas, canvasToBlob } from './util.js';
import { inpaint } from './inpaint.js';
import { dialHTML, bindDial, icon } from './dial.js';

// Prévia: no celular 1200 px já passa da tela (até 1290 px físicos) e mantém
// o editor rápido; em tela grande (computador, tablet, Retina) sobe até 1600
// para a foto não ficar ampliada e borrada.
const PREV_MAX = (() => {
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  if (Math.min(innerWidth, innerHeight) < 600) return 1200;
  return Math.max(1200, Math.min(1600, Math.round(Math.max(innerWidth, innerHeight) * dpr * 0.6)));
})();
const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ASPECTS = [['free', 'Livre'], ['orig', 'Original'], ['1:1', '1:1'], ['4:5', '4:5'], ['3:4', '3:4'], ['2:3', '2:3'], ['9:16', '9:16'], ['16:9', '16:9']];
const SWATCHES = ['#ffffff', '#f4efe8', '#16120f', '#ff5a2c', '#2f6bff', '#1f9d68', '#ffd84d', 'grad:#ffd9c7,#ff8a6a', 'grad:#cfe6ff,#6f8cff', 'grad:#d8f2e2,#5bbf8a', 'grad:#2b2540,#6b4fa0'];
const BORDER_COLORS = ['#ffffff', '#f4efe8', '#e9e2d6', '#16120f', '#2a2a2a', '#ff5a2c', '#ffd84d', '#9cc6f5'];
const FONTS = [['Inter', 'Inter'], ['Bricolage Grotesque', 'Bricolage'], ['Georgia', 'Serifa'], ['Courier New', 'Máquina'], ['Impact', 'Impacto'], ['cursive', 'Manuscrita']];
// 7 categorias (com sub-abas) no lugar de 14 abas soltas
const CATS = [
  ['filtros', 'Filtros', [['filter', 'Filtros']]],
  ['ajustar', 'Ajustar', [['adjust', 'Luz'], ['color', 'Cor'], ['fx', 'Efeitos']]],
  ['rosto', 'Rosto', [['retouch', 'Retoque'], ['human', 'Humanizar']]],
  ['melhorar', 'Melhorar', [['lab', 'Um toque']]],
  ['remover', 'Remover', [['erase', 'Objetos'], ['bg', 'Fundo']]],
  ['cortar', 'Cortar', [['crop', 'Cortar e girar']]],
  ['texto', 'Texto', [['text', 'Texto'], ['frame', 'Bordas']]],
];
const catOf = (t) => CATS.find((c) => c[2].some(([id]) => id === t))?.[0] || null;
const ICON = {
  filtros: '<circle cx="9" cy="9.5" r="5.5"/><circle cx="15" cy="9.5" r="5.5"/><circle cx="12" cy="15" r="5.5"/>',
  ajustar: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  rosto: '<circle cx="12" cy="12" r="8.5"/><path d="M9 10.2v.6M15 10.2v.6M8.8 14.6c1.8 1.8 4.6 1.8 6.4 0"/>',
  melhorar: '<path d="M11 3.5l1.7 4.6 4.6 1.7-4.6 1.7L11 16.1l-1.7-4.6-4.6-1.7 4.6-1.7z"/><path d="M18 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  remover: '<path d="M14.5 4.5l5 5-8.5 8.5H6.5l-2.5-2.5a1.5 1.5 0 0 1 0-2.1z"/><path d="M9 9.5l5 5M12 18h8"/>',
  cortar: '<path d="M7 3v12.5a1.5 1.5 0 0 0 1.5 1.5H21"/><path d="M3 7h12.5A1.5 1.5 0 0 1 17 8.5V21"/>',
  texto: '<path d="M5 7V5h14v2M12 5v14M9 19h6"/>',
  undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  compare: '<rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M12 4.5h6a2.5 2.5 0 0 1 2.5 2.5v10a2.5 2.5 0 0 1-2.5 2.5h-6z" fill="currentColor"/>',
  more: '<circle cx="5.5" cy="12" r="1.4" fill="currentColor"/><circle cx="12" cy="12" r="1.4" fill="currentColor"/><circle cx="18.5" cy="12" r="1.4" fill="currentColor"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  down: '<path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"/>',
  reset: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4.5V9h4.5"/>',
};
const ico = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
const LAB = [
  // (automático fica em Ajustar › Luz; humanizar em Rosto; fundo liso em Remover › Fundo)
  ['dehaze', 'haze', 'Tirar neblina', 'Contraste e cor em fotos lavadas'],
  ['denoise', 'moon', 'Reduzir ruído', 'Limpa o granulado de fotos noturnas'],
  ['restore', 'restore', 'Restaurar foto antiga', 'Poeira, arranhões e cor desbotada'],
  ['up2', 'upscale', 'Ampliar 2×', 'Mais resolução para imprimir ou cortar'],
];
// 15 filtros + Original: os mais distintos de cada família (os outros seguem
// funcionando para edições copiadas antes, só não aparecem na lista)
const FILTER_PICK = new Set(['none', 'vivid', 'warm', 'cool', 'p400', 'g200', 'slide', 'superia', 'expired', 'cinema', 'tungsten', 'pastel', 'summer', 'retro', 'bw', 'noir']);
const CLIP_KEY = 'refoto:edit-clipboard';

const S = {
  name: 'foto', work: null, prev: null, prevOrig: null, k: 1,
  faces: null, facesBusy: false, seg: null, segBase: null, segBusy: false,
  eraseMask: null, dodge: null, burn: null, hm: null, hmBusy: false, hv: 0,
  tab: 'filter', cat: 'filtros', lastSub: {}, dialSel: {}, collapsed: false, dbUsed: false, eraseMarked: false, brush: { size: 46, mode: 'erase', erase: 'brush', db: 'dodge' }, bgBrush: false,
  hslBand: 'red', textSel: -1, textBoxes: [],
  history: [], future: [], wv: 0, mv: 0, dv: 0, cache: {}, lastBox: null, busy: false,
};
let P = defaults();

function defaults() {
  return {
    adj: zeroAdj(), auto: null, filter: 'none', amount: 100,
    hsl: zeroHsl(), split: zeroSplit(), skin: zeroSkin(),
    fx: zeroFx(), frame: zeroFrame(), human: zeroHuman(),
    retouch: { smooth: 0, eyes: 0, teeth: 0 },
    db: { strength: 55 },
    bg: { mode: 'none', color: '#ffffff', blur: 45, feather: 35, image: null, imageId: 0 },
    geo: { rot: 0, fh: false, fv: false, angle: 0, aspect: 'free', zoom: 1, cx: 0.5, cy: 0.5, persV: 0, persH: 0 },
    texts: [],
  };
}
const cloneP = (p) => {
  const c = JSON.parse(JSON.stringify({ ...p, bg: { ...p.bg, image: null } }));
  c.bg.image = p.bg.image; // canvas não vira JSON: guarda a referência
  return c;
};
// o que uma "fórmula" leva (o que não depende da foto)
const RECIPE_KEYS = ['adj', 'auto', 'filter', 'amount', 'hsl', 'split', 'skin', 'fx', 'frame', 'retouch', 'human'];
const pickRecipe = (p) => JSON.parse(JSON.stringify(Object.fromEntries(RECIPE_KEYS.map((k) => [k, p[k]]))));
function mergeRecipe(r) {
  const d = defaults();
  for (const k of RECIPE_KEYS) if (r[k] !== undefined) P[k] = typeof d[k] === 'object' && d[k] && !Array.isArray(d[k]) && r[k] ? { ...d[k], ...JSON.parse(JSON.stringify(r[k])) } : r[k];
}

// ---------- montagem da interface ----------
let dlg, cv, ov, statusEl;
function ensureUI() {
  if (dlg) return;
  document.body.insertAdjacentHTML('beforeend', `
<dialog id="editor" class="editor" aria-labelledby="edTitle">
  <div class="ed" id="edRoot">
    <div class="ed-top">
      <div class="ed-left">
        <button class="ed-ib" id="edClose" type="button" aria-label="Voltar" title="Voltar">${ico('back')}</button>
        <div class="ed-name"><b id="edTitle">Editar foto</b><small id="edDims"></small></div>
      </div>
      <div class="ed-history">
        <button class="ed-ib" id="edUndo" type="button" aria-label="Desfazer" title="Desfazer (Ctrl+Z)">${ico('undo')}</button>
        <button class="ed-ib" id="edRedo" type="button" aria-label="Refazer" title="Refazer (Ctrl+Y)">${ico('redo')}</button>
      </div>
      <div class="ed-actions">
        <button class="ed-ib" id="edCompare" type="button" aria-label="Segure para ver o original" title="Segure para ver o original (ou segure na foto)">${ico('compare')}</button>
        <button class="ed-ib" id="edMore" type="button" aria-label="Mais opções" aria-haspopup="menu" aria-expanded="false" title="Mais opções">${ico('more')}</button>
        <button class="btn sm accent ed-save" id="edSave" type="button">${ico('down')}<span>Baixar</span></button>
      </div>
      <div class="ed-menu" id="edMenu" role="menu" hidden>
        <label class="ed-mi">Formato<select id="edFormat" aria-label="Formato do arquivo"><option value="auto">Automático</option><option value="jpg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select></label>
        <button type="button" role="menuitem" data-mi="copy">Copiar edição</button>
        <button type="button" role="menuitem" data-mi="paste">Colar edição</button>
        <button type="button" role="menuitem" data-mi="open">Abrir outra foto</button>
      </div>
    </div>
    <div class="ed-stage" id="edStage">
      <div class="ed-wrap" id="edWrap"><canvas id="edCanvas"></canvas><canvas id="edOverlay"></canvas></div>
      <span class="ed-orig" id="edOrig" hidden>Original</span>
      <p class="ed-toast" id="edStatus" role="status" aria-live="polite"></p>
      <div class="ed-busy" id="edBusy" hidden><span class="spin"></span><span id="edBusyText">Processando…</span></div>
    </div>
    <div class="ed-side">
      <div class="ed-cats" role="tablist" aria-label="Ferramentas">
        ${CATS.map(([id, n]) => `<button class="ed-cat" role="tab" type="button" data-cat="${id}" aria-selected="false">${ico(id)}<span>${n}</span><i class="dirty" hidden></i></button>`).join('')}
      </div>
      <div class="ed-sub" id="edSub"></div>
      <div class="ed-panel" id="edPanel"></div>
    </div>
  </div>
</dialog>`);
  dlg = $('#editor'); cv = $('#edCanvas'); ov = $('#edOverlay'); statusEl = $('#edStatus');
  const menu = $('#edMenu'), moreB = $('#edMore');
  const setMenu = (on) => { menu.hidden = !on; moreB.setAttribute('aria-expanded', String(on)); };
  $('#edClose').addEventListener('click', () => {
    if (S.busy) return;
    if (S.history.length > 1 && !S.saved && !confirm('Fechar sem baixar? As edições desta foto serão perdidas.')) return;
    dlg.close();
  });
  dlg.addEventListener('cancel', (e) => {
    if (!menu.hidden) { e.preventDefault(); setMenu(false); return; }
    if (S.busy) e.preventDefault();
  });
  dlg.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => {
    const c = b.dataset.cat;
    // no celular, tocar de novo na categoria esconde o painel e mostra mais foto
    if (c === S.cat && matchMedia('(max-width: 860px)').matches) { setCollapsed(!S.collapsed); return; }
    setCollapsed(false);
    setTab(S.lastSub[c] || CATS.find((x) => x[0] === c)[2][0][0]);
  }));
  $('#edUndo').addEventListener('click', undo);
  $('#edRedo').addEventListener('click', redo);
  const showOrig = (on) => { if (S.showOrig === on) return; S.showOrig = on; $('#edOrig').hidden = !on; render(); };
  const hold = $('#edCompare');
  hold.addEventListener('pointerdown', () => showOrig(true));
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) hold.addEventListener(ev, () => showOrig(false));
  // segurar na foto também mostra o original (nas ferramentas sem pincel)
  const stage = $('#edStage');
  stage.addEventListener('pointerdown', (e) => { if (S.busy || e.target === ov && ov.style.pointerEvents !== 'none') return; if (e.target === cv || e.target === stage || e.target.id === 'edWrap') showOrig(true); });
  for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) stage.addEventListener(ev, () => showOrig(false));
  moreB.addEventListener('click', (e) => { e.stopPropagation(); setMenu(menu.hidden); });
  dlg.addEventListener('click', (e) => { if (!menu.hidden && !e.target.closest('#edMenu, #edMore')) setMenu(false); });
  menu.querySelectorAll('[data-mi]').forEach((b) => b.addEventListener('click', async () => {
    setMenu(false);
    const a = b.dataset.mi;
    if (a === 'copy') copyEdit();
    if (a === 'paste') pasteEdit();
    if (a === 'open') {
      const [f] = await pickFile();
      if (f) try { openEditor(await fileToCanvas(f, 4096), f.name); } catch (e) { status(e.message); }
    }
  }));
  $('#edSave').addEventListener('click', exportImage);
  dlg.addEventListener('keydown', (e) => {
    if (e.target.matches('input[type=text], textarea')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); redo(); }
  });
  if (window.ResizeObserver) new ResizeObserver(() => dlg.open && fit()).observe(stage);
  else addEventListener('resize', () => dlg.open && fit());
  bindPointer();
}

function setCollapsed(on) {
  S.collapsed = on;
  $('#edRoot').classList.toggle('collapsed', on);
}

let toastT = 0;
function status(t) {
  clearTimeout(toastT);
  statusEl.textContent = t || '';
  statusEl.classList.toggle('show', !!t);
  if (t) toastT = setTimeout(() => statusEl.classList.remove('show'), Math.min(9000, 2600 + t.length * 45));
}
function busy(on, text = 'Processando…') {
  S.busy = on;
  $('#edBusy').hidden = !on;
  $('#edBusyText').textContent = text;
}
const tick = () => new Promise((r) => setTimeout(r, 30));

// ---------- abrir ----------
// opts: { tab: aba inicial, action: 'human' | 'removebg' | 'auto' (atalhos da tela inicial) }
export function openEditor(canvas, name = 'foto', init = null, opts = {}) {
  ensureUI();
  S.name = name.replace(/\.[^.]+$/, '');
  S.work = copyCanvas(canvas);
  S.faces = null; S.seg = null; S.segBase = null; S.hm = null;
  S.history = []; S.future = []; S.cache = {}; S.wv++; S.mv++; S.dv++;
  S.textSel = -1; S.dbUsed = false; S.eraseMarked = false; S.saved = false; S.bgBrush = false;
  P = defaults();
  if (init) mergeRecipe(init);
  rebuildPrev(true);
  S.prevOrig = S.prev;
  S.history.push(snapshot());
  $('#edTitle').textContent = S.name;
  $('#edTitle').title = S.name;
  $('#edDims').textContent = `${S.work.width}×${S.work.height}`;
  setCollapsed(false);
  if (!dlg.open) dlg.showModal();
  const tab = opts.tab || (init?.filter && init.filter !== 'none' ? 'filter' : S.tab || 'filter');
  setTab(catOf(tab) ? tab : 'filter');
  status('');
  if (opts.action) runLab(opts.action === 'removebg' ? 'removebg' : opts.action);
}

function rebuildPrev(resetMasks = false) {
  const s = Math.min(1, PREV_MAX / Math.max(S.work.width, S.work.height));
  S.prev = copyCanvas(S.work, S.work.width * s, S.work.height * s);
  S.k = S.prev.width / S.work.width;
  S.eraseMask = makeCanvas(S.prev.width, S.prev.height);
  if (resetMasks || !S.dodge) { S.dodge = makeCanvas(S.prev.width, S.prev.height); S.burn = makeCanvas(S.prev.width, S.prev.height); S.dv++; }
}

// ---------- histórico ----------
function snapshot() { return { p: cloneP(P), work: S.work, seg: S.seg, dodge: S.dodge, burn: S.burn }; }
function commit() {
  S.history.push(snapshot());
  if (S.history.length > 40) S.history.shift();
  S.future = [];
  S.saved = false;
  syncUndo();
}
function restore(s) {
  P = cloneP(s.p);
  if (S.work !== s.work) { S.work = s.work; rebuildPrev(); S.wv++; S.faces = null; }
  if (S.seg !== s.seg) { S.seg = s.seg; S.mv++; }
  if (S.dodge !== s.dodge || S.burn !== s.burn) { S.dodge = s.dodge; S.burn = s.burn; S.dv++; }
  renderPanel();
  render();
  syncUndo();
}
function undo() { if (S.history.length > 1 && !S.busy) { S.future.push(S.history.pop()); restore(S.history[S.history.length - 1]); } }
function redo() { if (S.future.length && !S.busy) { const s = S.future.pop(); S.history.push(s); restore(s); } }
function syncUndo() { $('#edUndo').disabled = S.history.length <= 1; $('#edRedo').disabled = !S.future.length; syncDirty(); }

// o que cada aba mudou (bolinha laranja nas categorias e botão Zerar)
const DIRTY = {
  filter: () => P.filter !== 'none',
  adjust: () => !!P.auto || Object.values(P.adj).some(Boolean),
  color: () => JSON.stringify([P.hsl, P.split, P.skin]) !== JSON.stringify([zeroHsl(), zeroSplit(), zeroSkin()]),
  fx: () => !fxIsIdentity(P.fx),
  dodge: () => S.dbUsed,
  retouch: () => !!(P.retouch.smooth || P.retouch.eyes || P.retouch.teeth),
  human: () => !humanIsIdentity(P.human),
  bg: () => P.bg.mode !== 'none',
  erase: () => S.eraseMarked,
  crop: () => !geoIsIdentity(P.geo),
  text: () => P.texts.length > 0,
  frame: () => !frameIsIdentity(P.frame),
};
const isDirty = (t) => { try { return !!DIRTY[t]?.(); } catch { return false; } };
const RESET = {
  filter: () => { P.filter = 'none'; P.amount = 100; },
  adjust: () => { P.adj = zeroAdj(); P.auto = null; },
  color: () => { P.hsl = zeroHsl(); P.split = zeroSplit(); P.skin = zeroSkin(); },
  fx: () => { P.fx = zeroFx(); },
  dodge: () => { S.dodge = makeCanvas(S.prev.width, S.prev.height); S.burn = makeCanvas(S.prev.width, S.prev.height); S.dv++; S.dbUsed = false; },
  retouch: () => { P.retouch = { smooth: 0, eyes: 0, teeth: 0 }; },
  human: () => { P.human = zeroHuman(); },
  bg: () => { P.bg = defaults().bg; S.bgBrush = false; },
  erase: () => { S.eraseMask.getContext('2d').clearRect(0, 0, S.eraseMask.width, S.eraseMask.height); S.eraseMarked = false; },
  crop: () => { P.geo = defaults().geo; },
  text: () => { P.texts = []; S.textSel = -1; },
  frame: () => { P.frame = zeroFrame(); },
};
const RESET_LABEL = { erase: 'Limpar' };
function syncDirty() {
  if (!dlg) return;
  dlg.querySelectorAll('[data-cat]').forEach((b) => {
    const c = CATS.find((x) => x[0] === b.dataset.cat);
    b.querySelector('.dirty').hidden = !c[2].some(([id]) => isDirty(id));
  });
  dlg.querySelectorAll('#edSub [data-tab]').forEach((b) => { b.querySelector('.dirty').hidden = !isDirty(b.dataset.tab); });
  const r = $('#edReset');
  if (r) r.disabled = !isDirty(S.tab);
  const er = $('#edErase');
  if (er) er.disabled = !S.eraseMarked;
}

// ---------- etapas ----------
const toneParams = (p = P) => effective(p);

function stRetouch(src, faces, scale, r) {
  if (!faces?.length || (!r.smooth && !r.eyes && !r.teeth)) return src;
  return retouch(copyCanvas(src), faces, r, scale);
}

function stDodgeBurn(src, dodge, burn, strength) {
  if (!dodge || !burn) return src;
  const w = src.width, h = src.height;
  const dm = g2d(copyCanvas(dodge, w, h)).getImageData(0, 0, w, h).data;
  const bm = g2d(copyCanvas(burn, w, h)).getImageData(0, 0, w, h).data;
  let any = false;
  for (let i = 3; i < dm.length; i += 16) if (dm[i] || bm[i]) { any = true; break; }
  if (!any) return src;
  const c = copyCanvas(src);
  const g = g2d(c);
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const s = (strength / 100) * 0.75;
  for (let i = 0; i < d.length; i += 4) {
    const a = (dm[i + 3] / 255) * s, b = (bm[i + 3] / 255) * s;
    if (!a && !b) continue;
    for (let k = 0; k < 3; k++) {
      let v = d[i + k] / 255;
      v = v + (1 - v) * v * a * 1.4; // clarear protege brancos
      v = v - v * (1 - v * 0.5) * b; // escurecer protege pretos
      d[i + k] = v * 255;
    }
  }
  g.putImageData(img, 0, 0);
  return c;
}

function stTone(src, TP) {
  if (isIdentity(TP)) return src;
  const c = copyCanvas(src);
  const g = g2d(c);
  const img = g.getImageData(0, 0, c.width, c.height);
  const blur = TP.sharpen ? g2d(blurCanvas(src, Math.max(1, c.width / 700))).getImageData(0, 0, c.width, c.height) : null;
  const blurL = TP.clarity ? g2d(blurCanvas(src, Math.max(2, c.width / 45))).getImageData(0, 0, c.width, c.height) : null;
  g.putImageData(applyTone(img, TP, blur, blurL), 0, 0);
  return c;
}

function bgFill(g, w, h, color) {
  if (color.startsWith('grad:')) {
    const [a, b] = color.slice(5).split(',');
    const gr = g.createLinearGradient(0, 0, w * 0.3, h);
    gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr;
  } else g.fillStyle = color;
  g.fillRect(0, 0, w, h);
}

function stBg(src, seg, bg) {
  if (bg.mode === 'none' || !seg) return src;
  const w = src.width, h = src.height;
  const m0 = copyCanvas(seg, w, h);
  const mask = blurCanvas(m0, (bg.feather / 100) * w * 0.006 + 0.5);
  const fg = copyCanvas(src);
  const fgG = g2d(fg);
  fgG.globalCompositeOperation = 'destination-in';
  fgG.drawImage(mask, 0, 0);
  const out = makeCanvas(w, h);
  const g = g2d(out);
  if (bg.mode === 'blur') {
    // desfoca só o fundo, em camadas, para a pessoa não "vazar" como halo
    const r = (bg.blur / 100) * w * 0.03 + 1;
    const only = copyCanvas(src);
    const og = g2d(only);
    og.globalCompositeOperation = 'destination-out';
    og.drawImage(mask, 0, 0);
    g.drawImage(blurCanvas(src, r * 4), 0, 0);
    g.drawImage(blurCanvas(only, r * 4), 0, 0);
    g.drawImage(blurCanvas(only, r * 2), 0, 0);
    g.drawImage(blurCanvas(only, r), 0, 0);
  } else if (bg.mode === 'color') {
    bgFill(g, w, h, bg.color);
  } else if (bg.mode === 'image' && bg.image) {
    const im = bg.image;
    const s = Math.max(w / im.width, h / im.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(im, (w - im.width * s) / 2, (h - im.height * s) / 2, im.width * s, im.height * s);
  }
  g.drawImage(fg, 0, 0);
  return out;
}

const avgFaceW = (faces) => (faces?.length ? faces.reduce((s, f) => s + f.box.w, 0) / faces.length : null);
function stHuman(src, h, hm, faceW) {
  if (humanIsIdentity(h)) return src;
  return humanize(src, h, { skin: hm?.skin, hair: hm?.hair, faceW });
}

function stFx(src, fx) {
  if (fxIsIdentity(fx)) return src;
  return applyFx(copyCanvas(src), fx);
}

function orient(c, geo) {
  if (!geo.rot && !geo.fh && !geo.fv) return c;
  const sw = geo.rot % 180 ? c.height : c.width, sh = geo.rot % 180 ? c.width : c.height;
  const o = makeCanvas(sw, sh);
  const g = g2d(o);
  g.translate(sw / 2, sh / 2);
  g.rotate((geo.rot * Math.PI) / 180);
  g.scale(geo.fh ? -1 : 1, geo.fv ? -1 : 1);
  g.drawImage(c, -c.width / 2, -c.height / 2);
  return o;
}

// Perspectiva: estica faixas (só estica, nunca encolhe, então não abre buracos)
function perspective(c, geo) {
  const v = geo.persV / 100, hz = geo.persH / 100;
  if (!v && !hz) return c;
  let src = c;
  const W = c.width, H = c.height;
  if (v) {
    const o = makeCanvas(W, H), g = g2d(o);
    g.imageSmoothingQuality = 'high';
    const n = Math.min(H, 260), sh = H / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const s = 1 + Math.abs(v) * 0.5 * (v > 0 ? 1 - t : t);
      g.drawImage(src, 0, i * sh, W, sh + 1, (W - W * s) / 2, i * sh, W * s, sh + 1);
    }
    src = o;
  }
  if (hz) {
    const o = makeCanvas(W, H), g = g2d(o);
    g.imageSmoothingQuality = 'high';
    const n = Math.min(W, 260), sw = W / n;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const s = 1 + Math.abs(hz) * 0.5 * (hz > 0 ? 1 - t : t);
      g.drawImage(src, i * sw, 0, sw + 1, H, i * sw, (H - H * s) / 2, sw + 1, H * s);
    }
    src = o;
  }
  return src;
}

function aspectOf(geo, W, H, workDims) {
  if (geo.aspect === 'free') return W / H;
  if (geo.aspect === 'orig') return geo.rot % 180 ? workDims.h / workDims.w : workDims.w / workDims.h;
  const [a, b] = geo.aspect.split(':').map(Number);
  return a / b;
}

function cropBox(W, H, geo, workDims) {
  const asp = aspectOf(geo, W, H, workDims);
  let bw, bh;
  if (W / H > asp) { bh = H; bw = H * asp; } else { bw = W; bh = W / asp; }
  const th = (geo.angle * Math.PI) / 180, cs = Math.abs(Math.cos(th)), sn = Math.abs(Math.sin(th));
  const k = Math.min(1, W / (bw * cs + bh * sn), H / (bw * sn + bh * cs)) / geo.zoom;
  bw *= k; bh *= k;
  const ex = (bw * cs + bh * sn) / 2, ey = (bw * sn + bh * cs) / 2;
  const cx = clamp(geo.cx * W, ex, W - ex), cy = clamp(geo.cy * H, ey, H - ey);
  return { bw, bh, cx, cy, th, W, H };
}

const geoIsIdentity = (geo) => !geo.rot && !geo.fh && !geo.fv && !geo.angle && geo.aspect === 'free' && geo.zoom === 1 && !geo.persV && !geo.persH;

function stGeo(src, geo, workDims) {
  if (geoIsIdentity(geo)) return { out: src, box: null };
  const o = perspective(orient(src, geo), geo);
  const b = cropBox(o.width, o.height, geo, workDims);
  const out = makeCanvas(b.bw, b.bh);
  const g = g2d(out);
  g.imageSmoothingQuality = 'high';
  g.translate(out.width / 2, out.height / 2);
  g.rotate(b.th);
  g.translate(-b.cx, -b.cy);
  g.drawImage(o, 0, 0);
  return { out, box: b };
}

function stFrame(src, frame) { return frameIsIdentity(frame) ? src : applyFrame(src, frame); }

// Textos: posição e tamanho relativos à imagem final
function stText(src, texts, sel = -1) {
  const boxes = [];
  if (!texts.length) return { out: src, boxes };
  const c = copyCanvas(src);
  const g = g2d(c);
  const base = Math.min(c.width, c.height);
  texts.forEach((t, i) => {
    const size = Math.max(6, (t.size / 100) * base);
    g.save();
    g.translate(t.x * c.width, t.y * c.height);
    g.rotate((t.rot * Math.PI) / 180);
    g.globalAlpha = t.opacity / 100;
    g.font = `${t.italic ? 'italic ' : ''}${t.bold ? 800 : 500} ${size}px "${t.font}", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const lines = String(t.text || ' ').split('\n');
    const lh = size * 1.15;
    const widths = lines.map((l) => g.measureText(l).width);
    const bw = Math.max(...widths), bh = lh * lines.length;
    if (t.box) {
      g.fillStyle = t.boxColor || '#000000';
      const pad = size * 0.35;
      g.beginPath();
      g.roundRect ? g.roundRect(-bw / 2 - pad, -bh / 2 - pad * 0.6, bw + pad * 2, bh + pad * 1.2, size * 0.25) : g.rect(-bw / 2 - pad, -bh / 2 - pad * 0.6, bw + pad * 2, bh + pad * 1.2);
      g.fill();
    }
    if (t.shadow) { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = size * 0.25; g.shadowOffsetY = size * 0.06; }
    g.fillStyle = t.color;
    lines.forEach((l, k) => g.fillText(l, 0, -bh / 2 + lh * (k + 0.5)));
    g.restore();
    boxes.push({ x: t.x * c.width - bw / 2 - size * 0.4, y: t.y * c.height - bh / 2 - size * 0.4, w: bw + size * 0.8, h: bh + size * 0.8 });
  });
  return { out: c, boxes };
}

function memo(stage, key, fn) {
  const c = S.cache[stage];
  if (c && c.key === key) return c.val;
  const val = fn();
  S.cache[stage] = { key, val };
  return val;
}

// prévia com cache por etapa
function pipelinePreview(withGeo) {
  const kR = `${S.wv}|${JSON.stringify(P.retouch)}|${S.faces ? S.faces.length : 0}`;
  let c = memo('rt', kR, () => stRetouch(S.prev, S.faces, 1, P.retouch));
  const kD = `${kR}|${S.dv}|${P.db.strength}`;
  c = memo('db', kD, () => stDodgeBurn(c, S.dodge, S.burn, P.db.strength));
  const TP = toneParams();
  const kT = `${kD}|${JSON.stringify(TP)}`;
  c = memo('tone', kT, () => stTone(c, TP));
  const kB = `${kT}|${S.mv}|${P.bg.mode}|${P.bg.color}|${P.bg.blur}|${P.bg.feather}|${P.bg.imageId}`;
  c = memo('bg', kB, () => stBg(c, S.seg, P.bg));
  const kH = `${kB}|${JSON.stringify(P.human)}|${S.hv}`;
  c = memo('hum', kH, () => stHuman(c, P.human, S.hm, avgFaceW(S.faces)));
  const kF = `${kH}|${JSON.stringify(P.fx)}`;
  c = memo('fx', kF, () => stFx(c, P.fx));
  if (!withGeo) { S.lastBox = null; S.textBoxes = []; return c; }
  const kG = `${kF}|${JSON.stringify(P.geo)}|${JSON.stringify(P.frame)}`;
  const gr = memo('geo', kG, () => { const r = stGeo(c, P.geo, { w: S.work.width, h: S.work.height }); return { box: r.box, out: stFrame(r.out, P.frame) }; });
  S.lastBox = gr.box;
  const t = stText(gr.out, P.texts, S.textSel);
  S.textBoxes = t.boxes;
  return t.out;
}

// resolução cheia (exportar e lote)
function renderFull(src, p, ctx = {}) {
  const k = ctx.k || 1;
  let c = stRetouch(src, ctx.faces, 1 / k, p.retouch);
  c = stDodgeBurn(c, ctx.dodge, ctx.burn, p.db.strength);
  c = stTone(c, toneParams(p));
  c = stBg(c, ctx.seg, p.bg);
  const fw = avgFaceW(ctx.faces);
  c = stHuman(c, p.human, ctx.hm, fw ? fw / k : null);
  c = stFx(c, p.fx);
  c = stGeo(c, p.geo, { w: src.width, h: src.height }).out;
  c = stFrame(c, p.frame);
  return stText(c, p.texts).out;
}

// ---------- desenho ----------
let renderT = 0;
function render() { clearTimeout(renderT); renderT = setTimeout(draw, 16); }
const brushTab = () => S.tab === 'erase' || S.tab === 'dodge' || (S.tab === 'bg' && S.bgBrush);
function draw() {
  if (!S.prev) return;
  const withGeo = !brushTab() && S.tab !== 'bg';
  let out;
  if (S.showOrig) out = withGeo ? stGeo(S.prevOrig, P.geo, { w: S.work.width, h: S.work.height }).out : S.prevOrig;
  else out = pipelinePreview(withGeo);
  if (cv.width !== out.width || cv.height !== out.height) { cv.width = out.width; cv.height = out.height; }
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  g.drawImage(out, 0, 0);
  ov.width = cv.width; ov.height = cv.height;
  drawOverlay();
  fit();
  // mensagens que dependem de detecção assíncrona ficam sempre em dia
  const hi = S.tab === 'human' && S.hm && $('#edHumanInfo');
  if (hi && hi.textContent !== humanInfo()) hi.textContent = humanInfo();
  const fi = S.tab === 'retouch' && S.faces && $('#edFaceInfo');
  if (fi && fi.textContent !== faceInfo()) fi.textContent = faceInfo();
}

function fit() {
  const stage = $('#edStage'), cs = getComputedStyle(stage);
  const aw = stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 24;
  const ah = stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom) - 24;
  const s = Math.min(aw / cv.width, ah / cv.height, 2.5);
  // tamanho em px inteiros: evita a foto "tremida" por meio pixel
  const w = Math.max(10, Math.floor(cv.width * s)), h = Math.max(10, Math.floor(cv.height * s));
  for (const c of [cv, ov]) { c.style.width = w + 'px'; c.style.height = h + 'px'; }
}

let cursor = null, lasso = null;
function drawOverlay() {
  const g = ov.getContext('2d');
  g.clearRect(0, 0, ov.width, ov.height);
  if (S.showOrig) return;
  if (S.tab === 'erase') { g.globalAlpha = 0.55; g.drawImage(S.eraseMask, 0, 0, ov.width, ov.height); g.globalAlpha = 1; }
  if (S.tab === 'dodge') {
    const tint = (m, col) => { const t = copyCanvas(m, ov.width, ov.height); const tg = g2d(t); tg.globalCompositeOperation = 'source-in'; tg.fillStyle = col; tg.fillRect(0, 0, t.width, t.height); return t; };
    g.globalAlpha = 0.35;
    g.drawImage(tint(S.dodge, '#ffe066'), 0, 0);
    g.drawImage(tint(S.burn, '#3e63dd'), 0, 0);
    g.globalAlpha = 1;
  }
  if (lasso && lasso.length > 1) {
    g.strokeStyle = '#fff'; g.lineWidth = 2; g.setLineDash([6, 4]);
    g.beginPath(); lasso.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.stroke();
    g.setLineDash([]);
  }
  if (S.tab === 'crop' && S.lastBox) {
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1;
    for (let i = 1; i < 3; i++) {
      g.beginPath(); g.moveTo((ov.width * i) / 3, 0); g.lineTo((ov.width * i) / 3, ov.height); g.stroke();
      g.beginPath(); g.moveTo(0, (ov.height * i) / 3); g.lineTo(ov.width, (ov.height * i) / 3); g.stroke();
    }
  }
  if (S.tab === 'text' && S.textSel >= 0 && S.textBoxes[S.textSel]) {
    const b = S.textBoxes[S.textSel];
    g.strokeStyle = '#ff5a2c'; g.lineWidth = 2; g.setLineDash([6, 4]);
    g.strokeRect(b.x, b.y, b.w, b.h);
    g.setLineDash([]);
  }
  const brushing = (S.tab === 'erase' && S.brush.erase === 'brush') || S.tab === 'dodge' || (S.tab === 'bg' && S.bgBrush);
  if (cursor && brushing) {
    g.strokeStyle = '#fff'; g.lineWidth = 2;
    g.beginPath(); g.arc(cursor.x, cursor.y, brushPx() / 2, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 1;
    g.beginPath(); g.arc(cursor.x, cursor.y, brushPx() / 2 + 1.5, 0, Math.PI * 2); g.stroke();
  }
}

const brushPx = () => S.brush.size * (cv.width / parseFloat(cv.style.width || cv.width));

// ---------- pincel, laço, arrastar ----------
function bindPointer() {
  let down = false, last = null, panStart = null, textDrag = null;
  const pos = (e) => {
    const r = ov.getBoundingClientRect();
    return { x: ((e.clientX - r.left) * ov.width) / r.width, y: ((e.clientY - r.top) * ov.height) / r.height };
  };
  ov.addEventListener('pointerdown', (e) => {
    if (S.busy) return;
    const p = pos(e);
    ov.setPointerCapture?.(e.pointerId);
    if (S.tab === 'crop') { panStart = { e: { x: e.clientX, y: e.clientY }, cx: P.geo.cx, cy: P.geo.cy }; return; }
    if (S.tab === 'text') {
      const i = S.textBoxes.findIndex((b) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h);
      if (i >= 0) { S.textSel = i; textDrag = { dx: p.x / ov.width - P.texts[i].x, dy: p.y / ov.height - P.texts[i].y }; renderPanel(); drawOverlay(); }
      return;
    }
    if (S.tab === 'erase' && S.brush.erase === 'lasso') { lasso = [p]; return; }
    const brushing = S.tab === 'erase' || S.tab === 'dodge' || (S.tab === 'bg' && S.bgBrush && S.seg);
    if (!brushing) return;
    down = true; last = p;
    if (S.tab === 'bg') S.seg = copyCanvas(S.seg);
    if (S.tab === 'dodge') { S.dodge = copyCanvas(S.dodge); S.burn = copyCanvas(S.burn); }
    stroke(p, p);
  });
  ov.addEventListener('pointermove', (e) => {
    const p = pos(e);
    cursor = p;
    if (panStart && S.lastBox) {
      const b = S.lastBox;
      const sx = b.bw / parseFloat(ov.style.width);
      const dx = (e.clientX - panStart.e.x) * sx, dy = (e.clientY - panStart.e.y) * sx;
      const c = Math.cos(b.th), s = Math.sin(b.th);
      P.geo.cx = clamp(panStart.cx - (dx * c + dy * s) / b.W, 0, 1);
      P.geo.cy = clamp(panStart.cy - (-dx * s + dy * c) / b.H, 0, 1);
      render();
      return;
    }
    if (textDrag && S.textSel >= 0) {
      const t = P.texts[S.textSel];
      t.x = clamp(p.x / ov.width - textDrag.dx, 0, 1);
      t.y = clamp(p.y / ov.height - textDrag.dy, 0, 1);
      render();
      return;
    }
    if (lasso) { lasso.push(p); drawOverlay(); return; }
    if (down) { stroke(last, p); last = p; }
    drawOverlay();
  });
  const up = () => {
    if (panStart) { panStart = null; fixCenter(); commit(); return; }
    if (textDrag) { textDrag = null; commit(); return; }
    if (lasso) {
      if (lasso.length > 2) {
        const g = S.eraseMask.getContext('2d');
        g.fillStyle = 'rgb(255,70,40)';
        g.beginPath(); lasso.forEach((q, i) => (i ? g.lineTo(q.x, q.y) : g.moveTo(q.x, q.y))); g.closePath(); g.fill();
        S.eraseMarked = true;
      }
      lasso = null;
      drawOverlay();
      syncDirty();
      return;
    }
    if (!down) return;
    down = false;
    if (S.tab === 'erase') syncDirty();
    if (S.tab === 'bg') { S.mv++; commit(); render(); }
    if (S.tab === 'dodge') { S.dv++; commit(); render(); }
  };
  ov.addEventListener('pointerup', up);
  ov.addEventListener('pointercancel', up);
  ov.addEventListener('pointerleave', () => { cursor = null; drawOverlay(); });
}

function fixCenter() {
  if (!S.lastBox) return;
  P.geo.cx = S.lastBox.cx / S.lastBox.W;
  P.geo.cy = S.lastBox.cy / S.lastBox.H;
}

function softStroke(g, a, b, r, color) {
  g.save();
  g.strokeStyle = color; g.lineCap = 'round'; g.lineWidth = r * 2;
  g.filter = `blur(${Math.max(1, r * 0.35)}px)`;
  g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
  g.restore();
}

function stroke(a, b) {
  const r = brushPx() / 2;
  if (S.tab === 'erase') {
    const g = S.eraseMask.getContext('2d');
    g.strokeStyle = 'rgb(255,70,40)'; g.lineCap = 'round'; g.lineWidth = r * 2;
    g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
    S.eraseMarked = true;
    drawOverlay();
    return;
  }
  if (S.tab === 'dodge') {
    // as máscaras ficam no tamanho da prévia, igual ao canvas (sem corte)
    const mode = S.brush.db;
    if (mode !== 'clear') S.dbUsed = true;
    if (mode === 'clear') {
      for (const m of [S.dodge, S.burn]) { const g = m.getContext('2d'); g.save(); g.globalCompositeOperation = 'destination-out'; g.strokeStyle = '#000'; g.lineCap = 'round'; g.lineWidth = r * 2; g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke(); g.restore(); }
    } else softStroke((mode === 'dodge' ? S.dodge : S.burn).getContext('2d'), a, b, r, 'rgba(255,255,255,0.18)');
    S.dv++;
    render();
    return;
  }
  const sx = S.seg.width / cv.width;
  const g = S.seg.getContext('2d');
  g.save();
  g.globalCompositeOperation = S.brush.mode === 'erase' ? 'destination-out' : 'source-over';
  g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineWidth = r * 2 * sx;
  g.beginPath(); g.moveTo(a.x * sx, a.y * sx); g.lineTo(b.x * sx, b.y * sx); g.stroke();
  g.restore();
  S.mv++;
  render();
}

// ---------- abas ----------
function setTab(t) {
  S.tab = t;
  S.cat = catOf(t);
  if (S.cat) S.lastSub[S.cat] = t;
  dlg.querySelectorAll('[data-cat]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.cat === S.cat)));
  const active = ['erase', 'crop', 'bg', 'dodge', 'text'].includes(t);
  ov.style.pointerEvents = active ? 'auto' : 'none';
  ov.style.cursor = t === 'crop' ? 'grab' : t === 'text' ? 'move' : ['erase', 'dodge'].includes(t) ? 'crosshair' : 'default';
  renderPanel();
  render();
  if (t === 'retouch') ensureFaces();
  if (t === 'human') ensureHumanMasks();
}

// barra de sub-abas da categoria + Zerar
function renderSub() {
  const cat = CATS.find((c) => c[0] === S.cat);
  const tabs = cat ? cat[2] : [[S.tab, '']];
  const sub = $('#edSub');
  const seg = tabs.length > 1
    ? `<div class="ed-seg" role="tablist" aria-label="${cat[1]}">${tabs.map(([id, n]) => `<button role="tab" type="button" data-tab="${id}" aria-selected="${id === S.tab}">${n}<i class="dirty" hidden></i></button>`).join('')}</div>`
    : `<b class="ed-subtitle">${tabs[0][1]}</b>`;
  sub.innerHTML = seg + (RESET[S.tab] ? `<button class="ed-reset" type="button" id="edReset" title="Volta esta ferramenta ao início (dá para desfazer)">${ico('reset')}${RESET_LABEL[S.tab] || 'Zerar'}</button>` : '');
  sub.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));
  $('#edReset')?.addEventListener('click', () => {
    RESET[S.tab]();
    if (S.tab !== 'erase') commit();
    renderPanel(); render(); drawOverlay();
  });
}

// valor inicial de cada controle (duplo clique no nome volta para ele)
function defaultOf(path) {
  if (path === 'brush') return null;
  const m = path.match(/^texts\.\d+\.(.+)$/);
  if (m) return newText()[m[1]];
  return path.split('.').reduce((o, k) => (o == null ? o : o[k]), defaults());
}

const getPath = (path) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), P);
function setPath(path, v) {
  if (path === 'brush') { S.brush.size = v; return; }
  const ks = path.split('.');
  let o = P;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  o[ks[ks.length - 1]] = v;
}

// item da régua: caminho, nome, mínimo, máximo, passo, unidade
const it = (k, label, min, max, step = 1, unit = '', ic) => ({ k, label, min, max, step, unit, icon: ic });
const dial = (id, items) => dialHTML(id, items, S.dialSel[id]);
const chips = (attr, list, cur) => list.map(([v, n]) => `<button class="chipbtn" type="button" data-${attr}="${v}" aria-pressed="${cur === v}">${n}</button>`).join('');
// opções com ícone (círculo + nome embaixo), como os formatos de corte
const opts = (attr, list, cur) => `<div class="eopts">${list.map(([v, n, ic]) => `<button class="eopt" type="button" data-${attr}="${v}" aria-pressed="${cur === v}"><span class="eopt-c">${icon(ic)}</span><span class="eopt-l">${n}</span></button>`).join('')}</div>`;
const ibtn = (id, ic, label, cls = '') => `<button class="chipbtn ${cls}" type="button" id="${id}">${icon(ic, 1.8)}<span>${label}</span></button>`;

function renderPanel() {
  const el = $('#edPanel');
  const t = S.tab;
  if (S.dialSel.color?.startsWith('hsl.')) S.dialSel.color = S.dialSel.color.replace(/^hsl\.\w+/, 'hsl.' + S.hslBand);
  const html = {
    filter: () => `<div class="ed-amount" ${P.filter === 'none' ? 'data-off' : ''}>${dial('filter', [it('amount', 'Intensidade', 0, 100)])}</div><div class="ed-filters" id="edFilters"></div>`,
    adjust: () => `<div class="ed-row"><button class="chipbtn ${P.auto ? 'on' : ''}" type="button" id="edAuto" aria-pressed="${!!P.auto}">${icon('wand', 1.8)}<span>${P.auto ? 'Automático ligado' : 'Automático'}</span></button></div>
      ${dial('adjust', ADJ_DEFS.map(([k, n, a, b]) => it('adj.' + k, n, a, b)))}`,
    color: () => `<div class="ed-row bands">${HSL_BANDS.map(([k, n, , col]) => `<button type="button" class="dot" data-band="${k}" aria-pressed="${S.hslBand === k}" aria-label="${n}" title="${n}" style="--c:${col}"></button>`).join('')}</div>
      ${dial('color', [
        it(`hsl.${S.hslBand}.0`, 'Matiz', -100, 100), it(`hsl.${S.hslBand}.1`, 'Saturação', -100, 100), it(`hsl.${S.hslBand}.2`, 'Luminância', -100, 100),
        it('split.shHue', 'Cor sombras', 0, 360, 1, '°'), it('split.shSat', 'Força sombras', 0, 100), it('split.hiHue', 'Cor realces', 0, 360, 1, '°'), it('split.hiSat', 'Força realces', 0, 100), it('split.balance', 'Equilíbrio', -100, 100),
        it('skin.hue', 'Pele: matiz', -100, 100), it('skin.sat', 'Pele: cor', -100, 100), it('skin.lum', 'Pele: luz', -100, 100)])}`,
    fx: () => `<div class="ed-row">${chips('leak', LEAKS, P.fx.leak)}<button class="chipbtn icon-only" type="button" id="edSeed" title="Sortear de novo" aria-label="Sortear de novo">${icon('dice', 1.8)}</button></div>
      ${dial('fx', [it('fx.grain', 'Grão', 0, 100), it('fx.grainSize', 'Tamanho', 0, 100), it('fx.bloom', 'Bloom', 0, 100), it('fx.halation', 'Halation', 0, 100), it('fx.leakAmt', 'Vazamento', 0, 100), it('fx.burn', 'Queimado', 0, 100)])}`,
    human: () => `<div class="ed-row"><button class="chipbtn wide" type="button" id="edHumanAuto" aria-pressed="${!humanIsIdentity(P.human)}">${icon('camera', 1.8)}<span>Deixar com cara de foto real</span></button><button class="chipbtn icon-only" type="button" id="edHumanSeed" title="Sorteia outro padrão de poros" aria-label="Sortear outro padrão de poros">${icon('dice', 1.8)}</button></div>
      <p class="ed-note" id="edHumanInfo">${S.hm ? humanInfo() : 'Achando pele e cabelo…'}</p>
      ${dial('human', [it('human.degrain', 'Granulado', 0, 100), it('human.spots', 'Manchas', 0, 100), it('human.skin', 'Poros', 0, 100), it('human.hair', 'Fios', 0, 100), it('human.glow', 'Brilho', 0, 100), it('human.color', 'Cor', 0, 100), it('human.lens', 'Lente', 0, 100), it('human.noise', 'Ruído', 0, 100)])}
      <p class="ed-hint">Sobrou alguma mancha? <button class="linkbtn" type="button" id="edHumanSpot">Pinte por cima com a borracha mágica</button>. Não corrige mãos, dentes ou texto que a IA gerou errado.</p>`,
    retouch: () => `<p class="ed-note" id="edFaceInfo">${S.faces ? faceInfo() : 'Procurando rostos…'}</p>
      ${dial('retouch', [it('retouch.smooth', 'Suavizar pele', 0, 100), it('retouch.eyes', 'Olhos', 0, 100), it('retouch.teeth', 'Dentes', 0, 100)])}`,
    dodge: () => `${opts('db', [['dodge', 'Clarear', 'sunUp'], ['burn', 'Escurecer', 'moonDown'], ['clear', 'Apagar', 'eraserB']], S.brush.db)}
      ${dial('dodge', [it('brush', 'Pincel', 6, 220, 1, ' px'), it('db.strength', 'Força', 0, 100)])}
      <p class="ed-hint">Pinte na foto onde quer clarear ou escurecer. Passe de novo para acumular.</p>`,
    bg: () => bgPanel(),
    erase: () => `${opts('emode', [['brush', 'Pincel', 'pen'], ['lasso', 'Laço', 'lasso']], S.brush.erase)}
      ${S.brush.erase === 'brush' ? dial('erase', [it('brush', 'Tamanho do pincel', 6, 160, 1, ' px')]) : ''}
      <button class="btn sm accent ed-cta" type="button" id="edErase" ${S.eraseMarked ? '' : 'disabled'}>Apagar o que marquei</button>
      <p class="ed-hint">Pinte ou contorne o que deve sumir (gente ao fundo, fio, mancha). A Refoto preenche com a textura do redor.</p>`,
    lab: () => `<div class="lab-list">${LAB.map(([k, ic, n, d]) => `<button class="lab-row" type="button" data-lab="${k}"><span class="lab-ic" aria-hidden="true">${icon(ic)}</span><span class="lab-tx"><b>${n}</b><small>${d}</small></span></button>`).join('')}</div>`,
    // como nos apps de foto: régua em cima, uma fileira só com girar/espelhar e os formatos
    crop: () => `${dial('crop', [it('geo.angle', 'Endireitar', -45, 45, 0.5, '°'), it('geo.zoom', 'Zoom', 1, 4, 0.01, '×'), it('geo.persV', 'Vertical', -100, 100), it('geo.persH', 'Horizontal', -100, 100)])}
      <div class="eopts">${[['rl', 'rotL', 'Girar'], ['rr', 'rotR', 'Girar'], ['fh', 'flipH', 'Espelhar'], ['fv', 'flipV', 'Inverter']].map(([g, ic, n]) => `<button class="eopt act" type="button" data-g="${g}" aria-label="${n}${g === 'rl' ? ' para a esquerda' : g === 'rr' ? ' para a direita' : ''}"><span class="eopt-c">${icon(ic)}</span><span class="eopt-l">${n}</span></button>`).join('')}<i class="eopt-sep" aria-hidden="true"></i>${[['free', 'Livre', 'free'], ['orig', 'Original', 'orig'], ['1:1', 'Quadrado', 'sq'], ['4:5', '4:5', 'port'], ['3:4', '3:4', 'port'], ['9:16', 'Story', 'story'], ['16:9', 'Largo', 'wide'], ['2:3', '2:3', 'port']].map(([v, n, ic]) => `<button class="eopt" type="button" data-asp="${v}" aria-pressed="${P.geo.aspect === v}"><span class="eopt-c">${icon(ic)}</span><span class="eopt-l">${n}</span></button>`).join('')}</div>`,
    frame: () => `<div class="ed-row">${chips('frm', FRAMES, P.frame.frame)}</div>
      ${dial('frame', [it('frame.border', 'Borda', 0, 100)])}
      <div class="ed-row swatches">${BORDER_COLORS.map((c) => `<button type="button" class="sw" data-bc="${c}" aria-pressed="${P.frame.borderColor === c}" aria-label="Borda ${c}" style="background:${c}"></button>`).join('')}<label class="sw pick" aria-label="Outra cor"><input type="color" id="edBorderColor" value="${P.frame.borderColor}">${icon('plus', 2)}</label></div>
      ${opts('basp', [['none', 'Sem', 'none'], ['1:1', '1:1', 'sq'], ['4:5', '4:5', 'port'], ['9:16', 'Story', 'story'], ['16:9', '16:9', 'wide'], ['3:2', '3:2', 'wide']], P.frame.borderAspect)}
      <p class="ed-hint">Os formatos põem a foto inteira num quadrado ou story, com borda, sem cortar nada.</p>`,
    text: () => textPanel(),
  }[t];
  el.innerHTML = html ? html() : '';
  renderSub();
  bindPanel(el, t);
  syncUndo();
}

function bgPanel() {
  const modes = [['none', 'Manter', 'none'], ['remove', 'Remover', 'cut'], ['blur', 'Desfocar', 'blurBg'], ['color', 'Cor', 'fill'], ['image', 'Outra foto', 'image']];
  let extra = '';
  if (P.bg.mode === 'color') extra = `<div class="ed-row swatches">${SWATCHES.map((c) => `<button type="button" class="sw" data-c="${c}" aria-pressed="${P.bg.color === c}" aria-label="Fundo ${c.replace('grad:', 'degradê ')}" style="background:${c.startsWith('grad:') ? `linear-gradient(160deg,${c.slice(5)})` : c}"></button>`).join('')}<label class="sw pick" aria-label="Escolher outra cor"><input type="color" id="edColor" value="${P.bg.color.startsWith('#') ? P.bg.color : '#ffffff'}">${icon('plus', 2)}</label></div>`;
  if (P.bg.mode === 'image') extra = `<div class="ed-row">${ibtn('edBgPick', 'image', P.bg.image ? 'Trocar a foto de fundo' : 'Escolher foto de fundo')}</div>`;
  const items = [];
  if (P.bg.mode === 'blur') items.push(it('bg.blur', 'Desfoque', 5, 100));
  items.push(it('bg.feather', 'Borda', 0, 100));
  if (S.bgBrush) items.push(it('brush', 'Pincel', 6, 160, 1, ' px'));
  const more = P.bg.mode === 'none' ? '' : `${extra}
    <div class="ed-row"><button class="chipbtn ${S.bgBrush ? 'on' : ''}" type="button" id="edBrushToggle" aria-pressed="${S.bgBrush}">${icon('pen', 1.8)}<span>Corrigir recorte</span></button>
    ${S.bgBrush ? chips('bm', [['erase', 'Apagar'], ['keep', 'Restaurar']], S.brush.mode) : `<button class="chipbtn" type="button" id="edSegReset">${icon('rotL', 1.8)}<span>Recorte automático</span></button>`}</div>
    ${dial('bg', items)}`;
  return `${opts('bg', modes, P.bg.mode)}${more}`;
}

const newText = () => ({ text: 'Seu texto', font: 'Bricolage Grotesque', size: 9, color: '#ffffff', bold: true, italic: false, shadow: true, box: false, boxColor: '#000000', opacity: 100, rot: 0, x: 0.5, y: 0.82 });
function textPanel() {
  const list = P.texts.map((t, i) => `<button class="chipbtn" type="button" data-tsel="${i}" aria-pressed="${i === S.textSel}">${(t.text || '…').slice(0, 14).replace(/</g, '&lt;')}</button>`).join('');
  const t = P.texts[S.textSel];
  const ed = t ? `<textarea id="edTextVal" rows="2" aria-label="Texto">${t.text.replace(/</g, '&lt;')}</textarea>
    <div class="ed-row"><select id="edFont" aria-label="Fonte">${FONTS.map(([f, n]) => `<option value="${f}" ${t.font === f ? 'selected' : ''}>${n}</option>`).join('')}</select>
      <label class="sw pick" aria-label="Cor do texto" style="background:${t.color}"><input type="color" id="edTextColor" value="${t.color}"></label>
      ${chips('tflag', [['bold', 'Negrito'], ['italic', 'Itálico'], ['shadow', 'Sombra'], ['box', 'Fundo']], null)}
      <button class="chipbtn icon-only danger" type="button" id="edTextDel" title="Apagar texto" aria-label="Apagar texto">${icon('trash', 1.8)}</button></div>
    ${dial('text', [it(`texts.${S.textSel}.size`, 'Tamanho', 2, 40, 0.5), it(`texts.${S.textSel}.rot`, 'Rotação', -180, 180, 1, '°'), it(`texts.${S.textSel}.opacity`, 'Opacidade', 10, 100)])}
    <p class="ed-hint">Arraste o texto na foto para posicionar.</p>` : '<p class="ed-hint">Adicione um texto e arraste na foto para posicionar.</p>';
  return `<div class="ed-row">${ibtn('edTextAdd', 'plus', 'Texto', 'primary')}${list}</div>${ed}`;
}

function bindPanel(el, t) {
  const rerender = () => { commit(); renderPanel(); render(); };
  const dl = el.querySelector('.dial');
  if (dl) bindDial(el, {
    get: (k) => (k === 'brush' ? S.brush.size : getPath(k)),
    set: (k, v) => setPath(k, v),
    def: defaultOf,
    input: (k) => { if (k.startsWith('retouch')) ensureFaces(); render(); },
    commit: (k) => { if (k !== 'brush') commit(); },
    select: (k) => { S.dialSel[dl.dataset.dial] = k; },
  });
  const on = (sel, fn) => el.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b)));
  if (t === 'filter') buildFilterThumbs();
  if (t === 'human') {
    on('#edHumanAuto', () => { Object.assign(P.human, HUMAN_PRESET); rerender(); });
    on('#edHumanSpot', () => { S.brush.erase = 'brush'; S.brush.size = 24; setTab('erase'); status('Pinte só a mancha e toque em “Apagar o que marquei”.'); });
    on('#edHumanSeed', () => { if (humanIsIdentity(P.human)) Object.assign(P.human, HUMAN_PRESET); P.human.seed = (P.human.seed * 37 + 11) % 9973; rerender(); });
  }
  if (t === 'adjust') {
    on('#edAuto', () => {
      const img = g2d(S.prev).getImageData(0, 0, S.prev.width, S.prev.height);
      P.auto = P.auto ? null : autoParams(img);
      if (P.auto && !P.adj.vibrance) P.adj.vibrance = 12;
      rerender();
    });
  }
  if (t === 'color') on('[data-band]', (b) => { S.hslBand = b.dataset.band; renderPanel(); });
  if (t === 'fx') {
    on('[data-leak]', (b) => { P.fx.leak = b.dataset.leak; rerender(); });
    on('#edSeed', () => { P.fx.seed = (P.fx.seed * 31 + 7) % 9973; rerender(); });
  }
  if (t === 'dodge') on('[data-db]', (b) => { S.brush.db = b.dataset.db; renderPanel(); });
  if (t === 'bg') bindBg(el, rerender);
  if (t === 'erase') {
    on('[data-emode]', (b) => { S.brush.erase = b.dataset.emode; renderPanel(); drawOverlay(); });
    on('#edErase', runErase);
  }
  if (t === 'lab') on('[data-lab]', (b) => runLab(b.dataset.lab));
  if (t === 'crop') {
    on('[data-asp]', (b) => { P.geo.aspect = b.dataset.asp; rerender(); });
    on('[data-g]', (b) => {
      const g = P.geo, a = b.dataset.g;
      if (a === 'rl') g.rot = (g.rot + 270) % 360;
      if (a === 'rr') g.rot = (g.rot + 90) % 360;
      if (a === 'fh') g.fh = !g.fh;
      if (a === 'fv') g.fv = !g.fv;
      rerender();
    });
  }
  if (t === 'frame') {
    on('[data-frm]', (b) => { P.frame.frame = b.dataset.frm; rerender(); });
    on('[data-bc]', (b) => { P.frame.borderColor = b.dataset.bc; if (!P.frame.border && P.frame.borderAspect === 'none') P.frame.border = 30; rerender(); });
    on('[data-basp]', (b) => { P.frame.borderAspect = b.dataset.basp; rerender(); });
    $('#edBorderColor')?.addEventListener('input', (e) => { P.frame.borderColor = e.target.value; render(); });
    $('#edBorderColor')?.addEventListener('change', () => rerender());
  }
  if (t === 'text') bindText(el, rerender);
}

function bindBg(el, rerender) {
  el.querySelectorAll('[data-bg]').forEach((b) => b.addEventListener('click', async () => {
    P.bg.mode = b.dataset.bg;
    if (P.bg.mode === 'image' && !P.bg.image) { pickBgImage(); return; }
    if (P.bg.mode !== 'none') await ensureSeg();
    rerender();
  }));
  el.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { P.bg.color = b.dataset.c; rerender(); }));
  $('#edColor')?.addEventListener('input', (e) => { P.bg.color = e.target.value; render(); });
  $('#edColor')?.addEventListener('change', () => rerender());
  $('#edBgPick')?.addEventListener('click', pickBgImage);
  $('#edBrushToggle')?.addEventListener('click', () => { S.bgBrush = !S.bgBrush; renderPanel(); render(); });
  el.querySelectorAll('[data-bm]').forEach((b) => b.addEventListener('click', () => { S.brush.mode = b.dataset.bm; renderPanel(); }));
  $('#edSegReset')?.addEventListener('click', () => { if (S.segBase) { S.seg = copyCanvas(S.segBase); S.mv++; rerender(); } });
}

function bindText(el, rerender) {
  $('#edTextAdd').addEventListener('click', () => { P.texts.push(newText()); S.textSel = P.texts.length - 1; rerender(); setTimeout(() => $('#edTextVal')?.select(), 0); });
  el.querySelectorAll('[data-tsel]').forEach((b) => b.addEventListener('click', () => { S.textSel = +b.dataset.tsel; renderPanel(); render(); }));
  const t = P.texts[S.textSel];
  if (!t) return;
  el.querySelectorAll('[data-tflag]').forEach((b) => {
    b.setAttribute('aria-pressed', String(!!t[b.dataset.tflag]));
    b.addEventListener('click', () => { t[b.dataset.tflag] = !t[b.dataset.tflag]; rerender(); });
  });
  $('#edTextVal').addEventListener('input', (e) => { t.text = e.target.value; render(); });
  $('#edTextVal').addEventListener('change', () => commit());
  $('#edFont').addEventListener('change', (e) => { t.font = e.target.value; rerender(); });
  $('#edTextColor').addEventListener('input', (e) => { t.color = e.target.value; e.target.parentElement.style.background = t.color; render(); });
  $('#edTextColor').addEventListener('change', () => commit());
  $('#edTextDel').addEventListener('click', () => { P.texts.splice(S.textSel, 1); S.textSel = -1; rerender(); });
}
function copyEdit() {
  try { localStorage.setItem(CLIP_KEY, JSON.stringify(pickRecipe(P))); status('Edição copiada. Abra outra foto e use “Colar edição” no menu ⋯.'); } catch {}
}
function pasteEdit() {
  try {
    const r = JSON.parse(localStorage.getItem(CLIP_KEY) || 'null');
    if (!r) { status('Nada copiado ainda.'); return; }
    mergeRecipe(r);
    if (P.retouch.smooth || P.retouch.eyes || P.retouch.teeth) ensureFaces();
    if (!humanIsIdentity(P.human)) ensureHumanMasks();
    commit(); renderPanel(); render();
    status('Edição colada.');
  } catch {}
}

function faceInfo() {
  const n = S.faces.length;
  return n ? `${n} rosto${n > 1 ? 's' : ''} encontrado${n > 1 ? 's' : ''}. O retoque age só na pele, olhos e dentes, e mantém a textura natural.` : 'Nenhum rosto encontrado nesta foto: o retoque precisa de um rosto visível.';
}

async function ensureFaces() {
  if (S.faces || S.facesBusy) return;
  S.facesBusy = true;
  try {
    S.faces = await detectFaces(S.prev);
    // rosto pequeno no quadro (corpo inteiro): a prévia reduzida não basta,
    // procura na foto em resolução cheia (em pedaços) e traz para a prévia
    if (!S.faces.length && S.work !== S.prev && Math.max(S.work.width, S.work.height) > 1400) {
      const k = S.k;
      S.faces = (await detectFaces(S.work)).map((f) => ({
        ...f,
        pts: f.pts.map((p) => ({ x: p.x * k, y: p.y * k, z: p.z * k })),
        box: { x: f.box.x * k, y: f.box.y * k, w: f.box.w * k, h: f.box.h * k },
      }));
    }
  }
  catch (e) { S.faces = []; status('Não foi possível carregar o reconhecimento de rosto: ' + e.message); }
  S.facesBusy = false;
  const info = $('#edFaceInfo');
  if (info) info.textContent = faceInfo();
  render();
}

function humanInfo() {
  const n = S.faces?.length || 0;
  return S.hm.skinArea > 0.002 ? `Pele e cabelo encontrados${n ? ` (${n} rosto${n > 1 ? 's' : ''})` : ''}. A textura vai só na pele; olhos, boca e sobrancelhas ficam de fora.` : 'Não achei pele de pessoa nesta foto: textura de pele e cabelo não terão efeito, o resto funciona.';
}

// Máscaras de pele (rosto + corpo) e cabelo, no tamanho da prévia
async function ensureHumanMasks() {
  if (S.hm || S.hmBusy) return;
  S.hmBusy = true;
  try {
    await ensureFaces();
    const r = await segmentClasses(S.prev);
    const build = (classes, lo, hi) => {
      const m = makeCanvas(r.w, r.h);
      const g = g2d(m);
      const img = g.createImageData(r.w, r.h);
      let area = 0;
      for (let i = 0; i < r.w * r.h; i++) {
        let v = 0;
        for (const c of classes) v += r.maps[c][i];
        const t = Math.max(0, Math.min(1, (v - lo) / (hi - lo)));
        const a = t * t * (3 - 2 * t);
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
        img.data[i * 4 + 3] = a * 255;
        area += a;
      }
      g.putImageData(img, 0, 0);
      const out = copyCanvas(m, S.prev.width, S.prev.height);
      out.area = area / (r.w * r.h);
      return out;
    };
    const skin = build([2, 3], 0.4, 0.75);
    const hair = build([1], 0.4, 0.75);
    // olhos, sobrancelhas e boca não ganham poros
    if (S.faces?.length) {
      const g = g2d(skin);
      g.globalCompositeOperation = 'destination-out';
      g.fillStyle = '#000';
      for (const f of S.faces) for (const [idx, s] of [[IDX.eyeL, 1.6], [IDX.eyeR, 1.6], [IDX.browL, 1.25], [IDX.browR, 1.25], [IDX.lips, 1.15]]) {
        const pts = idx.map((i) => f.pts[i]);
        const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length, cy = pts.reduce((a, p) => a + p.y, 0) / pts.length;
        g.beginPath();
        pts.forEach((p, i) => { const x = cx + (p.x - cx) * s, y = cy + (p.y - cy) * s; i ? g.lineTo(x, y) : g.moveTo(x, y); });
        g.closePath(); g.fill();
      }
    }
    S.hm = { skin, hair, skinArea: skin.area };
    S.hv++;
  } catch (e) {
    S.hm = { skin: null, hair: null, skinArea: 0 };
    status('Não consegui detectar pele e cabelo: ' + e.message);
  } finally {
    S.hmBusy = false;
    const info = $('#edHumanInfo');
    if (info) info.textContent = humanInfo();
    render();
  }
}

async function ensureSeg() {
  if (S.seg || S.segBusy) return;
  S.segBusy = true;
  busy(true, 'Recortando a pessoa (na primeira vez baixa o modelo)…');
  try {
    const r = await segmentPerson(S.prev);
    const m = makeCanvas(r.w, r.h);
    const g = g2d(m);
    const img = g.createImageData(r.w, r.h);
    for (let i = 0; i < r.fg.length; i++) {
      const t = Math.max(0, Math.min(1, (r.fg[i] - 0.3) / 0.4));
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = 255;
      img.data[i * 4 + 3] = t * t * (3 - 2 * t) * 255;
    }
    g.putImageData(img, 0, 0);
    S.seg = r.w === S.prev.width && r.h === S.prev.height ? m : copyCanvas(m, S.prev.width, S.prev.height);
    S.segBase = copyCanvas(S.seg);
    S.mv++;
  } catch (e) {
    status('Não foi possível recortar: ' + e.message);
    P.bg.mode = 'none';
  } finally {
    S.segBusy = false;
    busy(false);
  }
}

function pickFile(multiple = false) {
  return new Promise((resolve) => {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = multiple;
    inp.onchange = () => resolve([...inp.files]);
    inp.click();
  });
}
async function fileToCanvas(f, max = 4096) {
  const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' }).catch(() => null);
  if (!bmp) throw new Error(`Não consegui abrir ${f.name}.`);
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = copyCanvas(bmp, bmp.width * s, bmp.height * s);
  bmp.close?.();
  return c;
}

async function pickBgImage() {
  const [f] = await pickFile();
  if (!f) return;
  try { P.bg.image = await fileToCanvas(f, 3200); } catch (e) { status(e.message); return; }
  P.bg.imageId++;
  P.bg.mode = 'image';
  await ensureSeg();
  commit(); renderPanel(); render();
}

let filterThumbsKey = '';
function buildFilterThumbs() {
  const box = $('#edFilters');
  // miniaturas nítidas em tela Retina (até 3x): 240 px no lado maior
  const s = Math.min(1, 240 / Math.max(S.prev.width, S.prev.height));
  const small = copyCanvas(S.prev, S.prev.width * s, S.prev.height * s);
  box.innerHTML = '';
  let group = '';
  for (const f of FILTERS) {
    if (!FILTER_PICK.has(f.id) && f.id !== P.filter) continue;
    if (f.group !== group) { group = f.group; box.insertAdjacentHTML('beforeend', `<span class="fgroup">${group}</span>`); }
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'fthumb';
    b.setAttribute('aria-pressed', String(P.filter === f.id));
    const c = copyCanvas(small);
    if (f.id !== 'none') {
      const g = g2d(c);
      const img = g.getImageData(0, 0, c.width, c.height);
      g.putImageData(applyTone(img, effective({ adj: zeroAdj(), filter: f.id, amount: 100 })), 0, 0);
    }
    b.appendChild(c);
    b.insertAdjacentHTML('beforeend', `<span>${f.name}</span>`);
    b.addEventListener('click', () => {
      P.filter = f.id;
      if (P.amount === 0) P.amount = 100;
      commit();
      box.querySelectorAll('.fthumb').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      $('.ed-amount')?.toggleAttribute('data-off', f.id === 'none');
      render();
    });
    box.appendChild(b);
  }
  filterThumbsKey = S.wv;
}

// ---------- borracha mágica ----------
async function runErase() {
  const em = S.eraseMask;
  const md = g2d(em).getImageData(0, 0, em.width, em.height).data;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1;
  for (let y = 0; y < em.height; y++) for (let x = 0; x < em.width; x++) if (md[(y * em.width + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  if (x1 < 0) { status('Marque primeiro o que você quer apagar.'); return; }
  const inv = 1 / S.k;
  const W = S.work.width, H = S.work.height;
  const bw = (x1 - x0 + 1) * inv, bh = (y1 - y0 + 1) * inv;
  const margin = Math.max(40, 0.7 * Math.max(bw, bh));
  const rx = Math.max(0, Math.floor(x0 * inv - margin)), ry = Math.max(0, Math.floor(y0 * inv - margin));
  const rx1 = Math.min(W, Math.ceil((x1 + 1) * inv + margin)), ry1 = Math.min(H, Math.ceil((y1 + 1) * inv + margin));
  const rw = rx1 - rx, rh = ry1 - ry;
  const ps = Math.min(1, 520 / Math.max(rw, rh));
  const pw = Math.max(8, Math.round(rw * ps)), ph = Math.max(8, Math.round(rh * ps));
  const region = makeCanvas(pw, ph);
  const rg = g2d(region);
  rg.imageSmoothingQuality = 'high';
  rg.drawImage(S.work, rx, ry, rw, rh, 0, 0, pw, ph);
  const maskC = makeCanvas(pw, ph);
  g2d(maskC).drawImage(em, rx * S.k, ry * S.k, rw * S.k, rh * S.k, 0, 0, pw, ph);
  const mdat = g2d(maskC).getImageData(0, 0, pw, ph).data;
  const hole = new Uint8Array(pw * ph);
  for (let i = 0; i < hole.length; i++) hole[i] = mdat[i * 4 + 3] > 10 ? 1 : 0;
  const hole2 = hole.slice();
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) if (hole[y * pw + x]) for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) { const xx = x + dx, yy = y + dy; if (xx >= 0 && yy >= 0 && xx < pw && yy < ph) hole2[yy * pw + xx] = 1; }
  busy(true, 'Apagando… 0%');
  try {
    const rgba = rg.getImageData(0, 0, pw, ph).data;
    const t0 = performance.now();
    const out = await inpaint(new Uint8ClampedArray(rgba), hole2, pw, ph, (p) => { $('#edBusyText').textContent = `Apagando… ${Math.round(p * 100)}%`; });
    const filled = makeCanvas(pw, ph);
    g2d(filled).putImageData(new ImageData(out, pw, ph), 0, 0);
    const up = copyCanvas(filled, rw, rh);
    const hm = makeCanvas(pw, ph);
    const hg = g2d(hm);
    const hd = hg.createImageData(pw, ph);
    for (let i = 0; i < hole2.length; i++) hd.data[i * 4 + 3] = hole2[i] ? 255 : 0;
    hg.putImageData(hd, 0, 0);
    const ug = g2d(up);
    ug.globalCompositeOperation = 'destination-in';
    ug.drawImage(blurCanvas(hm, 1.2), 0, 0, rw, rh);
    const next = copyCanvas(S.work);
    g2d(next).drawImage(up, rx, ry);
    S.work = next;
    rebuildPrev();
    S.wv++;
    commit();
    status(`Apagado em ${((performance.now() - t0) / 1000).toFixed(1)} s. Se sobrou algo, marque de novo e repita.`);
  } catch (e) {
    status('Não consegui apagar: ' + e.message);
  } finally {
    busy(false);
    render();
  }
}

// ---------- lab ----------
async function runLab(kind) {
  if (S.busy) return;
  if (kind === 'auto') {
    const img = g2d(S.prev).getImageData(0, 0, S.prev.width, S.prev.height);
    P.auto = autoParams(img);
    if (!P.adj.vibrance) P.adj.vibrance = 12;
    commit(); renderPanel(); render();
    status('Luz e cor equilibradas. Para refinar, vá em Ajustar › Luz.');
    return;
  }
  if (kind === 'human') {
    Object.assign(P.human, HUMAN_PRESET);
    commit(); setTab('human');
    status('Pronto: textura, luz e cor de câmera. Ajuste cada parte nos controles.');
    return;
  }
  if (kind === 'isolate' || kind === 'removebg') {
    if (kind === 'isolate') { P.bg.mode = 'color'; P.bg.color = '#ffffff'; } else P.bg.mode = 'remove';
    await ensureSeg();
    if (P.bg.mode === 'none') return;
    commit(); setTab('bg');
    status(kind === 'isolate' ? 'Pessoa isolada em fundo branco. Troque a cor ou ajuste o recorte aqui.' : 'Fundo removido. Dá para desfocar, trocar a cor ou corrigir o recorte com pincel.');
    return;
  }
  let ref = null;
  if (kind === 'style') {
    const [f] = await pickFile();
    if (!f) return;
    try { ref = await fileToCanvas(f, 1200); } catch (e) { status(e.message); return; }
  }
  const labels = { dehaze: 'Tirando a neblina…', denoise: 'Reduzindo o ruído…', up2: 'Ampliando 2×…', up4: 'Ampliando 4×…', restore: 'Restaurando…', style: 'Copiando o estilo…' };
  busy(true, labels[kind]);
  await tick();
  try {
    const t0 = performance.now();
    const before = `${S.work.width}×${S.work.height}`;
    const fn = { dehaze: () => dehaze(S.work, 0.85), denoise: () => denoise(S.work, 0.6), up2: () => upscale(S.work, 2), up4: () => upscale(S.work, 4), restore: () => restoreOld(S.work), style: () => styleMatch(S.work, ref, 0.85) }[kind];
    S.work = fn();
    rebuildPrev();
    S.wv++;
    S.faces = null;
    commit();
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    status(kind.startsWith('up') ? `Ampliada de ${before} para ${S.work.width}×${S.work.height} px em ${secs} s.` : `Pronto em ${secs} s. Segure na foto para comparar com o original.`);
  } catch (e) {
    status('Não deu: ' + e.message);
  } finally {
    busy(false);
    render();
  }
}

// ---------- exportar ----------
function exportType(png, fmt) { return png ? 'image/png' : fmt === 'webp' ? 'image/webp' : 'image/jpeg'; }
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

async function exportImage() {
  if (S.busy) return;
  busy(true, 'Gerando em resolução cheia…');
  await tick();
  try {
    const c = renderFull(S.work, P, { faces: S.faces, k: S.k, seg: S.seg, dodge: S.dodge, burn: S.burn, hm: S.hm });
    const fmt = $('#edFormat').value;
    const png = fmt === 'png' || (fmt === 'auto' && P.bg.mode === 'remove');
    const type = exportType(png, fmt);
    const blob = await canvasToBlob(c, type, 0.95);
    download(blob, `${S.name}-editada.${png ? 'png' : fmt === 'webp' ? 'webp' : 'jpg'}`);
    status(`Baixado: ${c.width}×${c.height} px, ${Math.round(blob.size / 1024)} KB.`);
    S.saved = true;
    S.lastExport = { w: c.width, h: c.height, size: blob.size, type };
  } catch (e) {
    status('Erro ao gerar: ' + e.message);
  } finally {
    busy(false);
    draw();
  }
}

// ganchos de teste
window.refotoEditor = { S, get P() { return P; }, setTab, render, runErase, runLab, exportImage, ensureSeg, ensureFaces, commit, undo, redo, renderFull, mergeRecipe };
