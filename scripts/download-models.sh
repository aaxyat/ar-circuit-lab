#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
MODELS_DIR="$ROOT_DIR/public/mediapipe/models"
ORT_DIR="$ROOT_DIR/public/ort"

mkdir -p "$MODELS_DIR" "$ORT_DIR"

echo "Copying onnxruntime-web offline worker & WASM assets..."
cp "$ROOT_DIR/node_modules/onnxruntime-web/dist/ort.all.min.js" \
   "$ROOT_DIR/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs" \
   "$ROOT_DIR/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm" \
   "$ROOT_DIR/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs" \
   "$ROOT_DIR/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm" \
   "$ORT_DIR/"

download() {
  local dest="$1"
  local url="$2"
  echo "Downloading $(basename "$dest")..."
  curl -fL -o "$dest" "$url"
}

download "$MODELS_DIR/face_landmarker.task" \
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task"

download "$MODELS_DIR/pose_landmarker_heavy.task" \
  "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task"

download "$MODELS_DIR/selfie_multiclass_256x256.tflite" \
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite"

if ! download "$MODELS_DIR/w600k_r50.onnx" \
  "https://huggingface.co/karanjakhar/insightface_weights/resolve/main/w600k_r50.onnx"; then
  download "$MODELS_DIR/w600k_r50.onnx" \
    "https://huggingface.co/Aitrepreneur/insightface/resolve/main/models/buffalo_l/w600k_r50.onnx"
fi

echo "All local vision models ready in $MODELS_DIR"
ls -lh "$MODELS_DIR"
