# -*- coding: utf-8 -*-
"""Ba vai trò cùng đồng hành: lớp của giảng viên, trao đổi với sinh viên, dữ liệu và báo cáo của Nhà trường."""
from __future__ import annotations

import json
import os
import secrets
import unicodedata
from collections import Counter
from datetime import datetime, timedelta

from flask import jsonify, request

from hub_auth import ROLES, audit, class_key, current, require
import student_directory
from hub_conduct import sheet_row
from hub_core import OFFICES, VN, HubError, _body, _col, _iso, _new, _now, _public, _text, hub, one_of, vn_today, working_days

LEVELS = ("critical", "high", "medium", "ok", "unknown")
TOPICS = {"hoc-tap": "Học tập", "tam-ly": "Tâm lý, sức khỏe", "tai-chinh": "Tài chính, học phí", "huong-nghiep": "Thực tập, việc làm",
          "thu-tuc": "Thủ tục", "khac": "Khác"}
CASE_DAYS = 365
MEETING_MINUTES = 30
STUDENT_DAYS = 400
LATE_DAYS = 3  # ngày làm việc
CONTACT_DAYS = 60  # quá mốc này thì coi như cần liên hệ lại
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "static", "data", "procedures.json"), encoding="utf-8") as _fh:
    PROCEDURE_OFFICES = {p["id"]: p["office"].lower() for p in json.load(_fh)["procedures"]}


def _classes_of(account) -> list | None:
    """Các lớp tài khoản được xem. None nghĩa là toàn trường."""
    return None if account["role"] == "admin" else account.get("classes") or []


def _scope(account) -> dict:
    classes = _classes_of(account)
    return {} if classes is None else {"className": {"$in": classes}}


# ---------- dữ liệu sinh viên do Nhà trường nhập ----------
@hub.post("/api/hub/admin/students")
def students_import():
    """Nhận kết quả rà soát đã tính ở máy cán bộ. Bảng điểm từng môn không gửi lên."""
    admin = require("admin")
    data = _body(1024 * 1024)
    rows = data.get("students")
    if not isinstance(rows, list) or not 1 <= len(rows) <= 500 or not all(isinstance(r, dict) for r in rows):
        raise HubError("Mỗi lần gửi từ 1 đến 500 sinh viên.")
    clean = []
    for r in rows:
        level = r.get("level")
        cpa, credits, debt = r.get("cpa"), r.get("credits"), r.get("debt")
        if level not in LEVELS or not (cpa is None or (_number(cpa) and 0 <= cpa <= 4)) or not all(_number(v) and 0 <= v <= 400 for v in (credits, debt)):
            raise HubError("Dữ liệu sinh viên không hợp lệ.")
        reasons = r.get("reasons")
        if not isinstance(reasons, list) or len(reasons) > 12:
            raise HubError("Danh sách lý do không hợp lệ.")
        clean.append({"id": student_directory.student_key(_text(r, "studentId", "mã sinh viên", 20, True)), "name": _text(r, "name", "họ tên", 80, True),
                      "className": class_key(r.get("className")), "faculty": _text(r, "faculty", "khoa", 80),
                      "cohort": _text(r, "cohort", "khóa học", 12), "level": level, "cpa": cpa, "credits": credits, "debt": debt,
                      "reasons": [str(x)[:160] for x in reasons]})
    col = _col("hub_students")
    batch = _text(data, "batch", "mã lần nhập", 40) or secrets.token_urlsafe(9)
    as_of = _text(data, "asOf", "học kỳ mới nhất", 40)
    stamp = {"updatedAt": _iso(), "expiresAt": _now() + timedelta(days=STUDENT_DAYS), "batch": batch, "asOf": as_of}
    for doc in clean:
        # Giữ mức lần trước để giảng viên thấy sinh viên đang tốt lên hay xấu đi.
        old = col.find_one({"id": doc["id"]}, {"_id": 0}) or {}
        # Nhập lại cùng một học kỳ là sửa số liệu, không phải một kỳ mới, nên mốc so sánh giữ nguyên.
        again = bool(as_of) and old.get("asOf") == as_of
        col.update_one({"id": doc["id"]}, {"$set": {**doc, **stamp, "before": old.get("before") if again else old.get("level")}}, upsert=True)
        if old.get("className") and old["className"] != doc["className"]:
            _move_class(doc["id"], doc["className"])
    if data.get("last") is not True:
        return jsonify(saved=len(clean))
    audit(admin, "Nhập dữ liệu học vụ", _text(data, "file", "tên tệp", 120))
    everyone = list(col.find({}, {"_id": 0, "id": 1, "name": 1, "className": 1, "batch": 1, "level": 1, "faculty": 1}))
    if as_of:
        _snapshot(as_of, everyone)
    touched = {s["className"] for s in everyone if s.get("batch") == batch and s["className"]}
    missing = [{"id": s["id"], "name": s["name"], "className": s["className"]} for s in everyone
               if s["className"] in touched and s.get("batch") != batch]
    return jsonify(saved=len(clean), missing=missing[:500], unassigned=sorted(touched - led_classes()))


