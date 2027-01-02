"""Đồng bộ giữa các máy: chỉ chủ tài khoản đọc được, hai máy ghi cùng lúc không đè nhau."""
import db
import hub_sync
from tests.test_hub_api import sign_in
from tests.test_hub_workflow import Base

TAG = "a" * 32
DATA = "QUJD" * 20


class SyncTests(Base):
    def setUp(self):
        db.get_collection("hub_sync").delete_many({})
        super().setUp()

    def put(self, who, rev, status, data=DATA, tag=TAG):
        r = self.call("POST", "sync", who, {"rev": rev, "data": data, "tag": tag})
        self.assertEqual(r.status_code, status, r.get_json())
        return r.get_json()

    def test_round_trip_and_conflict(self):
        self.assertEqual(self.ok("GET", "sync", self.an), {"rev": 0})
        self.assertEqual(self.put(self.an, 0, 201)["rev"], 1)
        self.put(self.an, 0, 409)
        self.assertEqual(self.put(self.an, 1, 200, "REVG" * 20)["rev"], 2)
        self.put(self.an, 1, 409)  # máy thứ hai còn cầm bản cũ
        self.put(self.an, 2, 409, tag="b" * 32)  # mã khác không được đè
        got = self.ok("GET", "sync", self.an)
        self.assertEqual((got["rev"], got["data"], got["tag"]), (2, "REVG" * 20, TAG))
        self.assertNotIn("data", self.ok("GET", "sync?rev=2", self.an))
        self.assertNotIn("data", self.ok("GET", "sync?head=1", self.an))

    def test_private_to_the_student(self):
        self.put(self.an, 0, 201)
        other = sign_in("student", "Bạn khác", studentId="B9")
        self.assertEqual(self.ok("GET", "sync", other), {"rev": 0})
        self.ok("DELETE", "sync", other)
        self.assertEqual(self.ok("GET", "sync", self.an)["rev"], 1)
        for who in (None, sign_in("lecturer", "Cô Hoa", classes=["24SPT"]), sign_in("admin", "QT")):
            self.assertIn(self.call("GET", "sync", who).status_code, (401, 403))
        self.ok("DELETE", "sync", self.an)
        self.assertEqual(self.ok("GET", "sync", self.an), {"rev": 0})

    def test_bad_bodies(self):
        self.put(self.an, 0, 400, "không phải base64" * 5)
        self.put(self.an, 0, 400, tag="A" * 32)
        self.put(self.an, True, 400)
        self.put(self.an, -1, 400)
        self.assertIn(self.call("POST", "sync", self.an, {"rev": 0, "tag": TAG, "data": "A" * (hub_sync.MAX_DATA + 4)}).status_code, (400, 413))
