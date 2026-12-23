'use strict';
// Czy w gotowej paczce naprawdę są model AI i silnik? node scripts/check-package.js <plik.apk | app.asar>
const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const file = process.argv[2], app = path.join(__dirname, '..', 'src', 'app'), size = (f) => fs.statSync(path.join(app, f)).size;
const want = ['model/depth.onnx', 'vendor/ort/ort-wasm-simd-threaded.wasm', 'vendor/ort/ort-wasm-simd-threaded.mjs', 'index.html', 'app.js'];
let got;
if (file.endsWith('.apk')) {
  const rows = execFileSync('unzip', ['-l', file], { encoding: 'utf8', maxBuffer: 1e8 }).split('\n').map((l) => l.trim().split(/\s+/));
  got = (f) => { const r = rows.find((q) => q[3] === 'assets/public/' + f); return r && +r[0]; };
} else {
  const { statFile } = require('@electron/asar');
  got = (f) => { try { return statFile(file, path.join('src', 'app', ...f.split('/'))).size; } catch (_) { return 0; } };
}
let bad = 0;
for (const f of want) { const ok = got(f) === size(f); if (!ok) bad++; console.log((ok ? '✓ ' : '✗ ') + f + ' ' + got(f) + ' / ' + size(f)); }
process.exit(bad ? 1 : 0);