def _snapshot(period, students) -> None:
    """Số đếm toàn trường sau mỗi lần nhập, một bản cho mỗi học kỳ. Không có tên hay mã sinh viên."""
    levels = Counter(s["level"] for s in students)
    _col("hub_snapshots").update_one({"id": period}, {"$set": {"total": len(students), "levels": {k: levels.get(k, 0) for k in LEVELS}, "at": _iso(),
                                                              "expiresAt": _now() + timedelta(days=5 * 365)}}, upsert=True)


def _move_class(student_id, name) -> None:
    """Sinh viên chuyển lớp thì việc còn dở đi theo sang giảng viên mới."""
    for col, flt in ((_col("hub_cases"), {"studentId": student_id, "status": "open"}),
                     (_col("hub_drl"), {"studentId": student_id, "status": {"$ne": "approved"}})):
        for doc in col.find(flt, {"_id": 0, "id": 1, "accountId": 1}):
            if col is _col("hub_cases") or doc.get("accountId"):
                col.update_one({"id": doc["id"]}, {"$set": {"className": name}})


def led_classes() -> set:
    """Các lớp đang có ít nhất một giảng viên hoạt động."""
    return {c for a in _col("hub_accounts").find({"role": "lecturer", "active": True}, {"_id": 0, "classes": 1}) for c in a.get("classes") or []}


def plain(text) -> str:
    """Chữ thường, bỏ dấu, để tìm "nguyen an" ra "Nguyễn An"."""
    text = unicodedata.normalize("NFD", str(text).lower().replace("đ", "d"))
    return " ".join("".join(c for c in text if unicodedata.category(c) != "Mn").split())


def _number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


@hub.post("/api/hub/admin/students/remove")
def students_remove():
    admin = require("admin")
    data = _body()
    ids = data.get("ids")
    if isinstance(ids, list) and 1 <= len(ids) <= 500 and all(isinstance(i, str) for i in ids):
        count = _col("hub_students").delete_many({"id": {"$in": ids}}).deleted_count
        audit(admin, "Xóa sinh viên đã rời lớp", f"{count} sinh viên")
        return jsonify(removed=count)
    name = class_key(data.get("className"))
    if not name:
        raise HubError("Nhập tên lớp cần xóa.")
    count = _col("hub_students").delete_many({"className": name}).deleted_count
    audit(admin, "Xóa dữ liệu học vụ của lớp", f"{name}, {count} sinh viên")
    return jsonify(removed=count)


# ---------- giảng viên ----------
@hub.get("/api/hub/class")
def class_overview():
    account = require("lecturer", "admin")
    scope = _scope(account)
    wanted = class_key(request.args.get("name"))
    if wanted:
        if _classes_of(account) is not None and wanted not in _classes_of(account):
            raise HubError("Lớp này không thuộc phần bạn phụ trách.", 403)
        scope = {"className": wanted}
    students = [_public(d) for d in _col("hub_students").find(scope, {"_id": 0}).limit(2000)]
    students.sort(key=lambda s: (LEVELS.index(s["level"]), s["cpa"] if s["cpa"] is not None else 9))
    sheets = []
    for d in _col("hub_drl").find(scope, {"_id": 0}).sort("createdAt", -1).limit(500):
        sheets.append(sheet_row(d))
    seen = contacts(scope)
    for s in students:
        s["contactedAt"] = seen.get(s["id"], "")
    return jsonify(classes=_classes_of(account), students=students, conduct=sheets, contactDays=CONTACT_DAYS)


