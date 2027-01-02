# -*- coding: utf-8 -*-
"""Điểm rèn luyện sau khi lớp trưởng chấm: giảng viên duyệt, phòng Công tác sinh viên tổng hợp.

Phiếu đi theo thứ tự: sent (đã gửi) -> reviewed (lớp đã chấm) -> approved (giảng viên đã duyệt).
Giảng viên trả lại thì phiếu thành returned, lớp chấm lại thì về reviewed. Đã duyệt thì khóa điểm.
"""
from __future__ import annotations

from datetime import timedelta

from flask import jsonify, request

from hub_auth import audit, class_key, require
from hub_core import HubError, _body, _col, _iso, _now, _public, _text, hub

# Phiếu đã duyệt giữ qua hết năm học sau để còn tính điểm năm.
APPROVED_DAYS = 400
# Trần từng ý của phiếu, khớp static/app/hub/drl-rubric.js (có kiểm thử đối chiếu).
RUBRIC_CAPS = {
    "b01": [[4, 2, 2, 6, 2, 4], [6, 4, 10, 5], [10, 6, 2, 2], [4, 10, 5, 4, 2], [3, 2, 3, 2]],
    "tt40": [[25], [20], [20], [15], [20]],
}


def read_scores(raw, rubric) -> dict:
    if not isinstance(raw, dict):
        raise HubError("Thiếu điểm từng mục.")
    out = {}
    for i, group in enumerate(RUBRIC_CAPS[rubric]):
        for j, cap in enumerate(group):
            key = f"p{i}_{j}"
            value = raw.get(key)
            if isinstance(value, bool) or not isinstance(value, int) or not 0 <= value <= cap:
                raise HubError(f"Mục {i + 1}.{j + 1} phải là số nguyên từ 0 đến {cap}.")
            out[key] = value
    return out


def read_discipline(value) -> int:
    return value if value in (0, 1, 2, 3, 4) and not isinstance(value, bool) else 0


def sheet_row(d) -> dict:
    """Dòng tóm tắt một phiếu. verified là phiếu gửi khi sinh viên đã đăng nhập."""
    final, review = d.get("final") or {}, d.get("review") or {}
    return {"id": d["id"], "name": d["name"], "studentId": d["studentId"], "className": d["className"], "faculty": d.get("faculty", ""),
            "term": d["term"], "rubric": d["rubric"], "status": d["status"], "verified": bool(d.get("accountId")),
            "discipline": final.get("discipline", d.get("discipline", 0)), "self": sum(d["student"].values()),
            "reviewed": sum(review["scores"].values()) if review else None, "reviewer": review.get("reviewer", ""),
            "final": sum(final["scores"].values()) if final else None, "approver": final.get("by", "")}


def _sheet_for(account, sheet_id) -> dict:
    doc = _col("hub_drl").find_one({"id": sheet_id}, {"_id": 0})
    if doc and (account["role"] == "admin" or doc["className"] in account.get("classes", [])):
        return doc
    raise HubError("Không tìm thấy phiếu trong lớp bạn phụ trách.", 404)


def _approve(account, doc, scores, discipline, note="") -> bool:
    """Mỗi sinh viên chỉ có một phiếu được duyệt trong một học kỳ."""
    col = _col("hub_drl")
    if col.find_one({"studentId": doc["studentId"], "term": doc["term"], "status": "approved", "id": {"$ne": doc["id"]}}, {"_id": 0, "id": 1}):
        raise HubError(f"{doc['name']} đã có một phiếu {doc['term']} được duyệt.", 409)
    final = {"scores": scores, "discipline": discipline, "note": note, "by": account["name"], "at": _iso()}
    # Điều kiện trạng thái nằm trong câu ghi, để hai người bấm cùng lúc không đè nhau.
    return col.update_one({"id": doc["id"], "status": doc["status"]}, {"$set": {"final": final, "status": "approved", "expiresAt": _now() + timedelta(days=APPROVED_DAYS)}}).matched_count == 1


@hub.get("/api/hub/class/conduct/<sheet_id>")
def conduct_open(sheet_id):
    account = require("lecturer", "admin")
    from hub_events import attended  # hub_events dùng hub_people, hub_people dùng tệp này
    doc = _sheet_for(account, sheet_id)
    return jsonify({**_public(doc), "events": attended(doc["studentId"], doc["term"]) if doc.get("accountId") else []})


