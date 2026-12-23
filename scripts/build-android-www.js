'use strict';
// www/ dla Capacitora = ta sama aplikacja co na komputerze
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
fs.rmSync(path.join(root, 'www'), { recursive: true, force: true });
fs.cpSync(path.join(root, 'src', 'app'), path.join(root, 'www'), { recursive: true });
console.log('www gotowe');
