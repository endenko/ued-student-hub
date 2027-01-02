# -*- coding: utf-8 -*-
"""Công cụ cho giảng viên cố vấn và Nhà trường: nhắn nhiều sinh viên, việc cần làm, giờ tiếp sinh viên,
tra cứu sinh viên toàn trường, theo dõi từng giảng viên."""
from __future__ import annotations

import secrets
from collections import Counter
from datetime import datetime, timedelta

from flask import jsonify, request

import student_directory
from hub_auth import audit, class_key, require
from hub_core import HubError, _body, _col, _iso, _new, _now, _public, _text, hub, one_of, vn_today, working_days
from hub_people import (CASE_DAYS, LATE_DAYS, LEVELS, TOPICS, _case_for, _date, _free_slot, _meeting_passed, _message,
                        _show_case, _vn_minute, contacts, overlaps, plain, recent, student_row)

MAX_BULK = 100
MAX_PLAN = 20
MAX_SLOTS = 24
STAMP = "%Y-%m-%dT%H:%M"


# ---------- nhắn nhiều sinh viên ----------
@hub.post("/api/hub/cases/bulk")
def cases_bulk():
    """Mỗi sinh viên nhận một cuộc trao đổi riêng, không thấy tên người khác. {ten} được thay bằng họ tên."""
    account = require("lecturer")
    data = _body()
    ids = data.get("studentIds")
    if not isinstance(ids, list) or not 1 <= len(ids) <= MAX_BULK or not all(isinstance(i, str) for i in ids):
        raise HubError(f"Chọn từ 1 đến {MAX_BULK} sinh viên.")
    if not one_of(data.get("topic"), TOPICS):
        raise HubError("Chọn chủ đề.")
    message = _message(account, {"text": data.get("text")})
    ids = list(dict.fromkeys(student_directory.student_key(i) for i in ids))
    rows = {s["id"]: s for s in _col("hub_students").find({"id": {"$in": ids}, "className": {"$in": account.get("classes", [])}}, {"_id": 0, "id": 1, "name": 1, "className": 1})}
    for student in rows.values():
        text = message["text"].replace("{ten}", student["name"])[:3000]
        _new(_col("hub_cases"), {"id": secrets.token_urlsafe(9), "studentId": student["id"], "studentName": student["name"], "className": student["className"],
                                 "topic": data["topic"], "status": "open", "waiting": "student", "startedBy": "lecturer", "meeting": None,
                                 "updatedAt": _iso(), "contactedAt": _iso(), "messages": [{**message, "text": text}]}, days=CASE_DAYS)
    if not rows:
        raise HubError("Không có sinh viên nào thuộc lớp bạn phụ trách.", 403)
    audit(account, "Nhắn nhiều sinh viên", f"{len(rows)} sinh viên, {TOPICS[data['topic']]}")
    return jsonify(sent=len(rows), skipped=[i for i in ids if i not in rows]), 201


# ---------- việc cần làm sau tư vấn ----------
@hub.post("/api/hub/cases/<case_id>/plan")
def case_plan(case_id):
    """Giảng viên giao và xóa việc. Cả hai bên đánh dấu xong được."""
    account = require("student", "lecturer")
    case, data = _case_for(account, case_id), _body()
    before = case.get("plan")
    plan = [dict(p) for p in before or []]
    if case["status"] != "open":
        raise HubError("Cuộc tư vấn đã xong. Mở lại trước khi sửa việc cần làm.", 409)
    if data.get("text"):
        if account["role"] != "lecturer":
            raise HubError("Chỉ giảng viên thêm được việc.", 403)
        if len(plan) >= MAX_PLAN:
            raise HubError(f"Mỗi cuộc tư vấn có tối đa {MAX_PLAN} việc.")
        due = _date(data, "due", "hạn")
        if due and due < vn_today():
            raise HubError("Hạn phải từ hôm nay trở đi.")
        plan.append({"id": secrets.token_urlsafe(6), "text": _text(data, "text", "việc cần làm", 200, True), "due": due, "done": False, "by": account["name"], "at": _iso()})
    else:
        item = next((p for p in plan if p["id"] == data.get("item")), None)
        if not item:
            raise HubError("Không tìm thấy việc này.", 404)
        if data.get("remove") is True:
            if account["role"] != "lecturer":
                raise HubError("Chỉ giảng viên xóa được việc.", 403)
            plan.remove(item)
        else:
            item["done"] = data.get("done") is True
            item.update(doneBy=account["name"] if item["done"] else "", doneAt=_iso() if item["done"] else "")
    # Điều kiện trên danh sách cũ để hai người sửa cùng lúc không đè nhau.
    if not _col("hub_cases").update_one({"id": case_id, "plan": before}, {"$set": {"plan": plan, "updatedAt": _iso()}}).matched_count:
        raise HubError("Danh sách vừa thay đổi. Tải lại rồi thử lại.", 409)
    return jsonify(_show_case(_case_for(account, case_id), account))


