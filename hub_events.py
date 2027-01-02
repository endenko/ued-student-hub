# -*- coding: utf-8 -*-
"""Hoạt động và sự kiện: đơn vị đăng, sinh viên đăng ký, điểm danh bằng mã, kết quả dùng cho hồ sơ năng lực và phiếu rèn luyện.

Giờ của hoạt động lưu theo giờ Việt Nam, dạng 2027-01-15T08:00. Chỗ và danh sách chờ không lưu riêng mà tính từ thứ tự
đăng ký, nên hai người bấm cùng lúc không thể cùng lấy chỗ cuối.
"""
from __future__ import annotations

import hmac
import re
import secrets
import time
from datetime import datetime, timedelta

from flask import jsonify, request
from pymongo.errors import DuplicateKeyError

from hub_auth import audit, class_key, current, require
from hub_core import OFFICES, VN, HubError, _body, _col, _iso, _new, _now, _text, hub
from hub_people import student_row
from hub_rollcall import MAX_WRONG, STEP, _code

TYPES = {"academic", "club", "volunteer", "culture", "civic", "community", "leader", "teaching"}
TERM = re.compile(r"Học kỳ (1|2|hè), \d{4}-\d{4}")
DAYS = 1500  # hơn bốn năm, để sinh viên dùng được khi làm hồ sơ lúc ra trường
CHECKIN = (10, 20, 30, 60, 120)
LIST = 200
PUBLIC = ("id", "title", "type", "org", "place", "start", "end", "deadline", "capacity", "text", "classes", "faculty", "term", "by", "status", "reason", "createdAt")


def vn_now() -> str:
    return _now().astimezone(VN).strftime("%Y-%m-%dT%H:%M")


# ---------- quyền ----------
def _organiser() -> dict:
    account = require("admin", "staff", "lecturer")
    if account["role"] == "staff" and account.get("unit") not in ("ctsv", "khoa"):
        raise HubError("Phòng Công tác sinh viên, Khoa và giảng viên đăng hoạt động.", 403)
    return account


def _sees_all(account) -> bool:
    return account["role"] == "admin" or account.get("unit") == "ctsv"


def _managed(account, event_id) -> dict:
    ev = _col("hub_events").find_one({"id": str(event_id), **({} if _sees_all(account) else {"accountId": account["id"]})}, {"_id": 0})
    if not ev:
        raise HubError("Không tìm thấy hoạt động này.", 404)
    return ev


def _invited(ev, row) -> bool:
    """Hoạt động mở cho toàn trường, một khoa, hoặc vài lớp."""
    if ev["classes"]:
        return class_key(row.get("className")) in ev["classes"]
    return not ev["faculty"] or ev["faculty"].casefold() == " ".join(str(row.get("faculty") or "").split()).casefold()


# ---------- chỗ và danh sách chờ ----------
def _regs(ids) -> dict:
    out = {i: [] for i in ids}
    if out:
        for r in _col("hub_event_regs").find({"eventId": {"$in": list(out)}}, {"_id": 0}).sort("at", 1):
            out[r["eventId"]].append(r)
    return out


def _seats(ev, regs) -> tuple[list, list]:
    """(có chỗ, đang chờ), theo thứ tự đăng ký. Người đến thẳng không chiếm chỗ của ai."""
    booked = [r for r in regs if not r.get("walkIn")]
    return (booked[:ev["capacity"]], booked[ev["capacity"]:]) if ev["capacity"] else (booked, [])


def _promote(ev) -> None:
    """Có chỗ trống thì người chờ lên thay, ghi lại giờ để báo cho họ đúng một lần."""
    for r in _seats(ev, _regs([ev["id"]])[ev["id"]])[0]:
        if r.get("waited") and not r.get("promotedAt"):
            _col("hub_event_regs").update_one({"id": r["id"]}, {"$set": {"promotedAt": _iso()}})


def _checking(ev) -> bool:
    return ev["status"] == "open" and (ev.get("checkUntil") or "") > _iso()


def _can_join(ev) -> bool:
    return ev["status"] == "open" and vn_now() < min(ev["deadline"] or ev["start"], ev["start"])


