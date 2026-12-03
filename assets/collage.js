// Colagem: modelos, cores, formas e texto.

const $ = (s, r = document) => r.querySelector(s);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LONG = 2160;
const ASPECTS = [['1:1', '1:1'], ['4:5', '4:5'], ['9:16', 'Story'], ['16:9', '16:9'], ['3:2', '3:2']];
const BG = ['#ffffff', '#f4efe8', '#16120f', '#ff5a2c', '#ffd84d', '#9cc6f5', '#1f9d68', '#e9d8ff'];
const FONTS = [['Bricolage Grotesque', 'Bricolage'], ['Inter', 'Inter'], ['Georgia', 'Serifa'], ['Courier New', 'Máquina'], ['Impact', 'Impacto'], ['cursive', 'Manuscrita']];
const T3 = 1 / 3;
const TEMPLATES = {
  free: [], '1': [[0, 0, 1, 1]],
  '2v': [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]], '2h': [[0, 0, 1, 0.5], [0, 0.5, 1, 0.5]],
  '3L': [[0, 0, 0.6, 1], [0.6, 0, 0.4, 0.5], [0.6, 0.5, 0.4, 0.5]], '3v': [[0, 0, T3, 1], [T3, 0, T3, 1], [2 * T3, 0, T3, 1]], '3h': [[0, 0, 1, T3], [0, T3, 1, T3], [0, 2 * T3, 1, T3]],
  '4': [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]],
  '5': [[0, 0, 0.5, 0.6], [0.5, 0, 0.5, 0.6], [0, 0.6, T3, 0.4], [T3, 0.6, T3, 0.4], [2 * T3, 0.6, T3, 0.4]],
  '6': [[0, 0, T3, 0.5], [T3, 0, T3, 0.5], [2 * T3, 0, T3, 0.5], [0, 0.5, T3, 0.5], [T3, 0.5, T3, 0.5], [2 * T3, 0.5, T3, 0.5]],
  '9': [0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => [c * T3, r * T3, T3, T3])),
};

async function fileToCanvas(f, max = 2400) {
  const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  return c;
}
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const msg = (el, t, kind = '') => { el.textContent = t; el.dataset.kind = kind; };

// =========================== COLAGEM ===========================
const doc = { aspect: '4:5', template: '4', gap: 16, radius: 0, bg: '#ffffff', images: [], cells: [], layers: [] };
let sel = null;
const cv = $('#cCanvas');

function size() {
  const [a, b] = doc.aspect.split(':').map(Number);
  return a >= b ? [LONG, Math.round((LONG * b) / a)] : [Math.round((LONG * a) / b), LONG];
}
function cellRects() {
  const [W, H] = size();
  const g = doc.gap * (LONG / 1080);
  return (TEMPLATES[doc.template] || []).map(([x, y, w, h]) => {
    const l = x * W + (x <= 0.001 ? g : g / 2), t = y * H + (y <= 0.001 ? g : g / 2);
    const r = (x + w) * W - (x + w >= 0.999 ? g : g / 2), b = (y + h) * H - (y + h >= 0.999 ? g : g / 2);
    return { x: l, y: t, w: r - l, h: b - t };
  });
}
function roundRectPath(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
}

function drawImageCover(g, img, rect, st) {
  const s = Math.max(rect.w / img.width, rect.h / img.height) * st.zoom;
  const dw = img.width * s, dh = img.height * s;
  const maxX = (dw - rect.w) / 2, maxY = (dh - rect.h) / 2;
  const ox = rect.x + (rect.w - dw) / 2 + clamp(st.panX, -1, 1) * maxX, oy = rect.y + (rect.h - dh) / 2 + clamp(st.panY, -1, 1) * maxY;
  g.save();
  roundRectPath(g, rect.x, rect.y, rect.w, rect.h, doc.radius * (LONG / 1080));
  g.clip();
  if (st.flip) { g.translate(rect.x * 2 + rect.w, 0); g.scale(-1, 1); }
  g.drawImage(img, st.flip ? rect.x * 2 + rect.w - ox - dw : ox, oy, dw, dh);
  g.restore();
}