# ---------- giờ tiếp sinh viên ----------
@hub.get("/api/hub/slots")
def slots_list():
    account = require("student", "lecturer")
    if account["role"] == "lecturer":
        owners = {account["id"]: account["name"]}
    else:
        owners = _my_lecturers(account)
    rows = [_public_slot(s, owners) for s in _col("hub_slots").find({"accountId": {"$in": list(owners)}}, {"_id": 0}).sort("at", 1).limit(500) if s["at"] > _vn_minute()]
    if account["role"] == "student":
        rows = [{k: v for k, v in s.items() if k not in ("studentName", "caseId")} for s in rows if not s["caseId"]]
    return jsonify(slots=rows)


def _public_slot(slot, owners) -> dict:
    return {**{k: slot[k] for k in ("id", "at", "minutes", "place", "caseId", "studentName")}, "lecturer": owners[slot["accountId"]]}


def _my_lecturers(account) -> dict:
    name = class_key(student_row(account["studentId"]).get("className"))
    return {a["id"]: a["name"] for a in _col("hub_accounts").find({"role": "lecturer", "active": True}, {"_id": 0, "id": 1, "name": 1, "classes": 1}) if name and name in (a.get("classes") or [])}


@hub.post("/api/hub/slots")
def slots_create():
    """Chia một buổi thành nhiều giờ hẹn. Giờ trùng lịch đã có thì bỏ qua."""
    account = require("lecturer")
    data = _body()
    day = _date(data, "date", "ngày")
    minutes = data.get("minutes")
    if minutes not in (15, 20, 30, 45, 60):
        raise HubError("Chọn thời lượng mỗi lượt.")
    try:
        start, end = (datetime.strptime(f"{day}T{data.get(k)}", STAMP) for k in ("from", "to"))
    except ValueError as exc:
        raise HubError("Chọn ngày, giờ bắt đầu và giờ kết thúc.") from exc
    if start.strftime(STAMP) <= _vn_minute():
        raise HubError("Giờ tiếp phải ở phía trước.")
    if day > (_now() + timedelta(days=180)).date().isoformat():
        raise HubError("Chỉ mở giờ tiếp trong 180 ngày tới.")
    place = _text(data, "place", "địa điểm", 120, True)
    count = int((end - start) / timedelta(minutes=minutes))
    if not 1 <= count <= MAX_SLOTS:
        raise HubError(f"Khoảng giờ này cần chia được từ 1 đến {MAX_SLOTS} lượt.")
    taken = [(datetime.strptime(s["at"], STAMP), s["minutes"]) for s in _col("hub_slots").find({"accountId": account["id"]}, {"_id": 0, "at": 1, "minutes": 1})]
    made = 0
    for i in range(count):
        at = start + timedelta(minutes=minutes * i)
        if any(overlaps(at, minutes, *t) for t in taken):
            continue
        try:
            _free_slot(account, "", at.strftime(STAMP), minutes)
        except HubError:
            continue
        slot = {"id": secrets.token_urlsafe(9), "accountId": account["id"], "at": at.strftime(STAMP), "minutes": minutes, "place": place, "caseId": "", "studentName": ""}
        _new(_col("hub_slots"), slot, days=210)
        made += 1
    if not made:
        raise HubError("Mọi lượt trong khoảng này đều trùng lịch bạn đã có.", 409)
    return jsonify(made=made, skipped=count - made), 201


@hub.delete("/api/hub/slots/<slot_id>")
def slots_delete(slot_id):
    account = require("lecturer")
    if not _col("hub_slots").delete_many({"id": slot_id, "accountId": account["id"], "caseId": ""}).deleted_count:
        raise HubError("Giờ này đã có sinh viên đặt hoặc không còn. Muốn hủy thì mở cuộc tư vấn.", 409)
    return jsonify(ok=True)


