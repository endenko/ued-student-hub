"""Điểm danh sinh hoạt lớp: mã đổi, đúng lớp, chỉ một lần, ghi tay, giới hạn nhập sai."""
import unittest
from unittest.mock import patch

import db
import hub_rollcall
from tests.test_hub_api import sign_in
from tests.test_hub_workflow import Base


class RollTests(Base):
    def setUp(self):
        for name in ("rolls", "roll_marks", "roll_tries"):
            db.get_collection("hub_" + name).delete_many({})
        super().setUp()
        self.binh = sign_in("student", "Trần Bình", studentId="A2")
        self.other = sign_in("student", "Bạn lớp khác", studentId="B1")

    def open(self, **extra):
        return self.ok("POST", "rolls", self.hoa, {"className": "24SPT1", "title": "Sinh hoạt tháng 1", "minutes": 10, **extra})

    def enter(self, who, code):
        return self.call("POST", "rolls/checkin", who, {"code": code})

    def test_full_round(self):
        roll = self.open()
        self.assertEqual((roll["total"], roll["present"], roll["absent"], len(roll["code"])), (2, 0, 2, 6))
        self.assertNotIn("secret", roll)
        self.assertEqual([e["title"] for e in self.ok("GET", "inbox", self.an)["events"] if e["kind"] == "roll"], ["Lớp đang điểm danh"])
        self.assertEqual(self.enter(self.an, f"{roll['code'][:3]} {roll['code'][3:]}").status_code, 201)
        self.assertTrue(self.enter(self.an, "000000").json["already"], "đã có mặt thì không báo lỗi")
        self.assertFalse([e for e in self.ok("GET", "inbox", self.an)["events"] if e["kind"] == "roll"])
        self.assertEqual(self.ok("GET", "rolls/" + roll["id"], self.hoa)["present"], 1)
        shut = self.ok("POST", "rolls/" + roll["id"], self.hoa, {"close": True})
        self.assertFalse(shut["open"])
        self.assertNotIn("code", shut)
        self.assertEqual(self.enter(self.binh, roll["code"]).status_code, 404)
        self.assertEqual(self.ok("GET", "rolls", self.binh)["rolls"][0]["state"], "absent")
        self.ok("POST", "rolls/" + roll["id"], self.hoa, {"studentId": "A2", "state": "excused"})
        self.assertEqual(self.ok("GET", "rolls", self.binh)["rolls"][0]["state"], "excused")
        full = self.ok("GET", "rolls?full=1", self.hoa)["rolls"][0]
        self.assertEqual({p["studentId"]: p["state"] for p in full["people"]}, {"A1": "present", "A2": "excused"})

    def test_only_own_class(self):
        roll = self.open()
        self.assertEqual(self.enter(self.other, roll["code"]).status_code, 404)
        self.assertEqual(self.call("GET", "rolls/" + roll["id"], self.nam).status_code, 404)
        self.assertEqual(self.call("DELETE", "rolls/" + roll["id"], self.nam).status_code, 404)
        self.assertEqual(self.call("GET", "rolls/" + roll["id"], self.an).status_code, 403)
        self.assertEqual(self.call("GET", "rolls").status_code, 401)
        self.assertEqual(self.call("POST", "rolls", self.nam, {"className": "24SPT1", "minutes": 10}).status_code, 403)
        self.assertEqual(self.call("POST", "rolls", self.an, {"className": "24SPT1", "minutes": 10}).status_code, 403)
        self.assertNotIn("code", str(self.ok("GET", "rolls", self.an)))
        self.assertEqual(self.ok("GET", "rolls", self.nam)["rolls"], [])

    def test_code_changes_and_expires(self):
        roll = self.open()
        now = hub_rollcall.time.time()
        with patch.object(hub_rollcall.time, "time", return_value=now + hub_rollcall.STEP):
            self.assertEqual(self.enter(self.an, roll["code"]).status_code, 201, "mã ngay trước còn nhận")
        with patch.object(hub_rollcall.time, "time", return_value=now + 2 * hub_rollcall.STEP):
            self.assertEqual(self.enter(self.binh, roll["code"]).status_code, 400)

    def test_too_many_wrong_codes(self):
        roll = self.open()
        wrong = f"{(int(roll['code']) + 1) % 10**6:06d}"
        with patch.object(hub_rollcall, "_code", side_effect=lambda r, back=0: roll["code"]):
            for _ in range(hub_rollcall.MAX_WRONG):
                self.assertEqual(self.enter(self.an, wrong).status_code, 400)
            self.assertEqual(self.enter(self.an, roll["code"]).status_code, 429)
            self.assertEqual(self.enter(self.binh, roll["code"]).status_code, 201, "bạn khác không bị khóa theo")
        self.assertEqual(self.ok("POST", "rolls/" + roll["id"], self.hoa, {"studentId": "A1", "state": "present"})["present"], 2)

    def test_hand_mark_wins_and_one_open_roll(self):
        roll = self.open()
        self.assertEqual(self.call("POST", "rolls", self.hoa, {"className": "24SPT1", "minutes": 5}).status_code, 409)
        self.ok("POST", "rolls/" + roll["id"], self.hoa, {"studentId": "A1", "state": "absent"})
        self.assertEqual(self.enter(self.an, roll["code"]).status_code, 409)
        for bad in ({"studentId": "B1", "state": "present"}, {"studentId": "A1", "state": "late"}, {}):
            self.assertEqual(self.call("POST", "rolls/" + roll["id"], self.hoa, bad).status_code, 400)
        for bad in (None, "", [], {"a": 1}, "abc"):
            self.assertEqual(self.enter(self.binh, bad).status_code, 400)
        self.ok("DELETE", "rolls/" + roll["id"], self.hoa)
        self.assertEqual(self.ok("GET", "rolls", self.an)["rolls"], [])

    def test_reopen_after_closing(self):
        roll = self.open()
        self.ok("POST", "rolls/" + roll["id"], self.hoa, {"close": True})
        again = self.ok("POST", "rolls/" + roll["id"], self.hoa, {"minutes": 5})
        self.assertTrue(again["open"])
        self.assertEqual(self.enter(self.binh, again["code"]).status_code, 201)

    def test_share_target_never_reads_text(self):
        res = self.c.post("/chia-se", data={"text": "bí mật"})
        self.assertEqual((res.status_code, res.headers["Location"]), (303, "/#quick"))


if __name__ == "__main__":
    unittest.main()
