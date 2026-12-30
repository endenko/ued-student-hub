# -*- coding: utf-8 -*-
"""Sửa những lỗi đọc chữ mà ngữ cảnh của bảng QLHT cho biết chắc: mã môn 8 số, năm thi nằm trong năm học, điểm có dấu phẩy."""
from __future__ import annotations

import re

from utils import normalize

_AS_DIGIT = str.maketrans("OoQDIl|ZzSsBGb£", "000011122558661")


def _codes(words):
    import db
    for w in words:
        raw = w["text"].strip()
        if re.fullmatch(r"\d{8}", raw) or not 8 <= len(raw) <= 9 or sum(c.isdigit() for c in raw) < 6:
            continue
        guess = raw.translate(_AS_DIGIT)
        if len(guess) == 9:
            guess = guess.replace(".", "", 1) if "." in guess else guess
        if re.fullmatch(r"\d{8}", guess):
            w["text"] = guess
        elif len(guess) == 8:  # còn ký tự lạ: chỉ nhận khi danh mục có đúng một mã khớp
            pattern = re.compile("".join(c if c.isdigit() else r"\d" for c in guess))
            hits = {c for c, _, _ in db._codes() if pattern.fullmatch(c)}
            # không chắc thì để 0 và hạ độ tin, bước đối chiếu tên môn sẽ sửa hoặc báo xem lại
            w["text"] = hits.pop() if len(hits) == 1 else "".join(c if c.isdigit() else "0" for c in guess)
            w["conf"] = min(w.get("conf", .5), .5)


def _dates(words):
    text = normalize(" ".join(w["text"] for w in words))
    year = re.search(r"nam hoc\D{0,4}(20\d\d|\w{4})\s*[-–]?\s*(20\d\d)", text)
    first = int(year[2]) - 1 if year else 0
    def real_year(month, seen):
        if not first or seen in (first, first + 1) or abs(seen - first) >= 6:
            return seen
        return first if month >= 8 else first + 1  # năm thi phải nằm trong năm học

    for w in words:
        raw = w["text"].strip()
        digits = re.sub(r"\D", "", raw.translate(_AS_DIGIT)) if sum(c.isdigit() for c in raw) >= 10 else ""
        whole = re.fullmatch(r"([0-2]\d)([0-5]\d)([0-3]\d)([01]\d)(20\d\d)", digits) if len(raw) <= 20 else None
        if whole and 1 <= int(whole[4]) <= 12:  # giờ và ngày thi dính nhau hoặc sai dấu ngăn
            hour = int(whole[1]) - (10 if int(whole[1]) > 21 else 0)  # 13 giờ hay bị đọc thành 23
            minute = whole[2] if whole[2][1] in "05" else whole[2][0] + "0"
            w["text"] = f"{hour:02d}:{minute} {whole[3]}-{whole[4]}-{real_year(int(whole[4]), int(whole[5]))}"
            continue
        m = re.fullmatch(r"([0-3]\d)\s?[-–/.,·: ]\s?([01]\d)\s?[-–/.,·: ]{0,2}\s?(20\d\d)", raw)
        if m and 1 <= int(m[2]) <= 12:
            w["text"] = f"{m[1]}-{m[2]}-{real_year(int(m[2]), int(m[3]))}"


def _scores(words):
    """Cột điểm hệ 10: 61 là 6,1. Chỉ sửa khi cả cột rõ ràng là điểm có phần lẻ."""
    points = [w for w in words if re.fullmatch(r"\d[.,]\d", w["text"].strip())]
    codes = [w for w in words if re.fullmatch(r"\d{8}", w["text"].strip())]
    if len(points) < 2 or len(codes) < 2:
        return
    lanes = []
    for w in points:
        lane = next((l for l in lanes if abs(l[0] - w["x"]) < 25), None)
        if lane:
            lane[1] += 1
        else:
            lanes.append([w["x"], 1])
    for w in words:
        raw = w["text"].strip()
        if re.fullmatch(r"[1-9]\d", raw) and raw != "10" and any(n >= 2 and abs(x - w["x"]) < 25 for x, n in lanes) and any(abs(c["y"] - w["y"]) < 16 for c in codes):
            w["text"] = f"{raw[0]}.{raw[1]}"
            w["conf"] = min(w.get("conf", .6), .6)


def tidy(words):
    for step in (_codes, _dates, _scores):
        step(words)
    return words
