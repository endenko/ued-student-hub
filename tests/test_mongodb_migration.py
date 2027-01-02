# -*- coding: utf-8 -*-
"""Tests for MongoDB Atlas (PyMongo) migration across db, seed_db, app, roadmap, api_v2, calendar_feed."""
from __future__ import annotations

import os
import unittest
from unittest.mock import MagicMock, patch

os.environ.setdefault("OCR_LIGHT", "1")

import certifi
import dns  # noqa: F401
import pymongo

import app as app_mod
import calendar_feed
import db
import hub_core


class MongoMigrationTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = app_mod.app.test_client()

    def test_no_sqlite3_imports_in_migrated_files(self):
        for fname in ("db.py", "seed_db.py", "roadmap.py", "api_v2.py", "calendar_feed.py"):
            with open(fname, "r", encoding="utf-8") as fh:
                content = fh.read()
            self.assertNotIn("import sqlite3", content, f"sqlite3 import left in {fname}")
            self.assertNotIn("db.get_db()", content, f"db.get_db() left in {fname}")

    def test_connect_mongo_uses_pymongo_client_and_certifi(self):
        mock_client = MagicMock()
        mock_db = MagicMock()
        mock_client.__getitem__.return_value = mock_db
        try:
            with patch("pymongo.MongoClient", return_value=mock_client) as mock_ctor:
                mdb = db.connect_mongo(
                    uri="mongodb+srv://user:pass@cluster.example.net/ued_test",
                    db_name=None,
                    force_reconnect=True,
                )
                self.assertIs(mdb, mock_db)
                mock_ctor.assert_called_once()
                args, kwargs = mock_ctor.call_args
                self.assertEqual(args[0], "mongodb+srv://user:pass@cluster.example.net/ued_test")
                self.assertEqual(kwargs.get("tlsCAFile"), certifi.where())
                mock_client.admin.command.assert_called_once_with("ping")
                self.assertEqual(db.db_status()["db_name"], "ued_test")
                self.assertEqual(db.db_status()["backend"], "mongodb_atlas")
        finally:
            db.reset_connection()
            hub_core._indexed.clear()  # kho mới thì phải tạo lại chỉ mục duy nhất
            db.connect_mongo()
            db.init_db()
            db.seed_from_csv()

    def test_health_exposes_database_status(self):
        r = self.client.get("/health")
        self.assertEqual(r.status_code, 200)
        body = r.get_json()
        self.assertIn("database", body)
        self.assertEqual(body["database"]["pymongo_version"], pymongo.__version__)
        self.assertIn(body["database"]["backend"], ("mongodb_atlas", "memory_mongo_fallback"))

    def test_calendar_feed_and_google_session_mongodb_crud(self):
        tok1 = calendar_feed.save_feed({"week_start": "2026-08-17", "classes": [], "exams": []})
        self.assertIsNotNone(calendar_feed.load_feed(tok1))
        tok2 = calendar_feed.save_feed({"week_start": "2026-08-24", "classes": [], "exams": []}, previous=tok1)
        self.assertIsNone(calendar_feed.load_feed(tok1))
        self.assertEqual(calendar_feed.load_feed(tok2)["week_start"], "2026-08-24")
        calendar_feed.revoke_feed(tok2)
        self.assertIsNone(calendar_feed.load_feed(tok2))

        sid = "test_mongo_google_sid"
        calendar_feed.save_google(sid, "refresh_1", "cal_abc")
        row1 = calendar_feed.google_session(sid)
        self.assertEqual(row1["calendar_id"], "cal_abc")
        # Updating with empty calendar_id must preserve existing calendar_id
        calendar_feed.save_google(sid, "refresh_2", "")
        row2 = calendar_feed.google_session(sid)
        self.assertEqual(row2["refresh_token"], "refresh_2")
        self.assertEqual(row2["calendar_id"], "cal_abc")

    def test_api_v2_courses_query_and_pagination(self):
        r_search = self.client.get("/api/academic/courses?q=triet+hoc&limit=5")
        self.assertEqual(r_search.status_code, 200)
        body_s = r_search.get_json()
        self.assertTrue(body_s["success"])
        self.assertGreater(body_s["total"], 0)

        r_page = self.client.get("/api/academic/courses?limit=10&offset=0")
        self.assertEqual(r_page.status_code, 200)
        body_p = r_page.get_json()
        self.assertTrue(body_p["success"])
        self.assertEqual(len(body_p["courses"]), 10)
        self.assertGreater(body_p["total"], 1000)


if __name__ == "__main__":
    unittest.main()
