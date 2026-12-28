"""Ba vai trò: đăng nhập, phân quyền theo lớp, trao đổi, dữ liệu và báo cáo của Nhà trường."""
import os
import secrets
import unittest
from unittest.mock import patch

import db
import hub_auth
from app import app, limiter
from limits_config import client_key
from tests.test_hub_api import sign_in


def student(sid, cls, level="ok", **extra):
    return {"studentId": sid, "name": "SV " + sid, "className": cls, "faculty": "Khoa Toán", "cohort": "K2024",
            "level": level, "cpa": 2.5, "credits": 60, "debt": 3, "reasons": ["Nợ 3 tín chỉ"], **extra}


class RoleTests(unittest.TestCase):
    def setUp(self):
        limiter.enabled = False
        self.addCleanup(setattr, limiter, "enabled", True)
        for name in ("hub_accounts", "hub_sessions", "hub_students", "hub_cases", "hub_notices", "hub_audit", "hub_procedures"):
            db.get_collection(name).delete_many({})
        self.c = app.test_client()
        self.admin = sign_in("admin", "Quản trị")
        self.hoa = sign_in("lecturer", "Cô Hoa", classes=["24 spt1"])
        self.nam = sign_in("lecturer", "Thầy Nam", classes=["24SPV1"])
        self.an = sign_in("student", "Lê An", studentId="A1")
        self.binh = sign_in("student", "Trần Bình", studentId="B1")
        rows = [student("A1", "24SPT1", "high"), student("B1", "24SPV1")]
        self.assertEqual(self.c.post("/api/hub/admin/students", json={"students": rows}, headers=self.admin).status_code, 200)

    def call(self, method, url, who, body=None):
        return self.c.open("/api/hub/" + url, method=method, json=body, headers=who)

    def test_first_admin_comes_from_the_server_config_and_must_change_password(self):
        db.get_collection("hub_accounts").delete_many({})
        env = {"HUB_ADMIN_LOGIN": "quantri", "HUB_ADMIN_PASSWORD": "mat-khau-dau-tien"}
        with patch.dict(os.environ, env):
            self.assertEqual(self.call("POST", "auth/login", {}, {"login": "quantri", "password": "sai"}).status_code, 401)
            got = self.call("POST", "auth/login", {}, {"login": "QuanTri", "password": env["HUB_ADMIN_PASSWORD"]})
            self.assertEqual(got.status_code, 200)
            head = {"X-Hub-Session": got.json["token"]}
            self.assertEqual(self.call("GET", "admin/report", head).status_code, 403)
            self.assertEqual(self.call("POST", "auth/password", head, {"old": env["HUB_ADMIN_PASSWORD"], "new": "ngan"}).status_code, 400)
            new = self.call("POST", "auth/password", head, {"old": env["HUB_ADMIN_PASSWORD"], "new": "mat-khau-moi-2026"})
            self.assertEqual(self.call("GET", "admin/report", head).status_code, 401, "phiên cũ phải hết hiệu lực")
            self.assertEqual(self.call("GET", "admin/report", {"X-Hub-Session": new.json["token"]}).status_code, 200)
            self.assertEqual(self.call("POST", "auth/login", {}, {"login": "quantri", "password": env["HUB_ADMIN_PASSWORD"]}).status_code, 401)

    def test_passwords_and_tokens_are_not_stored_or_returned(self):
        made = self.call("POST", "admin/accounts", self.admin, {"accounts": [{"login": "c.lan", "name": "Cô Lan", "role": "lecturer", "classes": []}]}).json["created"][0]
        listed = self.call("GET", "admin/accounts", self.admin).get_data(as_text=True)
        self.assertNotIn(made["password"], str(db.get_collection("hub_accounts").find_one({"login": "c.lan"})))
        self.assertNotIn('"password"', listed)
        self.assertIsNone(db.get_collection("hub_sessions").find_one({"id": self.admin["X-Hub-Session"]}))

    def test_locking_an_account_ends_its_session_at_once(self):
        lan = sign_in("lecturer", "Cô Lan", classes=[])
        me = self.call("GET", "auth/me", lan).json
        self.assertEqual(self.call("POST", "admin/accounts/" + me["id"], self.admin, {"active": False}).status_code, 200)
        self.assertEqual(self.call("GET", "auth/me", lan).status_code, 401)
        own = self.call("GET", "auth/me", self.admin).json["id"]
        self.assertEqual(self.call("POST", "admin/accounts/" + own, self.admin, {"active": False}).status_code, 400)

    def test_every_admin_route_refuses_other_roles(self):
        routes = [("GET", "admin/report"), ("GET", "admin/audit"), ("GET", "admin/accounts"), ("POST", "admin/accounts"),
                  ("POST", "admin/accounts/x"), ("POST", "admin/students"), ("POST", "admin/students/remove")]
        staff = sign_in("staff", "CV", unit="ctsv")
        for method, url in routes:
            self.assertEqual(self.call(method, url, {}, {}).status_code, 401, url)
            for who in (self.an, self.hoa, staff):
                self.assertEqual(self.call(method, url, who, {}).status_code, 403, url)

    def test_lecturer_sees_only_their_classes(self):
        got = self.call("GET", "class", self.hoa).json
        self.assertEqual([s["id"] for s in got["students"]], ["A1"])
        self.assertEqual(self.call("GET", "class?name=24SPV1", self.hoa).status_code, 403)
        self.assertEqual(self.call("GET", "class", self.an).status_code, 403)
        self.assertEqual(self.call("POST", "cases", self.hoa, {"studentId": "B1", "topic": "hoc-tap", "text": "Xin chào em"}).status_code, 403)

    def test_case_is_private_between_student_and_their_lecturer(self):
        case = self.call("POST", "cases", self.an, {"topic": "hoc-tap", "text": "Em muốn được tư vấn"}).json
        url = "cases/" + case["id"]
        for who in (self.binh, self.nam):
            self.assertEqual(self.call("POST", url, who, {"text": "Xem trộm"}).status_code, 404)
            self.assertEqual(self.call("GET", "cases", who).json["cases"], [])
        self.call("POST", url, self.hoa, {"text": "Ghi chú chỉ mình cô xem", "private": True})
        self.call("POST", url, self.hoa, {"text": "Chào em", "meeting": {"at": "2027-01-05T14:00", "place": "A5-201"}})
        seen = self.call("GET", "cases", self.an)
        self.assertNotIn("Ghi chú chỉ mình", seen.get_data(as_text=True))
        self.assertEqual(seen.json["cases"][0]["waiting"], "student")
        answer = self.call("POST", url, self.an, {"meeting": "accepted"})
        self.assertEqual(answer.json["meeting"]["state"], "accepted")
        self.assertNotIn("Ghi chú chỉ mình", answer.get_data(as_text=True))
        self.assertEqual(self.call("POST", url, self.an, {"status": "closed"}).status_code, 400)

    def test_student_cannot_mark_messages_private_or_act_as_someone_else(self):
        case = self.call("POST", "cases", self.an, {"topic": "khac", "text": "Nội dung", "private": True, "studentId": "B1"}).json
        self.assertEqual((case["studentId"], case["messages"][0]["private"]), ("A1", False))
        ticket = self.call("POST", "cv", self.an, {"name": "Người khác", "studentId": "B1", "items": [{"type": "award", "title": "Giải nhất"}]}).json
        saved = db.get_collection("hub_cv").find_one({"id": ticket["id"]})
        self.assertEqual((saved["name"], saved["studentId"]), ("Lê An", "A1"))

    def test_notices_reach_the_right_people(self):
        self.assertEqual(self.call("POST", "notices", self.hoa, {"className": "", "title": "Toàn trường"}).status_code, 403)
        self.call("POST", "notices", self.hoa, {"className": "24SPT1", "title": "Họp lớp"})
        self.call("POST", "notices", self.admin, {"title": "Nghỉ lễ"})
        titles = lambda who: {n["title"] for n in self.call("GET", "notices", who).json["notices"]}
        self.assertEqual(titles(self.an), {"Họp lớp", "Nghỉ lễ"})
        self.assertEqual(titles(self.binh), {"Nghỉ lễ"})
        self.assertEqual(titles({}), {"Nghỉ lễ"})

    def test_import_checks_values_and_report_counts_changes(self):
        for bad in ({"level": "xau"}, {"cpa": 5}, {"cpa": True}, {"credits": -1}, {"reasons": "x"}):
            self.assertEqual(self.call("POST", "admin/students", self.admin, {"students": [student("C1", "X", **bad)]}).status_code, 400, bad)
        self.call("POST", "admin/students", self.admin, {"students": [student("A1", "24SPT1", "ok"), student("B1", "24SPV1", "critical")]})
        got = self.call("GET", "admin/report", self.admin).json
        self.assertEqual((got["students"]["total"], got["students"]["better"], got["students"]["worse"]), (2, 1, 1))
        self.assertEqual(got["groups"]["className"][0], {"name": "24SPV1", "total": 1, "attention": 1})
        self.assertEqual(self.call("POST", "admin/students/remove", self.admin, {"className": "24spv1"}).json["removed"], 1)

    def test_procedure_state_is_public_but_only_staff_change_it(self):
        self.assertEqual(self.call("POST", "procedures/hoan-thi", self.hoa, {"state": "paused"}).status_code, 403)
        other = sign_in("staff", "CV", unit="dao-tao")
        self.assertEqual(self.call("POST", "procedures/hoan-thi", other, {"state": "paused"}).status_code, 403, "thủ tục của phòng khác")
        staff = sign_in("staff", "CV", unit="khao-thi")
        self.assertIn("hoan-thi", self.call("GET", "procedures", staff).json["editable"])
        self.assertEqual(self.call("POST", "procedures/khong-co", staff, {"state": "paused"}).status_code, 404)
        self.assertEqual(self.call("POST", "procedures/hoan-thi", staff, {"state": "paused", "deadline": "hôm nay"}).status_code, 400)
        self.assertEqual(self.call("POST", "procedures/hoan-thi", staff, {"state": "paused", "note": "Nghỉ Tết"}).status_code, 200)
        self.assertEqual(self.call("GET", "procedures", {}).json["states"]["hoan-thi"]["note"], "Nghỉ Tết")