@hub.post("/api/hub/class/conduct/<sheet_id>")
def conduct_decide(sheet_id):
    account = require("lecturer", "admin")
    doc, data = _sheet_for(account, sheet_id), _body()
    action = data.get("action")
    if action == "reopen":
        if doc["status"] != "approved":
            raise HubError("Phiếu này chưa được duyệt.", 409)
        reason = _text(data, "note", "lý do mở lại", 300, True)
        _col("hub_drl").update_one({"id": sheet_id}, {"$set": {"status": "reviewed" if doc.get("review") else "sent", "final": None}})
        audit(account, "Mở lại phiếu rèn luyện", f"{doc['name']} ({doc['studentId']}), {doc['term']}: {reason}")
        return jsonify(ok=True)
    if doc["status"] == "approved":
        raise HubError("Phiếu đã duyệt. Mở lại phiếu trước khi sửa.", 409)
    if action == "return":
        note = _text(data, "note", "lý do trả lại", 300, True)
        _col("hub_drl").update_one({"id": sheet_id}, {"$set": {"status": "returned", "returned": {"note": note, "by": account["name"], "at": _iso()}}})
        audit(account, "Trả lại phiếu rèn luyện", f"{doc['name']} ({doc['studentId']}), {doc['term']}")
        return jsonify(ok=True)
    if action != "approve":
        raise HubError("Chọn duyệt, trả lại hoặc mở lại.")
    if not _approve(account, doc, read_scores(data.get("scores"), doc["rubric"]), read_discipline(data.get("discipline")), _text(data, "note", "ghi chú", 300)):
        raise HubError("Phiếu vừa thay đổi. Tải lại trang rồi duyệt.", 409)
    audit(account, "Duyệt phiếu rèn luyện", f"{doc['name']} ({doc['studentId']}), {doc['term']}")
    return jsonify(ok=True)


@hub.post("/api/hub/class/conduct")
def conduct_approve_many():
    """Duyệt đúng theo điểm lớp chấm cho nhiều phiếu một lần."""
    account = require("lecturer")
    ids = _body().get("ids")
    if not isinstance(ids, list) or not 1 <= len(ids) <= 200 or not all(isinstance(i, str) for i in ids):
        raise HubError("Chọn từ 1 đến 200 phiếu.")
    done, failed = 0, []
    for sheet_id in ids:
        try:
            doc = _sheet_for(account, sheet_id)
            if doc["status"] != "reviewed":
                raise HubError(f"{doc['name']}: lớp chưa chấm xong.")
            done += _approve(account, doc, doc["review"]["scores"], doc.get("discipline", 0))
        except HubError as exc:
            failed.append(exc.message)
    if done:
        audit(account, "Duyệt phiếu rèn luyện", f"{done} phiếu theo điểm lớp chấm")
    return jsonify(approved=done, failed=failed)


@hub.get("/api/hub/staff/conduct")
def conduct_summary():
    """Bảng tổng hợp cho phòng Công tác sinh viên."""
    account = require("staff", "admin")
    if account["role"] == "staff" and account.get("unit") != "ctsv":
        raise HubError("Chỉ Phòng Công tác sinh viên xem bảng rèn luyện.", 403)
    col = _col("hub_drl")
    # Học kỳ của phiếu gửi gần nhất đứng đầu.
    terms = list(dict.fromkeys(d["term"] for d in col.find({}, {"_id": 0, "term": 1, "createdAt": 1}).sort("createdAt", -1)))[:40]
    term = request.args.get("term") or (terms[0] if terms else "")
    flt = {"term": term}
    if class_key(request.args.get("className")):
        flt["className"] = class_key(request.args.get("className"))
    rows = [sheet_row(d) for d in col.find(flt, {"_id": 0}).sort("className", 1).limit(10000)]
    size = {}
    for s in _col("hub_students").find({}, {"_id": 0, "className": 1}):
        size[s["className"]] = size.get(s["className"], 0) + 1
    return jsonify(term=term, terms=terms, rows=rows, classSize=size)