@hub.post("/api/hub/slots/<slot_id>/book")
def slots_book(slot_id):
    account = require("student")
    data = _body()
    if not one_of(data.get("topic"), TOPICS):
        raise HubError("Chọn chủ đề.")
    message = _message(account, data)
    slot = _col("hub_slots").find_one({"id": slot_id}, {"_id": 0})
    row = student_row(account["studentId"])
    name = class_key(row.get("className"))
    owner = _col("hub_accounts").find_one({"id": slot["accountId"], "active": True}, {"_id": 0}) if slot else None
    if not owner or name not in (owner.get("classes") or []) or slot["at"] <= _vn_minute():
        raise HubError("Giờ này không còn nữa. Chọn giờ khác.", 404)
    for c in _col("hub_cases").find({"studentId": account["studentId"], "status": "open"}, {"_id": 0, "meeting": 1}):
        m = c.get("meeting") or {}
        if m.get("slotId") and m["state"] == "accepted" and m["by"] == owner["id"] and m["at"] > _vn_minute():
            raise HubError(f"Bạn đã đặt lịch với {owner['name']}. Xin đổi giờ ở lịch cũ trước khi đặt giờ mới.", 409)
    try:
        _free_slot(owner, "", slot["at"], slot["minutes"])
    except HubError as exc:
        raise HubError("Giảng viên vừa có hẹn khác giờ này. Chọn giờ khác.", 409) from exc
    case_id = secrets.token_urlsafe(9)
    # Điều kiện caseId rỗng nằm trong câu ghi: hai bạn bấm cùng lúc thì chỉ một bạn giữ được giờ.
    if not _col("hub_slots").update_one({"id": slot_id, "caseId": ""}, {"$set": {"caseId": case_id, "studentName": row["name"]}}).matched_count:
        raise HubError("Bạn khác vừa đặt giờ này. Chọn giờ khác.", 409)
    case = {"id": case_id, "studentId": account["studentId"], "studentName": row["name"], "className": name, "topic": data["topic"], "status": "open",
            "waiting": "meeting", "startedBy": "student", "updatedAt": _iso(), "messages": [message],
            "meeting": {"at": slot["at"], "place": slot["place"], "minutes": slot["minutes"], "state": "accepted", "by": owner["id"], "slotId": slot_id}}
    _new(_col("hub_cases"), case, days=CASE_DAYS)
    return jsonify(_show_case(case, account)), 201


# ---------- Nhà trường: tra cứu sinh viên ----------
@hub.get("/api/hub/admin/students")
def students_search():
    require("admin")
    col, args = _col("hub_students"), request.args
    flt = {k: args[k] for k in ("faculty", "className", "cohort", "level") if args.get(k)}
    q = plain(args.get("q", ""))[:60]
    rows = [s for s in col.find(flt, {"_id": 0}) if not q or q in plain(f"{s['name']} {s['id']}")]
    seen = contacts({"className": flt["className"]} if "className" in flt else {})
    if args.get("contact") == "none":
        rows = [s for s in rows if not recent(seen.get(s["id"]))]
    rows.sort(key=lambda s: (LEVELS.index(s["level"]), s["cpa"] if s["cpa"] is not None else 9, s["id"]))
    try:
        page, size = max(0, int(args.get("page", 0))), min(1000, max(1, int(args.get("size", 50))))
    except ValueError as exc:
        raise HubError("Trang không hợp lệ.") from exc
    led = {}
    for a in _col("hub_accounts").find({"role": "lecturer", "active": True}, {"_id": 0, "name": 1, "classes": 1}):
        for c in a.get("classes") or []:
            led.setdefault(c, []).append(a["name"])
    out = [{**_public(s), "contactedAt": seen.get(s["id"], ""), "lecturers": led.get(s["className"], [])} for s in rows[page * size:(page + 1) * size]]
    return jsonify(students=out, total=len(rows), page=page, size=size, options={k: sorted(v for v in col.distinct(k) if v) for k in ("faculty", "className", "cohort")})