def _brief(ev, regs) -> dict:
    seated, waiting = _seats(ev, regs)
    return {**{k: ev.get(k) for k in PUBLIC}, "joined": len(seated), "waiting": len(waiting), "checking": _checking(ev),
            "canJoin": _can_join(ev), "over": vn_now() > ev["end"], "changedAt": ev.get("changedAt", "")}


def _mine(ev, regs, sid) -> dict | None:
    me = next((r for r in regs if r["studentId"] == sid), None)
    if not me:
        return None
    queue = _seats(ev, regs)[1]
    state = "present" if me["state"] == "present" else "waiting" if me in queue else "joined"
    return {"state": state, "place": queue.index(me) + 1 if me in queue else 0, "at": me["at"], "markAt": me.get("markAt", "")}


def _detail(ev) -> dict:
    regs = _regs([ev["id"]])[ev["id"]]
    queue = {r["studentId"] for r in _seats(ev, regs)[1]}
    people = [{**{k: r.get(k, "") for k in ("studentId", "name", "className", "at", "state", "markAt", "by")},
               "walkIn": bool(r.get("walkIn")), "waiting": r["studentId"] in queue} for r in regs]
    out = {**_brief(ev, regs), "present": sum(r["state"] == "present" for r in regs), "people": people}
    if _checking(ev):
        out.update(code=_code(ev), left=STEP - int(time.time() % STEP), step=STEP, until=ev["checkUntil"])
    return out


# ---------- sinh viên ----------
def _me() -> tuple[str, dict, dict]:
    account = require("student")
    sid = account["studentId"]
    return sid, student_row(sid), account


def _for_student(event_id, row, sid) -> dict:
    ev = _col("hub_events").find_one({"id": str(event_id)}, {"_id": 0})
    if not ev or not (_invited(ev, row) or _col("hub_event_regs").find_one({"id": f"{event_id}:{sid}"}, {"_id": 0, "id": 1})):
        raise HubError("Không tìm thấy hoạt động này, hoặc hoạt động không mở cho lớp bạn.", 404)
    return ev


@hub.get("/api/hub/events")
def events_list():
    """Chưa đăng nhập vẫn xem được hoạt động mở cho toàn trường."""
    account = current()
    sid = account["studentId"] if account and account["role"] == "student" and not account.get("mustChange") else ""
    row = student_row(sid) if sid else {}
    events = list(_col("hub_events").find({"end": {"$gte": vn_now()}}, {"_id": 0}).sort("start", 1).limit(LIST))
    own = [r["eventId"] for r in _col("hub_event_regs").find({"studentId": sid}, {"_id": 0, "eventId": 1})] if sid else []
    rest = set(own) - {e["id"] for e in events}
    if rest:
        events += list(_col("hub_events").find({"id": {"$in": list(rest)}}, {"_id": 0}))
    events = [e for e in events if e["id"] in own or (e["status"] == "open" and _invited(e, row))]
    regs = _regs([e["id"] for e in events])
    return jsonify(signed=bool(sid), events=[{**_brief(e, regs[e["id"]]), "mine": _mine(e, regs[e["id"]], sid) if sid else None} for e in events])


def _answer(ev, sid, status=200):
    regs = _regs([ev["id"]])[ev["id"]]
    return jsonify({**_brief(ev, regs), "mine": _mine(ev, regs, sid)}), status


@hub.post("/api/hub/events/<event_id>/register")
def events_register(event_id):
    sid, row, account = _me()
    ev = _for_student(event_id, row, sid)
    if not _can_join(ev):
        raise HubError("Hoạt động này đã hủy." if ev["status"] != "open" else "Đã hết hạn đăng ký.", 409)
    try:
        _col("hub_event_regs").insert_one(_reg(ev, sid, row.get("name") or account["name"], row.get("className")))
    except DuplicateKeyError:
        return _answer(ev, sid)
    if _mine(ev, _regs([event_id])[event_id], sid)["state"] == "waiting":
        _col("hub_event_regs").update_one({"id": f"{event_id}:{sid}"}, {"$set": {"waited": True}})
        _promote(ev)  # vừa có người rút ngay trước đó
    return _answer(ev, sid, 201)


