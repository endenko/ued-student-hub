# -*- coding: utf-8 -*-
"""Tài khoản của sinh viên, giảng viên, chuyên viên và quản trị.

Quyền kiểm tra ở máy chủ theo từng yêu cầu. Mật khẩu băm bằng scrypt; mã phiên là số ngẫu nhiên,
máy chủ chỉ giữ bản băm. Tài khoản do Nhà trường cấp, không có đăng ký tự do.
"""
from __future__ import annotations

import base64
import hashlib
import hmac
import os
import secrets
import threading
from datetime import timedelta

import pymongo
from flask import g, jsonify, request
from flask_limiter.util import get_remote_address

import student_directory
from hub_core import OFFICES, HubError, _body, _col, _digest, _iso, _new, _now, _text, hub, one_of

ROLES = {"student": "Sinh viên", "lecturer": "Giảng viên", "staff": "Chuyên viên", "admin": "Quản trị Nhà trường"}
SESSION_HOURS = {"student": 24 * 30, "lecturer": 12, "staff": 12, "admin": 8}
MIN_PASSWORD = 10
# Bỏ các chữ dễ đọc nhầm (0/O, 1/l) vì mật khẩu tạm thường được chép tay.
_LETTERS = "abcdefghjkmnpqrstuvwxyz23456789"


# Băm mật khẩu tốn CPU. Mỗi tiến trình băm một mật khẩu một lúc và cho tối đa 6 người chờ, để lúc
# nghìn người cùng đăng nhập thì các trang khác vẫn có luồng phục vụ. Người đến sau được báo thử lại ngay.
_hashing = threading.Lock()
_waiting = threading.BoundedSemaphore(6)


def _join_queue() -> None:
    if not _waiting.acquire(blocking=False):
        raise HubError("Nhiều người đang đăng nhập cùng lúc. Đang chờ tới lượt bạn.", 503)


def _scrypt(password: str, salt: bytes, work: int) -> bytes:
    _join_queue()
    try:
        with _hashing:
            return hashlib.scrypt(password.encode(), salt=salt, n=2 ** 14, r=8, p=work, maxmem=2 ** 26)
    finally:
        _waiting.release()


def hash_password(password: str, temporary: bool = False) -> str:
    """Mật khẩu người dùng tự đặt băm theo mức OWASP (N=2^14, r=8, p=5).
    Mật khẩu tạm là chuỗi ngẫu nhiên 12 ký tự nên băm nhẹ hơn vẫn không dò được."""
    work, salt = 1 if temporary else 5, secrets.token_bytes(16)
    return f"{work}${base64.b64encode(salt + _scrypt(password, salt, work)).decode()}"


def check_password(password: str, stored: str) -> bool:
    work, _, data = stored.partition("$")
    raw = base64.b64decode(data)
    return hmac.compare_digest(_scrypt(password, raw[:16], int(work)), raw[16:])


# Tài khoản không tồn tại vẫn tốn thời gian như thật, để không dò được tên đăng nhập.
_NOBODY = hash_password(secrets.token_hex(8))


def class_key(value) -> str:
    return "".join(str(value or "").split()).upper()[:40]


def temp_password() -> str:
    return "-".join("".join(secrets.choice(_LETTERS) for _ in range(4)) for _ in range(3))


def audit(account, action: str, target: str) -> None:
    _new(_col("hub_audit"), {"id": secrets.token_urlsafe(9), "by": account["name"], "login": account["login"],
                             "role": account["role"], "action": action, "target": target[:200]}, days=365)


def public_account(doc) -> dict:
    keys = ("id", "login", "name", "role", "unit", "studentId", "classes", "active", "mustChange", "lastLogin", "createdAt")
    return {k: doc[k] for k in keys if k in doc}


def current():
    """Tài khoản đang gọi, hoặc None. Khóa tài khoản có hiệu lực ngay ở yêu cầu kế tiếp."""
    if "hub_account" not in g:
        g.hub_account = None
        token = request.headers.get("X-Hub-Session", "")
        if token:
            session = _col("hub_sessions").find_one({"id": _digest(token)})
            if session and session["until"] > _iso():
                account = _col("hub_accounts").find_one({"id": session["accountId"]}, {"_id": 0})
                g.hub_account = account if account and account["active"] else None
    return g.hub_account


def require(*roles):
    account = current()
    if not account:
        raise HubError("Bạn cần đăng nhập để dùng phần này.", 401)
    if account.get("mustChange"):
        raise HubError("Hãy đổi mật khẩu tạm trước khi tiếp tục.", 403)
    if roles and account["role"] not in roles:
        raise HubError("Tài khoản của bạn không có quyền này.", 403)
    return account


def _open_session(account) -> str:
    token = secrets.token_urlsafe(32)
    until = _now() + timedelta(hours=SESSION_HOURS[account["role"]])
    _col("hub_sessions").insert_one({"id": _digest(token), "accountId": account["id"],
                                     "until": until.isoformat(timespec="seconds"), "expiresAt": until})
    return token


