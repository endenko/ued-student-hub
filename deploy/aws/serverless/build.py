# -*- coding: utf-8 -*-
"""Đóng gói Student Hub cho Lambda (hub.zip) và phần tĩnh cho S3 (site.json.gz).

Chạy: python deploy/aws/serverless/build.py <thư mục xuất>
"""
import base64
import gzip
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile
import zipfile

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parents[2]
FOLDERS = ("data", "ocr", "static", "templates")
SKIP = {"__pycache__", "guide"}
# CloudFront chỉ tự nén tệp dưới 10 MB, tệp này lớn hơn nên nén sẵn.
GZIPPED = "scan/ort-wasm-simd-threaded.wasm"

TYPES = {".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".html": "text/html; charset=utf-8", ".json": "application/json", ".webmanifest": "application/manifest+json",
         ".wasm": "application/wasm", ".onnx": "application/octet-stream", ".png": "image/png", ".webp": "image/webp", ".ico": "image/x-icon", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8"}
LONG = "public, max-age=31536000, immutable"
# Trình duyệt luôn hỏi lại, CloudFront giữ một ngày. Mỗi lần đưa bản mới phải xóa đệm CloudFront.
FRESH = "public, max-age=0, s-maxage=86400, must-revalidate"


def files(folder: pathlib.Path):
    return sorted(p for p in folder.rglob("*") if p.is_file() and not SKIP & set(p.relative_to(folder).parts))


def main(out: pathlib.Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        lib = pathlib.Path(tmp)
        subprocess.run([sys.executable, "-m", "pip", "install", "-q", "-r", str(HERE / "requirements.txt"), "-t", str(lib),
                        "--platform", "manylinux2014_x86_64", "--platform", "manylinux_2_28_x86_64",
                        "--python-version", "3.12", "--implementation", "cp", "--only-binary=:all:"], check=True)
        with zipfile.ZipFile(out / "hub.zip", "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
            for p in files(lib):
                if p.relative_to(lib).parts[0] != "bin":
                    z.write(p, p.relative_to(lib).as_posix())
            for p in sorted(ROOT.glob("*.py")):
                if p.name not in ("LocalOCR.py", "gunicorn.conf.py"):
                    z.write(p, p.name)
            z.write(HERE / "handler.py", "handler.py")
            for name in FOLDERS:
                for p in files(ROOT / name):
                    z.write(p, p.relative_to(ROOT).as_posix())
    site = {}
    for folder, prefix in ((ROOT / "static", "static/"), (ROOT / "public" / "scan", "scan/")):
        for p in files(folder):
            key, data = prefix + p.relative_to(folder).as_posix(), p.read_bytes()
            item = {"ContentType": TYPES[p.suffix], "CacheControl": LONG if p.suffix in (".wasm", ".onnx", ".woff2") else FRESH}
            if key == GZIPPED:
                data, item["ContentEncoding"] = gzip.compress(data, 9, mtime=0), "gzip"
            site[key] = {**item, "Body": base64.b64encode(data).decode()}
    (out / "site.json.gz").write_bytes(gzip.compress(json.dumps(site).encode(), 6, mtime=0))
    shutil.copy(HERE / "template.yaml", out)
    for name in ("hub.zip", "site.json.gz"):
        print(name, round((out / name).stat().st_size / 1e6, 1), "MB")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
