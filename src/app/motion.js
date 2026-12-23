'use strict';
// Skąd bierze się ruch: mysz / palec, żyroskop telefonu albo samo kołysanie. Wynik wygładzony, -1..1.
(function (root) {
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  class Motion {
    constructor(area, onFrame) {
      this.area = area; this.onFrame = onFrame; this.mode = 'pointer';
      this.pos = [0, 0]; this.target = [0, 0]; this.dirty = true; this.base = null; this.paused = false;
      const move = (e) => {
        if (this.mode !== 'pointer') return;
        const r = this.rect();
        this.target = [clamp((e.clientX - r.left - r.width / 2) / (r.width / 2)), clamp((e.clientY - r.top - r.height / 2) / (r.height / 2))];
      };
      area.addEventListener('pointermove', move);
      area.addEventListener('pointerdown', move);
      const back = () => { if (this.mode === 'pointer') this.target = [0, 0]; };
      area.addEventListener('pointerleave', back);
      area.addEventListener('pointercancel', back);
      addEventListener('deviceorientation', (e) => this._tilt(e));
      const loop = (t) => { this._step(t); requestAnimationFrame(loop); };
      requestAnimationFrame(loop);
    }
    rect() { const r = this.area.getBoundingClientRect(); return r.width ? r : { left: 0, top: 0, width: innerWidth, height: innerHeight }; }
    setMode(m) { this.mode = m; this.base = null; if (m !== 'auto') this.target = [0, 0]; this.dirty = true; }
    _tilt(e) {
      if (this.mode !== 'gyro' || e.beta == null) return;
      let x = e.gamma, y = e.beta;
      const a = (screen.orientation && screen.orientation.angle) || 0;
      if (a === 90) [x, y] = [y, -x]; else if (a === 270) [x, y] = [-y, x];
      if (!this.base) this.base = [x, y];
      // punkt odniesienia powoli dogania telefon, więc można zmienić pozycję
      this.base[0] += (x - this.base[0]) * 0.01; this.base[1] += (y - this.base[1]) * 0.01;
      this.target = [clamp((x - this.base[0]) / 18), clamp((y - this.base[1]) / 18)];
    }
    _step(t) {
      const dt = Math.min(0.05, (t - (this.last || t)) / 1000); this.last = t;
      if (this.paused) return;
      if (this.mode === 'auto') this.target = Motion.loop((t / 5000) % 1);
      const k = 1 - Math.exp(-dt * 9), dx = this.target[0] - this.pos[0], dy = this.target[1] - this.pos[1];
      if (!this.dirty && Math.abs(dx) + Math.abs(dy) < 0.0015) return;
      this.pos = [this.pos[0] + dx * k, this.pos[1] + dy * k];
      this.dirty = false;
      this.onFrame(this.pos[0], this.pos[1]);
    }
    // Zapętlona ścieżka (p: 0..1) – ta sama w podglądzie i w filmie
    static loop(p) { const a = p * Math.PI * 2; return [Math.sin(a) * 0.85, Math.cos(a) * 0.4]; }
  }
  root.Motion = Motion;
})(self);