def contacts(scope) -> dict:
    """Lần gần nhất giảng viên nhắn hoặc gặp từng sinh viên."""
    out = {}
    for c in _col("hub_cases").find(scope, {"_id": 0, "studentId": 1, "contactedAt": 1}):
        if c.get("contactedAt"):
            out[c["studentId"]] = max(out.get(c["studentId"], ""), c["contactedAt"])
    return out


def recent(stamp) -> bool:
    """Đã liên hệ trong CONTACT_DAYS ngày gần đây."""
    return bool(stamp) and datetime.fromisoformat(stamp) > _now() - timedelta(days=CONTACT_DAYS)


def student_row(student_id: str) -> dict:
    """Hồ sơ một sinh viên: dữ liệu đã nhập, bổ sung từ API mã sinh viên khi đã nối."""
    row = _col("hub_students").find_one({"id": student_id}, {"_id": 0}) or {}
    if student_directory.enabled() and not row.get("className"):
        try:
            return {**(student_directory.lookup(student_id) or {}), **{k: v for k, v in row.items() if v not in ("", None)}}
        except student_directory.DirectoryDown:
            pass
    return row


@hub.get("/api/hub/students/<student_id>")
def student_lookup(student_id):
    """Tra một mã sinh viên. Giảng viên chỉ thấy sinh viên lớp mình."""
    account = require("lecturer", "staff", "admin")
    row = student_row(student_directory.student_key(student_id))
    if row.get("className"):
        row["className"] = class_key(row["className"])
    if not row or (account["role"] == "lecturer" and row.get("className") not in account.get("classes", [])):
        raise HubError("Không tìm thấy mã sinh viên này.", 404)
    return jsonify({k: row.get(k) or "" for k in ("id", "name", "className", "faculty", "cohort")})


def _case_for(account, case_id) -> dict:
    case = _col("hub_cases").find_one({"id": case_id}, {"_id": 0})
    if case:
        if account["role"] == "student" and case["studentId"] == account["studentId"]:
            return case
        if account["role"] == "admin" or (account["role"] == "lecturer" and case["className"] in account.get("classes", [])):
            return case
    raise HubError("Không tìm thấy cuộc trao đổi.", 404)


def _show_case(case, account) -> dict:
    """Ghi chú riêng của giảng viên không bao giờ gửi cho sinh viên."""
    out = _public(case)
    if _meeting_passed(case):
        # Đã qua giờ hẹn mà chưa ghi kết quả thì tới lượt giảng viên.
        out.update(waiting="lecturer", meetingPassed=True)
    if account["role"] == "student":
        out["messages"] = [m for m in case["messages"] if not m.get("private")]
    return out


def _meeting_passed(case) -> bool:
    meeting = case.get("meeting") or {}
    return case["status"] == "open" and meeting.get("state") in ("proposed", "accepted") and meeting["at"] < _vn_minute()


def _vn_minute() -> str:
    return _now().astimezone(VN).strftime("%Y-%m-%dT%H:%M")


@hub.get("/api/hub/cases")
def cases_list():
    account = require("student", "lecturer", "admin")
    flt = {"studentId": account["studentId"]} if account["role"] == "student" else _scope(account)
    if account["role"] != "student" and request.args.get("student"):
        flt = {**flt, "studentId": request.args["student"][:20]}
    rows = _col("hub_cases").find(flt, {"_id": 0}).sort("updatedAt", -1).limit(3000 if request.args.get("all") else 200)
    out = {"cases": [_show_case(c, account) for c in rows], "topics": TOPICS}
    if account["role"] == "student":
        name = class_key(student_row(account["studentId"]).get("className"))
        out["className"] = name
        out["lecturers"] = [a["name"] for a in _col("hub_accounts").find({"role": "lecturer", "active": True}, {"_id": 0, "name": 1, "classes": 1})
                            if name and name in (a.get("classes") or [])]
    return jsonify(out)


