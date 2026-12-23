'use strict';
const Export = (() => {
  const toBlob = (c, type, q) => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('Nie udało się zapisać obrazu'))), type, q));
  const dataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
  function scaled(src, side) {
    const s = DepthOps.fit(src.width, src.height, side), c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
    const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(src, 0, 0, s.w, s.h); return c;
  }
  function depthCanvas(m, w, h) {
    const d = DepthOps.resize(m, w || m.w, h || m.h), c = document.createElement('canvas'); c.width = d.w; c.height = d.h;
    const x = c.getContext('2d'), im = x.createImageData(d.w, d.h);
    for (let i = 0; i < d.data.length; i++) { im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = d.data[i]; im.data[i * 4 + 3] = 255; }
    x.putImageData(im, 0, 0); return c;
  }

  // Facebook rozpoznaje parę: nazwa.png + nazwa_depth.png o tych samych proporcjach
  async function facebook({ image, depth, name }) {
    const im = scaled(image, 2048);
    return [{ name: name + '.png', blob: await toBlob(im, 'image/png') }, { name: name + '_depth.png', blob: await toBlob(depthCanvas(depth, im.width, im.height), 'image/png') }];
  }

  async function html({ image, depth, name, params }) {
    const im = scaled(image, 1800), code = [];
    for (const f of ['depth-ops.js', 'parallax.js', 'motion.js']) code.push(await (await fetch(f)).text());
    const title = name.replace(/[<>&"]/g, '');
    const page = `<!DOCTYPE html>
<html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title>
<style>html,body{height:100%;margin:0;background:#000;overflow:hidden;touch-action:none}canvas{position:absolute;inset:0;margin:auto;max-width:100%;max-height:100%}</style></head>
<body><canvas id="c"></canvas>
<script>
${code.join('\n')}
</script>
<script>
const IMG=${JSON.stringify(await dataUrl(await toBlob(im, 'image/jpeg', 0.9)))},DEPTH=${JSON.stringify(await dataUrl(await toBlob(depthCanvas(depth), 'image/png')))};
const load=(s)=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{const c=document.createElement('canvas');c.width=i.width;c.height=i.height;c.getContext('2d',{willReadFrequently:true}).drawImage(i,0,0);ok(c)};i.onerror=no;i.src=s});
Promise.all([load(IMG),load(DEPTH)]).then(([im,d])=>{
  const px=d.getContext('2d').getImageData(0,0,d.width,d.height).data,data=new Uint8Array(d.width*d.height);
  for(let i=0;i<data.length;i++)data[i]=px[i*4];
  const cv=document.getElementById('c'),p=new Parallax(cv);p.params=${JSON.stringify(params)};
  p.setImage(im,{data,w:d.width,h:d.height});
  const size=()=>{const k=Math.min(innerWidth/im.width,innerHeight/im.height),r=Math.min(devicePixelRatio||1,2);cv.style.width=im.width*k+'px';cv.style.height=im.height*k+'px';p.resize(Math.round(im.width*k*r),Math.round(im.height*k*r));p.render()};
  addEventListener('resize',size);size();
  const m=new Motion(document.documentElement,(x,y)=>p.render(x,y));window.glebia={p,m};
  // na telefonie rusza się samo, a dotknięcie przejmuje sterowanie; na komputerze za myszką
  if(matchMedia('(pointer: coarse)').matches){m.setMode('auto');addEventListener('pointerdown',()=>m.setMode('pointer'));addEventListener('pointerup',()=>m.setMode('auto'))}
});
</script></body></html>`;
    return [{ name: name + '_3D.html', blob: new Blob([page], { type: 'text/html' }) }];
  }

  const FORMATS = [['video/mp4;codecs=avc1.640028', 'mp4'], ['video/mp4;codecs=avc1.42E01F', 'mp4'], ['video/mp4', 'mp4'], ['video/webm;codecs=vp9', 'webm'], ['video/webm', 'webm']];
  async function video({ image, depth, name, params }, onProgress) {
    const fmt = window.MediaRecorder && FORMATS.find(([t]) => MediaRecorder.isTypeSupported(t));
    if (!fmt) throw new Error('To urządzenie nie potrafi nagrać filmu');
    const s = DepthOps.fit(image.width, image.height, 1280), c = document.createElement('canvas');
    c.width = s.w & ~1; c.height = s.h & ~1;
    const p = new Parallax(c); p.params = { ...params }; p.setImage(image, depth); p.render(...Motion.loop(0));
    const rec = new MediaRecorder(c.captureStream(30), { mimeType: fmt[0], videoBitsPerSecond: 9e6 }), parts = [];
    rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
    const done = new Promise((ok, no) => { rec.onstop = ok; rec.onerror = (e) => no(e.error || new Error('Błąd nagrywania')); });
    rec.start(500);
    const t0 = performance.now(), len = 5000;
    await new Promise((ok) => { const f = () => { const t = performance.now() - t0; p.render(...Motion.loop(Math.min(1, t / len))); onProgress(Math.min(1, t / len)); if (t < len) requestAnimationFrame(f); else ok(); }; f(); });
    rec.stop(); await done;
    const lose = p.gl.getExtension('WEBGL_lose_context'); if (lose) lose.loseContext();
    return [{ name: name + '_3D.' + fmt[1], blob: new Blob(parts, { type: fmt[0].split(';')[0] }) }];
  }
  return { facebook, html, video };
})();
