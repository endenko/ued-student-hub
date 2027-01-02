"""Hộp thông báo: ai cũng chỉ nhận tin dành cho mình, tiêu đề không lộ nội dung riêng."""
import json
from datetime import timedelta

import db
import hub_core
from tests.test_hub_api import FULL, sign_in
from tests.test_hub_workflow import Base, vn


class Inbox(Base):
    def events(self, who=None):
        return self.ok("GET", "inbox", who)["events"]

    def kinds(self, who=None):
        return [e["kind"] for e in self.events(who)]

    def test_messages_reach_only_the_other_side(self):
        case = self.ok("POST", "cases", self.an, {"topic": "tam-ly", "text": "Em mất ngủ mấy tuần nay"})
        self.assertEqual(self.kinds(self.an), [], "tin mình gửi không báo cho mình")
        self.assertEqual(self.kinds(self.nam), [], "giảng viên lớp khác")
        got = self.events(self.hoa)
        self.assertEqual([e["title"] for e in got], ["SV A1 nhắn cho thầy cô"])
        self.assertIn(case["id"], got[0]["url"])
        self.ok("POST", f"cases/{case['id']}", self.hoa, {"text": "Sinh viên có dấu hiệu lo âu", "private": True})
        self.assertEqual(self.kinds(self.an), [], "ghi chú riêng của giảng viên")
        self.ok("POST", f"cases/{case['id']}", self.hoa, {"text": "Em gặp cô nhé"})
        mine = self.events(self.an)
        self.assertEqual([e["title"] for e in mine], ["Cô Hoa nhắn cho bạn"])
        for secret in ("mất ngủ", "gặp cô", "lo âu", "tam-ly", "Tâm lý"):
            self.assertNotIn(secret, json.dumps(mine + got, ensure_ascii=False))
        self.assertEqual(self.events(self.an), mine, "mã tin giữ nguyên giữa các lần hỏi")

    def test_meeting_and_tasks(self):
        case = self.ok("POST", "cases", self.hoa, {"studentId": "A1", "topic": "hoc-tap", "text": "Chào em"})
        url = f"cases/{case['id']}"
        self.ok("POST", url, self.hoa, {"meeting": {"at": vn(days=2)[:10] + "T09:00", "place": "A5-201"}})
        meet = next(e for e in self.events(self.an) if e["kind"] == "meet")
        self.assertEqual(meet["title"], "Giảng viên hẹn gặp bạn")
        self.assertRegex(meet["body"], r"^Lúc 09:00 ngày \d+/\d+, A5-201\.$")
        self.assertNotIn("meet", self.kinds(self.hoa))
        self.ok("POST", url, self.an, {"meeting": "declined"})
        self.assertIn("SV A1 báo bận giờ hẹn", [e["title"] for e in self.events(self.hoa)])
        self.assertNotIn("meet", self.kinds(self.an))
        plan = self.ok("POST", url + "/plan", self.hoa, {"text": "Đăng ký học lại", "due": vn(days=5)[:10]})["plan"]
        self.assertIn("task", self.kinds(self.an))
        self.ok("POST", url + "/plan", self.an, {"item": plan[0]["id"], "done": True})
        self.assertNotIn("task", self.kinds(self.an), "làm xong thì thôi báo")

    def test_answers_from_offices(self):
        t = self.ok("POST", "tickets", self.an, {"question": "Em nộp học phí ở đâu ạ", "office": "dao-tao"})
        staff = sign_in("staff", "Chị B", unit="dao-tao")
        self.ok("POST", "staff/tickets/" + t["id"], staff, {"text": "Em nộp tại phòng Tài chính"})
        sheet = self.sheet() if hasattr(self, "sheet") else self.ok("POST", "drl", self.an, {"name": "X", "studentId": "Y", "rubric": "b01", "term": "Học kỳ 1, 2026-2027", "scores": FULL})
        self.ok("POST", "class/conduct/" + sheet["id"], self.hoa, {"action": "return", "note": "Thiếu minh chứng"})
        cv = self.ok("POST", "cv", self.an, {"name": "X", "studentId": "Y", "items": [{"type": "volunteer", "title": "Mùa hè xanh"}]})
        ctsv = sign_in("staff", "Anh C", unit="ctsv")
        self.ok("POST", "staff/cv/" + cv["id"], ctsv, {"decisions": [{"decision": "confirmed"}]})
        got = self.events(self.an)
        self.assertEqual(sorted(e["kind"] for e in got), ["cv", "drl", "ticket"])
        self.assertNotIn("học phí", json.dumps(got, ensure_ascii=False))
        self.assertEqual(self.kinds(sign_in("student", "Khác", studentId="Q9")), [])

    def test_notices_and_age(self):
        admin = sign_in("admin", "Quản trị")
        self.ok("POST", "notices", admin, {"title": "Nghỉ Tết", "text": "Từ 1/2"})
        self.ok("POST", "notices", admin, {"title": "Họp giảng viên", "forLecturers": True})
        self.ok("POST", "notices", self.nam, {"title": "Lớp Văn họp", "className": "24SPV1"})
        guest = self.ok("GET", "inbox")
        self.assertEqual(([e["title"] for e in guest["events"]], guest["signed"]), (["Nghỉ Tết"], False))
        self.assertEqual((guest["events"][0]["text"], guest["events"][0]["url"]), ("Từ 1/2", "#inbox"))
        self.assertEqual([e["title"] for e in self.events(self.an)], ["Nghỉ Tết"])
        self.assertEqual({e["title"] for e in self.events(self.nam)}, {"Nghỉ Tết", "Họp giảng viên"}, "không báo lại tin mình đăng")
        old = (hub_core._now() - timedelta(days=31)).isoformat(timespec="seconds")
        db.get_collection("hub_notices").update_one({"title": "Nghỉ Tết"}, {"$set": {"createdAt": old}})
        self.assertEqual(self.events(self.an), [], "tin quá 30 ngày")