@hub.get("/api/hub/admin/students/<student_id>")
def student_profile(student_id):
    """Quá trình hỗ trợ một sinh viên. Chỉ có mốc và trạng thái, không kèm nội dung trao đổi."""
    require("admin")
    sid = student_directory.student_key(student_id)
    row = _col("hub_students").find_one({"id": sid}, {"_id": 0})
    if not row:
        raise HubError("Không tìm thấy sinh viên này.", 404)
    cases = [{"topic": TOPICS.get(c["topic"], "Khác"), "status": c["status"], "createdAt": c["createdAt"], "updatedAt": c["updatedAt"], "contactedAt": c.get("contactedAt", ""),
              "meeting": {k: c["meeting"][k] for k in ("at", "state", "place")} if c.get("meeting") else None,
              "plan": [len([p for p in c.get("plan") or [] if p["done"]]), len(c.get("plan") or [])]}
             for c in _col("hub_cases").find({"studentId": sid}, {"_id": 0}).sort("updatedAt", -1).limit(30)]
    drl = [{"term": d["term"], "status": d["status"], "final": sum(d["final"]["scores"].values()) if d.get("final") else None}
           for d in _col("hub_drl").find({"studentId": sid}, {"_id": 0}).sort("createdAt", -1).limit(12)]
    account = _col("hub_accounts").find_one({"studentId": sid, "role": "student"}, {"_id": 0, "active": 1, "lastLogin": 1})
    return jsonify(student=_public(row), cases=cases, conduct=drl, account={"active": account["active"], "lastLogin": account.get("lastLogin", "")} if account else None)


# ---------- Nhà trường: theo dõi giảng viên ----------
def _waits(case) -> str:
    """Mốc bắt đầu chờ giảng viên, rỗng nếu không chờ."""
    if case["status"] != "open":
        return ""
    if _meeting_passed(case):
        return case["meeting"]["at"] + ":00+07:00"
    return case.get("waitingSince") or "" if case["waiting"] == "lecturer" else ""


@hub.get("/api/hub/admin/advisors")
def advisors():
    require("admin")
    by_class = {}
    for s in _col("hub_students").find({}, {"_id": 0, "id": 1, "className": 1, "level": 1}):
        by_class.setdefault(s["className"], []).append(s)
    seen = contacts({})
    cases = {}
    for c in _col("hub_cases").find({"status": "open"}, {"_id": 0, "className": 1, "status": 1, "waiting": 1, "waitingSince": 1, "meeting": 1}):
        cases.setdefault(c["className"], []).append(c)
    sheets = Counter(d["className"] for d in _col("hub_drl").find({"status": "reviewed"}, {"_id": 0, "className": 1}))
    out, led = [], set()
    for a in _col("hub_accounts").find({"role": "lecturer", "active": True}, {"_id": 0}).sort("name", 1).limit(1000):
        classes = a.get("classes") or []
        led.update(classes)
        students = [s for c in classes for s in by_class.get(c, [])]
        need = [s for s in students if s["level"] in ("critical", "high")]
        mine = [c for name in classes for c in cases.get(name, [])]
        waits = [w for w in map(_waits, mine) if w]
        out.append({"id": a["id"], "name": a["name"], "login": a["login"], "classes": classes, "lastLogin": a.get("lastLogin", ""), "students": len(students),
                    "attention": len(need), "contacted": sum(recent(seen.get(s["id"])) for s in need), "open": len(mine), "waiting": len(waits),
                    "late": sum(working_days(w) > LATE_DAYS for w in waits), "sheets": sum(sheets[c] for c in classes)})
    return jsonify(advisors=out, unassigned=[{"name": c, "total": len(v)} for c, v in sorted(by_class.items()) if c and c not in led], lateDays=LATE_DAYS)


@hub.post("/api/hub/admin/advisors/<account_id>/nudge")
def advisor_nudge(account_id):
    """Lời nhắc chỉ giảng viên đó thấy, ở trang Tổng quan và Thông báo."""
    admin = require("admin")
    target = _col("hub_accounts").find_one({"id": account_id, "role": "lecturer", "active": True}, {"_id": 0})
    if not target:
        raise HubError("Không tìm thấy giảng viên.", 404)
    text = _text(_body(), "text", "nội dung nhắc", 1000, True)
    until = (_now() + timedelta(days=14)).date().isoformat()
    _new(_col("hub_notices"), {"id": secrets.token_urlsafe(9), "className": "", "to": account_id, "toName": target["name"], "until": until, "title": "Nhắc từ Nhà trường",
                               "text": text, "by": admin["name"], "accountId": admin["id"]})
    audit(admin, "Nhắc giảng viên", target["login"])
    return jsonify(ok=True), 201
