# -*- coding: utf-8 -*-
"""Khảo sát: Nhà trường và giảng viên hỏi, sinh viên trả lời trong app, kết quả tự cộng.

Khảo sát ẩn danh tách hai sổ: một sổ ghi ai đã trả lời (để mỗi người chỉ gửi một lần), một sổ ghi câu trả lời không kèm mã sinh viên,
giờ gửi hay số thứ tự. Không sổ nào nối được sang sổ kia, kể cả với người quản trị cơ sở dữ liệu.
"""
from __future__ import annotations

import re
import secrets
from datetime import date, timedelta

from flask import jsonify
from pymongo.errors import DuplicateKeyError

from hub_auth import audit, class_key, current, require
from hub_core import OFFICES, VN, HubError, _body, _col, _iso, _new, _now, _text, hub, one_of
from hub_people import student_row

KINDS = {"one", "many", "scale", "text"}
MAX_Q, MAX_OPT, LIST = 20, 12, 200
MIN_ANON = 5  # ít hơn thì đoán được ai trả lời gì
DAYS = 500
PUBLIC = ("id", "title", "text", "questions", "anonymous", "share", "until", "classes", "faculty", "by", "unit", "createdAt")


def _today() -> str:
    return _now().astimezone(VN).date().isoformat()


def _open(s) -> bool:
    return not s.get("closedAt") and s["until"] >= _today()


def _invited(s, row) -> bool:
    if s["classes"]:
        return class_key(row.get("className")) in s["classes"]
    return not s["faculty"] or s["faculty"].casefold() == " ".join(str(row.get("faculty") or "").split()).casefold()


def _managed(account, survey_id) -> dict:
    s = _col("hub_surveys").find_one({"id": str(survey_id), **({} if account["role"] == "admin" else {"accountId": account["id"]})}, {"_id": 0})
    if not s:
        raise HubError("Không tìm thấy khảo sát này.", 404)
    return s


def _brief(s) -> dict:
    return {**{k: s.get(k) for k in PUBLIC}, "open": _open(s)}


def _people(s) -> list:
    """Sinh viên được hỏi, theo dữ liệu Nhà trường đã nhập."""
    query = {"className": {"$in": s["classes"]}} if s["classes"] else {}
    rows = _col("hub_students").find(query, {"_id": 0, "id": 1, "name": 1, "className": 1, "faculty": 1})
    return [r for r in rows if _invited(s, r)]


# ---------- kết quả ----------
def _tally(s, rows) -> list:
    out = []
    for q in s["questions"]:
        given = [r["answers"][q["id"]] for r in rows if q["id"] in r["answers"]]
        item = {"id": q["id"], "n": len(given)}
        if q["kind"] == "text":
            item["texts"] = sorted(given, key=str.casefold)  # xếp theo chữ, không theo lúc gửi
        elif q["kind"] == "scale":
            item["counts"] = [given.count(v) for v in range(1, 6)]
            item["mean"] = round(sum(given) / len(given), 2) if given else None
        else:
            item["counts"] = [sum(i in (g if isinstance(g, list) else [g]) for g in given) for i in range(len(q["options"]))]
        out.append(item)
    return out


def _answers(survey_id) -> list:
    return list(_col("hub_survey_answers").find({"surveyId": survey_id}, {"_id": 0}))


def _detail(s) -> dict:
    rows = _answers(s["id"])
    people = _people(s)
    hide = s["anonymous"] and len(rows) < MIN_ANON
    out = {**_brief(s), "answered": len(rows), "asked": len(people), "remindedAt": s.get("remindedAt", ""), "closedAt": s.get("closedAt", ""),
           "hidden": hide, "need": MIN_ANON, "results": [] if hide else _tally(s, rows)}
    if not s["anonymous"]:
        done = {r["studentId"] for r in rows}
        out["people"] = sorted(({k: r[k] for k in ("studentId", "name", "className", "answers", "at")} for r in rows), key=lambda r: (r["className"], r["studentId"]))
        out["missing"] = sorted(({"studentId": p["id"], "name": p["name"], "className": p.get("className") or ""} for p in people if p["id"] not in done), key=lambda r: (r["className"], r["studentId"]))[:1000]
    return out


# ---------- sinh viên ----------
@hub.get("/api/hub/surveys")
def surveys_list():
    account = require("student")
    sid = account["studentId"]
    row = student_row(sid)
    done = {d["surveyId"] for d in _col("hub_survey_done").find({"studentId": sid}, {"_id": 0, "surveyId": 1})}
    out = []
    for s in _col("hub_surveys").find({}, {"_id": 0}).sort("createdAt", -1).limit(LIST):
        mine = s["id"] in done
        if not (mine or _invited(s, row)) or not (_open(s) or mine or s["share"]):
            continue
        item = {**_brief(s), "done": mine}
        if mine and not s["anonymous"] and _open(s):
            item["answers"] = (_col("hub_survey_answers").find_one({"id": f"{s['id']}:{sid}"}, {"_id": 0}) or {}).get("answers")
        if s["share"] and not _open(s):
            rows = _answers(s["id"])
            if len(rows) >= MIN_ANON:
                item["results"] = [{k: v for k, v in r.items() if k != "texts"} for r in _tally(s, rows)]
                item["answered"] = len(rows)
        out.append(item)
    return jsonify(surveys=out)


