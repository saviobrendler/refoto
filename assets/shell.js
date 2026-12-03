// Marca na barra a página em que a pessoa está e ajusta textos de toque x clique
(function () {
  const page = (location.pathname.split('/').pop() || 'app').replace('.html', '');
  function mark() {
    const cur = page === 'montar' ? 'collage' : 'edit';
    document.querySelectorAll('[data-nav]').forEach((a) => {
      if (a.dataset.nav === cur) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }
  // celular x computador: alguns textos mudam ("Toque" x "Clique")
  const touch = matchMedia('(hover: none) and (pointer: coarse)').matches;
  document.documentElement.classList.add(touch ? 'is-touch' : 'is-mouse');
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mark); else mark();
})();
