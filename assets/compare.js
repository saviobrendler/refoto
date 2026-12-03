// Comparador antes/depois: arrastar (mouse/toque) ou teclado (o range invisível).
export function bindCompare(el) {
  const range = el.querySelector('input[type=range]');
  const set = (v) => {
    v = Math.max(0, Math.min(100, v));
    el.style.setProperty('--pos', v + '%');
    if (range) range.value = String(v);
  };
  if (range) range.addEventListener('input', () => set(+range.value));
  let drag = false;
  const fromEvent = (e) => {
    const r = el.getBoundingClientRect();
    set(((e.clientX - r.left) / r.width) * 100);
  };
  el.addEventListener('pointerdown', (e) => { drag = true; el.setPointerCapture?.(e.pointerId); fromEvent(e); });
  el.addEventListener('pointermove', (e) => { if (drag) fromEvent(e); });
  el.addEventListener('pointerup', () => { drag = false; });
  el.addEventListener('pointercancel', () => { drag = false; });
  return { set };
}
