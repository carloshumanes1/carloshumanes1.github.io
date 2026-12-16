// Escucha una canción y saca lo que hace falta para tocar encima o versionarla:
// tempo y dónde cae el compás, tonalidad, la nota del bajo en cada compás y la melodía que más destaca.
// Supone tempo constante (música producida) y afinación normal (La = 440).
(function (root) {
  'use strict';
  const tick = () => new Promise(r => setTimeout(r, 0));
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);

  function fft(re, im) { // radix-2, en el sitio
    const n = re.length;
    for (let i = 1, j = 0; i < n; i++) {
      let bit = n >> 1;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) { const a = re[i]; re[i] = re[j]; re[j] = a; const b = im[i]; im[i] = im[j]; im[j] = b; }
    }
    for (let len = 2; len <= n; len <<= 1) {
      const ang = (-2 * Math.PI) / len, wr = Math.cos(ang), wi = Math.sin(ang), half = len >> 1;
      for (let i = 0; i < n; i += len) {
        let cr = 1, ci = 0;
        for (let k = 0; k < half; k++) {
          const a = i + k, b = a + half, xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
          re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
          const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
        }
      }
    }
  }
  const hann = n => { const w = new Float32Array(n); for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1)); return w; };
  function decimate(x, D) { // media móvil dos veces (quita lo agudo) y se queda con una muestra de cada D
    if (D <= 1) return x;
    const n = x.length, a = new Float32Array(n), m = Math.floor(n / D), out = new Float32Array(m);
    let s = 0;
    for (let i = 0; i < n; i++) { s += x[i]; if (i >= D) s -= x[i - D]; a[i] = s / D; }
    s = 0;
    for (let i = 0, k = 0; i < n; i++) { s += a[i]; if (i >= D) s -= a[i - D]; if (i % D === D - 1 && k < m) out[k++] = s / D; }
    return out;
  }
  function magAt(sig, start, N, pad, win, re, im, out) { // espectro de un trozo, con ceros alrededor para afinar más
    re.fill(0); im.fill(0);
    for (let i = 0; i < N; i++) { const j = start + i; re[i] = j >= 0 && j < sig.length ? sig[j] * win[i] : 0; }
    fft(re, im);
    const h = pad >> 1;
    for (let i = 0; i < h; i++) out[i] = Math.sqrt(re[i] * re[i] + im[i] * im[i]);
  }

  // 1) Lo pesado, una sola vez: señales reducidas, golpes y tempo
  async function prepare(x, sr, onProgress) {
    const prog = async p => { if (onProgress) onProgress(p); await tick(); };
    const D = Math.max(1, Math.round(sr / 11025)), sr1 = sr / D, y = decimate(x, D);
    await prog(0.05);
    const lo = decimate(y, 8), sr2 = sr1 / 8;
    await prog(0.08);
    const N = 512, H = 128, F = Math.max(0, Math.floor((y.length - N) / H)), fps = sr1 / H;
    const env = new Float32Array(F), win = hann(N), re = new Float32Array(N), im = new Float32Array(N), cur = new Float32Array(N / 2);
    let prev = new Float32Array(N / 2), now = new Float32Array(N / 2);
    for (let f = 0; f < F; f++) {
      magAt(y, f * H, N, N, win, re, im, cur);
      let s = 0;
      for (let b = 1; b < N / 2; b++) { now[b] = Math.log(1 + 40 * cur[b]); const d = now[b] - prev[b]; if (d > 0) s += d; }
      env[f] = s;
      const t = prev; prev = now; now = t;
      if (f % 1500 === 0) await prog(0.08 + 0.5 * (f / F));
    }
    // quita el nivel medio de alrededor: quedan solo los golpes
    const R = Math.round(fps * 0.4), on = new Float32Array(F);
    let acc = 0;
    for (let f = 0; f < F; f++) {
      acc += env[f]; if (f >= 2 * R) acc -= env[f - 2 * R];
      const c = f - R;
      if (c >= 0) on[c] = Math.max(0, env[c] - acc / Math.min(f + 1, 2 * R));
    }
    await prog(0.6);
    // tempo: qué distancia entre golpes se repite más (entre 60 y 200), con preferencia por los tempos corrientes
    const lagLo = Math.floor((fps * 60) / 200), lagHi = Math.ceil((fps * 60) / 60), ac = new Float32Array(lagHi * 4 + 2);
    for (let L = lagLo >> 1; L < ac.length; L++) { let s = 0; for (let i = 0; i + L < F; i++) s += on[i] * on[i + L]; ac[L] = s / Math.max(1, F - L); }
    let best = lagLo, bs = -1;
    for (let L = lagLo; L <= lagHi; L++) {
      const bpm = (fps * 60) / L, prior = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 112) / 0.75, 2));
      const sc = (ac[L] + 0.6 * ac[2 * L] + 0.3 * ac[4 * L] + 0.3 * ac[Math.round(L / 2)]) * prior;
      if (sc > bs) { bs = sc; best = L; }
    }
    await prog(0.65);
    // afina el periodo: dobla la canción sobre sí misma y busca con qué periodo los golpes caen más juntos
    const fold = P => {
      const B = 32, h = new Float32Array(B);
      for (let i = 0; i < F; i++) if (on[i] > 0) h[Math.floor(((i % P) / P) * B) % B] += on[i];
      let m = 0, mi = 0;
      for (let b = 0; b < B; b++) { const v = h[b] + 0.5 * (h[(b + 1) % B] + h[(b + B - 1) % B]); if (v > m) { m = v; mi = b; } }
      return [m, mi, h];
    };
    let P = best, top = -1;
    for (const [span, step] of [[0.035, 0.0005], [0.0008, 0.00004]]) {
      const c = P;
      for (let k = -span; k <= span; k += step) { const p = c * (1 + k), m = fold(p)[0]; if (m > top) { top = m; P = p; } }
      await prog(0.75);
    }
    // fase: en qué punto del periodo caen los golpes fuertes
    const [, mi, h] = fold(P), B = h.length;
    let num = 0, den = 0;
    for (let d = -1; d <= 1; d++) { const v = h[(mi + d + B) % B]; num += v * (mi + d + 0.5); den += v; }
    const phase = (((num / den) / B) * P + P) % P; // en cuadros
    // el aumento se nota cuando el golpe entra en la ventana: de ahí el pequeño adelanto
    const lead = (N * 0.62) / sr1;
    const beat = P / fps, t0 = (((phase / fps + lead) % beat) + beat) % beat;
    await prog(0.8);
    return { y, lo, sr1, sr2, dur: x.length / sr, beat, t0, bpm: 60 / beat };
  }

  const MAJ = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const MIN = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  function corr(a, b, rot) {
    let ma = 0, mb = 0;
    for (let i = 0; i < 12; i++) { ma += a[i]; mb += b[i]; }
    ma /= 12; mb /= 12;
    let n = 0, da = 0, db = 0;
    for (let i = 0; i < 12; i++) { const u = a[(i + rot) % 12] - ma, v = b[i] - mb; n += u * v; da += u * u; db += v * v; }
    return da && db ? n / Math.sqrt(da * db) : 0;
  }

  // 2) Con un tempo y un primer tiempo dados: qué suena en cada semicorchea
  async function grid(p, beat, t0, onProgress) {
    const prog = async q => { if (onProgress) onProgress(q); await tick(); };
    const sd = beat / 4, S = Math.max(0, Math.floor((p.dur - t0) / sd));
    // bajo: suma de armónicos por nota, entre Mi1 y Sol3
    const NB = 512, PB = 2048, wb = hann(NB), rb = new Float32Array(PB), ib = new Float32Array(PB), mb = new Float32Array(PB / 2), binB = p.sr2 / PB;
    const bassSal = new Float32Array(S * 12), lowE = new Float32Array(S), rise = new Float32Array(S), bassPc = new Int8Array(S).fill(-1);
    const eN = Math.max(8, Math.round(sd * p.sr2)), head = Math.max(4, Math.round(eN * 0.6)), tail = Math.max(3, Math.round(eN * 0.3));
    const rms = (a, n) => { let e = 0; for (let i = 0; i < n; i++) { const v = p.lo[a + i] || 0; e += v * v; } return Math.sqrt(e / n); };
    const pk = (m, f) => { const b = f | 0; return Math.max(m[b] || 0, m[b + 1] || 0); };
    for (let s = 0; s < S; s++) {
      const st = Math.round((t0 + s * sd) * p.sr2);
      lowE[s] = rms(st, eN);
      rise[s] = rms(st, head) / (rms(st - tail, tail) + 1e-6); // cuánto sube el grave al entrar en este paso: golpe nuevo
      magAt(p.lo, Math.round((t0 + (s + 0.5) * sd) * p.sr2) - NB / 2, NB, PB, wb, rb, ib, mb); // ventana centrada en el paso
      let bm = 0, bp = -1;
      for (let m = 28; m <= 55; m++) {
        const f = hz(m) / binB, v = pk(mb, f) + 0.7 * pk(mb, 2 * f) + 0.45 * pk(mb, 3 * f) + 0.3 * pk(mb, 4 * f);
        if (v > bassSal[s * 12 + (m % 12)]) bassSal[s * 12 + (m % 12)] = v;
        if (v > bm) { bm = v; bp = m % 12; }
      }
      bassPc[s] = bp;
      if (s % 300 === 0) await prog(0.35 * (s / S));
    }
    // melodía y color: de la señal a 11 kHz, una ventana por semicorchea
    const NM = 2048, wm = hann(NM), rm = new Float32Array(NM), im = new Float32Array(NM), mm = new Float32Array(NM / 2), binM = p.sr1 / NM;
    const M0 = 55, M1 = 88, K = M1 - M0 + 1, sal = new Float32Array(S * K), chroma = new Float32Array(12), chr = new Float32Array(S * 12);
    const b0 = Math.ceil(110 / binM), b1 = Math.min(NM / 2 - 2, Math.floor(2000 / binM));
    for (let s = 0; s < S; s++) {
      magAt(p.y, Math.round((t0 + (s + 0.5) * sd) * p.sr1) - NM / 2, NM, NM, wm, rm, im, mm);
      for (let b = 0; b < NM / 2; b++) mm[b] = Math.pow(mm[b], 0.6);
      for (let b = b0; b <= b1; b++) if (mm[b] > mm[b - 1] && mm[b] >= mm[b + 1]) { // solo los picos
        const m = Math.round(69 + 12 * Math.log2((b * binM) / 440));
        const c = ((m % 12) + 12) % 12;
        chroma[c] += mm[b]; chr[s * 12 + c] += mm[b]; // chr: qué notas suenan en cada paso, para decidir el acorde cuando el grave llega mal
      }
      for (let k = 0; k < K; k++) {
        const f = hz(M0 + k) / binM;
        let v = 0, w = 1;
        for (let h = 1; h <= 5 && h * f < NM / 2 - 2; h++) { v += w * pk(mm, h * f - 0.5); w *= 0.75; }
        sal[s * K + k] = v;
      }
      if (s % 300 === 0) await prog(0.35 + 0.55 * (s / S));
    }
    // melodía: el camino con más presencia que no dé saltos locos
    const mel = new Int8Array(S).fill(-1), melS = new Float32Array(S);
    if (S) {
      let mx = 0;
      for (let i = 0; i < sal.length; i++) if (sal[i] > mx) mx = sal[i];
      const lam = 0.035 * mx, score = new Float32Array(S * K), from = new Int8Array(S * K);
      for (let k = 0; k < K; k++) score[k] = sal[k];
      for (let s = 1; s < S; s++) for (let k = 0; k < K; k++) {
        let bv = -Infinity, bj = 0;
        for (let j = Math.max(0, k - 12); j <= Math.min(K - 1, k + 12); j++) { const v = score[(s - 1) * K + j] - lam * Math.abs(j - k); if (v > bv) { bv = v; bj = j; } }
        score[s * K + k] = bv + sal[s * K + k]; from[s * K + k] = bj;
      }
      let k = 0;
      for (let j = 1; j < K; j++) if (score[(S - 1) * K + j] > score[(S - 1) * K + k]) k = j;
      for (let s = S - 1; s >= 0; s--) { mel[s] = M0 + k; melS[s] = sal[s * K + k]; k = from[s * K + k]; }
    }
    await prog(0.95);
    // tonalidad: perfil de notas de toda la canción más qué notas pisa el bajo
    const bassHist = new Float32Array(12);
    for (let s = 0; s < S; s++) if (bassPc[s] >= 0) bassHist[bassPc[s]] += lowE[s];
    let key = 0, mode = 'maj', ks = -Infinity;
    for (let t = 0; t < 12; t++) for (const [md, prof] of [['maj', MAJ], ['min', MIN]]) {
      const v = corr(chroma, prof, t) + 0.5 * corr(bassHist, prof, t);
      if (v > ks) { ks = v; key = t; mode = md; }
    }
    // el «uno»: el tiempo donde más cambia la nota del bajo
    const beats = Math.floor(S / 4), bpc = new Int8Array(beats), kick = new Float32Array(beats);
    for (let b = 0; b < beats; b++) {
      const v = new Float32Array(12);
      for (let i = 0; i < 3; i++) for (let c = 0; c < 12; c++) v[c] += bassSal[(b * 4 + i) * 12 + c]; // sin el último paso, que ya mira al tiempo siguiente
      let m = 0;
      for (let c = 1; c < 12; c++) if (v[c] > v[m]) m = c;
      bpc[b] = m; kick[b] = lowE[b * 4];
    }
    const sh = [0, 0, 0, 0];
    let km = 1e-9;
    for (let b = 0; b < beats; b++) km = Math.max(km, kick[b]);
    for (let b = 1; b < beats; b++) sh[b % 4] += (bpc[b] !== bpc[b - 1] ? 1 : 0) + 0.25 * (kick[b] / km);
    let shift = 0;
    for (let k = 1; k < 4; k++) if (sh[k] > sh[shift]) shift = k;
    return { S, sd, beat, t0, key, mode, shift: shift * 2, bassSal, bassPc, lowE, rise, mel, melS, chr, dur: p.dur };
  }

  // 3) De ahí a algo tocable: un acorde por compás, el ritmo típico del bajo y la melodía por compases
  const SCALE = { maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10] };
  function degOf(pc, key, mode) { // grado de la escala más cercano a una nota
    const rel = (((pc - key) % 12) + 12) % 12, sc = SCALE[mode];
    let best = 0, bd = 99;
    for (let d = 0; d < 7; d++) { const x = Math.abs(sc[d] - rel), dist = Math.min(x, 12 - x); if (dist < bd) { bd = dist; best = d; } }
    return best;
  }
  function arrange(g, shift, key, mode) {
    if (key === undefined) { key = g.key; mode = g.mode; }
    const first = shift * 2, bars = Math.floor((g.S - first) / 16), off = g.t0 + first * g.sd;
    const sorted = a => Array.from(a).sort((x, y) => x - y), pct = (a, q) => (a.length ? sorted(a)[Math.min(a.length - 1, Math.floor(q * a.length))] : 0);
    const eHi = pct(g.lowE, 0.9), mHi = pct(g.melS, 0.9);
    const deg = new Int8Array(bars).fill(-1), root = new Int8Array(bars).fill(-1), hasBass = new Uint8Array(bars), mel = new Array(bars).fill(null);
    const onCount = new Float32Array(16), fifth = new Float32Array(16);
    let bassBars = 0;
    for (let b = 0; b < bars; b++) {
      const s0 = first + b * 16, v = new Float32Array(12);
      let e = 0;
      for (let i = 0; i < 16; i++) { e += g.lowE[s0 + i]; const w = i < 4 ? 1.6 : 1; for (let c = 0; c < 12; c++) v[c] += w * g.bassSal[(s0 + i) * 12 + c]; }
      if (e / 16 < 0.12 * eHi) continue; // sin graves: ahí no hay bajo
      let m = 0;
      for (let c = 1; c < 12; c++) if (v[c] > v[m]) m = c;
      if (g.chr) { // sin la fundamental (altavoz pequeño, grabado con el micro) el bajo se confunde con su quinta: lo deshacen las notas del acorde
        const C = new Float32Array(12), at = c => C[((c % 12) + 12) % 12], lo5 = (m + 5) % 12; // lo5: la nota de la que m es la quinta
        for (let i = 0; i < 16; i++) for (let c = 0; c < 12; c++) C[c] += g.chr[(s0 + i) * 12 + c];
        const base = Array.from(C).sort((x, y) => x - y)[6]; // el fondo (ruido, eco): lo que tiene cualquier nota
        for (let c = 0; c < 12; c++) C[c] = Math.max(0, C[c] - base);
        const mine = Math.max(at(m + 3), at(m + 4)) + at(m + 7), theirs = at(lo5) + Math.max(at(lo5 + 3), at(lo5 + 4)); // lo que solo tiene cada acorde
        if ((v[lo5] >= 0.35 * v[m] && theirs > 1.25 * mine && theirs > 0) || v[lo5] >= 0.8 * v[m]) m = lo5; // o el propio grave casi empata: con la fundamental presente eso no pasa
      }
      root[b] = m; deg[b] = degOf(m, key, mode); hasBass[b] = 1; bassBars++;
      for (let i = 0; i < 16; i++) {
        const s = s0 + i;
        const hit = g.lowE[s] > 0.3 * eHi && g.rise[s] > 1.6;
        if (hit) { onCount[i]++; if ((((g.bassPc[s] - m) % 12) + 12) % 12 === 7) fifth[i]++; }
      }
    }
    const bassPat = { r: [], f: [], o: [] };
    if (bassBars) {
      for (let i = 0; i < 16; i++) if (onCount[i] / bassBars >= 0.42) (fifth[i] > onCount[i] * 0.55 ? bassPat.f : bassPat.r).push(i);
      if (!bassPat.r.includes(0) && !bassPat.f.includes(0)) bassPat.r.unshift(0);
    }
    // melodía: se queda con lo que destaca, a corcheas, dentro de una octava del tono
    const sc = SCALE[mode], thr = 0.5 * mHi;
    let lastRow = 2, notes = 0;
    for (let b = 0; b < bars; b++) {
      const s0 = first + b * 16, row = new Int8Array(16).fill(-1);
      let any = false;
      for (let i = 0; i < 16; i += 2) {
        const a = s0 + i, c = a + 1, pick = g.melS[c] > g.melS[a] ? c : a;
        if (g.melS[pick] < thr) continue;
        const d = degOf(g.mel[pick] % 12, key, mode);
        let r = d;
        if (d === 0 && lastRow >= 4) r = 7; // la tónica de arriba si venía de notas altas
        row[i] = row[i + 1] = r; lastRow = r; any = true; notes++;
      }
      if (any) mel[b] = row;
    }
    void sc;
    return { key, mode, bars, off, bpm: 60 / g.beat, deg, root, hasBass, bassPat, mel, notes };
  }

  const api = { prepare, grid, arrange, degOf, SCALE }; // SCALE: la app añade aquí sus otros modos
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SongScan = api;
})(typeof window !== 'undefined' ? window : globalThis);
