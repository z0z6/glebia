'use strict';
const { app, BrowserWindow, ipcMain, dialog, shell, protocol, net, nativeTheme } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const APP = path.join(__dirname, '..', 'app');
app.setName('Głębia');
app.commandLine.appendSwitch('lang', 'pl');
// Bez karty graficznej (stary sprzęt, maszyna wirtualna) efekt rysuje procesor; okno ładuje tylko pliki aplikacji
app.commandLine.appendSwitch('enable-unsafe-swiftshader');
if (process.platform === 'win32') app.setAppUserModelId('pl.z0z6.glebia');
// Portable (Windows): ustawienia obok pliku .exe
if (process.env.GLEBIA_DATA_DIR) app.setPath('userData', process.env.GLEBIA_DATA_DIR);
else if (process.env.PORTABLE_EXECUTABLE_DIR) app.setPath('userData', path.join(process.env.PORTABLE_EXECUTABLE_DIR, 'Glebia - dane'));

// app:// zamiast file:// – dzięki temu działa fetch, WebAssembly i liczenie AI na wielu rdzeniach
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.png': 'image/png' };
async function serve(req) {
  const file = path.normalize(path.join(APP, decodeURIComponent(new URL(req.url).pathname)));
  if (!file.startsWith(APP + path.sep)) return new Response('', { status: 403 });
  try {
    const r = await net.fetch(pathToFileURL(file).href);
    return new Response(r.body, { headers: { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp', 'Cross-Origin-Resource-Policy': 'same-origin' } });
  } catch (_) { return new Response('', { status: 404 }); }
}

let win = null;
const revealable = new Set();

function createWindow() {
  win = new BrowserWindow({
    width: 1240, height: 820, minWidth: 820, minHeight: 600, show: false, frame: false,
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#161618' : '#B4B4B6',
    icon: path.join(APP, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, '..', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false }
  });
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadURL('app://glebia/index.html');
}

ipcMain.handle('window', (_e, a) => { if (a === 'close') win.close(); else if (a === 'minimize') win.minimize(); else if (a === 'maximize') { if (win.isMaximized()) win.unmaximize(); else win.maximize(); } });
ipcMain.handle('reveal', (_e, p) => { if (revealable.has(p)) shell.showItemInFolder(p); });
// Jeden plik → „Zapisz jako”; para dla Facebooka → wybór folderu
ipcMain.handle('save', async (_e, files) => {
  files = files.map((f) => ({ name: path.basename(String(f.name)), data: Buffer.from(f.data) }));
  const start = app.getPath('pictures');
  let out;
  if (files.length === 1) {
    const ext = path.extname(files[0].name).slice(1);
    const r = await dialog.showSaveDialog(win, { title: 'Zapisz', defaultPath: path.join(start, files[0].name), filters: [{ name: ext.toUpperCase(), extensions: [ext] }] });
    if (r.canceled || !r.filePath) return null;
    out = [r.filePath];
  } else {
    const r = await dialog.showOpenDialog(win, { title: 'Wybierz folder na oba pliki', buttonLabel: 'Zapisz tutaj', defaultPath: start, properties: ['openDirectory', 'createDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    out = files.map((f) => path.join(r.filePaths[0], f.name));
    const taken = out.filter((p) => fs.existsSync(p));
    if (taken.length) {
      const q = await dialog.showMessageBox(win, { type: 'question', message: 'W tym folderze są już pliki o tych nazwach. Zastąpić je?', detail: taken.map((p) => path.basename(p)).join('\n'), buttons: ['Zastąp', 'Anuluj'], defaultId: 1, cancelId: 1 });
      if (q.response) return null;
    }
  }
  await Promise.all(out.map((p, i) => fs.promises.writeFile(p, files[i].data)));
  revealable.add(out[0]);
  return { path: out[0], names: out.map((p) => path.basename(p)) };
});

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
  app.whenReady().then(() => { protocol.handle('app', serve); createWindow(); });
  app.on('window-all-closed', () => app.quit());
}
module.exports = { getWindow: () => win };
