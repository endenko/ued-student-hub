# -*- coding: utf-8 -*-
"""Hộp thông báo: những việc người khác vừa làm mà người dùng cần biết. Không lưu gì thêm, chỉ gom từ dữ liệu sẵn có.

Tiêu đề hiện cả trên màn hình khóa nên không bao giờ chứa nội dung trao đổi, chủ đề tư vấn hay điểm số.
"""
from __future__ import annotations

from datetime import timedelta

from flask import jsonify

import hub_events
import hub_surveys
import hub_theses
from hub_auth import class_key, current
from hub_core import _col, _iso, _now, hub
from hub_people import _scope, student_row, visible_notices

DAYS = 30
LIMIT = 40


def _event(kind, key, at, title, body, url) -> dict:
    return {"id": f"{kind}:{key}:{at}", "kind": kind, "at": at, "title": title, "body": body, "url": url}


def _when(at) -> str:
    return f"{at[11:16]} ngày {int(at[8:10])}/{int(at[5:7])}"


def _meeting(case, for_student) -> list:
    m = case.get("meeting") or {}
    if not m.get("setAt") or m.get("setBy") == ("student" if for_student else "lecturer"):
        return []
    text = {("proposed", True): "Giảng viên hẹn gặp bạn", ("cancelled", True): "Giảng viên đã hủy buổi hẹn",
            ("accepted", False): f"{case['studentName']} nhận lịch hẹn", ("declined", False): f"{case['studentName']} báo bận giờ hẹn"}.get((m["state"], for_student))
    url = f"#support?id={case['id']}" if for_student else f"#advisor?tab=cases&id={case['id']}"
    return [_event("meet", case["id"], m["setAt"], text, f"Lúc {_when(m['at'])}, {m['place']}.", url)] if text else []


def _student(account, since) -> list:
    out = []
    for c in _col("hub_cases").find({"studentId": account["studentId"], "updatedAt": {"$gte": since}}, {"_id": 0}).sort("updatedAt", -1).limit(30):
        url = f"#support?id={c['id']}"
        out += [_event("case", c["id"], m["at"], f"{m['by']} nhắn cho bạn", "Mở app để đọc và trả lời.", url)
                for m in c["messages"] if m["role"] != "student" and not m.get("private")]
        out += [_event("task", f"{c['id']}:{p['id']}", p["at"], f"{p['by']} giao cho bạn một việc", f"Hạn {p['due'][8:10]}/{p['due'][5:7]}." if p.get("due") else "Mở app để xem.", url)
                for p in c.get("plan") or [] if p.get("at") and not p["done"]]
        out += _meeting(c, True)
    name = class_key(student_row(account["studentId"]).get("className"))
    for r in _col("hub_rolls").find({"className": name}, {"_id": 0}).sort("createdAt", -1).limit(1) if name else []:
        if r["until"] > _iso() and not _col("hub_roll_marks").find_one({"id": f"{r['id']}:{account['studentId']}"}):
            out.append(_event("roll", r["id"], r["createdAt"], "Lớp đang điểm danh", "Mở app để nhập mã giảng viên đang chiếu.", "#rollcall"))
    out += [_event("event", f"{what}:{key}", at, title, body, f"#events?id={key}") for what, key, at, title, body in hub_events.news(account, since)]
    out += [_event("survey", key, at, title, body, f"#surveys?id={key}") for key, at, title, body in hub_surveys.news(account)]
    out += [_event("thesis", key, at, title, body, f"#thesis?sent={key}") for key, at, title, body in hub_theses.news(account, since)]
    mine = {"accountId": account["id"]}
    for t in _col("hub_tickets").find({**mine, "status": "answered"}, {"_id": 0}).sort("createdAt", -1).limit(30):
        out.append(_event("ticket", t["id"], t["answer"]["at"], "Câu hỏi của bạn đã có trả lời", "Mở mục Trợ lý để đọc.", "#assistant"))
    for d in _col("hub_cv").find({**mine, "status": {"$in": ["done", "revoked"]}}, {"_id": 0}).sort("createdAt", -1).limit(20):
        done = d["status"] == "done"
        out.append(_event("cv", d["id"], d["decidedAt"], "Trường đã duyệt hồ sơ năng lực" if done else "Trường thu hồi một xác nhận hồ sơ", "Mở Hồ sơ năng lực để xem.", "#portfolio"))
    for s in _col("hub_drl").find({**mine, "status": {"$in": ["approved", "returned"]}}, {"_id": 0}).sort("createdAt", -1).limit(10):
        ok = s["status"] == "approved"
        out.append(_event("drl", s["id"], s["final" if ok else "returned"]["at"], "Phiếu rèn luyện đã được duyệt" if ok else "Phiếu rèn luyện được trả lại lớp", f"{s['term']}.", "#conduct"))
    return out


def _lecturer(account, since) -> list:
    out = []
    for c in _col("hub_cases").find({**_scope(account), "updatedAt": {"$gte": since}}, {"_id": 0}).sort("updatedAt", -1).limit(60):
        asked = [m for m in c["messages"] if m["role"] == "student"]
        if asked:
            out.append(_event("case", c["id"], asked[-1]["at"], f"{c['studentName']} nhắn cho thầy cô", f"Lớp {c['className']}.", f"#advisor?tab=cases&id={c['id']}"))
        out += _meeting(c, False)
    return out + [_event("thesis", key, at, title, body, f"#advisor?tab=theses&id={key}") for key, at, title, body in hub_theses.news(account, since)]


@hub.get("/api/hub/inbox")
def inbox():
    account = current()
    since = (_now() - timedelta(days=DAYS)).isoformat(timespec="seconds")
    role = account["role"] if account and not account.get("mustChange") else ""
    rows = _student(account, since) if role == "student" else _lecturer(account, since) if role == "lecturer" else []
    home = {"lecturer": "#advisor?tab=notices", "admin": "#school?tab=process", "staff": "#school"}.get(role, "#support" if role else "#inbox")
    rows += [{**_event("notice", n["id"], n["createdAt"], n["title"], f"{n['by']} đăng cho {'lớp ' + n['className'] if n.get('className') else 'giảng viên' if n.get('forLecturers') else 'bạn' if n.get('to') else 'toàn trường'}.", home), "text": n["text"][:600]}
             for n in visible_notices(account) if not (account and n["accountId"] == account["id"])]
    rows = sorted((r for r in rows if r["at"] >= since), key=lambda r: r["at"], reverse=True)[:LIMIT]
    return jsonify(events=rows, now=_iso(), signed=bool(role))
