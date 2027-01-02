# -*- coding: utf-8 -*-
"""Gom các tệp lớn cho việc quét ảnh trên điện thoại vào public/scan. Chỉ chạy lại khi đổi phiên bản thư viện hay mô hình.

    npm pack @techstark/opencv-js@4.12.0-release.1 onnxruntime-web@1.31.1   # rồi giải nén vào một thư mục
    python scripts/build_scan_assets.py <thư mục có node_modules>
Đổi tệp nào thì tăng số phiên bản SCAN_VERSION trong static/app/scan.js và cỡ tệp trong public/scan/worker.js.
"""
import base64
import json
import os
import shutil
import sys

import onnxruntime

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
OUT = os.path.join(ROOT, "public", "scan")


def main():
    modules = os.path.join(sys.argv[1], "node_modules")
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(modules, "@techstark/opencv-js/dist/opencv.js"), encoding="utf-8") as fh:
        code = fh.read()
    # Bản gốc nhúng 8 MB wasm dạng base64: tách ra để tải nhanh hơn và không tốn thêm RAM khi giải mã.
    start = code.index('wasmBinaryFile="data:') + len('wasmBinaryFile="')
    end = code.index('"', start)
    with open(os.path.join(OUT, "opencv.wasm"), "wb") as fh:
        fh.write(base64.b64decode(code[start:end].split(",", 1)[1]))
    code = code[:start] + "opencv.wasm" + code[end:]
    old = "  if (typeof Module === 'undefined')\n    var Module = {};\n  return cv(Module);"
    assert code.count(old) == 1, "opencv.js đã đổi cách khởi động"
    with open(os.path.join(OUT, "opencv.js"), "w", encoding="utf-8") as fh:
        fh.write(code.replace(old, "  return cv(self.cvOptions || {});"))
    for name in ("ort.wasm.min.js", "ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"):
        shutil.copy(os.path.join(modules, "onnxruntime-web/dist", name), OUT)
    for model, name in (("ch_PP-OCRv5_det_mobile.onnx", "det.onnx"), ("latin_PP-OCRv5_rec_mobile.onnx", "rec.onnx")):
        shutil.copy(os.path.join(ROOT, "models", model), os.path.join(OUT, name))
    letters = onnxruntime.InferenceSession(os.path.join(OUT, "rec.onnx")).get_modelmeta().custom_metadata_map["character"].splitlines()
    with open(os.path.join(OUT, "letters.json"), "w", encoding="utf-8") as fh:
        json.dump(letters, fh, ensure_ascii=False, separators=(",", ":"))
    for name in sorted(os.listdir(OUT)):
        print(f"{os.path.getsize(os.path.join(OUT, name)):>10} {name}")


if __name__ == "__main__":
    main()
