// Tumbao · modo Palmas: dos personas y una pantalla. Cada mitad tiene palmas sordas y sonoras; en cada zona, a la izquierda suenan flojas y a la derecha fuertes.
(function () {
  'use strict';
  let A = null, root = null;
  const COLORS = ['#FF5A2E', '#4DB5FF']; // abajo, quien sujeta el móvil; arriba, quien está enfrente
  const KINDS = [['sorda', 'Sordas'], ['clara', 'Sonoras']];
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
  function splash(x, y, level, color) { // la onda del golpe: más grande cuanto más fuerte
    const s = h('i', 'palm-wave'), size = 70 + 230 * level;
    s.style.cssText = 'left:' + x + 'px;top:' + y + 'px;width:' + size + 'px;height:' + size + 'px;margin:' + (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px;border-color:' + color + ';opacity:' + (0.45 + 0.55 * level);
    s.addEventListener('animationend', () => s.remove());
    root.appendChild(s);
  }
  function zone(who, kind, name, flip) {
    const b = h('button', 'palm-zone ' + kind);
    b.setAttribute('aria-label', 'Palmas ' + name.toLowerCase() + ' ' + (who + 1) + ': a la izquierda flojas, a la derecha fuertes');
    b.appendChild(h('b', '', name));
    b.appendChild(h('span', '', 'flojo → fuerte'));
    const hit = (level, x, y) => {
      A.palm(level, who, kind);
      splash(x, y, level, kind === 'sorda' ? '#fff' : '#14172B');
      b.classList.remove('hit'); void b.offsetWidth; b.classList.add('hit');
    };
    b.addEventListener('pointerdown', e => {
      e.preventDefault();
      const r = b.getBoundingClientRect();
      let x = (e.clientX - r.left) / r.width;
      if (flip) x = 1 - x; // quien está enfrente ve su izquierda al otro lado
      hit(Math.min(1, Math.max(0, (x - 0.08) / 0.84)), e.clientX, e.clientY);
    });
    b.addEventListener('click', e => { if (e.detail === 0) { const r = b.getBoundingClientRect(); hit(0.7, r.left + r.width / 2, r.top + r.height / 2); } }); // teclado
    b.addEventListener('contextmenu', e => e.preventDefault());
    return b;
  }
  function half(who) {
    const flip = who === 1, d = h('div', 'palm-half' + (flip ? ' flip' : ''));
    d.style.setProperty('--c', COLORS[who]);
    KINDS.forEach(k => d.appendChild(zone(who, k[0], k[1], flip)));
    return d;
  }
  function build() {
    root.innerHTML = '';
    const bar = h('div', 'palm-bar'), home = h('button', 'btn', '‹ Inicio');
    home.addEventListener('click', () => A.setMode('home'));
    bar.appendChild(home);
    bar.appendChild(h('span', '', 'izquierda flojo · derecha fuerte'));
    root.appendChild(half(1)); root.appendChild(bar); root.appendChild(half(0));
  }
  function init(api, el) { A = api; root = el; build(); }
  function enter() { A.ensureCtx(); A.loadPalmas(); }
  function leave() { root.querySelectorAll('.palm-wave').forEach(x => x.remove()); }
  window.TumbaoPalmas = { init, enter, leave };
})();
