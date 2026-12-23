'use strict';
// Scena powitalna: nocne wzgórza rysowane w kodzie razem ze swoją mapą głębi (nie potrzebuje AI).
function demoScene() {
  const W = 1500, H = 1000, img = document.createElement('canvas'), dep = document.createElement('canvas');
  img.width = dep.width = W; img.height = dep.height = H;
  const a = img.getContext('2d'), b = dep.getContext('2d', { willReadFrequently: true });
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = a.createLinearGradient(0, 0, 0, H); sky.addColorStop(0, '#10181c'); sky.addColorStop(0.6, '#2c4a4c'); sky.addColorStop(1, '#7fae9c');
  a.fillStyle = sky; a.fillRect(0, 0, W, H); b.fillStyle = '#000'; b.fillRect(0, 0, W, H);
  for (let i = 0; i < 170; i++) { a.fillStyle = `rgba(235,245,240,${0.2 + rnd() * 0.7})`; a.beginPath(); a.arc(rnd() * W, rnd() * H * 0.55, 0.8 + rnd() * 1.6, 0, 7); a.fill(); }
  const disc = (c, f) => { c.fillStyle = f; c.beginPath(); c.arc(1080, 270, 95, 0, 7); c.fill(); };
  disc(a, '#e9efe4'); disc(b, 'rgb(18,18,18)');
  const layers = [[560, 70, '#456f6b', 60], [650, 90, '#2f5350', 105], [740, 80, '#1f3b3a', 155], [850, 70, '#122625', 205]];
  layers.forEach(([y0, amp, col, d], n) => {
    const p = [rnd() * 6, rnd() * 6, rnd() * 6], y = (x) => y0 - amp * (Math.sin(x / 210 + p[0]) * 0.6 + Math.sin(x / 95 + p[1]) * 0.28 + Math.sin(x / 41 + p[2]) * 0.1);
    for (const [c, f] of [[a, col], [b, `rgb(${d},${d},${d})`]]) {
      c.fillStyle = f; c.beginPath(); c.moveTo(0, H);
      for (let x = 0; x <= W; x += 4) c.lineTo(x, y(x));
      c.lineTo(W, H); c.fill();
    }
    if (!n) return;
    for (let i = 0; i < 22 - n * 3; i++) { // świerki
      const x = rnd() * W, s = (24 + rnd() * 34) * (0.5 + n * 0.55), g = y(x) + 6;
      for (const [c, f] of [[a, col], [b, `rgb(${d},${d},${d})`]]) {
        c.fillStyle = f;
        for (let k = 0; k < 4; k++) { const t = g - s * (0.5 + k * 0.5), w = s * (0.55 - k * 0.11); c.beginPath(); c.moveTo(x, t - s * 0.75); c.lineTo(x + w, t + s * 0.2); c.lineTo(x - w, t + s * 0.2); c.fill(); }
        c.fillRect(x - s * 0.06, g - s * 0.4, s * 0.12, s * 0.5);
      }
    }
  });
  const s = document.createElement('canvas'); s.width = 750; s.height = 500;
  const x = s.getContext('2d', { willReadFrequently: true }); x.drawImage(dep, 0, 0, 750, 500);
  const px = x.getImageData(0, 0, 750, 500).data, data = new Uint8Array(750 * 500);
  for (let i = 0; i < data.length; i++) data[i] = px[i * 4];
  return { image: img, depth: { data, w: 750, h: 500 } };
}
