"""Các bước công việc đi hết vòng: rèn luyện, tư vấn, câu hỏi, dữ liệu lớp, API mã sinh viên."""
import http.server
import json
import os
import threading
import unittest
from datetime import datetime, timedelta, timezone
from unittest.mock import patch

import db
import hub
import hub_core
import student_directory
from app import app, limiter
from tests.test_hub_api import FULL, sign_in
from tests.test_hub_roles import student

TERM = "Học kỳ 1, 2026-2027"


def vn(**delta):
    return (datetime.now(hub_core.VN) + timedelta(**delta)).strftime("%Y-%m-%dT%H:%M")


class Base(unittest.TestCase):
    def setUp(self):
        limiter.enabled = False
        self.addCleanup(setattr, limiter, "enabled", True)
        for name in ("accounts", "sessions", "students", "cases", "notices", "audit", "drl", "cv", "tickets", "events", "event_regs"):
            db.get_collection("hub_" + name).delete_many({})
        self.c = app.test_client()
        self.admin = sign_in("admin", "Quản trị")
        self.hoa = sign_in("lecturer", "Cô Hoa", classes=["24SPT1"])
        self.nam = sign_in("lecturer", "Thầy Nam", classes=["24SPV1"])
        self.an = sign_in("student", "Lê An", studentId="A1")
        self.load([student("A1", "24SPT1", "high"), student("A2", "24SPT1"), student("B1", "24SPV1")])

    def load(self, rows, **extra):
        return self.call("POST", "admin/students", self.admin, {"students": rows, "last": True, **extra}).json

    def call(self, method, url, who=None, body=None, key=None):
        head = {**(who or {}), **({"X-Hub-Key": key} if key else {})}
        return self.c.open("/api/hub/" + url, method=method, json=body, headers=head)

    def ok(self, *args, **kw):
        res = self.call(*args, **kw)
        self.assertLess(res.status_code, 300, res.json)
        return res.json


class ConductTests(Base):
    def send(self, who=None, **extra):
        return self.call("POST", "drl", who or self.an, {"name": "X", "studentId": "Y", "rubric": "b01", "term": TERM, "scores": FULL, **extra})

    def test_lecturer_approval_locks_the_sheet(self):
        made = self.send().json
        url, mine = "drl/" + made["id"], "class/conduct/" + made["id"]
        self.ok("POST", url + "/review", None, {"scores": {**FULL, "p0_0": 2}, "reviewer": "Lớp trưởng"}, key=made["reviewKey"])
        self.assertEqual(self.call("GET", mine, self.nam).status_code, 404, "giảng viên lớp khác")
        self.assertEqual(self.call("POST", mine, self.an, {"action": "approve"}).status_code, 403)
        self.assertEqual(self.call("POST", mine, self.hoa, {"action": "approve", "scores": {**FULL, "p0_0": 9}}).status_code, 400)
        self.ok("POST", mine, self.hoa, {"action": "approve", "scores": {**FULL, "p0_0": 1}, "discipline": 1})
        seen = self.ok("GET", url, self.an)
        self.assertEqual((seen["status"], seen["final"]["scores"]["p0_0"], seen["final"]["discipline"], seen["final"]["by"]), ("approved", 1, 1, "Cô Hoa"))
        self.assertEqual(self.call("POST", url + "/review", None, {"scores": FULL, "reviewer": "LT"}, key=made["reviewKey"]).status_code, 409)
        self.assertEqual(self.call("DELETE", url, self.an).status_code, 409)
        self.assertEqual(self.send().status_code, 409)
        self.assertEqual(self.call("POST", mine, self.hoa, {"action": "reopen"}).status_code, 400, "mở lại phải có lý do")
        self.ok("POST", mine, self.hoa, {"action": "reopen", "note": "Bổ sung minh chứng"})
        self.assertEqual(self.send().status_code, 201)

    def test_resending_replaces_the_open_sheet_of_the_same_term(self):
        first, second = self.send().json, self.send().json
        self.assertEqual(self.call("GET", "drl/" + first["id"], self.an).status_code, 404)
        self.send(term="Học kỳ 2, 2026-2027")
        self.assertEqual({r["id"] for r in self.ok("GET", "class", self.hoa)["conduct"]} & {second["id"]}, {second["id"]})
        self.assertEqual(len(self.ok("GET", "mine", self.an)["drl"]), 2)

    def test_returned_sheet_goes_back_to_the_class(self):
        made = self.send().json
        mine = "class/conduct/" + made["id"]
        self.assertEqual(self.call("POST", mine, self.hoa, {"action": "return"}).status_code, 400)
        self.ok("POST", mine, self.hoa, {"action": "return", "note": "Chấm lại mục I"})
        self.assertEqual(self.ok("GET", "drl/" + made["id"], None, key=made["reviewKey"])["returned"]["note"], "Chấm lại mục I")
        self.ok("POST", f"drl/{made['id']}/review", None, {"scores": FULL, "reviewer": "LT"}, key=made["reviewKey"])
        self.assertEqual(self.ok("GET", "class", self.hoa)["conduct"][0]["status"], "reviewed")

    def test_bulk_approval_takes_only_reviewed_sheets_once_per_student(self):
        a = self.send().json
        b = self.c.post("/api/hub/drl", json={"name": "Mạo danh", "studentId": "a 1", "className": "24spt1", "rubric": "b01", "term": TERM, "scores": FULL}).json
        for s in (a, b):
            self.ok("POST", f"drl/{s['id']}/review", None, {"scores": FULL, "reviewer": "LT"}, key=s["reviewKey"])
        c = self.c.post("/api/hub/drl", json={"name": "SV A2", "studentId": "A2", "className": "24SPT1", "rubric": "b01", "term": TERM, "scores": FULL}).json
        got = self.ok("POST", "class/conduct", self.hoa, {"ids": [a["id"], b["id"], c["id"]]})
        self.assertEqual((got["approved"], len(got["failed"])), (1, 2))
        ctsv, other = sign_in("staff", "C", unit="ctsv"), sign_in("staff", "D", unit="dao-tao")
        self.assertEqual(self.call("GET", "staff/conduct", other).status_code, 403)
        table = self.ok("GET", "staff/conduct", ctsv)
        self.assertEqual((table["term"], len(table["rows"]), table["classSize"]["24SPT1"]), (TERM, 3, 2))
        self.assertEqual({r["id"]: r["verified"] for r in table["rows"]}[b["id"]], False)


