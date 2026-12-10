// Tumbao · modo manual: un looper. Lo que tocas se graba donde lo tocas, sin cuantizar, y da vueltas.
// Cada nota guarda su sitio como fracción de la vuelta (0..1), así el bucle vale con medida fija o libre.
(function () {
  'use strict';
  const TRACKS = [
    { id: 'd', name: 'Batería', code: 'BAT', color: '#FF5A2E' },
    { id: 'c', name: 'Acordes', code: 'ACR', color: '#FF6AA8' },
    { id: 'b', name: 'Bajo', code: 'BAJ', color: '#4DB5FF' },
    { id: 'm', name: 'Melodía', code: 'MEL', color: '#FFE45C' },
  ];
  const PARTS = ['A', 'B', 'C', 'D'], BAR_OPTS = [0, 1, 2, 4, 8], MAX_EV = 800, FREE_MAX = 90;
  const DRUMS = ['p3', 'p2', 'hato', 'hatc', 'p1', 'clap', 'snare', 'kick'];
  const COLORS = ['Tríadas', 'Séptimas', 'Novenas'], OCT_B = ['Grave', 'Media'], OCT_M = ['Grave', 'Media', 'Aguda'];
  const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const $ = id => document.getElementById(id);

  let A = null, root = null, man = null;

  // ---------- Estado ----------
  function defaults() {
    return { key: 9, mode: 'min', bpm: 90, bars: 2, metro: true, part: 0, track: 'c', kit: 'boom', inst: 'wurli', bass: 'upright', mel: 'flauta',
      color: 1, alt: false, octB: 0, octM: 1, mute: { d: false, c: false, b: false, m: false }, parts: PARTS.map(() => ({ bars: null, len: null, ev: [] })) };
  }
  function cleanEv(e) {
    if (!e || typeof e !== 'object' || !(e.p >= 0 && e.p < 1)) return null;
    const d = num(e.d, 0, 0.98, 0);
    if (e.t === 'd') return DRUMS.includes(e.n) ? { t: 'd', p: e.p, d: 0, n: e.n } : null;
    if (e.t === 'c') return Number.isInteger(e.n) && e.n >= 0 && e.n < 7 ? { t: 'c', p: e.p, d, n: e.n, a: !!e.a } : null;
    if (e.t === 'b' || e.t === 'm') return Number.isInteger(e.n) && e.n >= 0 && e.n < 8 ? { t: e.t, p: e.p, d, n: e.n, o: Math.round(num(e.o, 0, 2, e.t === 'b' ? 0 : 1)) } : null;
    return null;
  }
  function sanitize(raw) {
    const d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    d.key = Math.round(num(raw.key, 0, 11, d.key)); d.mode = raw.mode === 'maj' ? 'maj' : 'min';
    d.bpm = Math.round(num(raw.bpm, 50, 200, d.bpm)); d.bars = BAR_OPTS.includes(raw.bars) ? raw.bars : d.bars; d.metro = raw.metro !== false;
    d.part = Math.round(num(raw.part, 0, 3, 0)); d.track = ['d', 'c', 'b', 'm'].includes(raw.track) ? raw.track : 'c';
    for (const k of ['kit', 'inst', 'bass', 'mel']) if (typeof raw[k] === 'string') d[k] = raw[k].slice(0, 20);
    d.color = Math.round(num(raw.color, 0, 2, 1)); d.alt = !!raw.alt; d.octB = Math.round(num(raw.octB, 0, 1, 0)); d.octM = Math.round(num(raw.octM, 0, 2, 1));
    for (const t of TRACKS) d.mute[t.id] = !!(raw.mute && raw.mute[t.id]);
    if (Array.isArray(raw.parts)) d.parts = PARTS.map((_, i) => {
      const p = raw.parts[i] || {}, ev = [];
      for (const e of Array.isArray(p.ev) ? p.ev.slice(0, MAX_EV) : []) { const x = cleanEv(e); if (x) ev.push(x); }
      ev.sort((a, b) => a.p - b.p);
      const bars = [1, 2, 4, 8].includes(p.bars) ? p.bars : null;
      return { bars, len: !bars && p.len > 0.3 && p.len <= FREE_MAX ? +p.len : null, ev };
    });
    return d;
  }
  function fixSounds() { // por si un tema guardado trae un sonido que ya no existe
    if (!A.KITS[man.kit]) man.kit = 'boom';
    if (!A.INST_ORDER.includes(man.inst)) man.inst = 'wurli';
    if (!A.BASS_SOUNDS[man.bass]) man.bass = 'upright';
    if (!A.MEL_ORDER.includes(man.mel)) man.mel = 'flauta';
  }
  const save = () => { A.state.man = man; A.save(); };
  const loadSounds = () => { A.loadKit(man.kit); A.loadInst(man.inst); A.loadInst(man.mel); A.loadBass(man.bass); };

  // ---------- Sonido ----------
  const cfg = alt => ({ key: man.key, mode: alt ? (man.mode === 'maj' ? 'min' : 'maj') : man.mode, color: man.color, inst: man.inst });
  const bassMidi = (n, o) => A.fold(man.key, 28) + A.SCALES[man.mode][n % 7] + 12 * Math.floor(n / 7) + 12 * o;
  const melMidi = (n, o) => A.melMidi({ key: man.key, mode: man.mode, oct: o, inst: man.mel }, n);
  function sound(e, t, dur) { // devuelve las voces, para poder cortarlas al soltar
    if (e.t === 'd') { A.playDrum(e.n, t, man.kit); return []; }
    if (e.t === 'c') return A.playVoicing(A.voicing(e.n, cfg(e.a)), t, dur, man.inst);
    if (e.t === 'b') return [A.bassNote(bassMidi(e.n, e.o), t, dur, man.bass)];
    return [A.melNote(melMidi(e.n, e.o), t, dur, man.mel)];
  }

  // ---------- Motor del bucle ----------
  let run = null;        // el bucle sonando: { part, len, t0 (cuándo empezó esta vuelta), cyc, idx, bi, rec, snap, next }
  let free = null;       // bucle libre aún sin medida: { wait, t0, ev, part, timer }
  let timer = 0, raf = 0, undo = [], sounding = [], note = '', noteTimer = 0;
  let audio = null, audioBlob = null, audioT0 = 0, audioTick = 0;
  const held = new Map(); // dedo -> { ev, voices, t, el }
  const barLen = () => 240 / man.bpm;
  // Cada parte guarda su medida al grabarse: en compases (sigue al tempo) o en segundos (bucle libre). Las vacías usan la del botón «Bucle».
  const barsOf = P => P.bars || (P.len ? 0 : man.bars);
  const lenOf = P => (barsOf(P) ? barsOf(P) * barLen() : P.len);
  const curPart = () => man.parts[run ? run.part : man.part];
  const say = (text, ms) => { note = text; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note = ''; renderHint(); }, ms || 4500); renderHint(); };
  function pushUndo(i) {
    undo.push({ i, bars: man.parts[i].bars, len: man.parts[i].len, ev: man.parts[i].ev.map(e => Object.assign({}, e)) });
    if (undo.length > 15) undo.shift();
  }
  function reindex() { // tras tocar la lista o el tempo: por dónde sigue el secuenciador
    if (!run) return;
    const hor = A.ctx.currentTime + 0.12, ev = man.parts[run.part].ev;
    let i = ev.findIndex(e => run.t0 + e.p * run.len >= hor);
    run.idx = i < 0 ? ev.length : i;
    run.bi = Math.max(0, Math.ceil((hor - run.t0) / (60 / man.bpm)));
  }
  function tick() {
    if (!run) return;
    const now = A.ctx.currentTime, hor = now + 0.12;
    sounding = sounding.filter(s => s.end > now);
    for (let guard = 0; guard < 6; guard++) {
      const ev = man.parts[run.part].ev, len = run.len;
      if (run.bars) { // claqueta en cada tiempo
        const bd = 60 / man.bpm, nb = run.bars * 4;
        while (run.bi < nb && run.t0 + run.bi * bd < hor) { if (man.metro && run.t0 + run.bi * bd > now - 0.02) A.click(run.t0 + run.bi * bd, run.bi % 4 === 0); run.bi++; }
      }
      while (run.idx < ev.length && run.t0 + ev[run.idx].p * len < hor) {
        const e = ev[run.idx++], t = run.t0 + e.p * len;
        if (e._skip === run.cyc || man.mute[e.t] || t < now - 0.06) continue; // lo recién tocado ya sonó en directo
        const dur = Math.max(e.t === 'c' ? 0.16 : 0.09, e.d * len);
        for (const v of sound(e, t, dur)) if (v) sounding.push({ v, end: t + dur + 0.6 });
      }
      if (run.t0 + len >= hor) break;
      run.t0 += len; run.cyc++; run.idx = 0; run.bi = 0; run.snap = false; // la vuelta siguiente; cada vuelta grabada es una capa
      if (run.next !== null && run.next !== run.part) {
        const P2 = man.parts[run.next];
        if (!lenOf(P2)) P2.len = len; // una parte nueva y libre hereda la medida
        run.part = man.part = run.next;
        setTimeout(() => { renderAll(); save(); }, Math.max(0, (run.t0 - now) * 1000));
      }
      run.next = null;
      run.bars = barsOf(man.parts[run.part]); run.len = lenOf(man.parts[run.part]);
      if (run.rec) save();
    }
  }
  function frame() { draw(); raf = (run || (free && !free.wait)) ? requestAnimationFrame(frame) : 0; }
  function startRun(rec, at) {
    A.whenRunning(() => {
      if (run) return;
      const P = man.parts[man.part], len = lenOf(P), ctx = A.ctx;
      if (!len) return;
      for (const p of man.parts) for (const e of p.ev) delete e._skip;
      let t0 = at || ctx.currentTime + 0.08;
      if (rec && barsOf(P) && !at) { // un compás de claqueta antes de grabar
        const bd = 60 / man.bpm;
        for (let i = 0; i < 4; i++) A.click(t0 + i * bd, i === 0);
        t0 += 4 * bd;
        setTimeout(renderHint, (t0 - ctx.currentTime) * 1000 + 40);
      }
      run = { part: man.part, len, bars: barsOf(P), t0, cyc: 0, idx: 0, bi: 0, rec: !!rec, snap: false, next: null };
      timer = setInterval(tick, 25);
      tick();
      if (!raf) raf = requestAnimationFrame(frame);
      renderAll();
    });
  }
  function stopRun() {
    if (!run) return;
    clearInterval(timer);
    const wasRec = run.rec;
    run = null;
    sounding.forEach(s => A.release(s.v, 0.05)); sounding = [];
    for (const p of man.parts) for (const e of p.ev) delete e._skip;
    if (wasRec) save();
    renderAll();
  }
  function recEv(ev, now) { // apunta la nota en su sitio exacto de la vuelta
    const rel = now - run.t0, len = run.len, P = man.parts[run.part];
    if (rel < -0.25) return false; // todavía es la claqueta de entrada
    if (P.ev.length >= MAX_EV) { say('Esta parte está llena. Deshaz o vacía algo para seguir grabando.'); return false; }
    if (!run.snap) { pushUndo(run.part); run.snap = true; }
    if (!P.bars && !P.len) { P.bars = run.bars; renderOpts(); } // la parte se queda con la medida con la que se grabó
    ev.p = Math.min(0.9995, Math.max(0, rel < 0 ? 1 + rel / len : rel / len)); // un pelín antes del «uno» cuenta como final de vuelta
    ev.d = ev.t === 'd' ? 0 : Math.min(0.9, 0.3 / len);
    ev._skip = rel < 0 ? run.cyc - 1 : run.cyc;
    let i = P.ev.findIndex(x => x.p > ev.p);
    if (i < 0) i = P.ev.length;
    P.ev.splice(i, 0, ev);
    if (rel >= 0 && i < run.idx) run.idx++;
    return true;
  }
  // Bucle libre: sin tempo ni compases. La vuelta empieza con la primera nota y acaba donde pulses «Cerrar bucle».
  function startFree() {
    A.whenRunning(() => {
      if (run || free) return;
      free = { wait: true, t0: 0, ev: [], part: man.part, timer: 0 };
      renderAll();
    });
  }
  function closeFree(cancel) {
    const f = free;
    if (!f) return;
    clearTimeout(f.timer);
    free = null;
    if (cancel || f.wait || !f.ev.length) { renderAll(); return; }
    const now = A.ctx.currentTime, len = Math.min(FREE_MAX, Math.max(0.4, now - f.t0)), P = man.parts[f.part];
    pushUndo(f.part);
    P.len = len; P.bars = null;
    for (const e of f.ev) {
      const dur = e._absd === undefined ? now - (f.t0 + e._abs) : e._absd;
      e.p = Math.min(0.9995, e._abs / len); e.d = e.t === 'd' ? 0 : Math.min(0.98, Math.max(0.005, dur / len));
      delete e._abs; delete e._absd;
      P.ev.push(e);
    }
    P.ev.sort((a, b) => a.p - b.p);
    save();
    startRun(false, now); // y sigue dando vueltas desde ya
    say('Bucle cerrado: ' + len.toFixed(1) + ' s por vuelta. Pulsa Grabar para tocar encima.');
  }

  // ---------- Tocar los pads ----------
  function padEv(el) {
    const t = man.track, n = el.dataset.n;
    if (t === 'd') return { t, p: 0, d: 0, n };
    if (t === 'c') return { t, p: 0, d: 0, n: +n, a: man.alt };
    return { t, p: 0, d: 0, n: +n, o: t === 'b' ? man.octB : man.octM };
  }
  function padDown(el, e) {
    e.preventDefault();
    if (held.has(e.pointerId)) return;
    const h = { ev: null, voices: [], t: 0, el };
    held.set(e.pointerId, h);
    el.classList.add('down');
    A.whenRunning(() => {
      const now = A.ctx.currentTime, ev = padEv(el);
      h.t = now;
      h.voices = sound(ev, now, ev.t === 'd' ? 0 : 8).filter(Boolean);
      if (!held.has(e.pointerId)) { h.voices.forEach(v => A.release(v, 0.25)); h.voices = []; } // el dedo ya se levantó
      if (free) {
        if (free.wait) { // la primera nota pone el bucle en marcha
          free.wait = false; free.t0 = now;
          free.timer = setTimeout(() => closeFree(), FREE_MAX * 1000);
          if (!raf) raf = requestAnimationFrame(frame);
          renderAll();
        }
        if (free.ev.length < MAX_EV) { ev._abs = now - free.t0; free.ev.push(ev); h.ev = ev; }
      } else if (run && run.rec && recEv(ev, now)) h.ev = ev;
      if (!run && !free) draw();
    });
  }
  function padUp(id) {
    const h = held.get(id);
    if (!h) return;
    held.delete(id);
    h.el.classList.remove('down');
    h.voices.forEach(v => A.release(v, 0.09));
    if (!h.ev || !A.ctx) return;
    const dur = A.ctx.currentTime - h.t;
    if (h.ev._abs !== undefined) h.ev._absd = dur; // aún sin medida
    else if (run) h.ev.d = Math.min(0.98, Math.max(0.005, dur / run.len));
  }

  // ---------- Botones ----------
  function onRec() {
    if (free) { closeFree(); return; }
    if (run) { run.rec = !run.rec; run.snap = false; if (!run.rec) save(); renderAll(); return; }
    if (!lenOf(man.parts[man.part])) { startFree(); return; }
    startRun(true);
  }
  function onPlay() {
    if (free) { closeFree(true); return; }
    if (run) { stopRun(); return; }
    if (!lenOf(man.parts[man.part])) { say('Este bucle libre aún no tiene medida: pulsa Grabar y toca.'); return; }
    startRun(false);
  }
  function onUndo() {
    const u = undo.pop();
    if (!u) { say('No hay nada que deshacer.'); return; }
    const P = man.parts[u.i];
    P.ev = u.ev; P.len = u.len; P.bars = u.bars || null;
    if (run && run.part === u.i) { if (!lenOf(P)) stopRun(); else { run.bars = barsOf(P); run.len = lenOf(P); reindex(); } }
    save(); renderAll();
    say('Deshecho en la parte ' + PARTS[u.i] + '.');
  }
  function setPart(i) {
    if (free) return;
    if (run) { run.next = i === run.part ? null : i; renderParts(); return; }
    man.part = i; save(); renderAll();
  }
  function setBpm(v) {
    v = Math.min(200, Math.max(50, Math.round(v)));
    if (v === man.bpm) return;
    if (run && run.bars) { // sigue por donde iba, a la nueva velocidad
      const pos = (A.ctx.currentTime - run.t0) / run.len;
      man.bpm = v; run.len = lenOf(man.parts[run.part]); run.t0 = A.ctx.currentTime - pos * run.len;
      reindex();
    } else man.bpm = v;
    $('m-bpm').textContent = man.bpm; save();
  }
  function cycleBars() {
    if (free) closeFree(true);
    const i = run ? run.part : man.part, P = man.parts[i];
    if (P.bars || P.len) { // ya grabada: se alarga al doble repitiendo lo que hay, para variar la segunda mitad
      if (P.bars ? P.bars >= 8 : P.len * 2 > FREE_MAX) { say('La parte ' + PARTS[i] + ' ya no puede alargarse más. Para otra medida usa una parte vacía.'); return; }
      if (P.ev.length * 2 > MAX_EV) { say('Hay demasiadas notas para doblar esta parte.'); return; }
      pushUndo(i);
      const first = P.ev.map(e => { const c = Object.assign({}, e, { p: e.p / 2, d: e.d / 2 }); delete c._skip; return c; });
      P.ev = first.concat(first.map(e => Object.assign({}, e, { p: e.p + 0.5 })));
      if (P.bars) P.bars *= 2; else P.len *= 2;
      if (run) { run.bars = barsOf(P); run.len = lenOf(P); reindex(); }
      save(); renderAll();
      say('Parte ' + PARTS[i] + ' al doble: ' + (P.bars ? P.bars + ' compases' : P.len.toFixed(1) + ' s') + ', con lo grabado repetido. Graba encima para variar la segunda mitad.', 6000);
      return;
    }
    if (run) stopRun();
    man.bars = BAR_OPTS[(BAR_OPTS.indexOf(man.bars) + 1) % BAR_OPTS.length];
    save(); renderAll();
    say(man.bars ? 'Bucle de ' + (man.bars === 1 ? '1 compás' : man.bars + ' compases') + ' a ' + man.bpm + '. Hay claqueta para guiarte, pero nada se cuantiza.'
      : 'Bucle libre: sin tempo ni claqueta. Empieza con tu primera nota y acaba donde pulses «Cerrar bucle».', 6000);
  }
  function copyPart() {
    const src = man.parts[man.part];
    if (!src.ev.length) { say('Esta parte está vacía: no hay nada que copiar.'); return; }
    let to = -1;
    for (let k = 1; k < 4; k++) { const j = (man.part + k) % 4; if (!man.parts[j].ev.length) { to = j; break; } }
    if (to < 0) { say('No queda ninguna parte vacía. Vacía una y vuelve a copiar.'); return; }
    pushUndo(to);
    man.parts[to] = { bars: src.bars, len: src.len, ev: src.ev.map(e => { const c = Object.assign({}, e); delete c._skip; return c; }) };
    save();
    setPart(to);
    say('Copiada en la parte ' + PARTS[to] + '. Cámbiala para hacer una variación.');
  }
  function wipePart() {
    const P = man.parts[man.part];
    if (!P.ev.length && !P.len && !P.bars) { say('La parte ' + PARTS[man.part] + ' ya está vacía.'); return; }
    if (run) stopRun();
    pushUndo(man.part);
    P.ev = []; P.len = null; P.bars = null;
    save(); renderAll();
    say('Parte ' + PARTS[man.part] + ' vaciada. «Deshacer» la recupera.');
  }
  function clearTrack(t) {
    const P = man.parts[run ? run.part : man.part], n = P.ev.filter(e => e.t === t).length;
    if (!n) { say('Esa pista está vacía en esta parte.'); return; }
    pushUndo(run ? run.part : man.part);
    P.ev = P.ev.filter(e => e.t !== t);
    reindex(); save(); renderAll();
    say('Pista borrada (' + n + (n === 1 ? ' nota' : ' notas') + '). «Deshacer» la recupera.');
  }
  function cycleSound() {
    const next = (list, cur) => list[(list.indexOf(cur) + 1) % list.length];
    if (man.track === 'd') man.kit = next(A.KIT_ORDER, man.kit);
    else if (man.track === 'c') man.inst = next(A.INST_ORDER, man.inst);
    else if (man.track === 'b') man.bass = next(A.BASS_ORDER, man.bass);
    else man.mel = next(A.MEL_ORDER, man.mel);
    loadSounds(); save(); renderSound(); renderPads();
  }
  function onOpt2() {
    if (man.track === 'c') man.color = (man.color + 1) % 3;
    else if (man.track === 'b') man.octB = (man.octB + 1) % 2;
    else if (man.track === 'm') man.octM = (man.octM + 1) % 3;
    save(); renderSound(); renderPads();
  }
  // Sacar audio: graba lo que suena mientras tocas, hasta que lo pares
  function onAudio() {
    if (audioBlob) { const b = audioBlob; A.saveBlob(b, 'tumbao-manual').then(msg => { if (msg.startsWith('Guardado')) audioBlob = null; renderAudio(); say(msg, 6000); }); return; }
    if (audio) {
      const a = audio;
      audio = null; clearInterval(audioTick);
      a.stop().then(blob => { audioBlob = blob; renderAudio(); say(blob ? 'Audio listo. Toca «Guardar audio».' : 'No se ha grabado nada.'); });
      renderAudio();
      return;
    }
    A.whenRunning(() => {
      audio = A.masterRecorder();
      if (!audio) { say('Este navegador no deja grabar el sonido de la página.'); return; }
      audioT0 = Date.now();
      audioTick = setInterval(renderAudio, 1000);
      renderAudio();
      say('Grabando el sonido. Toca y, cuando acabes, pulsa «Parar audio». No cambies de app mientras tanto.', 7000);
    });
  }

  // ---------- Pantalla ----------
  function build() {
    root.innerHTML = '<div class="mode-in man-in">'
      + '<header class="top"><h1 class="mark" id="m-home" role="button" tabindex="0" aria-label="Volver al inicio"><span class="back" aria-hidden="true">‹</span>Manual</h1>'
      + '<div class="stepper" role="group" aria-label="Tempo"><button class="nudge" id="m-bpm-down" aria-label="Bajar el tempo">−</button><button class="mid" id="m-bpm-tap" aria-label="Marcar el tempo con toques"><span id="m-bpm"></span><small>bpm · tap</small></button><button class="nudge" id="m-bpm-up" aria-label="Subir el tempo">+</button></div></header>'
      + '<div class="m-trans"><button class="btn m-rec" id="m-rec" aria-pressed="false"><i class="dot" aria-hidden="true"></i><span></span></button><button class="btn m-play" id="m-play"></button><button class="btn" id="m-undo">Deshacer</button></div>'
      + '<div class="opts four"><button class="opt" id="m-bars"><small class="cap">Bucle</small><span></span></button><button class="opt" id="m-metro"><small class="cap">Claqueta</small><span></span></button>'
      + '<button class="opt" id="m-key"><small class="cap">Tono</small><span></span></button><button class="opt" id="m-mode"><small class="cap">Modo</small><span></span></button></div>'
      + '<div class="m-parts" role="group" aria-label="Partes">' + PARTS.map((p, i) => '<button class="m-part" data-i="' + i + '" aria-pressed="false">' + p + '</button>').join('')
      + '<button class="m-act" id="m-copy">Copiar</button><button class="m-act" id="m-wipe">Vaciar</button></div>'
      + '<div class="m-tracks"><div class="m-labs">' + TRACKS.map(t => '<button class="m-lab" data-t="' + t.id + '" aria-pressed="false" style="--c:' + t.color + '"><i></i>' + t.code + '</button>').join('') + '</div>'
      + '<canvas id="m-cv" aria-hidden="true"></canvas>'
      + '<div class="m-side">' + TRACKS.map(t => '<div><button class="m-mute" data-t="' + t.id + '" aria-pressed="false" aria-label="Silenciar ' + t.name + '">M</button><button class="m-clr" data-t="' + t.id + '" aria-label="Borrar la pista de ' + t.name + '">×</button></div>').join('') + '</div></div>'
      + '<p class="m-hint" id="m-hint" aria-live="polite"></p>'
      + '<div class="opts" id="m-snd"><button class="opt" id="m-sound"><small class="cap"></small><span></span></button><button class="opt" id="m-opt2"><small class="cap"></small><span></span></button><button class="opt" id="m-alt" aria-pressed="false"><small class="cap">Acordes</small><span></span></button></div>'
      + '<div class="pads" id="m-pads"></div>'
      + '<button class="btn m-audio" id="m-audio"></button>'
      + '</div>';
    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('m-home', () => A.setMode('home'));
    $('m-home').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); A.setMode('home'); } });
    on('m-rec', onRec); on('m-play', onPlay); on('m-undo', onUndo);
    on('m-bars', cycleBars);
    on('m-metro', () => { man.metro = !man.metro; save(); renderOpts(); });
    on('m-key', () => { man.key = (man.key + 1) % 12; save(); renderOpts(); renderPads(); renderSound(); });
    on('m-mode', () => { man.mode = man.mode === 'maj' ? 'min' : 'maj'; save(); renderOpts(); renderPads(); renderSound(); });
    on('m-copy', copyPart); on('m-wipe', wipePart);
    on('m-sound', cycleSound); on('m-opt2', onOpt2);
    on('m-alt', () => { man.alt = !man.alt; save(); renderSound(); renderPads(); });
    on('m-audio', onAudio);
    for (const [id, step] of [['m-bpm-down', -1], ['m-bpm-up', 1]]) { // un toque: de uno en uno; mantenido: corre
      let rep = 0;
      const end = () => { clearInterval(rep); rep = 0; };
      $(id).addEventListener('pointerdown', e => { e.preventDefault(); setBpm(man.bpm + step); let n = 0; end(); rep = setInterval(() => { if (++n > 3) setBpm(man.bpm + step * (n > 20 ? 5 : 1)); }, 110); });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) $(id).addEventListener(ev, end);
    }
    A.tapTempo($('m-bpm-tap'), (bpm, n) => {
      if (!man.bars) { say('El bucle libre no tiene tempo. Elige compases en «Bucle» para marcarlo.'); return; }
      if (n < 2) { say('Sigue tocando el número al pulso: con 10 toques queda fino.'); return; }
      setBpm(bpm);
      say(n < 10 ? 'Toque ' + n + ' de 10 · ' + man.bpm + ' bpm' : 'Tempo fijado con tus últimos 10 toques: ' + man.bpm + ' bpm');
    });
    root.querySelectorAll('.m-part').forEach(b => b.addEventListener('click', () => setPart(+b.dataset.i)));
    root.querySelectorAll('.m-lab').forEach(b => b.addEventListener('click', () => { man.track = b.dataset.t; save(); renderTracks(); renderSound(); renderPads(); renderHint(); }));
    root.querySelectorAll('.m-mute').forEach(b => b.addEventListener('click', () => { man.mute[b.dataset.t] = !man.mute[b.dataset.t]; save(); renderTracks(); }));
    root.querySelectorAll('.m-clr').forEach(b => b.addEventListener('click', () => clearTrack(b.dataset.t)));
    const pads = $('m-pads');
    pads.addEventListener('pointerdown', e => { const b = e.target.closest('.pad'); if (b) padDown(b, e); });
    pads.addEventListener('contextmenu', e => e.preventDefault());
    for (const ev of ['pointerup', 'pointercancel']) window.addEventListener(ev, e => padUp(e.pointerId));
    window.addEventListener('resize', () => { if (!root.hidden) draw(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden && !root.hidden && (run || free) && !audio) { if (free) closeFree(true); stopRun(); } });
  }
  const keyName = () => A.noteName(man.key, man);
  function renderOpts() {
    const P = curPart(), nb = barsOf(P), fixed = !!(P.bars || P.len);
    $('m-bpm').textContent = nb ? man.bpm : '—';
    root.querySelector('.stepper').classList.toggle('off', !nb);
    $('m-bars').firstChild.textContent = fixed ? 'Bucle ×2' : 'Bucle';
    $('m-bars').lastChild.textContent = nb ? nb + ' comp.' : P.len ? P.len.toFixed(1) + ' s' : 'Libre';
    $('m-metro').lastChild.textContent = !nb ? 'No hay' : man.metro ? 'Suena' : 'Callada';
    $('m-metro').disabled = !nb;
    $('m-key').lastChild.textContent = keyName();
    $('m-mode').lastChild.textContent = man.mode === 'maj' ? 'Mayor' : 'Menor';
  }
  function renderTransport() {
    const rec = $('m-rec'), on = !!(free || (run && run.rec));
    rec.setAttribute('aria-pressed', on ? 'true' : 'false');
    rec.lastChild.textContent = free ? (free.wait ? 'Cancelar' : 'Cerrar bucle') : run ? (run.rec ? 'Dejar de grabar' : 'Grabar encima') : 'Grabar';
    $('m-play').textContent = run || free ? '■ Parar' : '▶ Tocar';
    $('m-play').classList.toggle('on', !!(run || free));
  }
  function renderParts() {
    const cur = run ? run.part : man.part;
    root.querySelectorAll('.m-part').forEach(b => {
      const i = +b.dataset.i;
      b.setAttribute('aria-pressed', i === cur ? 'true' : 'false');
      b.classList.toggle('has', man.parts[i].ev.length > 0);
      b.classList.toggle('next', !!run && run.next === i);
    });
  }
  function renderTracks() {
    root.querySelectorAll('.m-lab').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === man.track ? 'true' : 'false'));
    root.querySelectorAll('.m-mute').forEach(b => b.setAttribute('aria-pressed', man.mute[b.dataset.t] ? 'true' : 'false'));
    draw();
  }
  function renderSound() {
    const t = man.track, s = $('m-sound'), o = $('m-opt2'), alt = $('m-alt');
    s.firstChild.textContent = t === 'd' ? 'Kit' : 'Sonido';
    s.lastChild.textContent = t === 'd' ? A.KITS[man.kit].name : t === 'c' ? A.INST[man.inst].name : t === 'b' ? A.BASS_SOUNDS[man.bass].name : A.INST[man.mel].name;
    o.hidden = t === 'd'; alt.hidden = t !== 'c';
    o.firstChild.textContent = t === 'c' ? 'Color' : 'Octava';
    o.lastChild.textContent = t === 'c' ? COLORS[man.color] : t === 'b' ? OCT_B[man.octB] : OCT_M[man.octM];
    alt.setAttribute('aria-pressed', man.alt ? 'true' : 'false');
    alt.lastChild.textContent = man.alt ? 'Prestados' : 'Del tono';
    $('m-snd').className = 'opts' + (t === 'd' ? ' one' : t === 'c' ? '' : ' two');
  }
  function renderPads() {
    const box = $('m-pads'), t = man.track;
    held.forEach((h, id) => padUp(id));
    box.innerHTML = '';
    const add = (n, color, big, small, cls) => {
      const b = document.createElement('button');
      b.className = 'pad' + (cls ? ' ' + cls : ''); b.dataset.n = n; b.style.setProperty('--c', color);
      b.innerHTML = '<b></b><small></small>'; b.firstChild.textContent = big; b.lastChild.textContent = small || '';
      b.setAttribute('aria-label', big + (small ? ' ' + small : ''));
      box.appendChild(b);
    };
    if (t === 'd') for (const sl of A.PAD_ORDER) { const k = A.KITS[man.kit].slots[sl]; add(sl, A.SLOT_COLOR[sl], k[0], k[2] || ''); }
    else if (t === 'c') { const c = cfg(man.alt); for (let d = 0; d < 7; d++) { const info = A.chordInfo(d, c); add(d, A.DEG_COLOR[d], info.name, info.roman, 'chord'); } }
    else for (let d = 0; d < 8; d++) {
      const pc = (man.key + A.SCALES[man.mode][d % 7]) % 12;
      add(d, A.DEG_COLOR[d % 7], A.noteName(pc, man), d === 7 ? 'octava' : d === 0 ? 'tónica' : (d + 1) + 'ª', 'chord');
    }
  }
  function renderAudio() {
    const b = $('m-audio');
    if (audioBlob) b.textContent = 'Guardar audio';
    else if (audio) { const s = Math.floor((Date.now() - audioT0) / 1000); b.textContent = '■ Parar audio · ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
    else b.textContent = '● Grabar el audio de lo que suena';
    b.classList.toggle('on', !!audio); b.classList.toggle('ready', !!audioBlob);
  }
  function renderHint() {
    const P = man.parts[run ? run.part : man.part], name = TRACKS.find(t => t.id === man.track).name.toLowerCase(), letter = PARTS[run ? run.part : man.part];
    let text = note;
    if (!text) {
      if (free) text = free.wait ? 'Toca cuando quieras: el bucle empieza con tu primera nota. Luego pulsa «Cerrar bucle» justo donde deba dar la vuelta.' : 'Grabando el primer bucle. Pulsa «Cerrar bucle» donde quieras que vuelva a empezar.';
      else if (run && run.rec) text = A.ctx && A.ctx.currentTime < run.t0 ? 'Claqueta de entrada: un compás y empiezas a tocar.' : 'Grabando ' + name + ' encima, tal cual lo tocas. Cada vuelta es una capa: «Deshacer» quita la última.';
      else if (run) text = 'Sonando la parte ' + letter + '. Toca encima sin grabar, o pulsa «Grabar encima». Otra letra cambia de parte al acabar la vuelta.';
      else if (!P.ev.length) text = 'Elige pista (BAT, ACR, BAJ, MEL), pulsa Grabar y toca los pads. Se queda grabado donde lo toques, sin cuantizar.';
      else text = 'Parte ' + letter + ': ' + P.ev.length + (P.ev.length === 1 ? ' nota' : ' notas') + '. Tocar la reproduce; Grabar añade otra capa en ' + name + '.';
    }
    $('m-hint').textContent = text;
  }
  function renderAll() { renderOpts(); renderTransport(); renderParts(); renderTracks(); renderSound(); renderHint(); renderAudio(); }

  // ---------- Dibujo de las pistas: cada nota donde cayó de verdad ----------
  let css = null;
  function draw() {
    const cv = $('m-cv');
    if (!cv || root.hidden) return;
    const w = cv.clientWidth, h = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    if (!css) { const s = getComputedStyle(root); css = { cell: s.getPropertyValue('--cell').trim() || '#D5DCE7', beat: s.getPropertyValue('--cell-beat').trim() || '#BFC9D8', ink: s.getPropertyValue('--ink').trim() || '#14172B', bg: s.getPropertyValue('--bg').trim() || '#E8ECF2' }; }
    const g = cv.getContext('2d'), rowH = h / 4, gap = 3, now = A.ctx ? A.ctx.currentTime : 0;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    let evs, scale = 1, pos = -1;
    const gridBars = barsOf(curPart());
    if (free) { // todavía sin medida: la cinta va creciendo
      const el = free.wait ? 0 : now - free.t0;
      scale = Math.max(6, el * 1.15);
      evs = free.ev.map(e => ({ t: e.t, n: e.n, a: e.a, p: e._abs / scale, d: (e._absd === undefined ? (e.t === 'd' ? 0 : now - free.t0 - e._abs) : e._absd) / scale }));
      pos = free.wait ? -1 : el / scale;
    } else {
      evs = man.parts[run ? run.part : man.part].ev;
      if (run) { const r = (now - run.t0) / run.len; pos = r < 0 ? (r > -0.12 / run.len ? 1 + r : -1) : r % 1; }
    }
    TRACKS.forEach((T, k) => {
      const y = k * rowH, ih = rowH - gap;
      g.globalAlpha = 1;
      g.fillStyle = css.cell;
      g.beginPath(); g.roundRect ? g.roundRect(0, y, w, ih, 6) : g.rect(0, y, w, ih); g.fill();
      if (gridBars && !free) { // la rejilla solo orienta: las notas no se pegan a ella
        const nb = gridBars * 4;
        g.fillStyle = css.beat;
        for (let i = 1; i < nb; i++) g.fillRect(Math.round(i / nb * w) - (i % 4 ? 0.5 : 1), y, i % 4 ? 1 : 2, ih);
      }
      if (T.id === man.track) { g.strokeStyle = css.ink; g.lineWidth = 2; g.beginPath(); g.roundRect ? g.roundRect(1, y + 1, w - 2, ih - 2, 5) : g.rect(1, y + 1, w - 2, ih - 2); g.stroke(); }
      g.globalAlpha = man.mute[T.id] ? 0.3 : 1;
      for (const e of evs) {
        if (e.t !== T.id) continue;
        const x = e.p * w;
        if (T.id === 'd') {
          const s = DRUMS.indexOf(e.n), sh = (ih - 6) / 8;
          g.fillStyle = A.SLOT_COLOR[e.n]; g.fillRect(x - 1, y + 3 + s * sh, 3.5, Math.max(2.5, sh));
          continue;
        }
        const len = Math.max(4, e.d * w), top = T.id === 'c' ? y + 4 : y + 3 + (7 - e.n) * (ih - 11) / 7, hh = T.id === 'c' ? ih - 8 : 5;
        g.fillStyle = A.DEG_COLOR[e.n % 7];
        g.fillRect(x, top, Math.min(len, w - x), hh);
        if (x + len > w && !free) g.fillRect(0, top, x + len - w, hh); // la nota sigue al dar la vuelta
        if (e.a) { g.strokeStyle = css.ink; g.lineWidth = 1.5; g.strokeRect(x + 0.75, top + 0.75, Math.max(2, Math.min(len, w - x) - 1.5), hh - 1.5); }
      }
    });
    g.globalAlpha = 1;
    if (pos >= 0) { g.fillStyle = run && run.rec || free ? '#D91F3C' : css.ink; g.fillRect(Math.min(w - 2, pos * w), 0, 2, h - gap); }
  }

  // ---------- Entrar y salir ----------
  function init(api, el) { A = api; root = el; man = sanitize(A.state.man); fixSounds(); build(); }
  function enter() {
    man = A.state.man = sanitize(A.state.man); // puede haber cambiado al abrir un tema guardado
    fixSounds(); undo = []; css = null; note = '';
    loadSounds();
    renderPads(); renderAll();
    requestAnimationFrame(draw);
  }
  function leave() {
    if (free) closeFree(true);
    stopRun();
    held.forEach((h, id) => padUp(id));
    if (audio) { const a = audio; audio = null; clearInterval(audioTick); a.stop(); }
    save();
  }
  window.TumbaoManual = { sanitize, init, enter, leave };
})();