def create_account(data: dict) -> tuple[dict, str]:
    """Tạo tài khoản, trả kèm mật khẩu tạm. Mật khẩu tạm chỉ hiện đúng lần này."""
    role = data.get("role")
    if not one_of(role, ROLES):
        raise HubError("Chọn vai trò của tài khoản.")
    login = _text(data, "login", "tên đăng nhập", 60, True).lower()
    student_id, known = "", None
    if role == "student":
        student_id = student_directory.student_key(_text(data, "studentId", "mã sinh viên", 20) or login)
        if _col("hub_accounts").find_one({"role": "student", "studentId": student_id}, {"_id": 0, "id": 1}):
            raise HubError(f"Mã sinh viên {student_id} đã có tài khoản.", 409)
        if student_directory.enabled():
            try:
                known = student_directory.lookup(student_id)
            except student_directory.DirectoryDown:
                known = {}
            if known is None:
                raise HubError(f"Hệ thống của Trường không có mã sinh viên {student_id}.")
    # Có API của Trường thì họ tên lấy theo API, cán bộ không phải gõ.
    doc = {"id": secrets.token_urlsafe(9), "login": login,
           "name": (known or {}).get("name") or _text(data, "name", "họ và tên", 80, True), "role": role,
           "active": True, "mustChange": True, "createdAt": _iso()}
    if role == "student":
        doc["studentId"] = student_id
    if role == "lecturer":
        doc["classes"] = _classes(data)
    if role == "staff":
        doc["unit"] = _unit(data)
    password = temp_password()
    doc["password"] = hash_password(password, temporary=True)
    try:
        _col("hub_accounts").insert_one(doc)
    except pymongo.errors.DuplicateKeyError as exc:
        raise HubError(f"Tên đăng nhập {login} đã có.", 409) from exc
    return doc, password


def _classes(data) -> list:
    raw = data.get("classes")
    if not isinstance(raw, list) or len(raw) > 60:
        raise HubError("Danh sách lớp không hợp lệ.")
    return sorted({class_key(c) for c in raw if class_key(c)})


def classes_without_students(classes) -> list:
    """Lớp gõ sai tên thì giảng viên không thấy ai, nên báo lại cho người phân lớp."""
    students = _col("hub_students")
    return [c for c in classes if not students.find_one({"className": c}, {"_id": 0, "id": 1})]


def _unit(data) -> str:
    if not one_of(data.get("unit"), OFFICES):
        raise HubError("Chọn đơn vị của chuyên viên.")
    return data["unit"]


def _first_admin(login: str, password: str) -> None:
    """Tài khoản quản trị đầu tiên lấy từ cấu hình máy chủ, chỉ khi chưa có quản trị nào."""
    want = os.environ.get("HUB_ADMIN_LOGIN", "").strip().lower()
    secret = os.environ.get("HUB_ADMIN_PASSWORD", "")
    if not want or len(secret) < 12 or login != want or not hmac.compare_digest(password.encode(), secret.encode()):
        return
    accounts = _col("hub_accounts")
    if accounts.count_documents({"role": "admin"}):
        return
    try:
        accounts.insert_one({"id": secrets.token_urlsafe(9), "login": want, "name": "Quản trị hệ thống", "role": "admin",
                             "active": True, "mustChange": True, "createdAt": _iso(), "password": hash_password(secret)})
    except pymongo.errors.DuplicateKeyError:
        pass


@hub.post("/api/hub/auth/login")
def auth_login():
    data = _body(4096)
    login = _text(data, "login", "tên đăng nhập", 60, True).lower()
    password = data.get("password")
    if not isinstance(password, str) or not 1 <= len(password) <= 200:
        raise HubError("Nhập mật khẩu.")
    # Hàng chờ đầy thì báo bận trước khi hỏi cơ sở dữ liệu, để lượt thử lại gần như không tốn gì.
    _join_queue()
    _waiting.release()
    _first_admin(login, password)
    accounts = _col("hub_accounts")
    account = accounts.find_one({"login": login}, {"_id": 0})
    good = check_password(password, account["password"] if account else _NOBODY)
    if not account or not good or not account["active"]:
        raise HubError("Tên đăng nhập hoặc mật khẩu không đúng.", 401)
    accounts.update_one({"id": account["id"]}, {"$set": {"lastLogin": _iso()}})
    return jsonify(token=_open_session(account), account=public_account(account))


@hub.get("/api/hub/auth/me")
def auth_me():
    account = current()
    if not account:
        raise HubError("Phiên đăng nhập đã hết hạn.", 401)
    return jsonify(public_account(account))


@hub.post("/api/hub/auth/logout")
def auth_logout():
    _col("hub_sessions").delete_many({"id": _digest(request.headers.get("X-Hub-Session", ""))})
    return jsonify(ok=True)


