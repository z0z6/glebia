'use strict';
// Silnik efektu 3D (WebGL). Każdy piksel przesuwa się o V·(głębia − punkt obrotu); przód idzie za kursorem.
// Dwie warstwy: zdjęcie + dorysowane tło, które odsłania się za krawędziami obiektów.
(function (root) {
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=vec2(a.x,1.-a.y);gl_Position=vec4(a*2.-1.,0.,1.);}';
  const FS = `
precision highp float;
varying vec2 v;
uniform sampler2D uImg,uDepth,uBg;
uniform vec2 uV,uPx;
uniform float uF,uZoom;
uniform int uMode;
const int N=40;
float h1(vec2 u){return texture2D(uDepth,u).r;}
float h2(vec2 u){return texture2D(uBg,u).a;}
float march1(vec2 p){
  float z=1.,pz=1.,dz=1./float(N);
  for(int i=0;i<=N;i++){ if(h1(p-uV*(z-uF))>=z) break; pz=z; z-=dz; }
  float a=z,b=pz;
  for(int i=0;i<6;i++){ float m=(a+b)*.5; if(h1(p-uV*(m-uF))>=m) a=m; else b=m; }
  return a;
}
float march2(vec2 p){
  float z=1.,pz=1.,dz=1./float(N);
  for(int i=0;i<=N;i++){ if(h2(p-uV*(z-uF))>=z) break; pz=z; z-=dz; }
  float a=z,b=pz;
  for(int i=0;i<5;i++){ float m=(a+b)*.5; if(h2(p-uV*(m-uF))>=m) a=m; else b=m; }
  return a;
}
void main(){
  if(uMode==1){ gl_FragColor=vec4(vec3(h1(v)),1.); return; }
  if(uMode==2){ float d=h1(v); vec3 c=texture2D(uImg,v).rgb; gl_FragColor=vec4(mix(c*.55,vec3(d),.62),1.); return; }
  vec2 p=(v-.5)/uZoom+.5;
  vec2 u=p-uV*(march1(p)-uF);
  vec3 col=texture2D(uImg,u).rgb;
  // Rozciągnięcie obrazu w tym miejscu: 1 = bez zmian, dużo = pionowa ścianka obiektu, czyli odsłonięte tło
  vec2 g=vec2(h1(u+vec2(uPx.x,0.))-h1(u-vec2(uPx.x,0.)),h1(u+vec2(0.,uPx.y))-h1(u-vec2(0.,uPx.y)))/(2.*uPx);
  float w=smoothstep(1.5,2.6,1.+dot(uV,g));
  if(w>0.){
    vec2 q=p-uV*(march2(p)-uF);
    vec4 b=texture2D(uBg,q);
    vec3 c=mix(texture2D(uImg,q).rgb,b.rgb,smoothstep(.01,.05,abs(h1(q)-b.a)));
    col=mix(col,c,w);
  }
  gl_FragColor=vec4(col,1.);
}`;

  class Parallax {
    constructor(canvas) {
      this.canvas = canvas;
      this.params = { strength: 0.5, focus: 0.45 };
      this.view = [0, 0];
      this.mode = 0;
      this.ready = false;
      this._init();
      canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ready = false; });
      canvas.addEventListener('webglcontextrestored', () => { this._init(); if (this.image) this.setImage(this.image, this.depth); this.render(); });
    }

    _init() {
      const gl = this.gl = this.canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: true });
      if (!gl) throw new Error('Brak obsługi WebGL na tym urządzeniu');
      const pr = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]]) {
        const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
        gl.attachShader(pr, sh);
      }
      gl.linkProgram(pr); gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      this.u = {}; for (const n of ['uImg', 'uDepth', 'uBg', 'uV', 'uPx', 'uF', 'uZoom', 'uMode']) this.u[n] = gl.getUniformLocation(pr, n);
      this.tex = [0, 1, 2].map((i) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
        for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
        for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
        return t;
      });
      gl.uniform1i(this.u.uImg, 0); gl.uniform1i(this.u.uDepth, 1); gl.uniform1i(this.u.uBg, 2);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    }

    get maxTexture() { return this.gl.getParameter(this.gl.MAX_TEXTURE_SIZE); }

    // image: canvas ze zdjęciem; depth: { data, w, h }
    setImage(image, depth) {
      const gl = this.gl;
      this.image = image; this._small = null;
      gl.activeTexture(gl.TEXTURE0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      this.setDepth(depth);
    }

    // quick = podczas malowania pędzlem: bez przeliczania tła
    setDepth(depth, quick) {
      const gl = this.gl, D = root.DepthOps;
      this.depth = depth;
      const m = quick ? depth : D.cleanEdges(depth);
      gl.activeTexture(gl.TEXTURE1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, m.w, m.h, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, m.data);
      this.px = [1 / m.w, 1 / m.h];
      if (!quick) {
        const s = D.fit(m.w, m.h, 512), sm = D.snapEdges(D.resize(m, s.w, s.h), 1);
        if (!this._small || this._small.width !== s.w) {
          const c = document.createElement('canvas'); c.width = s.w; c.height = s.h;
          const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingQuality = 'high'; x.drawImage(this.image, 0, 0, s.w, s.h);
          this._small = x.getImageData(0, 0, s.w, s.h);
        }
        const bg = D.buildBackground(sm, this._small.data, Math.round(Math.max(s.w, s.h) * 0.07));
        gl.activeTexture(gl.TEXTURE2);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, s.w, s.h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bg);
      }
      this.ready = true;
    }

    resize(w, h) { if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; } }

    render(x = this.view[0], y = this.view[1]) {
      this.view = [x, y];
      if (!this.ready) return;
      const gl = this.gl, { strength, focus } = this.params, iw = this.image.width, ih = this.image.height;
      const amp = strength * 0.11, side = Math.min(iw, ih), ax = amp * side / iw, ay = amp * side / ih;
      gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      gl.uniform2f(this.u.uV, x * ax, y * ay);
      gl.uniform2f(this.u.uPx, this.px[0], this.px[1]);
      gl.uniform1f(this.u.uF, focus);
      gl.uniform1f(this.u.uZoom, 1 / (1 - 2 * Math.max(ax, ay) * Math.max(focus, 1 - focus) * 0.8));
      gl.uniform1i(this.u.uMode, this.mode);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }
  root.Parallax = Parallax;
})(self);
