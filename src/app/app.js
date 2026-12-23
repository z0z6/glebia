'use strict';
const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const S = { image: null, base: null, depth: null, name: '', tab: 'view', tool: 'near', undo: [], busy: false, motion: 'pointer' };
const stage = $('#stage'), view = $('#view');
let gfx, motion, worker, jobs = 0, job = null;

// ── ustawienia
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('glebia-' + k)) ?? d; } catch (_) { return d; } }, set(k, v) { try { localStorage.setItem('glebia-' + k, JSON.stringify(v)); } catch (_) { /* brak miejsca */ } } };
const sysDark = matchMedia('(prefers-color-scheme: dark)');
let theme = store.get('theme', 'auto');
function applyTheme() { document.documentElement.dataset.mode = theme === 'auto' ? (sysDark.matches ? 'dark' : 'light') : theme; $('#mode').title = { auto: 'Motyw: jak w systemie', light: 'Motyw: jasny', dark: 'Motyw: ciemny' }[theme]; }
sysDark.addEventListener('change', applyTheme);
$('#mode').onclick = () => { theme = { auto: 'light', light: 'dark', dark: 'auto' }[theme]; store.set('theme', theme); applyTheme(); toast($('#mode').title); };

// ── komunikaty
function toast(text, action) {
  const t = document.createElement('div'); t.className = 'toast'; t.append(text);
  if (action) { const b = document.createElement('button'); b.textContent = action.label; b.onclick = action.run; t.append(b); }
  $('#toasts').replaceChildren(t); setTimeout(() => t.remove(), action ? 9000 : 4500);
}
function busy(text) { S.busy = !!text; $('#busy').hidden = !text; if (text) $('#busyText').textContent = text; }
const nextFrame = () => new Promise((ok) => requestAnimationFrame(() => setTimeout(ok, 0)));

// ── widok
function layout() {
  const im = S.image || demo.image, r = stage.getBoundingClientRect(); if (!r.width || !r.height) return;
  const k = S.image ? Math.min(r.width / im.width, r.height / im.height, 3) : Math.max(r.width / im.width, r.height / im.height), w = im.width * k, h = im.height * k, d = Math.min(devicePixelRatio || 1, 2);
  view.style.width = w + 'px'; view.style.height = h + 'px';
  gfx.resize(Math.round(w * d), Math.round(h * d)); gfx.render();
}
function setTab(t) {
  S.tab = t;
  $$('[data-tab]').forEach((b) => b.classList.toggle('is-active', b.dataset.tab === t));
  $$('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== t; });
  const brush = t === 'depth' && !!S.image;
  stage.classList.toggle('is-brush', brush); $('#ring').hidden = true;
  gfx.mode = brush ? 2 : 0; motion.paused = brush;
  if (brush) gfx.render(0, 0); else motion.dirty = true;
}

// ── AI
function estimate(image) {
  if (!worker) {
    worker = new Worker('depth-worker.js');
    worker.onmessage = ({ data }) => { if (!job || data.id !== job.id) return; if (data.stage) return busy('Liczę głębię…'); if (data.error) job.no(new Error(data.error)); else job.ok(data); };
    worker.onerror = (e) => { worker = null; if (job) job.no(new Error(e.message || 'Błąd modułu AI')); };
  }
  const c = document.createElement('canvas'); c.width = c.height = 518;
  // zmniejszanie etapami = bez migotania drobnych wzorów
  let s = image; while (s.width > 1400 && s.height > 1400) { const t = document.createElement('canvas'); t.width = s.width >> 1; t.height = s.height >> 1; t.getContext('2d').drawImage(s, 0, 0, t.width, t.height); s = t; }
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(s, 0, 0, 518, 518);
  const { buffer } = x.getImageData(0, 0, 518, 518).data;
  return new Promise((ok, no) => { job = { id: ++jobs, ok, no }; worker.postMessage({ id: jobs, rgba: new Uint8Array(buffer) }, [buffer]); });
}
async function computeDepth(image) {
  busy(worker ? 'Liczę głębię…' : 'Uruchamiam AI…');
  const r = await estimate(image), s = DepthOps.fit(image.width, image.height, 768);
  return DepthOps.resize(DepthOps.normalize(r.raw, r.w, r.h), s.w, s.h);
}

// ── otwieranie
async function toCanvas(file, side) {
  let bmp; try { bmp = await createImageBitmap(file); } catch (_) { throw new Error('Nie umiem otworzyć tego pliku. Użyj JPG, PNG albo WebP.'); }
  const s = DepthOps.fit(bmp.width, bmp.height, Math.min(side, gfx.maxTexture)), c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(bmp, 0, 0, s.w, s.h); bmp.close(); return c;
}
async function openImage(file) {
  if (S.busy) return;
  try {
    busy('Otwieram zdjęcie…');
    const image = await toCanvas(file, Platform.maxSide), depth = await computeDepth(image);
    S.image = image; S.depth = depth; S.undo = [];
    S.name = (file.name || 'zdjecie').replace(/\.[^.]+$/, '').replace(/[\\/:*?"<>|&#%]+/g, '-').trim() || 'zdjecie';
    $('#fileName').textContent = file.name || 'Zdjęcie ze schowka';
    $('#intro').hidden = true; stage.classList.remove('is-intro'); $('#side').classList.remove('is-off'); $('.rail').hidden = false;
    gfx.setImage(image, depth); $('#undo').disabled = true;
    motion.setMode(S.motion); setTab('view'); layout();
  } catch (e) { console.error(e); toast(e.message); } finally { busy(null); }
}
const pick = (id, fn) => { const el = $(id); el.onchange = () => { const f = el.files[0]; el.value = ''; if (f) fn(f); }; return () => el.click(); };
const pickImage = pick('#file', openImage);
$$('[data-open]').forEach((b) => { b.onclick = pickImage; });
let dragDepth = 0;
addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; $('#drop').hidden = false; });
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#drop').hidden = true; } });
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); dragDepth = 0; $('#drop').hidden = true; const f = [...e.dataTransfer.files].find((q) => q.type.startsWith('image/')); if (f) openImage(f); else toast('Upuść plik ze zdjęciem.'); });
addEventListener('paste', (e) => { const f = [...e.clipboardData.files].find((q) => q.type.startsWith('image/')); if (f) openImage(f); });