@hub.post("/api/hub/auth/password")
def auth_password():
    account = current()
    if not account:
        raise HubError("Bạn cần đăng nhập để dùng phần này.", 401)
    data = _body(4096)
    old, new = data.get("old"), data.get("new")
    if not isinstance(old, str) or not check_password(old[:200], account["password"]):
        raise HubError("Mật khẩu hiện tại không đúng.", 403)
    if not isinstance(new, str) or not MIN_PASSWORD <= len(new) <= 200:
        raise HubError(f"Mật khẩu mới cần ít nhất {MIN_PASSWORD} ký tự.")
    if new == old or new.lower() in (account["login"], str(account.get("studentId")).lower()):
        raise HubError("Chọn mật khẩu khác mật khẩu cũ và khác tên đăng nhập.")
    _col("hub_accounts").update_one({"id": account["id"]}, {"$set": {"password": hash_password(new), "mustChange": False}})
    # Đăng xuất mọi máy khác rồi cấp phiên mới cho máy này.
    _col("hub_sessions").delete_many({"accountId": account["id"]})
    return jsonify(token=_open_session(account), account=public_account({**account, "mustChange": False}))


@hub.get("/api/hub/admin/accounts")
def accounts_list():
    require("admin")
    role = request.args.get("role")
    flt = {"role": role} if role in ROLES else {"role": {"$ne": "student"}}
    login = request.args.get("login", "").strip().lower()
    if login:
        flt = {"login": login}
    col = _col("hub_accounts")
    rows = col.find(flt, {"_id": 0}).sort("name", 1).limit(500)
    counts = {r: col.count_documents({"role": r}) for r in ROLES}
    return jsonify(accounts=[public_account(d) for d in rows], counts=counts)


@hub.post("/api/hub/admin/accounts")
def accounts_create():
    """Tạo một hoặc nhiều tài khoản, tối đa 40 mỗi lần vì băm mật khẩu tốn CPU."""
    admin = require("admin")
    items = _body().get("accounts")
    if not isinstance(items, list) or not 1 <= len(items) <= 40 or not all(isinstance(i, dict) for i in items):
        raise HubError("Mỗi lần tạo từ 1 đến 40 tài khoản.")
    made, failed = [], []
    for item in items:
        try:
            doc, password = create_account(item)
            made.append({**public_account(doc), "password": password})
        except HubError as exc:
            if exc.status == 503 and not made:
                raise
            failed.append({"login": str(item.get("login") or "")[:60], "error": exc.message})
    if made:
        audit(admin, "Tạo tài khoản", ", ".join(m["login"] for m in made[:5]) + (f" và {len(made) - 5} tài khoản khác" if len(made) > 5 else ""))
    unknown = classes_without_students(sorted({c for m in made for c in m.get("classes", [])}))
    return jsonify(created=made, failed=failed, unknownClasses=unknown), 201 if made else 400


@hub.post("/api/hub/admin/accounts/<account_id>")
def accounts_update(account_id):
    admin = require("admin")
    col = _col("hub_accounts")
    account = col.find_one({"id": account_id}, {"_id": 0})
    if not account:
        raise HubError("Không tìm thấy tài khoản.", 404)
    data = _body()
    change, password, did = {}, None, []
    if "active" in data:
        if account_id == admin["id"]:
            raise HubError("Bạn không thể tự khóa tài khoản của mình.")
        change["active"] = data["active"] is True
        did.append("Mở lại tài khoản" if change["active"] else "Khóa tài khoản")
    if data.get("name"):
        change["name"] = _text(data, "name", "họ và tên", 80, True)
        did.append("Đổi họ tên")
    if "classes" in data and account["role"] == "lecturer":
        change["classes"] = _classes(data)
        did.append("Phân lớp")
    if "unit" in data and account["role"] == "staff":
        change["unit"] = _unit(data)
        did.append("Đổi đơn vị")
    if data.get("reset") is True:
        password = temp_password()
        change.update(password=hash_password(password, temporary=True), mustChange=True)
        did.append("Cấp lại mật khẩu")
    if not change:
        raise HubError("Không có thay đổi nào.")
    col.update_one({"id": account_id}, {"$set": change})
    if password or change.get("active") is False:
        _col("hub_sessions").delete_many({"accountId": account_id})
    classes = f": {', '.join(change['classes']) or 'không lớp nào'}" if "classes" in change else ""
    audit(admin, ", ".join(did), account["login"] + classes)
    return jsonify(account=public_account({**account, **change}), password=password,
                   unknownClasses=classes_without_students(change.get("classes", [])))


def log_in_limits(app, limiter) -> None:
    """Đếm lần đăng nhập sai theo tên đăng nhập. Không đếm theo IP vì cả trường chung một Wi-Fi."""
    def login_name():
        data = request.get_json(silent=True)
        return str(data.get("login") if isinstance(data, dict) else "")[:60].strip().lower()

    def failed(response):
        return response.status_code == 401
    view = app.view_functions["hub.auth_login"]
    view = limiter.limit("60 per hour", key_func=lambda: "login|" + login_name(), deduct_when=failed)(view)
    view = limiter.limit("10 per 15 minutes", key_func=lambda: f"login|{get_remote_address()}|{login_name()}", deduct_when=failed)(view)
    # Một IP thử nhiều tên với cùng một mật khẩu thì vẫn bị chặn.
    app.view_functions["hub.auth_login"] = limiter.limit("200 per hour", key_func=lambda: "login-ip|" + get_remote_address(), deduct_when=failed)(view)