class CaseTests(Base):
    def case(self):
        return self.ok("POST", "cases", self.an, {"topic": "hoc-tap", "text": "Em cần tư vấn"})["id"]

    def test_meeting_must_be_ahead_and_not_overlap(self):
        one = "cases/" + self.case()
        two = "cases/" + self.ok("POST", "cases", self.hoa, {"studentId": "a2", "topic": "khac", "text": "Chào em"})["id"]
        meet = lambda url, at: self.call("POST", url, self.hoa, {"meeting": {"at": at, "place": "A5"}})
        self.assertEqual(meet(one, vn(hours=-1)).status_code, 400)
        self.assertEqual(meet(one, vn(days=1)).status_code, 200)
        self.assertEqual(meet(two, vn(days=1, minutes=20)).status_code, 409)
        self.assertEqual(meet(two, vn(days=1, minutes=40)).status_code, 200)
        self.assertEqual(meet(one, vn(days=1, minutes=5)).status_code, 200, "dời lịch của chính cuộc này")

    def test_past_meeting_comes_back_to_the_lecturer(self):
        url = "cases/" + self.case()
        self.ok("POST", url, self.hoa, {"meeting": {"at": vn(days=1), "place": "A5"}})
        self.assertEqual(self.call("POST", url, self.hoa, {"meeting": "done"}).status_code, 409, "chưa tới giờ")
        doc = db.get_collection("hub_cases").find_one({"id": url[6:]})
        db.get_collection("hub_cases").update_one({"id": url[6:]}, {"$set": {"meeting": {**doc["meeting"], "at": vn(hours=-2)}}})
        self.assertEqual(self.call("POST", url, self.an, {"meeting": "accepted"}).status_code, 409)
        row = self.ok("GET", "cases", self.hoa)["cases"][0]
        self.assertEqual((row["waiting"], row["meetingPassed"]), ("lecturer", True))
        self.assertEqual(self.ok("GET", "admin/report", self.admin)["cases"]["waitingLecturer"], 1)
        self.assertEqual(self.ok("POST", url, self.hoa, {"meeting": "done", "text": "Đã thống nhất kế hoạch"})["meeting"]["state"], "done")
        self.assertEqual(self.call("POST", url, self.an, {"meeting": "accepted"}).status_code, 409)

    def test_open_case_follows_the_student_to_the_new_class(self):
        self.case()
        self.load([student("A1", "24SPV1")])
        self.assertEqual(self.ok("GET", "cases", self.hoa)["cases"], [])
        self.assertEqual(len(self.ok("GET", "cases", self.nam)["cases"]), 1)

    def test_class_without_a_lecturer_is_reported_not_silent(self):
        self.assertEqual(self.ok("GET", "cases", self.an)["lecturers"], ["Cô Hoa"])
        got = self.load([student("A1", "24XYZ")])
        self.assertEqual(got["unassigned"], ["24XYZ"])
        self.assertEqual(self.call("POST", "cases", self.an, {"topic": "khac", "text": "Có ai không ạ"}).status_code, 409)
        self.assertEqual(self.ok("GET", "admin/report", self.admin)["unassigned"], [{"name": "24XYZ", "total": 1}])


