# -*- coding: utf-8 -*-
"""Phần dùng chung của Student Hub: blueprint, kho dữ liệu, kiểm tra đầu vào."""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from datetime import datetime, timedelta, timezone

from flask import Blueprint, jsonify, request

import db

hub = Blueprint("hub", __name__)
RETENTION_DAYS = int(os.environ.get("HUB_RETENTION_DAYS", "180"))
OFFICES = {"dao-tao": "Phòng Đào tạo", "ctsv": "Phòng Công tác sinh viên", "tai-chinh": "Phòng Kế hoạch – Tài chính",
           "khao-thi": "Phòng Khảo thí", "khoa": "Khoa quản lý sinh viên", "khac": "Nơi khác"}
# Chỉ mục riêng của từng kho, ngoài id và ngày hết hạn. Phần tử thứ hai là tùy chọn của create_index.
_INDEXES = {
    "hub_drl": [([("className", 1), ("createdAt", -1)], {}), ([("term", 1), ("className", 1)], {}), ([("accountId", 1)], {"sparse": True}), ([("studentId", 1)], {})],
    "hub_cv": [([("status", 1), ("createdAt", 1)], {}), ([("code", 1)], {"sparse": True}), ([("accountId", 1)], {"sparse": True})],
    "hub_tickets": [([("status", 1), ("createdAt", 1)], {}), ([("accountId", 1)], {"sparse": True})],
    "hub_accounts": [([("login", 1)], {"unique": True}), ([("role", 1), ("name", 1)], {}), ([("studentId", 1)], {"sparse": True})],
    "hub_sessions": [([("accountId", 1)], {})],
    "hub_students": [([("className", 1)], {}), ([("level", 1)], {})],
    "hub_cases": [([("className", 1), ("updatedAt", -1)], {}), ([("studentId", 1)], {})],
    "hub_notices": [([("createdAt", -1)], {})],
    "hub_audit": [([("createdAt", -1)], {})],
    "hub_rolls": [([("className", 1), ("createdAt", -1)], {})],
    "hub_roll_marks": [([("rollId", 1)], {}), ([("studentId", 1)], {})],
    "hub_roll_tries": [([("key", 1)], {})],
    "hub_events": [([("end", 1)], {}), ([("accountId", 1), ("start", -1)], {})],
    "hub_event_regs": [([("eventId", 1), ("at", 1)], {}), ([("studentId", 1)], {})],
    "hub_surveys": [([("createdAt", -1)], {}), ([("accountId", 1)], {})],
    "hub_survey_answers": [([("surveyId", 1)], {})],
    "hub_survey_done": [([("studentId", 1)], {}), ([("surveyId", 1)], {})],
    "hub_theses": [([("lecturerId", 1), ("updatedAt", -1)], {}), ([("studentId", 1)], {})],
    "hub_slots": [([("accountId", 1), ("at", 1)], {})],
}
VN = timezone(timedelta(hours=7))
_indexed = set()


class HubError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message = message
        self.status = status


@hub.errorhandler(HubError)
def _hub_error(exc):
    return jsonify(error=exc.message), exc.status


@hub.after_request
def _private(response):
    response.headers["Cache-Control"] = "private, no-store"
    response.headers["Referrer-Policy"] = "no-referrer"
    return response


# ---------- tiện ích ----------
def storage_ready() -> bool:
    """Trên máy chủ nhiều tiến trình, kho trong bộ nhớ làm mất dữ liệu nên phải có MongoDB."""
    if db.db_status()["backend"] == "mongodb_atlas":
        return True
    return not any(os.environ.get(k) for k in ("VERCEL", "RENDER", "AWS_LAMBDA_FUNCTION_NAME", "HUB_REQUIRE_DB"))


def _col(name):
    if not storage_ready():
        raise HubError("Máy chủ chưa nối cơ sở dữ liệu nên chưa nhận được yêu cầu này.", 503)
    col = db.get_collection(name)
    if name not in _indexed:
        col.create_index([("id", 1)], unique=True)
        col.create_index([("expiresAt", 1)], expireAfterSeconds=0)
        for keys, options in _INDEXES.get(name, []):
            col.create_index(keys, **options)
        _indexed.add(name)
    return col


def _now():
    return datetime.now(timezone.utc)


def _iso():
    return _now().isoformat(timespec="seconds")


def vn_today() -> str:
    return _now().astimezone(VN).date().isoformat()


def working_days(start_iso, end=None) -> int:
    """Số ngày làm việc đã trôi qua, tính theo giờ Việt Nam và bỏ thứ bảy, chủ nhật."""
    day = datetime.fromisoformat(start_iso).astimezone(VN).date()
    last = (end or _now()).astimezone(VN).date()
    count = 0
    while day < last:
        day += timedelta(days=1)
        count += day.weekday() < 5
    return count


def _digest(token) -> str:
    return hashlib.sha256(str(token).encode()).hexdigest()


def _body(limit=64 * 1024) -> dict:
    if (request.content_length or 0) > limit:
        raise HubError("Nội dung quá dài.", 413)
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        raise HubError("Yêu cầu không hợp lệ.")
    return data


def _text(data, key, label, limit, required=False) -> str:
    raw = data.get(key)
    value = " ".join(raw.split()) if isinstance(raw, str) else ""
    if required and not value:
        raise HubError(f"Thiếu {label}.")
    if len(value) > limit:
        raise HubError(f"{label[:1].upper()}{label[1:]} dài quá {limit} ký tự.")
    return value


def one_of(value, options) -> bool:
    """Giá trị gửi lên có thể là danh sách hoặc nhóm, tra thẳng vào từ điển thì máy chủ báo lỗi."""
    return isinstance(value, str) and value in options


def _new(col, doc, days=None) -> None:
    doc.update(createdAt=_iso(), expiresAt=_now() + timedelta(days=days or RETENTION_DAYS))
    col.insert_one(doc)


def _load(col_name, item_id, *roles):
    """Trả (bản ghi, vai trò). Sai mã và không tồn tại trả lời như nhau."""
    doc = _col(col_name).find_one({"id": str(item_id)}, {"_id": 0})
    given = _digest(request.headers.get("X-Hub-Key", ""))
    if doc:
        if "owner" in roles and doc.get("accountId"):
            # Sinh viên đăng nhập trên máy khác vẫn mở được yêu cầu của chính mình.
            from hub_auth import current
            account = current()
            if account and not account.get("mustChange") and account["id"] == doc["accountId"]:
                return doc, "owner"
        for role in roles:
            if hmac.compare_digest(given, doc.get(role + "Hash") or "-"):
                return doc, role
    raise HubError("Không tìm thấy, hoặc liên kết đã hết hạn.", 404)


def _public(doc) -> dict:
    out = {k: v for k, v in doc.items() if k not in ("_id", "expiresAt", "accountId") and not k.endswith("Hash")}
    if "accountId" in doc:
        out["verified"] = bool(doc["accountId"])
    return out


