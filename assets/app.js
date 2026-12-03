// Tela inicial: abrir a foto (galeria, arrastar ou colar), recentes e atalhos.
import { loadImage, loadModel } from './engine.js';
import { listRecent, addRecent, clearRecent } from './store.js';
import { openEditor } from './edit/editor.js';

const $ = (s, r = document) => r.querySelector(s);

// atalhos por endereço (ex.: app.html#editar/human vindo da página de apresentação)
const HUB_TITLES = {
  human: 'Abra a foto para humanizar', lab: 'Abra a foto para melhorar', bg: 'Abra a foto para tirar o fundo',
  erase: 'Abra a foto para apagar um objeto', filter: 'Abra a foto para os filtros', color: 'Abra a foto para ajustar a cor',
  fx: 'Abra a foto para os efeitos de filme', retouch: 'Abra a foto para o retoque', crop: 'Abra a foto para cortar',
};
const HUB_ACTIONS = { human: 'human', bg: 'removebg', lab: 'auto' };
let hubIntent = {}, pending = {};

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  const tab = (h.match(/^editar\/(\w+)/) || [])[1];
  hubIntent = HUB_TITLES[tab] ? { tab, action: HUB_ACTIONS[tab] } : {};
  $('#hubTitle').textContent = HUB_TITLES[tab] || 'Abra uma foto para editar';
  // "Abrir foto" da barra inferior, vindo de outra página: destaca o cartão
  if (h === 'abrir') {
    const card = $('#hubDrop');
    card.classList.remove('pulse'); void card.offsetWidth; card.classList.add('pulse');
  }
}

async function openInEditor(file, intent) {
  if (!file) return;
  if (!file.type.startsWith('image/') && !/\.(heic|heif)$/i.test(file.name)) { $('#hubMsg').textContent = 'Esse arquivo não é uma foto.'; return; }
  $('#hubMsg').textContent = 'Abrindo…';
  try {
    const canvas = await loadImage(file, 4096);
    openEditor(canvas, file.name, null, intent || {});
    $('#hubMsg').textContent = '';
    saveRecent(file, canvas);
  } catch (e) { $('#hubMsg').textContent = e.message; }
}

// ---------- recentes (só neste aparelho) ----------
function thumbOf(canvas) {
  const s = 360 / Math.min(canvas.width, canvas.height); // quadrado nítido em tela 3x
  const c = document.createElement('canvas');
  c.width = c.height = 360;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(canvas, (360 - canvas.width * s) / 2, (360 - canvas.height * s) / 2, canvas.width * s, canvas.height * s);
  return c.toDataURL('image/jpeg', 0.82);
}
async function saveRecent(file, canvas) {
  try { await addRecent(file, thumbOf(canvas)); renderRecent(); } catch { /* navegador sem IndexedDB: segue sem recentes */ }
}
const ago = (t) => {
  const m = Math.round((Date.now() - t) / 60000);
  if (m < 1) return 'agora';
  if (m < 60) return `há ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'ontem' : `há ${d} dias`;
};
async function renderRecent() {
  let list = [];
  try { list = await listRecent(); } catch { /* sem IndexedDB */ }
  $('#recentSec').hidden = !list.length;
  $('#recents').innerHTML = list.map((r) => `<button class="rcard" type="button" data-rid="${r.id}" aria-label="Abrir ${r.name.replace(/"/g, '')}"><img src="${r.thumb}" alt="" loading="lazy" decoding="async"><span class="rcap"><b>${r.name.replace(/\.[^.]+$/, '').replace(/</g, '&lt;')}</b><small>${ago(r.t)}</small></span></button>`).join('');
  $('#recents').querySelectorAll('[data-rid]').forEach((b) => b.addEventListener('click', async () => {
    const r = (await listRecent()).find((x) => x.id === b.dataset.rid);
    if (r) openInEditor(new File([r.blob], r.name, { type: r.type || 'image/jpeg' }), {});
  }));
}
$('#recentClear').addEventListener('click', async () => { try { await clearRecent(); } catch {} renderRecent(); });

// ---------- entrada ----------
$('#hubDrop').addEventListener('click', () => { pending = hubIntent; });
document.querySelectorAll('[data-qtab]').forEach((b) => b.addEventListener('click', () => {
  pending = { tab: b.dataset.qtab, action: b.dataset.action || null };
  $('#editInput').click();
}));
// botão "Abrir foto" da barra inferior, nesta mesma página
document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', (e) => {
  e.preventDefault();
  pending = hubIntent;
  $('#editInput').click();
}));
$('#editInput').addEventListener('change', () => {
  const f = $('#editInput').files[0];
  $('#editInput').value = '';
  openInEditor(f, pending);
});
addEventListener('paste', (e) => {
  const files = [...(e.clipboardData?.files || [])].filter((f) => f.type.startsWith('image/'));
  if (!files.length || document.querySelector('dialog[open]')) return;
  openInEditor(files[0], hubIntent);
});
{
  const hub = $('#hub'), zone = $('#hubDrop');
  hub.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('over'); });
  hub.addEventListener('dragleave', (e) => { if (!hub.contains(e.relatedTarget)) zone.classList.remove('over'); });
  hub.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('over'); openInEditor(e.dataTransfer.files[0], hubIntent); });
}
addEventListener('hashchange', route);
route();
renderRecent();

// o modelo de rosto (retoque, humanizar) começa a baixar quando o aparelho folga
(window.requestIdleCallback || ((f) => setTimeout(f, 2500)))(() => loadModel().catch(() => {}));

// ganchos para teste manual no console
window.refoto = { openEditor, openInEditor };