class DataTests(Base):
    def test_reimporting_the_same_term_keeps_the_trend(self):
        self.load([student("A1", "24SPT1", "ok")], asOf="2026-2027__hk1")
        self.load([student("A1", "24SPT1", "ok")], asOf="2026-2027__hk1")
        self.assertEqual(self.ok("GET", "admin/report", self.admin)["students"]["better"], 1)
        self.load([student("A1", "24SPT1", "ok")], asOf="2026-2027__hk2")
        self.assertEqual(self.ok("GET", "admin/report", self.admin)["students"]["better"], 0)

    def test_students_missing_from_the_new_file_are_listed_then_removed(self):
        got = self.load([student("A1", "24SPT1")])
        self.assertEqual([m["id"] for m in got["missing"]], ["A2"], "lớp không có trong tệp thì không báo")
        self.assertEqual(self.ok("POST", "admin/students/remove", self.admin, {"ids": ["A2"]})["removed"], 1)

    def test_one_account_per_student_id_however_it_is_typed(self):
        make = lambda **a: self.call("POST", "admin/accounts", self.admin, {"accounts": [{"role": "student", "name": "SV", **a}]})
        self.assertEqual(make(login="b1").json["created"][0]["studentId"], "B1")
        self.assertIn("đã có tài khoản", make(login="khac", studentId=" b 1").json["failed"][0]["error"])
        got = self.ok("POST", "admin/accounts", self.admin, {"accounts": [{"role": "lecturer", "name": "GV", "login": "gv9", "classes": ["24SPT1", "24SPTT"]}]})
        self.assertEqual(got["unknownClasses"], ["24SPTT"])

    def test_notice_disappears_for_students_after_its_date(self):
        self.assertEqual(self.call("POST", "notices", self.hoa, {"className": "24SPT1", "title": "Cũ", "until": "2020-01-01"}).status_code, 400)
        self.assertEqual(self.call("POST", "notices", self.admin, {"className": "24SPTT", "title": "Gõ sai lớp"}).status_code, 400)
        self.ok("POST", "notices", self.hoa, {"className": "24SPT1", "title": "Họp lớp", "until": hub_core.vn_today()})
        self.assertEqual(len(self.ok("GET", "notices", self.an)["notices"]), 1)
        db.get_collection("hub_notices").update_one({"title": "Họp lớp"}, {"$set": {"until": "2020-01-01"}})
        self.assertEqual(self.ok("GET", "notices", self.an)["notices"], [])
        self.assertTrue(self.ok("GET", "notices", self.hoa)["notices"][0]["expired"])

    def test_working_days_skip_the_weekend(self):
        friday = "2026-12-25T10:00:00+00:00"
        self.assertEqual(hub_core.working_days(friday, datetime(2026, 12, 28, 10, tzinfo=timezone.utc)), 1)
        self.assertEqual(hub_core.working_days("2026-12-24T18:00:00+00:00", datetime(2026, 12, 25, 3, tzinfo=timezone.utc)), 0, "đã là ngày 25 ở Việt Nam")


