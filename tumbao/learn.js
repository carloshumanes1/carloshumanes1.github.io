// Tumbao · modo aprender: lecciones de armonía y de géneros que se tocan y se escuchan, con el mismo motor de sonido de la app.
(function () {
  'use strict';
  let A = null, root = null, prog = null;
  const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const pick = list => list[Math.floor(Math.random() * list.length)];
  function sanitize(raw) {
    const d = { done: {}, best: 0 };
    if (raw && typeof raw === 'object') {
      if (raw.done && typeof raw.done === 'object') for (const k of Object.keys(raw.done).slice(0, 80)) if (raw.done[k]) d.done[String(k).slice(0, 24)] = 1;
      d.best = Math.round(num(raw.best, 0, 999, 0));
    }
    return d;
  }
  const save = () => { A.state.learn = prog; A.save(); };
  function h(tag, attrs, kids) {
    const el = document.createElement(tag);
    for (const k in attrs || {}) { if (k === 'html') el.innerHTML = attrs[k]; else if (k === 'text') el.textContent = attrs[k]; else el.setAttribute(k, attrs[k]); }
    for (const c of kids || []) if (c) el.appendChild(c);
    return el;
  }

  // ---------- Sonido: secuencias sueltas y bucles de ejemplo ----------
  let seqJob = 0, seqTimers = [], loopJob = null, liveBtn = null;
  function stopAll() {
    seqJob++; seqTimers.forEach(clearTimeout); seqTimers = [];
    if (loopJob) { clearInterval(loopJob.timer); loopJob = null; }
    if (A && A.hush) A.hush();
    if (liveBtn) { liveBtn.classList.remove('on'); liveBtn = null; }
    root.querySelectorAll('.now').forEach(x => x.classList.remove('now'));
    root.querySelectorAll('.lit').forEach(x => x.classList.remove('lit'));
  }
  // items: [{ m: [midis], at, dur, b: nota de bajo, inst }]
  function playSeq(items, hooks) {
    const job = ++seqJob;
    A.whenRunning(() => {
      if (job !== seqJob) return;
      const t0 = A.ctx.currentTime + 0.07;
      let end = 0;
      for (const it of items) {
        for (const m of it.m) A.note(it.inst || 'piano', m, t0 + it.at, it.dur, it.gain);
        if (it.b) A.bassNote(it.b, t0 + it.at, it.dur, 'upright');
        if (hooks && hooks.on) seqTimers.push(setTimeout(() => { if (job === seqJob) hooks.on(it); }, it.at * 1000 + 70));
        end = Math.max(end, it.at + it.dur);
      }
      seqTimers.push(setTimeout(() => { if (job !== seqJob) return; if (hooks && hooks.end) hooks.end(); if (liveBtn) { liveBtn.classList.remove('on'); liveBtn = null; } }, end * 1000 + 200));
    });
  }
  // spec: { bpm, swing, kit, drums: {slot: [pasos]}, active: Set, layers: {d,c,b,m}, chords: {degs, alts, key, mode, color, inst, cpat}, bass: {r,f,o,sound}, mel: {pat, inst}, once, onStep }
  function playLoop(spec) {
    A.whenRunning(() => {
      const ctx = A.ctx, job = { spec, n: 0, t: ctx.currentTime + 0.1, timer: 0, rows: {} };
      for (const s in spec.drums || {}) job.rows[s] = A.row16(spec.drums[s]);
      const C = spec.chords;
      if (spec.kit) A.loadKit(spec.kit);
      if (C) A.loadInst(C.inst);
      if (spec.bass) { A.loadBass(spec.bass.sound); job.bass = { r: A.row16(spec.bass.r), f: A.row16(spec.bass.f), o: A.row16(spec.bass.o) }; }
      if (spec.mel && C) { A.loadInst(spec.mel.inst); job.mel = { key: C.key, mode: C.mode, oct: 1, inst: spec.mel.inst, pat: A.melPat(A.MEL_PATS.find(p => p.id === spec.mel.pat) || A.MEL_PATS[0]) }; }
      loopJob = job;
      const L = spec.layers || { d: true, c: true, b: true, m: true }, bars = C ? C.degs.length : 1;
      const tick = () => {
        if (loopJob !== job) return;
        const sd = 60 / spec.bpm / 4;
        if (job.t < ctx.currentTime - 0.05) job.t = ctx.currentTime + 0.03;
        while (job.t < ctx.currentTime + 0.12) {
          if (spec.once && job.n >= bars * 16 * spec.once) { clearInterval(job.timer); loopJob = null; seqTimers.push(setTimeout(() => { if (liveBtn) { liveBtn.classList.remove('on'); liveBtn = null; } root.querySelectorAll('.now').forEach(x => x.classList.remove('now')); }, 300)); return; }
          const st = job.n % 16, bar = Math.floor(job.n / 16) % bars, t = job.t + (st % 2 ? sd * (spec.swing || 0) : 0);
          if (L.d) for (const s in job.rows) if (job.rows[s][st] && (!spec.active || spec.active.has(s))) A.playDrum(s, t, spec.kit, true);
          if (C) {
            const alt = C.alts && C.alts[bar], cfg = { key: C.key, mode: alt ? (C.mode === 'maj' ? 'min' : 'maj') : C.mode, color: C.color, inst: C.inst, cpat: C.cpat };
            if (L.c) A.chordStep(cfg, C.degs[bar], st, t, sd);
            if (L.b && job.bass) A.bassStep({ key: cfg.key, mode: cfg.mode, color: 0, bass: job.bass, bassSound: spec.bass.sound }, C.degs[bar], st, t, sd);
            if (L.m && job.mel) A.melStep(job.mel, st, t, sd);
          }
          if (spec.onStep) seqTimers.push(setTimeout(() => { if (loopJob === job) spec.onStep(st, bar); }, Math.max(0, (t - ctx.currentTime) * 1000)));
          if (seqTimers.length > 400) seqTimers.splice(0, 200);
          job.t += sd; job.n++;
        }
      };
      job.timer = setInterval(tick, 25);
      tick();
    });
  }
  // Botón de escuchar: otra pulsación lo para
  function listenBtn(label, start, cls) {
    const b = h('button', { class: 'l-btn play' + (cls ? ' ' + cls : ''), text: '▶ ' + label });
    b.addEventListener('click', () => {
      const mine = liveBtn === b;
      stopAll();
      if (mine) return;
      liveBtn = b; b.classList.add('on');
      start();
    });
    return b;
  }

  // ---------- Teoría: notas de escalas y acordes ----------
  const flip = m => (m === 'maj' ? 'min' : 'maj');
  const scaleNote = (base, mode, i) => base + A.SCALES[mode][((i % 7) + 7) % 7] + 12 * Math.floor(i / 7);
  function degChord(deg, key, mode, n, alt) { // las notas de un grado, apiladas por terceras
    const md = alt ? flip(mode) : mode, base = 60 + key - (key > 4 ? 12 : 0);
    let ms = [0, 2, 4, 6, 8].slice(0, n || 3).map(k => scaleNote(base, md, deg + k));
    if (ms[0] >= base + 9) ms = ms.map(m => m - 12);
    return ms;
  }
  const arp = (ms, step, dur) => ms.map((m, i) => ({ m: [m], at: i * (step || 0.3), dur: dur || 0.55 }));
  const chordsSeq = (list, each, bass) => list.map((ms, i) => ({ m: ms, at: i * (each || 1.1), dur: (each || 1.1) * 0.95, b: bass ? 36 + (ms[0] % 12) : null, i }));
  const progSeq = (degs, o) => chordsSeq(degs.map((d, i) => degChord(d, o.key || 0, o.mode || 'maj', o.n, o.alts && o.alts[i])), o.each, o.bass).map((it, i) => Object.assign(it, { deg: o.alts && o.alts[i] ? -1 : degs[i] }));

  // ---------- Piezas: teclado, pads de acordes, rejilla ----------
  const WH = [0, 2, 4, 5, 7, 9, 11], LET = ['C', 'D', 'E', 'F', 'G', 'A', 'B'], SOL = ['Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'];
  function keyboard(o) { // o: { from, whites, on: [midis], tap(midi) }
    const el = h('div', { class: 'kb' + (o.whites > 8 ? ' small' : ''), role: 'group', 'aria-label': 'Teclado' }), keys = new Map(), ws = [];
    for (let m = o.from; ws.length < o.whites; m++) if (WH.includes(m % 12)) ws.push(m);
    const pct = 100 / o.whites;
    ws.forEach((m, i) => {
      const li = WH.indexOf(m % 12), k = h('button', { class: 'w', 'data-m': m, 'aria-label': SOL[li], html: LET[li] + (o.whites <= 8 ? '<small>' + SOL[li] + '</small>' : '') });
      el.appendChild(k); keys.set(m, k);
      if (i < ws.length - 1 && ws[i + 1] - m === 2) {
        const b = h('button', { class: 'k', 'data-m': m + 1, 'aria-label': SOL[li] + ' sostenido', text: o.whites <= 8 ? LET[li] + '#' : '' });
        b.style.left = ((i + 1) * pct - pct * 0.3) + '%'; b.style.width = (pct * 0.6) + '%';
        el.appendChild(b); keys.set(m + 1, b);
      }
    });
    el.light = (list, color) => { keys.forEach(k => { k.classList.remove('on'); k.style.removeProperty('--c'); }); (list || []).forEach(m => { const k = keys.get(m); if (k) { k.classList.add('on'); if (color) k.style.setProperty('--c', color); } }); };
    el.flash = (m, ms) => { const k = keys.get(m); if (!k) return; k.classList.add('hit'); setTimeout(() => k.classList.remove('hit'), ms || 220); };
    el.light(o.on);
    el.addEventListener('pointerdown', e => {
      const k = e.target.closest('[data-m]');
      if (!k) return;
      e.preventDefault();
      const m = +k.dataset.m;
      A.whenRunning(() => A.note('piano', m, A.ctx.currentTime, 0.9));
      el.flash(m);
      if (o.tap) o.tap(m);
    });
    return el;
  }
  function chordPads(o) { // o: { key, mode, color, inst, alt, tap(deg) }
    const cfg = { key: o.key, mode: o.alt ? flip(o.mode) : o.mode, color: o.color || 0, inst: o.inst || 'piano' }, el = h('div', { class: 'l-pads' }), pads = [];
    for (let d = 0; d < 7; d++) {
      const info = A.chordInfo(d, cfg), b = h('button', { class: 'pad chord', 'data-d': d, 'aria-label': 'Acorde ' + info.name, html: '<b></b><small></small>' });
      b.style.setProperty('--c', A.DEG_COLOR[d]); b.firstChild.textContent = info.name; b.lastChild.textContent = info.roman;
      el.appendChild(b); pads.push(b);
    }
    el.lit = d => pads.forEach((b, i) => b.classList.toggle('lit', i === d));
    el.want = d => pads.forEach((b, i) => b.classList.toggle('want', i === d));
    el.addEventListener('pointerdown', e => {
      const b = e.target.closest('.pad');
      if (!b) return;
      e.preventDefault();
      const d = +b.dataset.d;
      A.whenRunning(() => A.playVoicing(A.voicing(d, cfg), A.ctx.currentTime, 1.5, cfg.inst));
      b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 180);
      if (o.tap) o.tap(d);
    });
    return el;
  }
  const ROW_ORDER = ['kick', 'snare', 'clap', 'hatc', 'hato', 'p1', 'p2', 'p3'];
  function rhythmGrid(drums, kit, toggle) { // rejilla de 16 pasos; con toggle, tocar el nombre quita o pone la fila
    const el = h('div', { class: 'gr' }), cols = [];
    el.active = new Set(Object.keys(drums));
    el.appendChild(h('span')); el.appendChild(h('div', { class: 'beats', html: '<span>1</span><span>2</span><span>3</span><span>4</span>' }));
    for (const s of ROW_ORDER) {
      if (!drums[s]) continue;
      const name = A.KITS[kit].slots[s], lab = h(toggle ? 'button' : 'div', { class: 'gl', html: '<i></i>' }), cells = h('div', { class: 'cells' });
      lab.appendChild(document.createTextNode(s === 'hatc' ? 'Hat cerr.' : s === 'hato' ? 'Hat abie.' : name[0].length > 9 ? name[0].slice(0, 8) + '.' : name[0]));
      lab.style.setProperty('--c', A.SLOT_COLOR[s]); cells.style.setProperty('--c', A.SLOT_COLOR[s]);
      if (toggle) { lab.setAttribute('aria-pressed', 'true'); lab.addEventListener('click', () => { const on = !el.active.has(s); if (on) el.active.add(s); else el.active.delete(s); lab.setAttribute('aria-pressed', on ? 'true' : 'false'); cells.classList.toggle('off', !on); }); }
      for (let i = 0; i < 16; i++) { const c = h('i', { class: (drums[s].includes(i) ? 'x' : i % 4 === 0 ? 'b' : '') }); cells.appendChild(c); (cols[i] = cols[i] || []).push(c); }
      el.appendChild(lab); el.appendChild(cells);
    }
    el.now = st => cols.forEach((col, i) => col.forEach(c => c.classList.toggle('now', i === st)));
    return el;
  }

  // ---------- Preguntas de oído (aleatorias) ----------
  const GEN = {
    majmin() {
      const r = 55 + Math.floor(Math.random() * 10), maj = Math.random() < 0.5, ms = [r, r + (maj ? 4 : 3), r + 7];
      return { q: '¿Este acorde es mayor o menor?', opts: ['Mayor', 'Menor'], ok: maj ? 0 : 1, why: maj ? 'Mayor: la nota del medio está a 4 semitonos de la raíz. Suena abierto.' : 'Menor: la nota del medio está a 3 semitonos de la raíz. Suena más oscuro.',
        play: () => playSeq(arp(ms, 0.32, 0.5).concat([{ m: ms, at: 1.15, dur: 1.5 }])) };
    },
    scale() {
      const key = pick([0, 2, 5, 7, 9]), mode = pick(['maj', 'min']), ms = [0, 1, 2, 3, 4, 5, 6, 7].map(i => scaleNote(60 + key - (key > 4 ? 12 : 0), mode, i));
      return { q: '¿Esta escala es mayor o menor?', opts: ['Mayor', 'Menor'], ok: mode === 'maj' ? 0 : 1, why: mode === 'maj' ? 'Mayor: la tercera nota queda alta y luminosa.' : 'Menor: la tercera nota queda un semitono más baja, y el color se oscurece.', play: () => playSeq(arp(ms, 0.28, 0.45)) };
    },
    home() {
      const key = pick([0, 2, 5, 7]), end = Math.random() < 0.5, degs = end ? pick([[0, 3, 4, 0], [0, 5, 4, 0], [5, 3, 4, 0]]) : pick([[0, 3, 0, 4], [0, 5, 3, 4], [3, 0, 1, 4]]);
      return { q: '¿La frase acaba en casa o se queda colgada?', opts: ['Acaba en casa', 'Se queda colgada'], ok: end ? 0 : 1, why: end ? 'Termina en el I, la tónica: reposo.' : 'Termina en el V, el dominante: pide seguir.', play: () => playSeq(progSeq(degs, { key, mode: 'maj', each: 0.95, bass: true })) };
    },
    degree() {
      const key = pick([0, 5, 7]), opts = [[3, 'IV'], [4, 'V'], [5, 'vi']], k = Math.floor(Math.random() * 3), names = { 3: 'salida, abierto', 4: 'tensión, pide volver', 5: 'menor, melancólico' };
      return { q: 'Suena el I (casa) y luego otro acorde. ¿Cuál es el segundo?', opts: opts.map(o => o[1]), ok: k, why: 'Era el ' + opts[k][1] + ': ' + names[opts[k][0]] + '.',
        play: () => playSeq(progSeq([0, opts[k][0]], { key, mode: 'maj', each: 1.3, bass: true })) };
    },
    seventh() {
      const r = 55 + Math.floor(Math.random() * 8), sev = Math.random() < 0.5, min = Math.random() < 0.5, ms = [r, r + (min ? 3 : 4), r + 7].concat(sev ? [r + (min ? 10 : 11)] : []);
      return { q: '¿Tríada o acorde de séptima?', opts: ['Tríada (3 notas)', 'Séptima (4 notas)'], ok: sev ? 1 : 0, why: sev ? 'Séptima: hay una cuarta nota arriba que le da un color más rico y borroso.' : 'Tríada: tres notas, sonido limpio y directo.', play: () => playSeq([{ m: ms, at: 0, dur: 1.7 }, { m: ms, at: 1.9, dur: 1.7 }]) };
    },
    genre() {
      const pool = ['boombap', 'trap', 'house', 'dembow', 'funk', 'cumbia', 'salsa', 'lofi'], id = pick(pool), P = A.PRESETS.find(p => p.id === id);
      const names = { dembow: 'Reguetón (dembow)', salsa: 'Salsa (clave)' }, label = p => names[p.id] || p.name;
      const others = pool.filter(x => x !== id).sort(() => Math.random() - 0.5).slice(0, 3).map(x => A.PRESETS.find(p => p.id === x)), opts = others.concat([P]).sort(() => Math.random() - 0.5);
      return { q: '¿Qué ritmo es?', opts: opts.map(label), ok: opts.indexOf(P), why: 'Era ' + label(P) + ', a ' + P.bpm + ' bpm.', play: () => playLoop({ bpm: P.bpm, swing: A.SWING[P.swing].amount, kit: P.kit, drums: P.steps, once: 2 }) };
    },
  };

  // ---------- Lecciones de armonía ----------
  const CMAJ = [60, 62, 64, 65, 67, 69, 71, 72], C = { key: 0, mode: 'maj' }, AM = { key: 9, mode: 'min' };
  const lib = (name, desc, degs, o) => ({ name, desc, degs, o });
  const HARMONY = [
    { id: 'notas', title: 'Las notas y el teclado', sub: 'Solo hay 12, y se repiten', steps: [
      { h: 'Solo hay 12 notas', t: 'Toda la música que conoces sale de <b>12 notas</b> que se repiten cada vez más agudas. En un teclado son 7 teclas blancas y 5 negras, y vuelta a empezar. Tócalas.',
        kb: { from: 60, whites: 8 }, app: 'En Tumbao las notas van con letras: <b>C</b> es Do, <b>D</b> Re, <b>E</b> Mi, <b>F</b> Fa, <b>G</b> Sol, <b>A</b> La y <b>B</b> Si.' },
      { h: 'Semitono y tono', t: 'De una tecla a la de al lado (contando las negras) hay un <em>semitono</em>: el paso más pequeño. Dos semitonos son un <em>tono</em>. Las negras se nombran por su vecina: la que está entre C y D es <b>C#</b> (Do sostenido) o <b>D♭</b> (Re bemol). Es la misma tecla.',
        kb: { from: 60, whites: 8 }, listen: [['De semitono en semitono', () => arp([60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72], 0.22, 0.35), 'kb'], ['De tono en tono', () => arp([60, 62, 64, 66, 68, 70, 72], 0.3, 0.45), 'kb']] },
      { h: 'La octava', t: 'Doce pasos más arriba llegas a la misma nota, más aguda: eso es una <em>octava</em>. Suenan tan parecidas que llevan el mismo nombre.',
        kb: { from: 60, whites: 8, on: [60, 72] }, listen: [['C grave, C agudo y juntos', () => [{ m: [60], at: 0, dur: 0.7 }, { m: [72], at: 0.8, dur: 0.7 }, { m: [60, 72], at: 1.7, dur: 1.3 }], 'kb']],
        task: { kind: 'seq', text: 'Toca un C y luego el C de una octava más arriba.', seq: [60, 72] } },
      { quiz: { q: '¿Qué letra es la nota La?', opts: ['A', 'E', 'G', 'C'], ok: 0, why: 'A es La. Por eso «A menor» en la app es La menor.' } },
    ] },
    { id: 'escala', title: 'La escala: tu paleta', sub: 'Las 7 notas que suenan bien juntas', steps: [
      { h: 'Siete de doce', t: 'Una canción no usa las 12 notas: escoge 7, y a eso se le llama <em>escala</em>. La más conocida es la <b>escala mayor</b>. Empezando en C son justo las teclas blancas.',
        kb: { from: 60, whites: 8, on: CMAJ }, listen: [['Escala de C mayor', () => arp(CMAJ, 0.3, 0.5), 'kb']] },
      { h: 'La receta', t: 'Lo que la hace sonar «mayor» son las distancias entre notas: <b>tono, tono, semitono, tono, tono, tono, semitono</b>. Con esa receta puedes empezar en cualquier nota. Desde G sale G mayor, que necesita una negra: el F#.',
        kb: { from: 60, whites: 15, on: [67, 69, 71, 72, 74, 76, 78, 79] }, listen: [['Escala de G mayor', () => arp([67, 69, 71, 72, 74, 76, 78, 79], 0.3, 0.5), 'kb']] },
      { h: 'La escala menor', t: 'Con las mismas teclas blancas, pero empezando en <b>A</b>, sale la <b>escala menor</b>: tono, semitono, tono, tono, semitono, tono, tono. Suena más oscura. C mayor y A menor comparten todas sus notas: son tonos <em>relativos</em>.',
        kb: { from: 57, whites: 8, on: [57, 59, 60, 62, 64, 65, 67, 69] }, listen: [['A menor', () => arp([57, 59, 60, 62, 64, 65, 67, 69], 0.3, 0.5), 'kb'], ['C mayor', () => arp(CMAJ, 0.3, 0.5)]] },
      { h: 'A oído', quiz: { gen: 'scale' } },
      { h: 'Ahora tú', t: 'Las escalas se aprenden con los dedos.', kb: { from: 60, whites: 8 }, task: { kind: 'seq', text: 'Toca la escala de C mayor subiendo: C D E F G A B C.', seq: CMAJ },
        app: 'En Tumbao el <b>Tono</b> es justo esto: eliges la nota de casa y si es mayor o menor, y los pads, el bajo y la melodía usan solo esas 7 notas. Por eso nada desentona.' },
    ] },
    { id: 'triadas', title: 'Acordes: tres notas a la vez', sub: 'Mayor y menor, y por qué', steps: [
      { h: 'La tríada', t: 'Un <em>acorde</em> son varias notas sonando juntas. El más básico es la <b>tríada</b>: se hace saltándose una nota de la escala cada vez. La 1ª, la 3ª y la 5ª. Desde C: <b>C – E – G</b>.',
        kb: { from: 60, whites: 8, on: [60, 64, 67] }, listen: [['Nota a nota', () => arp([60, 64, 67], 0.4, 0.7), 'kb'], ['Las tres juntas', () => [{ m: [60, 64, 67], at: 0, dur: 1.6 }]]] },
      { h: 'Manda la tercera', t: 'La nota del medio decide el carácter. A 4 semitonos de la raíz, el acorde es <b>mayor</b>: abierto, luminoso. Si la bajas un semitono (a 3), es <b>menor</b>: íntimo, triste. C–E–G es C mayor y se escribe <b>C</b>; C–E♭–G es C menor: <b>Cm</b>.',
        kb: { from: 60, whites: 8, on: [60, 64, 67] }, listen: [['C mayor', () => [{ m: [60, 64, 67], at: 0, dur: 1.5 }], [60, 64, 67]], ['C menor', () => [{ m: [60, 63, 67], at: 0, dur: 1.5 }], [60, 63, 67]]] },
      { h: 'Constrúyelo', t: 'La misma receta desde cualquier nota de la escala: raíz, una sí y una no.', kb: { from: 57, whites: 8 }, task: { kind: 'set', text: 'Construye A menor: toca A, C y E.', set: [57, 60, 64] } },
      { h: 'A oído', quiz: { gen: 'majmin' }, app: 'En los pads de la app, <b>C</b> a secas es un acorde mayor y <b>Cm</b> uno menor.' },
    ] },
    { id: 'grados', title: 'Los siete acordes del tono', sub: 'Números romanos: I, ii, iii, IV, V, vi', steps: [
      { h: 'Un acorde por nota', t: 'Si haces una tríada sobre cada nota de la escala, usando solo notas de la escala, salen <b>siete acordes</b>. En C mayor: C, Dm, Em, F, G, Am y B°. Son la familia: todos suenan bien entre sí. Tócalos.', pads: C },
      { h: 'Números romanos', t: 'Se numeran <b>I ii iii IV V vi vii°</b>. En mayúscula los mayores (I, IV, V) y en minúscula los menores (ii, iii, vi); el vii° es disminuido, tenso y poco usado. Lo bueno de los números es que valen en cualquier tono: I–V–vi–IV en C es C–G–Am–F, y en G es G–D–Em–C. La misma canción, a otra altura.',
        listen: [['I–V–vi–IV en C', () => progSeq([0, 4, 5, 3], { key: 0, bass: true })], ['Lo mismo en G', () => progSeq([0, 4, 5, 3], { key: 7, bass: true })]] },
      { quiz: { q: 'En C mayor, ¿qué acorde es el vi?', opts: ['Am', 'F', 'Em', 'G'], ok: 0, why: 'Cuenta desde C: C (I), D (ii), E (iii), F (IV), G (V), A (vi). Y el vi es menor: Am.' } },
      { quiz: { q: '¿Qué tres grados son mayores en un tono mayor?', opts: ['I, IV y V', 'ii, iii y vi', 'I, iii y V', 'IV, V y vii°'], ok: 0, why: 'I, IV y V son los tres mayores. Con solo esos tres se han escrito miles de canciones.' } },
      { h: 'Ahora tú', pads: C, task: { kind: 'pads', text: 'Toca I – IV – V – I.', seq: [0, 3, 4, 0] }, app: 'En Tumbao cada pad lleva debajo su número romano, y la rueda de Acordes es una fila de cuatro grados.' },
    ] },
    { id: 'funciones', title: 'Casa, salida y tensión', sub: 'Qué papel hace cada acorde', steps: [
      { h: 'Tres papeles', t: 'Cada acorde tiene un papel. El <b>I</b> es <em>casa</em> (tónica): reposo. El <b>IV</b> es <em>salida</em> (subdominante): te alejas. El <b>V</b> es <em>tensión</em> (dominante): pide volver a casa.',
        pads: C, listen: [['Casa → salida → tensión → casa', () => progSeq([0, 3, 4, 0], { key: 0, bass: true }), 'pads']] },
      { h: 'La resolución V → I', t: 'Escucha la misma frase con y sin final. Parar en el V la deja colgada, como una pregunta. Llegar al I la cierra. Ese tirón del V hacia el I es el motor de casi toda la música.',
        listen: [['Colgada: I–IV–V…', () => progSeq([0, 3, 4], { key: 0, bass: true })], ['Resuelta: I–IV–V–I', () => progSeq([0, 3, 4, 0], { key: 0, bass: true })]] },
      { h: 'Los suplentes', t: 'Los demás acordes hacen de suplentes porque comparten notas con los titulares: <b>vi</b> y <b>iii</b> suenan a casa, pero más melancólica; <b>ii</b> hace de salida, como el IV; <b>vii°</b>, de tensión. Cambiar un acorde por su suplente da variedad sin romper nada.',
        listen: [['Titulares: I–IV–V–I', () => progSeq([0, 3, 4, 0], { key: 0, bass: true })], ['Suplentes: vi–ii–V–I', () => progSeq([5, 1, 4, 0], { key: 0, bass: true })]] },
      { h: 'A oído', quiz: { gen: 'home' } },
      { h: 'Ahora tú', pads: C, task: { kind: 'pads', text: 'Sal de casa, tensa y vuelve: I – vi – IV – V – I.', seq: [0, 5, 3, 4, 0] }, app: 'Truco para tus temas: acaba el <b>estribillo en el I</b> para que descanse, y el verso o el puente <b>en el V</b> para que pida seguir.' },
    ] },
    { id: 'progres', title: 'Progresiones que siempre funcionan', sub: 'Las de miles de canciones', steps: [
      { h: 'El orden de los acordes', t: 'Una <em>progresión</em> es el orden en que suenan los acordes, y suele repetirse cada cuatro compases. Estas han hecho miles de canciones. Escúchalas y llévate a la rueda la que te guste.',
        lib: [lib('I – V – vi – IV', 'La de los cuatro acordes: pop de estadio.', [0, 4, 5, 3], C), lib('vi – IV – I – V', 'La misma, empezando en el menor: épica y emotiva.', [5, 3, 0, 4], C),
          lib('I – vi – IV – V', 'Años 50: baladas y doo-wop.', [0, 5, 3, 4], C), lib('ii – V – I', 'Jazz, soul y bossa: salida, tensión y casa.', [1, 4, 0, 0], C),
          lib('i – VI – III – VII', 'En menor: reguetón, trap melódico, EDM.', [0, 5, 2, 6], AM)] },
      { h: 'Por qué funcionan', t: 'Todas mezclan casa (I, vi), salida (IV, ii) y tensión (V). Y fíjate: <b>vi–IV–I–V en C mayor es lo mismo que i–VI–III–VII en A menor</b>: Am–F–C–G. Los mismos acordes; solo cambia a cuál llamas casa.',
        listen: [['Am – F – C – G', () => progSeq([0, 5, 2, 6], { key: 9, mode: 'min', bass: true })]] },
      { h: 'A oído', quiz: { gen: 'degree' } },
      { h: 'Ahora tú', pads: C, task: { kind: 'pads', text: 'Toca la de los cuatro acordes: I – V – vi – IV.', seq: [0, 4, 5, 3] }, app: 'En Acordes, toca un compás de la rueda y luego un pad para cambiarlo. Cada patrón numerado puede llevar su progresión: una para el verso y otra para el estribillo.' },
    ] },
    { id: 'menor', title: 'El tono menor', sub: 'El dominante mayor y la cadencia andaluza', steps: [
      { h: 'Otra casa', t: 'En menor, los siete acordes son los del relativo mayor, pero la casa es otra. En A menor: <b>Am (i), B° (ii°), C (III), Dm (iv), Em (v), F (VI) y G (VII)</b>.', pads: AM, listen: [['i – iv – v – i', () => progSeq([0, 3, 4, 0], { key: 9, mode: 'min', bass: true }), 'pads']] },
      { h: 'El dominante mayor', t: 'El <b>v</b> menor (Em) tira poco hacia casa. Por eso en menor es muy común cambiarlo por el <b>V mayor</b> (E): tiene un G#, que está a un semitono de A y empuja con fuerza.',
        listen: [['Flojo: Em → Am', () => progSeq([4, 0], { key: 9, mode: 'min', each: 1.3, bass: true })], ['Con tirón: E → Am', () => progSeq([4, 0], { key: 9, mode: 'min', each: 1.3, bass: true, alts: [true, false] })]] },
      { h: 'La cadencia andaluza', t: 'Bajar de casa al dominante escalón a escalón: <b>i – VII – VI – V</b> (Am–G–F–E). Es flamenco, pero también rock, pop latino y reguetón.',
        listen: [['Am – G – F – E', () => progSeq([0, 6, 5, 4], { key: 9, mode: 'min', bass: true, alts: [false, false, false, true] })]],
        go: [['Llevarla a la rueda', () => A.openWheel([0, 6, 5, 4], 'min', 9)]], app: 'En la rueda el último acorde queda como v menor. Para ponerlo mayor, usa los pads <b>Prestados</b> de Directo o mantén pulsado ese compás en Hacer tema.' },
      { quiz: { q: 'En A menor, ¿qué acorde da más tensión para volver a Am?', opts: ['E (V mayor)', 'Em (v menor)', 'C (III)', 'F (VI)'], ok: 0, why: 'El E mayor: su G# está a un semitono de A y resuelve con fuerza.' } },
      { h: 'Ahora tú', pads: AM, task: { kind: 'pads', text: 'Toca i – VI – III – VII.', seq: [0, 5, 2, 6] } },
    ] },
    { id: 'septimas', title: 'Séptimas y novenas', sub: 'El color de los acordes', steps: [
      { h: 'Una nota más', t: 'Si a la tríada le pones otra tercera encima (1-3-5-<b>7</b>) sale un acorde de <em>séptima</em>: mismo papel, más color. En C mayor: <b>Cmaj7</b> y <b>Fmaj7</b> suenan soñadores; <b>Dm7, Em7 y Am7</b>, suaves; y <b>G7</b>, el dominante, es el más tenso.',
        kb: { from: 60, whites: 15, on: [60, 64, 67, 71] }, listen: [['C y luego Cmaj7', () => [{ m: [60, 64, 67], at: 0, dur: 1.3 }, { m: [60, 64, 67, 71], at: 1.5, dur: 1.6 }], [60, 64, 67, 71]], ['G y luego G7', () => [{ m: [55, 59, 62], at: 0, dur: 1.3 }, { m: [55, 59, 62, 65], at: 1.5, dur: 1.6 }]]] },
      { h: 'Novenas', t: 'Otra tercera más (la <b>9</b>) y el acorde se abre todavía más: neo-soul, lo-fi, R&amp;B. Cuantas más notas, más rico y borroso; con menos, más directo.',
        listen: [['ii–V–I en tríadas', () => progSeq([1, 4, 0], { key: 0, bass: true })], ['Con séptimas', () => progSeq([1, 4, 0], { key: 0, bass: true, n: 4 })], ['Con novenas', () => progSeq([1, 4, 0], { key: 0, bass: true, n: 5 })]] },
      { h: 'Pruébalos', t: 'Los siete del tono, con séptima.', pads: { key: 0, mode: 'maj', color: 1 } },
      { h: 'A oído', quiz: { gen: 'seventh' }, app: 'En Acordes, el botón <b>Color</b> cambia entre Tríadas, Séptimas y Novenas. Pop y reguetón suelen ir en tríadas; boom bap, lo-fi y house, con séptimas o novenas.' },
    ] },
    { id: 'prestados', title: 'Acordes prestados', sub: 'Sorprender sin salir de casa', steps: [
      { h: 'El tono paralelo', t: 'C mayor y C menor tienen la misma casa: son <em>paralelos</em>. Puedes <b>tomar prestado</b> un acorde del otro durante un momento. Sorprende, y no pierdes la casa. El más famoso: el IV se vuelve menor.',
        listen: [['I – IV – iv – I (C F Fm C)', () => progSeq([0, 3, 3, 0], { key: 0, bass: true, alts: [false, false, true, false] })]] },
      { h: 'Los más usados en mayor', t: 'Del menor vienen el <b>iv</b> (Fm), el <b>♭VI</b> (A♭) y el <b>♭VII</b> (B♭). El ♭VI–♭VII–I suena a final de película o de videojuego.',
        listen: [['I – ♭VI – ♭VII – I', () => progSeq([0, 5, 6, 0], { key: 0, bass: true, alts: [false, true, true, false] })], ['I – ♭VII – IV – I', () => progSeq([0, 6, 3, 0], { key: 0, bass: true, alts: [false, true, false, false] })]] },
      { h: 'Y en menor', t: 'Del mayor paralelo vienen el <b>V mayor</b> (ya lo viste) y el <b>IV mayor</b>, que aclara el color: Am–D en vez de Am–Dm.',
        listen: [['Con iv menor: Am – Dm', () => progSeq([0, 3, 0, 3], { key: 9, mode: 'min', bass: true, each: 0.95 })], ['Con IV mayor: Am – D', () => progSeq([0, 3, 0, 3], { key: 9, mode: 'min', bass: true, each: 0.95, alts: [false, true, false, true] })]] },
      { quiz: { q: 'En C mayor suena un Fm. ¿Qué es?', opts: ['Un prestado del menor (iv)', 'El IV de siempre', 'El dominante', 'Un acorde de otro tono cualquiera'], ok: 0, why: 'El IV de C mayor es F. Fm es el iv de C menor: prestado del tono paralelo.' } },
      { h: 'Pruébalos', t: 'Arriba, los acordes de C mayor. Abajo, los prestados de C menor. Mezcla.', pads: C, pads2: { key: 0, mode: 'maj', alt: true },
        app: 'En Directo, «Toco con: Todos» te da las dos filas: <b>Acordes del tono</b> y <b>Prestados</b>. En Hacer tema, mantén pulsado un compás de acordes para cambiarlo por uno prestado solo ahí.' },
    ] },
    { id: 'bajo', title: 'El bajo', sub: 'La nota que decide el acorde', steps: [
      { h: 'La raíz', t: 'El bajo toca la nota más grave, y casi siempre es la <b>raíz</b> del acorde. Es lo que le dice al oído qué acorde suena.',
        listen: [['Acordes solos', () => progSeq([0, 4, 5, 3], { key: 0 })], ['Con el bajo en la raíz', () => progSeq([0, 4, 5, 3], { key: 0, bass: true })]] },
      { h: 'El bajo manda', t: 'Las mismas tres notas arriba (C–E–G) y cambia solo el bajo: con C debajo es <b>C</b>; con A debajo se convierte en <b>Am7</b>. Por eso bajo y acordes tienen que ir de acuerdo.',
        listen: [['C–E–G con bajo en C', () => [{ m: [60, 64, 67], at: 0, dur: 1.8, b: 36 }]], ['C–E–G con bajo en A', () => [{ m: [60, 64, 67], at: 0, dur: 1.8, b: 33 }]]] },
      { h: 'Raíz, quinta y octava', t: 'Para que el bajo se mueva sin estropear nada tiene dos notas seguras: la <b>quinta</b> y la <b>octava</b>. Raíz–octava empuja (disco, house); raíz–quinta camina (cumbia, salsa, country).',
        listen: [['Solo raíz', () => bassLine([0, 0, 0, 0])], ['Raíz y octava', () => bassLine([0, 12, 0, 12])], ['Raíz, quinta y octava', () => bassLine([0, 7, 12, 7])]] },
      { h: 'Con el bombo', t: 'El bajo y el <b>bombo</b> son pareja: cuando golpean juntos, la base pesa. En trap, el 808 hace directamente de los dos.' },
      { quiz: { q: '¿Qué nota toca casi siempre el bajo?', opts: ['La raíz del acorde', 'La nota más aguda', 'Cualquiera de la escala', 'La séptima'], ok: 0, why: 'La raíz. Es la que define el acorde; quinta y octava son sus dos comodines.' },
        app: 'En la pestaña Bajo hay tres filas: <b>Raíz, 5ª y Octava</b>. Pintas el ritmo y el bajo sigue solo a los acordes. Prueba el patrón «Con el bombo».' },
    ] },
    { id: 'melodia', title: 'Melodía', sub: 'Notas del acorde, de paso y pentatónica', steps: [
      { h: 'Estables y de paso', t: 'Una melodía es una nota detrás de otra: lo que cantas. Las <b>notas del acorde</b> que suena son estables: puedes pararte en ellas. Las demás notas de la escala son <em>de paso</em>: dan movimiento, pero piden seguir.',
        listen: [['Solo notas del acorde', () => [{ m: [48, 55, 60], at: 0, dur: 3.2, gain: 0.5 }].concat(arp([72, 76, 79, 76, 72], 0.55, 0.6))], ['Con notas de paso', () => [{ m: [48, 55, 60], at: 0, dur: 3.6, gain: 0.5 }].concat(arp([72, 74, 76, 77, 79, 77, 76, 74, 72], 0.36, 0.42))]] },
      { h: 'La pentatónica', t: 'Quítale a la escala sus dos notas más tensas y quedan cinco que <b>no fallan sobre ningún acorde del tono</b>. En A menor: <b>A C D E G</b>. Es la escala del blues, del rock y de medio mundo.',
        kb: { from: 57, whites: 8, on: [57, 60, 62, 64, 67, 69] }, listen: [['Pentatónica de A menor', () => arp([57, 60, 62, 64, 67, 69], 0.3, 0.5), 'kb']] },
      { h: 'Improvisa', t: 'Pon la base y toca estas notas como te salga. Empieza con ideas cortas, de tres o cuatro notas, y repítelas.', jam: true, task: { kind: 'count', text: 'Toca al menos 12 notas sobre la base.', n: 12 } },
      { h: 'Motivo y respuesta', t: 'Las melodías que se quedan son cortas y se repiten: una idea de pocas notas (el <em>motivo</em>), otra vez igual, y luego con otro final. Pregunta… y respuesta. Y deja huecos: el silencio también es melodía.',
        listen: [['Pregunta y respuesta', () => [{ m: [45, 52, 57], at: 0, dur: 1.9, gain: 0.5 }, { m: [41, 48, 57], at: 2, dur: 1.9, gain: 0.5 }].concat([[64, 0], [67, 0.33], [69, 0.66], [67, 1.15], [64, 2], [67, 2.33], [69, 2.66], [72, 3.15]].map(x => ({ m: [x[0]], at: x[1], dur: 0.5 })))]] },
      { quiz: { q: '¿En qué notas es más seguro acabar una frase?', opts: ['En las del acorde que suena', 'En las notas de paso', 'En cualquier negra', 'En la más aguda'], ok: 0, why: 'Las notas del acorde son las estables: acabar en una da sensación de frase cerrada.' },
        app: 'En Melodía las filas son las notas del tono, así que todo encaja. En Directo, «Continuo» te deja deslizar entre notas, y en modo Manual puedes grabarla a mano.' },
    ] },
  ];
  function bassLine(offs) { // un acorde largo de C y el bajo moviéndose debajo
    const items = [{ m: [60, 64, 67], at: 0, dur: 3.9, gain: 0.55 }];
    for (let k = 0; k < 8; k++) items.push({ m: [], at: k * 0.48, dur: 0.42, b: 36 + offs[k % offs.length] });
    return items;
  }

  // ---------- Géneros ----------
  const GENRES = [
    { id: 'boombap', name: 'Boom bap', color: '#FFB703', style: 'boombap', bpm: '85–95', feel: 'Con swing', tone: 'Menor, 7ª y 9ª',
      intro: 'Hip hop de los 90: baterías secas y con peso, sacadas de discos de funk y jazz. La cabeza se mueve sola.',
      drums: 'La <b>caja</b> cae en los tiempos 2 y 4, siempre. El <b>bombo</b> abre el compás y luego juega con síncopas alrededor de la caja. Los <b>hi-hats</b> van en corcheas con <em>swing</em>: la segunda de cada pareja llega un poco tarde, y eso da el balanceo.',
      harm: 'Acordes de jazz y soul: menores con séptima y novena, en piano eléctrico o vibráfono. Dos o cuatro acordes que se repiten sin prisa. El bajo, redondo y grave, se apoya en el bombo.',
      tips: 'Sube el <b>Swing</b>, usa el kit Boom bap y activa el <b>Vinilo</b> en Mezcla. Deja huecos: aquí lo que no suena importa tanto como lo que suena.' },
    { id: 'trap', name: 'Trap', color: '#B58CFF', style: 'trap', bpm: '130–150', feel: 'A medio tiempo', tone: 'Menor, oscuro',
      intro: 'Nació en Atlanta. El tempo es rápido, pero la caja va a la mitad, así que se siente lento y pesado.',
      drums: 'La <b>caja o el clap</b> cae solo en el tiempo 3: por eso suena a medio tiempo. Los <b>hi-hats</b> corren en semicorcheas y hacen <em>redobles</em> al final del compás. El <b>bombo 808</b> es largo y afinado: hace de bombo y de bajo a la vez.',
      harm: 'Menor y con pocos acordes: a veces uno o dos en todo el tema. Melodías cortas y repetitivas con campanas, flauta o piano. El 808 sigue la raíz de cada acorde.',
      tips: 'En Bajo elige el sonido <b>808</b> y el patrón Trap. En Melodía prueba «Flauta trap». Y en la voz, el preset «Astro» está pensado para este estilo.' },
    { id: 'regueton', name: 'Reguetón', color: '#FF5A2E', style: 'regueton', bpm: '88–100', feel: 'Dembow', tone: 'Menor, 4 acordes',
      intro: 'De Panamá y Puerto Rico al mundo. Todo gira alrededor de un solo ritmo: el <em>dembow</em>.',
      drums: 'El <b>bombo</b> marca los cuatro tiempos. La <b>caja</b> contesta entre medias con el patrón 3+3+2: un «bum-ta, bum-ta» que no para en toda la canción. Los hats solo acompañan.',
      harm: 'Cuatro acordes en menor que se repiten todo el tema; el clásico es <b>i–VI–III–VII</b>. Acordes largos o punteados, y un bajo sub que entra con el bombo y se adelanta con síncopas.',
      tips: 'El dembow no se toca: cambia lo de alrededor. Quita el bombo antes del estribillo, mete palmas cuando llegue, y deja la melodía sencilla para que mande la voz.' },
    { id: 'lofi', name: 'Lo-fi', color: '#1FC8B4', style: 'lofi', bpm: '70–85', feel: 'Swing perezoso', tone: 'Acordes con 9ª',
      intro: 'Boom bap a cámara lenta, para estudiar o relajarse. Imperfecto a propósito.',
      drums: 'La misma idea del boom bap (caja en 2 y 4), pero más suave y más atrás. Mucho swing, golpes flojos, y nada cae del todo en su sitio.',
      harm: 'Aquí manda la armonía: acordes de <b>séptima y novena</b> en piano eléctrico y progresiones de jazz como <b>ii–V–I</b>. Contrabajo con notas largas.',
      tips: 'Kit Lo-fi, Swing en Fuerte y <b>Vinilo</b> activado. En modo Manual queda muy bien: el descuadre natural de tocar a mano es justo este sonido.' },
    { id: 'pop', name: 'Pop', color: '#FF6AA8', style: 'pop', bpm: '95–125', feel: 'Recto', tone: 'Mayor, tríadas',
      intro: 'Canciones para cantar: todo está al servicio de la voz y del estribillo.',
      drums: 'Lo más claro posible: <b>bombo</b> en el 1 y el 3, <b>caja</b> en el 2 y el 4, hats en corcheas. En el estribillo se suman palmas y más bombos para que suba.',
      harm: 'Los <b>cuatro acordes</b>: I–V–vi–IV, o los mismos en otro orden. Tríadas en piano o guitarra. El estribillo suele cambiar el orden y acabar en casa.',
      tips: 'La clave es la estructura: verso tranquilo, estribillo arriba, un puente que cambie algo y estribillo final. Usa la plantilla «Canción completa».' },
    { id: 'house', name: 'House', color: '#4DB5FF', style: 'house', bpm: '120–128', feel: 'Cuatro por cuatro', tone: 'Menor, con 7ª',
      intro: 'De los clubes de Chicago. Hecho para bailar durante horas: hipnótico y constante.',
      drums: '<em>Four on the floor</em>: <b>bombo</b> en los cuatro tiempos. El <b>hi-hat abierto</b> en el contratiempo, entre bombo y bombo, hace el «un-tss, un-tss». <b>Clap</b> en el 2 y el 4.',
      harm: 'Acordes de séptima tocados a golpes cortos y sincopados (<em>stabs</em>) en piano u órgano. El bajo suele ir a contratiempo, esquivando al bombo.',
      tips: 'Se construye por capas: empieza con bombo y hat, mete el bajo, luego los acordes; quita el bombo ocho compases (break) y vuelve con todo (drop). Plantilla «Club».' },
    { id: 'hard', name: 'Hard techno', color: '#C6F032', style: 'hard', bpm: '145–160', feel: 'Recto y duro', tone: 'Una sola nota',
      intro: 'Techno acelerado y saturado. Casi no hay acordes: la tensión viene del sonido.',
      drums: '<b>Bombo</b> distorsionado en cada tiempo y un <b>rumble</b> (la cola grave del bombo) rellenando entre golpes. Hats a contratiempo y clap en el 2 y el 4.',
      harm: 'Armonía mínima: una nota, o dos. Lo que cambia es el <b>timbre</b>: una línea ácida a la que se le abre y se le cierra el filtro para crear subidas. Este ejemplo suena solo con batería; el ácido lo oyes en la plantilla.',
      tips: 'Abre la plantilla y, en Hacer tema, pulsa <b>Ácido</b> «En vivo» para mover el filtro con el dedo mientras suena.' },
    { id: 'funk', name: 'Funk', color: '#9BD52B', preset: 'funk', bpm: '95–115', feel: 'Sincopado', tone: 'Acordes de 7ª y 9ª',
      intro: 'La regla del funk: todos al <em>uno</em>. Cada instrumento se toca como si fuera un tambor.',
      drums: '<b>Bombo</b> fuerte en el 1 y luego sincopado en semicorcheas. <b>Caja</b> en el 2 y el 4, con algún golpe extra al final. Hats en corcheas, y uno abierto para cerrar el compás.',
      harm: 'Poca armonía y mucho ritmo: uno o dos acordes de <b>séptima o novena</b> tocados cortos, como una percusión más. El bajo es protagonista y dibuja con raíz, quinta y octava.',
      demo: { mode: 'min', degs: [0, 0, 3, 0], color: 2, inst: 'wurli', cpat: 3, bass: { r: [0, 3, 10], o: [6, 14], sound: 'upright' } },
      tips: 'Pon el ritmo en la rejilla y prueba el ritmo de acordes «Cortes». Menos notas y más silencio.' },
    { id: 'cumbia', name: 'Cumbia', color: '#D9B36C', preset: 'cumbia', bpm: '85–100', feel: 'Recto, arrastrado', tone: 'Dos o tres acordes',
      intro: 'De la costa de Colombia a toda Latinoamérica. Se reconoce al segundo por el raspado del güiro.',
      drums: 'El <b>bombo</b> marca los cuatro tiempos. El hi-hat hace de <b>güiro</b>: «chá-ca-chá, chá-ca-chá». Las congas contestan al final de cada medio compás.',
      harm: 'Sencilla y efectiva: dos o tres acordes, muchas veces <b>i–V</b> o <b>i–iv–V</b> en menor, con el V mayor. El bajo alterna raíz y quinta a tiempo: «pum, pum».',
      demo: { mode: 'min', degs: [0, 0, 4, 4], alts: [false, false, true, true], color: 0, inst: 'organo', cpat: 1, bass: { r: [0, 8], f: [4, 12], sound: 'upright' } },
      tips: 'Bajo en raíz–quinta y una melodía de órgano o acordeón contestando a la voz.' },
    { id: 'salsa', name: 'Salsa', color: '#FFE45C', preset: 'salsa', bpm: '90–105', feel: 'Clave 2-3', tone: 'Montuno de piano',
      intro: 'La base es la <em>clave</em>: cinco golpes que organizan a toda la banda. Y el bajo hace el <b>tumbao</b>, que le da nombre a esta app.',
      drums: 'La <b>clave 2-3</b>: dos golpes en la primera mitad del compás y tres en la segunda. Todo lo demás (cáscara, congas, campana) encaja alrededor. En este ritmo el bombo toca donde iría el bajo.',
      harm: 'El piano hace el <em>montuno</em>: un arpegio sincopado sobre dos o cuatro acordes (i–iv–V, o ii–V–I). El <b>tumbao</b> del bajo no cae en el 1: se <em>adelanta</em> y suena justo antes del cambio de acorde.',
      demo: { mode: 'min', degs: [0, 3, 4, 4], alts: [false, false, true, true], color: 0, inst: 'piano', cpat: 5, bass: { r: [6, 14], f: [3, 11], sound: 'upright' } },
      tips: 'Pon el ritmo «Salsa 2-3» en la rejilla (kit Sintes, con clave y conga) y en Bajo pinta las notas fuera del primer tiempo.' },
  ];
  function genreSpec(G) { // de los datos de la app sale el ejemplo que suena
    const S = G.style && A.SONG_STYLES.find(s => s.id === G.style), P = G.preset && A.PRESETS.find(p => p.id === G.preset);
    if (S) {
      const c = S.c[1] || S.c[0], b = S.b[1] || S.b[0], m = S.m[1] || S.m[0], key = S.mode === 'min' ? 9 : 0;
      return { bpm: S.bpm, swing: A.SWING[S.swing].amount, kit: S.kit, drums: S.d[1],
        chords: c ? { degs: c.deg, key, mode: S.mode, color: c.color, inst: c.inst, cpat: c.cpat } : null,
        bass: c && b ? { r: b.r, f: b.f, o: b.o, sound: S.bass } : null, mel: c && m ? { pat: m.pat, inst: m.inst } : null };
    }
    const D = G.demo;
    return { bpm: P.bpm, swing: A.SWING[P.swing].amount, kit: P.kit, drums: P.steps,
      chords: { degs: D.degs, alts: D.alts, key: D.mode === 'min' ? 9 : 0, mode: D.mode, color: D.color, inst: D.inst, cpat: D.cpat }, bass: D.bass, mel: null };
  }
  function genreSteps(G) {
    const spec = genreSpec(G), C = spec.chords;
    const steps = [
      { h: 'De qué va', facts: [['Tempo', G.bpm + ' bpm'], ['Se siente', G.feel], ['Armonía', G.tone]], t: G.intro, grid: { spec }, loops: [['Escuchar', { d: true, c: true, b: true, m: true }]] },
      { h: 'La batería', t: G.drums + ' Toca el nombre de una fila para quitarla o ponerla y oír qué aporta.', grid: { spec, toggle: true }, loops: [['Solo la batería', { d: true }]] },
      { h: C ? 'Armonía y bajo' : 'Armonía', t: G.harm, gpads: C ? true : false, loops: C ? [['Acordes y bajo', { c: true, b: true }], ['Con la batería', { d: true, c: true, b: true }]].concat(spec.mel ? [['Todo, con melodía', { d: true, c: true, b: true, m: true }]] : []) : [['Escuchar', { d: true }]], gspec: spec },
      { h: 'Hazlo tuyo', t: G.tips, go: [G.style ? ['Abrir la plantilla en modo Normal', () => A.openTemplate(G.style)] : ['Poner este ritmo en la rejilla', () => A.openPreset(G.preset)]] },
    ];
    return steps;
  }

  // ---------- Pantallas ----------
  let view = { name: 'list' }, cleanup = null;
  function top(title, backText, onBack) {
    const back = h('button', { class: 'btn', text: '‹ ' + backText });
    back.addEventListener('click', onBack);
    return h('div', { class: 'l-top' }, [h('h1', { class: 'mark', text: title }), back]);
  }
  function show(next) {
    stopAll();
    if (cleanup) { cleanup(); cleanup = null; }
    view = next;
    root.innerHTML = '';
    const box = h('div', { class: 'mode-in learn-in' });
    root.appendChild(box);
    if (view.name === 'list') renderList(box); else if (view.name === 'ear') renderEar(box); else renderStep(box);
    root.scrollTop = 0;
  }
  function renderList(box) {
    const total = HARMONY.length + GENRES.length, done = HARMONY.concat(GENRES).filter(l => prog.done[l.id]).length;
    box.appendChild(top('Aprender', 'Inicio', () => A.setMode('home')));
    box.appendChild(h('p', { class: 'l-intro', text: 'Lecciones cortas que se tocan y se escuchan. Van de menos a más, pero puedes entrar en cualquiera. Llevas ' + done + ' de ' + total + '.' }));
    box.appendChild(h('div', { class: 'l-bar' }, [(() => { const i = h('i'); i.style.width = Math.round(done / total * 100) + '%'; return i; })()]));
    box.appendChild(h('h2', { class: 'l-sec', text: 'Armonía' }));
    const list = h('div', { class: 'l-list' });
    HARMONY.forEach((L, i) => {
      const b = h('button', { class: 'l-item' + (prog.done[L.id] ? ' done' : '') }, [h('span', { class: 'n', text: String(i + 1) }), h('span', { html: '<b></b><small></small>' }), h('span', { class: 'ok', text: prog.done[L.id] ? 'Hecha ✓' : '' })]);
      b.style.setProperty('--c', A.DEG_COLOR[i % 7]);
      b.children[1].firstChild.textContent = L.title; b.children[1].lastChild.textContent = L.sub;
      b.addEventListener('click', () => show({ name: 'lesson', id: L.id, title: L.title, steps: L.steps, i: 0 }));
      list.appendChild(b);
    });
    box.appendChild(list);
    box.appendChild(h('h2', { class: 'l-sec', text: 'Géneros' }));
    const grid = h('div', { class: 'l-grid' });
    GENRES.forEach(G => {
      const b = h('button', { class: 'l-item' + (prog.done[G.id] ? ' done' : '') }, [h('span', { html: '<b></b><small></small>' }), h('span', { class: 'ok', text: prog.done[G.id] ? 'Hecha ✓' : '' })]);
      b.style.setProperty('--c', G.color);
      b.firstChild.firstChild.textContent = G.name; b.firstChild.lastChild.textContent = G.bpm + ' bpm · ' + G.feel.toLowerCase();
      b.addEventListener('click', () => show({ name: 'lesson', id: G.id, title: G.name, steps: genreSteps(G), i: 0 }));
      grid.appendChild(b);
    });
    box.appendChild(grid);
    box.appendChild(h('h2', { class: 'l-sec', text: 'Oído' }));
    const ear = h('button', { class: 'l-item' }, [h('span', { class: 'n', text: '♪' }), h('span', { html: '<b>Entrena el oído</b><small>Preguntas sin fin: mayor o menor, grados, séptimas, ritmos</small>' }), h('span', { class: 'ok', text: prog.best ? 'Récord ' + prog.best : '' })]);
    ear.style.setProperty('--c', '#FFE45C');
    ear.addEventListener('click', () => show({ name: 'ear', streak: 0 }));
    box.appendChild(h('div', { class: 'l-list' }, [ear]));
  }
  // Una pregunta con sus opciones; onDone(acertó a la primera)
  function quizBox(q, onDone) {
    const wrap = h('div', { class: 'l-step' }), fb = h('p', { class: 'l-fb', 'aria-live': 'polite' }), opts = h('div', { class: 'l-opts' + (q.opts.some(o => o.length > 22) ? ' one' : '') });
    let solved = false, tries = 0;
    wrap.appendChild(h('p', { class: 'l-task', text: q.q }));
    if (q.play) { const row = h('div', { class: 'l-row' }, [listenBtn('Escuchar', q.play)]); wrap.appendChild(row); }
    q.opts.forEach((text, i) => {
      const b = h('button', { class: 'l-opt', text });
      b.addEventListener('click', () => {
        if (solved) return;
        tries++;
        if (i === q.ok) {
          solved = true; b.classList.add('ok');
          fb.className = 'l-fb ok'; fb.textContent = '¡Eso es! ' + q.why;
          onDone(tries === 1);
        } else {
          b.classList.add('no');
          if (q.opts.length === 2 || tries >= 2) { // ya no quedan dudas: se enseña la buena
            solved = true; opts.children[q.ok].classList.add('ok');
            fb.className = 'l-fb no'; fb.textContent = 'No era esa. ' + q.why;
            onDone(false);
          } else { fb.className = 'l-fb no'; fb.textContent = 'No es esa. Prueba otra vez.'; }
        }
      });
      opts.appendChild(b);
    });
    wrap.appendChild(opts); wrap.appendChild(fb);
    return wrap;
  }
  function renderStep(box) {
    const S = view.steps[view.i], last = view.i === view.steps.length - 1;
    let pending = !!(S.task || S.quiz), kb = null, pads = null, grid = null, taskEl = null;
    box.appendChild(top(view.title.length > 10 ? 'Lección' : view.title, 'Lecciones', () => show({ name: 'list' })));
    const bar = h('i'); bar.style.width = Math.round((view.i + 1) / view.steps.length * 100) + '%';
    box.appendChild(h('div', { class: 'l-bar' }, [bar]));
    const step = h('div', { class: 'l-step' });
    box.appendChild(step);
    if (S.h) step.appendChild(h('h2', { text: S.h }));
    if (S.facts) step.appendChild(h('div', { class: 'l-facts' }, S.facts.map(f => h('div', { html: '<small></small><b></b>' })).map((d, i) => { d.firstChild.textContent = S.facts[i][0]; d.lastChild.textContent = S.facts[i][1]; return d; })));
    if (S.t) step.appendChild(h('p', { class: 'txt', html: S.t }));
    const next = h('button', { class: 'btn next' });
    const paintNext = () => { next.textContent = last ? (pending ? 'Terminar sin hacerlo' : 'Terminar ✓') : pending ? 'Saltar ›' : 'Siguiente ›'; next.classList.toggle('next', !pending); };
    const solve = () => { pending = false; paintNext(); };
    // tarea: la app comprueba lo que tocas
    let ti = 0, got = new Set(), count = 0;
    const taskDone = text => { taskEl.classList.add('ok'); taskEl.textContent = '¡Bien! ' + (text || ''); solve(); };
    const feed = (kind, v) => {
      const T = S.task;
      if (!T || !pending) return;
      if (T.kind === 'seq' && kind === 'key') {
        if (v === T.seq[ti]) { ti++; if (ti === T.seq.length) taskDone(); else taskEl.textContent = T.text + ' Llevas ' + ti + ' de ' + T.seq.length + '.'; }
        else { ti = v === T.seq[0] ? 1 : 0; taskEl.textContent = T.text + ' Esa no era: empieza otra vez desde la primera.'; }
      } else if (T.kind === 'set' && kind === 'key') {
        if (T.set.includes(v)) got.add(v);
        if (got.size === T.set.length) { taskDone('Así suenan juntas.'); setTimeout(() => playSeq([{ m: T.set, at: 0, dur: 1.6 }]), 350); } else taskEl.textContent = T.text + ' Llevas ' + got.size + ' de ' + T.set.length + '.';
      } else if (T.kind === 'pads' && kind === 'pad') {
        if (v === T.seq[ti]) { ti++; if (ti === T.seq.length) { taskDone(); pads.want(-1); } else { taskEl.textContent = T.text + ' Llevas ' + ti + ' de ' + T.seq.length + '.'; pads.want(-1); } }
        else { ti = v === T.seq[0] ? 1 : 0; taskEl.textContent = T.text + ' Ese no era: te marco por cuál se empieza.'; pads.want(T.seq[ti]); }
      } else if (T.kind === 'count' && kind === 'note') { count++; if (count >= T.n) taskDone('Eso es improvisar.'); else taskEl.textContent = T.text + ' Llevas ' + count + '.'; }
    };
    if (S.kb) { kb = keyboard(Object.assign({ tap: m => feed('key', m) }, S.kb)); step.appendChild(kb); }
    if (S.pads) { pads = chordPads(Object.assign({ tap: d => feed('pad', d) }, S.pads)); step.appendChild(pads); }
    if (S.pads2) step.appendChild(chordPads(S.pads2));
    if (S.grid) { grid = rhythmGrid(S.grid.spec.drums, S.grid.spec.kit, S.grid.toggle); step.appendChild(grid); }
    if (S.gpads) { const c = S.gspec.chords; pads = chordPads({ key: c.key, mode: c.mode, color: c.color, inst: c.inst }); step.appendChild(pads); }
    if (S.listen) step.appendChild(h('div', { class: 'l-row' }, S.listen.map(([label, make, light]) => listenBtn(label, () => {
      if (Array.isArray(light) && kb) kb.light(light);
      playSeq(make(), { on: it => { if (light === 'kb' && kb) it.m.forEach(m => kb.flash(m, Math.max(180, it.dur * 700))); if (light === 'pads' && pads && it.deg !== undefined) pads.lit(it.deg); }, end: () => { if (pads) pads.lit(-1); } });
    }))));
    if (S.loops) step.appendChild(h('div', { class: 'l-row' }, S.loops.map(([label, layers]) => listenBtn(label, () => {
      const spec = Object.assign({}, S.gspec || S.grid.spec, { layers, active: grid ? grid.active : null, onStep: (st, bar) => { if (grid) grid.now(st); if (pads && S.gpads && st === 0) pads.lit((S.gspec.chords.alts && S.gspec.chords.alts[bar]) ? -1 : S.gspec.chords.degs[bar]); } });
      playLoop(spec);
    }))));
    if (S.lib) step.appendChild(h('div', { class: 'l-list' }, S.lib.map(p => {
      const row = h('div', { class: 'l-item' }, [h('span', { html: '<b></b><small></small>' })]);
      row.style.gridTemplateColumns = '1fr'; row.firstChild.firstChild.textContent = p.name; row.firstChild.lastChild.textContent = p.desc;
      const go = h('button', { class: 'l-btn go', text: 'A la rueda' });
      go.addEventListener('click', () => { finish(false); A.openWheel(p.degs, p.o.mode, p.o.key, 0); });
      row.appendChild(h('div', { class: 'l-row' }, [listenBtn('Escuchar', () => playSeq(progSeq(p.degs, { key: p.o.key, mode: p.o.mode, bass: true }))), go]));
      return row;
    })));
    if (S.jam) { // base de cuatro acordes y la pentatónica en pads
      const notes = [57, 60, 62, 64, 67, 69, 72, 76], names = ['A', 'C', 'D', 'E', 'G', 'A', 'C', 'E'], jp = h('div', { class: 'l-pads' });
      notes.forEach((m, i) => { const b = h('button', { class: 'pad chord', 'data-m': m, html: '<b></b>' }); b.firstChild.textContent = names[i]; b.style.setProperty('--c', A.DEG_COLOR[[0, 2, 3, 4, 6, 0, 2, 4][i]]); jp.appendChild(b); });
      jp.addEventListener('pointerdown', e => { const b = e.target.closest('.pad'); if (!b) return; e.preventDefault(); const m = +b.dataset.m; A.whenRunning(() => A.note('vibra', m + 12, A.ctx.currentTime, 0.8, 1.3)); b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 160); feed('note', m); });
      A.loadInst('vibra');
      step.appendChild(h('div', { class: 'l-row' }, [listenBtn('Poner base', () => playLoop({ bpm: 84, swing: 0.16, kit: 'lofi', drums: { kick: [0, 10], snare: [4, 12], hatc: [0, 2, 4, 6, 8, 10, 12, 14] }, chords: { degs: [0, 5, 2, 6], key: 9, mode: 'min', color: 1, inst: 'wurli', cpat: 0 }, bass: { r: [0, 10], o: [7], sound: 'upright' } }))]));
      step.appendChild(jp);
    }
    if (S.task) { taskEl = h('p', { class: 'l-task', text: S.task.text, 'aria-live': 'polite' }); step.appendChild(taskEl); if (S.task.kind === 'pads' && pads) { /* la pista aparece si falla */ } }
    if (S.quiz) {
      const mount = h('div');
      const ask = () => {
        mount.innerHTML = '';
        const q = S.quiz.gen ? GEN[S.quiz.gen]() : S.quiz;
        mount.appendChild(quizBox(q, () => {
          solve();
          if (S.quiz.gen) { const again = h('button', { class: 'l-btn', text: 'Otra pregunta' }); again.addEventListener('click', () => { stopAll(); ask(); }); mount.appendChild(h('div', { class: 'l-row' }, [again])); }
        }));
      };
      ask();
      step.appendChild(mount);
    }
    if (S.app) step.appendChild(h('p', { class: 'l-app', html: '<b>En Tumbao.</b> ' + S.app }));
    if (S.go) step.appendChild(h('div', { class: 'l-row' }, S.go.map(([label, fn]) => { const b = h('button', { class: 'l-btn go', text: label + ' ›' }); b.addEventListener('click', () => { finish(false); fn(); }); return b; })));
    // navegación
    const prev = h('button', { class: 'btn', text: '‹ Anterior' });
    prev.disabled = view.i === 0;
    prev.addEventListener('click', () => show(Object.assign({}, view, { i: view.i - 1 })));
    function finish(back) { prog.done[view.id] = 1; save(); if (back) show({ name: 'list' }); }
    next.addEventListener('click', () => { if (last) finish(true); else show(Object.assign({}, view, { i: view.i + 1 })); });
    paintNext();
    box.appendChild(h('div', { class: 'l-nav' }, [prev, next]));
  }
  function renderEar(box) {
    box.appendChild(top('Oído', 'Lecciones', () => show({ name: 'list' })));
    const score = h('p', { class: 'l-score' }), mount = h('div', { class: 'l-step' });
    const paint = () => { score.textContent = 'Racha: ' + view.streak + ' · Récord: ' + prog.best; };
    box.appendChild(h('p', { class: 'l-intro', text: 'Escucha y contesta. Cada acierto a la primera suma a la racha; un fallo la pone a cero. Va mezclando acordes, escalas, frases y ritmos.' }));
    box.appendChild(score); box.appendChild(mount);
    const kinds = ['majmin', 'majmin', 'scale', 'home', 'degree', 'seventh', 'genre'];
    const ask = () => {
      stopAll();
      mount.innerHTML = '';
      const q = GEN[pick(kinds)]();
      mount.appendChild(quizBox(q, first => {
        view.streak = first ? view.streak + 1 : 0;
        if (view.streak > prog.best) { prog.best = view.streak; save(); }
        paint();
        const again = h('button', { class: 'l-btn play', text: 'Siguiente pregunta ›' });
        again.addEventListener('click', ask);
        mount.appendChild(h('div', { class: 'l-row' }, [again]));
      }));
      setTimeout(() => { if (view.name === 'ear' && !root.hidden) { const b = mount.querySelector('.l-btn.play'); if (b && !liveBtn) b.click(); } }, 350);
    };
    paint(); ask();
  }

  function init(api, el) { A = api; root = el; prog = sanitize(A.state.learn); }
  function enter() {
    prog = A.state.learn = sanitize(A.state.learn);
    A.loadInst('piano'); A.loadBass('upright');
    show({ name: 'list' });
  }
  function leave() { stopAll(); if (cleanup) { cleanup(); cleanup = null; } }
  window.TumbaoLearn = { build: '20261221-acidrec1', sanitize, init, enter, leave };
})();
