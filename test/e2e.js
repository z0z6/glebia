'use strict';
const r = require('child_process').spawnSync(require('electron'), [require('path').join(__dirname, 'e2e-main.js'), '--no-sandbox'], { stdio: 'inherit' });
process.exit(r.status ?? 1);