function layerBox(L, W, H) {
  if (L.type === 'text') {
    const g = cv.getContext('2d');
    const fs = (L.size / 100) * W;
    g.font = `${L.bold ? 800 : 500} ${fs}px "${L.font}", sans-serif`;
    const lines = L.text.split('\n');
    const w = Math.max(...lines.map((l) => g.measureText(l).width)), h = fs * 1.15 * lines.length;
    return { x: L.x * W - w / 2, y: L.y * H - h / 2, w, h };
  }
  if (L.type === 'image') { const w = L.w * W, h = w * (L.img.height / L.img.width); return { x: L.x * W - w / 2, y: L.y * H - h / 2, w, h }; }
  return { x: L.x * W - (L.w * W) / 2, y: L.y * H - (L.h * H) / 2, w: L.w * W, h: L.h * H };
}

function drawLayer(g, L, W, H) {
  const b = layerBox(L, W, H);
  g.save();
  g.globalAlpha = L.opacity / 100;
  g.translate(b.x + b.w / 2, b.y + b.h / 2);
  g.rotate((L.rot * Math.PI) / 180);
  if (L.type === 'image') {
    if (L.flip) g.scale(-1, 1);
    roundRectPath(g, -b.w / 2, -b.h / 2, b.w, b.h, doc.radius * (LONG / 1080));
    g.clip();
    g.drawImage(L.img, -b.w / 2, -b.h / 2, b.w, b.h);
  } else if (L.type === 'shape') {
    g.fillStyle = L.color;
    g.beginPath();
    if (L.shape === 'circle') g.ellipse(0, 0, b.w / 2, b.h / 2, 0, 0, Math.PI * 2);
    else if (L.shape === 'tri') { g.moveTo(0, -b.h / 2); g.lineTo(b.w / 2, b.h / 2); g.lineTo(-b.w / 2, b.h / 2); g.closePath(); }
    else g.rect(-b.w / 2, -b.h / 2, b.w, b.h);
    g.fill();
  } else {
    const fs = (L.size / 100) * W;
    g.font = `${L.bold ? 800 : 500} ${fs}px "${L.font}", sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = L.color;
    const lines = L.text.split('\n');
    lines.forEach((l, i) => g.fillText(l, 0, -b.h / 2 + fs * 1.15 * (i + 0.5)));
  }
  g.restore();
}

function draw(forExport = false) {
  const [W, H] = size();
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const g = cv.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = doc.bg;
  g.fillRect(0, 0, W, H);
  const rects = cellRects();
  rects.forEach((r, i) => {
    const img = doc.images[i];
    if (img) drawImageCover(g, img, r, doc.cells[i]);
    else if (!forExport) {
      g.save(); g.fillStyle = 'rgba(0,0,0,.06)'; roundRectPath(g, r.x, r.y, r.w, r.h, doc.radius * (LONG / 1080)); g.fill();
      g.fillStyle = 'rgba(0,0,0,.35)'; g.font = `600 ${Math.round(W * 0.03)}px Inter, sans-serif`; g.textAlign = 'center'; g.fillText('＋ foto', r.x + r.w / 2, r.y + r.h / 2); g.restore();
    }
  });
  doc.layers.forEach((L) => drawLayer(g, L, W, H));
  if (!forExport && sel) {
    const b = sel.kind === 'cell' ? rects[sel.i] : sel.kind === 'layer' && doc.layers[sel.i] ? layerBox(doc.layers[sel.i], W, H) : null;
    if (b) { g.save(); g.strokeStyle = '#ff5a2c'; g.lineWidth = W * 0.004; g.setLineDash([W * 0.012, W * 0.008]); g.strokeRect(b.x, b.y, b.w, b.h); g.restore(); }
  }
  $('#cCount').textContent = doc.images.length ? `${doc.images.length} foto${doc.images.length > 1 ? 's' : ''}` : '';
}

function syncImagesToTemplate() {
  if (doc.template === 'free') {
    // fotos viram camadas livres
    const already = new Set(doc.layers.filter((l) => l.type === 'image').map((l) => l.img));
    doc.images.forEach((img, i) => { if (!already.has(img)) doc.layers.splice(i, 0, { type: 'image', img, x: 0.3 + (i % 3) * 0.2, y: 0.3 + Math.floor(i / 3) * 0.2, w: 0.45, rot: (i % 2 ? 4 : -4), opacity: 100, flip: false }); });
  } else {
    doc.layers = doc.layers.filter((l) => l.type !== 'image');
  }
  while (doc.cells.length < doc.images.length) doc.cells.push({ zoom: 1, panX: 0, panY: 0, flip: false });
}

function tmplIcon(cells) {
  if (!cells.length) return '<svg viewBox="0 0 40 40"><rect x="5" y="9" width="18" height="14" rx="2" fill="#16120f" opacity=".5" transform="rotate(-8 14 16)"/><rect x="17" y="17" width="18" height="14" rx="2" fill="#16120f" opacity=".8" transform="rotate(6 26 24)"/></svg>';
  return `<svg viewBox="0 0 40 40">${cells.map(([x, y, w, h]) => `<rect x="${x * 40 + 1.5}" y="${y * 40 + 1.5}" width="${w * 40 - 3}" height="${h * 40 - 3}" rx="2" fill="#16120f" opacity=".75"/>`).join('')}</svg>`;
}

function buildControls() {
  $('#cAspect').innerHTML = ASPECTS.map(([v, n]) => `<button class="opt" type="button" data-asp="${v}" aria-pressed="${doc.aspect === v}">${n}</button>`).join('');
  $('#cTemplates').innerHTML = Object.entries(TEMPLATES).map(([k, cells]) => `<button class="tmpl" type="button" data-tmpl="${k}" aria-pressed="${doc.template === k}" aria-label="Modelo ${k === 'free' ? 'livre' : k}" title="${k === 'free' ? 'Livre' : cells.length + ' fotos'}">${tmplIcon(cells)}</button>`).join('');
  $('#cBg').innerHTML = BG.map((c) => `<button class="swatch" type="button" data-bg="${c}" aria-pressed="${doc.bg === c}" aria-label="Fundo ${c}" style="background:${c}"></button>`).join('') + `<label class="swatch" aria-label="Outra cor" style="background:conic-gradient(red,#ff0,lime,cyan,blue,#f0f,red)"><input type="color" id="cBgPick" value="${doc.bg}"></label>`;
  $('#cGapO').textContent = doc.gap; $('#cRadO').textContent = doc.radius;
  document.querySelectorAll('[data-asp]').forEach((b) => b.onclick = () => { doc.aspect = b.dataset.asp; buildControls(); draw(); });
  document.querySelectorAll('[data-tmpl]').forEach((b) => b.onclick = () => { doc.template = b.dataset.tmpl; sel = null; syncImagesToTemplate(); buildControls(); renderSel(); draw(); });
  document.querySelectorAll('[data-bg]').forEach((b) => b.onclick = () => { doc.bg = b.dataset.bg; buildControls(); draw(); });
  $('#cBgPick').oninput = (e) => { doc.bg = e.target.value; draw(); };
}
$('#cGap').oninput = (e) => { doc.gap = +e.target.value; $('#cGapO').textContent = doc.gap; draw(); };
$('#cRad').oninput = (e) => { doc.radius = +e.target.value; $('#cRadO').textContent = doc.radius; draw(); };

$('#cFiles').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  for (const f of files) { try { doc.images.push(await fileToCanvas(f)); } catch { msg($('#cMsg'), `Não consegui abrir ${f.name}.`, 'error'); } }
  const n = (TEMPLATES[doc.template] || []).length;
  if (doc.template !== 'free' && doc.images.length > n) {
    // escolhe um modelo que caiba todas as fotos
    const fit = Object.entries(TEMPLATES).find(([k, c]) => k !== 'free' && c.length === doc.images.length);
    if (fit) doc.template = fit[0];
    else msg($('#cMsg'), `O modelo mostra ${n} fotos. Escolha outro modelo ou o “Livre” para usar todas.`);
  }
  syncImagesToTemplate();
  buildControls();
  draw();
});

document.querySelectorAll('[data-add]').forEach((b) => b.addEventListener('click', () => {
  const k = b.dataset.add;
  if (k === 'text') doc.layers.push({ type: 'text', text: 'Seu texto', font: 'Bricolage Grotesque', color: doc.bg === '#16120f' ? '#ffffff' : '#16120f', size: 8, bold: true, x: 0.5, y: 0.5, rot: 0, opacity: 100 });
  else doc.layers.push({ type: 'shape', shape: k, color: '#ff5a2c', x: 0.5, y: 0.5, w: 0.3, h: k === 'rect' ? 0.12 : 0.3 * (size()[0] / size()[1]), rot: 0, opacity: 85 });
  sel = { kind: 'layer', i: doc.layers.length - 1 };
  renderSel(); draw();
}));

function slider(id, label, min, max, step, val) { return `<div class="sl"><span>${label}<output>${Math.round(val * 100) / 100}</output></span><input type="range" data-sk="${id}" min="${min}" max="${max}" step="${step}" value="${val}"></div>`; }

function renderSel() {
  const box = $('#cSel');
  if (!sel) { box.innerHTML = ''; return; }
  let html = '';
  if (sel.kind === 'cell') {
    const st = doc.cells[sel.i];
    if (!doc.images[sel.i]) { html = `<h3>Espaço ${sel.i + 1}</h3><p class="hint">Vazio: adicione fotos.</p>`; }
    else html = `<h3>Foto ${sel.i + 1}</h3>${slider('zoom', 'Zoom', 1, 4, 0.01, st.zoom)}<p class="hint">Arraste a foto dentro do espaço para enquadrar.</p>
      <div class="row2"><button class="btn sm ghost" type="button" data-act="flip">⇋ Espelhar</button><button class="btn sm ghost" type="button" data-act="next">Trocar com a próxima</button><button class="btn sm ghost danger" type="button" data-act="delimg">Remover</button></div>`;
  } else {
    const L = doc.layers[sel.i];
    if (!L) { sel = null; box.innerHTML = ''; return; }
    if (L.type === 'image') html = `<h3>Foto</h3>${slider('w', 'Tamanho', 0.05, 1.5, 0.01, L.w)}`;
    if (L.type === 'shape') html = `<h3>Forma</h3><div class="swatch-row">${['#ff5a2c', '#16120f', '#ffffff', '#ffd84d', '#9cc6f5', '#1f9d68'].map((c) => `<button class="swatch" type="button" data-col="${c}" style="background:${c}" aria-label="Cor ${c}"></button>`).join('')}<label class="swatch" style="background:conic-gradient(red,#ff0,lime,cyan,blue,#f0f,red)" aria-label="Outra cor"><input type="color" data-colpick value="${L.color}"></label></div>${slider('w', 'Largura', 0.02, 1.2, 0.01, L.w)}${slider('h', 'Altura', 0.02, 1.2, 0.01, L.h)}`;
    if (L.type === 'text') html = `<h3>Texto</h3><textarea rows="2" data-text aria-label="Texto">${L.text.replace(/</g, '&lt;')}</textarea>
      <div class="row2"><select data-font aria-label="Fonte">${FONTS.map(([f, n]) => `<option value="${f}" ${L.font === f ? 'selected' : ''}>${n}</option>`).join('')}</select><label class="swatch" style="background:${L.color}" aria-label="Cor do texto"><input type="color" data-colpick value="${L.color}"></label><button class="opt" type="button" data-act="bold" aria-pressed="${L.bold}">Negrito</button></div>${slider('size', 'Tamanho', 2, 30, 0.5, L.size)}`;
    html += `${slider('rot', 'Rotação', -180, 180, 1, L.rot)}${slider('opacity', 'Opacidade', 5, 100, 1, L.opacity)}
      <div class="row2">${L.type === 'image' ? '<button class="btn sm ghost" type="button" data-act="lflip">⇋ Espelhar</button>' : ''}<button class="btn sm ghost" type="button" data-act="up">↑ Frente</button><button class="btn sm ghost" type="button" data-act="down">↓ Trás</button><button class="btn sm ghost" type="button" data-act="dup">Duplicar</button><button class="btn sm ghost danger" type="button" data-act="del">Apagar</button></div>`;
  }
  box.innerHTML = html;
  box.querySelectorAll('[data-sk]').forEach((inp) => inp.addEventListener('input', () => {
    const v = +inp.value;
    inp.previousElementSibling.querySelector('output').textContent = inp.value;
    if (sel.kind === 'cell') doc.cells[sel.i][inp.dataset.sk] = v; else doc.layers[sel.i][inp.dataset.sk] = v;
    draw();
  }));
  box.querySelectorAll('[data-col]').forEach((b) => b.onclick = () => { doc.layers[sel.i].color = b.dataset.col; draw(); });
  box.querySelector('[data-colpick]')?.addEventListener('input', (e) => { doc.layers[sel.i].color = e.target.value; e.target.parentElement.style.background = e.target.value; draw(); });
  box.querySelector('[data-text]')?.addEventListener('input', (e) => { doc.layers[sel.i].text = e.target.value; draw(); });
  box.querySelector('[data-font]')?.addEventListener('change', (e) => { doc.layers[sel.i].font = e.target.value; draw(); });
  box.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => {
    const a = b.dataset.act;
    if (sel.kind === 'cell') {
      const i = sel.i;
      if (a === 'flip') doc.cells[i].flip = !doc.cells[i].flip;
      if (a === 'next') { const j = (i + 1) % Math.max(1, Math.min(doc.images.length, cellRects().length)); [doc.images[i], doc.images[j]] = [doc.images[j], doc.images[i]]; [doc.cells[i], doc.cells[j]] = [doc.cells[j], doc.cells[i]]; sel = { kind: 'cell', i: j }; }
      if (a === 'delimg') { doc.images.splice(i, 1); doc.cells.splice(i, 1); sel = null; }
    } else {
      const i = sel.i, L = doc.layers[i];
      if (a === 'bold') L.bold = !L.bold;
      if (a === 'lflip') L.flip = !L.flip;
      if (a === 'up' && i < doc.layers.length - 1) { [doc.layers[i], doc.layers[i + 1]] = [doc.layers[i + 1], doc.layers[i]]; sel.i++; }
      if (a === 'down' && i > 0) { [doc.layers[i], doc.layers[i - 1]] = [doc.layers[i - 1], doc.layers[i]]; sel.i--; }
      if (a === 'dup') { doc.layers.push({ ...L, x: clamp(L.x + 0.05, 0, 1), y: clamp(L.y + 0.05, 0, 1) }); sel.i = doc.layers.length - 1; }
      if (a === 'del') { if (L.type === 'image') { const k = doc.images.indexOf(L.img); if (k >= 0) { doc.images.splice(k, 1); doc.cells.splice(k, 1); } } doc.layers.splice(i, 1); sel = null; }
    }
    renderSel(); draw();
  });
}

// arrastar
let drag = null;
const toCanvas = (e) => { const r = cv.getBoundingClientRect(); return { x: ((e.clientX - r.left) * cv.width) / r.width, y: ((e.clientY - r.top) * cv.height) / r.height }; };
cv.addEventListener('pointerdown', (e) => {
  const p = toCanvas(e);
  const [W, H] = size();
  cv.setPointerCapture(e.pointerId);
  for (let i = doc.layers.length - 1; i >= 0; i--) {
    const b = layerBox(doc.layers[i], W, H);
    if (p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { sel = { kind: 'layer', i }; drag = { p, x: doc.layers[i].x, y: doc.layers[i].y }; renderSel(); draw(); return; }
  }
  const rects = cellRects();
  const ci = rects.findIndex((r) => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
  if (ci >= 0) {
    if (!doc.images[ci]) { $('#cFiles').click(); return; }
    sel = { kind: 'cell', i: ci };
    drag = { p, panX: doc.cells[ci].panX, panY: doc.cells[ci].panY, rect: rects[ci] };
    renderSel(); draw(); return;
  }
  sel = null; renderSel(); draw();
});
cv.addEventListener('pointermove', (e) => {
  if (!drag || !sel) return;
  const p = toCanvas(e);
  const dx = p.x - drag.p.x, dy = p.y - drag.p.y;
  const [W, H] = size();
  if (sel.kind === 'layer') { const L = doc.layers[sel.i]; L.x = clamp(drag.x + dx / W, -0.2, 1.2); L.y = clamp(drag.y + dy / H, -0.2, 1.2); }
  else {
    const img = doc.images[sel.i], st = doc.cells[sel.i], r = drag.rect;
    const s = Math.max(r.w / img.width, r.h / img.height) * st.zoom;
    const maxX = Math.max(1, (img.width * s - r.w) / 2), maxY = Math.max(1, (img.height * s - r.h) / 2);
    st.panX = clamp(drag.panX + dx / maxX, -1, 1); st.panY = clamp(drag.panY + dy / maxY, -1, 1);
  }
  draw();
});
const endDrag = () => { drag = null; };
cv.addEventListener('pointerup', endDrag);
cv.addEventListener('pointercancel', endDrag);
addEventListener('keydown', (e) => { if ((e.key === 'Delete' || e.key === 'Backspace') && sel?.kind === 'layer' && !e.target.matches('input,textarea,select')) { doc.layers.splice(sel.i, 1); sel = null; renderSel(); draw(); } });

$('#cSave').addEventListener('click', () => {
  draw(true);
  const png = $('#cFmt').value === 'png';
  cv.toBlob((b) => { download(b, `colagem-refoto.${png ? 'png' : 'jpg'}`); msg($('#cMsg'), `Colagem baixada: ${cv.width}×${cv.height} px.`, 'ok'); draw(); }, png ? 'image/png' : 'image/jpeg', 0.94);
});

buildControls();
draw();

window.refotoMontar = { doc, draw };