@hub.post("/api/hub/cases")
def cases_create():
    account = require("student", "lecturer")
    data = _body()
    if not one_of(data.get("topic"), TOPICS):
        raise HubError("Chọn chủ đề.")
    student_id = account["studentId"] if account["role"] == "student" else student_directory.student_key(_text(data, "studentId", "mã sinh viên", 20, True))
    row = student_row(student_id)
    if account["role"] == "student" and not row.get("className"):
        raise HubError("Nhà trường chưa nhập lớp của bạn nên chưa biết giảng viên phụ trách. Hãy gửi câu hỏi ở mục Trợ lý.", 409)
    row["className"] = class_key(row.get("className"))
    if account["role"] == "student" and row["className"] not in led_classes():
        raise HubError(f"Lớp {row['className']} chưa có giảng viên phụ trách trên hệ thống. Hãy gửi câu hỏi ở mục Trợ lý để phòng ban trả lời.", 409)
    if account["role"] == "lecturer" and row.get("className") not in account.get("classes", []):
        raise HubError("Sinh viên này không thuộc lớp bạn phụ trách.", 403)
    private = account["role"] == "lecturer" and data.get("private") is True
    case = {"id": secrets.token_urlsafe(9), "studentId": student_id, "studentName": row["name"], "className": row["className"],
            "topic": data["topic"], "status": "open", "waiting": "lecturer" if account["role"] == "student" or private else "student",
            "startedBy": account["role"], "meeting": None, "updatedAt": _iso(), "messages": [_message(account, data)],
            **({"waitingSince": _iso()} if account["role"] == "student" else {} if private else {"contactedAt": _iso()})}
    _new(_col("hub_cases"), case, days=CASE_DAYS)
    return jsonify(_show_case(case, account)), 201


def _message(account, data) -> dict:
    text = str(data.get("text") or "").strip()
    if not 2 <= len(text) <= 3000:
        raise HubError("Nội dung cần từ 2 đến 3000 ký tự.")
    return {"by": account["name"], "role": account["role"], "text": text, "at": _iso(),
            "private": account["role"] == "lecturer" and data.get("private") is True}


@hub.post("/api/hub/cases/<case_id>")
def cases_update(case_id):
    account = require("student", "lecturer")
    case = _case_for(account, case_id)
    data = _body()
    change, update = {"updatedAt": _iso()}, {}
    if data.get("text"):
        if len(case["messages"]) >= 200:
            raise HubError("Cuộc trao đổi đã quá dài. Hãy mở cuộc mới.")
        message = _message(account, data)
        update["$push"] = {"messages": message}
        if not message["private"]:
            change.update(waiting="lecturer" if account["role"] == "student" else "student", status="open")
            if account["role"] == "lecturer":
                change.update(contactedAt=_iso(), waitingSince="")
            elif not case.get("waitingSince"):
                change["waitingSince"] = _iso()
    if account["role"] == "lecturer":
        if data.get("status") in ("open", "closed"):
            change["status"] = data["status"]
        if "meeting" in data:
            if data["meeting"] in ("done", "missed", "cancelled"):
                change["meeting"] = _close_meeting(case, data["meeting"])
                change["waitingSince"] = ""
                if data["meeting"] == "done":
                    change["contactedAt"] = _iso()
                change["waiting"] = "student" if data["meeting"] == "cancelled" else "lecturer"
            else:
                change["meeting"] = {**_meeting(data["meeting"]), "by": account["id"]}
                _free_slot(account, case_id, change["meeting"]["at"])
                change.update(contactedAt=_iso(), waitingSince="")
                change["waiting"] = "student"
            change["status"] = "open"
    elif data.get("meeting") in ("accepted", "declined"):
        if not case.get("meeting"):
            raise HubError("Chưa có lịch hẹn nào.")
        if case["status"] == "closed" or case["meeting"]["state"] not in ("proposed", "accepted", "declined"):
            raise HubError("Lịch hẹn này đã kết thúc.", 409)
        if case["meeting"].get("slotId") and case["meeting"]["state"] == "declined":
            raise HubError("Bạn đã trả lại giờ này. Hãy đặt giờ khác.", 409)
        if case["meeting"]["at"] < _vn_minute():
            raise HubError("Đã qua giờ hẹn. Hãy nhắn giảng viên để hẹn giờ khác.", 409)
        change["meeting"] = {**case["meeting"], "state": data["meeting"]}
        change["waiting"] = "lecturer" if data["meeting"] == "declined" else "meeting"
        if data["meeting"] == "declined":
            change["waitingSince"] = _iso()
    if "meeting" in change:
        change["meeting"].update(setAt=_iso(), setBy=account["role"])
    if len(change) == 1 and not update:
        raise HubError("Không có thay đổi nào.")
    _col("hub_cases").update_one({"id": case_id}, {"$set": change, **update})
    old = case.get("meeting") or {}
    if "meeting" in change and old.get("slotId") and change["meeting"].get("state") not in ("accepted", "done", "missed"):
        # Sinh viên bận thì trả giờ cho bạn khác. Giảng viên hủy hoặc đổi giờ thì bỏ hẳn giờ đó.
        if account["role"] == "student":
            _col("hub_slots").update_one({"id": old["slotId"], "caseId": case_id}, {"$set": {"caseId": "", "studentName": ""}})
        else:
            _col("hub_slots").delete_many({"id": old["slotId"], "caseId": case_id})
    return jsonify(_show_case(_case_for(account, case_id), account))


