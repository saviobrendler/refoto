import { bindCompare } from './compare.js';

// herói: antes/depois arrastável; enquanto ninguém mexe, vai e volta sozinho
const hero = document.getElementById('heroCompare');
const cmp = bindCompare(hero);
let touched = false;
hero.addEventListener('pointerdown', () => { touched = true; });
hero.querySelector('input').addEventListener('input', () => { touched = true; });
let t = 0;
setInterval(() => {
  if (touched || document.documentElement.classList.contains('motion-paused') || document.hidden) return;
  t += 1;
  const pos = 50 + 28 * Math.sin(t / 22);
  hero.style.setProperty('--pos', pos + '%');
  hero.querySelector('input').value = pos;
}, 50);
void cmp;

// aparecer ao rolar
const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
document.querySelectorAll('.reveal').forEach((el) => io.observe(el));

// topo com borda ao rolar
const nav = document.getElementById('nav');
addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 8), { passive: true });

// pausar animações
const mt = document.getElementById('motionToggle');
const syncMotion = () => { mt.textContent = document.documentElement.classList.contains('motion-paused') ? 'Retomar animações' : 'Pausar animações'; };
mt.addEventListener('click', () => {
  const on = document.documentElement.classList.toggle('motion-paused');
  try { localStorage.setItem('refoto:motion-paused', on ? '1' : '0'); } catch {}
  syncMotion();
});
syncMotion();
document.getElementById('year').textContent = new Date().getFullYear();
