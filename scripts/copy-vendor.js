'use strict';
// Kopiuje biblioteki i fonty z node_modules do src/app/vendor (aplikacja działa w całości offline).
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), nm = (...p) => path.join(root, 'node_modules', ...p), out = path.join(root, 'src', 'app', 'vendor');
const files = [
  ['onnxruntime-web/dist/ort.wasm.min.js', 'ort/ort.wasm.min.js'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', 'ort/ort-wasm-simd-threaded.mjs'],
  ['onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', 'ort/ort-wasm-simd-threaded.wasm'],
  ['@capacitor/core/dist/capacitor.js', 'capacitor.js'],
  ...['geist', 'jetbrains-mono'].flatMap((f) => ['latin', 'latin-ext'].map((s) => [`@fontsource-variable/${f}/files/${f}-${s}-wght-normal.woff2`, `fonts/${f}-${s}.woff2`]))
];
for (const [a, b] of files) { const to = path.join(out, b); fs.mkdirSync(path.dirname(to), { recursive: true }); fs.copyFileSync(nm(a), to); }
console.log('vendor: ' + files.length + ' plików');