// ── suwaki i przełączniki
function slider(id, out, fmt, fn) {
  const el = $(id), upd = () => { const v = +el.value; el.style.setProperty('--p', ((v - el.min) / (el.max - el.min)) * 100 + '%'); $(out).textContent = fmt(v); fn(v); };
  el.oninput = upd; return (v) => { if (v != null) el.value = v; upd(); };
}
const pct = (v) => v + '%';
function segment(id, fn) { $$(id + ' button').forEach((b) => { b.onclick = () => { $$(id + ' button').forEach((q) => q.classList.toggle('is-active', q === b)); fn(b.dataset.v); }; }); }
$$('[data-tab]').forEach((b) => { b.onclick = () => setTab(b.dataset.tab); });

// ── pędzel
const brushRadius = () => (+$('#size').value / 100) * Math.max(view.clientWidth, view.clientHeight) * 0.5;
let stroke = null;
function pushUndo() { S.undo.push(S.depth.data.slice()); if (S.undo.length > 25) S.undo.shift(); $('#undo').disabled = false; }
function dab(e) {
  const r = view.getBoundingClientRect(), k = S.depth.w / r.width, x = (e.clientX - r.left) * k, y = (e.clientY - r.top) * k, rad = Math.max(2, brushRadius() * k), from = stroke || [x, y];
  const n = Math.max(1, Math.ceil(Math.hypot(x - from[0], y - from[1]) / (rad * 0.3)));
  for (let i = 1; i <= n; i++) DepthOps.brush(S.depth, from[0] + ((x - from[0]) * i) / n, from[1] + ((y - from[1]) * i) / n, rad, S.tool, +$('#power').value / 100);
  stroke = [x, y]; gfx.setDepth(S.depth, true); gfx.render(0, 0);
}
function ring(e) {
  const on = S.tab === 'depth' && S.image && !S.busy, el = $('#ring'); el.hidden = !on; if (!on) return;
  const r = stage.getBoundingClientRect(), d = brushRadius() * 2; el.style.cssText = `left:${e.clientX - r.left}px;top:${e.clientY - r.top}px;width:${d}px;height:${d}px`;
}
stage.addEventListener('pointerdown', (e) => { if (S.tab !== 'depth' || !S.image || S.busy || e.button) return; stage.setPointerCapture(e.pointerId); pushUndo(); stroke = null; dab(e); ring(e); });
stage.addEventListener('pointermove', (e) => { ring(e); if (stroke) dab(e); });
const endStroke = () => { if (stroke) { stroke = null; gfx.setDepth(S.depth); gfx.render(0, 0); } };
stage.addEventListener('pointerup', endStroke); stage.addEventListener('pointercancel', endStroke);
stage.addEventListener('pointerleave', () => { $('#ring').hidden = true; });
function replaceDepth(d) { pushUndo(); S.depth = d; gfx.setDepth(d); gfx.render(); }
function undo() { const d = S.undo.pop(); if (!d) return; S.depth = { ...S.depth, data: d }; $('#undo').disabled = !S.undo.length; gfx.setDepth(S.depth); gfx.render(); }
$('#undo').onclick = undo;
addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') undo(); if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') { e.preventDefault(); pickImage(); } });
$('#invert').onclick = () => S.depth && replaceDepth(DepthOps.invert(S.depth));
$('#redo').onclick = async () => { if (!S.image || S.busy) return; try { replaceDepth(await computeDepth(S.image)); } catch (e) { toast(e.message); } finally { busy(null); } };
$('#loadDepth').onclick = pick('#depthFile', async (f) => {
  try {
    const c = await toCanvas(f, 4096), a = c.width / c.height, b = S.image.width / S.image.height;
    if (Math.abs(a / b - 1) > 0.03) throw new Error('Mapa ma inne proporcje niż zdjęcie.');
    const { w, h } = S.depth, t = document.createElement('canvas'); t.width = w; t.height = h; const x = t.getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0, w, h);
    const px = x.getImageData(0, 0, w, h).data, data = new Uint8Array(w * h);
    for (let i = 0; i < data.length; i++) data[i] = Math.round(px[i * 4] * 0.299 + px[i * 4 + 1] * 0.587 + px[i * 4 + 2] * 0.114);
    replaceDepth({ data, w, h });
  } catch (e) { toast(e.message); }
});

