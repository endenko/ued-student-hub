"""Mọi đường của hệ thống ba vai trò, gọi bằng từng vai trò với dữ liệu sai kiểu và mã thật: không được lỗi 500, không được lọt quyền."""
import re
import unittest

import db
from app import app
from tests.test_hub_api import FULL
from tests.test_hub_workflow import TERM, Base, vn

KEYS = ("title text question name login role unit studentId students classes className scores rubric term evidence discipline items type org date place start end "
        "deadline capacity faculty checkin present state minutes code from to topic due done id level cpa credits debt reasons cohort asOf last audience until action "
        "note reviewer office answer status decisions reason close marks cancel messages accounts active reset old new password scope item plan link accept days questions answers until anonymous share remind data rev tag lecturerId ref progress withdraw email phone topics max open degree").split()
VALUES = [None, 0, -1, 1e308, "", "x", [], {}, [None], [[]], [{}], ["x"], True, {"$ne": None}, "9" * 400]
GET_KEYS = "role login q term page level className faculty state kind since from to date classes contact limit".split()


class GarbageTests(Base):
    def setUp(self):
        super().setUp()
        self.was = app.config.get("PROPAGATE_EXCEPTIONS")
        app.config["PROPAGATE_EXCEPTIONS"] = False
        self.addCleanup(app.config.__setitem__, "PROPAGATE_EXCEPTIONS", self.was)
        self.addCleanup(self.wipe)  # bài kiểm khác dùng chung kho, không để lại buổi điểm danh hay hoạt động đang mở
        from tests.test_hub_api import sign_in
        self.ctsv = sign_in("staff", "Thầy Công", unit="ctsv")
        self.roles = {"khách": {}, "sinh viên": self.an, "giảng viên": self.hoa, "chuyên viên": self.ctsv, "quản trị": self.admin}

    @staticmethod
    def wipe():
        for name in ("rolls", "roll_marks", "roll_tries", "events", "event_regs", "surveys", "survey_answers", "survey_done", "sync", "notices", "slots", "theses", "thesis_locks", "mentors"):
            db.get_collection("hub_" + name).delete_many({})

    def ids(self):
        """Dựng lại bản ghi thật cho từng lượt, vì lượt trước có thể đã xóa."""
        case = self.ok("POST", "cases", self.an, {"topic": "hoc-tap", "text": "Em hỏi"})["id"]
        event = self.ok("POST", "events", self.ctsv, {"title": "Ngày hội", "type": "academic", "org": "CTSV", "start": vn(days=1), "end": vn(days=1, hours=2), "place": "A5", "term": TERM})["id"]
        ticket = self.ok("POST", "tickets", self.an, {"office": "ctsv", "question": "Em xin giấy xác nhận"})["id"]
        cv = self.ok("POST", "cv", self.an, {"name": "Lê An", "studentId": "A1", "items": [{"type": "volunteer", "title": "Hiến máu", "org": "Đoàn"}]})["id"]
        sheet = self.ok("POST", "drl", self.an, {"name": "X", "studentId": "Y", "rubric": "b01", "term": TERM, "scores": FULL})["id"]
        db.get_collection("hub_rolls").delete_many({})
        roll = self.ok("POST", "rolls", self.hoa, {"className": "24SPT1", "title": "Họp lớp", "minutes": 10})["id"]
        survey = self.ok("POST", "surveys", self.ctsv, {"title": "Góp ý", "until": vn(days=3)[:10], "questions": [{"kind": "one", "title": "A?", "options": ["1", "2"]}, {"kind": "text", "title": "B?"}]})["id"]
        db.get_collection("hub_theses").delete_many({})
        db.get_collection("hub_mentors").delete_many({})
        db.get_collection("hub_thesis_locks").delete_many({})
        teacher = self.ok("GET", "mentors/me", self.hoa)["mentor"]["id"]
        thesis = self.ok("POST", "theses", self.an, {"lecturerId": teacher, "kind": "kltn", "title": "Dạy học dự án", "text": "Em xin thầy cô hướng dẫn ạ."})["id"]
        return {"thesis_id": thesis, "survey_id": survey, "case_id": case, "event_id": event, "sheet_id": sheet, "roll_id": roll, "student_id": "A1",
                "item_id": [ticket, cv, sheet]}

    def routes(self):
        for rule in app.url_map.iter_rules():
            if rule.rule.startswith("/api/hub/") and not re.search("auth/(logout|password)|/ask$", rule.rule):
                for method in sorted(rule.methods - {"HEAD", "OPTIONS"}):
                    yield rule.rule, method

    def test_no_signed_in_route_breaks_on_garbage(self):
        broken = set()
        for name, who in self.roles.items():
            ids = self.ids()
            for rule, method in self.routes():
                if method == "DELETE":
                    continue
                for item in (ids["item_id"] if "<item_id>" in rule else [None]):
                    path = re.sub(r"<(\w+)>", lambda m: str(item if m[1] == "item_id" else ids.get(m[1], "abc123")), rule)
                    for value in VALUES:
                        if method == "GET":
                            if isinstance(value, (str, int, float)):
                                res = self.c.get(path, query_string={k: value for k in GET_KEYS}, headers=who)
                                if res.status_code >= 500:
                                    broken.add((name, method, rule, str(value)[:20]))
                            continue
                        row = {k: value for k in KEYS}
                        bodies = [value, row, {k: [row] for k in KEYS}] + [{k: value} for k in KEYS if value in (None, 1e308) or isinstance(value, (list, dict))]
                        for body in bodies:
                            res = self.c.open(path, method=method, json=body, headers=who)
                            if res.status_code >= 500:
                                broken.add((name, method, rule, str(body)[:60]))
        self.assertEqual(sorted(broken), [])

    def test_who_may_open_what(self):
        """Chỉ những đường này mở được khi chưa đăng nhập, và sinh viên không vào được phần của cán bộ."""
        ids = self.ids()
        free, leaks = set(), set()
        for rule, method in self.routes():
            if method != "GET":
                continue
            path = re.sub(r"<(\w+)>", lambda m: str(ids["item_id"][0] if m[1] == "item_id" else ids.get(m[1], "abc123")), rule)
            if self.c.get(path).status_code == 200:
                free.add(rule)
            if re.search("/(admin|staff|class|manage|summary)", rule) and self.c.get(path, headers=self.an).status_code == 200:
                leaks.add(rule)
        self.assertEqual(free, {"/api/hub/status", "/api/hub/events", "/api/hub/notices", "/api/hub/procedures", "/api/hub/inbox"})
        self.assertEqual(leaks, set())


if __name__ == "__main__":
    unittest.main()
