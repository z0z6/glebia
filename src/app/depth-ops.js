'use strict';
// Operacje na mapie głębi (czyste funkcje, bez DOM – testowane w Node).
// Mapa: { data: Uint8Array, w, h }, 0 = najdalej, 255 = najbliżej.
(function (root) {
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  // Surowy wynik modelu → 0..255 z odcięciem skrajnych 0,5% (pojedyncze piksele nie psują zakresu)
  function normalize(raw, w, h) {
    let lo = Infinity, hi = -Infinity;
    for (const v of raw) { if (v < lo) lo = v; if (v > hi) hi = v; }
    const data = new Uint8Array(w * h);
    if (!(hi > lo)) return { data: data.fill(128), w, h };
    const bins = new Uint32Array(2048), k = 2047 / (hi - lo);
    for (const v of raw) bins[((v - lo) * k) | 0]++;
    const cut = raw.length * 0.005;
    let a = 0, b = 2047, s = 0;
    while (a < b && (s += bins[a]) < cut) a++;
    s = 0;
    while (b > a && (s += bins[b]) < cut) b--;
    const p = lo + a / k, q = lo + (b + 1) / k;
    for (let i = 0; i < data.length; i++) data[i] = Math.round(clamp((raw[i] - p) / (q - p), 0, 1) * 255);
    return { data, w, h };
  }

  function resize(m, w, h) {
    if (m.w === w && m.h === h) return { data: m.data.slice(), w, h };
    const out = new Uint8Array(w * h), S = m.data;
    for (let y = 0; y < h; y++) {
      const fy = clamp((y + 0.5) * m.h / h - 0.5, 0, m.h - 1), y0 = fy | 0, y1 = Math.min(y0 + 1, m.h - 1), ty = fy - y0;
      for (let x = 0; x < w; x++) {
        const fx = clamp((x + 0.5) * m.w / w - 0.5, 0, m.w - 1), x0 = fx | 0, x1 = Math.min(x0 + 1, m.w - 1), tx = fx - x0;
        const a = S[y0 * m.w + x0] * (1 - tx) + S[y0 * m.w + x1] * tx;
        const b = S[y1 * m.w + x0] * (1 - tx) + S[y1 * m.w + x1] * tx;
        out[y * w + x] = Math.round(a * (1 - ty) + b * ty);
      }
    }
    return { data: out, w, h };
  }

  // Minimum/maksimum w kwadracie o promieniu r (rozdzielnie: wiersze, potem kolumny)
  function extreme(src, w, h, r, max) {
    const pass = (S, n, m, stepN, stepM) => {
      const D = new Uint8Array(S.length);
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) {
        let v = S[j * stepM + i * stepN];
        const a = Math.max(0, i - r), b = Math.min(n - 1, i + r);
        for (let k = a; k <= b; k++) { const q = S[j * stepM + k * stepN]; if (max ? q > v : q < v) v = q; }
        D[j * stepM + i * stepN] = v;
      }
      return D;
    };
    return pass(pass(src, w, h, 1, w), h, w, w, 1);
  }

  function blur(m) {
    const { w, h } = m, pass = (S, n, k, a, b) => { const D = new Uint8Array(S.length); for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) { let s = 0; for (let q = -2; q <= 2; q++) s += S[j * b + clamp(i + q, 0, n - 1) * a]; D[j * b + i * a] = Math.round(s / 5); } return D; };
    return { data: pass(pass(m.data, w, h, 1, w), h, w, w, 1), w, h };
  }

  // Ostre krawędzie bez ząbków: próg → rozmycie konturu → próg; na końcu obiekt pogrubiony o piksel,
  // żeby jego brzeg nie zostawał na tle jako obwódka.
  function cleanEdges(m) {
    const a = snapEdges(m, 2), b = blur(a), mn = extreme(a.data, m.w, m.h, 3, false), mx = extreme(a.data, m.w, m.h, 3, true);
    for (let i = 0; i < b.data.length; i++) if (mx[i] - mn[i] <= 20) b.data[i] = a.data[i];
    const c = snapEdges(b, 3), up = extreme(c.data, m.w, m.h, 1, true);
    for (let i = 0; i < up.length; i++) if (up[i] - c.data[i] <= 20) up[i] = c.data[i];
    return { data: up, w: m.w, h: m.h };
  }

  // Rozmyte krawędzie obiektów → ostre progi
  function snapEdges(m, r = 2, threshold = 20) {
    const mn = extreme(m.data, m.w, m.h, r, false), mx = extreme(m.data, m.w, m.h, r, true);
    const data = m.data.slice();
    for (let i = 0; i < data.length; i++) {
      const d = mx[i] - mn[i];
      if (d > threshold) data[i] = data[i] - mn[i] > d * 0.35 ? mx[i] : mn[i];
    }
    return { data, w: m.w, h: m.h };
  }

  // Tło za obiektami: piksele przy krawędziach pierwszego planu dostają kolor i głębię tego, co za nimi
  // (wypełnianie piramidą, w którym dalsze piksele ważą dużo więcej niż bliższe – obiekt nie zabarwia tła). rgba w rozmiarze mapy; wynik RGBA, gdzie A = głębia tła.
  function buildBackground(m, rgba, radius, threshold = 18) {
    const { w, h, data } = m, far = (d) => Math.exp(-d / 14);
    const mn = extreme(data, w, h, radius, false);
    let mask = new Uint8Array(w * h);
    for (let i = 0; i < mask.length; i++) mask[i] = data[i] - mn[i] > threshold ? 1 : 0;
    mask = extreme(mask, w, h, 2, true);
    let lv = { w, h, d: new Float32Array(w * h * 5) };
    for (let i = 0; i < w * h; i++) if (!mask[i]) {
      lv.d[i * 5] = rgba[i * 4]; lv.d[i * 5 + 1] = rgba[i * 4 + 1]; lv.d[i * 5 + 2] = rgba[i * 4 + 2]; lv.d[i * 5 + 3] = data[i]; lv.d[i * 5 + 4] = 1;
    }
    const pyr = [lv];
    while (lv.w > 1 || lv.h > 1) {
      const nw = Math.max(1, (lv.w + 1) >> 1), nh = Math.max(1, (lv.h + 1) >> 1), d = new Float32Array(nw * nh * 5), sum = new Float32Array(nw * nh);
      for (let y = 0; y < lv.h; y++) for (let x = 0; x < lv.w; x++) {
        const s = (y * lv.w + x) * 5, i = (y >> 1) * nw + (x >> 1), t = i * 5, a = lv.d[s + 4];
        if (a) { const q = a * far(lv.d[s + 3]); for (let c = 0; c < 4; c++) d[t + c] += lv.d[s + c] * q; sum[i] += q; d[t + 4] += a; }
      }
      for (let i = 0; i < nw * nh; i++) if (sum[i]) { for (let c = 0; c < 4; c++) d[i * 5 + c] /= sum[i]; d[i * 5 + 4] = Math.min(1, d[i * 5 + 4]); }
      lv = { w: nw, h: nh, d }; pyr.push(lv);
    }
    for (let l = pyr.length - 2; l >= 0; l--) {
      const F = pyr[l], C = pyr[l + 1];
      for (let y = 0; y < F.h; y++) for (let x = 0; x < F.w; x++) {
        const s = (y * F.w + x) * 5; if (F.d[s + 4] >= 1) continue;
        const fx = clamp((x + 0.5) / 2 - 0.5, 0, C.w - 1), fy = clamp((y + 0.5) / 2 - 0.5, 0, C.h - 1);
        const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(x0 + 1, C.w - 1), y1 = Math.min(y0 + 1, C.h - 1), tx = fx - x0, ty = fy - y0, a = F.d[s + 4];
        const n = [(y0 * C.w + x0) * 5, (y0 * C.w + x1) * 5, (y1 * C.w + x0) * 5, (y1 * C.w + x1) * 5], q = [(1 - tx) * (1 - ty), tx * (1 - ty), (1 - tx) * ty, tx * ty].map((v, k) => v * far(C.d[n[k] + 3])), all = q[0] + q[1] + q[2] + q[3];
        for (let c = 0; c < 4; c++) {
          const v = (C.d[n[0] + c] * q[0] + C.d[n[1] + c] * q[1] + C.d[n[2] + c] * q[2] + C.d[n[3] + c] * q[3]) / all;
          F.d[s + c] = F.d[s + c] * a + v * (1 - a);
        }
        F.d[s + 4] = 1;
      }
    }
    const out = new Uint8Array(w * h * 4), P = pyr[0].d;
    for (let i = 0; i < w * h; i++) for (let c = 0; c < 4; c++) out[i * 4 + c] = Math.round(P[i * 5 + c]);
    return out;
  }

  // Pociągnięcie pędzla: x, y, r w pikselach mapy; tool: near | far | smooth; power 0..1
  function brush(m, x, y, r, tool, power) {
    const { w, h, data } = m, x0 = Math.max(0, Math.floor(x - r)), x1 = Math.min(w - 1, Math.ceil(x + r)), y0 = Math.max(0, Math.floor(y - r)), y1 = Math.min(h - 1, Math.ceil(y + r));
    const src = tool === 'smooth' ? data.slice() : data;
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) {
      const q = Math.hypot(i - x, j - y) / r; if (q >= 1) continue;
      const k = (1 - q * q) * (1 - q * q) * power, p = j * w + i;
      if (tool === 'smooth') {
        let s = 0, n = 0;
        for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) { const X = i + a * 2, Y = j + b * 2; if (X >= 0 && Y >= 0 && X < w && Y < h) { s += src[Y * w + X]; n++; } }
        data[p] = Math.round(src[p] + (s / n - src[p]) * Math.min(1, k * 2));
      } else data[p] = clamp(Math.round(data[p] + (tool === 'near' ? 1 : -1) * k * 40), 0, 255);
    }
  }

  function invert(m) { return { data: m.data.map((v) => 255 - v), w: m.w, h: m.h }; }
  // Rozmiar roboczy z zachowaniem proporcji
  function fit(w, h, side) { const k = Math.min(1, side / Math.max(w, h)); return { w: Math.max(2, Math.round(w * k)), h: Math.max(2, Math.round(h * k)) }; }

  const api = { clamp, normalize, resize, extreme, snapEdges, cleanEdges, buildBackground, brush, invert, fit };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.DepthOps = api;
})(typeof self !== 'undefined' ? self : this);
