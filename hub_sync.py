"""Bản đồng bộ giữa các máy của sinh viên. Trình duyệt mã hóa trước khi gửi, máy chủ chỉ giữ một khối không đọc được."""
import re

import pymongo
from flask import jsonify, request

from hub_auth import require
from hub_core import HubError, _body, _col, _iso, _now, hub
from datetime import timedelta

MAX_DATA = 1_400_000  # ký tự base64, khoảng 1 MB
KEEP_DAYS = 400
_B64 = re.compile(r"[A-Za-z0-9+/]+={0,2}")


def _mine(account, *fields):
    return _col("hub_sync").find_one({"id": account["id"]}, {"_id": 0, **{f: 1 for f in ("rev", "tag", "size", "updatedAt", *fields)}})


@hub.get("/api/hub/sync")
def sync_get():
    account = require("student")
    doc = _mine(account)
    if not doc:
        return jsonify(rev=0)
    out = {k: doc[k] for k in ("rev", "tag", "size", "updatedAt")}
    if "head" not in request.args and request.args.get("rev") != str(doc["rev"]):
        # Lấy một lần cả số bản và dữ liệu, để không ghép số cũ với dữ liệu mới.
        out = _mine(account, "data") or {"rev": 0}
    return jsonify(out)


@hub.post("/api/hub/sync")
def sync_put():
    """Ghi khi máy gửi đang cầm đúng bản mới nhất. Máy khác vừa ghi thì trả 409 để gộp lại rồi gửi lần nữa."""
    account = require("student")
    body = _body(MAX_DATA + 4096)
    data, rev, tag = body.get("data"), body.get("rev"), body.get("tag")
    if not isinstance(data, str) or not 40 <= len(data) <= MAX_DATA or not _B64.fullmatch(data):
        raise HubError("Dữ liệu đồng bộ không hợp lệ hoặc quá lớn.")
    if type(rev) is not int or not 0 <= rev < 2**31 or not isinstance(tag, str) or not re.fullmatch(r"[0-9a-f]{32}", tag):
        raise HubError("Yêu cầu không hợp lệ.")
    col = _col("hub_sync")
    new = {"rev": rev + 1, "data": data, "tag": tag, "size": len(data), "updatedAt": _iso(), "expiresAt": _now() + timedelta(days=KEEP_DAYS)}
    if rev == 0:
        try:
            col.insert_one({"id": account["id"], **new})
            return jsonify(rev=1), 201
        except pymongo.errors.DuplicateKeyError:
            raise HubError("Tài khoản đã có bản đồng bộ.", 409) from None
    # Mã khác thì không được đè, kể cả khi số bản trùng.
    if not col.update_one({"id": account["id"], "rev": rev, "tag": tag}, {"$set": new}).matched_count:
        raise HubError("Bản trên máy chủ vừa thay đổi.", 409)
    return jsonify(rev=rev + 1)


@hub.delete("/api/hub/sync")
def sync_delete():
    _col("hub_sync").delete_many({"id": require("student")["id"]})
    return jsonify(ok=True)
