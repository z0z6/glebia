#!/usr/bin/env python3
"""Skąd wziął się src/app/model/depth.onnx (nie trzeba uruchamiać): Depth Anything V2 Small → 8 bitów.
Wejście: https://github.com/fabio-sim/Depth-Anything-ONNX/releases/download/v2.0.0/depth_anything_v2_vits.onnx
pip install onnx onnxruntime;  python3 tools/model.py depth_anything_v2_vits.onnx src/app/model/depth.onnx"""
import sys, onnx, onnxruntime as ort
from onnx import inliner
from onnxruntime.quantization import quantize_dynamic, QuantType
onnx.save(inliner.inline_local_functions(onnx.load(sys.argv[1])), '/tmp/inl.onnx')
so = ort.SessionOptions(); so.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_BASIC; so.optimized_model_filepath = '/tmp/basic.onnx'
ort.InferenceSession('/tmp/inl.onnx', so)
quantize_dynamic('/tmp/basic.onnx', sys.argv[2], weight_type=QuantType.QUInt8, op_types_to_quantize=['MatMul', 'Gemm'], extra_options={'MatMulConstBOnly': True})
