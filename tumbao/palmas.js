// Tumbao · modo Palmas. «Libre»: dos personas y una pantalla, cada mitad con palmas sordas y sonoras (a la izquierda flojas, a la derecha fuertes).
// «Palos»: eliges un palo, suena el compás y la app te dice si tus palmas caen donde toca.
// «Canciones»: flamenco de verdad para acompañar con palmas, en vídeos de YouTube o con un audio tuyo.
(function () {
  'use strict';
  let A = null, root = null, ctx = null;
  const LS = 'tumbao.palmas';
  const COLORS = ['#FF5A2E', '#4DB5FF']; // abajo, quien sujeta el móvil; arriba, quien está enfrente
  const KINDS = [['sorda', 'Sordas'], ['clara', 'Sonoras']];
  const DOCE = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'], CUATRO = ['1', 'y', '2', 'y', '3', 'y', '4', 'y'], TODO = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
  // per: casillas por tiempo. acc: casillas con acento (la claqueta suena más aguda). pats: [nombre, casillas con palma, explicación]
  const PALOS = [
    { id: 'rumba', name: 'Rumba', per: 2, labels: CUATRO, acc: [0], bpm: 100, min: 60, max: 150, pats: [
      ['Base', [2, 4, 6], 'Cuatro tiempos. El 1 se calla (márcalo con el pie) y das palmas en 2, 3 y 4.'],
      ['2 y 4', [2, 6], 'Solo en los tiempos 2 y 4, que es donde carga la rumba.'],
      ['Contra', [1, 3, 5, 7], 'A contratiempo: las palmas caen en los «y», justo entre tiempo y tiempo.'],
      ['3-3-2', [0, 3, 6], 'El dibujo del rasgueo de rumba: el 1, el «y» del 2 y el 4.']] },
    { id: 'tangos', name: 'Tangos', per: 2, labels: CUATRO, acc: [0], bpm: 125, min: 70, max: 180, pats: [
      ['Base', [2, 4, 6], 'Cuatro tiempos. El 1 se calla (pie) y las palmas van en 2, 3 y 4.'],
      ['Contra', [1, 3, 5, 7], 'A contratiempo: las palmas caen en los «y», entre tiempo y tiempo.']] },
    { id: 'bulerias', name: 'Bulerías', per: 1, labels: ['12'].concat(DOCE.slice(0, 11)), acc: [0, 3, 6, 8, 10], bpm: 170, min: 90, max: 260, pats: [
      ['Acentos', [0, 3, 6, 8, 10], 'Doce tiempos que empiezan en el 12. Palmas solo en los acentos: 12, 3, 6, 8 y 10.'],
      ['Base', [1, 2, 4, 5, 7, 8, 10], 'Un-dos, un-dos, un-dos, ¡diez!: palmas en 1 2, 4 5, 7 8 y 10. El 12, el 3, el 6 y el 9 se callan.'],
      ['Todo', TODO, 'Los doce tiempos seguidos, sin pararte. Carga más fuerte 12, 3, 6, 8 y 10.']] },
    { id: 'solea', name: 'Soleá', per: 1, labels: DOCE, acc: [2, 5, 7, 9, 11], bpm: 90, min: 50, max: 150, pats: [
      ['Acentos', [2, 5, 7, 9, 11], 'Doce tiempos lentos que empiezan en el 1. Palmas solo en los acentos: 3, 6, 8, 10 y 12.'],
      ['Todo', TODO, 'Los doce tiempos seguidos. Carga más fuerte 3, 6, 8, 10 y 12.']] },
    { id: 'alegrias', name: 'Alegrías', per: 1, labels: DOCE, acc: [2, 5, 7, 9, 11], bpm: 150, min: 90, max: 210, pats: [
      ['Acentos', [2, 5, 7, 9, 11], 'El compás de la soleá pero vivo y alegre. Palmas en los acentos: 3, 6, 8, 10 y 12.'],
      ['Todo', TODO, 'Los doce tiempos seguidos. Carga más fuerte 3, 6, 8, 10 y 12.']] },
    { id: 'seguiriya', name: 'Seguiriya', per: 2, labels: ['1', 'y', '2', 'y', '3', 'y', 'a', '4', 'y', 'a', '5', 'y'], acc: [0, 2, 4, 7, 10], clicks: TODO, bpm: 80, min: 45, max: 130, pats: [
      ['Acentos', [0, 2, 4, 7, 10], 'Cinco golpes desiguales: 1 y 2 cortos, 3 y 4 largos, 5 corto. Una palma en cada número.']] }
  ];
  // Canciones para acompañar: vídeos de YouTube (no se guardan aquí: suenan desde allí)
  const SONGS = [
    { t: 'Entre dos aguas', a: 'Paco de Lucía', palo: 'rumba', yt: 'sQFEG84gOqo' },
    { t: 'Volando voy', a: 'Camarón de la Isla', palo: 'rumba', yt: '185796I1VWk' },
    { t: 'Bamboléo', a: 'Gipsy Kings', palo: 'rumba', yt: 'w-isTDv6hq0' },
    { t: 'Como el agua', a: 'Camarón de la Isla', palo: 'tangos', yt: 'NK3AolwiKI0' },
    { t: 'Soy gitano', a: 'Camarón de la Isla', palo: 'tangos', yt: 'HRe7PTTn0bg' },
    { t: 'Almoraima', a: 'Paco de Lucía', palo: 'bulerias', yt: 'pmps3Cc-5_0' },
    { t: 'Viejo mundo', a: 'Camarón de la Isla', palo: 'bulerias', yt: '2MZuBCjxzu0' },
    { t: 'La Barrosa', a: 'Paco de Lucía', palo: 'alegrias', yt: 'gyQJPUUkW_c' }
  ];
  const standalone = (() => { try { return window.self === window.top; } catch (e) { return false; } })(); // dentro de otra página no se pueden abrir vídeos
  const DEF = { view: 'libre', palo: 'bulerias', pat: {}, bpm: {}, guia: true, ej: true };
  let cfg = Object.assign({}, DEF);
  try { cfg = Object.assign({}, DEF, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { /* sin memoria: valores de fábrica */ }
  const store = () => { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) { /* da igual */ } };
  const palo = () => PALOS.find(p => p.id === cfg.palo) || PALOS[2];
  const patOf = P => P.pats[Math.min(P.pats.length - 1, Math.max(0, cfg.pat[P.id] | 0))];
  const bpmOf = P => Math.min(P.max, Math.max(P.min, cfg.bpm[P.id] || P.bpm));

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
      if (who === 0 && run && ctx) judge(ctx.currentTime); // la palmada suena ahora mismo: ese es el momento que se juzga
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

  // ---------- Palos: el compás, la guía y el juez ----------
  let run = null, timer = 0, raf = 0, ui = null;
  const OK = 0.055, WIN = 0.115; // segundos: hasta aquí «a tiempo» y hasta aquí «cuenta, pero antes o tarde»
  function start() {
    stop();
    ctx = A.ensureCtx();
    if (!ctx) return;
    A.loadPalmas();
    const P = palo(), pat = patOf(P), d = 60 / bpmOf(P) / P.per;
    const r = run = { P, N: P.labels.length, d, hits: new Set(pat[1]), acc: new Set(P.acc), t0: 0, next: 0, res: new Map(), extra: {}, judged: 0, summed: 0, streak: 0, shown: -1, marks: [],
      ok: Math.min(OK, d * 0.22), win: Math.min(WIN, d * 0.45) };
    A.whenRunning(() => {
      if (run !== r) return;
      r.t0 = ctx.currentTime + 0.3;
      timer = setInterval(sched, 25); sched();
      raf = requestAnimationFrame(tick);
    });
    say('Escucha…', 'Una vuelta para coger el compás. En la siguiente entras tú, con las palmas de abajo.');
    paintCtl();
  }
  function stop() {
    if (!run) return;
    run = null;
    clearInterval(timer); cancelAnimationFrame(raf);
    if (ui) { ui.cells.forEach(c => { c.classList.remove('now'); c.removeAttribute('data-r'); }); }
    paintCtl();
  }
  function sched() { // programa con algo de adelanto la claqueta y el ejemplo
    const r = run;
    if (!r || !r.t0) return;
    const lim = ctx.currentTime + 0.16;
    for (;;) {
      const T = r.t0 + r.next * r.d;
      if (T > lim) break;
      const s = r.next % r.N, acc = r.acc.has(s);
      if (cfg.guia && (r.P.clicks ? r.P.clicks.indexOf(s) >= 0 : s % r.P.per === 0)) A.click(T, acc);
      if (r.hits.has(s) && (cfg.ej || r.next < r.N)) A.palm(acc ? 0.66 : 0.46, 1, acc ? 'clara' : 'sorda', T);
      r.next++;
    }
  }
  function mark(r, g, q) { const s = g % r.N; r.marks[s] = g; ui.cells[s].setAttribute('data-r', q); }
  function judge(tc) { // ¿con qué palma del patrón casa este golpe?
    const r = run;
    if (!r || !r.t0) return;
    const x = (tc - r.t0) / r.d, g0 = Math.round(x);
    let best = null;
    for (let g = g0 - 1; g <= g0 + 1; g++) {
      if (g < r.N || !r.hits.has(g % r.N) || r.res.has(g)) continue; // la primera vuelta es solo para escuchar
      const err = (x - g) * r.d;
      if (Math.abs(err) <= r.win && (!best || Math.abs(err) < Math.abs(best.err))) best = { g, err };
    }
    if (best) {
      const q = Math.abs(best.err) <= r.ok ? 'ok' : best.err < 0 ? 'early' : 'late';
      r.res.set(best.g, { q, err: best.err });
      mark(r, best.g, q);
    } else if (x >= r.N - 0.5) { // una palma donde no tocaba
      const L = Math.max(Math.floor(Math.max(g0, 0) / r.N), r.summed + 1);
      r.extra[L] = (r.extra[L] || 0) + 1;
      if (!r.res.has(g0)) mark(r, g0, 'extra');
    }
  }
  function summary(r, L) { // el veredicto de una vuelta entera
    let exp = 0, ok = 0, near = 0, miss = 0, sum = 0, n = 0;
    for (let g = L * r.N; g < (L + 1) * r.N; g++) {
      if (!r.hits.has(g % r.N)) continue;
      exp++;
      const v = r.res.get(g);
      if (!v || v.q === 'miss') miss++;
      else { if (v.q === 'ok') ok++; else near++; sum += v.err; n++; }
      r.res.delete(g - r.N);
    }
    const extra = r.extra[L] || 0, lean = n ? sum / n * 1000 : 0, ms = Math.round(Math.abs(lean) / 5) * 5;
    r.summed = L;
    const parts = [];
    if (miss) parts.push(miss === exp ? 'no has dado ninguna' : 'te ' + (miss === 1 ? 'falta 1 palma' : 'faltan ' + miss + ' palmas'));
    if (extra) parts.push(extra === 1 ? 'sobra 1' : 'sobran ' + extra);
    if (n && Math.abs(lean) > 28) parts.push(lean < 0 ? 'te adelantas unos ' + ms + ' ms' : 'vas tarde unos ' + ms + ' ms');
    else if (near) parts.push(near === 1 ? '1 palma algo fuera' : near + ' palmas algo fuera');
    const count = ok + ' de ' + exp + ' palmas a tiempo';
    if (!miss && !extra && !near) { r.streak++; say('¡Olé! A compás', count + (r.streak > 1 ? ' · ' + r.streak + ' vueltas seguidas' : ''), 'good'); return; }
    r.streak = 0;
    if (miss === exp && !extra) { say('Te toca', 'Da las palmas en las casillas rellenas, con la mitad de abajo.', ''); return; }
    const score = (ok + 0.6 * near - 0.5 * extra) / exp;
    say(score >= 0.8 ? 'Casi' : score >= 0.45 ? 'Vas cogiéndolo' : 'Todavía no', count + ' · ' + parts.join(' · '), score >= 0.8 ? 'near' : 'bad');
  }
  function tick() {
    const r = run;
    if (!r) return;
    raf = requestAnimationFrame(tick);
    const now = ctx.currentTime;
    while (r.t0 + r.judged * r.d + r.win < now) { // lo que ya pasó sin palma es una falta
      const g = r.judged++;
      if (g >= r.N && r.hits.has(g % r.N) && !r.res.has(g)) { r.res.set(g, { q: 'miss' }); mark(r, g, 'miss'); }
      if (g >= r.N && g % r.N === r.N - 1) summary(r, Math.floor(g / r.N));
    }
    const g = Math.floor((now - r.t0) / r.d + 0.06);
    if (g === r.shown || g < 0) return;
    r.shown = g;
    const s = g % r.N, nx = (s + 1) % r.N;
    ui.cells.forEach((c, i) => c.classList.toggle('now', i === s));
    if (r.marks[nx] !== undefined && r.marks[nx] !== g + 1) { r.marks[nx] = undefined; ui.cells[nx].removeAttribute('data-r'); } // la marca de la vuelta anterior se borra al llegar
    if (g === r.N) say('¡Tu turno!', 'Palmas en las casillas rellenas. Al acabar la vuelta te digo cómo ha ido.', '');
  }
  function say(big, small, tone) {
    if (!ui) return;
    ui.big.textContent = big; ui.small.textContent = small;
    ui.verdict.className = 'palos-verdict' + (tone ? ' ' + tone : '');
  }
  function paintCtl() {
    if (!ui) return;
    const P = palo();
    ui.go.textContent = run ? '■ Parar' : '▶ Empezar';
    ui.go.classList.toggle('on', !!run);
    ui.bpm.textContent = bpmOf(P);
    ui.guia.setAttribute('aria-pressed', cfg.guia ? 'true' : 'false');
    ui.ej.setAttribute('aria-pressed', cfg.ej ? 'true' : 'false');
  }
  function paintPalo() { // casillas y botones del palo elegido
    const P = palo(), pat = patOf(P), hits = new Set(pat[1]);
    ui.palos.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.id === P.id ? 'true' : 'false'));
    ui.pats.innerHTML = '';
    P.pats.forEach((p, i) => {
      const b = h('button', 'palos-chip small', p[0]);
      b.setAttribute('aria-pressed', p === pat ? 'true' : 'false');
      b.addEventListener('click', () => { cfg.pat[P.id] = i; store(); stop(); paintPalo(); });
      ui.pats.appendChild(b);
    });
    ui.compas.innerHTML = ''; ui.cells = [];
    ui.compas.style.setProperty('--cols', P.labels.length === 12 ? 6 : P.labels.length);
    P.labels.forEach((l, i) => {
      const c = h('i', 'palos-cell' + (hits.has(i) ? ' hit' : '') + (P.acc.indexOf(i) >= 0 ? ' acc' : '') + (/^\d+$/.test(l) ? '' : ' sub'), l);
      ui.compas.appendChild(c); ui.cells.push(c);
    });
    say(P.name + ' · ' + pat[0], pat[2], '');
    paintCtl();
  }
  function trainer() {
    const box = h('div', 'palos');
    ui = { cells: [] };
    ui.palos = h('div', 'palos-row'); ui.pats = h('div', 'palos-row');
    PALOS.forEach(P => {
      const b = h('button', 'palos-chip', P.name);
      b.dataset.id = P.id;
      b.addEventListener('click', () => { cfg.palo = P.id; store(); stop(); paintPalo(); });
      ui.palos.appendChild(b);
    });
    ui.compas = h('div', 'palos-compas');
    ui.verdict = h('div', 'palos-verdict'); ui.big = h('b'); ui.small = h('span');
    ui.verdict.setAttribute('aria-live', 'polite');
    ui.verdict.appendChild(ui.big); ui.verdict.appendChild(ui.small);
    const ctl = h('div', 'palos-ctl'), tempo = h('div', 'palos-tempo'), less = h('button', '', '−'), more = h('button', '', '+');
    ui.go = h('button', 'palos-go'); ui.bpm = h('button', 'palos-bpm'); ui.guia = h('button', 'palos-tog', 'Claqueta'); ui.ej = h('button', 'palos-tog', 'Ejemplo');
    less.setAttribute('aria-label', 'Más lento'); more.setAttribute('aria-label', 'Más rápido');
    const speed = k => { const P = palo(), was = !!run; cfg.bpm[P.id] = Math.min(P.max, Math.max(P.min, bpmOf(P) + k)); store(); if (was) start(); else paintCtl(); };
    less.addEventListener('click', () => speed(-5)); more.addEventListener('click', () => speed(5));
    ui.bpm.setAttribute('aria-label', 'Marcar el tempo con toques');
    let tapWait = 0;
    A.tapTempo(ui.bpm, (bpm, n) => { // el número cambia a cada toque; si está sonando, arranca al nuevo tempo cuando dejas de tocar
      if (n < 2) return;
      const P = palo(); cfg.bpm[P.id] = Math.min(P.max, Math.max(P.min, Math.round(bpm))); store(); ui.bpm.textContent = bpmOf(P);
      clearTimeout(tapWait); if (run) tapWait = setTimeout(() => { if (run) start(); }, 1200);
    });
    ui.go.addEventListener('click', () => { if (run) { stop(); const P = palo(), pat = patOf(P); say(P.name + ' · ' + pat[0], pat[2], ''); } else start(); });
    ui.guia.addEventListener('click', () => { cfg.guia = !cfg.guia; store(); paintCtl(); });
    ui.ej.addEventListener('click', () => { cfg.ej = !cfg.ej; store(); paintCtl(); });
    tempo.appendChild(less); tempo.appendChild(ui.bpm); tempo.appendChild(more);
    ctl.appendChild(ui.go); ctl.appendChild(tempo); ctl.appendChild(ui.guia); ctl.appendChild(ui.ej);
    [ui.palos, ui.pats, ui.compas, ui.verdict, ctl].forEach(x => box.appendChild(x));
    return box;
  }

  // ---------- Canciones ----------
  let sg = null, ownUrl = null;
  function songsClear() { // quita el vídeo o el audio: deja de sonar
    if (!sg) return;
    sg.box.innerHTML = '';
    if (ownUrl) { URL.revokeObjectURL(ownUrl); ownUrl = null; }
    sg.row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', 'false'));
  }
  function songsIdle() {
    songsClear();
    sg.title.textContent = 'Canciones'; sg.sub.textContent = 'Elige una, dale al play y acompáñala con las palmas de abajo.';
    sg.acts.innerHTML = '';
    sg.box.appendChild(h('p', 'songs-note', 'Son vídeos de YouTube: hace falta conexión y puede salir algún anuncio. Aquí no se puntúa: es para tocar a gusto.'));
  }
  function songPick(i) {
    const S = SONGS[i], P = PALOS.find(p => p.id === S.palo);
    songsClear();
    sg.row.children[i].setAttribute('aria-pressed', 'true');
    sg.title.textContent = S.t; sg.sub.textContent = S.a + ' · ' + P.name;
    sg.acts.innerHTML = '';
    const prac = h('button', 'palos-chip small', 'Practicar ' + P.name.toLowerCase()), link = h('a', 'palos-chip small', 'YouTube ↗');
    prac.addEventListener('click', () => { cfg.palo = P.id; setView('palos'); });
    link.href = 'https://www.youtube.com/watch?v=' + S.yt; link.target = '_blank'; link.rel = 'noopener';
    sg.acts.appendChild(prac); sg.acts.appendChild(link);
    if (!standalone) { sg.box.appendChild(h('p', 'songs-note', 'Dentro de Claude no se pueden abrir los vídeos. Abre Tumbao en tu página o instalada en el móvil, o toca «YouTube ↗».')); return; }
    const f = h('iframe', 'songs-video');
    f.src = 'https://www.youtube-nocookie.com/embed/' + S.yt + '?playsinline=1&rel=0&autoplay=1';
    f.title = S.t + ' · ' + S.a;
    f.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
    f.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    sg.box.appendChild(f);
  }
  function songOwn(file) {
    songsClear();
    sg.row.lastChild.setAttribute('aria-pressed', 'true');
    sg.title.textContent = 'Tu audio'; sg.sub.textContent = file ? file.name : 'Cualquier canción que tengas guardada en el móvil.';
    sg.acts.innerHTML = '';
    const pick = h('label', 'palos-chip small', file ? 'Cambiar audio' : 'Elegir audio'), inp = h('input');
    inp.type = 'file'; inp.accept = 'audio/*'; inp.hidden = true;
    inp.addEventListener('change', () => { if (inp.files && inp.files[0]) songOwn(inp.files[0]); });
    pick.appendChild(inp); sg.acts.appendChild(pick);
    if (!file) { sg.box.appendChild(h('p', 'songs-note', 'El audio no sale del móvil ni se guarda: suena mientras tengas esto abierto.')); return; }
    const au = h('audio', 'songs-audio');
    ownUrl = URL.createObjectURL(file);
    au.controls = true; au.src = ownUrl; au.setAttribute('playsinline', '');
    sg.box.appendChild(au);
    au.play().catch(() => { /* si no arranca solo, está el botón */ });
  }
  function songs() {
    const box = h('div', 'palos songs');
    sg = { row: h('div', 'palos-row'), title: h('b'), sub: h('span'), acts: h('div', 'palos-row'), box: h('div', 'songs-box') };
    SONGS.forEach((S, i) => { const b = h('button', 'palos-chip', S.t); b.addEventListener('click', () => songPick(i)); sg.row.appendChild(b); });
    const own = h('button', 'palos-chip', '＋ Tu audio');
    own.addEventListener('click', () => songOwn(null));
    sg.row.appendChild(own);
    const head = h('div', 'songs-head');
    head.appendChild(sg.title); head.appendChild(sg.sub);
    [sg.row, head, sg.acts, sg.box].forEach(x => box.appendChild(x));
    return box;
  }

  function setView(v) {
    cfg.view = v === 'palos' || v === 'songs' ? v : 'libre';
    store(); stop();
    root.classList.toggle('palos-on', cfg.view === 'palos');
    root.classList.toggle('songs-on', cfg.view === 'songs');
    if (sg) songsIdle();
    root.querySelectorAll('.palm-seg button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === cfg.view ? 'true' : 'false'));
    if (cfg.view === 'palos') paintPalo();
  }
  function build() {
    root.innerHTML = '';
    const bar = h('div', 'palm-bar'), home = h('button', 'btn', '‹ Inicio'), seg = h('div', 'palm-seg');
    home.addEventListener('click', () => A.setMode('home'));
    [['libre', 'Libre'], ['palos', 'Palos'], ['songs', 'Canciones']].forEach(v => {
      const b = h('button', '', v[1]);
      b.dataset.v = v[0];
      b.addEventListener('click', () => setView(v[0]));
      seg.appendChild(b);
    });
    bar.appendChild(home); bar.appendChild(seg);
    root.appendChild(half(1)); root.appendChild(trainer()); root.appendChild(songs()); root.appendChild(bar); root.appendChild(half(0));
    setView(cfg.view);
  }
  function init(api, el) {
    A = api; root = el; build();
    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  }
  function enter() { ctx = A.ensureCtx(); A.loadPalmas(); }
  function leave() { stop(); if (sg) songsIdle(); root.querySelectorAll('.palm-wave').forEach(x => x.remove()); }
  const state = () => (run && run.t0 ? { t0: run.t0, d: run.d, N: run.N, hits: Array.from(run.hits), now: ctx.currentTime } : null); // para las pruebas
  window.TumbaoPalmas = { build: '20261221-editpat1', init, enter, leave, state };
})();
