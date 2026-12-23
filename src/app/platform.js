'use strict';
// Różnice między komputerem (Electron), telefonem (Capacitor) i zwykłą przeglądarką.
const Platform = (() => {
  const cap = window.Capacitor, native = !!(cap && cap.isNativePlatform && cap.isNativePlatform()), desk = window.desktop;
  const FS = native ? cap.registerPlugin('Filesystem') : null, Share = native ? cap.registerPlugin('Share') : null;
  const base64 = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = no; r.readAsDataURL(blob); });

  // files: [{ name, blob }] → { text, action? } albo null, gdy anulowano
  async function save(files) {
    if (desk) {
      const res = await desk.save(await Promise.all(files.map(async (f) => ({ name: f.name, data: new Uint8Array(await f.blob.arrayBuffer()) }))));
      if (!res) return null;
      return { text: 'Zapisano: ' + res.names.join(' i '), action: { label: 'Pokaż w folderze', run: () => desk.reveal(res.path) } };
    }
    if (native) {
      const uris = [];
      for (const f of files) {
        const data = await base64(f.blob);
        await FS.writeFile({ path: 'Glebia/' + f.name, directory: 'DOCUMENTS', data, recursive: true });
        uris.push((await FS.writeFile({ path: f.name, directory: 'CACHE', data, recursive: true })).uri);
      }
      return { text: 'Zapisano w folderze Dokumenty/Glebia', action: { label: 'Udostępnij', run: () => Share.share({ files: uris }).catch(() => {}) } };
    }
    for (const f of files) { const a = document.createElement('a'); a.href = URL.createObjectURL(f.blob); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    return { text: 'Pobrano: ' + files.map((f) => f.name).join(' i ') };
  }
  const touch = native || (matchMedia('(pointer: coarse)').matches && !desk);
  return { desk, native, touch, save, maxSide: touch ? 2048 : 4096 };
})();
