'use strict';
// Cała aplikacja w Electronie: scena → AI → mapa → pędzel → trzy rodzaje zapisu.
const { app, dialog } = require('electron'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const dir = process.env.E2E_OUT || fs.mkdtempSync(path.join(os.tmpdir(), 'glebia-')); fs.mkdirSync(dir, { recursive: true });
process.env.GLEBIA_DATA_DIR = path.join(dir, 'dane');
for (const [k, v] of [['use-gl', 'angle'], ['use-angle', 'swiftshader'], ['enable-unsafe-swiftshader', '']]) app.commandLine.appendSwitch(k, v);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
setTimeout(() => { console.error('Przekroczony czas'); app.exit(2); }, 240000);
const { getWindow } = require('../src/main/main.js');
dialog.showSaveDialog = async (_w, o) => ({ canceled: false, filePath: path.join(dir, path.basename(o.defaultPath)) });
dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
app.whenReady().then(async () => {
  try {
    await wait(300); const w = getWindow(), js = (s) => w.webContents.executeJavaScript(s), errors = [];
    w.webContents.on('console-message', (e) => { if (e.level === 'error') errors.push(e.message); });
    while (!(await js('!!window.__app').catch(() => false))) await wait(200);
    if (process.env.E2E_IMAGE) await js(`(async()=>{const b=Uint8Array.from(atob('${fs.readFileSync(process.env.E2E_IMAGE).toString('base64')}'),c=>c.charCodeAt(0));await __app.openImage(new File([b],'obraz.png',{type:'image/png'}))})()`);
    else await js(`(async()=>{const b=await new Promise(r=>demoScene().image.toBlob(r,'image/png'));await __app.openImage(new File([b],'obraz.png',{type:'image/png'}))})()`);
    const info = await js(`(()=>{const d=__app.S.depth;if(!d)return null;const m=(y0,y1)=>{let s=0,n=0;for(let y=y0*d.h|0;y<(y1*d.h|0);y++)for(let x=0;x<d.w;x++){s+=d.data[y*d.w+x];n++}return s/n};return{w:d.w,h:d.h,top:m(0,.2),bottom:m(.85,1),iso:crossOriginIsolated}})()`);
    assert(info, 'brak mapy głębi: ' + errors.join(' | ')); console.log('mapa', info);
    assert(info.iso, 'brak wielowątkowości'); if (!process.env.E2E_IMAGE) assert(info.bottom > info.top + 60, 'przód powinien być jaśniejszy niż niebo');
    const diff = await js(`(()=>{const g=__app.gfx,c=document.createElement('canvas');c.width=200;c.height=130;const x=c.getContext('2d',{willReadFrequently:true});__app.motion.paused=true;const f=v=>{g.render(v,0);x.drawImage(g.canvas,0,0,200,130);return x.getImageData(0,0,200,130).data};const a=f(-1),b=f(1);let s=0;for(let i=0;i<a.length;i++)s+=Math.abs(a[i]-b[i]);return s/a.length})()`);
    console.log('różnica między widokami', diff.toFixed(2)); assert(diff > 1, 'obraz się nie rusza');
    await js(`(()=>{__app.setTab('depth');const r=document.querySelector('#view').getBoundingClientRect(),e=(t,x)=>document.querySelector('#stage').dispatchEvent(new PointerEvent(t,{clientX:r.left+x,clientY:r.top+60,pointerId:1,bubbles:true}));Element.prototype.setPointerCapture=()=>{};window.__h=__app.S.depth.data.reduce((a,b)=>a+b);e('pointerdown',60);e('pointermove',160);e('pointerup',160)})()`);
    assert(await js(`__app.S.depth.data.reduce((a,b)=>a+b)>__h`), 'pędzel nie działa'); await js(`document.querySelector('#undo').click()`); assert(await js(`__app.S.depth.data.reduce((a,b)=>a+b)===__h`), 'cofanie nie działa');
    await js(`__app.setTab('view')`);
    for (const k of ['facebook', 'html', 'video']) await js(`runExport('${k}')`);
    const files = fs.readdirSync(dir).filter((f) => f.startsWith('obraz')); console.log(files.map((f) => f + ' ' + Math.round(fs.statSync(path.join(dir, f)).size / 1024) + ' kB').join('\n'));
    assert(files.includes('obraz.png') && files.includes('obraz_depth.png') && files.includes('obraz_3D.html') && files.some((f) => /_3D\.(mp4|webm)$/.test(f)), 'brak plików');
    // Zapisana strona musi działać sama, bez aplikacji
    const { BrowserWindow } = require('electron'), p = new BrowserWindow({ width: 900, height: 700, show: false }); await p.loadFile(path.join(dir, 'obraz_3D.html')); await wait(2500);
    assert(await p.webContents.executeJavaScript('!!(window.glebia&&glebia.p.ready)'), 'strona HTML nie wystartowała');
    assert.deepEqual(errors, []); console.log('\nE2E OK'); app.exit(0);
  } catch (e) { console.error('E2E BŁĄD:', e); app.exit(1); }
});
