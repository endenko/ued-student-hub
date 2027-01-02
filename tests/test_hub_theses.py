"""Đề tài gửi thầy cô: danh bạ, gửi, góp ý, nhận, từ chối, tiến độ, ai đọc được gì."""
import db
from tests.test_hub_api import sign_in
from tests.test_hub_workflow import Base

TEXT = "Em xin thầy cô hướng dẫn đề tài này ạ."


class ThesisTests(Base):
    @staticmethod
    def wipe():
        for name in ("theses", "thesis_locks", "mentors"):
            db.get_collection("hub_" + name).delete_many({})

    def setUp(self):
        self.wipe()
        self.addCleanup(self.wipe)  # hộp thông báo của bài kiểm khác dùng chung kho
        super().setUp()
        self.ids = {n: self.ok("GET", "mentors/me", w)["mentor"]["id"] for n, w in (("hoa", self.hoa), ("nam", self.nam))}

    def send(self, to="nam", who=None, status=201, **extra):
        r = self.call("POST", "theses", who or self.an, {"lecturerId": self.ids[to], "kind": "kltn", "ref": "th1", "title": "Dạy học dự án", "text": TEXT, **extra})
        self.assertEqual(r.status_code, status, r.json)
        return r.json

    def act(self, t, who, code=200, **body):
        r = self.call("POST", f"theses/{t['id']}", who, body)
        self.assertEqual(r.status_code, code, r.json)
        return r.json

    def seen(self, who):
        return [e["title"] for e in self.ok("GET", "inbox", who)["events"] if e["kind"] == "thesis"]

    def test_contacts_need_sign_in_and_are_checked(self):
        self.assertEqual(self.call("GET", "mentors").status_code, 401)
        self.assertEqual(self.call("POST", "mentors/me", self.an, {}).status_code, 403)
        for bad in ({"email": "khong-phai"}, {"phone": "abc"}, {"phone": "12"}, {"topics": "x"}, {"topics": ["x"] * 13}, {"topics": ["x" * 81]}, {"max": -1}, {"max": True}):
            self.assertEqual(self.call("POST", "mentors/me", self.nam, bad).status_code, 400, bad)
        self.ok("POST", "mentors/me", self.nam, {"email": "nam@gv.example", "phone": "0100 000 001", "topics": ["Dạy học số", " Dạy  học số "], "max": 2, "degree": "TS"})
        nam = next(m for m in self.ok("GET", "mentors", self.an)["mentors"] if m["id"] == self.ids["nam"])
        self.assertEqual((nam["email"], nam["phone"], nam["topics"], nam["max"], nam["taken"], nam["accepting"]), ("nam@gv.example", "0100 000 001", ["Dạy học số"], 2, 0, True))
        self.assertNotIn("login", nam)

    def test_from_first_send_to_done(self):
        t = self.send()  # thầy Nam không phụ trách lớp của An vẫn nhận được
        self.assertEqual((t["status"], t["className"]), ("sent", "24SPT1"))
        self.assertEqual(self.seen(self.nam), ["Lê An gửi đề tài cho thầy cô"])
        self.assertEqual(self.seen(self.hoa), [])
        self.act(t, self.nam, 400, status="changes", text="")
        self.act(t, self.nam, status="changes", text="Thu hẹp phạm vi.\nThêm câu hỏi nghiên cứu.")
        self.assertEqual(self.seen(self.an), ["Thầy Nam góp ý đề tài, chờ bạn sửa"])
        t = self.act(t, self.an, title="Dạy học dự án lớp 10", text="Em đã sửa theo góp ý ạ.", link="https://vi-du.example/de-cuong")
        self.assertEqual((t["status"], t["title"], t["messages"][-1]["what"]), ("sent", "Dạy học dự án lớp 10", "resent"))
        self.act(t, self.an, 400, text="Xong một nửa", progress=50)
        self.act(t, self.nam, status="accepted")
        self.act(t, self.an, 409, withdraw=True)
        self.act(t, self.an, 400, text="Xong", progress=101)
        t = self.act(t, self.an, text="Em xong chương 1.", progress=40)
        self.assertEqual((t["progress"], t["messages"][-1]["progress"]), (40, 40))
        self.act(t, self.nam, 409, status="changes", text="Sửa")
        self.act(t, self.nam, status="done")
        self.act(t, self.an, 409, text="Em cảm ơn thầy.")
        self.assertEqual(self.ok("GET", "theses", self.an)["theses"][0]["status"], "done")

    def test_one_lecturer_at_a_time(self):
        t = self.send()
        self.assertIn("Thầy Nam", self.send("hoa", status=409)["error"])
        self.send("hoa", status=409, ref="th2")  # khóa luận tốt nghiệp chỉ có một
        self.send("hoa", kind="tieuluan", ref="th3")
        self.act(t, self.nam, status="declined", text="Thầy đã đủ đề tài.")
        t = self.send("hoa")
        self.act(t, self.an, withdraw=True)
        self.send()

    def test_only_the_two_people_read_it(self):
        t = self.send()
        other = sign_in("student", "Bình", studentId="A2")
        for who, want in ((other, 404), (self.hoa, 404), (self.admin, 403), (None, 401)):
            self.act(t, who, want, text="Cho tôi xem")
        self.assertEqual(self.ok("GET", "theses", other)["theses"], [])
        self.assertEqual(self.ok("GET", "theses", self.hoa)["theses"], [])
        self.assertEqual(self.call("GET", "theses", self.admin).status_code, 403)
        self.act(t, self.an, 400, text="Xem ở đây", link="javascript:alert(1)")

    def test_full_or_paused_lecturer_takes_no_more(self):
        self.ok("POST", "mentors/me", self.nam, {"max": 1})
        self.act(self.send(), self.nam, status="accepted")
        other = sign_in("student", "Bình", studentId="A2")
        self.send(who=other, status=409)
        self.ok("POST", "mentors/me", self.nam, {"max": 2})
        t = self.send(who=other)
        self.act(t, other, withdraw=True)
        self.ok("POST", "mentors/me", self.nam, {"open": False})
        self.send(who=other, status=409)

    def test_student_is_not_stuck_when_the_account_is_closed(self):
        t = self.send()
        self.act(t, self.nam, status="accepted")
        self.ok("POST", f"admin/accounts/{self.ids['nam']}", self.admin, {"active": False})
        self.act(t, self.an, withdraw=True)
        self.send("hoa")