@hub.delete("/api/hub/events/<event_id>/register")
def events_leave(event_id):
    sid, row, _account = _me()
    ev = _for_student(event_id, row, sid)
    mark = _col("hub_event_regs").find_one({"id": f"{event_id}:{sid}"}, {"_id": 0})
    if mark and (mark["state"] == "present" or (ev["status"] == "open" and vn_now() >= ev["start"])):
        raise HubError("Hoạt động đã bắt đầu nên không hủy đăng ký được nữa.", 409)
    _col("hub_event_regs").delete_many({"id": f"{event_id}:{sid}"})
    _promote(ev)
    return _answer(ev, sid)


@hub.post("/api/hub/events/<event_id>/checkin")
def events_checkin(event_id):
    sid, row, account = _me()
    ev = _for_student(event_id, row, sid)
    key = f"{event_id}:{sid}"
    have = _col("hub_event_regs").find_one({"id": key}, {"_id": 0})
    if have and have["state"] == "present":
        return _answer(ev, sid)
    if not _checking(ev):
        raise HubError("Ban tổ chức chưa mở điểm danh, hoặc đã đóng.", 409)
    if _col("hub_roll_tries").count_documents({"key": key}) >= MAX_WRONG:
        raise HubError("Bạn nhập sai quá nhiều lần. Nhờ ban tổ chức ghi có mặt giúp.", 429)
    given = "".join(c for c in str(_body().get("code") or "") if c.isdigit())
    if not any(hmac.compare_digest(given, _code(ev, back)) for back in (0, 1)):
        _col("hub_roll_tries").insert_one({"id": secrets.token_urlsafe(9), "key": key, "expiresAt": _now() + timedelta(days=1)})
        raise HubError("Mã không đúng hoặc đã đổi. Nhìn lại mã đang chiếu.")
    _mark(ev, sid, row.get("name") or account["name"], row.get("className"), "")
    return _answer(ev, sid, 201)


# ---------- ban tổ chức ----------
def _reg(ev, sid, name, cls, walk_in=False) -> dict:
    return {"id": f"{ev['id']}:{sid}", "eventId": ev["id"], "studentId": sid, "name": name, "className": class_key(cls),
            "at": _now().isoformat(timespec="microseconds"), "state": "", "walkIn": walk_in, "expiresAt": ev["expiresAt"]}


def _mark(ev, sid, name, cls, by) -> None:
    done = {"state": "present", "markAt": _iso(), "by": by}
    col = _col("hub_event_regs")
    if not col.update_one({"id": f"{ev['id']}:{sid}"}, {"$set": done}).matched_count:
        try:
            col.insert_one({**_reg(ev, sid, name, cls, walk_in=True), **done})
        except DuplicateKeyError:
            col.update_one({"id": f"{ev['id']}:{sid}"}, {"$set": done})


def _time(data, key, label, required=True) -> str:
    raw = str(data.get(key) or "")[:16]
    if not raw and not required:
        return ""
    try:
        return datetime.strptime(raw, "%Y-%m-%dT%H:%M").strftime("%Y-%m-%dT%H:%M")
    except ValueError:
        raise HubError(f"Chọn {label}.") from None


def _fields(data, account) -> dict:
    out = {"title": _text(data, "title", "tên hoạt động", 160, True), "org": _text(data, "org", "đơn vị tổ chức", 120, True),
           "place": _text(data, "place", "địa điểm", 160, True), "term": _text(data, "term", "học kỳ", 60, True),
           "faculty": _text(data, "faculty", "khoa", 80), "type": data.get("type"),
           "start": _time(data, "start", "giờ bắt đầu"), "end": _time(data, "end", "giờ kết thúc"), "deadline": _time(data, "deadline", "hạn đăng ký", False)}
    text = data.get("text")
    out["text"] = text.strip() if isinstance(text, str) else ""
    if len(out["text"]) > 2000:
        raise HubError("Mô tả dài quá 2000 ký tự.")
    if out["type"] not in TYPES:
        raise HubError("Chọn loại hoạt động.")
    if not TERM.fullmatch(out["term"]):
        raise HubError("Học kỳ không hợp lệ.")
    if out["end"] <= out["start"]:
        raise HubError("Giờ kết thúc phải sau giờ bắt đầu.")
    if out["deadline"] > out["start"]:
        raise HubError("Hạn đăng ký phải trước giờ bắt đầu.")
    capacity = data.get("capacity") or 0
    if not isinstance(capacity, int) or isinstance(capacity, bool) or not 0 <= capacity <= 20000:
        raise HubError("Số chỗ phải là số từ 1 đến 20000, hoặc để trống.")
    raw = data.get("classes") or []
    if not isinstance(raw, list) or len(raw) > 60:
        raise HubError("Danh sách lớp không hợp lệ.")
    classes = sorted({class_key(c) for c in raw} - {""})
    if account["role"] == "lecturer":
        if not classes or not set(classes) <= set(account.get("classes") or []):
            raise HubError("Giảng viên đăng hoạt động cho lớp mình phụ trách.", 403)
        out["faculty"] = ""
    return {**out, "capacity": capacity, "classes": classes, **({"faculty": ""} if classes else {})}