def _close_meeting(case, state) -> dict:
    meeting = case.get("meeting")
    if not meeting or meeting["state"] not in ("proposed", "accepted", "declined"):
        raise HubError("Không có lịch hẹn nào đang mở.", 409)
    if state != "cancelled" and meeting["at"] > _vn_minute():
        raise HubError("Chưa tới giờ hẹn nên chưa ghi kết quả được.", 409)
    return {**meeting, "state": state}


def _free_slot(account, case_id, at, minutes=MEETING_MINUTES) -> None:
    """Báo khi hai lịch hẹn của một giảng viên trùng giờ nhau."""
    start = datetime.strptime(at, "%Y-%m-%dT%H:%M")
    for other in _col("hub_cases").find({"className": {"$in": account.get("classes", [])}, "status": "open"}, {"_id": 0, "id": 1, "studentName": 1, "meeting": 1}):
        m = other.get("meeting") or {}
        if other["id"] != case_id and m.get("by") == account["id"] and m["state"] in ("proposed", "accepted") \
                and overlaps(start, minutes, datetime.strptime(m["at"], "%Y-%m-%dT%H:%M"), m.get("minutes", MEETING_MINUTES)):
            raise HubError(f"Bạn đã hẹn {other['studentName']} lúc {m['at'][11:]} cùng ngày. Chọn giờ cách ít nhất {m.get('minutes', MEETING_MINUTES)} phút.", 409)


def overlaps(a, a_minutes, b, b_minutes) -> bool:
    return a < b + timedelta(minutes=b_minutes) and b < a + timedelta(minutes=a_minutes)


def _meeting(raw):
    if not isinstance(raw, dict):
        raise HubError("Lịch hẹn không hợp lệ.")
    try:
        at = datetime.strptime(str(raw.get("at")), "%Y-%m-%dT%H:%M")
    except ValueError as exc:
        raise HubError("Chọn ngày giờ hẹn.") from exc
    if at.strftime("%Y-%m-%dT%H:%M") <= _vn_minute():
        raise HubError("Giờ hẹn phải ở phía trước.")
    return {"at": at.strftime("%Y-%m-%dT%H:%M"), "place": _text(raw, "place", "địa điểm", 120, True), "state": "proposed"}


# ---------- thông báo ----------
def visible_notices(account) -> list:
    classes = [""]
    if account and account["role"] == "student":
        classes.append(class_key(student_row(account["studentId"]).get("className")))
    elif account and account["role"] == "lecturer":
        classes += account.get("classes", [])
    flt = {} if account and account["role"] == "admin" else {"className": {"$in": classes}}
    rows = _col("hub_notices").find(flt, {"_id": 0}).sort("createdAt", -1).limit(300)
    me = account["id"] if account else None
    today = vn_today()
    # Hết hạn thì sinh viên không thấy nữa, người đăng vẫn thấy để xóa hoặc đăng lại.
    role = account["role"] if account else ""
    rows = [d for d in rows if role == "admin" or ((not d.get("to") or d["to"] == me) and (not d.get("forLecturers") or role == "lecturer"))]
    rows = [d for d in rows if not d.get("until") or d["until"] >= today or d["accountId"] == me or (account and account["role"] == "admin")][:30]
    return rows


@hub.get("/api/hub/notices")
def notices_list():
    account = current()
    me, today = account["id"] if account else None, vn_today()
    return jsonify(notices=[{**{k: v for k, v in _public(d).items() if k != "accountId"}, "mine": d["accountId"] == me, "expired": bool(d.get("until")) and d["until"] < today} for d in visible_notices(account)])


