# -*- coding: utf-8 -*-
"""Đề tài khóa luận gửi tới thầy cô: danh bạ giảng viên, gửi đề tài, thầy cô nhận, góp ý hoặc từ chối.

Người hướng dẫn có thể không phải giảng viên phụ trách lớp nên tách khỏi hub_cases. Chỉ sinh viên gửi và giảng viên được gửi đọc được.
"""
from __future__ import annotations

import re
import secrets

from flask import jsonify
from pymongo.errors import DuplicateKeyError

from hub_auth import require
from hub_core import HubError, _body, _col, _iso, _new, _text, hub, one_of
from hub_people import student_row

KINDS = {"kltn": "khóa luận tốt nghiệp", "nckh": "nghiên cứu khoa học", "tieuluan": "tiểu luận"}
OPEN = ("sent", "changes", "accepted")
# Giảng viên đổi từ trạng thái nào sang trạng thái nào. Chốt xong thì không mở lại, sinh viên gửi lượt mới.
MOVES = {"sent": ("accepted", "changes", "declined"), "changes": ("accepted", "declined"), "accepted": ("done", "declined")}
MAX_OPEN, MAX_MESSAGES, LIST, DAYS = 8, 200, 300, 1095
PROFILE = ("email", "phone", "unit", "degree", "office", "topics", "open", "max", "note")
EMAIL = re.compile(r"[^@\s,;<>\"']+@[^@\s,;<>\"']+\.[A-Za-z]{2,}")


def _long(data, key, label, limit, least=0) -> str:
    """Như _text nhưng giữ xuống dòng."""
    raw = data.get(key)
    value = raw.strip() if isinstance(raw, str) else ""
    if len(value) < least:
        raise HubError(f"{label} cần ít nhất {least} ký tự." if value else f"Thiếu {label[:1].lower()}{label[1:]}.")
    if len(value) > limit:
        raise HubError(f"{label} dài quá {limit} ký tự.")
    return value


def _link(data) -> str:
    link = _text(data, "link", "liên kết", 500)
    if link and not re.fullmatch(r"https?://[^\s\"'<>]+", link):
        raise HubError("Liên kết phải bắt đầu bằng http:// hoặc https://")
    return link


# ---------- danh bạ ----------
def _card(account, profile, taken) -> dict:
    p = profile or {}
    most = p.get("max") or 0
    return {"id": account["id"], "name": account["name"], "email": p.get("email", ""), "phone": p.get("phone", ""), "unit": p.get("unit", ""),
            "degree": p.get("degree", ""), "office": p.get("office", ""), "topics": p.get("topics", []), "note": p.get("note", ""),
            "max": most, "taken": taken, "accepting": p.get("open", True) and not (most and taken >= most), "filled": bool(p)}


def _taken(ids) -> dict:
    out = {}
    for t in _col("hub_theses").find({"lecturerId": {"$in": ids}, "status": "accepted"}, {"_id": 0, "lecturerId": 1}):
        out[t["lecturerId"]] = out.get(t["lecturerId"], 0) + 1
    return out


@hub.get("/api/hub/mentors")
def mentors_list():
    """Chỉ người đã đăng nhập xem được email và số điện thoại."""
    require()
    rows = list(_col("hub_accounts").find({"role": "lecturer", "active": True}, {"_id": 0, "id": 1, "name": 1}).sort("name", 1).limit(1000))
    ids = [r["id"] for r in rows]
    profiles = {p["id"]: p for p in _col("hub_mentors").find({"id": {"$in": ids}}, {"_id": 0})}
    taken = _taken(ids)
    return jsonify(mentors=[_card(r, profiles.get(r["id"]), taken.get(r["id"], 0)) for r in rows])


@hub.get("/api/hub/mentors/me")
def mentor_me():
    account = require("lecturer")
    return jsonify(mentor=_card(account, _col("hub_mentors").find_one({"id": account["id"]}, {"_id": 0}), _taken([account["id"]]).get(account["id"], 0)))