@hub.get("/api/hub/events/manage")
def events_manage():
    account = _organiser()
    events = list(_col("hub_events").find({} if _sees_all(account) else {"accountId": account["id"]}, {"_id": 0}).sort("start", -1).limit(LIST))
    regs = _regs([e["id"] for e in events])
    faculties = [] if account["role"] == "lecturer" else sorted(f for f in _col("hub_students").distinct("faculty") if f)
    return jsonify(faculties=faculties, unit=OFFICES.get(account.get("unit"), ""),
                   events=[{**_brief(e, regs[e["id"]]), "present": sum(r["state"] == "present" for r in regs[e["id"]])} for e in events])


@hub.post("/api/hub/events")
def events_create():
    account = _organiser()
    ev = {"id": secrets.token_urlsafe(9), "accountId": account["id"], "by": account["name"], "status": "open", "reason": "",
          "secret": secrets.token_hex(16), "checkUntil": "", "changedAt": "", **_fields(_body(), account)}
    if ev["end"] < vn_now():
        raise HubError("Hoạt động này đã qua. Kiểm tra lại ngày giờ.")
    _new(_col("hub_events"), ev, days=DAYS)
    audit(account, "đăng hoạt động", ev["title"])
    return jsonify(_detail(ev)), 201


@hub.get("/api/hub/events/<event_id>")
def events_show(event_id):
    return jsonify(_detail(_managed(_organiser(), event_id)))


@hub.post("/api/hub/events/<event_id>")
def events_change(event_id):
    """Sửa, hủy, mở hoặc đóng điểm danh, ghi tay một người hay cả danh sách mã sinh viên."""
    account = _organiser()
    ev = _managed(account, event_id)
    data = _body()
    extra = {}
    if "cancel" in data:
        change = {"status": "cancelled", "reason": _text(data, "cancel", "lý do hủy", 200, True), "cancelledAt": _iso(), "checkUntil": ""}
        if any(r["state"] == "present" for r in _regs([ev["id"]])[ev["id"]]):
            raise HubError("Đã có người điểm danh nên không hủy được hoạt động này.", 409)
        audit(account, "hủy hoạt động", ev["title"])
    elif ev["status"] != "open":
        raise HubError("Hoạt động này đã hủy.", 409)
    elif "checkin" in data:
        if data["checkin"] not in (0, *CHECKIN):
            raise HubError("Chọn thời gian nhận mã.")
        change = {"checkUntil": (_now() + timedelta(minutes=data["checkin"])).isoformat(timespec="seconds") if data["checkin"] else ""}
        if data["checkin"] and not _checking(ev):
            change["checkAt"] = _iso()
    elif "present" in data:
        change, extra = {}, _mark_many(ev, data["present"], account)
    elif "studentId" in data:
        change = {}
        reg = _col("hub_event_regs").find_one({"id": f"{event_id}:{data['studentId']}"}, {"_id": 0})
        if not reg or data.get("state") not in ("", "present"):
            raise HubError("Chọn sinh viên và trạng thái.")
        if reg.get("walkIn") and not data["state"]:  # ghi nhầm người không đăng ký
            _col("hub_event_regs").delete_many({"id": reg["id"]})
        else:
            _col("hub_event_regs").update_one({"id": reg["id"]}, {"$set": {"state": data["state"], "markAt": _iso() if data["state"] else "", "by": account["name"]}})
    else:
        change = _fields(data, account)
        if any(change[k] != ev[k] for k in ("start", "end", "place")):
            change["changedAt"] = _iso()
        audit(account, "sửa hoạt động", change["title"])
    if change:
        _col("hub_events").update_one({"id": ev["id"]}, {"$set": change})
        ev.update(change)
        if "capacity" in change:
            _promote(ev)
    return jsonify({**_detail(ev), **extra})


