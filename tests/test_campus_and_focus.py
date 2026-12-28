# -*- coding: utf-8 -*-
"""Tests for UED Campus room decoder, static module serving, and SW v8 assets."""
from __future__ import annotations

import json
import os
import shutil
import subprocess
import unittest

os.environ.setdefault("OCR_LIGHT", "1")
import app as app_mod


class CampusAndFocusTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = app_mod.app.test_client()

    def test_static_assets_and_sw_v8(self):
        for url in ("/static/app/ued-campus.js", "/static/app/views/campus-map.js", "/static/app/views/study-hub.js"):
            r = self.client.get(url)
            self.assertEqual(r.status_code, 200, url)
        sw = self.client.get("/sw.js")
        self.assertEqual(sw.status_code, 200)
        text = sw.get_data(as_text=True)
        self.assertIn("ued-calculate-static-v19-agenda", text)
        self.assertIn("/static/app/main.js?v=roles1", text)
        self.assertIn("/static/app/views/student.js?v=hub1", text)
        self.assertIn("/static/app/main.js?v=roles1", self.client.get("/").get_data(as_text=True))
        self.assertIn("focus_lock", text)
        self.assertIn("/static/app/ued-campus.js", text)
        self.assertIn("/static/app/views/campus-map.js", text)

        mf = self.client.get("/manifest.webmanifest")
        self.assertEqual(mf.status_code, 200)
        shortcuts = json.loads(mf.get_data(as_text=True)).get("shortcuts") or []
        urls = {s.get("url") for s in shortcuts}
        self.assertIn("/#study", urls)
        self.assertIn("/#campus", urls)

    def test_decode_ued_room_via_node(self):
        if not shutil.which("node"):
            self.skipTest("Node.js not available")
        script = r"""
import('./static/app/ued-campus.js').then((m) => {
  const cases = [
    'A5-206', 'B3.102', 'D5 404', 'TC-207', 'Hội trường A5',
    'Sân B', 'Thư viện', 'Online', 'Phòng đặc biệt XYZ'
  ];
  console.log(JSON.stringify(cases.map((c) => m.decodeUedRoom(c))));
});
"""
        out = subprocess.check_output(["node", "--input-type=module", "-e", script], text=True, encoding="utf-8")
        res = {item["raw"]: item for item in json.loads(out)}

        self.assertEqual(res["A5-206"]["buildingId"], "A")
        self.assertEqual(res["A5-206"]["floor"], 2)
        self.assertEqual(res["A5-206"]["roomNo"], "06")
        self.assertIn("Nhà Khuê Văn", res["A5-206"]["summary"])

        self.assertEqual(res["B3.102"]["buildingId"], "B")
        self.assertEqual(res["B3.102"]["floor"], 1)
        self.assertEqual(res["B3.102"]["roomNo"], "02")

        self.assertEqual(res["D5 404"]["buildingId"], "D")
        self.assertEqual(res["D5 404"]["floor"], 4)

        self.assertEqual(res["TC-207"]["buildingId"], "TC")
        self.assertEqual(res["TC-207"]["floor"], 2)

        self.assertEqual(res["Hội trường A5"]["buildingId"], "A")
        self.assertIsNone(res["Hội trường A5"]["floor"])

        self.assertEqual(res["Sân B"]["buildingId"], "SPORT")
        self.assertIsNone(res["Sân B"]["floor"])

        self.assertEqual(res["Thư viện"]["buildingId"], "LIB")
        self.assertTrue(res["Online"]["isOnline"])

        # Unknown room must NOT fabricate building or floor
        self.assertFalse(res["Phòng đặc biệt XYZ"]["matched"])
        self.assertIsNone(res["Phòng đặc biệt XYZ"]["floor"])
        self.assertIsNone(res["Phòng đặc biệt XYZ"]["buildingId"])


if __name__ == "__main__":
    unittest.main()
