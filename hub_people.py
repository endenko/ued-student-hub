# -*- coding: utf-8 -*-
"""Ba vai trò cùng đồng hành: lớp của giảng viên, trao đổi với sinh viên, dữ liệu và báo cáo của Nhà trường."""
from __future__ import annotations

import secrets
from collections import Counter
from datetime import datetime, timedelta

from flask import jsonify, request

from hub_auth import ROLES, audit, class_key, current, require
from hub_core import OFFICES, HubError, _body, _col, _iso, _new, _now, _public, _text, hub

LEVELS = ("critical", "high", "medium", "ok", "unknown")
TOPICS = {"hoc-tap": "Học tập", "tam-ly": "Tâm lý, sức khỏe", "tai-chinh": "Tài chính, học phí", "huong-nghiep": "Thực tập, việc làm",
          "thu-tuc": "Thủ tục", "khac": "Khác"}
CASE_DAYS = 365
STUDENT_DAYS = 400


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
        clean.append({"id": _text(r, "studentId", "mã sinh viên", 20, True), "name": _text(r, "name", "họ tên", 80, True),
                      "className": class_key(r.get("className")), "faculty": _text(r, "faculty", "khoa", 80),
                      "cohort": _text(r, "cohort", "khóa học", 12), "level": level, "cpa": cpa, "credits": credits, "debt": debt,
                      "reasons": [str(x)[:160] for x in reasons]})
    col = _col("hub_students")
    stamp = {"updatedAt": _iso(), "expiresAt": _now() + timedelta(days=STUDENT_DAYS)}
    for doc in clean:
        # Giữ mức lần trước để giảng viên thấy sinh viên đang tốt lên hay xấu đi.
        before = col.find_one({"id": doc["id"]}, {"_id": 0, "level": 1}) or {}
        col.update_one({"id": doc["id"]}, {"$set": {**doc, **stamp, "before": before.get("level")}}, upsert=True)
    if data.get("last") is True:
        audit(admin, "Nhập dữ liệu học vụ", _text(data, "file", "tên tệp", 120))
    return jsonify(saved=len(clean))


