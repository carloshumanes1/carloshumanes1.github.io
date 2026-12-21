// Tumbao · Tutorial: un tema de techno entero. Se graba en Manual, se pasa a Normal y se le pone voz.
// Dos maneras: paso a paso (suena un ejemplo y luego lo grabas tú) o automático (lo hace todo solo hasta la voz).
(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  let A = null, card = null, T = null, poll = 0;
  const M = () => window.TumbaoManual.tut;

  // ---------- El tema de ejemplo: 136 bpm, La frigio, kit Rumble, bucles de 2 compases (32 semicorcheas) ----------
  // Oscuro a propósito: el Si bemol (el medio tono sobre la tónica) es lo que le da la mala leche.
  const SETUP = { bpm: 136, bars: 2, metro: true, key: 9, key0: 9, mode: 'phr', kit: 'rumble', inst: 'supersaw', bass: 'synthbass', mel: 'pluck', color: 0, octB: 0, octM: 1, track: 'd', slide: 'glide' };
  const at = s => s / 32;
  const D = (n, list, v) => list.map((s, i) => { const e = { t: 'd', p: at(s), d: 0, n }, x = typeof v === 'function' ? v(i) : v; if (x && x !== 1) e.v = x; return e; });
  const N = (t, list) => list.map(x => (t === 'c' ? { t, p: at(x[0]), d: at(x[2]), n: x[1], a: false } : { t, p: at(x[0]), d: at(x[2]), n: x[1], o: t === 'b' ? 0 : 1 }));
  const BEATS = [0, 4, 8, 12, 16, 20, 24, 28];
  const DEMO = {
    // Bombo con rumble a negras, clap en el 2 y el 4, charles abierto a contratiempo, uno cerrado flojito detrás y un bombo seco que empuja la vuelta
    d: D('kick', BEATS).concat(D('clap', [4, 12, 20, 28]), D('hato', BEATS.map(s => s + 2)), D('hatc', BEATS.map(s => s + 3), 0.6), D('p1', [30], 0.8)),
    // Bajo que rebota entre bombo y bombo: grave y agudo. Compás 1 en La (tónica y octava), compás 2 en Si bemol (y su quinta)
    b: N('b', [].concat(...BEATS.map(s => (s < 16 ? [[s + 2, 0, 0.9], [s + 3, 7, 0.9]] : [[s + 2, 1, 0.9], [s + 3, 5, 0.9]])))),
    // Golpes de acorde sincopados (3+3+…): Am y, medio tono arriba, B♭
    c: N('c', [[3, 0, 1.5], [6, 0, 1.5], [11, 0, 1.5], [14, 0, 1.5], [19, 1, 1.5], [22, 1, 1.5], [27, 1, 1.5], [30, 1, 1.5]]),
    // Melodía hipnótica en 3+3+2: Mi Mi Fa Mi Do Re · Fa Fa Mi Re Si♭ La
    m: N('m', [[0, 4, 1.5], [3, 4, 1.5], [6, 5, 1.5], [8, 4, 1.5], [11, 2, 1.5], [14, 3, 1.5], [16, 5, 1.5], [19, 5, 1.5], [22, 4, 1.5], [24, 3, 1.5], [27, 1, 1.5], [30, 0, 2]]),
    // Break: sin bombo a negras; rumble largo de fondo, palmas, charles y un redoble de bombo duro que se acelera y sube
    brk: D('p3', [0, 16]).concat(D('clap', [4, 12]), D('hato', [2, 6, 10, 14]), D('hatc', [3, 7, 11, 15], 0.6), D('snare', [16, 20, 24, 26, 28, 29, 30, 31], i => 0.5 + i * 0.1)),
  };
  const NX = { how: 'grid', all: true, reps: 4, at: 'end' };

  const STEPS = [
    { id: 'intro', mode: 'manual', title: 'Tu primer tema de techno' },
    { id: 'bat', mode: 'manual', kind: 'rec', track: 'd', name: 'batería', title: 'Batería',
      text: 'Bombo «rumble» en cada tiempo (trae su cola grave), clap en el 2 y el 4, y charles abierto entre medias. Pulsa «Grabar», espera la claqueta y toca. Cada vuelta suma una capa.',
      auto: 'Empiezo por la batería: bombo con rumble en cada tiempo, clap en el 2 y el 4, charles a contratiempo y un bombo seco que empuja la vuelta.' },
    { id: 'baj', mode: 'manual', kind: 'rec', track: 'b', name: 'bajo', title: 'Bajo',
      text: 'Que rebote entre bombo y bombo: dos notas seguidas, grave y aguda. En el primer compás, los dos pads de A (tónica y octava); en el segundo, Bb y F.',
      auto: 'Ahora el bajo: rebota entre bombo y bombo, grave y agudo. Un compás en La y otro medio tono arriba, en Si bemol.' },
    { id: 'acr', mode: 'manual', kind: 'rec', track: 'c', name: 'acordes', title: 'Acordes',
      text: 'Golpes cortos y a destiempo: Am en el primer compás y Bb en el segundo. Ese medio tono es lo que suena oscuro. Toca y suelta, sin dejarlo pulsado.',
      auto: 'Los acordes, en golpes cortos y a destiempo: Am y, medio tono arriba, Bb. De ahí sale el aire oscuro.' },
    { id: 'mel', mode: 'manual', kind: 'rec', track: 'm', name: 'melodía', title: 'Melodía',
      text: 'Pocas notas que hipnoticen: insiste en E, sube a F y vuelve. Al final baja hasta A. Si deslizas el dedo de un pad a otro, la nota resbala.',
      auto: 'Y una melodía hipnótica: insiste en una nota, sube medio tono y vuelve, y al final baja a la tónica. Con esto la parte A está hecha.' },
    { id: 'partb', mode: 'manual', kind: 'partb', title: 'Parte B: el break',
      text: 'Pulsa «Copiar»: la A se copia en la B. En la B, borra la batería con la × de BAT y graba palmas y, al final, un redoble de bombo «duro» cada vez más rápido. Es el break.',
      auto: 'Para que cambie, copio la A en la B y le quito el bombo: quedan un rumble largo, palmas y un redoble de bombo que se acelera. Es el break.' },
    { id: 'pasar', mode: 'manual', kind: 'pasar', title: 'Pasar a Normal',
      text: 'Pulsa «Pasar a Normal ›». Te dejo marcado: todas las partes, cada pista a su pestaña y 4 vueltas. Después pulsa el botón naranja.',
      auto: 'Las dos partes pasan a Normal, 4 vueltas cada una y cada pista a su pestaña, para poder editarlas.' },
    { id: 'tema', mode: 'normal', kind: 'tema', title: 'El tema, en Normal',
      text: 'Esto es Hacer tema: cada fila es una pista y cada casilla, un compás. Tus partes A y B están seguidas. Pulsa «Tocar» y escúchalo.',
      auto: 'Esto es Hacer tema: cada fila es una pista y cada casilla, un compás. Aquí están la A y la B, seguidas.' },
    { id: 'forma', mode: 'normal', kind: 'forma', title: 'Que dure más',
      text: 'Pulsa «Duplicar»: el tema se repite entero (A, B, A, B) y ya ronda el minuto. Con el pincel pintas o borras compases sueltos.',
      auto: 'Con «Duplicar» se repite entero: A, B, A, B. Ya ronda el minuto.' },
    { id: 'voz', mode: 'normal', kind: 'voz', title: 'Graba tu voz',
      text: 'Pulsa «Voz» y «Grabar con el micro»: suena una claqueta, luego el tema, y cantas encima. Mejor con cascos. Si no sale ese botón, elige una grabación.' },
    { id: 'fin', mode: 'normal', kind: 'fin', title: 'Tema hecho',
      text: 'Ya tienes un tema entero. «Guardar» lo deja en Temas. En Mezcla ajustas volúmenes y sacas el audio. Para cambiar un patrón, ábrelo en su pestaña.' },
  ];
  const LAST = STEPS.length - 1;
  const idx = id => STEPS.findIndex(s => s.id === id);
  const mem = () => A.state.tut || (A.state.tut = { step: 0, keep: null });
  const manHas = () => M().man().parts.some(p => p.ev.length > 0);
  const notes = n => n + (n === 1 ? ' nota' : ' notas');

  // ---------- La tarjeta ----------
  function build() {
    card = document.createElement('aside');
    card.className = 'tut'; card.id = 'tut';
    card.innerHTML = '<header><small id="tut-n"></small><b id="tut-title"></b><button id="tut-x">Salir</button></header>'
      + '<p id="tut-text"></p><p id="tut-status" aria-live="polite"></p><div class="tut-acts" id="tut-acts"></div>';
    card.querySelector('#tut-x').addEventListener('click', quit);
  }
  function place(mode) {
    const host = mode === 'normal' ? document.querySelector('.app') : document.querySelector('#man .man-in');
    if (host && card.parentNode !== host) host.insertBefore(card, host.firstChild);
  }
  function acts(list) {
    const box = $('tut-acts');
    box.innerHTML = '';
    for (const a of list) {
      if (!a) continue;
      const b = document.createElement('button');
      b.textContent = a[0]; if (a[2]) b.className = a[2];
      b.addEventListener('click', a[1]);
      box.appendChild(b);
    }
  }
  function classes(S) {
    const man = $('man'), on = !!S;
    man.classList.toggle('tut-on', on);
    man.classList.toggle('tut-parts', on && S.kind === 'partb');
    man.classList.toggle('tut-foot', on && S.kind === 'pasar');
    man.classList.toggle('tut-intro', on && (S.id === 'intro' || T.view === 'quit'));
  }

  // ---------- Pasos ----------
  function show(i, quiet) {
    const S = STEPS[i];
    if (!T) return;
    clearTimeout(T.preview);
    if (!T.auto && !quiet) M().stop();
    T.i = i; T.view = 'step'; T.busy = false; T.nxSet = false; T.err = '';
    if (i > 0) mem().step = i;
    if (A.mode !== S.mode) A.setMode(S.mode);
    if (S.mode === 'normal') A.goTab('tema');
    place(S.mode); classes(S);
    if (S.kind === 'rec') { if (M().man().part !== 0 && !M().running()) M().part(0); M().track(S.track); }
    if (S.kind === 'pasar' && !T.auto) M().stop();
    A.save();
    render();
    if (S.kind === 'rec' && !T.auto) T.preview = setTimeout(() => preview(), 900); // primero suena el ejemplo; luego te toca a ti
    if (card.scrollIntoView && S.mode === 'normal') window.scrollTo(0, 0);
  }
  function render() {
    if (!T) return;
    const S = STEPS[T.i];
    $('tut-n').textContent = T.i === 0 ? 'Tutorial' : 'Paso ' + T.i + ' de ' + LAST + (T.auto ? ' · automático' : '');
    $('tut-title').textContent = T.view === 'quit' ? '¿Qué dejo en Manual?' : S.title;
    if (T.view === 'quit') {
      $('tut-text').textContent = 'Antes del tutorial tenías cosas grabadas en Manual y están guardadas aparte. Elige con qué te quedas; lo otro se pierde.';
      acts([['Lo del tutorial', () => { mem().keep = null; close(); }, 'main'], ['Lo que tenía antes', restore], ['Seguir el tutorial', () => show(T.i)]]);
      status();
      return;
    }
    if (S.id === 'intro') {
      const saved = mem().step > 0, keep = !!mem().keep;
      $('tut-text').textContent = 'Vas a hacer un tema entero: batería, bajo, acordes y melodía en Manual; luego lo pasas a Normal y grabas tu voz. En cada paso suena un ejemplo y después lo grabas tú.'
        + (manHas() && !keep && !saved ? ' Lo que tienes ahora en Manual se guarda aparte y lo recuperas al salir.' : '');
      acts([['Paso a paso', () => start(false), 'main'], ['Automático', () => start(true)],
        saved ? ['Seguir en el paso ' + mem().step, () => show(mem().step)] : null,
        keep ? ['Recuperar lo de antes', restore] : null]);
      status();
      return;
    }
    $('tut-text').textContent = T.auto && S.auto ? S.auto : S.text;
    const prev = T.i > 1 && STEPS[T.i - 1].mode === S.mode ? ['‹', () => show(T.i - 1), 'sq'] : null, next = ['Siguiente ›', () => show(T.i + 1), 'main'];
    if (T.auto) acts([['Parar y seguir yo', takeOver, 'main']]);
    else if (S.kind === 'rec') acts([prev, ['▶ Ejemplo', preview], ['Hazlo por mí', doForMe], next]);
    else if (S.kind === 'partb' || S.kind === 'forma') acts([prev, ['Hazlo por mí', doForMe], next]);
    else if (S.kind === 'pasar') acts([prev, ['Hazlo por mí', doForMe, 'main']]);
    else if (S.kind === 'fin') acts([prev, ['Terminar', finish, 'main']]);
    else acts([prev, next]);
    status();
  }
  function status() {
    if (!T) return;
    const S = STEPS[T.i], m = M();
    let t = '';
    if (T.view === 'quit' || S.id === 'intro') t = '';
    else if (T.err) t = T.err;
    else if (S.kind === 'rec') {
      const n = m.count(S.track, 0);
      t = T.auto ? (n ? 'Grabado: ' + notes(n) + '.' : 'Atento a los pads que se encienden.')
        : T.busy ? 'Suena el ejemplo: fíjate en los pads que se encienden.'
        : m.recording() ? 'Grabando: toca los pads.' + (n ? ' Llevas ' + notes(n) + '.' : '')
        : n ? 'Tu ' + S.name + ': ' + notes(n) + '. Para repetir, borra la pista con su ×.'
        : 'Te toca: pulsa «Grabar» y toca. O «Hazlo por mí» si prefieres el ejemplo.';
    } else if (S.kind === 'partb') {
      const b = m.count(undefined, 1), bd = m.count('d', 1);
      t = !b ? 'La parte B está vacía todavía.' : 'Parte B: ' + notes(b) + (bd ? ', ' + bd + ' de batería.' : ', sin batería todavía.');
    } else if (S.kind === 'pasar') t = m.count(undefined, 0) ? (m.nxShown() ? 'Ya está marcado. Pulsa el botón naranja de la hoja.' : '') : 'No hay nada grabado. Vuelve atrás y graba, o pulsa «Hazlo por mí» en algún paso.';
    else if (S.kind === 'tema' || S.kind === 'forma') { const n = A.songEnd, s = Math.round(n * 240 / A.state.bpm); t = n ? 'El tema dura ' + n + ' compases: ' + Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0') + '.' : 'El tema está vacío.'; }
    else if (S.kind === 'voz') t = (A.state.vozs || []).length ? 'Voz puesta. Puedes repetirla o seguir.' : T.wasAuto ? 'Hasta aquí lo he hecho yo. La voz es cosa tuya.' : 'Todavía no hay voz.';
    if ($('tut-status').textContent !== t) $('tut-status').textContent = t;
  }
  function targets() { // qué botón toca pulsar ahora
    const S = STEPS[T.i], m = M();
    if (T.view === 'quit' || T.auto || S.id === 'intro') return [];
    if (S.kind === 'rec') {
      if (T.busy) return [];
      if (m.man().track !== S.track) return ['.m-lab[data-t="' + S.track + '"]'];
      if (!m.running() && !m.count(S.track, 0)) return ['#m-rec'];
      if (m.recording() && S.track === 'd' && !m.count('d', 0)) return ['#m-pads .pad[data-n="kick"]'];
      return [];
    }
    if (S.kind === 'partb') {
      if (!m.count(undefined, 1)) return ['#m-copy'];
      if (m.man().part !== 1 && !m.running()) return ['.m-part[data-i="1"]'];
      if (m.count('d', 1) && m.count('d', 1) === m.count('d', 0)) return ['.m-clr[data-t="d"]'];
      if (m.man().track !== 'd') return ['.m-lab[data-t="d"]'];
      return m.running() || m.count('d', 1) ? [] : ['#m-rec'];
    }
    if (S.kind === 'pasar') return [m.nxShown() ? '#m-nx-go' : '#m-nx-open'];
    if (S.kind === 'tema') return A.playing ? [] : ['#play'];
    if (S.kind === 'forma') return ['#tema-dup'];
    if (S.kind === 'voz') return (A.state.vozs || []).length ? [] : [$('voz-sheet').hidden ? '#tema-voz' : '#voz-mic'];
    if (S.kind === 'fin') return ['#tema-save'];
    return [];
  }
  function mark() {
    const want = new Set();
    if (T) for (const sel of targets()) document.querySelectorAll(sel).forEach(el => want.add(el));
    document.querySelectorAll('.tut-target').forEach(el => { if (!want.has(el)) el.classList.remove('tut-target'); });
    want.forEach(el => el.classList.add('tut-target'));
  }
  function tick() {
    if (!T) return;
    const S = STEPS[T.i];
    if (A.mode === 'home' || (A.mode !== 'manual' && A.mode !== 'normal')) { close(true); return; } // se ha ido al inicio: el tutorial se queda por donde iba
    if (T.view === 'quit') return; // esperando a que elija con qué se queda
    if (!T.auto && A.mode !== S.mode) {
      if (S.kind === 'pasar' && A.mode === 'normal') { show(T.i + 1); return; } // ya ha pasado a Normal
      close(true); return;
    }
    if (!T.auto && S.kind === 'pasar' && M().nxShown() && !T.nxSet) { T.nxSet = true; M().nxSet(NX); }
    if (!T.auto && S.kind === 'pasar' && !M().nxShown()) T.nxSet = false;
    status(); mark();
  }

  // ---------- Lo que hace el tutorial por ti ----------
  const demo = (list, o) => new Promise(r => M().demo(list, o, r));
  function preview() {
    const S = STEPS[T.i];
    if (!T || T.auto || S.kind !== 'rec' || M().recording() || T.busy) return;
    T.busy = true; status(); mark();
    demo(DEMO[S.track], { cycles: 2 }).then(() => { if (T) { T.busy = false; status(); } });
  }
  function doForMe() {
    const S = STEPS[T.i], m = M();
    if (T.busy) return;
    if (S.kind === 'rec') {
      m.stop(); m.clearTrack(S.track);
      T.busy = true; status();
      demo(DEMO[S.track], { rec: true, keep: true }).then(() => { if (T) { T.busy = false; status(); } });
    } else if (S.kind === 'partb') {
      if (!m.count(undefined, 0)) { T.err = 'La parte A está vacía: vuelve atrás y graba algo antes.'; status(); return; }
      m.stop(); breakPart();
      T.busy = true; status();
      demo(DEMO.brk, { rec: true, keep: true }).then(() => { if (T) { T.busy = false; status(); } });
    } else if (S.kind === 'pasar') {
      m.stop(); m.nxOpen();
      if (!m.nxShown()) return;
      T.nxSet = true; m.nxSet(NX);
      setTimeout(() => { if (T && STEPS[T.i].kind === 'pasar' && m.nxShown()) m.nxGo(); }, 700);
    } else if (S.kind === 'forma') $('tema-dup').click();
  }
  function breakPart() { // la B: la A sin batería, lista para grabarle el break
    const m = M();
    m.copyTo(0, 1); m.part(1); m.clearTrack('d'); m.track('d');
  }
  function start(auto) {
    if (manHas() && !mem().keep) mem().keep = M().snapshot();
    mem().step = 0;
    M().setup(SETUP);
    T.auto = auto; T.wasAuto = auto;
    if (auto) autoRun(); else show(1);
  }
  function takeOver() { // deja de hacerlo solo y sigue paso a paso desde aquí
    if (T.tok) T.tok.dead = true;
    T.auto = false; M().demoStop();
    render(); mark();
  }
  async function autoRun() {
    const tok = T.tok = { dead: false }, ok = () => !!T && T.tok === tok && !tok.dead, wait = ms => new Promise(r => setTimeout(r, ms));
    const m = M();
    let first = true;
    for (const id of ['bat', 'baj', 'acr', 'mel']) {
      show(idx(id));
      await wait(first ? 2600 : 900); first = false;
      if (!ok()) return;
      m.play();
      await demo(DEMO[STEPS[T.i].track], { rec: true });
      if (!ok()) return;
      await wait(m.loopLen() * 1000); // una vuelta más para oírlo
      if (!ok()) return;
    }
    m.stop();
    show(idx('partb'));
    await wait(2600); if (!ok()) return;
    breakPart();
    await wait(900); if (!ok()) return;
    m.play();
    await demo(DEMO.brk, { rec: true }); if (!ok()) return;
    await wait(m.loopLen() * 1000); if (!ok()) return;
    m.stop(); m.part(0);
    show(idx('pasar'));
    await wait(2800); if (!ok()) return;
    m.nxOpen(); m.nxSet(NX);
    await wait(2600); if (!ok()) return;
    m.nxGo();
    await wait(500); if (!ok()) return;
    if (A.mode !== 'normal') { T.auto = false; T.err = 'No ha podido pasar a Normal: mira el aviso de la hoja.'; render(); return; }
    show(idx('tema'));
    await wait(2200); if (!ok()) return;
    if (!A.playing) $('play').click();
    await wait(9000); if (!ok()) return;
    if (A.playing) $('play').click();
    show(idx('forma'));
    await wait(2400); if (!ok()) return;
    $('tema-dup').click();
    await wait(3200); if (!ok()) return;
    T.auto = false;
    show(idx('voz'));
  }

  // ---------- Entrar y salir ----------
  function open() {
    if (T) close(true);
    A.setMode('manual');
    if (!card) build();
    T = { i: 0, auto: false, wasAuto: false, view: 'step', busy: false, tok: null, preview: 0, nxSet: false, err: '' };
    place('manual'); classes(STEPS[0]);
    render(); mark();
    poll = setInterval(tick, 300);
    $('man').scrollTo(0, 0);
  }
  function quit() {
    if (!T) return;
    if (T.tok) T.tok.dead = true;
    T.auto = false; clearTimeout(T.preview);
    M().stop();
    if (mem().keep && T.view !== 'quit') { T.view = 'quit'; if (A.mode !== 'manual') A.setMode('manual'); place('manual'); classes(STEPS[T.i]); render(); mark(); return; }
    close();
  }
  function finish() { mem().step = 0; quit(); }
  function restore() {
    const keep = mem().keep;
    mem().keep = null; mem().step = 0;
    if (keep) M().restore(keep);
    close();
  }
  function close(silent) {
    if (!T) return;
    if (T.tok) T.tok.dead = true;
    clearTimeout(T.preview); clearInterval(poll);
    if (!silent) M().stop(); else M().demoStop();
    T = null;
    classes(null); mark();
    if (card && card.parentNode) card.parentNode.removeChild(card);
    A.save();
  }
  function init(api) { A = api; }
  window.TumbaoTutorial = { build: '20261221-editpat1', init, open, get on() { return !!T; }, get step() { return T ? STEPS[T.i].id : ''; } };
})();