def _mark_many(ev, raw, account) -> dict:
    if not isinstance(raw, list) or not 1 <= len(raw) <= 1000:
        raise HubError("Dán từ 1 đến 1000 mã sinh viên.")
    ids = list(dict.fromkeys(str(x).strip().upper()[:20] for x in raw if str(x).strip()))
    known = {s["id"]: s for s in _col("hub_students").find({"id": {"$in": ids}}, {"_id": 0, "id": 1, "name": 1, "className": 1})}
    for sid, s in known.items():
        _mark(ev, sid, s["name"], s.get("className"), account["name"])
    audit(account, "ghi danh sách tham gia", f"{ev['title']}: {len(known)} sinh viên")
    return {"marked": len(known), "unknown": [i for i in ids if i not in known]}


@hub.delete("/api/hub/events/<event_id>")
def events_delete(event_id):
    account = _organiser()
    ev = _managed(account, event_id)
    if _regs([ev["id"]])[ev["id"]] and ev["status"] == "open":
        raise HubError("Đã có người đăng ký. Hãy hủy hoạt động để họ được báo.", 409)
    _col("hub_events").delete_many({"id": ev["id"]})
    _col("hub_event_regs").delete_many({"eventId": ev["id"]})
    audit(account, "xóa hoạt động", ev["title"])
    return jsonify(ok=True)


@hub.get("/api/hub/events/summary")
def events_summary():
    """Mỗi sinh viên đã dự bao nhiêu hoạt động trong một học kỳ, dùng khi chấm rèn luyện. Giảng viên thấy lớp mình."""
    account = _organiser()
    events = list(_col("hub_events").find({"status": "open"}, {"_id": 0, "id": 1, "title": 1, "term": 1, "type": 1, "start": 1}).sort("start", 1))
    terms = sorted({e["term"] for e in events}, key=lambda t: (t[-9:], t), reverse=True)
    term = request.args.get("term") if request.args.get("term") in terms else (terms[0] if terms else "")
    own = None if _sees_all(account) or account["role"] == "staff" else set(account.get("classes") or [])
    titles = {e["id"]: e["title"] for e in events if e["term"] == term}
    people = {}
    for regs in _regs(titles).values():
        for r in regs:
            if r["state"] == "present" and (own is None or r["className"] in own):
                people.setdefault(r["studentId"], {"studentId": r["studentId"], "name": r["name"], "className": r["className"], "titles": []})["titles"].append(titles[r["eventId"]])
    sizes = {}
    for s in _col("hub_students").find({} if own is None else {"className": {"$in": list(own)}}, {"_id": 0, "className": 1}):
        sizes[s.get("className") or ""] = sizes.get(s.get("className") or "", 0) + 1
    return jsonify(term=term, terms=terms, events=len(titles), sizes=sizes, people=sorted(people.values(), key=lambda p: (p["className"], p["studentId"])))


# ---------- nối với hồ sơ năng lực, phiếu rèn luyện, hộp thông báo ----------
def proof(account, event_id) -> dict | None:
    """Hệ thống có ghi sinh viên này đã dự không. Trả bản tóm tắt để cán bộ đối chiếu khi duyệt hồ sơ."""
    if not account or not isinstance(event_id, str):
        return None
    reg = _col("hub_event_regs").find_one({"id": f"{event_id}:{account.get('studentId')}", "state": "present"}, {"_id": 0})
    ev = reg and _col("hub_events").find_one({"id": event_id}, {"_id": 0})
    return {"title": ev["title"], "org": ev["org"], "start": ev["start"], "by": ev["by"]} if ev else None


def attended(student_id, term) -> list:
    ids = [r["eventId"] for r in _col("hub_event_regs").find({"studentId": student_id, "state": "present"}, {"_id": 0, "eventId": 1})]
    rows = _col("hub_events").find({"id": {"$in": ids}, "term": term}, {"_id": 0}).sort("start", 1) if ids else []
    return [{"title": e["title"], "type": e["type"], "org": e["org"], "start": e["start"]} for e in rows]


