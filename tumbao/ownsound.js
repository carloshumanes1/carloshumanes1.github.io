// Tumbao · sonidos propios: ajustar una grabación para que sirva de pad (recorte) y encontrar la nota de un sample de bajo.
(function () {
  'use strict';
  const HOP = 0.002; // la envolvente se mira cada 2 ms

  // Picos por tramos de 2 ms
  function envelope(x, sr) {
    const hop = Math.max(1, Math.round(sr * HOP)), n = Math.ceil(x.length / hop), env = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < x.length; i++) mean += x[i];
    mean /= x.length || 1; // sin la continua que meten algunos micros
    for (let i = 0; i < x.length; i++) { const v = x[i] - mean, a = v < 0 ? -v : v, k = (i / hop) | 0; if (a > env[k]) env[k] = a; }
    return { env, hop };
  }
  // Dónde empieza y dónde acaba el sonido dentro de la grabación (en muestras). null si no se oye nada.
  function fit(x, sr) {
    const { env, hop } = envelope(x, sr), n = env.length;
    if (n < 10) return null;
    let pk = 0, at = 0;
    for (let i = 0; i < n; i++) if (env[i] > pk) { pk = env[i]; at = i; }
    const sorted = Array.from(env).sort((a, b) => a - b), floor = sorted[Math.floor(n * 0.1)]; // ruido de fondo: el 10 % más flojo
    if (pk < 0.012 || pk < floor * 3.5) return null; // nada que destaque del fondo
    const up = Math.max(pk * 0.1, floor * 3), low = Math.max(pk * 0.02, floor * 1.6);
    let i = 0;
    while (i < at && env[i] <= up) i++; // primer golpe claro
    let back = 0;
    while (i > 0 && back < 12 && env[i - 1] > low) { i--; back++; } // y un pelín atrás, para no comerse el ataque
    const endThr = Math.max(pk * 0.015, floor * 2);
    let j = n - 1;
    while (j > at && env[j] <= endThr) j--;
    const a = Math.max(0, i * hop - Math.round(sr * 0.002)), b = Math.min(x.length, (j + 1) * hop + Math.round(sr * 0.03));
    if (b - a < sr * 0.012) return { a, b: Math.min(x.length, a + Math.round(sr * 0.05)) };
    return { a, b };
  }
  // El trozo [a, b) listo para sonar: centrado, a buen volumen y sin clics en los bordes
  function render(x, sr, a, b) {
    a = Math.max(0, Math.min(x.length - 1, Math.round(a))); b = Math.max(a + 1, Math.min(x.length, Math.round(b)));
    const n = b - a, out = new Float32Array(n);
    let mean = 0;
    for (let i = 0; i < n; i++) mean += x[a + i];
    mean /= n;
    let pk = 0;
    for (let i = 0; i < n; i++) { const v = x[a + i] - mean; out[i] = v; const m = v < 0 ? -v : v; if (m > pk) pk = m; }
    const g = pk > 0.0005 ? Math.min(40, 0.93 / pk) : 1;
    const fin = Math.min(n >> 2, Math.round(sr * 0.0012)), fout = Math.min(n >> 1, Math.round(sr * Math.min(0.03, n / sr * 0.25)));
    for (let i = 0; i < n; i++) {
      let w = g;
      if (i < fin) w *= i / fin;
      if (i >= n - fout) w *= (n - 1 - i) / fout;
      out[i] *= w;
    }
    return out;
  }
  // La nota de un sample (número MIDI con decimales) o null si no hay una nota clara. Método YIN sobre la señal a ~12 kHz.
  function pitch(x, sr) {
    const dec = Math.max(1, Math.round(sr / 12000)), fs = sr / dec, n = Math.floor(x.length / dec), y = new Float32Array(n);
    for (let i = 0; i < n; i++) { let s = 0; for (let k = 0; k < dec; k++) s += x[i * dec + k]; y[i] = s / dec; }
    const tMin = Math.floor(fs / 900), tMax = Math.ceil(fs / 32), W = Math.round(fs * 0.064), hop = Math.round(fs * 0.02);
    if (n < W + tMax + 2) return null;
    const d = new Float32Array(tMax + 2), found = [];
    let pk = 0;
    for (let i = 0; i < n; i++) { const a = y[i] < 0 ? -y[i] : y[i]; if (a > pk) pk = a; }
    for (let p = 0; p + W + tMax + 1 < n; p += hop) {
      let e = 0;
      for (let j = 0; j < W; j++) e += y[p + j] * y[p + j];
      if (Math.sqrt(e / W) < pk * 0.05) continue; // tramo casi en silencio
      let run = 0, best = -1, bestV = 1, hit = -1;
      d[0] = 1;
      for (let tau = 1; tau <= tMax + 1; tau++) {
        let s = 0;
        for (let j = 0; j < W; j++) { const v = y[p + j] - y[p + j + tau]; s += v * v; }
        run += s;
        d[tau] = run > 0 ? s * tau / run : 1;
      }
      for (let tau = tMin; tau <= tMax; tau++) {
        if (d[tau] < bestV) { bestV = d[tau]; best = tau; }
        if (hit < 0 && d[tau] < 0.12 && d[tau] <= d[tau + 1]) { hit = tau; break; } // el primer valle hondo es el periodo
      }
      const tau = hit > 0 ? hit : bestV < 0.3 ? best : -1;
      if (tau <= 0) continue;
      const a = d[tau - 1], b0 = d[tau], c = d[tau + 1], den = a - 2 * b0 + c, shift = den > 1e-9 ? Math.max(-0.5, Math.min(0.5, 0.5 * (a - c) / den)) : 0;
      found.push({ m: 69 + 12 * Math.log2(fs / (tau + shift) / 440), q: d[tau] });
    }
    if (found.length < 3) return null;
    const body = found.length > 8 ? found.slice(Math.floor(found.length * 0.15)) : found; // el ataque suele desafinar
    const ms = body.map(f => f.m).sort((a, b) => a - b), med = ms[ms.length >> 1];
    const near = body.filter(f => Math.abs(f.m - med) < 0.6);
    if (near.length < Math.max(2, body.length * 0.35)) return null; // demasiado baile: no es una nota fija
    return near.reduce((s, f) => s + f.m, 0) / near.length;
  }
  // De varios canales a uno
  function mono(buf, max) {
    const n = Math.min(buf.length, Math.round((max || 1e9) * buf.sampleRate)), out = new Float32Array(n), ch = buf.numberOfChannels;
    for (let c = 0; c < ch; c++) { const d = buf.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / ch; }
    return out;
  }
  const api = { fit, render, pitch, mono, envelope };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.TumbaoOwn = api;
})();