@hub.post("/api/hub/notices")
def notices_create():
    account = require("lecturer", "admin")
    data = _body()
    name = class_key(data.get("className"))
    if account["role"] == "lecturer" and name not in account.get("classes", []):
        raise HubError("Chọn một lớp bạn phụ trách.", 403)
    until = _date(data, "until", "ngày hết hạn")
    if until and until < vn_today():
        raise HubError("Ngày hết hạn đã qua.")
    if name and account["role"] == "admin" and not _col("hub_students").find_one({"className": name}, {"_id": 0, "id": 1}):
        raise HubError(f"Không có sinh viên nào ở lớp {name}. Kiểm tra lại tên lớp.")
    doc = {"id": secrets.token_urlsafe(9), "className": name, "until": until, "title": _text(data, "title", "tiêu đề", 140, True),
           "text": str(data.get("text") or "").strip()[:3000], "by": account["name"], "accountId": account["id"]}
    if account["role"] == "admin" and data.get("forLecturers") is True:
        doc.update(forLecturers=True, className="")
    _new(_col("hub_notices"), doc)
    audit(account, "Đăng thông báo", f"{'Giảng viên' if doc.get('forLecturers') else name or 'Toàn trường'}: {doc['title']}")
    return jsonify(_public(doc)), 201


@hub.delete("/api/hub/notices/<notice_id>")
def notices_delete(notice_id):
    account = require("lecturer", "admin")
    flt = {"id": notice_id} if account["role"] == "admin" else {"id": notice_id, "accountId": account["id"]}
    if not _col("hub_notices").delete_many(flt).deleted_count:
        raise HubError("Không tìm thấy thông báo.", 404)
    return jsonify(ok=True)


# ---------- quy trình ----------
@hub.get("/api/hub/procedures")
def procedure_states():
    """Trạng thái từng thủ tục do phòng ban đặt. Sinh viên xem không cần đăng nhập."""
    account = current()
    mine = [i for i in PROCEDURE_OFFICES if _owns_procedure(account, i)] if account and account["role"] in ("staff", "admin") else []
    return jsonify(editable=mine, states={d["id"]: _public(d) for d in _col("hub_procedures").find({}, {"_id": 0}).limit(200)})


def _owns_procedure(account, procedure_id) -> bool:
    """Chuyên viên chỉ sửa thủ tục của đơn vị mình. Thủ tục của đơn vị ngoài danh sách do 'Nơi khác' phụ trách."""
    office = PROCEDURE_OFFICES[procedure_id]
    if account["role"] == "admin":
        return True
    words = {k: v.lower() for k, v in OFFICES.items() if k not in ("khac", "khoa")} | {"khoa": "khoa"}
    if account.get("unit") in words:
        return words[account["unit"]] in office
    return not any(w in office for w in words.values())


def _date(data, key, label) -> str:
    value = _text(data, key, label, 10)
    if value:
        try:
            datetime.strptime(value, "%Y-%m-%d")
        except ValueError as exc:
            raise HubError(f"{label[:1].upper()}{label[1:]} không hợp lệ.") from exc
    return value


@hub.post("/api/hub/procedures/<procedure_id>")
def procedure_update(procedure_id):
    account = require("staff", "admin")
    data = _body()
    if procedure_id not in PROCEDURE_OFFICES:
        raise HubError("Không có thủ tục này.", 404)
    if not _owns_procedure(account, procedure_id):
        raise HubError("Thủ tục này do đơn vị khác phụ trách.", 403)
    if data.get("state") not in ("open", "paused", "online"):
        raise HubError("Chọn trạng thái thủ tục.")
    deadline = _date(data, "deadline", "hạn nộp")
    change = {"state": data["state"], "deadline": deadline, "note": _text(data, "note", "ghi chú", 300), "by": account["name"], "updatedAt": _iso()}
    _col("hub_procedures").update_one({"id": procedure_id}, {"$set": change}, upsert=True)
    audit(account, "Cập nhật thủ tục", procedure_id)
    return jsonify(ok=True)


