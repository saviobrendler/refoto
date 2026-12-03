// Dados guardados só neste navegador (IndexedDB): perfis de rosto e fotos recentes.
const DB = 'refoto', VERSION = 2;
function open() {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, VERSION);
    r.onupgradeneeded = () => {
      const db = r.result;
      if (!db.objectStoreNames.contains('profiles')) db.createObjectStore('profiles', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('recent')) db.createObjectStore('recent', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out?.result ?? out);
    t.onerror = () => rej(t.error);
  });
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));

// ---------- perfis ----------
export const listProfiles = () => tx('profiles', 'readonly', (s) => s.getAll());
export const saveProfile = (name, files) => tx('profiles', 'readwrite', (s) => s.put({
  id: uid(), name, created: Date.now(),
  photos: files.map((f) => ({ name: f.name, type: f.type, blob: f })),
}));
export const deleteProfile = (id) => tx('profiles', 'readwrite', (s) => s.delete(id));

// ---------- recentes (até 12, a mais nova primeiro) ----------
const MAX_RECENT = 12;
export async function listRecent() {
  const all = await tx('recent', 'readonly', (s) => s.getAll());
  return all.sort((a, b) => b.t - a.t);
}
export async function addRecent(file, thumb) {
  const all = await listRecent();
  // mesma foto aberta de novo: só sobe para o topo
  const same = all.find((r) => r.name === file.name && r.size === file.size);
  await tx('recent', 'readwrite', (s) => {
    if (same) s.delete(same.id);
    s.put({ id: uid(), name: file.name, size: file.size, type: file.type, blob: file, thumb, t: Date.now() });
    for (const old of all.filter((r) => r !== same).slice(MAX_RECENT - 1)) s.delete(old.id);
  });
}
export const deleteRecent = (id) => tx('recent', 'readwrite', (s) => s.delete(id));
export const clearRecent = () => tx('recent', 'readwrite', (s) => s.clear());
