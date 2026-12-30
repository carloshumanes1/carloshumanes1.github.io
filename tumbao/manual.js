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
  const PARTS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], BAR_OPTS = [0, 1, 2, 4, 8], MAX_EV = 800, FREE_MAX = 90, VOL_MIN = 0.1, VOL_MAX = 1.5;
  const SLIDES = ['glide', 'step', 'no'], SLIDE_NAME = { glide: 'Continua', step: 'A saltos', no: 'No' }, GLIDE_TC = 0.045, HOLD = 30; // al deslizar el dedo de un pad a otro
  const DRUMS = ['p3', 'p2', 'hato', 'hatc', 'p1', 'clap', 'snare', 'kick'];
  const COLORS = ['Tríadas', 'Séptimas', 'Novenas'], OCT_B = ['Grave', 'Media'], OCT_M = ['Grave', 'Media', 'Aguda'];
  const num = (v, lo, hi, d) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
  const $ = id => document.getElementById(id);

  let A = null, root = null, man = null;
  const MODE_IDS = ['maj', 'min', 'dor', 'mix', 'lid', 'har', 'phr', 'fla', 'ara', 'gyp', 'loc', 'alt', 'aug', 'eni', 'per']; // los modos de SCALES (index.html); aquí aparte porque lo guardado se revisa antes de arrancar

  // ---------- Estado ----------
  function defaults() {
    return { key: 9, key0: 9, mode: 'min', bpm: 90, bars: 2, metro: true, mv: 1, part: 0, track: 'c', kit: 'boom', inst: 'wurli', bass: 'upright', mel: 'flauta',
      color: 1, alt: false, octB: 0, octM: 1, slide: 'glide', nx: 'grid', nxv: 2, mute: { d: false, c: false, b: false, m: false }, parts: PARTS.map(() => ({ bars: null, len: null, ev: [] })) };
  }
  function cleanEv(e) {
    if (!e || typeof e !== 'object' || !(e.p >= 0 && e.p < 1)) return null;
    const d = num(e.d, 0, 0.98, 0);
    let x = null;
    if (e.t === 'd') x = DRUMS.includes(e.n) ? { t: 'd', p: e.p, d: 0, n: e.n } : null;
    else if (e.t === 'c') x = Number.isInteger(e.n) && e.n >= 0 && e.n < 7 ? { t: 'c', p: e.p, d, n: e.n, a: !!e.a } : null;
    else if (e.t === 'b' || e.t === 'm') x = Number.isInteger(e.n) && e.n >= 0 && e.n < 8 ? { t: e.t, p: e.p, d, n: e.n, o: Math.round(num(e.o, 0, 2, e.t === 'b' ? 0 : 1)) } : null;
    if (x && x.t === 'd') { if (typeof e.kit === 'string') x.kit = e.kit.slice(0, 20); }
    else if (x) { // cómo se grabó: tono, modo, sonido y, en los acordes, color
      if (Number.isInteger(e.k) && e.k >= 0 && e.k < 12) x.k = e.k;
      if (MODE_IDS.includes(e.md)) x.md = e.md;
      if (typeof e.s === 'string') x.s = e.s.slice(0, 20);
      if (x.t === 'c' && Number.isInteger(e.c) && e.c >= 0 && e.c < 3) x.c = e.c;
    }
    if (x && e.g && x.t !== 'd') x.g = 1; // ligada a la nota anterior: se llegó a ella deslizando el dedo, sin volver a atacar
    if (x && typeof e.v === 'number' && e.v !== 1) x.v = num(e.v, VOL_MIN, VOL_MAX, 1); // volumen de la nota; sin él suena al 100 %
    return x;
  }
  // Movimiento del filtro de cada pista dentro de la vuelta: puntos [sitio (0..1), filtro (0..100)]
  const AUTO_MAX = 400;
  function cleanAuto(raw) {
    const out = { d: [], c: [], b: [], m: [] };
    if (raw && typeof raw === 'object') for (const t of Object.keys(out)) if (Array.isArray(raw[t])) {
      for (const q of raw[t].slice(0, AUTO_MAX)) if (Array.isArray(q) && q[0] >= 0 && q[0] < 1 && q[1] >= 0 && q[1] <= 100) out[t].push([+(+q[0]).toFixed(4), Math.round(q[1])]);
      out[t].sort((a, b) => a[0] - b[0]);
    }
    return out;
  }
  const autoOf = (P, t) => (P && P.auto && P.auto[t]) || [];
  const hasAuto = P => ['d', 'c', 'b', 'm'].some(t => autoOf(P, t).length > 0);
  function autoAt(list, pos) { // el filtro en un punto de la vuelta, entre el punto de antes y el de después (da la vuelta)
    const n = list.length;
    if (!n) return null;
    if (n === 1) return list[0][1];
    let i = 0;
    while (i < n && list[i][0] <= pos) i++;
    const a = list[(i - 1 + n) % n], b = list[i % n];
    const pa = i === 0 ? a[0] - 1 : a[0], pb = i === n ? b[0] + 1 : b[0], k = pb > pa ? (pos - pa) / (pb - pa) : 0;
    return a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, k));
  }
  const cleanName = n => (typeof n === 'string' ? n.replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 14) : '');
  function sanitize(raw) {
    const d = defaults();
    if (!raw || typeof raw !== 'object') return d;
    d.key = Math.round(num(raw.key, 0, 11, d.key)); d.key0 = Math.round(num(raw.key0, 0, 11, d.key)); d.mode = MODE_IDS.includes(raw.mode) ? raw.mode : 'min';
    d.bpm = Math.round(num(raw.bpm, 50, 200, d.bpm)); d.bars = BAR_OPTS.includes(raw.bars) ? raw.bars : d.bars; d.metro = raw.metro !== false; d.mv = [0, 1, 2].includes(raw.mv) ? raw.mv : 1;
    d.voz = raw.voz && raw.voz.dur > 0.2 ? { dur: +raw.voz.dur, mode: raw.voz.mode === 'seq' ? 'seq' : 'part', part: Math.round(num(raw.voz.part, 0, PARTS.length - 1, 0)), bpm: Math.round(num(raw.voz.bpm, 50, 200, d.bpm)), vol: num(raw.voz.vol, 0, 1.5, 1), id: +raw.voz.id || 0 } : null;
    d.part = Math.round(num(raw.part, 0, PARTS.length - 1, 0)); d.track = ['d', 'c', 'b', 'm'].includes(raw.track) ? raw.track : 'c';
    for (const k of ['kit', 'inst', 'bass', 'mel']) if (typeof raw[k] === 'string') d[k] = raw[k].slice(0, 20);
    d.color = Math.round(num(raw.color, 0, 2, 1)); d.alt = !!raw.alt; d.octB = Math.round(num(raw.octB, 0, 1, 0)); d.octM = Math.round(num(raw.octM, 0, 2, 1));
    d.slide = SLIDES.includes(raw.slide) ? raw.slide : 'glide';
    d.nx = raw.nxv === 2 && raw.nx === 'live' ? 'live' : 'grid'; // por defecto, a Hacer tema por patrones; «tal cual» solo si se ha elegido desde que es así
    d.nxv = 2;
    for (const t of TRACKS) d.mute[t.id] = !!(raw.mute && raw.mute[t.id]);
    if (Array.isArray(raw.parts)) d.parts = PARTS.map((_, i) => {
      const p = raw.parts[i] || {}, ev = [];
      for (const e of Array.isArray(p.ev) ? p.ev.slice(0, MAX_EV) : []) { const x = cleanEv(e); if (x) ev.push(x); }
      ev.sort((a, b) => a.p - b.p);
      const bars = [1, 2, 4, 8].includes(p.bars) ? p.bars : null;
      return { bars, len: !bars && p.len > 0.3 && p.len <= FREE_MAX ? +p.len : null, ev, name: cleanName(p.name), auto: cleanAuto(p.auto) };
    });
    pin(d);
    return d;
  }
  // Lo grabado se queda como se grabó. Cada nota lleva su tono, su modo, su sonido (o su kit) y su color; lo que falte se rellena con lo de ahora.
  // Así cambiar el Tono, el Kit o el Sonido solo afecta a lo que se toque a partir de entonces, y todo convive.
  const trackSound = (M, t) => (t === 'c' ? M.inst : t === 'b' ? M.bass : M.mel);
  function pinEv(M, e) {
    if (e.t === 'd') { if (!e.kit) e.kit = M.kit; return e; }
    if (!Number.isInteger(e.k)) e.k = M.key;
    if (!e.md) e.md = M.mode;
    if (!e.s) e.s = trackSound(M, e.t);
    if (e.t === 'c' && !Number.isInteger(e.c)) e.c = M.color;
    return e;
  }
  function pin(M) { for (const p of M.parts) for (const e of p.ev) pinEv(M, e); }
  function fixSounds() { // por si un tema guardado trae un sonido que ya no existe
    if (!A.KITS[man.kit]) man.kit = 'boom';
    if (!A.INST_ORDER.includes(man.inst)) man.inst = 'wurli';
    if (!A.BASS_SOUNDS[man.bass]) man.bass = 'upright';
    if (!A.MEL_ORDER.includes(man.mel)) man.mel = 'flauta';
    for (const p of man.parts) for (const e of p.ev) { // y lo mismo nota a nota
      if (e.t === 'd') { if (!A.KITS[e.kit]) e.kit = man.kit; }
      else if (e.t === 'b') { if (!A.BASS_SOUNDS[e.s]) e.s = man.bass; }
      else if (!A.INST[e.s]) e.s = e.t === 'c' ? man.inst : man.mel;
    }
  }
  const save = () => { A.state.man = man; A.save(); };
  function loadSounds() { // los de ahora y los de todo lo grabado
    A.loadKit(man.kit); A.loadInst(man.inst); A.loadInst(man.mel); A.loadBass(man.bass);
    const seen = new Set();
    for (const p of man.parts) for (const e of p.ev) {
      const id = e.t + ':' + (e.t === 'd' ? e.kit : e.s);
      if (seen.has(id)) continue;
      seen.add(id);
      if (e.t === 'd') { if (A.KITS[e.kit]) A.loadKit(e.kit); } else if (e.t === 'b') { if (A.BASS_SOUNDS[e.s]) A.loadBass(e.s); } else if (A.INST[e.s]) A.loadInst(e.s);
    }
  }

  // ---------- Sonido ----------
  const cap = t => t.charAt(0).toUpperCase() + t.slice(1);
  const cfg = alt => ({ key: man.key, mode: alt ? A.otherMode(man.mode) : man.mode, color: man.color, inst: man.inst });
  // Cada nota suena con lo que lleva apuntado
  const kOf = e => (Number.isInteger(e.k) ? e.k : man.key), mdOf = e => e.md || man.mode, sOf = e => e.s || trackSound(man, e.t);
  const cfgE = e => { const md = mdOf(e); return { key: kOf(e), mode: e.a ? A.otherMode(md) : md, color: Number.isInteger(e.c) ? e.c : man.color, inst: sOf(e) }; };
  const bassMidi = e => A.fold(kOf(e), 28) + A.SCALES[mdOf(e)][e.n % 7] + 12 * Math.floor(e.n / 7) + 12 * e.o;
  const melMidi = e => A.melMidi({ key: kOf(e), mode: mdOf(e), oct: e.o, inst: sOf(e) }, e.n);
  const evVol = e => (typeof e.v === 'number' ? e.v : 1);
  function sound(e, t, dur) { // devuelve las voces, para poder cortarlas al soltar
    const v = evVol(e);
    if (e.t === 'd') { A.playDrum(e.n, t, e.kit || man.kit, false, undefined, v); return []; }
    if (e.t === 'c') return A.playVoicing(A.voicing(e.n, cfgE(e)), t, dur, sOf(e), v);
    if (e.t === 'b') return [A.bassNote(bassMidi(e), t, dur, sOf(e), v)];
    return [A.melNote(melMidi(e), t, dur, sOf(e), v)];
  }
  // Deslizar: las notas que da cada pad, en el mismo orden que sus voces, y cuánto hay que mover cada voz para ir de un pad a otro
  const midis = e => (e.t === 'c' ? A.voicing(e.n, cfgE(e)).all : [e.t === 'b' ? bassMidi(e) : melMidi(e)]);
  const centsTo = (from, to) => { const a = midis(from), b = midis(to); return a.map((x, i) => (b[Math.min(i, b.length - 1)] - x) * 100); };
  function chainOf(ev, i, len) { // las notas ligadas que siguen a esta: suenan como una sola que va cambiando de altura
    const out = [];
    let cur = ev[i];
    for (let j = i + 1; j < ev.length; j++) {
      const x = ev[j];
      if (x.p > cur.p + cur.d + 0.05 / len) break;
      if (x.g && x.t === cur.t && Math.abs(cur.p + cur.d - x.p) * len < 0.03) { out.push(x); cur = x; }
    }
    return out;
  }

  const MV = [0.35, 1, 2.4]; // volumen de la claqueta: floja, media, fuerte
  // Solo: oír una pista (o un único instrumento, desde el editor) sin lo demás. No se guarda: al salir vuelve todo.
  let solo = null; // { t, snd, ed }
  const heard = e => (solo ? e.t === solo.t && (!solo.snd || edSnd(e) === solo.snd) : !man.mute[e.t]);
  const trackHeard = t => (solo ? t === solo.t : !man.mute[t]);
  function setSolo(v) { solo = v; sounding.forEach(s => A.release(s.v, 0.05)); sounding = []; renderTracks(); if (ed) edRender(); }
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
    undo.push({ i, auto: cleanAuto(man.parts[i].auto), name: man.parts[i].name || '', bars: man.parts[i].bars, len: man.parts[i].len, ev: man.parts[i].ev.map(e => Object.assign({}, e)) });
    if (undo.length > 15) undo.shift();
  }
  function reindex() { // tras tocar la lista o el tempo: por dónde sigue el secuenciador
    if (!run) return;
    const hor = A.ctx.currentTime + 0.12, ev = man.parts[run.part].ev;
    let i = ev.findIndex(e => run.t0 + e.p * run.len >= hor);
    run.idx = i < 0 ? ev.length : i;
    run.bi = Math.max(0, Math.ceil((hor - run.t0) / (60 / man.bpm)));
  }
  // Filtro automatizado: mientras suena el bucle, cada pista sigue el movimiento grabado en la parte; con el dedo en la barra, manda el dedo y se graba
  let autoShow = false, autoHold = null, autoLive = {}, autoSeen = -1;
  const loopPos = now => { if (!run) return -1; const r = (now - run.t0) / run.len; return r < 0 ? -1 : r % 1; };
  function autoTick(now) {
    const pos = loopPos(now);
    if (pos < 0) return;
    const P = man.parts[run.part];
    if (autoHold && autoHold.rec !== false) autoWrite(P, pos);
    for (const T of TRACKS) {
      const t = T.id;
      if (autoHold && autoHold.t === t) continue;
      const list = autoOf(P, t);
      if (list.length) { A.fxLive(FXK[t], autoAt(list, pos) / 100); autoLive[t] = true; }
      else if (autoLive[t]) { A.fxLive(FXK[t], null); autoLive[t] = false; }
    }
    if (autoShow && !autoHold) renderAuto(pos);
  }
  function autoWrite(P, pos) { // lo que va pasando bajo el dedo sustituye a lo que hubiera en ese trozo de la vuelta
    const h = autoHold, t = h.t;
    if (!h.rec) { pushUndo(run.part); h.rec = true; h.last = pos; h.add = -1; h.part = run.part; }
    if (h.part !== run.part) { h.part = run.part; h.last = pos; h.add = -1; }
    if (!P.auto) P.auto = cleanAuto(null);
    const a = h.last, wrap = pos < a;
    let list = P.auto[t].filter(q => (wrap ? !(q[0] > a || q[0] <= pos) : !(q[0] > a && q[0] <= pos)));
    const d = h.add < 0 ? 1 : (pos - h.add + 1) % 1;
    if (d >= 1 / 256 || h.v !== h.vAdd) { list.push([+pos.toFixed(4), h.v]); h.add = pos; h.vAdd = h.v; }
    list.sort((x, y) => x[0] - y[0]);
    if (list.length > AUTO_MAX) list = list.filter((q, i) => i % 2 === 0);
    P.auto[t] = list; h.last = pos; h.n = (h.n || 0) + 1;
  }
  function autoStop() { autoLive = {}; A.fxLiveOff(); }
  function tick() {
    if (!run) return;
    const now = A.ctx.currentTime, hor = now + 0.12;
    autoTick(now);
    sounding = sounding.filter(s => s.end > now);
    for (let guard = 0; guard < 6; guard++) {
      const ev = man.parts[run.part].ev, len = run.len;
      if (run.bars) { // claqueta en cada tiempo
        const bd = 60 / man.bpm, nb = run.bars * 4;
        while (run.bi < nb && run.t0 + run.bi * bd < hor) { if (man.metro && run.t0 + run.bi * bd > now - 0.02) A.click(run.t0 + run.bi * bd, run.bi % 4 === 0, MV[man.mv]); run.bi++; }
      }
      while (run.idx < ev.length && run.t0 + ev[run.idx].p * len < hor) {
        const e = ev[run.idx++], t = run.t0 + e.p * len;
        if (e._skip === run.cyc || e._gl === run.cyc || !heard(e) || t < now - 0.06) continue; // lo recién tocado ya sonó en directo; lo ligado ya va dentro de la nota anterior
        let dur = Math.max(e.t === 'c' ? 0.16 : 0.09, e.d * len);
        const chain = e.t === 'd' ? [] : chainOf(ev, run.idx - 1, len);
        if (chain.length) { const z = chain[chain.length - 1]; dur = Math.max(dur, (z.p + z.d - e.p) * len); }
        const vs = sound(e, t, dur);
        for (const x of chain) { x._gl = run.cyc; A.bend(vs, centsTo(e, x), run.t0 + x.p * len, GLIDE_TC); }
        for (const v of vs) if (v) sounding.push({ v, end: t + dur + 0.6 });
      }
      if (run.t0 + len >= hor) break;
      run.t0 += len; run.cyc++; run.idx = 0; run.bi = 0; run.snap = false; // la vuelta siguiente; cada vuelta grabada es una capa
      if (run.seq && !run.rec && run.next === null) { const n = seqNext(run.part); if (n !== run.part) run.next = n; } // seguido: toca la siguiente parte con algo
      if (run.next !== null && run.next !== run.part) {
        const P2 = man.parts[run.next];
        if (!lenOf(P2)) P2.len = len; // una parte nueva y libre hereda la medida
        run.part = man.part = run.next;
        setTimeout(() => { renderAll(); save(); }, Math.max(0, (run.t0 - now) * 1000));
      }
      run.next = null;
      run.bars = barsOf(man.parts[run.part]); run.len = lenOf(man.parts[run.part]);
      vzLap();
      if (run.rec) save();
    }
  }
  const pickWin = P => { const len = lenOf(P), b = barsOf(P); return len ? (b ? Math.min(0.12, 0.6 * len / (b * 16)) : 0.08) / len : 0; }; // menos de media semicorchea antes del final, en fracción de vuelta
  const pickups = P => { const w = pickWin(P); return P.ev.filter(e => heard(e) && 1 - e.p <= w); };
  function frame() { draw(); raf = (run || (free && !free.wait)) ? requestAnimationFrame(frame) : 0; }
  // Seguido: las partes que tienen algo suenan una detrás de otra, y al acabar la última vuelve la primera
  const seqOk = j => man.parts[j].ev.length > 0 && lenOf(man.parts[j]) > 0;
  const seqNext = i => { for (let k = 1; k <= PARTS.length; k++) { const j = (i + k) % PARTS.length; if (seqOk(j)) return j; } return i; };
  const seqFirst = () => { for (let j = 0; j < PARTS.length; j++) if (seqOk(j)) return j; return -1; };
  const seqList = () => PARTS.filter((L, j) => seqOk(j));
  function onSeq() {
    if (free) return;
    if (run && run.seq) { stopRun(); return; }
    if (run && run.rec) { say('Para de grabar antes de ponerlas seguidas.'); return; }
    const f = seqFirst(), L = seqList();
    if (f < 0) { say('Todavía no hay nada grabado en ninguna parte.'); return; }
    const tail = L.length > 1 ? 'Suenan seguidas las partes ' + L.join(', ') + '; al acabar la ' + L[L.length - 1] + ' vuelve la ' + L[0] + '. «Parar» corta.' : 'Solo la parte ' + L[0] + ' tiene algo: graba en otra (o usa «Copiar a…») para oírlas seguidas.';
    if (run) { run.seq = true; renderParts(); say('Desde aquí siguen seguidas. ' + tail, 7000); return; }
    man.part = f; renderAll();
    startRun(false, undefined, true);
    say(tail, 7000);
  }
  // ---------- Voz en Manual: una toma de micro encima de una parte en bucle o de todas seguidas ----------
  const VZ_KEY = 'manual-voz', VZ_MAX = 180;
  let vz = { raw: null, buf: null, src: null, g: null, end: 0, mic: null, armed: null, mode: 'part', note: '', busy: '' };
  function vzBuf() {
    if (vz.buf || !vz.raw || !A.ctx) return vz.buf;
    const x = new Int16Array(vz.raw.pcm), b = A.ctx.createBuffer(1, x.length, vz.raw.sr), y = b.getChannelData(0);
    for (let i = 0; i < x.length; i++) y[i] = x[i] / 32767;
    return (vz.buf = b);
  }
  function vzStop() { if (vz.src) { try { vz.src.stop(); } catch (e) { /* ya paró */ } vz.src = null; } }
  function vzStart(t0) { // la voz, por su volumen, a la salida (entra en «Grabar audio»)
    if (!man.voz || vz.mic || !vzBuf()) return;
    vzStop();
    const ctx = A.ctx, now = ctx.currentTime, late = Math.max(0, now - t0);
    if (late >= vz.buf.duration) return;
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = vz.buf; g.gain.value = man.voz.vol; src.connect(g).connect(A.master);
    src.start(Math.max(t0, now), late);
    src.onended = () => { if (vz.src === src) vz.src = null; };
    vz.src = src; vz.g = g; vz.end = t0 + vz.buf.duration;
  }
  const vzFits = () => !!(run && man.voz && (man.voz.mode === 'seq' ? run.seq && run.part === seqFirst() : !run.seq && run.part === man.voz.part));
  function vzLap() { // empieza una vuelta: la voz vuelve a entrar con su parte (o con la primera, si va con todas seguidas)
    if (!vzFits()) return;
    if (man.voz.mode === 'seq' || !vz.src || vz.end <= run.t0 + 0.05) vzStart(run.t0);
  }
  function startRun(rec, at, seq) {
    A.whenRunning(() => {
      if (run) return;
      const P = man.parts[man.part], len = lenOf(P), ctx = A.ctx;
      if (!len) return;
      A.applyFx(man.bpm);
      for (const p of man.parts) for (const e of p.ev) { delete e._skip; delete e._gl; }
      let t0 = at || ctx.currentTime + 0.08;
      if (rec && barsOf(P) && !at) { // un compás de claqueta antes de grabar
        const bd = 60 / man.bpm;
        for (let i = 0; i < 4; i++) A.click(t0 + i * bd, i === 0, man.metro ? MV[man.mv] : 1);
        t0 += 4 * bd;
        setTimeout(renderHint, (t0 - ctx.currentTime) * 1000 + 40);
      }
      if (!at) { // lo tocado un pelín antes del «1» está guardado al final de la vuelta: al arrancar suena como entrada, igual que al dar la vuelta
        const pk = pickups(P);
        if (pk.length) {
          const lead = Math.max(...pk.map(e => (1 - e.p) * len));
          if (t0 - lead < ctx.currentTime + 0.04) t0 = ctx.currentTime + 0.04 + lead;
          for (const e of pk) { const dur = Math.max(e.t === 'c' ? 0.16 : 0.09, e.d * len), vs = sound(e, t0 - (1 - e.p) * len, dur); for (const v of vs) if (v) sounding.push({ v, end: t0 + dur + 0.6 }); }
        }
      }
      run = { part: man.part, len, bars: barsOf(P), t0, cyc: 0, idx: 0, bi: 0, rec: !!rec, snap: false, next: null, seq: !!seq };
      vzLap();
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
    if (autoHold && autoHold.rec) save();
    if (autoHold) autoHold.rec = false; // el dedo sigue en la barra, pero ya no hay vuelta en la que grabar
    run = null;
    autoStop();
    vzStop();
    if (vz.mic) vzFinish();
    sounding.forEach(s => A.release(s.v, 0.05)); sounding = [];
    for (const p of man.parts) for (const e of p.ev) { delete e._skip; delete e._gl; }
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
  function padEv(el) { // la nota de un pad, con el tono, el sonido y el kit de ahora apuntados
    const t = man.track, n = el.dataset.n;
    if (t === 'd') return { t, p: 0, d: 0, n, kit: man.kit };
    if (t === 'c') return pinEv(man, { t, p: 0, d: 0, n: +n, a: man.alt });
    return pinEv(man, { t, p: 0, d: 0, n: +n, o: t === 'b' ? man.octB : man.octM });
  }
  function recLive(h, ev, now) { // apunta lo que se toca: en el bucle libre que se está midiendo o en la vuelta que se graba
    if (free) {
      if (free.wait) { // la primera nota pone el bucle en marcha
        free.wait = false; free.t0 = now;
        free.timer = setTimeout(() => closeFree(), FREE_MAX * 1000);
        if (!raf) raf = requestAnimationFrame(frame);
        renderAll();
      }
      if (free.ev.length < MAX_EV) { ev._abs = now - free.t0; free.ev.push(ev); h.ev = ev; }
    } else if (run && run.rec && recEv(ev, now)) h.ev = ev;
  }
  function endEv(h, now, exact) { // la nota apuntada dura hasta aquí
    if (!h.ev) return;
    const dur = now - h.t;
    if (h.ev._abs !== undefined) h.ev._absd = dur; // aún sin medida
    else if (run) h.ev.d = Math.min(0.98, Math.max(exact ? 0.0005 : 0.005, dur / run.len));
    h.ev = null;
  }
  function padDown(el, e) {
    e.preventDefault();
    if (held.has(e.pointerId)) return;
    const h = { ev: null, voices: [], t: 0, el, first: null, born: 0 };
    held.set(e.pointerId, h);
    el.classList.add('down');
    A.whenRunning(() => {
      const now = A.ctx.currentTime, ev = padEv(h.el);
      h.t = h.born = now; h.first = ev;
      h.voices = sound(ev, now, ev.t === 'd' ? 0 : HOLD).filter(Boolean);
      if (!held.has(e.pointerId)) { h.voices.forEach(v => A.release(v, 0.25)); h.voices = []; } // el dedo ya se levantó
      recLive(h, ev, now);
      if (!run && !free) draw();
    });
  }
  // Deslizar el dedo, sin levantarlo, hasta otro pad. «Continua»: las mismas voces se van a las notas del pad nuevo, sin volver a atacar.
  // «A saltos»: el pad nuevo suena de nuevo. Lo grabado guarda el enlace (g) para que el bucle lo repita igual.
  function padSlide(e) {
    const h = held.get(e.pointerId);
    if (!h || !h.first || man.track === 'd' || man.slide === 'no' || h.first.t !== man.track) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY), el = hit && hit.closest ? hit.closest('.pad') : null;
    if (!el || el === h.el || el.parentNode !== $('m-pads')) return;
    const now = A.ctx.currentTime, ev = padEv(el);
    const fades = man.track === 'c' ? !A.INST[man.inst].sus : man.track === 'm' ? !A.INST[man.mel].sus : man.bass === 'upright'; // sonidos que se apagan solos (piano, guitarra, contrabajo…)
    if (man.slide === 'glide' && h.voices.some(v => !v.done) && now - h.born < (fades ? 2.5 : HOLD - 0.6)) { // las voces siguen vivas: se deslizan
      A.bend(h.voices, centsTo(h.first, ev), now, GLIDE_TC);
      if (h.ev) ev.g = 1;
      endEv(h, now, true);
    } else { // a saltos, o la nota ya se había apagado: suena de nuevo
      h.voices.forEach(v => A.release(v, 0.06));
      endEv(h, now);
      h.first = ev; h.born = now;
      h.voices = sound(ev, now, HOLD).filter(Boolean);
    }
    h.t = now;
    recLive(h, ev, now);
    h.el.classList.remove('down'); h.el = el; el.classList.add('down');
    if (!run && !free) draw();
  }
  function padUp(id) {
    const h = held.get(id);
    if (!h) return;
    held.delete(id);
    h.el.classList.remove('down');
    h.voices.forEach(v => A.release(v, 0.09));
    if (A.ctx) endEv(h, A.ctx.currentTime);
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
    P.ev = u.ev; P.len = u.len; P.bars = u.bars || null; P.name = u.name || ''; P.auto = cleanAuto(u.auto);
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
    $('m-bpm').textContent = man.bpm; A.applyFx(man.bpm); save();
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
  function renderCp() {
    const src = man.parts[man.part];
    $('m-cp-title').querySelector('span').textContent = 'Parte ' + PARTS[man.part] + (src.name ? ' · ' + src.name : '');
    $('m-cp-grid').innerHTML = PARTS.map((L, i) => '<button data-i="' + i + '"' + (i === man.part ? ' disabled' : '') + ' class="' + (man.parts[i].ev.length ? 'has' : '') + '"><b>' + L + '</b><small></small></button>').join('');
    $('m-cp-grid').querySelectorAll('button').forEach((b, i) => {
      const P = man.parts[i], n = P.ev.length;
      b.lastChild.textContent = i === man.part ? 'esta' : n ? (P.name || (n + (n === 1 ? ' nota' : ' notas'))) : 'vacía';
    });
    $('m-cp-info').textContent = src.ev.length + (src.ev.length === 1 ? ' nota' : ' notas') + ' con sus instrumentos y el movimiento del filtro. Las partes con borde naranja ya tienen algo: si eliges una, se sustituye; «Deshacer» lo recupera.';
  }
  function openCp() {
    if (free || (run && run.rec)) { say('Para de grabar antes de copiar.'); return; }
    held.forEach((h, id) => padUp(id));
    renderCp();
    $('m-cp-back').hidden = false; $('m-cp-sheet').hidden = false;
  }
  function closeCp() { $('m-cp-back').hidden = true; $('m-cp-sheet').hidden = true; }
  function copyPart(to) {
    const src = man.parts[man.part];
    if (!src.ev.length) { say('Esta parte está vacía: no hay nada que copiar.'); return; }
    if (to === undefined && !root.classList.contains('tut-on')) { openCp(); return; } // se elige a cuál; en el tutorial va sola a la primera vacía
    if (to === undefined) {
      to = -1;
      for (let k = 1; k < PARTS.length; k++) { const j = (man.part + k) % PARTS.length; if (!man.parts[j].ev.length) { to = j; break; } }
      if (to < 0) { say('No queda ninguna parte vacía. Vacía una y vuelve a copiar.'); return; }
    }
    if (to === man.part) return;
    const had = man.parts[to].ev.length > 0;
    pushUndo(to);
    man.parts[to] = { bars: src.bars, len: src.len, ev: src.ev.map(e => { const c = Object.assign({}, e); delete c._skip; return c; }), auto: cleanAuto(src.auto) };
    save();
    const from = PARTS[man.part];
    setPart(to);
    say('Parte ' + from + ' copiada en la ' + PARTS[to] + (had ? ', que tenía otra cosa: «Deshacer» la recupera.' : '. Cámbiala para hacer una variación.') + (run ? ' Entra al acabar la vuelta.' : ''));
  }
  function wipePart() {
    const P = man.parts[man.part];
    if (!P.ev.length && !P.len && !P.bars) { say('La parte ' + PARTS[man.part] + ' ya está vacía.'); return; }
    if (run) stopRun();
    pushUndo(man.part);
    P.ev = []; P.len = null; P.bars = null; P.name = ''; P.auto = cleanAuto(null);
    save(); renderAll();
    say('Parte ' + PARTS[man.part] + ' vaciada. «Deshacer» la recupera.');
  }
  function clearTrack(t) {
    const P = man.parts[run ? run.part : man.part], n = P.ev.filter(e => e.t === t).length;
    if (!n) { say('Esa pista está vacía en esta parte.'); return; }
    pushUndo(run ? run.part : man.part);
    P.ev = P.ev.filter(e => e.t !== t);
    if (P.auto) P.auto[t] = []; // y el movimiento de su filtro
    reindex(); save(); renderAll();
    say('Pista borrada (' + n + (n === 1 ? ' nota' : ' notas') + '). «Deshacer» la recupera.');
  }
  const soundName = (t, id) => (t === 'd' ? A.KITS[id] : t === 'b' ? A.BASS_SOUNDS[id] : A.INST[id]).name;
  const curSound = t => (t === 'd' ? man.kit : trackSound(man, t));
  const evSound = e => (e.t === 'd' ? e.kit : e.s);
  const others = (t, test) => man.parts[man.part].ev.filter(e => e.t === t && test(e)); // lo grabado en esta parte que no va como lo de ahora
  function cycleSound() {
    const next = (list, cur) => list[(list.indexOf(cur) + 1) % list.length], t = man.track;
    if (t === 'd') man.kit = next(A.KIT_ORDER, man.kit);
    else if (t === 'c') man.inst = next(A.INST_ORDER, man.inst);
    else if (t === 'b') man.bass = next(A.BASS_ORDER, man.bass);
    else man.mel = next(A.MEL_ORDER, man.mel);
    loadSounds(); save(); renderSound(); renderPads();
    const old = others(t, e => evSound(e) !== curSound(t));
    if (old.length) say('Lo grabado sigue con ' + [...new Set(old.map(e => soundName(t, evSound(e))))].join(', ') + '. Lo que toques ahora suena con ' + soundName(t, curSound(t)) + '. Mantén pulsado «' + (t === 'd' ? 'Kit' : 'Sonido') + '» para pasarlo todo.', 7000);
  }
  function soundToAll() { // mantener pulsado Kit o Sonido: lo grabado de esta pista en esta parte pasa al de ahora
    const t = man.track, old = others(t, e => evSound(e) !== curSound(t)), name = TRACKS.find(x => x.id === t).name.toLowerCase();
    if (!old.length) { say('Todo lo grabado de ' + name + ' en esta parte ya suena con ' + soundName(t, curSound(t)) + '.'); return; }
    pushUndo(man.part);
    for (const e of others(t, () => true)) { if (t === 'd') e.kit = man.kit; else e.s = curSound(t); }
    save(); draw();
    say('Lo grabado de ' + name + ' en la parte ' + PARTS[man.part] + ' pasa a ' + soundName(t, curSound(t)) + '. «Deshacer» lo devuelve.', 6000);
  }
  function keyToAll() { // lo grabado en esta parte pasa al tono de ahora
    const old = man.parts[man.part].ev.filter(e => e.t !== 'd' && (e.k !== man.key || e.md !== man.mode));
    if (!old.length) return;
    pushUndo(man.part);
    for (const e of old) { e.k = man.key; e.md = man.mode; }
    save(); draw(); renderKey();
    say('La parte ' + PARTS[man.part] + ' entera pasa a ' + keyName() + ' ' + A.modeName(man.mode) + '. «Deshacer» lo devuelve.', 6000);
  }
  function keyNote() { // tras cambiar de tono o de modo: lo grabado no se mueve
    const old = man.parts[man.part].ev.filter(e => e.t !== 'd' && (e.k !== man.key || e.md !== man.mode));
    if (!old.length) return;
    const names = [...new Set(old.map(e => A.noteName(e.k, { key: e.k, mode: e.md }) + ' ' + A.modeName(e.md)))];
    say('Lo grabado sigue en ' + names.join(' y ') + '. Lo que toques ahora va en ' + keyName() + ' ' + A.modeName(man.mode) + '. Para pasarlo todo: Tono → «Pasar la parte ' + PARTS[man.part] + '…».', 8000);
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
      + '<div class="m-trans"><button class="btn m-rec" id="m-rec" aria-pressed="false"><i class="dot" aria-hidden="true"></i><span></span></button><button class="btn m-play" id="m-play"></button><button class="btn" id="m-undo">Deshacer</button><button class="btn m-autob" id="m-autob" aria-pressed="false" aria-label="Automatizar el filtro: mover el filtro y que se grabe"><span aria-hidden="true">≋</span><small>Filtro</small></button></div>'
      + '<div class="m-auto" id="m-auto" hidden><div class="m-auto-bar" id="m-auto-bar" role="slider" aria-label="Filtro de la pista" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" tabindex="0"><i id="m-auto-fill"></i><b id="m-auto-txt"></b></div><button class="btn" id="m-auto-clr">Borrar</button></div>'
      + '<div class="opts five"><button class="opt" id="m-bars"><small class="cap">Bucle</small><span></span></button><button class="opt" id="m-metro"><small class="cap">Claqueta</small><span></span></button>'
      + '<button class="opt" id="m-mode"><small class="cap">Modo</small><span></span></button><button class="opt" id="m-q"><small class="cap">Cuantizar</small><span>Notas</span></button><button class="opt" id="m-fx"><small class="cap">Efectos</small><span></span></button></div>'
      + '<div class="m-parts" role="group" aria-label="Partes">' + PARTS.map((p, i) => '<button class="m-part" data-i="' + i + '" aria-pressed="false"><b>' + p + '</b><small></small></button>').join('')
      + '<button class="m-act m-seq" id="m-seq" aria-pressed="false">▶ Seguido</button><button class="m-act" id="m-copy">Copiar a…</button><button class="m-act" id="m-wipe">Vaciar</button><button class="m-act m-save" id="m-lib">Guardar</button></div>'
      + '<div class="m-tracks"><div class="m-labs">' + TRACKS.map(t => '<button class="m-lab" data-t="' + t.id + '" aria-pressed="false" style="--c:' + t.color + '"><i></i>' + t.code + '</button>').join('') + '</div>'
      + '<canvas id="m-cv" aria-hidden="true"></canvas>'
      + '<div class="m-side">' + TRACKS.map(t => '<div><button class="m-mute" data-t="' + t.id + '" aria-pressed="false" aria-label="Silenciar ' + t.name + '">M</button><button class="m-solo" data-t="' + t.id + '" aria-pressed="false" aria-label="Oír solo ' + t.name + '">S</button><button class="m-clr" data-t="' + t.id + '" aria-label="Borrar la pista de ' + t.name + '">×</button></div>').join('') + '</div></div>'
      + '<p class="m-hint" id="m-hint" aria-live="polite"></p>'
      + '<div class="opts" id="m-snd"><button class="opt" id="m-key"><small class="cap">Tono</small><span></span></button><button class="opt" id="m-slide"><small class="cap">Transición</small><span></span></button><button class="opt" id="m-sound"><small class="cap"></small><span></span></button><button class="opt" id="m-opt2"><small class="cap"></small><span></span></button><button class="opt" id="m-alt" aria-pressed="false"><small class="cap">Acordes</small><span></span></button></div>'
      + '<div class="pads" id="m-pads"></div>'
      + '<div class="m-foot"><button class="btn m-audio" id="m-audio"></button><button class="btn m-audio" id="m-vz-open">Voz</button><button class="btn m-audio" id="m-nx-open">Pasar a Normal ›</button></div>'
      + '<div class="m-ed-back" id="m-vz-back" hidden></div>'
      + '<section class="sheet m-key m-vz" id="m-vz-sheet" role="dialog" aria-modal="true" aria-labelledby="m-vz-title" hidden>'
      + '<header><h2 id="m-vz-title"><small>Manual</small><span>Voz</span></h2><button class="btn" id="m-vz-done">Cerrar</button></header>'
      + '<p class="m-md-tip" id="m-vz-tip"></p>'
      + '<div class="m-q-row"><span>Sobre</span><div class="m-q-two" id="m-vz-mode"><button data-m="part" aria-pressed="false"></button><button data-m="seq" aria-pressed="false">Todas seguidas</button></div></div>'
      + '<button class="m-key-home m-vz-rec" id="m-vz-rec"></button>'
      + '<label class="m-ed-row" id="m-vz-volrow"><span>Volumen</span><input type="range" id="m-vz-vol" min="0" max="150" step="1" value="100"><b id="m-vz-volv">100 %</b></label>'
      + '<div class="m-q-two" id="m-vz-acts"><button id="m-vz-play">▶ Oír con la música</button><button id="m-vz-del">Quitar la voz</button></div>'
      + '<p class="m-ed-info" id="m-vz-info" aria-live="polite"></p>'
      + '</section>'
      + '</div>'
      + '<div class="m-ed-back" id="m-nx-back" hidden></div>'
      + '<section class="sheet m-key m-nx" id="m-nx" role="dialog" aria-modal="true" aria-labelledby="m-nx-title" hidden>'
      + '<header><h2 id="m-nx-title"><small>Pasar a Normal</small><span></span></h2><button class="btn" id="m-nx-done">Cerrar</button></header>'
      + '<div class="m-ed-row" id="m-nx-how"><span>Cómo</span><button data-h="grid" aria-pressed="false">A Hacer tema, por patrones<small>se edita en cada pestaña</small></button><button data-h="live" aria-pressed="false">Tal cual suena<small>encima del tema, sin editar</small></button></div>'
      + '<div class="m-ed-row" id="m-nx-what"><span>Qué</span><button data-w="one" aria-pressed="false"></button><button data-w="all" aria-pressed="false"></button></div>'
      + '<div class="m-ed-row" id="m-nx-reps"><span>Vueltas</span>' + [1, 2, 4, 8].map(n => '<button data-r="' + n + '" aria-pressed="false">' + n + '</button>').join('') + '</div>'
      + '<div class="m-ed-row" id="m-nx-at"><span>Dónde</span><button data-a="end" aria-pressed="false"></button><button data-a="start" aria-pressed="false">Desde el compás 1</button></div>'
      + '<p class="m-ed-info" id="m-nx-info" aria-live="polite"></p>'
      + '<button class="m-key-home" id="m-nx-go"></button>'
      + '<p class="m-ed-info" id="m-nx-about"></p>'
      + '</section>'
      + '<div class="m-ed-back" id="m-nm-back" hidden></div>'
      + '<section class="sheet m-key m-nm" id="m-nm-sheet" role="dialog" aria-modal="true" aria-labelledby="m-nm-title" hidden>'
      + '<header><h2 id="m-nm-title"><small>Nombre</small><span></span></h2><button class="btn" id="m-nm-done">Cerrar</button></header>'
      + '<p class="m-md-tip">Ponle nombre a la parte («Estribillo», «Bombos duros»…). Con nombre aparece en Hacer tema, en Normal, como «De Manual» para traerla con un toque, y sus patrones llevan ese nombre.</p>'
      + '<input class="m-nm-in" id="m-nm-in" type="text" maxlength="14" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" aria-label="Nombre de la parte">'
      + '<button class="m-key-home" id="m-nm-ok">Guardar</button>'
      + '<button class="m-key-set" id="m-nm-no">Quitar el nombre</button>'
      + '</section>'
      + '<div class="m-ed-back m-top" id="m-fx-back" hidden></div>'
      + '<section class="sheet m-key m-fxs m-top" id="m-fx-sheet" role="dialog" aria-modal="true" aria-labelledby="m-fx-title" hidden>'
      + '<header><h2 id="m-fx-title"><small>Efectos</small><span></span></h2><button class="btn m-ed-play" id="m-fx-play"></button><button class="btn" id="m-fx-done">Cerrar</button></header>'
      + '<div class="m-fx-tabs" id="m-fx-tabs" role="group" aria-label="Pista">' + TRACKS.map(t => '<button data-t="' + t.id + '" aria-pressed="false">' + t.name + '</button>').join('') + '</div>'
      + '<label class="m-ed-row"><span>Filtro</span><input type="range" id="m-fx-cut" min="0" max="100" step="1"><b id="m-fx-cutv"></b></label>'
      + '<label class="m-ed-row"><span>Delay</span><input type="range" id="m-fx-del" min="0" max="100" step="1"><b id="m-fx-delv"></b></label>'
      + '<label class="m-ed-row"><span>Reverb</span><input type="range" id="m-fx-rev" min="0" max="100" step="1"><b id="m-fx-revv"></b></label>'
      + '<div class="m-q-two"><button id="m-fx-time"></button><button id="m-fx-off">Quitar efectos</button></div>'
      + '<p class="m-ed-info">Filtro: hacia la izquierda el sonido queda más apagado. Delay: repeticiones al tempo. Reverb: sala. Son de la pista entera, y los mismos que en Mezcla de Normal.</p>'
      + '</section>'
      + '<div class="m-ed-back m-top" id="m-pk-back" hidden></div>'
      + '<section class="sheet m-key m-top" id="m-pk-sheet" role="dialog" aria-modal="true" aria-labelledby="m-pk-title" hidden>'
      + '<header><h2 id="m-pk-title"><small>Otro instrumento</small><span></span></h2><button class="btn" id="m-pk-done">Cerrar</button></header>'
      + '<p class="m-md-tip">Elige con qué instrumento pintar. Las notas que ya había siguen con el suyo y se ven en gris.</p>'
      + '<div class="m-pk-grid" id="m-pk-grid"></div>'
      + '</section>'
      + '<div class="m-ed-back" id="m-cp-back" hidden></div>'
      + '<section class="sheet m-key m-cp" id="m-cp-sheet" role="dialog" aria-modal="true" aria-labelledby="m-cp-title" hidden>'
      + '<header><h2 id="m-cp-title"><small>Copiar a otra parte</small><span></span></h2><button class="btn" id="m-cp-done">Cerrar</button></header>'
      + '<p class="m-md-tip">¿A qué parte la copio?</p>'
      + '<div class="m-cp-grid" id="m-cp-grid"></div>'
      + '<p class="m-ed-info" id="m-cp-info"></p>'
      + '</section>'
      + '<div class="m-ed-back" id="m-lib-back" hidden></div>'
      + '<section class="sheet m-key m-lib" id="m-lib-sheet" role="dialog" aria-modal="true" aria-labelledby="m-lib-title" hidden>'
      + '<header><h2 id="m-lib-title"><small>Mis melodías</small><span>Guardar</span></h2><button class="btn" id="m-lib-done">Cerrar</button></header>'
      + '<p class="m-md-tip" id="m-lib-tip"></p>'
      + '<div class="m-lib-row"><input class="m-nm-in" id="m-lib-in" type="text" maxlength="24" autocomplete="off" autocapitalize="sentences" enterkeyhint="done" placeholder="Nombre" aria-label="Nombre con el que se guarda"><button class="m-key-home" id="m-lib-ok">Guardar</button></div>'
      + '<p class="m-ed-info" id="m-lib-info" aria-live="polite"></p>'
      + '<button class="m-key-set" id="m-lib-name">Solo ponerle este nombre a la parte</button>'
      + '<div class="m-lib-list" id="m-lib-list"></div>'
      + '</section>'
      + '<div class="m-ed-back" id="m-q-back" hidden></div>'
      + '<section class="sheet m-key m-q" id="m-q-sheet" role="dialog" aria-modal="true" aria-labelledby="m-q-title" hidden>'
      + '<header><h2 id="m-q-title"><small>Cuantizar</small><span></span></h2><button class="btn" id="m-q-done">Cerrar</button></header>'
      + '<p class="m-md-tip">Acerca cada nota a la semicorchea más cercana. «Un poco» la deja a mitad de camino y conserva tu pulso; «Entero» la clava en la rejilla. Puedes pulsar «Un poco» varias veces.</p>'
      + '<div class="m-q-row"><span>Qué</span><div class="m-q-two m-q-five" id="m-q-what"><button data-w="part" aria-pressed="false">Todo</button>' + TRACKS.map(t => '<button data-w="' + t.id + '" aria-pressed="false">' + t.code + '</button>').join('') + '</div></div>'
      + '<div class="m-q-row" id="m-q-irow" hidden><span>Cuál</span><div class="m-ed-snds" id="m-q-inst"></div></div>'
      + '<p class="m-q-now" id="m-q-now" aria-live="polite"></p>'
      + '<div class="m-q-two m-q-go"><button id="m-q-half"><b>Un poco</b><small>a mitad de camino</small></button><button id="m-q-full"><b>Entero</b><small>clavado en la rejilla</small></button></div>'
      + '<button class="btn m-q-undo" id="m-q-undo">Deshacer</button>'
      + '</section>'
      + '<div class="m-ed-back" id="m-md-back" hidden></div>'
      + '<section class="sheet m-key m-md" id="m-md-sheet" role="dialog" aria-modal="true" aria-labelledby="m-md-title" hidden>'
      + '<header><h2 id="m-md-title"><small>Modo</small><span></span></h2><button class="btn" id="m-md-done">Cerrar</button></header>'
      + '<p class="m-md-tip" id="m-md-tip"></p>'
      + '<div id="m-md-list">' + A.MODE_GROUPS.map(g => '<h3>' + g[0] + '</h3><div class="m-md-grid" role="group" aria-label="' + g[0] + '">' + g[1].map(id => '<button data-m="' + id + '" aria-pressed="false"><b>' + cap(A.SCALE_INFO[id].name) + '</b><small>' + A.SCALE_INFO[id].tip + '</small></button>').join('') + '</div>').join('') + '</div>'
      + '</section>'
      + '<div class="m-ed-back" id="m-key-back" hidden></div>'
      + '<section class="sheet m-key" id="m-key-sheet" role="dialog" aria-modal="true" aria-labelledby="m-key-title" hidden>'
      + '<header><h2 id="m-key-title"><small>Tónica</small><span></span></h2><button class="btn" id="m-key-done">Cerrar</button></header>'
      + '<button class="m-key-home" id="m-key-home"></button>'
      + '<div class="m-key-grid" id="m-key-grid" role="group" aria-label="Elegir tónica">' + [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map(k => '<button data-k="' + k + '" aria-pressed="false"><b></b><small></small></button>').join('') + '</div>'
      + '<button class="m-key-set" id="m-key-set"></button>'
      + '<button class="m-key-set" id="m-key-all"></button>'
      + '<p class="m-ed-info">Todo lo grabado y los pads pasan al tono que elijas, también mientras suena. La tónica inicial es a la que vuelves con el botón de arriba.</p>'
      + '</section>'
      + '<div class="m-ed-back" id="m-ed-back" hidden></div>'
      + '<section class="sheet m-ed" id="m-ed" role="dialog" aria-modal="true" aria-labelledby="m-ed-title" hidden>'
      + '<header><h2 id="m-ed-title"><small>Editar notas</small><span></span></h2><button class="btn m-ed-play m-ed-undo" id="m-ed-undo" aria-label="Deshacer el último cambio"><span aria-hidden="true">↶</span><small>Deshacer</small></button><button class="btn m-ed-play" id="m-ed-play"></button><button class="btn" id="m-ed-done">Cerrar</button></header>'
      + '<div class="m-ed-inst"><span id="m-ed-cap">Editas</span><div class="m-ed-snds" id="m-ed-snds" role="group" aria-label="Instrumento que se edita"></div></div>'
      + '<canvas id="m-ed-cv"></canvas>'
      + '<div class="m-ed-row"><button id="m-ed-paint" aria-pressed="false">✎ Pintar</button><button id="m-ed-prev" aria-label="Nota anterior">‹ Nota</button><button id="m-ed-next" aria-label="Nota siguiente">Nota ›</button><button id="m-ed-zout" aria-label="Alejar">Zoom −</button><button id="m-ed-zin" aria-label="Acercar">Zoom +</button></div>'
      + '<p class="m-ed-info" id="m-ed-info" aria-live="polite"></p>'
      + '<div id="m-ed-ctl">'
      + '<label class="m-ed-row"><span>Volumen</span><input type="range" id="m-ed-vol" min="10" max="150" step="5" value="100"><b id="m-ed-volv"></b></label>'
      + '<div class="m-ed-row"><span>Mover</span><button data-mv="-2" aria-label="Bastante antes">◀◀</button><button data-mv="-1" aria-label="Un poco antes">◀</button><button data-mv="1" aria-label="Un poco después">▶</button><button data-mv="2" aria-label="Bastante después">▶▶</button><button id="m-ed-snap">Cuadrar</button></div>'
      + '<div class="m-ed-row"><span id="m-ed-pl">Nota</span><button data-pt="-1" aria-label="Bajar">▼</button><button data-pt="1" aria-label="Subir">▲</button><span id="m-ed-dl">Duración</span><button data-du="-1" aria-label="Más corta">−</button><button data-du="1" aria-label="Más larga">+</button></div>'
      + '<div class="m-ed-row"><button id="m-ed-all">Este volumen a toda la pista</button><button id="m-ed-del">Borrar nota</button></div>'
      + '</div></section>';
    const on = (id, fn) => $(id).addEventListener('click', fn);
    on('m-home', () => A.setMode('home'));
    $('m-home').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); A.setMode('home'); } });
    on('m-rec', onRec); on('m-play', onPlay); on('m-undo', onUndo);
    on('m-bars', cycleBars);
    on('m-metro', () => { // Callada → Floja → Media → Fuerte
      if (!man.metro) { man.metro = true; man.mv = 0; } else if (man.mv < 2) man.mv++; else { man.metro = false; man.mv = 1; }
      save(); renderOpts();
      if (man.metro && !run) A.whenRunning(() => A.click(A.ctx.currentTime + 0.02, true, MV[man.mv])); // para oír cuánto suena
    });
    on('m-key', openKey);
    on('m-slide', () => {
      man.slide = SLIDES[(SLIDES.indexOf(man.slide) + 1) % SLIDES.length];
      save(); renderSound();
      say(man.slide === 'glide' ? 'Transición continua: con un pad pulsado, desliza el dedo hasta otro y el sonido pasa de uno a otro sin cortarse.' : man.slide === 'step' ? 'Transición a saltos: al deslizar el dedo, cada pad por el que pasas suena de nuevo.' : 'Sin transición: deslizar el dedo no cambia de pad.', 6000);
    });
    on('m-mode', openMode);
    on('m-md-done', closeMode); on('m-md-back', closeMode);
    on('m-q', openQ); on('m-q-done', closeQ); on('m-q-back', closeQ);
    on('m-q-half', () => quantize(0.5)); on('m-q-full', () => quantize(1));
    on('m-q-undo', () => { if (!qDone) return; qDone--; onUndo(); renderQ(); });
    $('m-q-what').addEventListener('click', e => { const b = e.target.closest('button[data-w]'); if (!b) return; qWhat = b.dataset.w; qInst = ''; renderQ(); });
    $('m-q-inst').addEventListener('click', e => { const b = e.target.closest('button[data-q]'); if (!b) return; qInst = b.dataset.q; renderQ(); });
    root.querySelectorAll('#m-md-list button').forEach(b => b.addEventListener('click', () => setMode(b.dataset.m)));
    on('m-copy', () => copyPart()); on('m-wipe', wipePart);
    on('m-autob', () => {
      autoShow = !autoShow; renderAuto();
      if (autoShow) say('Filtro de ' + TRACKS.find(t => t.id === man.track).name.toLowerCase() + ': con el bucle sonando (también mientras grabas), desliza el dedo por la barra y el movimiento se queda grabado en la parte.', 8000);
    });
    on('m-auto-clr', () => {
      const i = run ? run.part : man.part, P = man.parts[i], t = man.track;
      if (!autoOf(P, t).length) return;
      pushUndo(i); P.auto[t] = []; save(); renderAuto(); draw();
      say('Movimiento del filtro borrado en ' + TRACKS.find(x => x.id === t).name.toLowerCase() + '. «Deshacer» lo recupera.');
    });
    {
      const bar = $('m-auto-bar');
      const val = e => { const r = bar.getBoundingClientRect(); return Math.round(Math.min(1, Math.max(0, (e.clientX - r.left - 8) / (r.width - 16))) * 100); };
      const set = v => { // sin bucle, cambia el filtro fijo de la pista; con bucle, manda el dedo y se graba
        const h = autoHold; h.v = v;
        if (run) A.fxLive(FXK[h.t], v / 100);
        else { A.state.fx[FXK[h.t]].cut = v / 100; A.applyFx(man.bpm); h.fixed = true; }
        renderAuto();
      };
      bar.addEventListener('pointerdown', e => {
        if (autoHold) return;
        e.preventDefault();
        try { bar.setPointerCapture(e.pointerId); } catch (err) { /* da igual */ }
        autoHold = { id: e.pointerId, t: man.track, v: 0, rec: null };
        A.whenRunning(() => { if (autoHold) set(autoHold.v); });
        set(val(e));
      });
      bar.addEventListener('pointermove', e => { if (autoHold && autoHold.id === e.pointerId) set(val(e)); });
      const up = e => {
        const h = autoHold;
        if (!h || h.id !== e.pointerId) return;
        autoHold = null;
        if (h.rec) { save(); say('Movimiento del filtro grabado en ' + TRACKS.find(x => x.id === h.t).name.toLowerCase() + ', parte ' + PARTS[h.part] + '. Se repite en cada vuelta; «Deshacer» o «Borrar» lo quitan.', 6000); }
        else if (h.fixed) { save(); renderOpts(); if (!run) say('Filtro fijo de la pista cambiado. Para grabar el movimiento, dale a Tocar o a Grabar y mueve la barra mientras suena.', 6000); }
        if (run && !autoOf(man.parts[run.part], h.t).length) A.fxLive(FXK[h.t], null);
        renderAuto(); draw();
      };
      bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
      bar.addEventListener('keydown', e => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault();
        const k = FXK[man.track]; A.state.fx[k].cut = Math.min(1, Math.max(0, A.state.fx[k].cut + (e.key === 'ArrowRight' ? 0.05 : -0.05))); A.applyFx(man.bpm); save(); renderAuto(); renderOpts();
      });
    }
    on('m-lib', openLib); on('m-lib-done', closeLib); on('m-lib-back', closeLib);
    on('m-cp-done', closeCp); on('m-cp-back', closeCp);
    on('m-seq', onSeq);
    on('m-vz-open', () => { if (vz.mic) { stopRun(); return; } openVz(); }); on('m-vz-done', closeVz); on('m-vz-back', closeVz);
    $('m-vz-mode').addEventListener('click', e => { const b = e.target.closest('button[data-m]'); if (!b) return; vz.mode = b.dataset.m; renderVz(); });
    on('m-vz-rec', vzRec);
    $('m-vz-vol').addEventListener('input', e => { if (!man.voz) return; man.voz.vol = +e.target.value / 100; if (vz.g) vz.g.gain.value = man.voz.vol; $('m-vz-volv').textContent = e.target.value + ' %'; save(); });
    on('m-vz-play', () => {
      if (!man.voz) return;
      if (run) { stopRun(); renderVz(); return; }
      closeVz();
      if (man.voz.mode === 'seq') onSeq(); else { man.part = man.voz.part; renderAll(); startRun(false); }
    });
    on('m-vz-del', () => {
      if (!man.voz) return;
      if (!vz.ask) { vz.ask = true; renderVz(); return; }
      vz.ask = false; vzStop(); man.voz = null; vz.raw = null; vz.buf = null; A.idb.del(VZ_KEY); save(); vz.note = 'Voz quitada.'; renderVz(); renderAudio();
    });
    $('m-cp-grid').addEventListener('click', e => { const b = e.target.closest('button[data-i]'); if (!b || b.disabled) return; closeCp(); copyPart(+b.dataset.i); });
    on('m-lib-ok', libSave);
    $('m-lib-in').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); libSave(); } });
    $('m-lib-list').addEventListener('click', e => {
      const b = e.target.closest('button[data-i]');
      if (!b) return;
      if (b.dataset.a === 'load') libLoad(+b.dataset.i); else if (b.dataset.a === 'del') libDel(+b.dataset.i); else if (b.dataset.a === 'yes') libDel(+b.dataset.i, true); else { libAsk = -1; renderLib(); }
    });
    on('m-lib-name', () => { const n = cleanName($('m-lib-in').value); closeLib(); setName(n); }); on('m-nm-done', closeName); on('m-nm-back', closeName);
    on('m-nm-ok', () => setName($('m-nm-in').value)); on('m-nm-no', () => setName(''));
    $('m-nm-in').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); setName($('m-nm-in').value); } });
    on('m-fx', openFx); on('m-fx-done', closeFx); on('m-fx-back', closeFx);
    on('m-fx-play', () => { onPlay(); renderFx(); });
    $('m-fx-tabs').addEventListener('click', e => { const b = e.target.closest('[data-t]'); if (b) { fxT = b.dataset.t; renderFx(); } });
    for (const k of ['cut', 'del', 'rev']) $('m-fx-' + k).addEventListener('input', e => { A.state.fx[FXK[fxT]][k] = Math.min(1, Math.max(0, e.target.value / 100)); A.applyFx(man.bpm); renderFx(); renderOpts(); save(); });
    on('m-fx-time', () => { A.state.fx.time = (A.state.fx.time + 1) % A.FX_TIMES.length; A.applyFx(man.bpm); renderFx(); save(); });
    on('m-fx-off', () => { A.state.fx[FXK[fxT]] = { cut: 1, del: 0, rev: 0 }; A.applyFx(man.bpm); renderFx(); renderOpts(); save(); });
    { // Kit o Sonido: un toque pasa al siguiente; mantenido, lleva lo grabado al de ahora
      const b = $('m-sound');
      let hold = 0, held = false;
      const end = () => { clearTimeout(hold); hold = 0; };
      b.addEventListener('pointerdown', () => { held = false; end(); hold = setTimeout(() => { held = true; soundToAll(); }, 550); });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, end);
      b.addEventListener('contextmenu', e => e.preventDefault());
      b.addEventListener('click', () => { if (held) { held = false; return; } cycleSound(); });
    }
    on('m-opt2', onOpt2);
    on('m-alt', () => { man.alt = !man.alt; save(); renderSound(); renderPads(); });
    on('m-audio', onAudio);
    on('m-nx-open', openNx); on('m-nx-done', closeNx); on('m-nx-back', closeNx); on('m-nx-go', goNx);
    root.querySelectorAll('#m-nx-how button').forEach(b => b.addEventListener('click', () => { man.nx = b.dataset.h; save(); renderNx(); }));
    root.querySelectorAll('#m-nx-what button').forEach(b => b.addEventListener('click', () => { nx.all = b.dataset.w === 'all'; renderNx(); }));
    root.querySelectorAll('#m-nx-reps button').forEach(b => b.addEventListener('click', () => { nx.reps = +b.dataset.r; renderNx(); }));
    root.querySelectorAll('#m-nx-at button').forEach(b => b.addEventListener('click', () => { nx.at = b.dataset.a; renderNx(); }));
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
    root.querySelectorAll('.m-solo').forEach(b => b.addEventListener('click', () => {
      const t = b.dataset.t, on = !(solo && solo.t === t && !solo.snd);
      setSolo(on ? { t } : null);
      say(on ? 'Solo ' + TRACKS.find(x => x.id === t).name.toLowerCase() + ': lo demás calla hasta que vuelvas a pulsar S.' : 'Vuelve a sonar todo.');
    }));
    root.querySelectorAll('.m-clr').forEach(b => b.addEventListener('click', () => clearTrack(b.dataset.t)));
    edBuild();
    on('m-key-done', closeKey); on('m-key-back', closeKey);
    on('m-key-home', () => setKey(man.key0));
    on('m-key-all', keyToAll);
    on('m-key-set', () => { man.key0 = man.key; save(); renderOpts(); renderKey(); say('Tónica inicial: ' + keyName() + '.'); });
    root.querySelectorAll('#m-key-grid button').forEach(b => b.addEventListener('click', () => setKey(+b.dataset.k)));
    const pads = $('m-pads');
    pads.addEventListener('pointerdown', e => { const b = e.target.closest('.pad'); if (b) padDown(b, e); });
    pads.addEventListener('contextmenu', e => e.preventDefault());
    window.addEventListener('pointermove', padSlide);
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
    $('m-metro').lastChild.textContent = !nb ? 'No hay' : man.metro ? ['Floja', 'Media', 'Fuerte'][man.mv] : 'Callada';
    $('m-metro').disabled = !nb;
    $('m-fx').lastChild.textContent = fxHas(man.track) ? 'Puestos' : 'Ninguno';
    $('m-fx').classList.toggle('on', fxHas(man.track));
    $('m-key').firstChild.textContent = man.key === man.key0 ? 'Tono' : 'Inicial ' + tonic(man.key0);
    $('m-key').classList.toggle('away', man.key !== man.key0);
    $('m-key').lastChild.textContent = keyName();
    $('m-mode').lastChild.textContent = A.SCALE_INFO[man.mode].btn || cap(A.modeName(man.mode));
  }
  // ---------- Tónica: elegir otra de un toque y volver a la inicial ----------
  const tonic = k => A.noteName(k, { key: k, mode: man.mode });
  function setKey(k) {
    const was = man.key;
    man.key = ((k % 12) + 12) % 12;
    save(); renderOpts(); renderPads(); renderSound(); renderKey();
    if (was !== man.key) keyNote();
    if (was !== man.key && !run && !free) A.whenRunning(() => A.playVoicing(A.voicing(0, cfg(false)), A.ctx.currentTime, 0.7, man.inst)); // parado: se oye el acorde de la nueva tónica
  }
  function renderKey() {
    if ($('m-key-sheet').hidden) return;
    const home = man.key === man.key0;
    $('m-key-title').lastChild.textContent = keyName() + ' ' + A.modeName(man.mode);
    $('m-key-home').textContent = home ? 'Estás en la tónica inicial: ' + tonic(man.key0) : '‹ Volver a la tónica inicial: ' + tonic(man.key0);
    $('m-key-home').disabled = home;
    $('m-key-set').textContent = 'Hacer de ' + keyName() + ' la tónica inicial'; $('m-key-set').hidden = home;
    const moved = man.parts[man.part].ev.some(e => e.t !== 'd' && (e.k !== man.key || e.md !== man.mode)); // hay algo grabado en otro tono
    $('m-key-all').textContent = 'Pasar la parte ' + PARTS[man.part] + ' entera a ' + keyName() + ' ' + A.modeName(man.mode); $('m-key-all').hidden = !moved;
    root.querySelectorAll('#m-key-grid button').forEach(b => {
      const k = +b.dataset.k;
      b.setAttribute('aria-pressed', k === man.key ? 'true' : 'false');
      b.classList.toggle('home', k === man.key0);
      b.firstChild.textContent = tonic(k); b.lastChild.textContent = k === man.key0 ? 'inicial' : '';
    });
  }
  function openKey() {
    held.forEach((h, id) => padUp(id));
    $('m-key-back').hidden = false; $('m-key-sheet').hidden = false;
    renderKey();
    $('m-key-done').focus({ preventScroll: true });
  }
  function closeKey() { $('m-key-back').hidden = true; $('m-key-sheet').hidden = true; }
  // ---------- Modo: mayor, menor y las demás escalas, por familias ----------
  function renderMode() {
    if ($('m-md-sheet').hidden) return;
    const I = A.SCALE_INFO[man.mode], K = { key: man.key, mode: man.mode };
    $('m-md-title').lastChild.textContent = keyName() + ' ' + I.name;
    $('m-md-tip').textContent = A.SCALES[man.mode].map(iv => A.noteName(man.key + iv, K)).join(' ') + ' · ' + I.tip;
    root.querySelectorAll('#m-md-list button').forEach(b => b.setAttribute('aria-pressed', b.dataset.m === man.mode ? 'true' : 'false'));
  }
  function setMode(id) {
    if (!A.SCALES[id]) return;
    const was = man.mode;
    man.mode = id;
    save(); renderOpts(); renderPads(); renderSound(); renderKey(); renderMode();
    if (was !== id) keyNote();
    if (!run && !free) A.whenRunning(() => { // parado: se oye la escala hacia arriba y el acorde de la tónica
      const t = A.ctx.currentTime, K = { key: man.key, mode: man.mode, oct: man.octM, inst: man.mel };
      for (let d = 0; d <= 7; d++) A.melNote(A.melMidi(K, d), t + d * 0.17, d === 7 ? 0.5 : 0.2, man.mel);
      A.playVoicing(A.voicing(0, cfg(false)), t + 8 * 0.17 + 0.1, 0.9, man.inst);
    });
  }
  function openMode() {
    held.forEach((h, id) => padUp(id));
    $('m-md-back').hidden = false; $('m-md-sheet').hidden = false;
    renderMode();
    $('m-md-done').focus({ preventScroll: true });
  }
  function closeMode() { $('m-md-back').hidden = true; $('m-md-sheet').hidden = true; }
  // ---------- Cuantizar: acercar lo grabado a la rejilla de semicorcheas, un poco o del todo ----------
  let qWhat = 'part', qInst = '', qDone = 0; // qué se cuantiza: toda la parte, una pista, o un solo instrumento de esa pista (el clap, la ocarina…)
  const qPart = () => man.parts[run ? run.part : man.part];
  const qKey = e => (e.t === 'd' ? (e.kit || man.kit) + ':' + e.n : e.s || trackSound(man, e.t));
  function qInsts(P) { // los instrumentos que suenan en la pista elegida, con cuántas notas tiene cada uno
    const out = [], seen = {};
    if (qWhat === 'part') return out;
    for (const e of P.ev) if (e.t === qWhat) { const k = qKey(e); if (!seen[k]) out.push(seen[k] = { key: k, n: 0, e }); seen[k].n++; }
    for (const x of out) {
      if (qWhat !== 'd') { x.name = sndName(qWhat, x.key); continue; }
      const kit = x.e.kit || man.kit, K = A.KITS[kit], sl = K && K.slots[x.e.n];
      x.name = (sl ? sl[0] : x.e.n) + (out.some(y => y !== x && y.e.n === x.e.n) ? ' · ' + (K ? K.name : kit) : '');
    }
    return out;
  }
  const qSet = P => P.ev.filter(e => qWhat === 'part' || (e.t === qWhat && (!qInst || qKey(e) === qInst)));
  function qLabel(P) { const T = TRACKS.find(t => t.id === qWhat), x = qInst && qInsts(P).find(y => y.key === qInst); return qWhat === 'part' ? '' : x ? x.name : T.name; }
  const qOff = (e, steps) => { const x = e.p * steps; return (Math.round(x) - x) / steps; }; // lo que le falta para caer en su semicorchea, en fracción de vuelta
  function qMean(P) { // desfase medio de las notas respecto a la rejilla, en milisegundos
    const steps = barsOf(P) * 16, list = qSet(P);
    if (!steps || !list.length) return null;
    return list.reduce((a, e) => a + Math.abs(qOff(e, steps)), 0) / list.length * lenOf(P) * 1000;
  }
  function renderQ() {
    if ($('m-q-sheet').hidden) return;
    const P = qPart(), i = run ? run.part : man.part, insts = qInsts(P);
    if (qInst && !insts.some(x => x.key === qInst)) qInst = '';
    const bars = barsOf(P), list = qSet(P), ms = qMean(P), tr = { name: qLabel(P) };
    $('m-q-title').lastChild.textContent = 'Parte ' + PARTS[i];
    root.querySelectorAll('#m-q-what button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.w === qWhat)));
    $('m-q-irow').hidden = insts.length < 1;
    $('m-q-inst').innerHTML = insts.length ? '<button data-q="" aria-pressed="' + !qInst + '">Todos</button>' + insts.map((x, k) => '<button data-k="' + k + '" aria-pressed="false"></button>').join('') : '';
    $('m-q-inst').querySelectorAll('button[data-k]').forEach(b => {
      const x = insts[+b.dataset.k];
      b.dataset.q = x.key; b.setAttribute('aria-pressed', String(x.key === qInst));
      b.textContent = x.name + ' '; const sm = document.createElement('small'); sm.textContent = x.n; b.appendChild(sm);
    });
    const none = !bars || !list.length;
    $('m-q-now').textContent = !bars ? 'Un bucle libre no tiene compases, así que no hay rejilla a la que acercarlo.'
      : !list.length ? (qWhat === 'part' ? 'Esta parte está vacía.' : 'La pista de ' + tr.name + ' está vacía en esta parte.')
      : ms >= 0.5 && qWhat !== 'part' ? tr.name + ': ' + list.length + (list.length === 1 ? ' nota. Va' : ' notas. Van') + ' a ' + Math.round(ms) + ' ms de la rejilla de media. Lo demás no se toca.'
      : ms < 0.5 ? list.length + (list.length === 1 ? ' nota, ya clavada' : ' notas, ya clavadas') + ' en la rejilla.'
      : list.length + (list.length === 1 ? ' nota. Va' : ' notas. Van') + ' a ' + Math.round(ms) + ' ms de la rejilla de media.';
    $('m-q-half').disabled = $('m-q-full').disabled = none || ms < 0.5;
    $('m-q-undo').disabled = !qDone;
  }
  // ---------- Mis melodías: partes guardadas con nombre, para volver a cargarlas cuando quieras ----------
  // Van aparte de lo demás (no cambian al abrir un tema guardado ni al vaciar), en este aparato.
  const LIB_KEY = 'tumbao.melodias', LIB_MAX = 40;
  let libAsk = -1, libNote = '';
  function libRead() {
    try {
      const raw = JSON.parse(localStorage.getItem(LIB_KEY) || '[]');
      return (Array.isArray(raw) ? raw : []).filter(x => x && typeof x.name === 'string' && x.part && Array.isArray(x.part.ev)).slice(0, LIB_MAX);
    } catch (e) { return []; }
  }
  function libWrite(list) { try { localStorage.setItem(LIB_KEY, JSON.stringify(list)); return true; } catch (e) { return false; } }
  const libSize = x => { const b = [1, 2, 4, 8].includes(x.part.bars) ? x.part.bars : 0; return (b ? b + (b === 1 ? ' compás' : ' compases') : (Math.round((x.part.len || 0) * 10) / 10 + ' s').replace('.', ',')) + ' · ' + x.part.ev.length + (x.part.ev.length === 1 ? ' nota' : ' notas'); };
  const libTracks = x => TRACKS.filter(t => x.part.ev.some(e => e.t === t.id)).map(t => t.code).join(' ');
  function renderLib() {
    const list = libRead(), P = man.parts[man.part], has = P.ev.length > 0 && !!lenOf(P);
    $('m-lib-tip').textContent = has ? 'Guarda la parte ' + PARTS[man.part] + ' entera (batería, acordes, bajo y melodía) con un nombre. Queda en este aparato y la puedes cargar en cualquier parte cuando quieras, aunque vacíes Manual o abras otro tema. Con nombre sale también en Hacer tema, en «De Manual».'
      : 'La parte ' + PARTS[man.part] + ' está vacía: no hay nada que guardar. Abajo tienes lo que hayas guardado para cargarlo aquí.';
    $('m-lib-ok').disabled = !has; $('m-lib-in').disabled = !has; $('m-lib-name').hidden = !has;
    $('m-lib-info').textContent = libNote;
    $('m-lib-list').innerHTML = list.length ? list.map((x, i) => '<div><p><b>' + cleanLib(x.name) + '</b><small>' + libSize(x) + ' · ' + libTracks(x) + ' · ' + x.bpm + ' bpm</small></p>'
      + (libAsk === i ? '<button data-i="' + i + '" data-a="yes" class="del">Borrar</button><button data-i="' + i + '" data-a="no">No</button>'
        : '<button data-i="' + i + '" data-a="load">Cargar en ' + PARTS[man.part] + '</button><button data-i="' + i + '" data-a="del" class="x" aria-label="Borrar ' + cleanLib(x.name) + '">×</button>') + '</div>').join('')
      : '<p class="m-lib-none">Todavía no has guardado ninguna.</p>';
  }
  const cleanLib = n => (typeof n === 'string' ? n.replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : '');
  function openLib() {
    if (free || (run && run.rec)) { say('Para de grabar antes de guardar.'); return; }
    held.forEach((h, id) => padUp(id));
    libAsk = -1; libNote = '';
    const P = man.parts[man.part], used = libRead().map(x => x.name.toLowerCase());
    let name = P.name || '';
    if (!name) { let k = 1; while (used.includes('melodía ' + k)) k++; name = 'Melodía ' + k; }
    $('m-lib-in').value = name;
    $('m-lib-back').hidden = false; $('m-lib-sheet').hidden = false;
    renderLib();
  }
  function closeLib() { $('m-lib-in').blur(); $('m-lib-back').hidden = true; $('m-lib-sheet').hidden = true; }
  function libSave() {
    const P = man.parts[man.part], name = cleanLib($('m-lib-in').value);
    if (!P.ev.length || !lenOf(P)) return;
    if (!name) { libNote = 'Escribe un nombre para guardarla.'; renderLib(); return; }
    const list = libRead(), at = list.findIndex(x => x.name.toLowerCase() === name.toLowerCase());
    if (at < 0 && list.length >= LIB_MAX) { libNote = 'Ya hay ' + LIB_MAX + ' guardadas. Borra alguna para guardar otra.'; renderLib(); return; }
    const rec = { name, at: Date.now(), bpm: man.bpm, part: { bars: barsOf(P) || null, len: barsOf(P) ? null : P.len, name: P.name || '', auto: cleanAuto(P.auto), ev: P.ev.map(e => { const c = Object.assign({}, pinEv(man, Object.assign({}, e))); delete c._skip; delete c._gl; return c; }) } };
    if (at >= 0) list.splice(at, 1);
    list.unshift(rec);
    if (!libWrite(list)) { libNote = 'No se ha podido guardar: el almacenamiento del navegador está lleno o bloqueado.'; renderLib(); return; }
    if (!P.name) { P.name = cleanName(name); save(); renderParts(); } // la parte se queda con ese nombre: así sale también en Hacer tema
    libAsk = -1;
    libNote = (at >= 0 ? '«' + name + '» actualizada' : '«' + name + '» guardada') + ': ' + libSize(rec) + '.';
    renderLib();
  }
  function libLoad(i) {
    const x = libRead()[i];
    if (!x) return;
    if (run) stopRun();
    const M = sanitize({ parts: [x.part] }), src = M.parts[0]; // pasa por el mismo filtro que todo lo guardado
    const raw = x.part.ev.map(cleanEv).filter(Boolean);
    if (!raw.length) { libNote = 'Esa melodía no se puede leer.'; renderLib(); return; }
    const had = man.parts[man.part].ev.length;
    pushUndo(man.part);
    man.parts[man.part] = { bars: src.bars, len: src.len, ev: raw.sort((a, b) => a.p - b.p), name: cleanName(x.part.name) || cleanName(x.name), auto: cleanAuto(x.part.auto) };
    loadSounds(); save(); closeLib(); renderAll(); draw();
    say('«' + cleanLib(x.name) + '» cargada en la parte ' + PARTS[man.part] + (had ? '. «Deshacer» recupera lo que había.' : '.') + (x.bpm && x.bpm !== man.bpm && src.bars ? ' Se grabó a ' + x.bpm + ' bpm; aquí suena a ' + man.bpm + '.' : ''), 7000);
  }
  function libDel(i, sure) {
    if (!sure) { libAsk = i; renderLib(); return; }
    const list = libRead(), x = list[i];
    if (!x) return;
    list.splice(i, 1); libWrite(list);
    libAsk = -1; libNote = '«' + cleanLib(x.name) + '» borrada.';
    renderLib();
  }
  function renderAuto(pos) { // la barra del filtro: por dónde va ahora y si hay movimiento grabado
    $('m-autob').setAttribute('aria-pressed', autoShow ? 'true' : 'false');
    $('m-auto').hidden = !autoShow;
    const P = man.parts[run ? run.part : man.part];
    $('m-autob').classList.toggle('has', hasAuto(P));
    if (!autoShow) return;
    const t = autoHold ? autoHold.t : man.track, list = autoOf(P, t), name = TRACKS.find(x => x.id === t).name;
    if (pos === undefined) pos = run && A.ctx ? loopPos(A.ctx.currentTime) : -1;
    const v = autoHold ? autoHold.v : list.length && pos >= 0 ? Math.round(autoAt(list, pos)) : Math.round(A.state.fx[FXK[t]].cut * 100);
    if (v === autoSeen && pos !== undefined && !autoHold && run) return;
    autoSeen = v;
    const hz = A.fxHz(v / 100), txt = v >= 100 ? 'abierto' : hz >= 1000 ? (hz / 1000).toFixed(1).replace('.', ',') + ' k' : Math.round(hz) + ' Hz';
    $('m-auto-fill').style.width = 'calc(16px + (100% - 16px) * ' + (v / 100) + ')';
    $('m-auto-txt').textContent = 'Filtro · ' + name + ' · ' + txt + (autoHold && autoHold.rec ? ' · grabando' : list.length ? ' · con movimiento' : run ? ' · mueve y se graba' : '');
    $('m-auto-bar').setAttribute('aria-valuenow', v);
    $('m-auto-bar').classList.toggle('rec', !!(autoHold && autoHold.rec));
    $('m-auto-clr').disabled = !list.length;
  }
  function renderVz() {
    const v = man.voz, i = man.part, where = v ? (v.mode === 'seq' ? 'todas las partes seguidas' : 'la parte ' + PARTS[v.part] + ' en bucle') : '';
    $('m-vz-tip').textContent = vz.busy || (v ? 'Hay una voz de ' + Math.round(v.dur) + ' s grabada sobre ' + where + '. Suena al dar a ' + (v.mode === 'seq' ? '«Seguido»' : '«Tocar» en esa parte') + ' y entra en «Grabar audio».' + (v.bpm !== man.bpm ? ' Ojo: la grabaste a ' + v.bpm + ' bpm y ahora vas a ' + man.bpm + ', así que no cuadra.' : '')
      : 'Graba tu voz con el micro encima de lo que suena: un compás de claqueta y entras. Mejor con cascos, para que el micro no coja la música.');
    root.querySelectorAll('#m-vz-mode button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.m === vz.mode)); if (b.dataset.m === 'part') b.textContent = 'Parte ' + PARTS[i] + ' en bucle'; });
    const can = vz.mode === 'seq' ? seqFirst() >= 0 : lenOf(man.parts[i]) > 0;
    $('m-vz-rec').textContent = vz.armed ? '● Empezar a grabar' : v ? '● Grabar otra toma (sustituye a esta)' : '● Grabar la voz';
    $('m-vz-rec').disabled = !can || !!vz.busy;
    $('m-vz-volrow').hidden = $('m-vz-acts').hidden = !v;
    if (v) { $('m-vz-vol').value = Math.round(v.vol * 100); $('m-vz-volv').textContent = Math.round(v.vol * 100) + ' %'; }
    $('m-vz-play').textContent = run ? '■ Parar' : '▶ Oír con la música';
    $('m-vz-del').textContent = vz.ask ? '¿Seguro? Toca otra vez' : 'Quitar la voz';
    $('m-vz-info').textContent = vz.note || (!can ? (vz.mode === 'seq' ? 'Todavía no hay nada grabado en ninguna parte.' : 'La parte ' + PARTS[i] + ' está vacía: graba algo o elige «Todas seguidas».') : 'Una sola toma de voz, de hasta 3 minutos. Se guarda en este dispositivo; no pasa a Normal ni a «Mis melodías».');
  }
  function openVz() {
    if (free || (run && run.rec)) { say('Para de grabar antes de abrir la voz.'); return; }
    held.forEach((h, id) => padUp(id));
    vz.note = ''; vz.ask = false;
    if (man.voz && !vz.armed) vz.mode = man.voz.mode;
    $('m-vz-back').hidden = false; $('m-vz-sheet').hidden = false;
    renderVz();
  }
  function closeVz() {
    $('m-vz-back').hidden = true; $('m-vz-sheet').hidden = true;
    if (vz.armed && !vz.mic) { vz.armed.getTracks().forEach(t => t.stop()); vz.armed = null; A.audioSession(A.baseSession()); }
  }
  async function vzRec() {
    if (vz.mic || vz.busy) return;
    if (!A.canMic) { vz.note = 'Aquí dentro el micro está cerrado. Abre Tumbao como página o como app y graba desde ahí.'; renderVz(); return; }
    if (run) stopRun();
    let stream = vz.armed; vz.armed = null;
    if (!stream) {
      vz.note = ''; vz.busy = 'Pidiendo el micro…'; renderVz();
      try {
        if (!A.ensureCtx()) throw new Error('sin audio');
        A.audioSession('play-and-record');
        stream = await A.micOpen();
      } catch (e) {
        A.audioSession(A.baseSession()); vz.busy = '';
        const name = (e && e.name) || 'Error';
        vz.note = name === 'NotAllowedError' || name === 'SecurityError' ? 'No hay permiso para el micro. Dáselo a esta página (Ajustes → Safari → Micrófono, o el «aA» de la barra de direcciones) y vuelve a tocar.'
          : name === 'NotFoundError' ? 'No se encuentra ningún micro en este dispositivo.' : 'No se ha podido abrir el micro (' + name + ').';
        renderVz(); return;
      }
      vz.busy = '';
    }
    try { await Promise.race([A.unlock(), new Promise(res => setTimeout(res, 1200))]); } catch (e) { /* se mira abajo */ }
    const ctx = A.ctx;
    if (ctx.state !== 'running') { vz.armed = stream; vz.note = 'Micro listo. Toca «Empezar a grabar».'; renderVz(); return; }
    const mode = vz.mode, part = mode === 'seq' ? seqFirst() : man.part;
    if (part < 0 || !lenOf(man.parts[part])) { stream.getTracks().forEach(t => t.stop()); A.audioSession(A.baseSession()); renderVz(); return; }
    const sr = ctx.sampleRate, src = ctx.createMediaStreamSource(stream), node = ctx.createScriptProcessor(4096, 1, 1), mute = ctx.createGain();
    mute.gain.value = 0;
    const track = stream.getAudioTracks()[0], set = track && track.getSettings ? track.getSettings() : {};
    const me = { stream, src, node, mute, chunks: [], n: 0, t0: Infinity, s0: 0, max: Math.round(sr * (VZ_MAX + 8)), mode, part, sr,
      lat: (ctx.outputLatency || 0) + (ctx.baseLatency || 0) + (typeof set.latency === 'number' ? set.latency : 0) };
    node.onaudioprocess = e => {
      if (me.n >= me.max) return;
      const x = e.inputBuffer.getChannelData(0);
      me.chunks.push(new Float32Array(x)); me.n += x.length;
      me.t0 = Math.min(me.t0, ctx.currentTime - me.n / sr);
    };
    src.connect(node); node.connect(mute); mute.connect(ctx.destination);
    vz.mic = me; vz.note = '';
    closeVz();
    const bd = 60 / man.bpm, tc = ctx.currentTime + 0.2;
    for (let k = 0; k < 4; k++) A.click(tc + k * bd, k === 0, man.metro ? MV[man.mv] : 1); // un compás de claqueta y entras
    me.s0 = tc + 4 * bd;
    man.part = part; renderAll();
    startRun(false, me.s0, mode === 'seq');
    if (!run) { vzFinish(); return; }
    say('Grabando la voz sobre ' + (mode === 'seq' ? 'todas las partes seguidas' : 'la parte ' + PARTS[part]) + ': un compás de claqueta y entras. Toca «Parar» al acabar.', 9000);
    renderAudio();
  }
  function vzFinish() { // se paró: la toma queda como la voz de Manual, cuadrada con el principio
    const me = vz.mic, sr = me.sr;
    vz.mic = null;
    me.node.onaudioprocess = null;
    try { me.src.disconnect(); me.node.disconnect(); me.mute.disconnect(); } catch (e) { /* ya suelto */ }
    me.stream.getTracks().forEach(t => t.stop());
    A.audioSession(A.baseSession());
    const skip = Math.max(0, Math.round((me.s0 + me.lat - me.t0) * sr)), len = Math.min(me.n - skip, Math.round(sr * VZ_MAX));
    renderAudio();
    if (!(len > sr * 0.3)) { say('No ha dado tiempo a grabar nada: la voz entra después de la claqueta.', 6000); return; }
    const pcm = new Int16Array(len);
    let pos = -skip, o = 0;
    for (const c of me.chunks) {
      for (let k = pos < 0 ? Math.min(c.length, -pos) : 0; k < c.length && o < len; k++) { const v = c[k] < -1 ? -1 : c[k] > 1 ? 1 : c[k]; pcm[o++] = v * 32767; }
      pos += c.length;
    }
    vzStop();
    const id = Date.now();
    vz.raw = { sr, pcm: pcm.buffer, id }; vz.buf = null;
    man.voz = { dur: len / sr, mode: me.mode, part: me.part, bpm: man.bpm, vol: man.voz ? man.voz.vol : 1, id };
    A.idb.put(VZ_KEY, vz.raw); save();
    setTimeout(() => say('Voz grabada (' + Math.round(len / sr) + ' s). Suena al dar a ' + (me.mode === 'seq' ? '«Seguido»' : '«Tocar» en la parte ' + PARTS[me.part]) + '. En «Voz» cambias su volumen, repites la toma o la quitas.', 9000), 60);
  }
  // ---------- Nombre de la parte ----------
  const partLabel = i => (man.parts[i].name ? PARTS[i] + ' · ' + man.parts[i].name : 'parte ' + PARTS[i]);
  function openName() {
    held.forEach((h, id) => padUp(id));
    $('m-nm-title').lastChild.textContent = 'Parte ' + PARTS[man.part];
    $('m-nm-in').value = man.parts[man.part].name || '';
    $('m-nm-no').hidden = !man.parts[man.part].name;
    $('m-nm-back').hidden = false; $('m-nm-sheet').hidden = false;
  }
  function closeName() { $('m-nm-in').blur(); $('m-nm-back').hidden = true; $('m-nm-sheet').hidden = true; }
  function setName(v) {
    const n = cleanName(v), P = man.parts[man.part];
    P.name = n; save(); closeName(); renderParts();
    say(n ? 'La parte ' + PARTS[man.part] + ' se llama «' + n + '». En Hacer tema (Normal) sale como «De Manual».' : 'Parte ' + PARTS[man.part] + ' sin nombre.');
  }
  // ---------- Efectos de cada pista: filtro, delay y reverb (los mismos que en Mezcla de Normal) ----------
  const FXK = { d: 'drums', c: 'chords', b: 'bass', m: 'mel' };
  let fxT = 'm';
  const fxHas = t => { const x = A.state.fx[FXK[t]]; return x.cut < 0.995 || x.del > 0 || x.rev > 0; };
  function renderFx() {
    const x = A.state.fx[FXK[fxT]], hz = A.fxHz(x.cut);
    $('m-fx-title').lastChild.textContent = TRACKS.find(t => t.id === fxT).name;
    $('m-fx-play').textContent = run ? '■ Parar' : '▶ Tocar';
    $('m-fx-tabs').querySelectorAll('button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.t === fxT ? 'true' : 'false'); b.classList.toggle('has', fxHas(b.dataset.t)); });
    $('m-fx-cut').value = Math.round(x.cut * 100); $('m-fx-cutv').textContent = x.cut >= 0.995 ? 'abierto' : hz >= 1000 ? (hz / 1000).toFixed(1).replace('.', ',') + ' k' : Math.round(hz) + ' Hz';
    $('m-fx-del').value = Math.round(x.del * 100); $('m-fx-delv').textContent = Math.round(x.del * 100);
    $('m-fx-rev').value = Math.round(x.rev * 100); $('m-fx-revv').textContent = Math.round(x.rev * 100);
    $('m-fx-time').textContent = 'Delay cada: ' + A.FX_TIMES[A.state.fx.time].name.toLowerCase();
    $('m-fx-off').disabled = !fxHas(fxT);
  }
  function openFx() {
    held.forEach((h, id) => padUp(id));
    fxT = man.track;
    $('m-fx-back').hidden = false; $('m-fx-sheet').hidden = false;
    renderFx();
  }
  function closeFx() { $('m-fx-back').hidden = true; $('m-fx-sheet').hidden = true; if (ed) edRender(); }
  function openQ() {
    if (free || (run && run.rec)) { say('Para de grabar antes de cuantizar.'); return; }
    held.forEach((h, id) => padUp(id));
    qDone = 0; qInst = '';
    $('m-q-back').hidden = false; $('m-q-sheet').hidden = false;
    renderQ();
    $('m-q-done').focus({ preventScroll: true });
  }
  function closeQ() { $('m-q-back').hidden = true; $('m-q-sheet').hidden = true; }
  function quantize(k) {
    const i = run ? run.part : man.part, P = man.parts[i], steps = barsOf(P) * 16, len = lenOf(P);
    const list = qSet(P);
    if (!steps || !list.length) return;
    pushUndo(i); qDone++;
    const pick = new Set(list), links = [];
    // las notas ligadas (deslizando el dedo) siguen pegadas a la anterior después de moverse
    for (let a = 0; a < P.ev.length; a++) if (P.ev[a].t !== 'd') { let cur = P.ev[a]; for (const x of chainOf(P.ev, a, len)) { links.push([cur, x]); cur = x; } }
    for (const e of P.ev) {
      delete e._skip; delete e._gl;
      if (!pick.has(e)) continue;
      let p = e.p + qOff(e, steps) * k;
      if (k === 1) p = Math.round(p * steps) / steps;
      e.p = ((p % 1) + 1) % 1;
      if (e.p > 1 - 1e-9) e.p = 0;
    }
    for (const [a, b] of links) { const d = b.p - a.p; if (d > 0.0005) a.d = d; else delete b.g; }
    P.ev.sort((a, b) => a.p - b.p);
    reindex(); save(); renderAll(); renderQ();
    say((k === 1 ? 'Cuantizado entero: ' : 'Cuantizado un poco: ') + (qWhat === 'part' ? 'la parte ' + PARTS[i] : qLabel(P) + ' de la parte ' + PARTS[i]) + '. «Deshacer» lo quita.');
  }
  // ---------- Pasar a Normal: las partes, nota a nota, a la canción del modo normal ----------
  let nx = { all: false, reps: 4, at: 'end' };
  function exportPart(P) { // lo que suena de una parte, ya con notas y sonidos concretos; sitios y duraciones, en fracción de la vuelta
    const len = lenOf(P), ev = P.ev, out = [], inChain = new Set();
    if (!len) return null;
    for (let i = 0; i < ev.length; i++) {
      const e = ev[i];
      if (man.mute[e.t] || inChain.has(e)) continue;
      const v = evVol(e) !== 1 ? { v: evVol(e) } : {};
      if (e.t === 'd') { out.push({ p: e.p, d: 0, x: Object.assign({ k: 'd', s: e.n, kit: e.kit || man.kit }, v) }); continue; }
      let d = Math.max((e.t === 'c' ? 0.16 : 0.09) / len, e.d);
      const chain = chainOf(ev, i, len), gl = []; // lo tocado deslizando el dedo: una sola nota que va cambiando de altura
      for (const x of chain) { inChain.add(x); gl.push([x.p - e.p, centsTo(e, x)]); }
      if (chain.length) { const z = chain[chain.length - 1]; d = Math.max(d, z.p + z.d - e.p); }
      let x;
      if (e.t === 'c') { const vo = A.voicing(e.n, cfgE(e)); x = { k: 'c', low: vo.low, up: vo.upper.slice(), c: e.n, inst: sOf(e) }; }
      else if (e.t === 'b') x = { k: 'b', m: bassMidi(e), snd: sOf(e) };
      else x = { k: 'm', m: melMidi(e), inst: sOf(e) };
      out.push(Object.assign({ p: e.p, d, x: Object.assign(x, v) }, gl.length ? { gl } : {}));
    }
    const bars = barsOf(P);
    return { bars, len: bars ? 0 : P.len, ev: out };
  }
  // Cada pista a su pestaña: lo grabado, cuadrado a semicorcheas y adaptado a lo que admite cada rejilla de Normal.
  // Un acorde por compás; el bajo, a tónica, quinta u octava de ese acorde; la melodía, de una en una y dentro de una octava.
  const flipMode = md => A.otherMode(md);
  const topOf = (list, def) => { const c = new Map(); let best = def, n = 0; for (const x of list) { const k = (c.get(x) || 0) + 1; c.set(x, k); if (k > n) { n = k; best = x; } } return best; };
  function freeBars(P, fresh) { // un bucle libre no tiene compás: se reparte en los que mejor le van
    if (!fresh) return Math.min(8, Math.max(1, Math.round(P.len / (240 / A.state.bpm))));
    let best = 1, err = Infinity;
    for (const n of [1, 2, 4, 8]) { const bpm = 240 * n / P.len, e = Math.abs(Math.log(bpm / 100)); if (bpm >= 50 && bpm <= 200 && e < err) { err = e; best = n; } }
    return best;
  }
  function exportGrid(which) {
    const fresh = A.songFresh, live = e => !man.mute[e.t], all = [];
    for (const i of which) for (const e of man.parts[i].ev) if (live(e)) all.push(e);
    const by = t => all.filter(e => e.t === t);
    const km = topOf(all.filter(e => e.t !== 'd').map(e => kOf(e) + ':' + mdOf(e)), man.key + ':' + man.mode).split(':'), K = +km[0], M = km[1]; // el tono en el que está casi todo
    const mainKit = topOf(by('d').map(e => e.kit || man.kit), man.kit);
    const chord = { color: topOf(by('c').map(e => cfgE(e).color), man.color), inst: topOf(by('c').map(sOf), man.inst), cpat: 0 };
    const bassSound = topOf(by('b').map(sOf), man.bass), melInst = topOf(by('m').map(sOf), man.mel);
    const stat = { n: all.length, adapted: 0, extra: 0 }; // adapted: notas que cambian de altura para caber; extra: acordes de más en un compás
    const harm = h => ({ key: K, mode: h.alt ? flipMode(M) : M, color: chord.color, inst: chord.inst });
    const chordMemo = new Map();
    const mapChord = e => { // el mismo acorde, visto desde el tono de destino
      if (kOf(e) === K && mdOf(e) === M) return { deg: e.n, alt: !!e.a };
      const id = e.n + ':' + kOf(e) + ':' + mdOf(e) + ':' + (e.a ? 1 : 0);
      if (chordMemo.has(id)) return chordMemo.get(id);
      const src = A.chordInfo(e.n, cfgE(e));
      let best = null, sc = -1;
      for (const alt of [false, true]) for (let d = 0; d < 7; d++) {
        const ci = A.chordInfo(d, harm({ alt })), dist = Math.min((ci.rootPc - src.rootPc + 12) % 12, (src.rootPc - ci.rootPc + 12) % 12);
        const s = (dist === 0 ? 100 : 10 - dist) + (ci.ints[1] === src.ints[1] ? 5 : 0) - (alt ? 1 : 0);
        if (s > sc) { sc = s; best = { deg: d, alt, near: s < 104 }; }
      }
      chordMemo.set(id, best);
      return best;
    };
    const hits = []; // dónde caen los acordes en cada compás, para elegir el ritmo que más se parece
    let freeBpm = 0;
    const parts = which.map(i => {
      const P = man.parts[i], n = barsOf(P) || freeBars(P, fresh), steps = n * 16;
      if (!barsOf(P) && !freeBpm) freeBpm = 240 * n / P.len;
      const at = e => { const s = Math.round(e.p * steps) % steps; return [Math.floor(s / 16), s % 16]; };
      const of = t => P.ev.filter(e => e.t === t && live(e)), bars = () => Array.from({ length: n }, () => []);
      const out = { n, d: [], c: [], h: [], b: [], m: [] };
      // Batería: cada golpe a su paso, con su kit (el más usado es el del patrón; los demás van como capas)
      const dk = Array.from({ length: n }, () => ({}));
      for (const e of of('d')) { const [b, st] = at(e), kit = e.kit || man.kit, k = dk[b][kit] || (dk[b][kit] = {}); (k[e.n] || (k[e.n] = [])).push(st); }
      const rows = k => Object.fromEntries(A.SLOTS.map(s => [s, A.row16(k && k[s])]));
      out.d = dk.map(k => { const ids = Object.keys(k); return ids.length ? { kit: mainKit, pattern: rows(k[mainKit]), layers: ids.filter(x => x !== mainKit).map(x => ({ kit: x, pattern: rows(k[x]), mutes: {} })) } : null; });
      // Acordes: uno por compás, el primero que suena en él
      const ce = of('c'), be = of('b'), cb = bars(), bb = bars();
      for (const e of ce) cb[at(e)[0]].push(e);
      for (const e of be) bb[at(e)[0]].push(e);
      const firstChord = ce.length ? mapChord(ce[0]) : null;
      let prev = null, prevEnd = -1;
      for (let b = 0; b < n; b++) {
        const list = cb[b];
        let h = null, c = null;
        if (list.length) {
          const first = list.reduce((a, e) => (at(e)[1] < at(a)[1] ? e : a));
          c = h = prev = mapChord(first);
          if (c.near) stat.adapted++;
          stat.extra += new Set(list.map(e => e.n + ':' + kOf(e) + ':' + mdOf(e) + ':' + (e.a ? 1 : 0))).size - 1;
          hits.push(new Set(list.map(e => at(e)[1])));
          prevEnd = Math.max(...list.map(e => Math.round(e.p * steps) + e.d * steps));
        } else if (ce.length && ((prev && prevEnd >= b * 16 + 8) || bb[b].length)) c = h = prev || firstChord; // sigue sonando el de antes, o hay bajo que lo necesita
        else if (!ce.length) h = { deg: 0, alt: false }; // sin acordes: el bajo va sobre la tónica
        out.c.push(c ? { deg: c.deg, alt: c.alt } : null); out.h.push(h ? { deg: h.deg, alt: h.alt } : null);
      }
      // Bajo: tónica, quinta u octava del acorde del compás
      out.b = bb.map((list, b) => {
        if (!list.length) return null;
        const h = out.h[b], root = A.fold(A.chordInfo(h.deg, harm(h)).rootPc, 28), R = { r: A.row16(), f: A.row16(), o: A.row16() };
        for (const e of list) {
          const st = at(e)[1], diff = bassMidi(e) - root, pc = ((diff % 12) + 12) % 12;
          const row = pc === 0 ? (diff >= 12 ? 'o' : 'r') : pc === 7 ? 'f' : pc <= 3 ? 'r' : pc <= 9 ? 'f' : 'o';
          if (pc !== 0 && pc !== 7) stat.adapted++;
          R.r[st] = R.f[st] = R.o[st] = false; R[row][st] = true;
        }
        return R;
      });
      // Melodía: una nota a la vez; cada una dura hasta la siguiente como mucho
      const me = of('m').map(e => ({ s: Math.round(e.p * steps) % steps, len: Math.max(1, Math.round(e.d * steps)), midi: melMidi(e) })).sort((a, b) => a.s - b.s);
      const cells = Array.from({ length: n }, () => new Array(16).fill(null));
      me.forEach((x, i) => {
        const nx = me[i + 1], len = Math.min(x.len, steps - x.s, nx ? nx.s - x.s : steps);
        for (let k = 0; k < len; k++) { const s = x.s + k; cells[Math.floor(s / 16)][s % 16] = { midi: x.midi, on: k === 0 }; }
      });
      const rowMidi = o => [0, 1, 2, 3, 4, 5, 6, 7].map(d => A.melMidi({ key: K, mode: M, oct: o, inst: melInst }, d));
      const pcDist = (a, b) => { const d = (((a - b) % 12) + 12) % 12; return Math.min(d, 12 - d); };
      out.m = cells.map(c => {
        if (!c.some(Boolean)) return null;
        let oct = 1, bestN = -1;
        for (const o of [1, 0, 2]) { const rm = rowMidi(o), hit = c.filter(x => x && rm.includes(x.midi)).length; if (hit > bestN) { bestN = hit; oct = o; } } // la octava en la que caben más notas
        const rm = rowMidi(oct), pat = Object.fromEntries(rm.map((_, d) => ['m' + d, A.row16()]));
        const rowOf = midi => { let d = rm.indexOf(midi); if (d >= 0) return [d, true]; d = 0; for (let k = 1; k < 8; k++) if (pcDist(rm[k], midi) < pcDist(rm[d], midi)) d = k; return [d, false]; };
        c.forEach((x, st) => {
          if (!x) return;
          const [d, exact] = rowOf(x.midi), row = pat['m' + d];
          if (x.on && !exact) stat.adapted++;
          if (x.on && st > 1 && row[st - 1] && row[st - 2]) row[st - 1] = false; // la misma nota repetida: un hueco para que se oiga volver a entrar
          row[st] = true;
        });
        return { pat, oct };
      });
      return out;
    });
    if (hits.length) { // el ritmo de acordes de Normal que más se parece a lo tocado
      let sc = -1;
      A.CPATS.forEach((cp, i) => {
        if (cp.arp) return;
        const H = new Set(cp.hits.map(h => h[0]));
        let s = 0;
        for (const S of hits) { let both = 0; S.forEach(x => { if (H.has(x)) both++; }); s += both / (S.size + H.size - both); }
        if (s > sc + 1e-9) { sc = s; chord.cpat = i; }
      });
    }
    const barred = which.some(i => barsOf(man.parts[i]));
    return { key: K, mode: M, bpm: barred ? man.bpm : freeBpm || man.bpm, free: !barred, parts, chord, bassSound, melInst, stat };
  }
  const nxFilled = () => man.parts.map((P, i) => i).filter(i => man.parts[i].ev.length && lenOf(man.parts[i]));
  const nxWhich = () => { const f = nxFilled(); return nx.all || !f.includes(man.part) ? f : [man.part]; };
  const nxSize = P => { const b = barsOf(P); return b ? b + (b === 1 ? ' compás' : ' compases') : (Math.round(P.len * 10) / 10 + ' s').replace('.', ','); };
  function renderNx() {
    const filled = nxFilled(), cur = filled.includes(man.part);
    if (filled.length < 2) nx.all = false;
    const which = nxWhich(), end = A.songEnd, letters = which.map(i => PARTS[i]);
    $('m-nx-title').lastChild.textContent = letters.length > 1 ? 'Partes ' + letters.join(', ') : 'Parte ' + letters[0];
    const [one, all] = $('m-nx-what').querySelectorAll('button');
    one.textContent = 'Parte ' + PARTS[man.part]; all.textContent = 'Todas: ' + filled.map(i => PARTS[i]).join(', ');
    one.setAttribute('aria-pressed', nx.all ? 'false' : 'true'); all.setAttribute('aria-pressed', nx.all ? 'true' : 'false');
    $('m-nx-what').hidden = filled.length < 2 || !cur;
    root.querySelectorAll('#m-nx-reps button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.r === nx.reps ? 'true' : 'false'));
    $('m-nx-at').hidden = end === 0;
    const [aEnd, aStart] = $('m-nx-at').querySelectorAll('button');
    aEnd.textContent = 'Detrás de lo que hay · compás ' + (end + 1);
    aEnd.setAttribute('aria-pressed', nx.at === 'end' ? 'true' : 'false'); aStart.setAttribute('aria-pressed', nx.at === 'start' ? 'true' : 'false');
    const muted = TRACKS.filter(t => man.mute[t.id]).map(t => t.name.toLowerCase());
    const grid = man.nx === 'grid', G = grid ? exportGrid(which) : null;
    root.querySelectorAll('#m-nx-how button').forEach(b => b.setAttribute('aria-pressed', b.dataset.h === man.nx ? 'true' : 'false'));
    const size = (i, k) => (G && !barsOf(man.parts[i]) ? G.parts[k].n + (G.parts[k].n === 1 ? ' compás' : ' compases') + ' (bucle libre)' : nxSize(man.parts[i]));
    let info = which.map((i, k) => 'Parte ' + PARTS[i] + ': ' + size(i, k) + ' × ' + nx.reps).join(' · ') + (muted.length ? '. No pasa lo callado: ' + muted.join(', ') + '.' : '.');
    if (which.some(i => hasAuto(man.parts[i]))) info += ' El movimiento del filtro no pasa a Normal: se queda en Manual.';
    if (G) info += ' ' + nxNote(G);
    $('m-nx-info').textContent = info;
    $('m-nx-about').textContent = grid
      ? 'Recomendado para montar un tema. Batería, acordes, bajo y melodía van cada uno a su pestaña como patrones numerados, y a Hacer tema en orden, cada uno en su pista: se editan como cualquier patrón de Normal (en Hacer tema, «Editar ›» te lleva a cada uno). Para caber en las rejillas todo se cuadra a semicorcheas y se simplifica: un acorde por compás, el bajo a tónica, quinta u octava de ese acorde, y la melodía de una en una nota y dentro de una octava. No pasan el volumen de cada nota ni los deslizamientos. Aquí no se borra nada.'
      : 'Pasa idéntico a como suena aquí: cada nota en su sitio, con su tono, su sonido, su kit y su volumen. Las pistas calladas (M) no pasan. En Hacer tema queda todo junto en la pista DIR, como una grabación que suena encima de lo que haya pintado en esos compases: no va por patrones ni se edita nota a nota (en la pestaña Directo puedes callar o borrar cada pista). Aquí no se borra nada.';
    $('m-nx-go').textContent = 'Pasar a Normal ›';
  }
  function nxNote(G) { // qué cambia al pasar a las rejillas
    const s = G.stat, bits = [];
    if (s.adapted) bits.push(s.adapted + (s.adapted === 1 ? ' cambia' : ' cambian') + ' de altura para caber');
    if (s.extra) bits.push(s.extra + (s.extra === 1 ? ' acorde de más se queda' : ' acordes de más se quedan') + ' fuera (uno por compás)');
    return bits.length ? 'De ' + s.n + ' notas, ' + bits.join(' y ') + '.' : 'Las ' + s.n + ' notas caben tal cual, cuadradas a semicorcheas.';
  }
  function openNx() {
    if (free) { say('Cierra antes el bucle que estás grabando.'); return; }
    if (run && run.rec) { say('Para la grabación antes de pasar la parte a Normal.'); return; }
    if (!nxFilled().length) { say('Todavía no hay nada grabado que pasar a Normal.'); return; }
    held.forEach((h, id) => padUp(id));
    const P = man.parts[man.part], b = barsOf(P);
    nx.reps = b >= 8 ? 1 : b >= 4 ? 2 : 4;
    nx.all = false; nx.at = 'end';
    $('m-nx-back').hidden = false; $('m-nx').hidden = false;
    renderNx();
    $('m-nx-done').focus({ preventScroll: true });
  }
  function closeNx() { $('m-nx-back').hidden = true; $('m-nx').hidden = true; }
  function goNx() {
    const which = nxWhich(), parts = which.map(i => exportPart(man.parts[i])).filter(Boolean);
    const name = which.length > 1 ? 'partes ' + which.map(i => PARTS[i]).join(', ') : 'parte ' + PARTS[which[0]];
    if (run) stopRun();
    const title = name + (nx.reps > 1 ? ' × ' + nx.reps : '');
    let err;
    if (man.nx === 'grid') { const G = exportGrid(which); err = A.openManualGrid(Object.assign(G, { name: title, reps: nx.reps, at: nx.at, note: nxNote(G), names: which.map(i => man.parts[i].name || '') })); }
    else err = A.openManual({ name: title, bpm: man.bpm, reps: nx.reps, at: nx.at, parts });
    if (err) { $('m-nx-info').textContent = err; return; }
    closeNx();
  }
  // ---------- Editor de una pista: tocar la pista la abre ampliada para mover cada nota y cambiarle el volumen ----------
  let ed = null; // { t, part, sel, zoom, x (principio de lo que se ve, 0..1), dirty, drag }
  const ED_GUT = 40; // columna de nombres, a la izquierda
  const edPart = () => man.parts[ed.part];
  const edSnd = e => (e.t === 'd' ? e.kit || man.kit : sOf(e)); // el instrumento de una nota: su kit o su sonido
  const edAll = () => edPart().ev.filter(e => e.t === ed.t); // toda la pista
  const edList = () => edAll().filter(e => edSnd(e) === ed.snd); // lo que se edita: las notas del instrumento elegido; las demás se ven en gris
  const sndName = (t, id) => (t === 'd' ? (A.KITS[id] || {}).name : t === 'b' ? (A.BASS_SOUNDS[id] || {}).name : (A.INST[id] || {}).name) || id;
  function edSounds() { // los instrumentos que se han tocado en esta pista (en cualquier parte), y el que está puesto ahora en los pads
    const now = ed.t === 'd' ? man.kit : trackSound(man, ed.t), ids = [];
    for (const e of edAll()) if (!ids.includes(edSnd(e))) ids.push(edSnd(e));
    for (const P of man.parts) for (const e of P.ev) if (e.t === ed.t && !ids.includes(edSnd(e))) ids.push(edSnd(e));
    if (!ids.includes(now)) ids.push(now);
    if (!ids.includes(ed.snd)) ids.push(ed.snd);
    return ids;
  }
  const edKM = () => { const L = edList().length ? edList() : edAll(); return L.length && new Set(L.map(e => e.k + e.md)).size > 1 ? null : L.length ? { key: L[0].k, mode: L[0].md } : { key: man.key, mode: man.mode }; };
  const edQ = e => (e.o || 0) * 7 + e.n; // altura de una nota de bajo o melodía, en grados de la escala
  function edRows() { // filas del dibujo, de arriba abajo
    // si todo va en el mismo tono, las filas llevan los nombres de las notas; si no, el número de grado
    if (ed.t === 'd') { const kit = A.KITS[ed.snd] ? ed.snd : man.kit; return DRUMS.map(n => ({ key: n, label: A.KITS[kit].slots[n][1] || A.KITS[kit].slots[n][0].slice(0, 4) })); }
    const K = edKM();
    if (ed.t === 'c') return [6, 5, 4, 3, 2, 1, 0].map(n => ({ key: n, label: K ? A.chordInfo(n, Object.assign(cfg(false), K)).name : (n + 1) + 'º' }));
    const qs = edAll().map(edQ), o0 = (ed.t === 'b' ? man.octB : man.octM) * 7;
    let lo = (qs.length ? Math.min.apply(null, qs) : o0) - 2, hi = (qs.length ? Math.max.apply(null, qs) : o0 + 7) + 2;
    while (hi - lo < 9) { if (hi < 21) hi++; if (hi - lo < 9 && lo > 0) lo--; if (hi >= 21 && lo <= 0) break; }
    lo = Math.max(0, lo); hi = Math.min(21, hi);
    const rows = [];
    for (let q = hi; q >= lo; q--) rows.push({ key: q, label: K ? A.noteName((K.key + A.SCALES[K.mode][q % 7]) % 12, K) : (q % 7 + 1) + 'ª' });
    return rows;
  }
  const edRowOf = (e, rows) => rows.findIndex(r => r.key === (ed.t === 'b' || ed.t === 'm' ? edQ(e) : e.n));
  function edGeo() {
    const cv = $('m-ed-cv'), w = cv.clientWidth, h = cv.clientHeight, rows = edRows(), tw = w - ED_GUT;
    return { cv, w, h, rows, tw, rowH: (h - 12) / rows.length, px: ed.zoom * tw, xOf: p => ED_GUT + (p - ed.x) * ed.zoom * tw };
  }
  const edClampX = () => { ed.x = Math.min(1 - 1 / ed.zoom, Math.max(0, ed.x)); };
  function edShow(e) { // que la nota elegida quede a la vista
    const span = 1 / ed.zoom;
    if (e.p < ed.x + span * 0.06 || e.p > ed.x + span * 0.9) { ed.x = e.p - span * 0.4; edClampX(); }
  }
  function edTouch() { // antes de cada cambio: fuera del editor, un solo «Deshacer» lo quita todo; dentro, se deshace paso a paso
    if (!ed.dirty) { pushUndo(ed.part); ed.dirty = true; }
    if (!ed.step) { const P = edPart(); ed.hist.push({ bars: P.bars, len: P.len, ev: P.ev.map(e => Object.assign({}, e)) }); if (ed.hist.length > 40) ed.hist.shift(); ed.step = true; }
  }
  function edUndo() {
    if (!ed) return;
    const u = ed.hist.pop();
    if (!u) { $('m-ed-info').textContent = 'No hay nada que deshacer aquí.'; return; }
    const P = edPart();
    P.ev = u.ev; P.bars = u.bars; P.len = u.len;
    ed.sel = null; ed.step = false; ed.drag = null;
    reindex(); save(); edRender(); draw(); renderOpts();
  }
  function edCommit() {
    ed.step = false; // el siguiente cambio es otro paso
    edPart().ev.sort((a, b) => a.p - b.p);
    reindex(); save(); edRender(); draw();
  }
  function edHear(e) {
    if (!e) return;
    A.whenRunning(() => { const len = lenOf(edPart()) || 2; sound(e, A.ctx.currentTime, e.t === 'd' ? 0 : Math.min(1.2, Math.max(0.25, e.d * len))); });
  }
  function edWhere(e) {
    const P = edPart(), bars = barsOf(P), len = lenOf(P);
    if (!bars) return 'a los ' + (e.p * len).toFixed(2).replace('.', ',') + ' s';
    const b = e.p * bars * 4, beat = (b % 4) + 1;
    return 'compás ' + (Math.floor(b / 4) + 1) + ', tiempo ' + (Math.abs(beat - Math.round(beat)) < 0.005 ? String(Math.round(beat)) : beat.toFixed(2).replace('.', ','));
  }
  function edName(e) {
    if (e.t === 'd') return A.KITS[e.kit || man.kit].slots[e.n][0] + ' · ' + A.KITS[e.kit || man.kit].name;
    if (e.t === 'c') return A.chordInfo(e.n, cfgE(e)).name;
    return A.noteName((kOf(e) + A.SCALES[mdOf(e)][e.n % 7]) % 12, { key: kOf(e), mode: mdOf(e) });
  }
  function edRender() {
    if (!ed) return;
    const T = TRACKS.find(t => t.id === ed.t), list = edList(), e = ed.sel, drum = ed.t === 'd';
    $('m-ed-title').firstChild.textContent = 'Parte ' + PARTS[ed.part]; $('m-ed-title').lastChild.textContent = T.name;
    $('m-ed-undo').disabled = !ed.hist.length;
    $('m-ed-play').textContent = run ? '■ Parar' : '▶ Tocar';
    $('m-ed-ctl').setAttribute('aria-disabled', e ? 'false' : 'true');
    const ids = edSounds(), others = edAll().length - list.length;
    $('m-ed-snds').innerHTML = '<button data-solo aria-pressed="' + (solo && solo.ed ? 'true' : 'false') + '" class="solo">Solo</button>' + ids.map(id => { const n = edAll().filter(x => edSnd(x) === id).length; return '<button data-s="' + id + '" aria-pressed="' + (id === ed.snd ? 'true' : 'false') + '">' + sndName(ed.t, id) + (n ? ' <small>' + n + '</small>' : '') + '</button>'; }).join('')
      + '<button class="more" data-more="1">＋ Otro</button><button class="more" data-fx="1">Efectos</button>';
    $('m-ed-paint').setAttribute('aria-pressed', ed.paint ? 'true' : 'false');
    const grey = others ? ' En gris, ' + (others === 1 ? 'la nota' : 'las ' + others + ' notas') + ' de los otros instrumentos: toca su nombre arriba para editarlas.' : '';
    $('m-ed-info').textContent = e ? 'Nota ' + (list.indexOf(e) + 1) + ' de ' + list.length + ' · ' + edName(e) + ' · ' + edWhere(e) + '. Arrástrala para moverla' + (drum ? '.' : '; tira del tirador de su derecha para estirarla.')
      : ed.paint ? 'Pintar: toca el lienzo para poner una nota de ' + sndName(ed.t, ed.snd) + (barsOf(edPart()) ? ', en su semicorchea' : '') + '. Toca una nota para elegirla.' + grey
      : list.length + (list.length === 1 ? ' nota' : ' notas') + ' de ' + sndName(ed.t, ed.snd) + '. Toca una para elegirla y arrástrala para moverla. Arrastra el fondo para ver el resto.' + grey;
    const v = Math.round((e ? evVol(e) : 1) * 100);
    $('m-ed-vol').value = v; $('m-ed-volv').textContent = v + ' %';
    $('m-ed-pl').textContent = drum ? 'Sonido' : ed.t === 'c' ? 'Acorde' : 'Nota';
    $('m-ed-dl').hidden = drum; root.querySelectorAll('#m-ed [data-du]').forEach(b => { b.hidden = drum; });
    $('m-ed-snap').hidden = !barsOf(edPart());
    edPaint();
  }
  function edPaint(pos) {
    if (!ed || $('m-ed').hidden) return;
    const G = edGeo(), cv = G.cv, w = G.w, h = G.h, dpr = window.devicePixelRatio || 1;
    if (!w || !h) return;
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
    if (!css) draw();
    if (pos === undefined) pos = run && run.part === ed.part && A.ctx ? (((A.ctx.currentTime - run.t0) / run.len) % 1 + 1) % 1 : -1;
    const g = cv.getContext('2d'), bars = barsOf(edPart()), rh = G.rowH, top = 2;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, w, h);
    g.fillStyle = css.cell; g.beginPath(); g.roundRect ? g.roundRect(0, 0, w, h, 10) : g.rect(0, 0, w, h); g.fill();
    g.save(); g.beginPath(); g.rect(ED_GUT, 0, G.tw, h); g.clip();
    g.fillStyle = css.beat;
    G.rows.forEach((r, i) => { if (i) g.fillRect(ED_GUT, top + i * rh - 0.25, G.tw, 0.5); });
    if (bars) { // la rejilla orienta; las notas van donde tú las pongas
      const nb = bars * 16, fine = G.px / nb >= 9;
      for (let i = 0; i <= nb; i++) {
        if (i % 4 && !fine) continue;
        const x = Math.round(G.xOf(i / nb));
        if (x < ED_GUT - 2 || x > w + 2) continue;
        g.globalAlpha = i % 4 ? 0.45 : 1;
        g.fillRect(x - (i % 16 ? 0.5 : 1.5), 0, i % 16 ? 1 : 3, h - 10);
      }
      g.globalAlpha = 1;
    }
    // Notas fantasma, en gris: las de las otras pistas (finas) y las de los otros instrumentos de esta pista
    g.fillStyle = css.ink;
    if (ed.t === 'b' || ed.t === 'm') {
      const K = edKM(), rpc = K ? G.rows.map(r => (K.key + A.SCALES[K.mode][r.key % 7]) % 12) : null;
      if (rpc) for (const e of edPart().ev) {
        if (e.t === 'd' || e.t === ed.t || man.mute[e.t]) continue;
        const pcs = e.t === 'c' ? (ci => ci.ints.map(i => (ci.rootPc + i) % 12))(A.chordInfo(e.n, cfgE(e))) : [(((e.t === 'b' ? bassMidi(e) : melMidi(e)) % 12) + 12) % 12];
        const x = G.xOf(e.p), nw = Math.max(6, e.d * G.px);
        if (x + nw < ED_GUT || x > w) continue;
        g.globalAlpha = 0.13;
        for (const pc of pcs) { const r = e.t === 'm' ? rpc.indexOf(pc) : rpc.lastIndexOf(pc); if (r >= 0) g.fillRect(x, top + r * rh + rh * 0.34, nw, Math.max(2, rh * 0.32)); } // lo más grave, abajo; la melodía, arriba
      }
    }
    for (const e of edAll()) {
      if (edSnd(e) === ed.snd) continue;
      const r = edRowOf(e, G.rows);
      if (r < 0) continue;
      const x = G.xOf(e.p), nw = e.t === 'd' ? 9 : Math.max(9, e.d * G.px);
      if (x + nw < ED_GUT || x > w) continue;
      g.globalAlpha = 0.3;
      g.beginPath(); g.roundRect ? g.roundRect(x, top + r * rh + 1.5, nw, Math.max(4, rh - 3), 2.5) : g.rect(x, top + r * rh + 1.5, nw, Math.max(4, rh - 3)); g.fill();
    }
    g.globalAlpha = 1;
    for (const e of edList()) for (const wrap of [0, 1]) { // wrap: el trozo que da la vuelta y asoma al principio
      const r = edRowOf(e, G.rows);
      if (r < 0) continue;
      const x = G.xOf(e.p - wrap), nw = e.t === 'd' ? 9 : Math.max(9, e.d * G.px), y = top + r * rh + 1.5, nh = Math.max(4, rh - 3);
      if (x + nw < ED_GUT + 2 || x > w) continue;
      g.globalAlpha = 0.35 + 0.65 * Math.min(1, evVol(e));
      g.fillStyle = e.t === 'd' ? A.SLOT_COLOR[e.n] : A.DEG_COLOR[e.n % 7];
      g.beginPath(); g.roundRect ? g.roundRect(x, y, nw, nh, 2.5) : g.rect(x, y, nw, nh); g.fill();
      g.globalAlpha = 1;
      if (e === ed.sel) {
        g.strokeStyle = css.ink; g.lineWidth = 2.5; g.beginPath(); g.roundRect ? g.roundRect(x - 2, y - 2, nw + 4, nh + 4, 4) : g.rect(x - 2, y - 2, nw + 4, nh + 4); g.stroke();
        if (e.t !== 'd') { // el tirador para estirarla
          const hx = x + nw + 2, hh = Math.max(nh + 8, 22), hy = y + nh / 2 - hh / 2;
          g.fillStyle = css.ink; g.beginPath(); g.roundRect ? g.roundRect(hx, hy, 12, hh, 4) : g.rect(hx, hy, 12, hh); g.fill();
          g.fillStyle = css.bg; g.fillRect(hx + 3.5, hy + hh / 2 - 5, 1.5, 10); g.fillRect(hx + 7, hy + hh / 2 - 5, 1.5, 10);
        }
      }
    }
    if (pos >= 0) { g.fillStyle = css.ink; g.fillRect(G.xOf(pos), 0, 2, h - 10); }
    g.restore();
    g.fillStyle = css.ink; g.globalAlpha = 0.75; g.font = '700 10px ' + (getComputedStyle(root).fontFamily || 'sans-serif'); g.textBaseline = 'middle';
    G.rows.forEach((r, i) => { if (rh >= 9) g.fillText(r.label, 6, top + i * rh + rh / 2 + 0.5, ED_GUT - 9); });
    g.globalAlpha = 0.25; g.fillRect(ED_GUT, h - 7, G.tw, 3); // por dónde vas dentro de la vuelta
    g.globalAlpha = 0.8; g.fillRect(ED_GUT + ed.x * G.tw, h - 7, Math.max(10, G.tw / ed.zoom), 3);
    g.globalAlpha = 1;
  }
  function edHit(cx, cy, list, far) { // la nota más cercana al dedo, con margen: son pequeñas
    const G = edGeo(), box = G.cv.getBoundingClientRect(), x = cx - box.left, y = cy - box.top;
    let best = null, bd = far === undefined ? 18 : far;
    for (const e of list || edList()) {
      const r = edRowOf(e, G.rows);
      if (r < 0) continue;
      const nw = e.t === 'd' ? 9 : Math.max(9, e.d * G.px), ny = 2 + r * G.rowH;
      for (const wrap of [0, 1]) {
        const nx = G.xOf(e.p - wrap);
        if (wrap && nx + nw < ED_GUT + 2) continue;
        const dx = x < nx ? nx - x : x > nx + nw ? x - nx - nw : 0, dy = y < ny ? ny - y : y > ny + G.rowH ? y - ny - G.rowH : 0;
        const d = dx + dy * 1.4 + (e === ed.sel ? -3 : 0);
        if (d < bd) { bd = d; best = e; }
      }
    }
    return best;
  }
  function edGrip(cx, cy) { // ¿el dedo cae en el tirador de la nota elegida?
    const e = ed.sel;
    if (!e || e.t === 'd' || edList().indexOf(e) < 0) return false;
    const G = edGeo(), box = G.cv.getBoundingClientRect(), x = cx - box.left, y = cy - box.top, r = edRowOf(e, G.rows);
    if (r < 0) return false;
    const nw = Math.max(9, e.d * G.px), ny = 2 + r * G.rowH;
    return [G.xOf(e.p) + nw, G.xOf(e.p - 1) + nw].some(end => end > ED_GUT && x >= end - 4 && x <= end + 26 && y >= ny - 12 && y <= ny + G.rowH + 12);
  }
  function edAdd(cx, cy) { // Pintar: una nota nueva del instrumento elegido, donde se toca
    const P = edPart(), G = edGeo(), box = G.cv.getBoundingClientRect(), x = cx - box.left, y = cy - box.top;
    if (x < ED_GUT || y > G.h - 10) return;
    if (P.ev.length >= MAX_EV) { say('Esta parte está llena: no caben más notas.'); return; }
    if (!P.bars && !P.len) P.bars = man.bars; // la parte se queda con la medida de ahora
    const bars = barsOf(P), len = lenOf(P), n16 = bars * 16, row = G.rows[Math.min(G.rows.length - 1, Math.max(0, Math.floor((y - 2) / G.rowH)))];
    let pos = ed.x + (x - ED_GUT) / G.px;
    if (n16) pos = Math.floor(pos * n16 + 0.001) / n16; // a la semicorchea en la que cae el dedo
    pos = Math.min(0.9995, Math.max(0, pos));
    const K = edKM() || { key: man.key, mode: man.mode }, last = ed.sel && ed.sel.t === ed.t ? ed.sel.d : 0;
    let e;
    if (ed.t === 'd') e = { t: 'd', p: pos, d: 0, n: row.key, kit: ed.snd };
    else {
      const d = last || (ed.t === 'c' ? (bars ? 2 / (bars * 4) : 0.8 / len) : bars ? 2 / n16 : 0.25 / len);
      e = ed.t === 'c' ? { t: 'c', p: pos, d, n: row.key, a: false } : { t: ed.t, p: pos, d, o: Math.min(2, Math.floor(row.key / 7)), n: 0 };
      if (ed.t !== 'c') e.n = row.key - 7 * e.o;
      e.k = K.key; e.md = K.mode; e.s = ed.snd;
      pinEv(man, e);
    }
    edTouch(); P.ev.push(e); ed.sel = e; edCommit(); renderOpts(); edHear(e);
  }
  function openPk() { // todos los instrumentos de este tipo de pista
    const list = ed.t === 'd' ? A.KIT_ORDER : ed.t === 'b' ? A.BASS_ORDER : ed.t === 'c' ? A.INST_ORDER : A.MEL_ORDER;
    $('m-pk-title').lastChild.textContent = TRACKS.find(t => t.id === ed.t).name;
    $('m-pk-grid').innerHTML = list.map(id => '<button data-s="' + id + '" aria-pressed="' + (id === ed.snd ? 'true' : 'false') + '">' + sndName(ed.t, id) + '</button>').join('');
    $('m-pk-back').hidden = false; $('m-pk-sheet').hidden = false;
  }
  function closePk() { $('m-pk-back').hidden = true; $('m-pk-sheet').hidden = true; }
  function edHearSound() { // una nota de muestra del instrumento elegido
    const K = edKM() || { key: man.key, mode: man.mode };
    const e = ed.t === 'd' ? { t: 'd', p: 0, d: 0, n: 'kick', kit: ed.snd } : pinEv(man, { t: ed.t, p: 0, d: 0.1, n: 0, o: ed.t === 'b' ? man.octB : man.octM, a: false, k: K.key, md: K.mode, s: ed.snd });
    setTimeout(() => edHear(e), 250); // deja un momento para que cargue el sonido
  }
  function edPickSound(id) {
    if (!ed || id === ed.snd) return;
    ed.snd = id; ed.sel = edList()[0] || null;
    if (solo && solo.ed) solo.snd = id;
    if (ed.t === 'd') { if (A.KITS[id]) A.loadKit(id); } else if (ed.t === 'b') { if (A.BASS_SOUNDS[id]) A.loadBass(id); } else if (A.INST[id]) A.loadInst(id);
    if (!ed.sel) ed.paint = true; else edShow(ed.sel);
    edRender();
  }
  function openEd(t, p) {
    const T = TRACKS.find(x => x.id === t);
    if (free || (run && run.rec)) { say('Termina de grabar y toca la pista para retocar sus notas.'); return; }
    const part = run ? run.part : man.part, list = man.parts[part].ev.filter(e => e.t === t);
    if (man.track !== t) { man.track = t; save(); renderTracks(); renderSound(); renderPads(); renderHint(); }
    const P = man.parts[part], bars = barsOf(P);
    if (!list.length && !lenOf(P)) { say('Para pintar notas en una parte vacía, elige antes un bucle de 1, 2, 4 u 8 compases (o graba algo).'); return; }
    held.forEach((h, id) => padUp(id));
    ed = { t, part, sel: null, snd: t === 'd' ? man.kit : trackSound(man, t), paint: !list.length, hist: [], step: false, zoom: Math.max(1, Math.min(8, bars ? bars : Math.round(lenOf(P) / 3))), x: 0, dirty: false, drag: null };
    if (list.length) {
      ed.sel = list.reduce((a, e) => (Math.abs(e.p - p) < Math.abs(a.p - p) ? e : a), list[0]); // empieza por la nota que tocaste, y por su instrumento
      ed.snd = edSnd(ed.sel);
      ed.x = ed.sel.p - 0.4 / ed.zoom;
    } else ed.x = p - 0.5 / ed.zoom;
    edClampX();
    $('m-ed-back').hidden = false; $('m-ed').hidden = false;
    edRender();
    $('m-ed-done').focus({ preventScroll: true });
  }
  function closeEd(quiet) {
    if (!ed) return;
    const dirty = ed.dirty;
    ed = null;
    if (solo && solo.ed) { solo = null; sounding.forEach(s => A.release(s.v, 0.05)); sounding = []; renderTracks(); }
    $('m-ed-back').hidden = true; $('m-ed').hidden = true;
    if (!quiet) { renderAll(); if (dirty) say('Notas retocadas. «Deshacer» deja la parte como estaba antes de abrir el editor.'); }
  }
  function edStep(k) { // ◀ ▶ un pelín (10 ms); ◀◀ ▶▶ una semicorchea, o una décima de segundo en un bucle libre
    const P = edPart(), bars = barsOf(P), len = lenOf(P);
    return Math.abs(k) === 1 ? 0.01 / len : bars ? 1 / (bars * 16) : 0.1 / len;
  }
  function edBuild() {
    const cv = $('m-ed-cv'), on = (id, fn) => $(id).addEventListener('click', fn);
    const pick = (e, hear) => { ed.sel = e; if (e) { edShow(e); if (hear) edHear(e); } edRender(); };
    const withSel = fn => () => { if (ed && ed.sel) fn(ed.sel); };
    $('m-cv').addEventListener('click', e => {
      const box = e.currentTarget.getBoundingClientRect(), k = Math.min(3, Math.max(0, Math.floor((e.clientY - box.top) / (box.height / 4))));
      openEd(TRACKS[k].id, Math.min(1, Math.max(0, (e.clientX - box.left) / box.width)));
    });
    on('m-ed-done', () => closeEd()); on('m-ed-back', () => closeEd());
    on('m-ed-play', () => { onPlay(); edRender(); });
    cv.addEventListener('pointerdown', e => {
      if (!ed || ed.drag) return;
      e.preventDefault();
      const grip = edGrip(e.clientX, e.clientY);
      const hit = grip ? ed.sel : edHit(e.clientX, e.clientY, null, ed.paint ? 3 : 18); // al pintar, solo cuenta dar de lleno en una nota
      ed.drag = { id: e.pointerId, x0: e.clientX, y0: e.clientY, hit, grip, d0: hit ? hit.d : 0, p0: hit ? hit.p : 0, v0: ed.x, moved: false };
      try { cv.setPointerCapture(e.pointerId); } catch (err) { /* da igual */ }
      if (hit && hit !== ed.sel) { ed.sel = hit; edRender(); }
    });
    cv.addEventListener('pointermove', e => {
      const d = ed && ed.drag;
      if (!d || d.id !== e.pointerId) return;
      const dx = e.clientX - d.x0;
      if (!d.moved && Math.abs(dx) < 7) return;
      d.moved = true;
      const G = edGeo();
      if (d.grip) { edTouch(); d.hit.d = Math.min(0.9, Math.max(0.04 / lenOf(edPart()), d.d0 + dx / G.px)); reindex(); edRender(); }
      else if (d.hit) { edTouch(); d.hit.p = Math.min(0.9995, Math.max(0, d.p0 + dx / G.px)); edPart().ev.sort((a, b) => a.p - b.p); reindex(); edRender(); }
      else { ed.x = d.v0 - dx / G.px; edClampX(); edPaint(); }
    });
    const up = e => {
      const d = ed && ed.drag;
      if (!d || d.id !== e.pointerId) return;
      ed.drag = null;
      if (d.hit && d.moved) { edCommit(); edHear(d.hit); }
      else if (!d.moved && !d.hit && e.type === 'pointerup') {
        const other = edHit(d.x0, d.y0, edAll().filter(x => edSnd(x) !== ed.snd), ed.paint ? 3 : 14); // una nota gris: pasa a editarse su instrumento
        if (other) { edPickSound(edSnd(other)); pick(other, true); }
        else if (ed.paint) edAdd(d.x0, d.y0);
        else pick(null, false);
      }
      else if (!d.moved) pick(d.hit, true);
    };
    cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
    const near = k => () => { const l = edList(); if (!l.length) return; const i = l.indexOf(ed.sel); pick(l[i < 0 ? (k > 0 ? 0 : l.length - 1) : (i + k + l.length) % l.length], true); };
    on('m-ed-prev', near(-1)); on('m-ed-next', near(1));
    on('m-ed-paint', () => { ed.paint = !ed.paint; if (ed.paint) ed.sel = null; edRender(); });
    $('m-ed-snds').addEventListener('click', e => {
      if (e.target.closest('[data-solo]')) { // oír solo el instrumento que se edita
        const on = !(solo && solo.ed);
        setSolo(on ? { t: ed.t, snd: ed.snd, ed: true } : null);
        $('m-ed-info').textContent = on ? 'Solo ' + sndName(ed.t, ed.snd) + ': dale a Tocar y lo demás calla. Vuelve a pulsar «Solo» para oírlo todo.' : 'Vuelve a sonar todo.';
        return;
      }
      const b = e.target.closest('[data-s]');
      if (b) { edPickSound(b.dataset.s); return; }
      if (e.target.closest('[data-more]')) openPk();
      else if (e.target.closest('[data-fx]')) { openFx(); fxT = ed.t; renderFx(); }
    });
    on('m-ed-undo', edUndo);
    on('m-pk-done', closePk); on('m-pk-back', closePk);
    $('m-pk-grid').addEventListener('click', e => { const b = e.target.closest('[data-s]'); if (!b) return; closePk(); ed.paint = true; if (b.dataset.s === ed.snd) edRender(); else { edPickSound(b.dataset.s); ed.paint = true; ed.sel = null; edRender(); } edHearSound(); });
    const zoom = k => () => { const mid = ed.sel ? ed.sel.p : ed.x + 0.5 / ed.zoom; ed.zoom = Math.min(16, Math.max(1, ed.zoom * k)); ed.x = mid - 0.5 / ed.zoom; edClampX(); edPaint(); };
    on('m-ed-zout', zoom(0.5)); on('m-ed-zin', zoom(2));
    const vol = $('m-ed-vol');
    vol.addEventListener('input', withSel(e => { edTouch(); const v = Math.min(VOL_MAX, Math.max(VOL_MIN, vol.value / 100)); if (v === 1) delete e.v; else e.v = v; $('m-ed-volv').textContent = Math.round(v * 100) + ' %'; edPaint(); }));
    vol.addEventListener('change', withSel(e => { ed.step = false; save(); draw(); edHear(e); }));
    root.querySelectorAll('#m-ed [data-mv]').forEach(b => b.addEventListener('click', withSel(e => { edTouch(); e.p = Math.min(0.9995, Math.max(0, e.p + Math.sign(+b.dataset.mv) * edStep(+b.dataset.mv))); edShow(e); edCommit(); if (Math.abs(+b.dataset.mv) === 2) edHear(e); })));
    on('m-ed-snap', withSel(e => { // a la semicorchea más cercana
      const n = barsOf(edPart()) * 16; if (!n) return;
      edTouch(); const q = Math.round(e.p * n) / n; e.p = q >= 1 ? 0 : q; edShow(e); edCommit(); edHear(e);
    }));
    root.querySelectorAll('#m-ed [data-pt]').forEach(b => b.addEventListener('click', withSel(e => {
      const k = +b.dataset.pt;
      if (e.t === 'd') { const i = DRUMS.indexOf(e.n) - k; if (i < 0 || i >= DRUMS.length) return; edTouch(); e.n = DRUMS[i]; }
      else if (e.t === 'c') { const n = e.n + k; if (n < 0 || n > 6) return; edTouch(); e.n = n; }
      else { const q = edQ(e) + k; if (q < 0 || q > 21) return; edTouch(); e.o = Math.min(2, Math.floor(q / 7)); e.n = q - 7 * e.o; }
      edCommit(); edHear(e);
    })));
    root.querySelectorAll('#m-ed [data-du]').forEach(b => b.addEventListener('click', withSel(e => {
      if (e.t === 'd') return;
      const len = lenOf(edPart()); edTouch(); e.d = Math.min(0.9, Math.max(0.04 / len, e.d + (+b.dataset.du) * edStep(2) / 2)); edCommit(); edHear(e);
    })));
    on('m-ed-all', withSel(e => { edTouch(); const v = evVol(e); edList().forEach(x => { if (v === 1) delete x.v; else x.v = v; }); edCommit(); say('Toda la pista al ' + Math.round(v * 100) + ' %.'); }));
    on('m-ed-del', withSel(e => {
      edTouch(); const P = edPart(), l = edList(), i = l.indexOf(e);
      P.ev.splice(P.ev.indexOf(e), 1); ed.sel = l[i + 1] || l[i - 1] || null;
      if (!ed.sel) { ed.paint = true; edCommit(); return; } // sin notas de este instrumento: se queda en Pintar
      edShow(ed.sel); edCommit();
    }));
    window.addEventListener('resize', () => { if (ed) edPaint(); });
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
      b.classList.toggle('named', !!man.parts[i].name);
      b.lastChild.textContent = man.parts[i].name || '';
      b.setAttribute('aria-label', 'Parte ' + PARTS[i] + (man.parts[i].name ? ', ' + man.parts[i].name : ''));
      b.classList.toggle('next', !!run && run.next === i);
    });
    $('m-seq').setAttribute('aria-pressed', run && run.seq ? 'true' : 'false');
    $('m-seq').textContent = run && run.seq ? '■ Seguido' : '▶ Seguido';
  }
  function renderTracks() {
    root.querySelectorAll('.m-lab').forEach(b => b.setAttribute('aria-pressed', b.dataset.t === man.track ? 'true' : 'false'));
    root.querySelectorAll('.m-mute').forEach(b => b.setAttribute('aria-pressed', man.mute[b.dataset.t] ? 'true' : 'false'));
    root.querySelectorAll('.m-solo').forEach(b => b.setAttribute('aria-pressed', solo && solo.t === b.dataset.t ? 'true' : 'false'));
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
    $('m-slide').hidden = t === 'd';
    $('m-slide').lastChild.textContent = SLIDE_NAME[man.slide];
    $('m-slide').classList.toggle('on', man.slide === 'glide');
    $('m-snd').className = 'opts ' + (t === 'd' ? 'two' : t === 'c' ? 'five' : 'four');
  }
  function renderPads() {
    const box = $('m-pads'), t = man.track;
    held.forEach((h, id) => padUp(id));
    box.innerHTML = '';
    const add = (n, color, big, small, cls) => {
      const b = document.createElement('button');
      b.className = 'pad' + (cls ? ' ' + cls : ''); b.dataset.n = n; b.style.setProperty('--c', color);
      b.innerHTML = '<b></b><small></small>'; b.firstChild.textContent = big; b.lastChild.textContent = small || '';
      if (cls === 'chord') A.fitName(b.firstChild, big);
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
    else b.textContent = '● Grabar audio';
    const vb = $('m-vz-open');
    vb.textContent = vz.mic ? '■ Parar voz' : man.voz ? 'Voz ✓' : 'Voz';
    vb.classList.toggle('on', !!vz.mic);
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
  function renderAll() { renderOpts(); renderTransport(); renderParts(); renderTracks(); renderSound(); renderHint(); renderAudio(); autoSeen = -1; renderAuto(); }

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
      for (const e of evs) {
        if (e.t !== T.id) continue;
        g.globalAlpha = (trackHeard(T.id) ? 1 : 0.3) * (0.35 + 0.65 * Math.min(1, evVol(e))); // las notas flojas se ven más claras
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
      const au = free ? [] : autoOf(man.parts[run ? run.part : man.part], T.id);
      if (au.length) { // el movimiento del filtro: arriba, abierto; abajo, cerrado
        const yy = v => y + ih - 2.5 - (v / 100) * (ih - 5);
        g.globalAlpha = 0.75; g.strokeStyle = css.ink; g.lineWidth = 1.5; g.setLineDash([3, 2]);
        g.beginPath(); g.moveTo(0, yy(autoAt(au, 0)));
        for (const q of au) g.lineTo(q[0] * w, yy(q[1]));
        g.lineTo(w, yy(autoAt(au, 0.9999))); g.stroke(); g.setLineDash([]);
      }
    });
    g.globalAlpha = 1;
    if (pos >= 0) { g.fillStyle = run && run.rec || free ? '#D91F3C' : css.ink; g.fillRect(Math.min(w - 2, pos * w), 0, 2, h - gap); }
    if (ed) edPaint(pos);
  }

  // ---------- Entrar y salir ----------
  function init(api, el) { A = api; root = el; man = sanitize(A.state.man); fixSounds(); build(); }
  function enter() {
    man = A.state.man = sanitize(A.state.man); // puede haber cambiado al abrir un tema guardado
    fixSounds(); undo = []; css = null; note = '';
    loadSounds(); A.applyFx(man.bpm);
    if (man.voz && (!vz.raw || vz.raw.id !== man.voz.id)) { // la toma de voz vive en este dispositivo; si no es la de este tema, no hay voz
      const want = man.voz.id; vz.raw = null; vz.buf = null;
      A.idb.get(VZ_KEY).then(x => { if (x && x.pcm && x.sr && x.id === want) { vz.raw = x; vz.buf = null; } else if (man.voz && man.voz.id === want) { man.voz = null; save(); } renderAudio(); });
    }
    renderPads(); renderAll();
    requestAnimationFrame(draw);
  }
  function leave() {
    if (ed) closeEd(true);
    closeKey();
    if (free) closeFree(true);
    stopRun();
    solo = null;
    held.forEach((h, id) => padUp(id));
    if (audio) { const a = audio; audio = null; clearInterval(audioTick); a.stop(); }
    save();
  }
  // ---------- Para el tutorial (tutorial.js): manejar Manual desde fuera y tocar ejemplos encendiendo los pads ----------
  let demoT = [], demoV = [];
  function demoStop() {
    demoT.forEach(clearTimeout); demoT = [];
    demoV.forEach(v => A.release(v, 0.05)); demoV = [];
    if (run && run.demo) { run.demo = false; run.rec = false; }
    root.querySelectorAll('#m-pads .pad.demo').forEach(p => p.classList.remove('demo', 'down'));
  }
  // Toca una lista de notas durante `cycles` vueltas, desde el principio de la siguiente. Con rec, la primera vuelta se queda grabada.
  function demoPlay(list, o, done) {
    o = o || {};
    A.whenRunning(() => {
      demoStop();
      if (free) closeFree(true);
      const mine = !run;
      if (!run) { if (!lenOf(man.parts[man.part])) { if (done) done(false); return; } startRun(false); }
      if (!run) { if (done) done(false); return; }
      const now = A.ctx.currentTime, fresh = run.cyc === 0 && now < run.t0 + 0.03;
      const begin = fresh ? run.t0 : run.t0 + run.len, len = run.len, cyc0 = run.cyc + (fresh ? 0 : 1), n = Math.max(1, o.cycles || 1);
      let snapped = false;
      if (o.rec) { run.rec = true; run.demo = true; renderTransport(); }
      for (let k = 0; k < n; k++) {
        if (o.rec && k > 0) break; // lo grabado ya lo repite el bucle
        list.forEach(raw => {
          const ev = pinEv(man, Object.assign({}, raw)), t = begin + (k + ev.p) * len, dur = ev.t === 'd' ? 0 : Math.max(0.09, ev.d * len);
          sound(ev, t, dur).forEach(v => { if (v) demoV.push(v); });
          demoT.push(setTimeout(() => {
            const pad = ev.t === man.track ? root.querySelector('#m-pads .pad[data-n="' + ev.n + '"]') : null;
            if (pad) { pad.classList.add('demo', 'down'); setTimeout(() => pad.classList.remove('demo', 'down'), 140); }
            if (!o.rec || !run) return;
            const P = man.parts[run.part];
            if (P.ev.length >= MAX_EV) return;
            if (!snapped) { pushUndo(run.part); snapped = true; }
            if (!P.bars && !P.len) P.bars = run.bars;
            const x = Object.assign({}, ev); x._skip = cyc0; // esta vuelta ya ha sonado
            let i = P.ev.findIndex(y => y.p > x.p);
            if (i < 0) i = P.ev.length;
            P.ev.splice(i, 0, x);
            if (run.cyc === cyc0 && i < run.idx) run.idx++;
          }, Math.max(0, (t - A.ctx.currentTime) * 1000)));
        });
      }
      demoT.push(setTimeout(() => {
        demoV = []; demoT = [];
        if (run) { run.rec = false; run.demo = false; }
        if (o.rec) save();
        if (mine && !o.keep) stopRun(); else renderAll();
        if (done) done(true);
      }, Math.max(0, (begin + n * len - A.ctx.currentTime) * 1000 + 30)));
    });
  }
  const tut = {
    man: () => man,
    running: () => !!run, recording: () => !!(run && run.rec && !run.demo) || !!free,
    loopLen: () => lenOf(man.parts[run ? run.part : man.part]) || 0,
    count: (t, i) => man.parts[i === undefined ? (run ? run.part : man.part) : i].ev.filter(e => !t || e.t === t).length,
    snapshot: () => JSON.parse(JSON.stringify(man, (k, v) => (k === '_skip' || k === '_gl' ? undefined : v))),
    setup(o) { // Manual vacío y preparado para el tutorial
      demoStop(); if (free) closeFree(true); stopRun(); if (ed) closeEd(true);
      Object.assign(man, o, { part: 0, alt: false, mute: { d: false, c: false, b: false, m: false }, parts: PARTS.map(() => ({ bars: null, len: null, ev: [] })) });
      undo = []; fixSounds(); loadSounds(); save(); renderPads(); renderAll();
    },
    restore(raw) { demoStop(); if (free) closeFree(true); stopRun(); A.state.man = raw; enter(); save(); },
    track(t) { if (man.track === t) return; man.track = t; save(); renderTracks(); renderSound(); renderPads(); renderHint(); },
    part(i) { setPart(i); },
    play() { if (!run && !free) startRun(false); },
    stop() { demoStop(); if (free) closeFree(true); stopRun(); },
    demo: demoPlay, demoStop,
    clearTrack(t) { const i = run ? run.part : man.part, P = man.parts[i]; if (!P.ev.some(e => e.t === t)) return; pushUndo(i); P.ev = P.ev.filter(e => e.t !== t); reindex(); save(); renderAll(); },
    copyPart,
    copyTo(a, b) { const src = man.parts[a]; pushUndo(b); man.parts[b] = { auto: cleanAuto(src.auto), bars: src.bars || barsOf(src) || null, len: src.len, ev: src.ev.map(e => { const c = Object.assign({}, e); delete c._skip; delete c._gl; return c; }) }; save(); renderAll(); },
    nxOpen: openNx, nxGo: goNx, nxClose: closeNx, nxShown: () => !$('m-nx').hidden,
    nxSet(o) { if (o.how) man.nx = o.how; if ('all' in o) nx.all = o.all; if (o.reps) nx.reps = o.reps; if (o.at) nx.at = o.at; save(); if (!$('m-nx').hidden) renderNx(); },
  };
  // Desde Hacer tema (Normal): las partes con algo grabado, y traer una al final del tema, cada pista a su carril
  const sync = () => { if (A.state.man !== man) { man = A.state.man = sanitize(A.state.man); fixSounds(); } };
  function listParts() { sync(); return nxFilled().map(i => ({ i, letter: PARTS[i], name: man.parts[i].name || '', size: nxSize(man.parts[i]), notes: man.parts[i].ev.length })); }
  function bring(i, reps) {
    sync();
    const P = man.parts[i];
    if (!P || !P.ev.length || !lenOf(P)) return 'Esa parte de Manual está vacía.';
    const G = exportGrid([i]);
    return A.openManualGrid(Object.assign(G, { name: partLabel(i) + (reps > 1 ? ' × ' + reps : ''), reps: reps || 1, at: 'end', note: nxNote(G), names: [P.name || ''] }));
  }
  window.TumbaoManual = { sanitize, init, enter, leave, tut, listParts, bring, build: '20261230-seguido1' };
})();
