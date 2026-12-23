'use strict';
// Podgląd deweloperski: electron test/shot.js <zdjęcie> <katalog>
const { app } = require('electron'); const path = require('path'); const fs = require('fs');
process.env.GLEBIA_DATA_DIR ||= '/tmp/glebia-shot';
app.commandLine.appendSwitch('use-gl', 'angle'); app.commandLine.appendSwitch('use-angle', 'swiftshader'); app.commandLine.appendSwitch('enable-unsafe-swiftshader');
const { getWindow } = require('../src/main/main.js');
const [img, out] = process.argv.slice(-2); fs.mkdirSync(out, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
app.whenReady().then(async () => {
  await wait(300); const w = getWindow(), js = (s) => w.webContents.executeJavaScript(s);
  w.webContents.on('console-message', (e) => console.log('[okno]', e.message));
  if (process.env.SIZE) { w.setMinimumSize(300, 300); w.setSize(...process.env.SIZE.split('x').map(Number)); }
  await wait(2500); const shot = async (n) => { await wait(500); fs.writeFileSync(path.join(out, n + '.png'), (await w.webContents.capturePage()).toPNG()); };
  if (process.env.TOUCH) await js(`document.body.classList.add('touch')`);
  if (process.env.THEME) await js(`theme='${process.env.THEME}';applyTheme()`);
  await shot('1-start');
  const b64 = fs.readFileSync(img).toString('base64');
  console.log('izolacja (wielowątkowość):', await js('crossOriginIsolated'));
  const t = Date.now();
  await js(`(async()=>{const b=Uint8Array.from(atob('${b64}'),c=>c.charCodeAt(0));await __app.openImage(new File([b],'twarz.png',{type:'image/png'}));__app.motion.paused=true})()`);
  console.log('otwarcie + AI:', Date.now() - t, 'ms');
  for (const [n, x, y] of [['2-lewo', -1, -0.3], ['3-prawo', 1, 0.3]]) { await js(`__app.gfx.render(${x},${y})`); await shot(n); }
  await js(`__app.setTab('depth')`); await shot('4-glebia');
  await js(`__app.setTab('export');__app.motion.paused=true;__app.gfx.render(0.4,0)`); await shot('5-zapis');
  app.exit(0);
});
