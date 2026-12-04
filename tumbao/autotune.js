/* Autotune para Tumbao: detecta el tono de una voz grabada y la recoloca en las notas de la escala.
   Trabaja sobre la grabación entera (no en tiempo real): detect() saca el tono cada ~11 ms y
   tune() reconstruye la voz ciclo a ciclo (PSOLA) con el tono corregido. */
(function (root) {
  'use strict';

  function downsample(x, D) {
    const n = Math.floor(x.length / D), y = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < D; k++) s += x[i * D + k]; y[i] = s / D; }
    return y;
  }

  // Tono de un tramo por autocorrelación normalizada (método de McLeod). Devuelve [retardo, claridad].
  function frameLag(y, s, W, minLag, maxLag, nsdf) {
    for (let tau = 1; tau <= maxLag + 1; tau++) {
      let acf = 0, m = 0;
      for (let j = 0, e = W - tau; j < e; j++) { const a = y[s + j], b = y[s + j + tau]; acf += a * b; m += a * a + b * b; }
      nsdf[tau] = m > 1e-9 ? (2 * acf) / m : 0;
    }
    let pos = 1;
    while (pos <= maxLag && nsdf[pos] > 0) pos++; // el primer lóbulo es la señal consigo misma
    let gmax = 0, n = 0;
    const peaks = frameLag.peaks;
    while (pos <= maxLag) {
      while (pos <= maxLag && nsdf[pos] <= 0) pos++;
      let mx = 0, mi = -1;
      while (pos <= maxLag && nsdf[pos] > 0) { if (nsdf[pos] > mx) { mx = nsdf[pos]; mi = pos; } pos++; }
      if (mi >= minLag) { peaks[n++] = mi; if (mx > gmax) gmax = mx; }
    }
    for (let k = 0; k < n; k++) {
      const p = peaks[k];
      if (nsdf[p] < 0.9 * gmax) continue; // el primer pico fuerte: evita caer una octava abajo
      const a = nsdf[p - 1], b = nsdf[p], c = nsdf[p + 1], den = a - 2 * b + c;
      const d = den < 0 ? (0.5 * (a - c)) / den : 0;
      return [p + (d > -1 && d < 1 ? d : 0), b];
    }
    return [0, 0];
  }
  frameLag.peaks = new Int32Array(512);

  // Tono de toda la grabación. Cede el hilo cada cierto tiempo para no congelar la página.
  async function detect(x, sr, onProgress) {
    const D = Math.max(1, Math.round(sr / 11025)), y = downsample(x, D), srL = sr / D;
    const W = 512, hopL = 128, minLag = Math.max(2, Math.floor(srL / 700)), maxLag = Math.min(W - 64, Math.ceil(srL / 70));
    const F = Math.max(0, Math.floor((y.length - W) / hopL) + 1);
    const f0 = new Float32Array(F), rms = new Float32Array(F), clar = new Float32Array(F);
    const nsdf = new Float32Array(maxLag + 3);
    let last = Date.now();
    for (let f = 0; f < F; f++) {
      const s = f * hopL;
      let e = 0;
      for (let j = 0; j < W; j++) e += y[s + j] * y[s + j];
      rms[f] = Math.sqrt(e / W);
      if (rms[f] > 1e-4) { const r = frameLag(y, s, W, minLag, maxLag, nsdf); if (r[0] > 0) { f0[f] = srL / r[0]; clar[f] = r[1]; } }
      if ((f & 63) === 0 && Date.now() - last > 40) {
        if (onProgress) onProgress(f / F);
        await new Promise(res => setTimeout(res, 0));
        last = Date.now();
      }
    }
    // Sonoro = claro y con cuerpo; lo demás (eses, aire, silencio) se deja como está
    const sorted = Array.from(rms).sort((a, b) => a - b), ref = sorted[Math.floor(sorted.length * 0.95)] || 0;
    for (let f = 0; f < F; f++) if (clar[f] < 0.55 || rms[f] < 0.06 * ref) f0[f] = 0;
    // Mediana de 5 para quitar saltos sueltos
    const out = new Float32Array(F), win = [];
    for (let f = 0; f < F; f++) {
      if (!f0[f]) continue;
      win.length = 0;
      for (let k = -2; k <= 2; k++) { const v = f0[f + k]; if (v) win.push(v); }
      win.sort((a, b) => a - b);
      out[f] = win[win.length >> 1];
    }
    return { f0: out, hop: hopL * D, center: (W / 2) * D, sr };
  }

  // Nota de la escala más cercana a un tono (en semitonos MIDI, con decimales)
  function nearestInScale(m, pcs) {
    const base = Math.round(m);
    let best = base, bd = 99;
    for (let d = -2; d <= 2; d++) {
      const c = base + d;
      if (!pcs[((c % 12) + 12) % 12]) continue;
      const dist = Math.abs(c - m);
      if (dist < bd) { bd = dist; best = c; }
    }
    return best;
  }

  // Notas a las que va la voz, tramo a tramo. hard = salto seco a la nota (el efecto); si no, corrección suave.
  function targets(det, pcs, hard) {
    const F = det.f0.length, fout = new Float32Array(F), note = new Int16Array(F);
    const alpha = 1 - Math.exp(-(det.hop / det.sr) / 0.09);
    let cur = null, gap = 0, corr = 0;
    for (let f = 0; f < F; f++) {
      const v = det.f0[f];
      if (!v) { if (++gap > 12) cur = null; continue; }
      gap = 0;
      const m = 69 + 12 * Math.log2(v / 440);
      let cand = nearestInScale(m, pcs);
      if (cur !== null && cand !== cur && Math.abs(m - cur) < Math.abs(m - cand) + 0.3) cand = cur; // no baila entre dos notas
      if (cur === null) corr = cand - m;
      cur = cand; note[f] = cand;
      corr += alpha * (cand - m - corr);
      fout[f] = 440 * Math.pow(2, ((hard ? cand : m + corr) - 69) / 12);
    }
    return { fout, note };
  }

  // Reconstruye la voz con el tono nuevo: recorta un grano por ciclo y los recoloca al ritmo de la nota buscada.
  function tune(x, sr, det, pcs, hard, semis) { // semis: semitonos que se sube o baja además de afinar
    const kk = Math.pow(2, (semis || 0) / 12);
    const N = x.length, out = new Float32Array(N), F = det.f0.length;
    if (!F) { out.set(x); return out; }
    const fout = targets(det, pcs, hard).fout;
    const frameAt = t => { const f = Math.round((t - det.center) / det.hop); return f < 0 ? 0 : f >= F ? F - 1 : f; };
    const Tu = sr * 0.005;
    const marks = [], per = [], voi = [];
    let t = 0;
    while (t < N) {
      const v = det.f0[frameAt(t)];
      if (v > 0) {
        const T = sr / v;
        let nt = t + T;
        const a = Math.round(t), b = Math.round(nt), h = Math.min(Math.round(T / 2), 256), R = Math.max(2, Math.round(T * 0.12));
        if (a - h >= 0 && b + R + h < N) { // el ciclo siguiente se busca donde más se parece a este
          let best = -Infinity, bd = 0;
          for (let d = -R; d <= R; d++) {
            let c = 0;
            for (let i = -h; i < h; i += 2) c += x[a + i] * x[b + d + i];
            if (c > best) { best = c; bd = d; }
          }
          nt = b + bd;
        }
        marks.push(t); per.push(nt - t); voi.push(1);
        t = nt;
      } else { marks.push(t); per.push(Tu); voi.push(0); t += Tu; }
    }
    const M = marks.length;
    let ts = 0, i = 0;
    while (ts < N) {
      while (i + 1 < M && marks[i + 1] <= ts) i++;
      const j = i + 1 < M && marks[i + 1] - ts < ts - marks[i] ? i + 1 : i;
      const P = per[j], fo = voi[j] ? fout[frameAt(marks[j])] * kk : 0;
      const Tt = fo > 0 ? sr / fo : P;
      const L = Math.ceil(P), o = Math.round(ts), sc = Math.min(1.6, Tt / P), shift = marks[j] - ts;
      for (let k = -L; k <= L; k++) {
        const di = o + k;
        if (di < 0 || di >= N) continue;
        const u = di - ts; // distancia al centro del grano
        if (u <= -P || u >= P) continue;
        const sp = di + shift, s0 = Math.floor(sp);
        if (s0 < 0 || s0 + 1 >= N) continue;
        const fr = sp - s0;
        out[di] += (x[s0] + (x[s0 + 1] - x[s0]) * fr) * 0.5 * (1 + Math.cos((Math.PI * u) / P)) * sc;
      }
      ts += Tt;
    }
    return out;
  }

  const api = { detect, tune, targets, nearestInScale };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Autotune = api;
})(typeof window !== 'undefined' ? window : globalThis);
