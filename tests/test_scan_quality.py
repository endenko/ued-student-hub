# -*- coding: utf-8 -*-
"""Ảnh chụp màn hình bằng điện thoại và ảnh gửi qua Zalo phải đọc đúng từng ô. Ảnh dựng bằng tests/ocr_bench/make.py, tên và điểm là bịa."""
import io
import os
import sys

import pytest
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path[:0] = [os.path.dirname(HERE), os.path.join(HERE, "ocr_bench")]

import json  # noqa: E402

import app  # noqa: E402
import db  # noqa: E402
import ocr_summary  # noqa: E402
from ocr import prepare  # noqa: E402
from run import scan, score  # noqa: E402

FOLDER = os.path.join(HERE, "fixtures", "scan")
with open(os.path.join(FOLDER, "index.json"), encoding="utf-8") as handle:
    INDEX = json.load(handle)


@pytest.mark.parametrize("item", INDEX, ids=[i["file"] for i in INDEX])
def test_every_cell_is_read(item):
    result, _ = scan(os.path.join(FOLDER, item["file"]), "auto")
    assert result["mode"] == item["kind"]
    good, total, bad = score(item["kind"], item["rows"], result["rows"])
    assert good == total, bad
    assert len(result["rows"]) == len(item["rows"])


def test_grade_tail_ignores_icon_noise_and_flags_conflict():
    one = app._grades_from_tail("9,4 A * B +")
    assert (one["diem_10"], one["diem_he_4"], one["lan"]) == (9.4, "A", 1)
    two = app._grades_from_tail("3,5 7,2 F B")
    assert (two["diem_10"], two["diem_he_4"], two["lan"]) == (7.2, "B", 2)
    assert app._grades_from_tail("6,1 B+")["conflict"]
    assert not app._grades_from_tail("8,1 B+")["conflict"]


def test_missing_credit_is_not_taken_from_the_mark():
    row, = app.parse_computer(["3 31221010 An toàn thông tin 23-0101 8,6 A"])
    assert (row["tin_chi"], row["diem_10"], row["percentage"]) == (2, 8.6, "50%")
    zero, = app.parse_computer(["2 00201264 Giáo dục quốc phòng 23-0101 0 *"])
    assert zero["tin_chi"] == 0


def test_misread_code_is_fixed_only_when_name_agrees():
    assert db.match_course("31221011", "An toàn thông tin")[0] == "31221010"
    code, _hit, agrees = db.match_course("31221010", "Lịch sử thế giới cổ trung đại")
    assert code == "31221010" and not agrees


def test_dropped_letters_in_semester_label():
    lines = ["Diém trung binh hc ky hê 4 3.74"]
    assert ocr_summary.parse_cpa_summary([], lines)["summary"]["gpa_4"] == 3.74


def test_huge_png_is_refused(tmp_path, monkeypatch):
    monkeypatch.setattr(prepare, "MAX_PIXELS", 1000)
    path = tmp_path / "to.png"
    Image.new("RGB", (100, 100)).save(path)
    with pytest.raises(prepare.PhotoPrepareError):
        prepare.prepare_scan(str(path))


def test_server_error_text_is_not_leaked(tmp_path, monkeypatch):
    monkeypatch.setattr(app.engines, "computer_words", lambda _p: 1 / 0)
    path = tmp_path / "anh.png"
    Image.new("RGB", (400, 200), "white").save(path)
    result = app._run_ocr_file(str(path), "auto")
    assert not result["success"] and "division" not in result["error"]
    assert not path.exists()


def test_upload_is_removed_after_scan():
    client = app.app.test_client()
    folder = app.app.config["UPLOAD_FOLDER"]
    before = set(os.listdir(folder))
    client.post("/api/ocr/auto", data={"file_anh": (io.BytesIO(b"x"), "a.png")}, content_type="multipart/form-data")
    assert set(os.listdir(folder)) <= before