def _check(s, raw) -> dict:
    if not isinstance(raw, dict):
        raise HubError("Câu trả lời không hợp lệ.")
    out = {}
    for n, q in enumerate(s["questions"], 1):
        v = raw.get(q["id"])
        if q["kind"] == "text":
            v = v.strip() if isinstance(v, str) else None
            if v and len(v) > 2000:
                raise HubError(f"Câu {n}: viết tối đa 2000 ký tự.")
        elif q["kind"] == "many":
            if v is not None and (not isinstance(v, list) or any(type(i) is not int or not 0 <= i < len(q["options"]) for i in v)):
                raise HubError(f"Câu {n}: lựa chọn không hợp lệ.")
            v = sorted(set(v or []))
        elif v is not None and (type(v) is not int or v not in (range(1, 6) if q["kind"] == "scale" else range(len(q["options"])))):
            raise HubError(f"Câu {n}: lựa chọn không hợp lệ.")
        if v is None or v == "" or v == []:
            if q["required"]:
                raise HubError(f"Câu {n} cần trả lời.")
            continue
        out[q["id"]] = v
    if not out:
        raise HubError("Bạn chưa trả lời câu nào.")
    return out


@hub.post("/api/hub/surveys/<survey_id>/answer")
def surveys_answer(survey_id):
    account = require("student")
    sid = account["studentId"]
    s = _col("hub_surveys").find_one({"id": str(survey_id)}, {"_id": 0})
    row = student_row(sid)
    if not s or not _invited(s, row):
        raise HubError("Không tìm thấy khảo sát này, hoặc khảo sát không hỏi lớp bạn.", 404)
    if not _open(s):
        raise HubError("Khảo sát này đã đóng.", 409)
    answers = _check(s, _body(64 * 1024).get("answers"))
    ticket = {"id": f"{s['id']}:{sid}", "surveyId": s["id"], "studentId": sid, "expiresAt": s["expiresAt"]}
    first = True
    try:
        _col("hub_survey_done").insert_one(dict(ticket))
    except DuplicateKeyError:
        first = False
    store = _col("hub_survey_answers")
    if s["anonymous"]:
        if not first:
            raise HubError("Bạn đã trả lời khảo sát này rồi.", 409)
        # _id mặc định của MongoDB chứa giờ gửi, nên thay bằng chuỗi ngẫu nhiên.
        token = secrets.token_urlsafe(16)
        try:
            store.insert_one({"_id": token, "id": token, "surveyId": s["id"], "answers": answers, "expiresAt": s["expiresAt"]})
        except Exception:
            _col("hub_survey_done").delete_many({"id": ticket["id"]})
            raise
    else:
        store.update_one({"id": ticket["id"]}, {"$set": {**ticket, "name": row.get("name") or account["name"], "className": class_key(row.get("className")), "answers": answers, "at": _iso()}}, upsert=True)
    return jsonify(ok=True), 201 if first else 200


# ---------- người hỏi ----------
def _questions(raw) -> list:
    if not isinstance(raw, list) or not 1 <= len(raw) <= MAX_Q:
        raise HubError(f"Khảo sát cần từ 1 đến {MAX_Q} câu hỏi.")
    out = []
    for n, q in enumerate(raw, 1):
        if not isinstance(q, dict) or not one_of(q.get("kind"), KINDS):
            raise HubError(f"Câu {n}: chọn kiểu câu hỏi.")
        item = {"id": f"q{n}", "kind": q["kind"], "title": _text(q, "title", f"nội dung câu {n}", 300, True), "required": q.get("required") is True}
        if q["kind"] in ("one", "many"):
            options = q.get("options")
            options = list(dict.fromkeys(" ".join(o.split())[:160] for o in options if isinstance(o, str) and o.strip())) if isinstance(options, list) else []
            if not 2 <= len(options) <= MAX_OPT:
                raise HubError(f"Câu {n}: cần từ 2 đến {MAX_OPT} lựa chọn khác nhau.")
            item["options"] = options
        out.append(item)
    return out


def _until(data) -> str:
    raw = data.get("until")
    try:
        day = date.fromisoformat(raw) if isinstance(raw, str) and re.fullmatch(r"\d{4}-\d\d-\d\d", raw) else None
    except ValueError:
        day = None
    today = date.fromisoformat(_today())
    if not day or not today <= day <= today + timedelta(days=180):
        raise HubError("Hạn trả lời phải từ hôm nay tới 180 ngày nữa.")
    return day.isoformat()


