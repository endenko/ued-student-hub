"""Khảo sát: ai hỏi được ai, mỗi người trả lời một lần, ẩn danh thật, cộng kết quả."""
import json
from datetime import date, timedelta

import db
from tests.test_hub_api import sign_in
from tests.test_hub_workflow import Base

QS = [{"kind": "one", "title": "Học buổi nào?", "options": ["Sáng", "Chiều"], "required": True},
      {"kind": "many", "title": "Cần gì?", "options": ["Sách", "Phòng", "Máy"]},
      {"kind": "scale", "title": "Hài lòng?"}, {"kind": "text", "title": "Góp ý"}]


def day(n):
    return (date.today() + timedelta(days=n)).isoformat()


class SurveyTests(Base):
    def setUp(self):
        for name in ("surveys", "survey_answers", "survey_done"):
            db.get_collection("hub_" + name).delete_many({})
        super().setUp()
        self.boss = sign_in("admin", "Quản trị")
        self.dt = sign_in("staff", "Cô Đào tạo", unit="ctsv")

    def make(self, who=None, **extra):
        return self.ok("POST", "surveys", who or self.dt, {"title": "Lịch học", "questions": QS, "until": day(7), **extra})

    def answer(self, s, who, status=201, **a):
        r = self.call("POST", f"surveys/{s['id']}/answer", who, {"answers": a})
        self.assertEqual(r.status_code, status, r.get_json())

    def titles(self, who):
        return [e["title"] for e in self.ok("GET", "inbox", who)["events"] if e["kind"] == "survey"]

    def crowd(self, n):
        rows = [{"id": f"K{i}", "name": f"Bạn {i}", "className": "24KS", "faculty": "Toán"} for i in range(n)]
        db.get_collection("hub_students").insert_many(rows) if hasattr(db.get_collection("hub_students"), "insert_many") else [db.get_collection("hub_students").insert_one(r) for r in rows]
        return [sign_in("student", f"Bạn {i}", studentId=f"K{i}") for i in range(n)]

    def test_who_asks_whom(self):
        self.assertEqual(self.call("POST", "surveys", self.an, {}).status_code, 403)
        gv = sign_in("lecturer", "Cô Hoa", classes=["24KS"])
        self.assertEqual(self.call("POST", "surveys", gv, {"title": "x", "questions": QS, "until": day(3)}).status_code, 403)
        s = self.make(gv, classes=["24ks"])
        k = self.crowd(1)[0]
        self.assertEqual(self.titles(k), ["Khảo sát mới: Lịch học"])
        self.assertEqual(self.titles(self.an), [])
        self.answer(s, self.an, 404, q1=0)
        self.assertEqual(self.call("GET", f"surveys/{s['id']}", self.dt).status_code, 404)
        self.assertEqual(self.ok("GET", f"surveys/{s['id']}", self.boss)["asked"], 1)

    def test_named_answers_can_change_and_missing_is_listed(self):
        k = self.crowd(2)
        s = self.make(classes=["24KS"])
        self.answer(s, k[0], 400, q2=[0])
        self.answer(s, k[0], 400, q1=5)
        self.answer(s, k[0], 400, q1=True)
        self.answer(s, k[0], q1=0, q2=[2, 0, 2], q3=4, q4=" Tốt ")
        self.answer(s, k[0], 200, q1=1, q3=5)
        self.assertEqual(self.titles(k[0]), [])
        d = self.ok("GET", f"surveys/{s['id']}", self.dt)
        self.assertEqual([r["counts"] for r in d["results"][:3]], [[0, 1], [0, 0, 0], [0, 0, 0, 0, 1]])
        self.assertEqual((d["answered"], d["asked"], [p["studentId"] for p in d["missing"]]), (1, 2, ["K1"]))
        self.assertEqual(self.ok("GET", "surveys", k[0])["surveys"][0]["answers"], {"q1": 1, "q3": 5})
        self.assertEqual(self.call("POST", f"surveys/{s['id']}", self.dt, {"title": "Khác", "questions": QS, "until": day(3)}).status_code, 409)

    def test_anonymous_is_really_anonymous(self):
        k = self.crowd(6)
        s = self.make(anonymous=True, share=True, classes=["24KS"])
        for who in k[:4]:
            self.answer(s, who, q1=0, q4="ý kiến")
        self.answer(s, k[0], 409, q1=1)
        d = self.ok("GET", f"surveys/{s['id']}", self.boss)
        self.assertTrue(d["hidden"] and not d["results"] and "people" not in d and "missing" not in d)
        self.answer(s, k[4], q1=1)
        d = self.ok("GET", f"surveys/{s['id']}", self.dt)
        self.assertEqual(d["results"][0]["counts"], [4, 1])
        for row in db.get_collection("hub_survey_answers").find({}):
            self.assertEqual(set(row) - {"_id"}, {"id", "surveyId", "answers", "expiresAt"})
            self.assertIsInstance(row.get("_id", ""), str)
            self.assertNotIn("K", json.dumps(row["answers"]))
        for row in db.get_collection("hub_survey_done").find({}):
            self.assertEqual(set(row) - {"_id"}, {"id", "surveyId", "studentId", "expiresAt"})
        self.ok("POST", f"surveys/{s['id']}", self.dt, {"close": True})
        self.answer(s, k[5], 409, q1=1)
        seen = self.ok("GET", "surveys", k[5])["surveys"][0]
        self.assertEqual(seen["results"][0]["counts"], [4, 1])
        self.assertNotIn("texts", json.dumps(seen))

    def test_remind_close_reopen_delete(self):
        k = self.crowd(1)[0]
        s = self.make()
        self.assertEqual(self.call("POST", f"surveys/{s['id']}", self.dt, {"remind": True}).status_code, 409)
        db.get_collection("hub_surveys").update_one({"id": s["id"]}, {"$set": {"createdAt": "2020-01-01T00:00:00+00:00"}})
        self.ok("POST", f"surveys/{s['id']}", self.dt, {"remind": True})
        self.assertEqual(self.titles(k), ["Nhắc bạn trả lời: Lịch học"])
        self.ok("POST", f"surveys/{s['id']}", self.dt, {"close": True})
        self.assertEqual(self.titles(k), [])
        self.assertTrue(self.ok("POST", f"surveys/{s['id']}", self.dt, {"until": day(9)})["open"])
        self.answer(s, k, q1=0)
        self.ok("DELETE", f"surveys/{s['id']}", self.dt)
        self.assertEqual(self.ok("GET", "surveys", k)["surveys"], [])
        self.assertEqual(db.get_collection("hub_survey_answers").count_documents({}), 0)

    def test_bad_forms(self):
        for extra in ({"questions": []}, {"questions": [{"kind": ["one"], "title": "x"}]}, {"questions": [{"kind": "one", "title": "x", "options": ["A", "A"]}]}, {"until": day(-1)}, {"until": day(400)}, {"title": ""}):
            self.assertEqual(self.call("POST", "surveys", self.dt, {"title": "x", "questions": QS, "until": day(3), **extra}).status_code, 400, extra)