class LimitTests(unittest.TestCase):
    def setUp(self):
        limiter.reset()
        self.addCleanup(limiter.reset)
        self.c = app.test_client()

    def test_wrong_passwords_are_limited_per_login_not_per_network(self):
        login = "sv" + secrets.token_hex(4)
        body = {"login": login, "password": "sai-mat-khau"}
        with patch.object(hub_auth, "check_password", return_value=False):
            codes = [self.c.post("/api/hub/auth/login", json=body, headers={"X-Ued-Device": secrets.token_hex(12)}).status_code for _ in range(11)]
            self.assertEqual(codes, [401] * 10 + [429])
            other = self.c.post("/api/hub/auth/login", json={**body, "login": login + "x"}, headers={"X-Ued-Device": secrets.token_hex(12)})
        self.assertEqual(other.status_code, 401)

    def test_a_shared_ip_is_not_blocked_but_one_busy_device_is(self):
        many = [self.c.get("/api/hub/procedures", headers={"X-Ued-Device": secrets.token_hex(12)}).status_code for _ in range(90)]
        self.assertEqual(set(many), {200})
        one = {"X-Ued-Device": secrets.token_hex(12)}
        codes = [self.c.get("/api/hub/procedures", headers=one).status_code for _ in range(61)]
        self.assertEqual((codes[59], codes[60]), (200, 429))

    def test_device_header_must_look_like_an_id(self):
        with app.test_request_context(headers={"X-Ued-Device": "x|y"}):
            self.assertNotIn("|", client_key())


if __name__ == "__main__":
    unittest.main()