@hub.post("/api/hub/mentors/me")
def mentor_save():
    account, data = require("lecturer"), _body()
    email = _text(data, "email", "email", 120)
    if email and not EMAIL.fullmatch(email):
        raise HubError("Email chưa đúng.")
    phone = _text(data, "phone", "số điện thoại", 20)
    if phone and not (re.fullmatch(r"\+?[\d .\-()]+", phone) and 8 <= sum(c.isdigit() for c in phone) <= 15):
        raise HubError("Số điện thoại chưa đúng.")
    topics = data.get("topics") or []
    if not isinstance(topics, list) or len(topics) > 12 or not all(isinstance(t, str) for t in topics):
        raise HubError("Ghi tối đa 12 hướng nghiên cứu.")
    topics = [t for t in dict.fromkeys(" ".join(t.split()) for t in topics) if t]
    if any(len(t) > 80 for t in topics):
        raise HubError("Mỗi hướng nghiên cứu dài tối đa 80 ký tự.")
    most = data.get("max") or 0
    if isinstance(most, bool) or not isinstance(most, int) or not 0 <= most <= 50:
        raise HubError("Số đề tài nhận từ 0 đến 50.")
    row = {"email": email, "phone": phone, "unit": _text(data, "unit", "khoa", 80), "degree": _text(data, "degree", "học vị", 20),
           "office": _text(data, "office", "nơi làm việc", 120), "topics": topics, "open": data.get("open") is not False, "max": most,
           "note": _text(data, "note", "lời nhắn", 500), "updatedAt": _iso()}
    _col("hub_mentors").update_one({"id": account["id"]}, {"$set": row}, upsert=True)
    return mentor_me()


# ---------- đề tài ----------
def _show(t) -> dict:
    return {k: v for k, v in t.items() if k not in ("_id", "expiresAt", "lock")}


def _mine(account) -> dict:
    return {"studentId": account["studentId"]} if account["role"] == "student" else {"lecturerId": account["id"]}


def _find(account, thesis_id) -> dict:
    t = _col("hub_theses").find_one({"id": str(thesis_id), **_mine(account)}, {"_id": 0})
    if not t:
        raise HubError("Không tìm thấy đề tài này.", 404)
    return t


def _say(account, what, text, link="") -> dict:
    return {"by": account["name"], "role": account["role"], "what": what, "text": text, "link": link, "at": _iso()}


@hub.get("/api/hub/theses")
def theses_list():
    account = require("student", "lecturer")
    rows = _col("hub_theses").find(_mine(account), {"_id": 0}).sort("updatedAt", -1).limit(LIST)
    return jsonify(theses=[_show(t) for t in rows])


def _hold(lock, thesis_id) -> None:
    """Bấm gửi hai lần hoặc gửi từ hai máy cùng lúc thì chỉ một lượt vào được."""
    locks = _col("hub_thesis_locks")
    try:
        _new(locks, {"id": lock, "thesisId": thesis_id}, days=DAYS)
        return
    except DuplicateKeyError:
        held = locks.find_one({"id": lock}) or {}
    old = _col("hub_theses").find_one({"id": held.get("thesisId")}, {"_id": 0, "status": 1, "lecturer": 1})
    # Khóa vừa đặt mà đề tài chưa kịp ghi thì cũng coi là đang gửi.
    if old and old["status"] not in OPEN or not old and held.get("createdAt", "") < _iso()[:16]:
        if locks.update_one({"id": lock, "thesisId": held.get("thesisId")}, {"$set": {"thesisId": thesis_id, "createdAt": _iso()}}).matched_count:
            return
    raise HubError(f"Đề tài này đang gửi {old['lecturer']}. Rút lại trước khi gửi thầy cô khác." if old else "Đề tài này đang được gửi.", 409)


@hub.post("/api/hub/theses")
def theses_create():
    account, data = require("student"), _body()
    if not one_of(data.get("kind"), KINDS):
        raise HubError("Chọn loại đề tài.")
    lecturer = _col("hub_accounts").find_one({"id": str(data.get("lecturerId")), "role": "lecturer", "active": True}, {"_id": 0})
    if not lecturer:
        raise HubError("Không tìm thấy giảng viên này.", 404)
    title = _text(data, "title", "tên đề tài", 300, True)
    text = _long(data, "text", "Nội dung gửi thầy cô", 5000, 20)
    ref, link, due = _text(data, "ref", "mã đề tài", 60), _link(data), _text(data, "due", "hạn nộp", 10)
    if due and not re.fullmatch(r"\d{4}-\d\d-\d\d", due):
        raise HubError("Hạn nộp chưa đúng.")
    card = _card(lecturer, _col("hub_mentors").find_one({"id": lecturer["id"]}, {"_id": 0}), _taken([lecturer["id"]]).get(lecturer["id"], 0))
    if not card["accepting"]:
        raise HubError(f"{lecturer['name']} đã nhận đủ đề tài hoặc đang tạm ngừng nhận.", 409)
    col = _col("hub_theses")
    if col.count_documents({"studentId": account["studentId"], "status": {"$in": list(OPEN)}}) >= MAX_OPEN:
        raise HubError(f"Bạn đang có {MAX_OPEN} đề tài chưa xong. Rút bớt trước khi gửi thêm.", 409)
    row = student_row(account["studentId"])
    thesis_id = secrets.token_urlsafe(9)
    lock = f"{account['studentId']}:{'kltn' if data['kind'] == 'kltn' else ref or thesis_id}"
    _hold(lock, thesis_id)
    doc = {"id": thesis_id, "ref": ref, "lock": lock, "studentId": account["studentId"], "studentName": account["name"], "className": row.get("className") or "",
           "faculty": row.get("faculty") or "", "lecturerId": lecturer["id"], "lecturer": lecturer["name"], "kind": data["kind"], "title": title, "due": due,
           "status": "sent", "progress": 0, "updatedAt": _iso(), "messages": [_say(account, "sent", text, link)]}
    _new(col, doc, days=DAYS)
    return jsonify(_show(doc)), 201