# ---------- báo cáo của Nhà trường ----------
@hub.get("/api/hub/admin/report")
def report():
    require("admin")
    students = list(_col("hub_students").find({}, {"_id": 0, "level": 1, "before": 1, "className": 1, "faculty": 1, "cohort": 1, "updatedAt": 1}))
    levels = Counter(s["level"] for s in students)
    groups = {}
    for key in ("faculty", "className", "cohort"):
        table = {}
        for s in students:
            row = table.setdefault(s.get(key) or "Chưa rõ", {"total": 0, "attention": 0})
            row["total"] += 1
            row["attention"] += s["level"] in ("critical", "high")
        groups[key] = sorted(({"name": n, **v} for n, v in table.items()), key=lambda r: (-r["attention"], r["name"]))[:200]
    rank = {level: i for i, level in enumerate(LEVELS[:4])}
    moved = [(rank[s["before"]], rank[s["level"]]) for s in students if s.get("before") in rank and s["level"] in rank]

    tickets = list(_col("hub_tickets").find({}, {"_id": 0, "office": 1, "status": 1, "createdAt": 1, "answer": 1, "waitingSince": 1}))
    now = _now()
    offices = {k: {"name": v, "open": 0, "late": 0, "answered": 0, "hours": []} for k, v in OFFICES.items()}
    weeks = Counter()
    for t in tickets:
        made = datetime.fromisoformat(t["createdAt"])
        since = t.get("waitingSince") or t["createdAt"]
        row = offices.get(t.get("office")) or offices["khac"]
        weeks[(now - made).days // 7] += 1
        if t["status"] == "open":
            row["open"] += 1
            row["late"] += working_days(since, now) > LATE_DAYS
        else:
            row["answered"] += 1
            row["hours"].append((datetime.fromisoformat(t["answer"]["at"]) - datetime.fromisoformat(since)).total_seconds() / 3600)
    for row in offices.values():
        hours = sorted(row.pop("hours"))
        row["medianHours"] = round(hours[len(hours) // 2], 1) if hours else None
    cv, cases, accounts = _col("hub_cv"), _col("hub_cases"), _col("hub_accounts")
    led = led_classes()
    sizes = Counter(s["className"] for s in students if s.get("className"))
    waiting = sum(c["waiting"] == "lecturer" or _meeting_passed(c) for c in cases.find({"status": "open"}, {"_id": 0, "status": 1, "waiting": 1, "meeting": 1}))
    sheets = Counter(d["status"] for d in _col("hub_drl").find({}, {"_id": 0, "status": 1}))
    return jsonify(
        students={"total": len(students), "levels": {k: levels.get(k, 0) for k in LEVELS}, "updatedAt": max((s["updatedAt"] for s in students), default=""),
                  "better": sum(old < new for old, new in moved), "worse": sum(new < old for old, new in moved)},
        history=[_public(d) for d in _col("hub_snapshots").find({}, {"_id": 0}).sort("id", -1).limit(8)][::-1],
        groups=groups, offices=[{"id": k, **v} for k, v in offices.items() if v["open"] or v["answered"] or k != "khac"],
        weeks=[{"start": (now - timedelta(days=7 * w + 6)).date().isoformat(), "count": weeks.get(w, 0)} for w in range(7, -1, -1)],
        cv={s: cv.count_documents({"status": s}) for s in ("pending", "done", "revoked")},
        cases={"open": cases.count_documents({"status": "open"}), "closed": cases.count_documents({"status": "closed"}),
               "waitingLecturer": waiting},
        unassigned=[{"name": c, "total": n} for c, n in sorted(sizes.items()) if c not in led], noClass=sum(not s.get("className") for s in students),
        conduct={s: sheets.get(s, 0) for s in ("sent", "reviewed", "returned", "approved")}, lateDays=LATE_DAYS,
        accounts={r: accounts.count_documents({"role": r}) for r in ROLES})


@hub.get("/api/hub/admin/audit")
def audit_list():
    require("admin")
    q = plain(request.args.get("q", ""))[:60]
    action = request.args.get("action", "")
    recent_rows = [_public(d) for d in _col("hub_audit").find({}, {"_id": 0}).sort("createdAt", -1).limit(3000)]
    rows = [d for d in recent_rows if (not action or d["action"] == action) and (not q or q in plain(f"{d['by']} {d['login']} {d['action']} {d['target']}"))]
    return jsonify(rows=rows[:1000 if request.args.get("all") else 100], total=len(rows), actions=sorted({d["action"] for d in recent_rows}))
