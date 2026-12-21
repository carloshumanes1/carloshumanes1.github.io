// Tumbao · modo Pads: packs por estilo. Cada pack trae 12 pads: 9 bucles (batería, bajo, acordes y melodía) que se encienden
// y apagan a compás, y 3 golpes sueltos para tocar encima. Todo sale del mismo motor de sonido que el modo normal.
(function () {
  'use strict';
  let A = null, root = null, ctx = null;
  const LS = 'tumbao.pads';
  const EV = [0, 2, 4, 6, 8, 10, 12, 14], OD = [1, 3, 5, 7, 9, 11, 13, 15], FOUR = [0, 4, 8, 12];
  const GROUPS = [
    { id: 'd', name: 'Batería', color: '#FF5A2E', names: ['Base', 'Llena', 'Corte'] },
    { id: 'b', name: 'Bajo', color: '#9BD52B', names: ['A', 'B'] },
    { id: 'c', name: 'Acordes', color: '#4DB5FF' },
    { id: 'm', name: 'Melodía', color: '#B58CFF' }
  ];
  const KEYS = ['Do', 'Do♯', 'Re', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'La♭', 'La', 'Si♭', 'Si'];
  // from: coge batería, acordes, bajo y melodía de ese género de la app. Lo demás se escribe aquí.
  const PACKS = [
    { id: 'trap', name: 'Trap', from: 'trap', key: 5, color: '#B58CFF', shots: ['kick', 'clap', 'p3'] },
    { id: 'regueton', name: 'Reguetón', from: 'regueton', key: 9, color: '#FF6AA8', shots: ['kick', 'snare', 'p1'] },
    { id: 'boombap', name: 'Boom bap', from: 'boombap', key: 2, color: '#FFB703', shots: ['kick', 'snare', 'p3'] },
    { id: 'lofi', name: 'Lo-fi', from: 'lofi', key: 5, color: '#1FC8B4', shots: ['kick', 'snare', 'p3'] },
    { id: 'house', name: 'House', from: 'house', key: 9, color: '#4DB5FF', shots: ['kick', 'clap', 'p3'] },
    { id: 'dnb', name: 'Drum & Bass', key: 5, color: '#3DE0C0', bpm: 174, swing: 0, mode: 'min', kit: 'dnb', bass: 'reese', shots: ['p1', 'p2', 'p3'],
      d: [{ kick: [0, 10], snare: [4, 12], hatc: EV },
        { kick: [0, 10], snare: [4, 12], clap: [7, 9, 15], hatc: EV, hato: [2, 14] },
        { kick: [0, 6, 10], snare: [4, 12, 14], clap: [3, 9], hatc: [0, 2, 4, 6, 8, 10, 12], hato: [15] }],
      c: [{ deg: [0, 5, 3, 4], color: 1, inst: 'coro', cpat: 0 }, { deg: [0, 0, 5, 6], color: 1, inst: 'supersaw', cpat: 3 }],
      b: [{ r: [0, 10] }, { r: [0, 6, 10], o: [14] }],
      m: [{ pat: 'eco', inst: 'pluck' }, { pat: 'gancho', inst: 'campana' }] },
    { id: 'break', name: 'Breakbeat', key: 2, color: '#FFE14D', bpm: 136, swing: 0, mode: 'min', kit: 'break', bass: 'sub', shots: ['kick', 'snare', 'p3'],
      d: [{ kick: [0, 2, 10, 11], snare: [4, 12], clap: [7, 9, 15], hatc: EV },
        { kick: [0, 3, 10, 11], snare: [4, 12, 14], clap: [7, 9, 15], hatc: [0, 2, 4, 8, 10, 12, 14], hato: [6], p1: [2, 6, 10, 14] },
        { kick: [0, 2, 10], snare: [4, 7, 9, 14], clap: [5, 12, 13], hatc: [0, 2, 4, 6, 8, 10], p2: [15] }],
      c: [{ deg: [0, 0, 5, 6], color: 1, inst: 'pad', cpat: 0 }, { deg: [0, 3, 5, 4], color: 1, inst: 'piano', cpat: 3 }],
      b: [{ r: [0, 3, 10] }, { r: [0, 6, 8, 11], o: [14] }],
      m: [{ pat: 'eco', inst: 'glock' }, { pat: 'gancho', inst: 'silbido' }] },
    { id: 'techno', name: 'Techno', key: 7, color: '#9BD52B', bpm: 132, swing: 0, mode: 'min', kit: 'techno', bass: 'synthbass', shots: ['kick', 'clap', 'p3'],
      d: [{ kick: FOUR, hatc: OD }, { kick: FOUR, clap: [4, 12], hato: [2, 6, 10, 14], hatc: OD, p1: [3, 9, 14], p2: [11] }, { kick: FOUR, snare: [8, 10, 12, 13, 14, 15], clap: [4, 12] }],
      c: [{ deg: [0, 0, 5, 6], color: 1, inst: 'pad', cpat: 0 }, { deg: [0, 0, 3, 4], color: 0, inst: 'organo', cpat: 3 }],
      b: [{ r: [2, 6, 10, 14] }, { r: [0, 3, 6, 8, 11, 14], o: [15] }],
      m: [{ pat: 'eco', inst: 'glock' }, { pat: 'sube', inst: 'silbido' }] },
    { id: 'hard', name: 'Hard techno', key: 4, color: '#FF5A2E', bpm: 150, swing: 0, mode: 'min', kit: 'hard', bass: 'sub', shots: ['kick', 'clap', 'p3'],
      d: [{ kick: FOUR, p2: [2, 3, 6, 7, 10, 11, 14, 15] }, { kick: FOUR, clap: [4, 12], hato: [2, 6, 10, 14], hatc: OD, p2: [2, 3, 6, 7, 10, 11, 14, 15] }, { kick: FOUR, snare: [8, 10, 12, 13, 14, 15], clap: [12, 14] }],
      c: [{ deg: [0, 0, 0, 5], color: 0, inst: 'pad', cpat: 0 }, { deg: [0, 0, 5, 4], color: 0, inst: 'organo', cpat: 4 }],
      b: [{ r: [2, 6, 10, 14] }, { r: [0, 2, 3, 6, 8, 10, 11, 14], o: [7, 15] }],
      m: [{ pat: 'eco', inst: 'silbido' }, { pat: 'trap', inst: 'glock' }] },
    { id: 'flamenco', name: 'Rumba flamenca', key: 9, color: '#D9B36C', bpm: 100, swing: 0, mode: 'min', kit: 'cajon', bass: 'upright', shots: ['ps', 'pc', 'kick'],
      d: [{ kick: [0, 6, 10], p1: [4, 12], p2: EV }, { kick: [0, 6, 10], p1: [4, 12, 15], p2: EV, ps: [4, 8, 12], pc: [14] }, { kick: [0], p1: [4, 7, 10], pc: [12, 13, 14, 15] }],
      c: [{ deg: [0, 6, 5, 4], color: 0, inst: 'arpa', cpat: 4 }, { deg: [0, 6, 5, 4], color: 0, inst: 'piano', cpat: 5 }],
      b: [{ r: [0, 6, 12] }, { r: [0, 8], f: [6, 14], o: [3, 11] }],
      m: [{ pat: 'triste', inst: 'flauta' }, { pat: 'gancho', inst: 'arpa' }] }
  ];
  const SHOT_NAMES = { ps: 'Palma sorda', pc: 'Palma sonora' };
  let cfg = { pack: null, bpm: {}, kit: {}, edit: {} };
  try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(LS) || '{}')); } catch (e) { /* de fábrica */ }
  if (cfg.mine) { cfg.kit = cfg.kit || {}; for (const id in cfg.mine) if (cfg.mine[id]) cfg.kit[id] = 'mio'; delete cfg.mine; } // antes era un interruptor aparte; ahora es el kit «Grabaciones»
  const store = () => { try { localStorage.setItem(LS, JSON.stringify(cfg)); } catch (e) { /* da igual */ } };
  const h = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

  function resolve(P) { // completa un pack con lo que hereda de su género
    if (P.ready) return P;
    const S = P.from && A.SONG_STYLES.find(x => x.id === P.from);
    if (S) ['bpm', 'swing', 'mode', 'kit', 'bass', 'd', 'c', 'b', 'm'].forEach(k => { if (P[k] === undefined) P[k] = S[k]; });
    P.rows = P.d.map(d => { const o = {}; for (const s in d) o[s] = A.row16(d[s]); return o; });
    applyEdits(P);
    P.ready = true;
    return P;
  }
  // Lo que cambias tú en cada pack (volúmenes, bajo, melodía y sonidos) se guarda aparte: el pack de fábrica no se toca y se puede recuperar
  const edR = P => (cfg.edit && cfg.edit[P.id]) || {};
  const edW = P => { if (!cfg.edit || typeof cfg.edit !== 'object') cfg.edit = {}; return cfg.edit[P.id] || (cfg.edit[P.id] = {}); };
  const volOf = (P, k) => { const v = edR(P).vol && edR(P).vol[k]; return typeof v === 'number' && v >= 0 && v <= 1.5 ? v : 1; };
  const bassOf = P => (A.BASS_SOUNDS[edR(P).bass] ? edR(P).bass : P.bass);
  const cInst = (P, i) => { const x = edR(P).ci && edR(P).ci[i]; return A.INST[x] ? x : P.c[i].inst; };
  const stepsOf = a => (Array.isArray(a) ? a.filter(s => Number.isInteger(s) && s >= 0 && s < 16) : []);
  const listsOf = pat => { const o = {}; for (const k in pat) if (Array.isArray(pat[k])) o[k] = pat[k].map((v, i) => (v ? i : -1)).filter(i => i >= 0); return o; };
  function applyEdits(P) {
    const E = edR(P);
    P.bassRows = P.b.map((b, i) => { const mine = E.b && E.b[i], x = mine || b; return { r: A.row16(stepsOf(x.r)), f: A.row16(stepsOf(x.f)), o: A.row16(stepsOf(x.o)), edited: !!mine }; });
    P.mels = P.m.map((m, i) => {
      const x = (E.m && E.m[i]) || {}, pat = A.melPat(x.rows ? { n: [] } : (A.MEL_PATS.find(q => q.id === m.pat) || A.MEL_PATS[0]));
      if (x.rows) for (const k in pat) stepsOf(x.rows[k]).forEach(s => { pat[k][s] = true; });
      return { key: P.key, mode: P.mode, oct: [0, 1, 2].includes(x.oct) ? x.oct : 1, inst: A.INST[x.inst] ? x.inst : m.inst, pat, edited: !!x.rows };
    });
  }
  const kitOf = P => (cfg.kit && A.KITS[cfg.kit[P.id]] ? cfg.kit[P.id] : P.kit);
  const bpmOf = P => Math.min(190, Math.max(60, cfg.bpm[P.id] || P.bpm));
  const keyName = P => KEYS[P.key] + (P.mode === 'min' ? ' menor' : ' mayor');
  const chordCfg = (P, i) => ({ key: P.key, mode: P.mode, color: P.c[i].color, inst: cInst(P, i), cpat: P.c[i].cpat, vol: volOf(P, 'c' + i) });
  function padInfo(P, g, i) { // lo que pone en cada pad de bucle
    if (g === 'c') return [A.INST[cInst(P, i)].name, A.CPATS[P.c[i].cpat].name];
    if (g === 'm') return [((A.MEL_PATS.find(p => p.id === P.m[i].pat) || {}).name || 'Melodía') + (P.mels[i].edited ? ' ✎' : ''), A.INST[P.mels[i].inst].name];
    if (g === 'b') return ['Bajo ' + GROUPS[1].names[i] + (P.bassRows[i].edited ? ' ✎' : ''), A.BASS_SOUNDS[bassOf(P)].name];
    return [GROUPS[0].names[i], A.KITS[kitOf(P)].name];
  }
  const mineOn = P => kitOf(P) === 'mio'; // el pack suena con tus grabaciones; el pad que no tiene, como en su kit de siempre
  let mine = {};
  const shotName = (P, s) => SHOT_NAMES[s] || (mineOn(P) && mine[s]) || A.KITS[mineOn(P) ? P.kit : kitOf(P)].slots[s][0];

  // ---------- El motor: un reloj común y lo que hay encendido en cada grupo ----------
  let P = null, T = null, ui = null, rec = null, recBlob = null, timers = [];
  const act = { d: null, b: null, c: null, m: null }, pend = {};
  const later = (fn, t) => { timers.push(setTimeout(fn, Math.max(0, (t - ctx.currentTime) * 1000))); if (timers.length > 300) timers.splice(0, 150); };
  function drumHit(s, t, vol) {
    if (s === 'ps' || s === 'pc') A.palm(s === 'pc' ? 0.7 : 0.55, 1, s === 'pc' ? 'clara' : 'sorda', t, vol);
    else A.playDrum(s, t, kitOf(P), false, P.kit, vol);
  }
  function tick() {
    const J = T;
    if (!J) return;
    const sd = 60 / bpmOf(P) / 4, swing = (A.SWING[P.swing] || { amount: 0 }).amount;
    if (J.t < ctx.currentTime - 0.05) J.t = ctx.currentTime + 0.03;
    while (J.t < ctx.currentTime + 0.12) {
      const st = J.n % 16, bar = Math.floor(J.n / 16) % 4;
      if (st % 4 === 0) { // los cambios entran al pulso siguiente
        let changed = false;
        for (const g in pend) {
          const was = act[g];
          act[g] = pend[g]; delete pend[g]; changed = true;
          if (g === 'c' && act.c !== null && was === null && st !== 0 && !A.CPATS[P.c[act.c].cpat].arp) { // que el acorde no espere al compás siguiente
            const c = chordCfg(P, act.c);
            A.playVoicing(A.voicing(P.c[act.c].deg[bar], c), J.t, (16 - st) * sd - 0.03, c.inst, c.vol);
          }
        }
        if (changed) later(paintPads, J.t);
        if (act.d === null && act.b === null && act.c === null && act.m === null) { later(() => { if (T === J) stopAll(); }, J.t); return; }
      }
      const t = J.t + (st % 2 ? sd * swing : 0);
      if (act.d !== null) { const rows = P.rows[act.d], dv = volOf(P, 'd' + act.d); for (const s in rows) if (rows[s][st]) drumHit(s, t, dv); }
      const ci = act.c !== null ? act.c : 0, deg = P.c[ci].deg[bar], c = chordCfg(P, ci);
      if (act.c !== null) A.chordStep(c, deg, st, t, sd);
      if (act.b !== null) A.bassStep({ key: P.key, mode: P.mode, color: 0, bass: P.bassRows[act.b], bassSound: bassOf(P), vol: volOf(P, 'b' + act.b) }, deg, st, t, sd);
      if (act.m !== null) { const M = P.mels[act.m]; M.vol = volOf(P, 'm' + act.m); A.melStep(M, st, t, sd); }
      if (edit && edit.grid) later(() => edNow(st), t);
      if (st % 4 === 0) { const beat = st / 4, name = A.chordInfo(deg, c).name; later(() => { if (T === J) paintBeat(beat, bar, name); }, t); }
      J.t += sd; J.n++;
    }
  }
  function startClock() {
    ctx = A.ensureCtx();
    if (!ctx) return;
    const J = T = { n: 0, t: 0, timer: 0 };
    A.whenRunning(() => {
      if (T !== J) return;
      J.t = ctx.currentTime + 0.06;
      J.timer = setInterval(tick, 25); tick();
    });
  }
  function stopAll() {
    if (edit && edit.grid) edNow(-1);
    if (T) { clearInterval(T.timer); T = null; }
    timers.forEach(clearTimeout); timers = [];
    for (const g in act) act[g] = null;
    for (const g in pend) delete pend[g];
    if (A && ctx) A.hush();
    paintPads(); paintBeat(-1, 0, '');
  }
  function toggleLoop(g, i) {
    if (!T) { act[g] = i; startClock(); paintPads(); return; }
    const target = (g in pend ? pend[g] : act[g]) === i ? null : i;
    if (target === act[g]) delete pend[g]; else pend[g] = target;
    paintPads();
  }
  function shot(s, el, r) {
    ctx = A.ensureCtx();
    if (!ctx) return;
    A.whenRunning(() => drumHit(s, ctx.currentTime, volOf(P, 's' + r)));
    el.classList.remove('hit'); void el.offsetWidth; el.classList.add('hit');
  }

  // ---------- Pantallas ----------
  function paintPads() {
    if (!ui || !ui.pads) return;
    ui.pads.forEach(p => {
      if (!p.g) return;
      const on = act[p.g] === p.i, wait = p.g in pend && (pend[p.g] === p.i ? !on : on); // parpadea lo que va a entrar o a salir
      p.el.classList.toggle('on', on); p.el.classList.toggle('wait', !!wait);
      p.el.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    if (ui.stop) ui.stop.disabled = !T;
    if (edit && edit.play) edit.play.textContent = act[edit.g] === edit.i || pend[edit.g] === edit.i ? '■ Parar' : '▶ Oír';
  }
  function paintBeat(beat, bar, chord) {
    if (!ui || !ui.dots) return;
    ui.dots.forEach((d, i) => d.classList.toggle('now', i === beat));
    ui.where.textContent = beat < 0 ? 'Toca un pad de color para empezar' : 'Compás ' + (bar + 1) + ' de 4' + (act.c !== null || act.b !== null ? ' · ' + chord : '');
    if (beat >= 0) root.querySelectorAll('.pd.on').forEach(e => { e.classList.remove('beat'); void e.offsetWidth; e.classList.add('beat'); });
  }
  function paintKit() { // el nombre del kit en el botón y en los pads que dependen de él
    mine = A.ownNames();
    const name = A.KITS[kitOf(P)].name;
    ui.kit.textContent = 'Kit: ' + name + ' ▾';
    ui.pads.forEach(p => { if (p.g === 'd') p.sub.textContent = name; else if (p.shot) p.name.textContent = shotName(P, p.shot); });
  }
  function paintNames() { // lo que pone en los pads de bajo, acordes y melodía, que cambia al editarlos
    ui.pads.forEach(p => { if (p.g && p.g !== 'd') { const info = padInfo(P, p.g, p.i); p.name.textContent = info[0]; p.sub.textContent = info[1]; } });
  }

  // ---------- Editar un pad: su volumen y, en bajo y melodía, las notas ----------
  let picking = false, edit = null; // picking: el próximo pad que toques se abre para editarlo en vez de sonar
  function setPicking(on) {
    picking = on;
    root.classList.toggle('picking', on); ui.edit.classList.toggle('on', on);
    ui.edit.textContent = on ? '✕ Cancelar' : '✎ Editar';
    if (on) say('Toca el pad que quieras editar'); else if (!T) paintBeat(-1, 0, '');
  }
  const edPat = () => (edit.g === 'm' ? P.mels[edit.i].pat : P.bassRows[edit.i]);
  function edSave() { // guarda las notas del pad tal como están en pantalla
    const E = edW(P);
    if (edit.g === 'b') { (E.b = E.b || {})[edit.i] = listsOf(P.bassRows[edit.i]); P.bassRows[edit.i].edited = true; }
    else { E.m = E.m || {}; (E.m[edit.i] = E.m[edit.i] || {}).rows = listsOf(P.mels[edit.i].pat); P.mels[edit.i].edited = true; }
    store(); paintNames();
  }
  function edHear(k) { // parado, o con este pad apagado, la nota que acabas de poner suena sola
    if (act[edit.g] === edit.i) return;
    ctx = A.ensureCtx();
    if (!ctx) return;
    const g = edit.g, i = edit.i;
    A.whenRunning(() => {
      if (g === 'm') { const M = P.mels[i]; A.melNote(A.melMidi(M, +k.slice(1)), ctx.currentTime, 0.3, M.inst, volOf(P, 'm' + i)); }
      else A.bassStep({ key: P.key, mode: P.mode, color: 0, bass: { r: A.row16(k === 'r' ? [0] : []), f: A.row16(k === 'f' ? [0] : []), o: A.row16(k === 'o' ? [0] : []) }, bassSound: bassOf(P), vol: volOf(P, 'b' + i) }, P.c[0].deg[0], 0, ctx.currentTime, 0.03);
    });
  }
  function edCells() { const pat = edPat(); edit.grid.querySelectorAll('.pd-eg-c').forEach(c => c.classList.toggle('on', !!pat[c.dataset.k][+c.dataset.s])); }
  function edNow(st) { // por dónde va el compás, si este pad está sonando
    if (!edit || !edit.grid) return;
    const on = st >= 0 && act[edit.g] === edit.i;
    edit.grid.querySelectorAll('.pd-eg-c.now').forEach(c => c.classList.remove('now'));
    if (on) edit.grid.querySelectorAll('.pd-eg-c[data-s="' + st + '"]').forEach(c => c.classList.add('now'));
  }
  function edSet(k, s, on) {
    const pat = edPat();
    if (!!pat[k][s] === on) return false;
    if (on) for (const q in pat) if (Array.isArray(pat[q])) pat[q][s] = false; // una sola nota por paso
    pat[k][s] = on;
    edSave(); edCells();
    return true;
  }
  function edGrid() {
    const mel = edit.g === 'm', wrap = h('div', 'pd-eg' + (mel ? '' : ' bass'));
    const rows = mel ? [7, 6, 5, 4, 3, 2, 1, 0].map(d => ({ k: 'm' + d, label: KEYS[(P.key + A.SCALES[P.mode][d % 7]) % 12], color: A.DEG_COLOR[d % 7] }))
      : [{ k: 'o', label: 'Octava' }, { k: 'f', label: 'Quinta' }, { k: 'r', label: 'Tónica' }].map(r => Object.assign(r, { color: GROUPS[1].color }));
    rows.forEach(r => {
      wrap.appendChild(h('span', 'pd-eg-l', r.label));
      for (let s = 0; s < 16; s++) { const c = h('button', 'pd-eg-c' + (s % 4 === 0 ? ' b' : '')); c.dataset.k = r.k; c.dataset.s = s; c.style.setProperty('--c', r.color); c.setAttribute('aria-label', r.label + ', paso ' + (s + 1)); wrap.appendChild(c); }
    });
    let drag = null; // arrastrar por una fila pinta o borra varias casillas seguidas
    const stepAt = (k, x) => { const a = wrap.querySelector('[data-k="' + k + '"][data-s="0"]').getBoundingClientRect(), b = wrap.querySelector('[data-k="' + k + '"][data-s="15"]').getBoundingClientRect(); return Math.min(15, Math.max(0, Math.floor((x - a.left) / ((b.right - a.left) / 16)))); };
    wrap.addEventListener('pointerdown', e => {
      const c = e.target.closest('.pd-eg-c');
      if (!c || drag) return;
      e.preventDefault();
      const k = c.dataset.k, s = +c.dataset.s, on = !edPat()[k][s];
      drag = { id: e.pointerId, k, on, last: s };
      try { wrap.setPointerCapture(e.pointerId); } catch (err) { /* da igual */ }
      if (edSet(k, s, on) && on) edHear(k);
    });
    wrap.addEventListener('pointermove', e => {
      if (!drag || drag.id !== e.pointerId) return;
      const s = stepAt(drag.k, e.clientX);
      if (s === drag.last) return;
      for (let x = Math.min(s, drag.last); x <= Math.max(s, drag.last); x++) edSet(drag.k, x, drag.on);
      drag.last = s;
    });
    const up = e => { if (drag && drag.id === e.pointerId) drag = null; };
    wrap.addEventListener('pointerup', up); wrap.addEventListener('pointercancel', up);
    wrap.addEventListener('click', e => { const c = e.target.closest('.pd-eg-c'); if (c && e.detail === 0) { const on = !edPat()[c.dataset.k][+c.dataset.s]; if (edSet(c.dataset.k, +c.dataset.s, on) && on) edHear(c.dataset.k); } });
    return wrap;
  }
  function closeEdit() {
    const box = root.querySelector('.pd-edit');
    if (box) box.remove();
    edit = null;
  }
  function openEdit(t) {
    setPicking(false);
    closeEdit();
    edit = t;
    const G = GROUPS.find(x => x.id === t.g), key = t.g + t.i, loop = !!G, notes = t.g === 'b' || t.g === 'm';
    const box = h('div', 'pd-edit'), head = h('div', 'pd-edit-head'), ttl = h('div', 'pd-title'), done = h('button', 'pd-btn', 'Cerrar');
    const row = (label, cls) => { const r = h('div', 'pd-er' + (cls ? ' ' + cls : '')); if (label) r.appendChild(h('span', '', label)); return r; };
    const select = (ids, cur, name, pick) => { const sel = document.createElement('select'); ids.forEach(id => { const o = document.createElement('option'); o.value = id; o.textContent = name(id); if (id === cur) o.selected = true; sel.appendChild(o); }); sel.addEventListener('change', () => pick(sel.value)); return sel; };
    ttl.appendChild(h('b', '', loop ? G.name + ' · ' + padInfo(P, t.g, t.i)[0].replace(' ✎', '') : 'Golpe · ' + shotName(P, t.shot))); ttl.appendChild(h('span', '', 'Editar pad'));
    done.addEventListener('click', () => { closeEdit(); if (!T) paintBeat(-1, 0, ''); });
    head.appendChild(ttl);
    if (loop) { t.play = h('button', 'pd-btn'); t.play.addEventListener('click', () => toggleLoop(t.g, t.i)); head.appendChild(t.play); }
    head.appendChild(done);
    box.appendChild(head);
    if (notes) {
      t.grid = edGrid(); box.appendChild(t.grid);
      box.appendChild(h('p', 'pd-kits-note', t.g === 'm' ? 'Toca una casilla para poner o quitar una nota; arrastra por la fila para hacerla larga. Casillas seguidas en la misma fila suenan como una sola nota. Es un compás, que se repite.'
        : 'Cada casilla es una nota que dura hasta la siguiente. Tónica, quinta y octava siguen al acorde de cada compás.'));
    } else box.appendChild(h('p', 'pd-kits-note', t.g === 'd' ? 'Aquí cambias el volumen de esta batería. Para cambiarla golpe a golpe, enciéndela y pulsa «Normal ›».'
      : t.g === 'c' ? 'Aquí cambias el sonido y el volumen de estos acordes. Los acordes y su ritmo se editan con «Normal ›».' : 'El volumen de este golpe.'));
    if (t.g === 'm') {
      const r = row('Sonido'), M = () => P.mels[t.i], W = () => { const E = edW(P); E.m = E.m || {}; return E.m[t.i] = E.m[t.i] || {}; };
      r.appendChild(select(A.MEL_ORDER, M().inst, id => A.INST[id].name, v => { W().inst = v; M().inst = v; A.loadInst(v); store(); paintNames(); }));
      box.appendChild(r);
      const o = row('Octava');
      ['Grave', 'Media', 'Aguda'].forEach((name, n) => { const b = h('button', 'pd-btn', name); b.setAttribute('aria-pressed', M().oct === n ? 'true' : 'false'); b.addEventListener('click', () => { W().oct = n; M().oct = n; store(); o.querySelectorAll('button').forEach((x, j) => x.setAttribute('aria-pressed', j === n ? 'true' : 'false')); edHear('m0'); }); o.appendChild(b); });
      box.appendChild(o);
    } else if (t.g === 'b') {
      const r = row('Sonido');
      r.appendChild(select(A.BASS_ORDER, bassOf(P), id => A.BASS_SOUNDS[id].name + ' (los dos bajos)', v => { edW(P).bass = v; A.loadBass(v); store(); paintNames(); }));
      box.appendChild(r);
    } else if (t.g === 'c') {
      const r = row('Sonido');
      r.appendChild(select(A.INST_ORDER, cInst(P, t.i), id => A.INST[id].name, v => { const E = edW(P); (E.ci = E.ci || {})[t.i] = v; A.loadInst(v); store(); paintNames(); }));
      box.appendChild(r);
    }
    const vr = row('Volumen'), sl = document.createElement('input'), vv = h('b', '', '');
    sl.type = 'range'; sl.min = 0; sl.max = 150; sl.step = 5; sl.value = Math.round(volOf(P, key) * 100); sl.setAttribute('aria-label', 'Volumen de este pad');
    const showVol = () => { vv.textContent = sl.value + ' %'; };
    sl.addEventListener('input', () => { const E = edW(P); E.vol = E.vol || {}; if (+sl.value === 100) delete E.vol[key]; else E.vol[key] = sl.value / 100; showVol(); });
    sl.addEventListener('change', () => { store(); if (t.g === 's') shot(t.shot, t.el, t.i); });
    showVol(); vr.appendChild(sl); vr.appendChild(vv); box.appendChild(vr);
    const br = row('');
    if (notes) { const clr = h('button', 'pd-btn', 'Vaciar'); clr.addEventListener('click', () => { const pat = edPat(); for (const k in pat) if (Array.isArray(pat[k])) pat[k].fill(false); edSave(); edCells(); }); br.appendChild(clr); }
    const reset = h('button', 'pd-btn', 'Como venía');
    reset.addEventListener('click', () => {
      const E = edW(P);
      if (E.vol) delete E.vol[key];
      if (t.g === 'b') { if (E.b) delete E.b[t.i]; delete E.bass; A.loadBass(P.bass); }
      if (t.g === 'm' && E.m) delete E.m[t.i];
      if (t.g === 'c' && E.ci) delete E.ci[t.i];
      store(); applyEdits(P); paintNames();
      P.mels.forEach(m => A.loadInst(m.inst)); P.c.forEach((c, i) => A.loadInst(cInst(P, i)));
      openEdit({ g: t.g, i: t.i, shot: t.shot, el: t.el }); say('Pad como venía de fábrica');
    });
    br.appendChild(reset); box.appendChild(br);
    box.addEventListener('click', e => { if (e.target === box) { closeEdit(); if (!T) paintBeat(-1, 0, ''); } });
    root.appendChild(box);
    if (notes) edCells();
    paintPads();
  }
  function kitSheet() { // elegir con qué batería suena el pack
    const old = root.querySelector('.pd-kits');
    if (old) { old.remove(); return; }
    const box = h('div', 'pd-kits'), list = h('div', 'pd-kits-in');
    box.appendChild(h('b', '', 'Batería de este pack'));
    A.KIT_ORDER.forEach(k => {
      const b = h('button', 'pd-btn', A.KITS[k].name + (k === P.kit ? ' ·' : ''));
      b.setAttribute('aria-pressed', k === kitOf(P) ? 'true' : 'false');
      b.addEventListener('click', () => { cfg.kit[P.id] = k; store(); A.loadKit(k === 'mio' ? P.kit : k); paintKit(); box.remove(); });
      list.appendChild(b);
    });
    box.appendChild(list);
    // tus audios: un kit entero desde Archivos, que sustituye a los golpes del kit en este pack
    const n = Object.keys(A.ownNames()).length, row = h('div', 'pd-kits-in pd-mine'), pick = h('label', 'pd-btn', n ? 'Cargar otros…' : 'Cargar mis audios…'), inp = document.createElement('input');
    inp.type = 'file'; inp.accept = 'audio/*'; inp.multiple = true; inp.className = 'pd-file';
    pick.appendChild(inp);
    inp.addEventListener('change', () => {
      const fs = Array.from(inp.files || []);
      if (!fs.length) return;
      pick.firstChild.nodeValue = 'Leyendo…';
      A.ownKit(fs).then(r => {
        if (r.ok.length) { cfg.kit[P.id] = 'mio'; store(); A.loadKit(P.kit); }
        paintKit(); box.remove();
        say((r.ok.length ? 'Tus ' + r.ok.length + ' audios ya suenan en este pack' : 'No se pudo leer ningún audio (prueba wav, mp3 o m4a)') + (r.ok.length && r.bad.length ? ' · ' + r.bad.length + ' sin leer' : '') + (r.extra ? ' · solo caben 8' : ''));
      });
    });
    box.appendChild(h('b', '', 'Tus audios'));
    row.appendChild(pick);
    box.appendChild(row);
    box.appendChild(h('p', 'pd-kits-note', 'Hasta 8 audios de tu iPhone (wav, mp3, m4a). Van al kit «Grabaciones», cada uno a su pad según el nombre del archivo (kick, snare, hat…), y se quedan solo en este dispositivo.'));
    box.addEventListener('click', e => { if (e.target === box) box.remove(); });
    root.appendChild(box);
  }
  function paintTop() {
    ui.bpm.textContent = bpmOf(P);
    ui.rec.textContent = rec ? '■ Parar grab.' : recBlob ? '⬇ Guardar' : '● Grabar';
    ui.rec.classList.toggle('on', !!rec);
  }
  function say(text) { ui.where.textContent = text; }
  function openPack(id) {
    stopAll(); edit = null; picking = false; root.classList.remove('picking');
    P = resolve(PACKS.find(p => p.id === id) || PACKS[0]);
    applyEdits(P);
    cfg.pack = P.id; store();
    ctx = A.ensureCtx();
    A.loadKit(mineOn(P) ? P.kit : kitOf(P)); A.loadBass(bassOf(P)); A.loadPalmas();
    P.c.forEach((c, i) => A.loadInst(cInst(P, i))); P.mels.forEach(m => A.loadInst(m.inst));
    root.innerHTML = '';
    root.style.setProperty('--pk', P.color);
    ui = { pads: [], dots: [] };
    const top = h('div', 'pd-top'), back = h('button', 'pd-btn', '‹ Packs'), ttl = h('div', 'pd-title'), tempo = h('div', 'pd-tempo'), less = h('button', 'pd-btn', '−'), more = h('button', 'pd-btn', '+');
    ttl.appendChild(h('b', '', P.name)); ttl.appendChild(h('span', '', keyName(P)));
    ui.bpm = h('button', 'pd-bpm');
    ui.bpm.setAttribute('aria-label', 'Marcar el tempo con toques');
    A.tapTempo(ui.bpm, (bpm, n) => {
      if (n < 2) { say('Sigue tocando el número al pulso: con 10 toques queda fino.'); return; }
      cfg.bpm[P.id] = Math.min(190, Math.max(60, Math.round(bpm))); store(); paintTop();
      say(n < 10 ? 'Toque ' + n + ' de 10 · ' + bpmOf(P) + ' bpm' : 'Tempo fijado con tus últimos 10 toques: ' + bpmOf(P) + ' bpm');
    });
    less.setAttribute('aria-label', 'Más lento'); more.setAttribute('aria-label', 'Más rápido');
    const speed = k => { cfg.bpm[P.id] = Math.min(190, Math.max(60, bpmOf(P) + k)); store(); paintTop(); };
    less.addEventListener('click', () => speed(-2)); more.addEventListener('click', () => speed(2));
    back.addEventListener('click', gallery);
    tempo.appendChild(less); tempo.appendChild(ui.bpm); tempo.appendChild(more);
    top.appendChild(back); top.appendChild(ttl); top.appendChild(tempo);
    const grid = h('div', 'pd-grid');
    const loopPad = (G, i) => {
      const info = padInfo(P, G.id, i), b = h('button', 'pd loop');
      b.style.setProperty('--c', G.color);
      const sub = h('span', '', info[1]), name = h('b', '', info[0]), go = () => toggleLoop(G.id, i);
      b.appendChild(h('small', '', G.name)); b.appendChild(name); b.appendChild(sub);
      // sonar, al tocar; abrir el editor, al soltar: si no, ese mismo toque caería sobre el editor recién abierto
      b.addEventListener('pointerdown', e => { e.preventDefault(); if (!picking) go(); });
      b.addEventListener('click', e => { if (picking) openEdit({ g: G.id, i }); else if (e.detail === 0) go(); });
      ui.pads.push({ el: b, g: G.id, i, sub, name });
      return b;
    };
    const shotPad = (s, r) => {
      const b = h('button', 'pd shot');
      const name = h('b', '', shotName(P, s)), go = () => shot(s, b, r);
      b.appendChild(h('small', '', 'Golpe')); b.appendChild(name);
      b.addEventListener('pointerdown', e => { e.preventDefault(); if (!picking) go(); });
      b.addEventListener('click', e => { if (picking) openEdit({ g: 's', i: r, shot: s, el: b }); else if (e.detail === 0) go(); });
      ui.pads.push({ el: b, shot: s, name });
      return b;
    };
    [0, 1, 2].forEach(i => grid.appendChild(loopPad(GROUPS[0], i)));
    [1, 2, 3].forEach((gi, r) => { grid.appendChild(loopPad(GROUPS[gi], 0)); grid.appendChild(loopPad(GROUPS[gi], 1)); grid.appendChild(shotPad(P.shots[r], r)); });
    const info = h('div', 'pd-info'), dots = h('div', 'pd-dots');
    [0, 1, 2, 3].forEach(() => { const d = h('i'); dots.appendChild(d); ui.dots.push(d); });
    ui.where = h('span');
    ui.kit = h('button', 'pd-btn pd-kit');
    ui.kit.addEventListener('click', kitSheet);
    info.appendChild(dots); info.appendChild(ui.where); info.appendChild(ui.kit);
    const bot = h('div', 'pd-bot');
    ui.stop = h('button', 'pd-btn', '■ Parar'); ui.rec = h('button', 'pd-btn', ''); ui.edit = h('button', 'pd-btn pd-editbtn', '✎ Editar'); const toN = h('button', 'pd-btn', 'Normal ›');
    toN.setAttribute('aria-label', 'Abrir en el modo Normal');
    ui.edit.addEventListener('click', () => setPicking(!picking));
    ui.stop.addEventListener('click', stopAll);
    ui.rec.addEventListener('click', recTap);
    toN.addEventListener('click', toNormal);
    bot.appendChild(ui.stop); bot.appendChild(ui.rec); bot.appendChild(ui.edit); bot.appendChild(toN);
    [top, grid, info, bot].forEach(x => root.appendChild(x));
    root.classList.remove('gal');
    paintTop(); paintKit(); paintPads(); paintBeat(-1, 0, '');
  }
  function gallery() {
    stopAll(); recStop(true); edit = null; picking = false; root.classList.remove('picking');
    P = null; ui = null; cfg.pack = null; store();
    root.innerHTML = '';
    root.classList.add('gal');
    const top = h('div', 'pd-top'), back = h('button', 'pd-btn', '‹ Inicio'), ttl = h('div', 'pd-title');
    back.addEventListener('click', () => A.setMode('home'));
    ttl.appendChild(h('b', '', 'Packs')); ttl.appendChild(h('span', '', 'Elige un estilo'));
    top.appendChild(back); top.appendChild(ttl);
    const list = h('div', 'pd-packs');
    PACKS.forEach(p => {
      resolve(p);
      const b = h('button', 'pd-pack');
      b.style.setProperty('--c', p.color);
      b.appendChild(h('b', '', p.name)); b.appendChild(h('span', '', bpmOf(p) + ' bpm · ' + keyName(p)));
      b.appendChild(h('small', '', A.KITS[kitOf(p)].name + ' · ' + A.BASS_SOUNDS[bassOf(p)].name + ' · ' + A.INST[cInst(p, 0)].name));
      b.addEventListener('click', () => openPack(p.id));
      list.appendChild(b);
    });
    root.appendChild(top); root.appendChild(list);
  }
  function toNormal() { // lo que está sonando, a la rejilla del modo normal para editarlo
    const pick = g => (act[g] !== null ? act[g] : g in pend && pend[g] !== null ? pend[g] : null);
    const d = pick('d'), b = pick('b'), c = pick('c'), m = pick('m'), drums = {}, src = P.d[d !== null ? d : 0];
    for (const s in src) { const k = s === 'ps' || s === 'pc' ? 'clap' : s; drums[k] = (drums[k] || []).concat(src[s]); }
    const spec = { name: P.name, bpm: bpmOf(P), swing: P.swing, kit: kitOf(P), base: P.kit, key: P.key, mode: P.mode, drums,
      chords: Object.assign({}, P.c[c !== null ? c : 0], { inst: cInst(P, c !== null ? c : 0) }), chordsOn: c !== null, bass: listsOf(P.bassRows[b !== null ? b : 0]), bassSound: bassOf(P), bassOn: b !== null,
      mel: { pat: P.m[m !== null ? m : 0].pat, inst: P.mels[m !== null ? m : 0].inst, oct: P.mels[m !== null ? m : 0].oct, rows: P.mels[m !== null ? m : 0].pat }, melOn: m !== null }; // con lo que hayas retocado en los pads
    stopAll(); recStop(true);
    A.openPads(spec);
  }
  // Grabar lo que suena (pads y golpes) a un archivo de audio
  function recStop(drop) {
    if (!rec) return;
    const r = rec; rec = null;
    r.stop().then(blob => { if (!drop) recBlob = blob; if (ui && P) { paintTop(); if (!drop) say(blob ? 'Grabado. Toca «Guardar audio».' : 'No se ha grabado nada.'); } });
  }
  function recTap() {
    if (rec) { recStop(false); return; }
    if (recBlob) { const b = recBlob; A.saveBlob(b, 'tumbao-pads').then(msg => { if (msg.startsWith('Guardado')) recBlob = null; paintTop(); say(msg); }); return; }
    ctx = A.ensureCtx();
    rec = ctx && A.masterRecorder();
    if (!rec) { say('Este navegador no deja grabar el audio.'); return; }
    paintTop(); say('Grabando… toca los pads.');
  }

  function init(api, el) {
    A = api; root = el;
    document.addEventListener('visibilitychange', () => { if (document.hidden && T) stopAll(); });
  }
  function enter() { ctx = A.ensureCtx(); if (cfg.pack && PACKS.some(p => p.id === cfg.pack)) openPack(cfg.pack); else gallery(); }
  function leave() { stopAll(); recStop(true); if (root.querySelector('.pd-edit')) closeEdit(); picking = false; }
  const state = () => ({ pack: P && P.id, running: !!T, act: Object.assign({}, act), pend: Object.assign({}, pend), step: T ? T.n : 0 }); // para las pruebas
  window.TumbaoPads = { build: '20261221-editpat1', init, enter, leave, state };
})();