def news(account, since) -> list:
    """(loại, khóa, lúc, tiêu đề, nội dung) cho hộp thông báo của sinh viên."""
    sid = account["studentId"]
    regs = {r["eventId"]: r for r in _col("hub_event_regs").find({"studentId": sid}, {"_id": 0})}
    events = {e["id"]: e for e in _col("hub_events").find({"end": {"$gte": vn_now()}}, {"_id": 0}).sort("start", 1).limit(LIST)}
    missing = [i for i in regs if i not in events]
    if missing:
        events.update({e["id"]: e for e in _col("hub_events").find({"id": {"$in": missing}, "createdAt": {"$gte": since}}, {"_id": 0})})
    row = student_row(sid) if any(i not in regs for i in events) else {}
    out = []
    for i, e in events.items():
        r = regs.get(i)
        day = f"{e['start'][11:]} ngày {int(e['start'][8:10])}/{int(e['start'][5:7])}"
        if not r:
            if _can_join(e) and _invited(e, row):
                out.append(("new", i, e["createdAt"], f"Hoạt động mới: {e['title']}", f"Lúc {day}, {e['place']}."))
            continue
        if e["status"] == "cancelled":
            out.append(("cancel", i, e["cancelledAt"], f"Đã hủy: {e['title']}", f"{e['reason']}."))
        elif _checking(e) and r["state"] != "present":
            out.append(("check", i, e["checkAt"], f"Đang điểm danh: {e['title']}", "Mở app để nhập mã ban tổ chức đang chiếu."))
        elif r["state"] == "present":
            if r.get("by"):
                out.append(("done", i, r["markAt"], f"Đã ghi nhận bạn tham gia: {e['title']}", "Hoạt động sẽ vào Hồ sơ năng lực khi bạn mở app."))
        elif e.get("changedAt"):
            out.append(("change", i, e["changedAt"], f"Đổi lịch: {e['title']}", f"Lúc {day}, {e['place']}."))
        if r.get("promotedAt") and e["status"] == "open":
            out.append(("seat", i, r["promotedAt"], f"Bạn đã có chỗ: {e['title']}", f"Lúc {day}, {e['place']}. Không đi được thì hủy để nhường bạn khác."))
    return out


# ---------- chuyên cần sinh hoạt lớp, cho Nhà trường ----------
@hub.get("/api/hub/admin/rolls")
def rolls_report():
    account = require("admin", "staff")
    if not _sees_all(account):
        raise HubError("Chỉ quản trị và Phòng Công tác sinh viên xem được phần này.", 403)
    rolls = [r for r in _col("hub_rolls").find({}, {"_id": 0, "secret": 0}).sort("createdAt", -1).limit(3000) if r["until"] <= _iso()]
    marks = {}
    for m in _col("hub_roll_marks").find({"rollId": {"$in": [r["id"] for r in rolls]}}, {"_id": 0, "rollId": 1, "studentId": 1, "state": 1}) if rolls else []:
        marks[(m["rollId"], m["studentId"])] = m["state"]
    out = {}
    for r in rolls:
        c = out.setdefault(r["className"], {"className": r["className"], "by": r["by"], "last": r["createdAt"], "rolls": 0, "seats": 0, "present": 0, "excused": 0, "away": {}})
        c["rolls"] += 1
        for s in r["roster"]:
            state = marks.get((r["id"], s["id"]), "absent")
            c["seats"] += 1
            if state == "absent":
                one = c["away"].setdefault(s["id"], {"studentId": s["id"], "name": s["name"], "times": 0})
                one["times"] += 1
            else:
                c[state] += 1
    for c in out.values():
        c["away"] = sorted((a for a in c["away"].values() if a["times"] >= 2), key=lambda a: (-a["times"], a["studentId"]))[:60]
    names = {s["className"] for s in _col("hub_students").find({}, {"_id": 0, "className": 1}) if s.get("className")}
    return jsonify(classes=sorted(out.values(), key=lambda c: c["className"]), none=sorted(names - set(out)))
