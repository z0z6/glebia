'use strict';
// Testy logiki bez Electrona: node test/run-tests.js
const assert = require('assert'), fs = require('fs'), path = require('path'), D = require('../src/app/depth-ops.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('✓ ' + name); };
const step = (w = 40, h = 30) => ({ w, h, data: Uint8Array.from({ length: w * h }, (_, i) => (i % w < w / 2 ? 200 : 40)) });

t('normalizacja: pełny zakres, przód jasny, odporna na pojedyncze skoki', () => {
  const raw = Float32Array.from({ length: 10000 }, (_, i) => i / 1000); raw[5] = 500;
  const m = D.normalize(raw, 100, 100); assert(m.data[0] <= 1); assert.equal(m.data[9999], 255);
  const real = D.normalize(Float32Array.from({ length: 10000 }, (_, i) => i), 100, 100); assert(Math.abs(real.data[5000] - 128) < 4);
});
t('normalizacja: obraz bez głębi nie dzieli przez zero', () => assert(D.normalize(new Float32Array(100).fill(3), 10, 10).data.every((v) => v === 128)));
t('zmiana rozmiaru zachowuje strony', () => { const m = D.resize(step(), 80, 60); assert.equal(m.data.length, 4800); assert.equal(m.data[0], 200); assert.equal(m.data[79], 40); });
t('rozmyta krawędź staje się ostra i lekko pogrubiona', () => {
  const m = step(60, 20); for (let y = 0; y < 20; y++) for (let x = 27; x < 33; x++) m.data[y * 60 + x] = 200 - ((x - 26) / 7) * 160;
  const row = D.cleanEdges(m).data.slice(600, 660), mid = row.filter((v) => v > 75 && v < 165).length;
  assert(mid <= 1, 'pośrednich: ' + mid); assert(row[30] > 165); assert.equal(row[59], 40);
});
t('łagodne przejście zostaje nietknięte', () => { const m = { w: 100, h: 10, data: Uint8Array.from({ length: 1000 }, (_, i) => (i % 100) * 2) }; assert.deepEqual(D.cleanEdges(m).data, m.data); });
t('tło za obiektem dostaje kolor i głębię tła', () => {
  const m = step(64, 32), rgba = new Uint8Array(64 * 32 * 4); for (let i = 0; i < 64 * 32; i++) rgba.set(i % 64 < 32 ? [255, 0, 0, 255] : [0, 0, 255, 255], i * 4);
  const o = D.buildBackground(m, rgba, 8), p = (16 * 64 + 30) * 4; assert(o[p + 2] > 180 && o[p] < 75, `${o[p]},${o[p + 2]}`); assert(o[p + 3] < 90);
});
t('pędzel zmienia tylko obszar pod sobą', () => {
  const m = { w: 50, h: 50, data: new Uint8Array(2500).fill(100) }; D.brush(m, 25, 25, 8, 'near', 1); assert(m.data[25 * 50 + 25] > 130); assert.equal(m.data[0], 100);
  D.brush(m, 25, 25, 8, 'far', 1); assert(Math.abs(m.data[25 * 50 + 25] - 100) <= 1); D.brush(m, 0, 0, 8, 'smooth', 1);
});
t('odwracanie i dopasowanie rozmiaru', () => { assert.equal(D.invert(step()).data[0], 55); assert.deepEqual(D.fit(4000, 2000, 1000), { w: 1000, h: 500 }); assert.deepEqual(D.fit(100, 50, 1000), { w: 100, h: 50 }); });
t('w paczce są model, biblioteki i fonty', () => { const a = path.join(__dirname, '..', 'src', 'app'); assert(fs.statSync(path.join(a, 'model', 'depth.onnx')).size > 3e7); for (const f of ['ort/ort.wasm.min.js', 'ort/ort-wasm-simd-threaded.wasm', 'ort/ort-wasm-simd-threaded.mjs', 'fonts/geist-latin-ext.woff2']) assert(fs.existsSync(path.join(a, 'vendor', f)), f); });
t('Capacitor: narzędzie, silnik i wtyczki z tej samej wersji głównej', () => {
  const v = ['cli', 'core', 'android', 'filesystem', 'share'].map((p) => JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'node_modules', '@capacitor', p, 'package.json'))).version);
  assert.equal(new Set(v.map((x) => x.split('.')[0])).size, 1, v.join(', '));
});
console.log(`\n${n} testów OK`);