def _number(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


@hub.post("/api/hub/admin/students/remove")
def students_remove():
    admin = require("admin")
    name = class_key(_body().get("className"))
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
        sheets.append({"name": d["name"], "studentId": d["studentId"], "className": d["className"], "term": d["term"],
                       "self": sum(d["student"].values()), "reviewed": sum(d["review"]["scores"].values()) if d.get("review") else None,
                       "reviewer": (d.get("review") or {}).get("reviewer", "")})
    return jsonify(classes=_classes_of(account), students=students, conduct=sheets)


def _student_row(student_id: str) -> dict:
    return _col("hub_students").find_one({"id": student_id}, {"_id": 0}) or {}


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
    if account["role"] == "student":
        out["messages"] = [m for m in case["messages"] if not m.get("private")]
    return out


@hub.get("/api/hub/cases")
def cases_list():
    account = require("student", "lecturer", "admin")
    flt = {"studentId": account["studentId"]} if account["role"] == "student" else _scope(account)
    if account["role"] != "student" and request.args.get("student"):
        flt = {**flt, "studentId": request.args["student"][:20]}
    rows = _col("hub_cases").find(flt, {"_id": 0}).sort("updatedAt", -1).limit(200)
    return jsonify(cases=[_show_case(c, account) for c in rows], topics=TOPICS)


@hub.post("/api/hub/cases")
def cases_create():
    account = require("student", "lecturer")
    data = _body()
    if data.get("topic") not in TOPICS:
        raise HubError("Chọn chủ đề.")
    student_id = account["studentId"] if account["role"] == "student" else _text(data, "studentId", "mã sinh viên", 20, True)
    row = _student_row(student_id)
    if account["role"] == "student" and not row.get("className"):
        raise HubError("Nhà trường chưa nhập lớp của bạn nên chưa biết giảng viên phụ trách. Hãy gửi câu hỏi ở mục Trợ lý.", 409)
    if account["role"] == "lecturer" and row.get("className") not in account.get("classes", []):
        raise HubError("Sinh viên này không thuộc lớp bạn phụ trách.", 403)
    private = account["role"] == "lecturer" and data.get("private") is True
    case = {"id": secrets.token_urlsafe(9), "studentId": student_id, "studentName": row["name"], "className": row["className"],
            "topic": data["topic"], "status": "open", "waiting": "lecturer" if account["role"] == "student" or private else "student",
            "startedBy": account["role"], "meeting": None, "updatedAt": _iso(), "messages": [_message(account, data)]}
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
        if data.get("status") in ("open", "closed"):
            change["status"] = data["status"]
        if "meeting" in data:
            change["meeting"] = _meeting(data["meeting"])
            change["waiting"] = "student"
    elif data.get("meeting") in ("accepted", "declined"):
        if not case.get("meeting"):
            raise HubError("Chưa có lịch hẹn nào.")
        change["meeting"] = {**case["meeting"], "state": data["meeting"]}
        change["waiting"] = "lecturer" if data["meeting"] == "declined" else "meeting"
    if len(change) == 1 and not update:
        raise HubError("Không có thay đổi nào.")
    _col("hub_cases").update_one({"id": case_id}, {"$set": change, **update})
    return jsonify(_show_case(_case_for(account, case_id), account))


def _meeting(raw):
    if not isinstance(raw, dict):
        raise HubError("Lịch hẹn không hợp lệ.")
    try:
        at = datetime.strptime(str(raw.get("at")), "%Y-%m-%dT%H:%M")
    except ValueError as exc:
        raise HubError("Chọn ngày giờ hẹn.") from exc
    return {"at": at.strftime("%Y-%m-%dT%H:%M"), "place": _text(raw, "place", "địa điểm", 120, True), "state": "proposed"}


# ---------- thông báo ----------
@hub.get("/api/hub/notices")
def notices_list():
    account = current()
    classes = [""]
    if account and account["role"] == "student":
        classes.append(_student_row(account["studentId"]).get("className") or "")
    elif account and account["role"] == "lecturer":
        classes += account.get("classes", [])
    flt = {} if account and account["role"] == "admin" else {"className": {"$in": classes}}
    rows = _col("hub_notices").find(flt, {"_id": 0}).sort("createdAt", -1).limit(30)
    me = account["id"] if account else None
    return jsonify(notices=[{**{k: v for k, v in _public(d).items() if k != "accountId"}, "mine": d["accountId"] == me} for d in rows])


@hub.post("/api/hub/notices")
def notices_create():
    account = require("lecturer", "admin")
    data = _body()
    name = class_key(data.get("className"))
    if account["role"] == "lecturer" and name not in account.get("classes", []):
        raise HubError("Chọn một lớp bạn phụ trách.", 403)
    doc = {"id": secrets.token_urlsafe(9), "className": name, "title": _text(data, "title", "tiêu đề", 140, True),
           "text": str(data.get("text") or "").strip()[:3000], "by": account["name"], "accountId": account["id"]}
    _new(_col("hub_notices"), doc)
    audit(account, "Đăng thông báo", f"{name or 'Toàn trường'}: {doc['title']}")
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
    return jsonify(states={d["id"]: _public(d) for d in _col("hub_procedures").find({}, {"_id": 0}).limit(200)})


@hub.post("/api/hub/procedures/<procedure_id>")
def procedure_update(procedure_id):
    account = require("staff", "admin")
    data = _body()
    if data.get("state") not in ("open", "paused", "online") or len(procedure_id) > 60:
        raise HubError("Chọn trạng thái thủ tục.")
    deadline = _text(data, "deadline", "hạn nộp", 10)
    if deadline:
        try:
            datetime.strptime(deadline, "%Y-%m-%d")
        except ValueError as exc:
            raise HubError("Hạn nộp không hợp lệ.") from exc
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

    tickets = list(_col("hub_tickets").find({}, {"_id": 0, "office": 1, "status": 1, "createdAt": 1, "answer": 1}))
    now = _now()
    offices = {k: {"name": v, "open": 0, "late": 0, "answered": 0, "hours": []} for k, v in OFFICES.items()}
    weeks = Counter()
    for t in tickets:
        made = datetime.fromisoformat(t["createdAt"])
        row = offices.get(t.get("office")) or offices["khac"]
        weeks[(now - made).days // 7] += 1
        if t["status"] == "open":
            row["open"] += 1
            row["late"] += now - made > timedelta(days=3)
        else:
            row["answered"] += 1
            row["hours"].append((datetime.fromisoformat(t["answer"]["at"]) - made).total_seconds() / 3600)
    for row in offices.values():
        hours = sorted(row.pop("hours"))
        row["medianHours"] = round(hours[len(hours) // 2], 1) if hours else None
    cv, cases, accounts = _col("hub_cv"), _col("hub_cases"), _col("hub_accounts")
    return jsonify(
        students={"total": len(students), "levels": {k: levels.get(k, 0) for k in LEVELS}, "updatedAt": max((s["updatedAt"] for s in students), default=""),
                  "better": sum(old < new for old, new in moved), "worse": sum(new < old for old, new in moved)},
        groups=groups, offices=[{"id": k, **v} for k, v in offices.items() if v["open"] or v["answered"] or k != "khac"],
        weeks=[{"start": (now - timedelta(days=7 * w + 6)).date().isoformat(), "count": weeks.get(w, 0)} for w in range(7, -1, -1)],
        cv={s: cv.count_documents({"status": s}) for s in ("pending", "done", "revoked")},
        cases={"open": cases.count_documents({"status": "open"}), "closed": cases.count_documents({"status": "closed"}),
               "waitingLecturer": cases.count_documents({"status": "open", "waiting": "lecturer"})},
        accounts={r: accounts.count_documents({"role": r}) for r in ROLES})


@hub.get("/api/hub/admin/audit")
def audit_list():
    require("admin")
    return jsonify(rows=[_public(d) for d in _col("hub_audit").find({}, {"_id": 0}).sort("createdAt", -1).limit(100)])
