# -*- coding: utf-8 -*-
"""Dữ liệu sai kiểu phải bị từ chối hoặc bỏ qua, không được làm máy chủ báo lỗi 500."""
import re
import unittest

from app import app, limiter

KEYS = ("courses schedule classes exams items student students accounts rubric scores title text question login password name role "
        "studentId slots start end minutes level cpa credits weeks day at target program_credits drl cohort rule weights summary tasks due "
        "evidence activities score10 letterGrade tin_chi semesterId").split()
VALUES = [None, 0, -1, 1e308, "", "x", "7h30", [], {}, [None], [[]], [{}], ["x"], True, {"a": None}]


class BadRequestTests(unittest.TestCase):
    def setUp(self):
        self.was = limiter.enabled, app.config.get("PROPAGATE_EXCEPTIONS")
        limiter.enabled, app.config["PROPAGATE_EXCEPTIONS"] = False, False
        self.client = app.test_client()

    def tearDown(self):
        limiter.enabled, app.config["PROPAGATE_EXCEPTIONS"] = self.was

    def test_no_route_breaks_on_garbage(self):
        headers = {"X-Ued-Device": "11111111-1111-4111-8111-111111111111"}
        broken = []
        for rule in app.url_map.iter_rules():
            if "POST" not in rule.methods or not rule.rule.startswith("/api/") or re.search("ocr|google|news|scan", rule.rule):
                continue
            path = re.sub(r"<[^>]+>", "abc123", rule.rule)
            for value in VALUES:
                row = {k: value for k in KEYS}
                for body in (value, row, {k: [row] for k in KEYS}, {"schedule": {"classes": [row], "exams": [row]}}):
                    # 503 là lời báo có chủ ý khi máy chủ chưa bật phần đó.
                    if self.client.post(path, json=body, headers=headers).status_code == 500:
                        broken.append((path, str(body)[:80]))
        self.assertEqual(broken, [])

    def test_browser_guards(self):
        head = self.client.get("/").headers
        self.assertEqual(head["X-Frame-Options"], "SAMEORIGIN")
        self.assertEqual(head["X-Content-Type-Options"], "nosniff")


if __name__ == "__main__":
    unittest.main()
