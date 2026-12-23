'use strict';
// Model Depth Anything V2 Small (ONNX, 8 bitów) w osobnym wątku – okno się nie zacina, nic nie wychodzi do sieci.
importScripts('vendor/ort/ort.wasm.min.js');
const SIDE = 518, MEAN = [0.485, 0.456, 0.406], STD = [0.229, 0.224, 0.225];
ort.env.wasm.wasmPaths = new URL('vendor/ort/', self.location.href).href;
ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(8, (navigator.hardwareConcurrency || 2) - 1)) : 1;
let session = null;
self.onmessage = async ({ data: { id, rgba } }) => {
  try {
    if (!session) {
      const res = await fetch('model/depth.onnx');
      if (!res.ok) throw new Error('Nie mogę wczytać modelu AI (' + res.status + ')');
      session = await ort.InferenceSession.create(new Uint8Array(await res.arrayBuffer()), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
      self.postMessage({ id, stage: 'run' });
    }
    const n = SIDE * SIDE, x = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (rgba[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    const out = (await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', x, [1, 3, SIDE, SIDE]) }))[session.outputNames[0]];
    const raw = Float32Array.from(out.data);
    self.postMessage({ id, raw, w: SIDE, h: SIDE }, [raw.buffer]);
  } catch (e) { self.postMessage({ id, error: (e && e.message) || String(e) }); }
};