@hub.post("/api/hub/theses/<thesis_id>")
def theses_update(thesis_id):
    account, data = require("student", "lecturer"), _body()
    t = _find(account, thesis_id)
    if t["status"] not in OPEN:
        raise HubError("Đề tài này đã kết thúc. Sinh viên gửi lượt mới nếu cần.", 409)
    if len(t["messages"]) >= MAX_MESSAGES:
        raise HubError("Trao đổi đã quá dài. Hai bên trao đổi tiếp qua email.", 409)
    change = {"updatedAt": _iso()}
    if account["role"] == "student":
        if data.get("withdraw") is True:
            working = _col("hub_accounts").find_one({"id": t["lecturerId"], "active": True}, {"_id": 0, "id": 1})
            if t["status"] == "accepted" and working:
                raise HubError("Thầy cô đã nhận hướng dẫn. Hãy trao đổi với thầy cô trước khi dừng.", 409)
            change["status"], said = "withdrawn", _say(account, "withdrawn", _long(data, "text", "Lời nhắn", 3000))
        elif "title" in data:
            if t["status"] == "accepted":
                raise HubError("Đề tài đã được nhận. Muốn đổi tên thì nhắn thầy cô.", 409)
            change.update(title=_text(data, "title", "tên đề tài", 300, True), status="sent")
            said = _say(account, "resent", _long(data, "text", "Nội dung gửi thầy cô", 5000, 20), _link(data))
        else:
            said = _say(account, "said", _long(data, "text", "Nội dung", 3000, 2), _link(data))
            if "progress" in data:
                p = data["progress"]
                if t["status"] != "accepted" or isinstance(p, bool) or not isinstance(p, int) or not 0 <= p <= 100:
                    raise HubError("Tiến độ là số từ 0 đến 100, báo sau khi thầy cô đã nhận.")
                change["progress"] = said["progress"] = p
                said["what"] = "progress"
    else:
        to = data.get("status")
        if to is None:
            said = _say(account, "said", _long(data, "text", "Nội dung", 3000, 2), _link(data))
        elif one_of(to, MOVES[t["status"]]):
            # Góp ý hay từ chối mà không nói lý do thì sinh viên không biết phải làm gì.
            said = _say(account, to, _long(data, "text", "Lời nhắn cho sinh viên", 3000, 2 if to in ("changes", "declined") else 0), _link(data))
            change["status"] = to
        else:
            raise HubError("Không đổi được sang tình trạng này. Tải lại trang để xem bản mới nhất.", 409)
    col = _col("hub_theses")
    if not col.update_one({"id": t["id"], "status": t["status"]}, {"$set": change, "$push": {"messages": said}}).matched_count:
        raise HubError("Đề tài vừa được cập nhật ở nơi khác. Tải lại rồi thử lại.", 409)
    if change.get("status", "sent") not in OPEN:
        _col("hub_thesis_locks").delete_many({"id": t["lock"], "thesisId": t["id"]})
    return jsonify(_show(col.find_one({"id": t["id"]}, {"_id": 0})))


# ---------- hộp thông báo ----------
SAID = {"accepted": "nhận hướng dẫn đề tài của bạn", "changes": "góp ý đề tài, chờ bạn sửa", "declined": "chưa nhận đề tài của bạn", "done": "xác nhận đề tài đã hoàn thành"}
ASKED = {"sent": "gửi đề tài cho thầy cô", "resent": "gửi lại đề tài đã sửa", "progress": "báo tiến độ đề tài", "withdrawn": "rút đề tài"}


def news(account, since) -> list:
    """(mã, lúc, tiêu đề, nội dung). Không kèm tên đề tài hay lời nhắn vì hiện trên màn hình khóa."""
    student, out = account["role"] == "student", []
    for t in _col("hub_theses").find({**_mine(account), "updatedAt": {"$gte": since}}, {"_id": 0}).sort("updatedAt", -1).limit(40):
        said = [m for m in t["messages"] if (m["role"] == "student") != student]
        for m in said[-3:]:
            what = (SAID if student else ASKED).get(m["what"], "nhắn về đề tài")
            body = "Mở app để đọc và trả lời." if student else f"{KINDS[t['kind']].capitalize()}{', lớp ' + t['className'] if t['className'] else ''}."
            out.append((t["id"], m["at"], f"{m['by']} {what}", body))
    return out
