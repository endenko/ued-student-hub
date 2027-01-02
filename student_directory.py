# -*- coding: utf-8 -*-
"""Tra sinh viên theo mã. Đây là chỗ duy nhất cần sửa khi nối API mã sinh viên của Trường.

Chưa có API thì dùng dữ liệu Nhà trường đã nhập từ tệp QLHT (hub_students). Khi có API, đặt ở máy chủ:

    STUDENT_API_URL     https://may-chu-cua-truong/sinh-vien/{id}
    STUDENT_API_KEY     khóa truy cập, gửi trong tiêu đề Authorization: Bearer
    STUDENT_API_HEADER  tên tiêu đề khác, khi đó gửi nguyên khóa, ví dụ X-Api-Key
    STUDENT_API_FIELDS  bảng tên trường, ví dụ {"name": "data.ho_ten", "className": "data.lop"}

API lỗi hoặc chậm thì hệ thống dùng tiếp dữ liệu đã nhập, không chặn sinh viên.
"""
from __future__ import annotations

import json
import logging
import os
import re
import threading
import time
import urllib.error
import urllib.request
from urllib.parse import quote, urlsplit

log = logging.getLogger("student_directory")
FIELDS = ("name", "className", "faculty", "cohort")
KEEP_SECONDS = 600
_cache: dict = {}
_lock = threading.Lock()


class DirectoryDown(Exception):
    """API có cấu hình nhưng không trả lời được lúc này."""


def student_key(value) -> str:
    """Một mã chỉ có một cách viết, để '3124 a01' và '3124A01' không thành hai sinh viên."""
    return "".join(str(value or "").split()).upper()[:20]


def enabled() -> bool:
    return bool(os.environ.get("STUDENT_API_URL"))


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_args, **_kwargs):
        return None  # Khóa truy cập không được đi theo sang máy khác.


def _pick(data, path):
    for part in path.split("."):
        data = data.get(part) if isinstance(data, dict) else None
    return " ".join(str(data).split())[:80] if isinstance(data, (str, int)) and not isinstance(data, bool) else ""


def lookup(student_id) -> dict | None:
    """Hồ sơ từ API, None khi API nói không có mã này. Gọi khi enabled() là True."""
    sid = student_key(student_id)
    if not re.fullmatch(r"[A-Z0-9._-]{3,20}", sid):
        return None
    with _lock:
        kept = _cache.get(sid)
    if kept and kept[0] > time.monotonic():
        return kept[1]
    found = _fetch(sid)
    with _lock:
        if len(_cache) > 5000:
            _cache.clear()
        _cache[sid] = (time.monotonic() + KEEP_SECONDS, found)
    return found


def _fetch(sid) -> dict | None:
    url = os.environ["STUDENT_API_URL"].replace("{id}", quote(sid, safe=""))
    parts = urlsplit(url)
    if parts.scheme != "https" and parts.hostname not in ("localhost", "127.0.0.1"):
        log.error("STUDENT_API_URL must use https")
        raise DirectoryDown
    headers = {"Accept": "application/json", "User-Agent": "student-hub"}
    key, header = os.environ.get("STUDENT_API_KEY", ""), os.environ.get("STUDENT_API_HEADER", "")
    if key:
        headers[header or "Authorization"] = key if header else f"Bearer {key}"
    try:
        with urllib.request.build_opener(_NoRedirect).open(urllib.request.Request(url, headers=headers), timeout=5) as res:
            data = json.loads(res.read(256 * 1024))
        names = {k: k for k in FIELDS} | json.loads(os.environ.get("STUDENT_API_FIELDS") or "{}")
    except urllib.error.HTTPError as exc:
        if exc.code == 404:
            return None
        log.error("student API failed: HTTP %s", exc.code)
        raise DirectoryDown from None
    except (OSError, ValueError) as exc:
        log.error("student API failed: %s", type(exc).__name__)
        raise DirectoryDown from None
    out = {k: _pick(data, str(names[k])) for k in FIELDS}
    return {"id": sid, **out} if out["name"] else None