class TicketTests(Base):
    def test_move_follow_up_and_no_silent_overwrite(self):
        made = self.ok("POST", "tickets", self.an, {"question": "Em nộp học phí ở đâu ạ", "office": "dao-tao", "name": "Giả", "studentId": "ZZ"})
        url = "staff/tickets/" + made["id"]
        a, b = sign_in("staff", "A", unit="dao-tao"), sign_in("staff", "B", unit="tai-chinh")
        self.assertEqual(self.call("POST", url + "/move", b, {"office": "tai-chinh"}).status_code, 404)
        self.ok("POST", url + "/move", a, {"office": "tai-chinh", "note": "Thuộc phòng Tài chính"})
        self.assertEqual(self.call("POST", url, a, {"text": "Trễ rồi"}).status_code, 404)
        mark = next(t for t in self.ok("GET", "staff/queue", b)["tickets"] if t["id"] == made["id"])["mark"]
        self.ok("POST", url, b, {"text": "Nộp qua ngân hàng", "seen": mark})
        self.assertEqual(self.call("POST", url, b, {"text": "Ghi đè", "seen": mark}).status_code, 409)
        self.assertEqual(self.call("POST", url + "/move", b, {"office": "ctsv"}).status_code, 409)
        # Máy khác, chỉ cần đăng nhập
        got = self.ok("POST", "tickets/" + made["id"], self.an, {"text": "Hạn đến ngày nào ạ"})
        self.assertEqual(([t["role"] for t in got["turns"]], got["answer"], got["status"]), (["staff", "student"], None, "open"))
        self.assertEqual((got["name"], got["studentId"]), ("Lê An", "A1"))
        self.assertEqual(self.call("POST", "tickets/" + made["id"], sign_in("student", "Khác", studentId="Q9"), {"text": "Xem trộm"}).status_code, 404)

    def test_anonymous_question_is_not_tied_to_the_account(self):
        self.ok("POST", "tickets", self.an, {"question": "Em hỏi ẩn danh việc này", "anonymous": True})
        self.assertEqual(self.ok("GET", "mine", self.an)["tickets"], [])
        self.assertNotIn("accountId", db.get_collection("hub_tickets").find_one({"anonymous": True}))


class FakeApi(http.server.BaseHTTPRequestHandler):
    seen = []

    def do_GET(self):
        FakeApi.seen.append((self.path, self.headers.get("X-Api-Key")))
        code = 200 if self.path == "/sv/A1" else 200 if self.path in ("/sv/N77", "/sv/N88") else 503 if self.path == "/sv/ERR" else 404
        self.send_response(code)
        self.end_headers()
        self.wfile.write(json.dumps({"data": {"ho_ten": "Ngô  Bảy", "lop": "24 spt1", "khoa": "Toán"}}).encode())

    def log_message(self, *_args):
        pass


class DirectoryTests(Base):
    def setUp(self):
        super().setUp()
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), FakeApi)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        FakeApi.seen.clear()
        student_directory._cache.clear()
        self.env = {"STUDENT_API_URL": f"http://127.0.0.1:{server.server_port}/sv/{{id}}", "STUDENT_API_KEY": "khoa-thu", "STUDENT_API_HEADER": "X-Api-Key",
                    "STUDENT_API_FIELDS": '{"name": "data.ho_ten", "className": "data.lop", "faculty": "data.khoa"}'}

    def test_without_an_api_the_imported_data_answers(self):
        self.assertFalse(self.ok("GET", "status")["studentApi"])
        self.assertEqual(self.ok("GET", "students/a1", self.hoa)["className"], "24SPT1")
        self.assertEqual(self.call("GET", "students/B1", self.hoa).status_code, 404, "lớp của giảng viên khác")
        self.assertEqual(self.call("GET", "students/A1", self.an).status_code, 403)

    def test_api_fills_name_and_class_for_a_new_student(self):
        with patch.dict(os.environ, self.env):
            self.assertTrue(self.ok("GET", "status")["studentApi"])
            got = self.ok("POST", "admin/accounts", self.admin, {"accounts": [{"role": "student", "login": "n77"}, {"role": "student", "login": "zz9", "name": "Không có"}]})
            self.assertEqual((got["created"][0]["name"], len(got["failed"])), ("Ngô Bảy", 1))
            self.assertEqual(self.ok("GET", "students/N77", self.hoa)["className"], "24SPT1")
            n7 = sign_in("student", "Ngô Bảy", studentId="N88")
            self.ok("POST", "cases", n7, {"topic": "khac", "text": "Chào thầy cô"})
            self.assertEqual(self.ok("GET", "cases", self.hoa)["cases"][0]["className"], "24SPT1", "lớp lấy từ hệ thống của Trường")
            self.assertIn(("/sv/N77", "khoa-thu"), FakeApi.seen)
            self.assertEqual(sum(p == "/sv/N77" for p, _ in FakeApi.seen), 1, "có nhớ tạm")

    def test_a_broken_api_does_not_stop_the_school(self):
        with patch.dict(os.environ, self.env):
            got = self.ok("POST", "admin/accounts", self.admin, {"accounts": [{"role": "student", "login": "err", "name": "Tên gõ tay"}]})
            self.assertEqual(got["created"][0]["name"], "Tên gõ tay")
        with patch.dict(os.environ, {**self.env, "STUDENT_API_URL": "http://example.org/{id}"}), self.assertRaises(student_directory.DirectoryDown):
            student_directory.lookup("A99")


if __name__ == "__main__":
    unittest.main()
