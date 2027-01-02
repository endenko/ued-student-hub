"""Hoạt động và sự kiện: ai đăng được, ai thấy được, danh sách chờ, điểm danh, nối với hồ sơ và phiếu rèn luyện."""
from datetime import timedelta

import db
import hub_events
from hub_core import VN, _now
from tests.test_hub_api import sign_in
from tests.test_hub_workflow import FULL, Base

TERM = "Học kỳ 1, 2026-2027"


def at(hours):
    return (_now().astimezone(VN) + timedelta(hours=hours)).strftime("%Y-%m-%dT%H:%M")


class EventTests(Base):
    def setUp(self):
        for name in ("events", "event_regs", "roll_tries", "rolls", "roll_marks"):
            db.get_collection("hub_" + name).delete_many({})
        super().setUp()
        self.binh = sign_in("student", "Trần Bình", studentId="A2")
        self.van = sign_in("student", "Bạn lớp khác", studentId="B1")
        self.ctsv = sign_in("staff", "Thầy Công", unit="ctsv")

    def make(self, who=None, **extra):
        return self.ok("POST", "events", who or self.ctsv, {"title": "Mùa hè xanh", "type": "volunteer", "org": "Đoàn Trường", "place": "Sân A", "term": TERM,
                                                            "start": at(24), "end": at(27), **extra})

    def seen(self, who=None):
        return [e["title"] for e in self.ok("GET", "events", who)["events"]]

    def mine(self, ev, who):
        return next(e for e in self.ok("GET", "events", who)["events"] if e["id"] == ev["id"])["mine"]

    def titles(self, who):
        return [e["title"] for e in self.ok("GET", "inbox", who)["events"] if e["kind"] == "event"]

    def test_who_may_post(self):
        self.assertEqual(self.call("POST", "events", self.an, {}).status_code, 403)
        self.assertEqual(self.call("POST", "events", sign_in("staff", "Cô Tài", unit="tai-chinh"), {}).status_code, 403)
        body = {"title": "X", "type": "club", "org": "Lớp", "place": "A1", "term": TERM, "start": at(5), "end": at(6)}
        self.assertEqual(self.call("POST", "events", self.hoa, body).status_code, 403, "giảng viên phải chọn lớp mình")
        self.assertEqual(self.call("POST", "events", self.hoa, {**body, "classes": ["24SPV1"]}).status_code, 403)
        ev = self.ok("POST", "events", self.hoa, {**body, "classes": ["24spt1"]})
        self.assertEqual(self.call("GET", "events/" + ev["id"], self.nam).status_code, 404)
        self.assertEqual(self.ok("GET", "events/" + ev["id"], self.ctsv)["title"], "X")
        khoa = sign_in("staff", "Cô Khoa", unit="khoa")
        self.assertEqual(self.ok("GET", "events/manage", khoa)["events"], [])

    def test_bad_input(self):
        for extra in ({"end": at(23)}, {"deadline": at(25)}, {"start": at(-5), "end": at(-4)}, {"term": "HK1"}, {"type": "award"}, {"capacity": -1}, {"capacity": True}, {"start": "mai"}, {"place": ""}):
            body = {"title": "X", "type": "club", "org": "Đoàn", "place": "A", "term": TERM, "start": at(24), "end": at(27), **extra}
            self.assertEqual(self.call("POST", "events", self.ctsv, body).status_code, 400, extra)

    def test_audience(self):
        self.make(title="Toàn trường")
        self.make(title="Lớp văn", classes=["24SPV1"])
        self.make(title="Khoa lạ", faculty="Khoa Lạ")
        self.assertEqual(self.seen(), ["Toàn trường"], "chưa đăng nhập")
        self.assertEqual(self.seen(self.an), ["Toàn trường"])
        self.assertEqual(sorted(self.seen(self.van)), ["Lớp văn", "Toàn trường"])
        other = next(e for e in self.ok("GET", "events/manage", self.ctsv)["events"] if e["title"] == "Lớp văn")
        self.assertEqual(self.call("POST", f"events/{other['id']}/register", self.an).status_code, 404)
        self.assertEqual(self.call("POST", f"events/{other['id']}/checkin", self.an, {"code": "1"}).status_code, 404)
        self.assertNotIn("secret", str(self.ok("GET", "events/" + other["id"], self.ctsv)))

    def test_waiting_list_moves_up(self):
        ev = self.make(capacity=1)
        url = f"events/{ev['id']}/register"
        self.assertEqual(self.ok("POST", url, self.an)["mine"]["state"], "joined")
        self.assertEqual(self.ok("POST", url, self.an)["joined"], 1, "bấm hai lần vẫn một chỗ")
        got = self.ok("POST", url, self.binh)
        self.assertEqual((got["mine"]["state"], got["mine"]["place"], got["waiting"]), ("waiting", 1, 1))
        self.assertEqual(self.ok("POST", url, self.van)["mine"]["place"], 2)
        self.ok("DELETE", url, self.an)
        self.assertEqual((self.mine(ev, self.binh)["state"], self.mine(ev, self.van)["place"]), ("joined", 1))
        self.assertEqual(self.titles(self.binh), ["Bạn đã có chỗ: Mùa hè xanh"])
        self.assertEqual(self.titles(self.van), [])
        body = {k: ev[k] for k in ("title", "type", "org", "place", "term", "start", "end")}
        self.ok("POST", "events/" + ev["id"], self.ctsv, {**body, "capacity": 2})
        self.assertEqual(self.titles(self.van), ["Bạn đã có chỗ: Mùa hè xanh"])
        self.assertEqual(self.titles(self.an), ["Hoạt động mới: Mùa hè xanh"])

    def test_deadline_change_cancel(self):
        ev = self.make(deadline=at(1))
        url = "events/" + ev["id"]
        self.ok("POST", url + "/register", self.an)
        db.get_collection("hub_events").update_one({"id": ev["id"]}, {"$set": {"deadline": at(-1)}})
        self.assertEqual(self.call("POST", url + "/register", self.binh).status_code, 409)
        body = {k: ev[k] for k in ("title", "type", "org", "term", "start", "end")}
        self.ok("POST", url, self.ctsv, {**body, "place": "Sân B"})
        self.assertEqual(self.titles(self.an), ["Đổi lịch: Mùa hè xanh"])
        self.assertEqual(self.call("DELETE", url, self.ctsv).status_code, 409)
        self.assertEqual(self.call("POST", url, self.ctsv, {"cancel": ""}).status_code, 400)
        self.ok("POST", url, self.ctsv, {"cancel": "Mưa bão"})
        self.assertEqual(self.titles(self.an), ["Đã hủy: Mùa hè xanh"])
        self.assertEqual((self.seen(self.an), self.seen(self.binh)), (["Mùa hè xanh"], []))
        self.assertEqual(self.call("POST", url, self.ctsv, {"checkin": 10}).status_code, 409)
        self.ok("DELETE", url, self.ctsv)

    def test_checkin_proof_and_conduct(self):
        ev = self.make()
        url = "events/" + ev["id"]
        self.ok("POST", url + "/register", self.an)
        self.assertEqual(self.call("POST", url + "/checkin", self.an, {"code": "123456"}).status_code, 409, "chưa mở")
        live = self.ok("POST", url, self.ctsv, {"checkin": 10})
        self.assertEqual(self.titles(self.an), ["Đang điểm danh: Mùa hè xanh"])
        wrong = f"{(int(live['code']) + 1) % 10**6:06d}"
        self.assertEqual(self.call("POST", url + "/checkin", self.an, {"code": wrong}).status_code, 400)
        self.assertEqual(self.ok("POST", url + "/checkin", self.an, {"code": live["code"]})["mine"]["state"], "present")
        self.ok("POST", url + "/checkin", self.binh, {"code": live["code"]})
        self.assertEqual(self.call("DELETE", url + "/register", self.an).status_code, 409)
        self.assertEqual(self.call("POST", url, self.ctsv, {"cancel": "x"}).status_code, 409)
        people = {p["studentId"]: p for p in self.ok("GET", url, self.ctsv)["people"]}
        self.assertEqual((people["A1"]["walkIn"], people["A2"]["walkIn"]), (False, True))
        self.ok("POST", url, self.ctsv, {"studentId": "A2", "state": ""})
        self.assertEqual(len(self.ok("GET", url, self.ctsv)["people"]), 1)
        got = self.ok("POST", url, self.ctsv, {"present": ["b1", "KHONGCO"]})
        self.assertEqual((got["marked"], got["unknown"]), (1, ["KHONGCO"]))
        self.assertEqual(self.titles(self.van), ["Đã ghi nhận bạn tham gia: Mùa hè xanh"])
        self.assertEqual(self.titles(self.an), [], "tự nhập mã thì không báo lại")
        total = self.ok("GET", "events/summary", self.hoa)
        self.assertEqual([(p["studentId"], p["titles"]) for p in total["people"]], [("A1", ["Mùa hè xanh"])], "giảng viên chỉ thấy lớp mình")
        self.assertEqual(len(self.ok("GET", "events/summary?term=" + TERM, self.ctsv)["people"]), 2)
        # hồ sơ năng lực: chỉ gắn khi đúng người đã dự
        item = {"type": "volunteer", "title": "Mùa hè xanh", "date": "1/1/2027", "eventId": ev["id"]}
        for who in (self.an, self.binh):
            self.ok("POST", "cv", who, {"items": [item]})
        queue = {c["studentId"]: c["items"][0].get("event") for c in self.ok("GET", "staff/queue", self.ctsv)["cv"]}
        self.assertEqual((queue["A1"]["org"], queue["A2"]), ("Đoàn Trường", None))
        sheet = self.ok("POST", "drl", self.an, {"rubric": "b01", "term": TERM, "scores": FULL})
        self.assertEqual([e["title"] for e in self.ok("GET", "class/conduct/" + sheet["id"], self.hoa)["events"]], ["Mùa hè xanh"])
        self.assertEqual(len(self.ok("GET", "drl/" + sheet["id"], None, key=sheet["reviewKey"])["events"]), 1)

    def test_wrong_codes_stop(self):
        ev = self.make()
        live = self.ok("POST", "events/" + ev["id"], self.ctsv, {"checkin": 10})
        for _ in range(hub_events.MAX_WRONG):
            self.call("POST", f"events/{ev['id']}/checkin", self.an, {"code": "1"})
        self.assertEqual(self.call("POST", f"events/{ev['id']}/checkin", self.an, {"code": live["code"]}).status_code, 429)

    def test_class_attendance_report(self):
        for _ in range(2):
            roll = self.ok("POST", "rolls", self.hoa, {"className": "24SPT1", "minutes": 10})
            self.ok("POST", "rolls/checkin", self.an, {"code": roll["code"]})
            self.ok("POST", "rolls/" + roll["id"], self.hoa, {"close": True})
        self.assertEqual(self.call("GET", "admin/rolls", self.hoa).status_code, 403)
        got = self.ok("GET", "admin/rolls", self.ctsv)
        c = got["classes"][0]
        self.assertEqual((c["className"], c["rolls"], c["present"], c["seats"], c["away"][0]["studentId"], c["away"][0]["times"]), ("24SPT1", 2, 2, 4, "A2", 2))
        self.assertEqual(got["none"], ["24SPV1"])
