# -*- coding: utf-8 -*-
"""Điện thoại tự đọc ảnh rồi gửi chữ lên; máy chủ chỉ xếp bảng, và chỉ đọc ảnh hộ có giới hạn."""
import io
import os
import unittest
from unittest import mock

import app as hub
import ocr_queue
from app import app, limiter


def line(y, *cells):
    return [{"text": text, "x": x, "y": y, "w": len(text) * 9.0, "conf": .98} for x, text in cells]


EXAM = (line(40, (80, "Mã HP"), (260, "Tên học phần"), (620, "Ngày thi"), (820, "Giờ thi"), (980, "Phòng"))
        + line(90, (80, "31621056"), (260, "Cơ sở dữ liệu"), (620, "12-12-2026"), (820, "13:30"), (980, "D5-404")))


class PhoneScanTests(unittest.TestCase):
    def setUp(self):
        self.client = app.test_client()
        limiter.reset()

    tearDown = setUp

    def send(self, **data):
        return self.client.post("/api/ocr/words", json=data)

    def test_words_become_an_exam_row(self):
        body = self.send(words=EXAM, grid=None, mode="exam", photo=False).get_json()
        self.assertTrue(body["success"], body)
        row = body["rows"][0]
        self.assertEqual((row["ma_hp"], row["iso_date"], row["gio"], row["phong"]), ("31621056", "2026-12-12", "13:30", "D5-404"))

    def test_nothing_is_queued_or_read_from_an_image(self):
        with mock.patch.object(hub, "_run_ocr_file") as read, mock.patch.object(ocr_queue.queue, "submit") as queued:
            self.assertEqual(self.send(words=EXAM, mode="exam").status_code, 200)
        read.assert_not_called()
        queued.assert_not_called()

    def test_wrong_shapes_are_refused(self):
        good = EXAM[0]
        grid = {"width": 900, "bottom": 10, "stop": 800, "cols": [[1, 2]] * 30, "marks": [[1]], "clear": True}
        for data in ({}, {"words": 5}, {"words": [{**good, "x": "1"}]}, {"words": [{**good, "x": float("nan")}]}, {"words": [{**good, "text": 1}]},
                     {"words": [good], "grid": {**grid, "cols": [[1, 2]] * 5000}}, {"words": [good], "grid": {**grid, "marks": [["x"]]}}, {"words": [good], "grid": 7}):
            self.assertEqual(self.send(**data).status_code, 400, str(data)[:80])
        self.assertEqual(self.client.post("/api/ocr/words", json=[1]).status_code, 400)
        self.assertEqual(self.client.post("/api/ocr/words", data="x" * 400_001, content_type="application/json").status_code, 413)

    def test_phone_only_server_never_takes_images(self):
        with mock.patch.dict(os.environ, {"OCR_ENABLED": "phone"}):
            self.assertEqual(self.client.get("/api/ocr/options").get_json(), {"server": "off", "phone": True})
            self.assertEqual(self.send(words=EXAM, mode="exam").status_code, 200)
            for url in ("/api/ocr/jobs", "/api/ocr/scan", "/api/process_ocr", "/api/scan_detail_score"):
                self.assertEqual(self.client.post(url).status_code, 503, url)
        with mock.patch.dict(os.environ, {"OCR_ENABLED": "0"}):
            self.assertEqual(self.send(words=EXAM, mode="exam").status_code, 503)

    def test_spare_reading_has_a_daily_cap_for_everyone(self):
        def post(device):
            return self.client.post("/api/ocr/scan", headers={"X-Ued-Device": device * 20}, content_type="multipart/form-data",
                                    data={"mode": "exam", "file_anh": (io.BytesIO(b"x"), "a.png")})
        with mock.patch.object(hub, "SERVER_SCANS", 2), mock.patch.object(hub, "_run_ocr_file", return_value={"success": True}):
            self.assertEqual([post(d).status_code for d in "abc"], [200, 200, 429])
            self.assertIn("dán bảng", post("d").get_json()["error"])

    def test_reader_files_are_served_with_a_long_cache(self):
        for name in ("worker.js", "letters.json", "det.onnx"):
            with self.client.get(f"/scan/{name}?v=1") as res:
                self.assertEqual(res.status_code, 200, name)
                self.assertIn("immutable", res.headers["Cache-Control"])
        # Thiếu dòng này thì trang và bộ đọc chỉ dùng được một nhân
        for url in ("/", "/scan/worker.js"):
            with self.client.get(url) as res:
                self.assertEqual(res.headers["Document-Isolation-Policy"], "isolate-and-credentialless")
        self.assertEqual(self.client.get("/scan/../app.py").status_code, 404)


if __name__ == "__main__":
    unittest.main()