def _fields(data, account) -> dict:
    text = data.get("text")
    text = text.strip() if isinstance(text, str) else ""
    if len(text) > 1000:
        raise HubError("Lời giới thiệu dài quá 1000 ký tự.")
    raw = data.get("classes") or []
    if not isinstance(raw, list) or len(raw) > 60:
        raise HubError("Danh sách lớp không hợp lệ.")
    classes = sorted({class_key(c) for c in raw} - {""})
    faculty = _text(data, "faculty", "khoa", 80)
    if account["role"] == "lecturer":
        if not classes or not set(classes) <= set(account.get("classes") or []):
            raise HubError("Giảng viên hỏi ý kiến lớp mình phụ trách.", 403)
    return {"title": _text(data, "title", "tên khảo sát", 160, True), "text": text, "questions": _questions(data.get("questions")), "until": _until(data),
            "anonymous": data.get("anonymous") is True, "share": data.get("share") is True, "classes": classes, "faculty": "" if classes else faculty}


@hub.get("/api/hub/surveys/manage")
def surveys_manage():
    account = require("admin", "staff", "lecturer")
    rows = list(_col("hub_surveys").find({} if account["role"] == "admin" else {"accountId": account["id"]}, {"_id": 0}).sort("createdAt", -1).limit(LIST))
    counts = {s["id"]: _col("hub_survey_answers").count_documents({"surveyId": s["id"]}) for s in rows}
    faculties = [] if account["role"] == "lecturer" else sorted(f for f in _col("hub_students").distinct("faculty") if f)
    return jsonify(faculties=faculties, surveys=[{**_brief(s), "answered": counts[s["id"]]} for s in rows])


@hub.post("/api/hub/surveys")
def surveys_create():
    account = require("admin", "staff", "lecturer")
    s = {"id": secrets.token_urlsafe(9), "accountId": account["id"], "by": account["name"], "unit": OFFICES.get(account.get("unit"), ""), "closedAt": "", "remindedAt": "", **_fields(_body(128 * 1024), account)}
    _new(_col("hub_surveys"), s, days=DAYS)
    audit(account, "đăng khảo sát", s["title"])
    return jsonify(_detail(s)), 201


@hub.get("/api/hub/surveys/<survey_id>")
def surveys_show(survey_id):
    return jsonify(_detail(_managed(require("admin", "staff", "lecturer"), survey_id)))


@hub.post("/api/hub/surveys/<survey_id>")
def surveys_change(survey_id):
    """Đóng, mở lại với hạn mới, nhắc người chưa trả lời, hoặc sửa khi chưa ai trả lời."""
    account = require("admin", "staff", "lecturer")
    s = _managed(account, survey_id)
    data = _body(128 * 1024)
    if data.get("close") is True:
        change = {"closedAt": _iso()}
    elif data.get("remind") is True:
        if not _open(s):
            raise HubError("Khảo sát này đã đóng.", 409)
        if (s.get("remindedAt") or s["createdAt"])[:10] == _iso()[:10]:
            raise HubError("Mỗi ngày chỉ nhắc một lần. Mai bạn nhắc lại nhé.", 409)
        change = {"remindedAt": _iso()}
    elif "questions" not in data and "until" in data:
        change = {"until": _until(data), "closedAt": ""}
    else:
        if _col("hub_survey_answers").count_documents({"surveyId": s["id"]}):
            raise HubError("Đã có người trả lời nên không sửa câu hỏi được nữa. Hãy đăng một khảo sát mới.", 409)
        change = _fields(data, account)
    _col("hub_surveys").update_one({"id": s["id"]}, {"$set": change})
    audit(account, "sửa khảo sát", s["title"])
    return jsonify(_detail({**s, **change}))


@hub.delete("/api/hub/surveys/<survey_id>")
def surveys_delete(survey_id):
    account = require("admin", "staff", "lecturer")
    s = _managed(account, survey_id)
    _col("hub_surveys").delete_many({"id": s["id"]})
    for name in ("hub_survey_answers", "hub_survey_done"):
        _col(name).delete_many({"surveyId": s["id"]})
    audit(account, "xóa khảo sát", s["title"])
    return jsonify(ok=True)


def news(account) -> list:
    """(khóa, lúc, tiêu đề, nội dung) cho hộp thông báo: khảo sát đang mở mà sinh viên chưa trả lời."""
    rows = [s for s in _col("hub_surveys").find({"until": {"$gte": _today()}}, {"_id": 0}).sort("createdAt", -1).limit(LIST) if _open(s)]
    if not rows:
        return []
    sid = account["studentId"]
    done = {d["surveyId"] for d in _col("hub_survey_done").find({"studentId": sid}, {"_id": 0, "surveyId": 1})}
    row = student_row(sid)
    return [(s["id"], s.get("remindedAt") or s["createdAt"], f"{'Nhắc bạn trả lời' if s.get('remindedAt') else 'Khảo sát mới'}: {s['title']}",
             f"{len(s['questions'])} câu{', ẩn danh' if s['anonymous'] else ''}. Trả lời trước hết ngày {int(s['until'][8:])}/{int(s['until'][5:7])}.")
            for s in rows if s["id"] not in done and _invited(s, row)]
