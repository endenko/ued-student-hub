# -*- coding: utf-8 -*-
"""Ảnh chụp màn hình bằng máy ảnh điện thoại: nghiêng, ám màu, xoay ngang, lộn ngược, chụp xa, rung. Dựng bằng tests/ocr_bench/camera.py, dữ liệu bịa."""
import json
import os
import sys

import pytest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.dirname(HERE), os.path.join(HERE, "ocr_bench")]

import app  # noqa: E402
import schedule_ocr  # noqa: E402
from ocr.tidy import tidy  # noqa: E402
from run import scan, score  # noqa: E402

FOLDER = os.path.join(HERE, "fixtures", "camera")
with open(os.path.join(FOLDER, "index.json"), encoding="utf-8") as handle:
    INDEX = json.load(handle)
READABLE = [i for i in INDEX if "shaken" not in i["file"]]


@pytest.mark.parametrize("item", READABLE, ids=[i["file"] for i in READABLE])
def test_photo_of_a_monitor(item):
    result, _ = scan(os.path.join(FOLDER, item["file"]), item["kind"])
    good, total, bad = score(item["kind"], item["rows"], result["rows"])
    assert good / total >= .96, bad
    assert not [b for b in bad if ".tiet" in b or ".tuan" in b], bad


def test_shaken_photo_asks_for_a_new_one():
    result, _ = scan(os.path.join(FOLDER, "timetable0-shaken.jpg"), "timetable")
    assert not result["success"] and result["retake"] and "chụp lại" in result["error"]


def _word(text, x=100, y=100, conf=.9):
    return {"text": text, "x": x, "y": y, "w": 60, "conf": conf}


@pytest.mark.parametrize("raw,want", [("07:3010 12-2026", "07:30 10-12-2026"), ("23:30 26-01 2027", "13:30 26-01-2027"), ("£3:30 23-12-2025", "13:30 23-12-2026"),
                                      ("14-12·2028", "14-12-2026"), ("3I231022", "31231022"), ("23-0108", "23-0108"), ("30-08-2005", "30-08-2005")])
def test_misread_characters_are_put_right(raw, want):
    words = tidy([_word("Lịch thi - Học kỳ: 1 - Năm học: 2026 - 2027", y=10), _word(raw)])
    assert words[1]["text"] == want


def test_missing_decimal_point_only_in_a_score_column():
    words = [_word("31231022", 100, 100), _word("8.5", 900, 100), _word("31231023", 100, 140), _word("61", 902, 140), _word("7.0", 901, 180), _word("61", 400, 140)]
    assert [w["text"] for w in tidy(words)][3:] == ["6.1", "7.0", "61"]


def test_rooms_and_teachers():
    assert [schedule_ocr.fix_room(r) for r in ("B1 102", "A5 408", "82-207", "C2105", "2 B2-207", "D5-404", "Sân A")] == ["B1.102", "A5-408", "B2-207", "C2-105", "B2-207", "D5-404", "Sân A"]
    assert schedule_ocr.fix_teacher("Däng Th: Ha") == "Đặng Thị Hà"
    assert schedule_ocr.fix_teacher("Võ Minh Đức") == "Võ Minh Đức"
    assert schedule_ocr._marks_only("x × ×") and not schedule_ocr._marks_only("Xuân")


def test_week_marks_never_become_a_teacher_or_extra_classes():
    """Lỗi người dùng gặp trên máy thật: không thấy lưới thì dấu x của tuần thành tên giảng viên và mỗi khối x thành một buổi học."""
    words = [_word(str(n), 500 + 20 * n, 50) for n in range(1, 16)] + [_word("Thứ", 40, 50), _word("Mã HP", 120, 50), _word("Giảng viên", 860, 50), _word("Phòng", 940, 50)]
    words += [_word("3", 40, 100), _word("31231022", 120, 100), _word("x × ×", 860, 100), _word("A5-301", 940, 100)]
    words += [_word("x", 500 + 20 * n, 100) for n in (1, 2, 5, 6, 9, 10)]
    rows = schedule_ocr.parse_timetable(words)["rows"]
    assert len(rows) == 1 and rows[0]["giang_vien"] == "" and rows[0]["tiet"] == [] and "tiết học" in rows[0]["missing_fields"]
