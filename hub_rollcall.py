# -*- coding: utf-8 -*-
"""Điểm danh sinh hoạt lớp. Giảng viên chiếu một mã đổi liên tục, sinh viên trong lớp đăng nhập rồi nhập mã."""
from __future__ import annotations

import hashlib
import hmac
import secrets
import time
from datetime import datetime, timedelta

from flask import jsonify, request
from pymongo.errors import DuplicateKeyError

from hub_auth import audit, class_key, require
from hub_core import HubError, _body, _col, _iso, _new, _now, _text, hub
from hub_people import student_row

STEP = 40  # giây mỗi mã. Mã ngay trước vẫn nhận để kịp gõ.
MAX_WRONG = 10
MAX_ROLLS = 200
DAYS = 365
STATES = ("present", "absent", "excused")


def _code(roll, back=0) -> str:
    window = int(time.time() // STEP) - back
    value = hmac.new(roll["secret"].encode(), str(window).encode(), hashlib.sha256).hexdigest()
    return f"{int(value[:12], 16) % 10**6:06d}"


def _open(roll) -> bool:
    return roll["until"] > _iso()


def _mine(account, roll_id) -> dict:
    roll = _col("hub_rolls").find_one({"id": roll_id, "className": {"$in": account.get("classes") or []}}, {"_id": 0})
    if not roll:
        raise HubError("Không tìm thấy buổi điểm danh này.", 404)
    return roll


def _marks(rolls) -> dict:
    out = {r["id"]: {} for r in rolls}
    if out:
        for m in _col("hub_roll_marks").find({"rollId": {"$in": list(out)}}, {"_id": 0}):
            out[m["rollId"]][m["studentId"]] = m
    return out


def _people(roll, marks) -> list:
    """Danh sách lớp lúc mở buổi, thêm bạn vào lớp sau mà đã điểm danh. Chưa có dấu thì là vắng."""
    names = {s["id"]: s["name"] for s in roll["roster"]}
    names.update({k: m["name"] for k, m in marks.items() if k not in names})
    return [{"studentId": k, "name": n, "state": marks[k]["state"] if k in marks else "absent",
             "at": marks[k]["at"] if k in marks else "", "by": marks[k]["by"] if k in marks else ""} for k, n in names.items()]


def _show(roll, marks) -> dict:
    people = _people(roll, marks)
    out = {**{k: roll[k] for k in ("id", "className", "title", "by", "createdAt", "until")}, "open": _open(roll), "total": len(people),
           **{s: sum(p["state"] == s for p in people) for s in STATES}}
    return out


def _detail(roll) -> dict:
    marks = _marks([roll])[roll["id"]]
    out = {**_show(roll, marks), "people": _people(roll, marks)}
    if out["open"]:
        out.update(code=_code(roll), left=STEP - int(time.time() % STEP), step=STEP)
    return out


@hub.get("/api/hub/rolls")
def rolls_list():
    account = require("student", "lecturer")
    if account["role"] == "lecturer":
        rolls = list(_col("hub_rolls").find({"className": {"$in": account.get("classes") or []}}, {"_id": 0}).sort("createdAt", -1).limit(MAX_ROLLS))
        marks = _marks(rolls)
        if request.args.get("full"):
            return jsonify(rolls=[{**_show(r, marks[r["id"]]), "people": _people(r, marks[r["id"]])} for r in rolls])
        return jsonify(rolls=[_show(r, marks[r["id"]]) for r in rolls])
    me = account["studentId"]
    name = class_key(student_row(me).get("className"))
    rolls = list(_col("hub_rolls").find({"className": name}, {"_id": 0}).sort("createdAt", -1).limit(MAX_ROLLS)) if name else []
    marks = {m["rollId"]: m for m in _col("hub_roll_marks").find({"studentId": me}, {"_id": 0})}
    # Buổi mở trước khi bạn vào lớp thì không tính là vắng.
    rolls = [r for r in rolls if r["id"] in marks or _open(r) or any(s["id"] == me for s in r["roster"])]
    return jsonify(className=name, rolls=[{**{k: r[k] for k in ("id", "title", "by", "createdAt", "until")}, "open": _open(r),
                                           "state": marks[r["id"]]["state"] if r["id"] in marks else ("" if _open(r) else "absent")} for r in rolls])


@hub.post("/api/hub/rolls")
def rolls_create():
    account = require("lecturer")
    data = _body()
    name = class_key(data.get("className"))
    if name not in (account.get("classes") or []):
        raise HubError("Bạn không phụ trách lớp này.", 403)
    minutes = data.get("minutes")
    if minutes not in (5, 10, 15, 30):
        raise HubError("Chọn thời gian mở điểm danh.")
    title = _text(data, "title", "tên buổi", 100) or "Sinh hoạt lớp"
    if any(_open(r) for r in _col("hub_rolls").find({"className": name}, {"_id": 0, "until": 1})):
        raise HubError("Lớp này đang có một buổi mở. Đóng buổi đó trước.", 409)
    roster = [{"id": s["id"], "name": s["name"]} for s in _col("hub_students").find({"className": name}, {"_id": 0, "id": 1, "name": 1}).limit(500)]
    if not roster:
        raise HubError("Nhà trường chưa nhập danh sách sinh viên của lớp này.", 409)
    roll = {"id": secrets.token_urlsafe(9), "accountId": account["id"], "by": account["name"], "className": name, "title": title,
            "secret": secrets.token_hex(16), "until": (_now() + timedelta(minutes=minutes)).isoformat(timespec="seconds"), "roster": roster}
    _new(_col("hub_rolls"), roll, days=DAYS)
    audit(account, "mở điểm danh", f"{name}: {title}")
    return jsonify(_detail(roll)), 201


@hub.get("/api/hub/rolls/<roll_id>")
def rolls_show(roll_id):
    return jsonify(_detail(_mine(require("lecturer"), roll_id)))


@hub.post("/api/hub/rolls/<roll_id>")
def rolls_change(roll_id):
    """Đóng, mở thêm phút, hoặc ghi tay cho một sinh viên."""
    account = require("lecturer")
    roll = _mine(account, roll_id)
    data = _body()
    if data.get("close") is True or data.get("minutes") in (5, 10):
        until = _iso() if data.get("close") is True else (max(_now(), datetime.fromisoformat(roll["until"])) + timedelta(minutes=data["minutes"])).isoformat(timespec="seconds")
        _col("hub_rolls").update_one({"id": roll_id}, {"$set": {"until": until}})
        return jsonify(_detail({**roll, "until": until}))
    state, sid = data.get("state"), str(data.get("studentId") or "")
    marks = _marks([roll])[roll_id]
    person = next((p for p in _people(roll, marks) if p["studentId"] == sid), None)
    if state not in STATES or not person:
        raise HubError("Chọn sinh viên và trạng thái.")
    _col("hub_roll_marks").update_one({"id": f"{roll_id}:{sid}"}, {"$set": {
        "rollId": roll_id, "studentId": sid, "name": person["name"], "state": state, "at": _iso(), "by": account["name"], "expiresAt": roll["expiresAt"]}}, upsert=True)
    return jsonify(_detail(roll))


@hub.delete("/api/hub/rolls/<roll_id>")
def rolls_delete(roll_id):
    account = require("lecturer")
    roll = _mine(account, roll_id)
    _col("hub_rolls").delete_many({"id": roll_id})
    _col("hub_roll_marks").delete_many({"rollId": roll_id})
    audit(account, "xóa điểm danh", f"{roll['className']}: {roll['title']}")
    return jsonify(ok=True)


@hub.post("/api/hub/rolls/checkin")
def rolls_checkin():
    account = require("student")
    given = "".join(c for c in str(_body().get("code") or "") if c.isdigit())
    me = account["studentId"]
    row = student_row(me)
    name = class_key(row.get("className"))
    roll = next((r for r in _col("hub_rolls").find({"className": name}, {"_id": 0}).sort("createdAt", -1).limit(MAX_ROLLS) if _open(r)), None) if name else None
    if not roll:
        raise HubError("Lớp bạn chưa mở điểm danh, hoặc buổi này đã đóng.", 404)
    done = {"title": roll["title"], "className": name}
    key = f"{roll['id']}:{me}"
    have = _col("hub_roll_marks").find_one({"id": key}, {"_id": 0})
    if have:
        return _again(have, done)
    if _col("hub_roll_tries").count_documents({"key": key}) >= MAX_WRONG:
        raise HubError("Bạn nhập sai quá nhiều lần. Nhờ giảng viên ghi có mặt giúp.", 429)
    if not any(hmac.compare_digest(given, _code(roll, back)) for back in (0, 1)):
        _col("hub_roll_tries").insert_one({"id": secrets.token_urlsafe(9), "key": key, "expiresAt": _now() + timedelta(days=1)})
        raise HubError("Mã không đúng hoặc đã đổi. Nhìn lại mã đang chiếu.")
    try:
        _col("hub_roll_marks").insert_one({"id": key, "rollId": roll["id"], "studentId": me, "name": row.get("name") or account["name"], "state": "present",
                                           "at": _iso(), "by": "", "expiresAt": roll["expiresAt"]})
    except DuplicateKeyError:  # bấm hai lần, hoặc giảng viên vừa ghi tay
        return _again(_col("hub_roll_marks").find_one({"id": key}, {"_id": 0}), done)
    return jsonify(**done, state="present"), 201


def _again(mark, done):
    if mark["state"] == "present":
        return jsonify(**done, state="present", already=True)
    raise HubError(f"Giảng viên đã ghi bạn {'vắng có phép' if mark['state'] == 'excused' else 'vắng'} ở buổi này. Hỏi lại giảng viên nếu chưa đúng.", 409)