// ── zapis
async function runExport(kind) {
  if (!S.image || S.busy) return;
  try {
    busy('Przygotowuję plik…'); await nextFrame();
    const files = await Export[kind]({ image: S.image, depth: S.depth, name: S.name, params: gfx.params }, (p) => busy(`Nagrywam film… ${Math.round(p * 100)}%`));
    busy(null); const r = await Platform.save(files); if (r) toast(r.text, r.action);
  } catch (e) { console.error(e); toast(e.message); } finally { busy(null); }
}
$$('[data-export]').forEach((b) => { b.onclick = () => runExport(b.dataset.export); });

// ── okno (Electron)
if (Platform.desk) {
  $('#winButtons').hidden = false;
  $$('[data-win]').forEach((b) => { b.onclick = () => Platform.desk.window(b.dataset.win); });
}

// ── start
const demo = demoScene();
document.body.classList.toggle('touch', Platform.touch);
applyTheme();
try {
  gfx = new Parallax(view);
  motion = new Motion(stage, (x, y) => gfx.render(x, y));
  const P = store.get('params', { strength: 0.5, focus: 0.45 }), keep = () => { store.set('params', gfx.params); motion.dirty = true; };
  gfx.params = { ...P };
  slider('#strength', '#oStrength', pct, (v) => { gfx.params.strength = v / 100; keep(); })(Math.round(P.strength * 100));
  slider('#focus', '#oFocus', pct, (v) => { gfx.params.focus = v / 100; keep(); })(Math.round(P.focus * 100));
  slider('#size', '#oSize', pct, () => {})(); slider('#power', '#oPower', pct, () => {})();
  segment('#motion', (v) => { S.motion = v; motion.setMode(v); });
  segment('#tool', (v) => { S.tool = v; });
  gfx.setImage(demo.image, demo.depth);
  stage.classList.add('is-intro'); $('#side').classList.add('is-off'); $('.rail').hidden = true;
  if (Platform.touch && !matchMedia('(prefers-reduced-motion: reduce)').matches) motion.setMode('auto');
  new ResizeObserver(layout).observe(stage); layout();
} catch (e) { console.error(e); $('#side').classList.add('is-off'); $('.rail').hidden = true; $$('#intro button, #intro .intro__hint').forEach((n) => n.remove()); $('#intro').querySelector('p').textContent = 'Aplikacja potrzebuje akceleracji grafiki (WebGL), a to urządzenie jej nie udostępnia.'; }
window.__app = { S, openImage, setTab, get gfx() { return gfx; }, get motion() { return motion; } };
