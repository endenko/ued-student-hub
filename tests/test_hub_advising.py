"""Giờ tiếp sinh viên, việc cần làm, nhắn nhiều người, tra cứu và theo dõi giảng viên."""
from datetime import datetime, timedelta

import db
import hub_core
from tests.test_hub_api import sign_in
from tests.test_hub_roles import student
from tests.test_hub_workflow import Base, vn


class Advising(Base):
    def setUp(self):
        for name in ("slots", "snapshots"):
            db.get_collection("hub_" + name).delete_many({})
        super().setUp()
        self.binh = sign_in("student", "SV A2", studentId="A2")
        self.bao = sign_in("student", "SV B1", studentId="B1")
        self.day = vn(days=3)[:10]

    def slots(self, **extra):
        return self.call("POST", "slots", self.hoa, {"date": self.day, "from": "08:00", "to": "09:00", "minutes": 15, "place": "A5-201", **extra})

    def test_each_slot_has_one_student(self):
        self.assertEqual(self.slots().json["made"], 4)
        self.assertEqual(self.slots(to="09:30").json, {"made": 2, "skipped": 4})
        self.assertEqual(self.slots(minutes=7).status_code, 400)
        self.assertEqual(self.slots(date=vn(days=-1)[:10]).status_code, 400)
        free = self.ok("GET", "slots", self.an)["slots"]
        self.assertEqual(len(free), 6)
        self.assertNotIn("studentName", free[0])
        self.assertEqual(self.ok("GET", "slots", self.bao)["slots"], [], "lớp khác không thấy")
        book = {"topic": "hoc-tap", "text": "Em hỏi về học lại"}
        self.assertEqual(self.call("POST", f"slots/{free[0]['id']}/book", self.bao, book).status_code, 404)
        case = self.ok("POST", f"slots/{free[0]['id']}/book", self.an, book)
        self.assertEqual((case["waiting"], case["meeting"]["state"]), ("meeting", "accepted"))
        self.assertEqual(self.call("POST", f"slots/{free[0]['id']}/book", self.binh, book).status_code, 409)
        self.assertEqual(self.call("POST", f"slots/{free[1]['id']}/book", self.an, book).status_code, 409, "mỗi người một giờ với một giảng viên")
        self.ok("POST", f"slots/{free[1]['id']}/book", self.binh, book)  # hai lượt liền nhau 15 phút
        self.assertEqual(self.call("DELETE", f"slots/{free[0]['id']}", self.hoa).status_code, 409)
        self.assertEqual(self.call("DELETE", f"slots/{free[5]['id']}", self.nam).status_code, 409)
        self.ok("DELETE", f"slots/{free[5]['id']}", self.hoa)
        # Sinh viên trả giờ thì bạn khác đặt được, và không nhận lại được giờ cũ
        self.ok("POST", f"cases/{case['id']}", self.an, {"meeting": "declined"})
        self.assertIn(free[0]["id"], [s["id"] for s in self.ok("GET", "slots", self.an)["slots"]])
        self.assertEqual(self.call("POST", f"cases/{case['id']}", self.an, {"meeting": "accepted"}).status_code, 409)
        again = self.ok("POST", f"slots/{free[0]['id']}/book", self.an, book)
        # Giảng viên hủy thì giờ đó không mở lại
        self.ok("POST", f"cases/{again['id']}", self.hoa, {"meeting": "cancelled"})
        self.assertNotIn(free[0]["id"], [s["id"] for s in self.ok("GET", "slots", self.hoa)["slots"]])

    def test_slots_avoid_other_meetings(self):
        case = self.ok("POST", "cases", self.hoa, {"studentId": "A2", "topic": "khac", "text": "Gặp cô nhé"})
        self.ok("POST", f"cases/{case['id']}", self.hoa, {"meeting": {"at": f"{self.day}T08:00", "place": "A5"}})
        self.assertEqual(self.slots().json, {"made": 2, "skipped": 2})
        # Hẹn tay chen vào một giờ còn trống thì giờ đó không đặt được nữa
        self.ok("POST", f"cases/{case['id']}", self.hoa, {"meeting": {"at": f"{self.day}T08:30", "place": "A5"}})
        slot = self.ok("GET", "slots", self.an)["slots"][0]
        self.assertEqual(self.call("POST", f"slots/{slot['id']}/book", self.an, {"topic": "khac", "text": "Em chào cô"}).status_code, 409)

    def test_plan(self):
        case = self.ok("POST", "cases", self.hoa, {"studentId": "A1", "topic": "hoc-tap", "text": "Em cần học lại"})
        url = f"cases/{case['id']}/plan"
        self.assertEqual(self.call("POST", url, self.an, {"text": "Tự thêm"}).status_code, 403)
        self.assertEqual(self.call("POST", url, self.hoa, {"text": "Đăng ký", "due": vn(days=-2)[:10]}).status_code, 400)
        self.assertEqual(self.call("POST", url, self.nam, {"text": "Lớp khác"}).status_code, 404)
        item = self.ok("POST", url, self.hoa, {"text": "Đăng ký học lại Giải tích 1", "due": self.day})["plan"][0]
        done = self.ok("POST", url, self.an, {"item": item["id"], "done": True})["plan"][0]
        self.assertEqual((done["done"], done["doneBy"]), (True, "Lê An"))
        self.assertEqual(self.call("POST", url, self.an, {"item": item["id"], "remove": True}).status_code, 403)
        profile = self.ok("GET", "admin/students/A1", self.admin)
        self.assertEqual(profile["cases"][0]["plan"], [1, 1])
        self.assertNotIn("Em cần học lại", str(profile))
        self.ok("POST", url, self.hoa, {"item": item["id"], "remove": True})
        self.ok("POST", f"cases/{case['id']}", self.hoa, {"status": "closed"})
        self.assertEqual(self.call("POST", url, self.hoa, {"text": "Thêm"}).status_code, 409)

    def test_bulk_message_and_contact_tracking(self):
        sent = self.ok("POST", "cases/bulk", self.hoa, {"studentIds": ["A1", "A2", "B1", "A1"], "topic": "hoc-tap", "text": "Chào {ten}, em gặp cô nhé"})
        self.assertEqual(sent, {"sent": 2, "skipped": ["B1"]})
        self.assertEqual(self.ok("GET", "cases", self.an)["cases"][0]["messages"][0]["text"], "Chào SV A1, em gặp cô nhé")
        self.assertEqual(self.call("POST", "cases/bulk", self.hoa, {"studentIds": ["B1"], "topic": "khac", "text": "Chào em"}).status_code, 403)
        self.assertTrue(all(s["contactedAt"] for s in self.ok("GET", "class", self.hoa)["students"]))
        self.assertEqual([s["id"] for s in self.ok("GET", "admin/students?contact=none", self.admin)["students"]], ["B1"])
        # Ghi chú riêng không tính là đã liên hệ
        self.ok("POST", "cases", self.nam, {"studentId": "B1", "topic": "khac", "text": "Cần theo dõi", "private": True})
        self.assertEqual(self.ok("GET", "class", self.nam)["students"][0]["contactedAt"], "")

    def test_school_sees_each_lecturer(self):
        self.ok("POST", "cases", self.an, {"topic": "hoc-tap", "text": "Em hỏi cô ạ"})
        old = (datetime.now(hub_core.VN) - timedelta(days=10)).isoformat(timespec="seconds")
        db.get_collection("hub_cases").update_one({"studentId": "A1"}, {"$set": {"waitingSince": old}})
        self.load([student("C1", "24SPX1")])
        r = self.ok("GET", "admin/advisors", self.admin)
        hoa = next(a for a in r["advisors"] if a["name"] == "Cô Hoa")
        self.assertEqual({k: hoa[k] for k in ("students", "attention", "contacted", "open", "waiting", "late")}, {"students": 2, "attention": 1, "contacted": 0, "open": 1, "waiting": 1, "late": 1})
        self.assertEqual(r["unassigned"], [{"name": "24SPX1", "total": 1}])
        case = self.ok("GET", "cases", self.hoa)["cases"][0]
        self.ok("POST", f"cases/{case['id']}", self.hoa, {"text": "Cô trả lời em đây"})
        hoa = next(a for a in self.ok("GET", "admin/advisors", self.admin)["advisors"] if a["name"] == "Cô Hoa")
        self.assertEqual((hoa["contacted"], hoa["waiting"], hoa["late"]), (1, 0, 0))

    def test_nudge_and_lecturer_notices_stay_private(self):
        hoa = next(a for a in self.ok("GET", "admin/advisors", self.admin)["advisors"] if a["name"] == "Cô Hoa")
        self.ok("POST", f"admin/advisors/{hoa['id']}/nudge", self.admin, {"text": "Còn câu hỏi chờ"})
        self.ok("POST", "notices", self.admin, {"title": "Họp cố vấn", "forLecturers": True})
        titles = lambda who: sorted(n["title"] for n in self.ok("GET", "notices", who)["notices"])
        self.assertEqual(titles(self.hoa), ["Họp cố vấn", "Nhắc từ Nhà trường"])
        self.assertEqual(titles(self.nam), ["Họp cố vấn"])
        self.assertEqual((titles(self.an), titles(None)), ([], []))

    def test_search_history_and_audit(self):
        self.assertEqual([s["id"] for s in self.ok("GET", "admin/students?q=sv a", self.admin)["students"]], ["A1", "A2"])
        r = self.ok("GET", "admin/students?className=24SPT1&size=1&page=1", self.admin)
        self.assertEqual((r["total"], r["students"][0]["id"], r["students"][0]["lecturers"]), (2, "A2", ["Cô Hoa"]))
        self.load([student("A1", "24SPT1", "ok")], asOf="2025-2026__hk2")
        self.load([student("A1", "24SPT1", "critical")], asOf="2026-2027__hk1")
        history = self.ok("GET", "admin/report", self.admin)["history"]
        self.assertEqual([(h["id"], h["levels"]["critical"]) for h in history[-2:]], [("2025-2026__hk2", 0), ("2026-2027__hk1", 1)])
        self.ok("POST", "notices", self.admin, {"title": "Nghỉ Tết"})
        self.assertEqual(self.ok("GET", "admin/audit?q=nghi tet", self.admin)["total"], 1)

    def test_only_the_right_role(self):
        for url in ("admin/students", "admin/students/A1", "admin/advisors"):
            for who in (self.hoa, self.an, None):
                self.assertIn(self.call("GET", url, who).status_code, (401, 403), url)
        self.assertEqual(self.call("POST", "cases/bulk", self.an, {}).status_code, 403)
        self.assertEqual(self.call("POST", "slots", self.an, {}).status_code, 403)
        self.assertEqual(self.call("POST", "admin/advisors/x/nudge", self.hoa, {"text": "a"}).status_code, 403)


del Base  # đừng chạy lại lớp gốc
