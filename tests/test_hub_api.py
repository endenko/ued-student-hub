"""Student Hub: quyền xem theo mã, chấm phiếu, xác nhận hồ sơ, cổng cán bộ."""
import json
import os
import re
import types
import unittest
from pathlib import Path
from unittest.mock import MagicMock, patch

import db
import hub
import regulations
from app import app, limiter

KEY = "k" * 30
FULL = {f"p{i}_{j}": cap for i, g in enumerate(hub.RUBRIC_CAPS["b01"]) for j, cap in enumerate(g)}
WHO = {"name": "Nguyễn Minh Anh", "studentId": "312400123", "className": "24SPT", "faculty": "Toán – Tin"}


class HubTests(unittest.TestCase):
    def setUp(self):
        limiter.enabled = False
        self.addCleanup(setattr, limiter, "enabled", True)
        env = patch.dict(os.environ, {"HUB_STAFF_KEY": KEY})
        env.start()
        self.addCleanup(env.stop)
        self.client = app.test_client()
        self.staff = {"X-Staff-Key": KEY}

    def post(self, url, body, **headers):
        return self.client.post(url, json=body, headers=headers.get("headers"))

    def new_drl(self):
        res = self.post("/api/hub/drl", {**WHO, "rubric": "b01", "term": "Học kỳ 1, 2026-2027", "scores": FULL})
        self.assertEqual(res.status_code, 201, res.json)
        return res.json

    def test_drl_owner_and_reviewer_have_separate_rights(self):
        made = self.new_drl()
        url = "/api/hub/drl/" + made["id"]
        owner, reviewer = {"X-Hub-Key": made["ownerKey"]}, {"X-Hub-Key": made["reviewKey"]}
        self.assertEqual(self.client.get(url).status_code, 404)
        got = self.client.get(url, headers=reviewer).json
        self.assertEqual((got["role"], got["student"]), ("reviewer", FULL))
        self.assertFalse([k for k in got if k.endswith("Hash")])
        body = {"scores": {**FULL, "p0_0": 2}, "reviewer": "Trần Văn B"}
        self.assertEqual(self.post(url + "/review", body, headers=owner).status_code, 404)
        self.assertEqual(self.post(url + "/review", {**body, "scores": {**FULL, "p0_0": 5}}, headers=reviewer).status_code, 400)
        self.assertEqual(self.post(url + "/review", {**body, "scores": {**FULL, "p0_0": True}}, headers=reviewer).status_code, 400)
        self.assertEqual(self.post(url + "/review", body, headers=reviewer).status_code, 200)
        self.assertEqual(self.client.get(url, headers=owner).json["review"]["scores"]["p0_0"], 2)
        self.assertEqual(self.client.delete(url, headers=reviewer).status_code, 404)
        self.assertEqual(self.client.delete(url, headers=owner).status_code, 200)
        self.assertEqual(self.client.get(url, headers=owner).status_code, 404)

    def test_tokens_are_stored_hashed(self):
        made = self.new_drl()
        raw = str(db.get_collection("hub_drl").find_one({"id": made["id"]}))
        self.assertNotIn(made["ownerKey"], raw)
        self.assertNotIn(made["reviewKey"], raw)

    def test_cv_confirmation_and_public_page(self):
        items = [{"type": "volunteer", "title": "Mùa hè xanh <script>", "org": "Đoàn Trường", "date": "7/2026"},
                 {"type": "award", "title": "Giải ba Olympic"}]
        made = self.post("/api/hub/cv", {**WHO, "items": items}).json
        url = "/api/hub/staff/cv/" + made["id"]
        body = {"officer": "Lê Thị C", "unit": "Phòng Công tác sinh viên",
                "decisions": [{"decision": "confirmed"}, {"decision": "rejected", "reason": "Thiếu giấy khen"}]}
        self.assertEqual(self.post(url, body).status_code, 403)
        self.assertEqual(self.post(url, {**body, "decisions": body["decisions"][:1]}, headers=self.staff).status_code, 400)
        code = self.post(url, body, headers=self.staff).json["code"]
        page = self.client.get("/xac-nhan/" + code)
        html = page.get_data(as_text=True)
        self.assertEqual(page.status_code, 200)
        self.assertIn("&lt;script&gt;", html)
        self.assertNotIn("Giải ba Olympic", html)
        self.assertNotIn(WHO["studentId"], html)
        self.assertEqual(self.client.get("/api/hub/cv/" + made["id"], headers={"X-Hub-Key": made["ownerKey"]}).json["code"], code)
        again = self.post(url, body, headers=self.staff).json["code"]
        self.assertEqual(self.client.get("/xac-nhan/" + code).status_code, 404)
        self.post(url + "/revoke", {}, headers=self.staff)
        self.assertEqual(self.client.get("/xac-nhan/" + again).status_code, 404)

    def test_edited_record_no_longer_verifies(self):
        made = self.post("/api/hub/cv", {**WHO, "items": [{"type": "award", "title": "Giải ba"}]}).json
        code = self.post("/api/hub/staff/cv/" + made["id"], {"officer": "C", "unit": "CTSV", "decisions": [{"decision": "confirmed"}]},
                         headers=self.staff).json["code"]
        db.get_collection("hub_cv").update_one({"id": made["id"]}, {"$set": {"name": "Người khác"}})
        self.assertEqual(self.client.get("/xac-nhan/" + code).status_code, 404)

    def test_anonymous_ticket_drops_identity(self):
        made = self.post("/api/hub/tickets", {**WHO, "anonymous": True, "question": "Em muốn hỏi về học phí ạ"}).json
        doc = db.get_collection("hub_tickets").find_one({"id": made["id"]})
        self.assertEqual((doc["name"], doc["studentId"]), ("", ""))
        self.post("/api/hub/staff/tickets/" + made["id"], {"text": "Em xem thông báo", "by": "Phòng CTSV"}, headers=self.staff)
        got = self.client.get("/api/hub/tickets/" + made["id"], headers={"X-Hub-Key": made["ownerKey"]}).json
        self.assertEqual(got["answer"]["text"], "Em xem thông báo")

    def test_staff_portal_is_off_without_a_long_key(self):
        with patch.dict(os.environ, {"HUB_STAFF_KEY": "ngan"}):
            self.assertEqual(self.client.get("/api/hub/staff/queue", headers={"X-Staff-Key": "ngan"}).status_code, 503)
        self.assertEqual(self.client.get("/api/hub/staff/queue", headers={"X-Staff-Key": "sai"}).status_code, 403)
        self.assertEqual(self.client.get("/api/hub/staff/queue", headers=self.staff).status_code, 200)

    def test_serverless_without_database_refuses_to_store(self):
        with patch.dict(os.environ, {"AWS_LAMBDA_FUNCTION_NAME": "web"}):
            self.assertFalse(self.client.get("/api/hub/status").json["storage"])
            self.assertEqual(self.post("/api/hub/tickets", {"question": "Câu hỏi đủ dài nhé"}).status_code, 503)

    def test_cors_only_for_the_phone_app(self):
        ok = self.client.get("/api/hub/status", headers={"Origin": "https://localhost"})
        self.assertEqual(ok.headers["Access-Control-Allow-Origin"], "https://localhost")
        bad = self.client.get("/api/hub/status", headers={"Origin": "https://evil.example"})
        self.assertNotIn("Access-Control-Allow-Origin", bad.headers)

    def test_ai_is_optional_and_handles_refusal(self):
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": ""}):
            self.assertEqual(self.post("/api/hub/ask", {"question": "Bảo lưu thế nào"}).status_code, 503)
        create = MagicMock()
        with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test"}), patch("anthropic.Anthropic") as cls:
            cls.return_value.beta.messages.create = create
            create.return_value = types.SimpleNamespace(stop_reason="end_turn", content=[types.SimpleNamespace(type="text", text="Nộp đơn.")])
            self.assertEqual(self.post("/api/hub/ask", {"question": "Bảo lưu thế nào", "cpa": 1.2}).json["answer"], "Nộp đơn.")
            self.assertEqual(create.call_args.kwargs["messages"], [{"role": "user", "content": "Bảo lưu thế nào"}])
            create.return_value = types.SimpleNamespace(stop_reason="refusal", content=[])
            self.assertEqual(self.post("/api/hub/ask", {"question": "Bảo lưu thế nào"}).status_code, 422)

    def test_rubric_caps_match_the_web_form(self):
        text = Path("static/app/hub/drl-rubric.js").read_text(encoding="utf-8")
        for name, const in (("b01", "const B01"), ("tt40", "const TT40")):
            block = text[text.index(const):]
            block = block[:block.index("\n];") if "\n];" in block else None]
            self.assertEqual([int(n) for n in re.findall(r"',\s*(\d+)\]", block)], sum(hub.RUBRIC_CAPS[name], []))
            self.assertEqual(sum(sum(hub.RUBRIC_CAPS[name], [])), 100)

    def test_new_circular_bands(self):
        s = {"noi_quy": 20, "hoc_tap": 15, "hoat_dong": 14, "cong_dan": 9, "can_bo": 10}
        self.assertEqual(regulations.drl_result(s, rubric="tt40")["band"], "Trung bình")
        with self.assertRaises(ValueError):
            regulations.drl_result({**s, "cong_dan": 16}, rubric="tt40")

    def test_content_files_are_complete(self):
        procs = json.loads(Path("static/data/procedures.json").read_text(encoding="utf-8"))
        cats = {c["id"] for c in procs["categories"]}
        for p in procs["procedures"]:
            self.assertIn(p["category"], cats)
            self.assertTrue(p["steps"] and p["office"] and p["source"], p["id"])
            for f in p["forms"]:
                self.assertTrue(f["url"].startswith("https://"), f)


if __name__ == "__main__":
    unittest.main()
