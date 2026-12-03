// Ponte para o Worker de preenchimento (borracha mágica / reconstruir fundo).
let worker = null, jobId = 0;
const jobs = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./inpaint.worker.js', import.meta.url));
    worker.onmessage = (e) => {
      const j = jobs.get(e.data.id);
      if (!j) return;
      if (e.data.progress != null) j.progress(e.data.progress);
      else { jobs.delete(e.data.id); e.data.error ? j.reject(new Error(e.data.error)) : j.resolve(e.data.result); }
    };
    worker.onerror = (e) => { for (const j of jobs.values()) j.reject(new Error(e.message || 'Falha no preenchimento')); jobs.clear(); worker = null; };
  }
  return worker;
}

// rgba: Uint8ClampedArray w*h*4 (é transferido); mask: Uint8Array w*h, 1 = preencher
export function inpaint(rgba, mask, w, h, progress = () => {}) {
  return new Promise((resolve, reject) => {
    const id = ++jobId;
    jobs.set(id, { resolve, reject, progress });
    getWorker().postMessage({ id, rgba, mask, w, h }, [rgba.buffer]);
  });
}
