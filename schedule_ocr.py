# -*- coding: utf-8 -*-
"""Parse UED lịch thi or thời khoá biểu screenshots from OCR word boxes.

Words are {text, x, y, conf?} with x/y at the box centre. An "x" is placed in a
tiết or tuần column by its x coordinate, not by assuming every week is filled.
Also supports compact mobile text formats like "Tiết: 1-3" / "Tuần: 1-5, 7, 9-12".
"""
from __future__ import annotations

import re

from utils import normalize

# UED 1243/TB-ĐHSP (04/08/2025), periods 1–12. Evening times are legacy estimates.
PERIODS = {
    1: ("07:00", "07:50"),
    2: ("07:50", "08:40"),
    3: ("08:45", "09:35"),
    4: ("09:40", "10:30"),
    5: ("10:35", "11:25"),
    6: ("11:25", "12:15"),
    7: ("13:00", "13:50"),
    8: ("13:50", "14:40"),
    9: ("14:45", "15:35"),
    10: ("15:40", "16:30"),
    11: ("16:35", "17:25"),
    12: ("17:25", "18:15"),
    13: ("19:50", "20:40"),
    14: ("20:45", "21:35"),
    15: ("21:40", "22:30"),
}

_DAY = {
    "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7,
    "t2": 2, "t3": 3, "t4": 4, "t5": 5, "t6": 6, "t7": 7,
    "thu 2": 2, "thu 3": 3, "thu 4": 4, "thu 5": 5, "thu 6": 6, "thu 7": 7,
    "thu hai": 2, "thu ba": 3, "thu tu": 4, "thu nam": 5, "thu sau": 6, "thu bay": 7,
    "cn": 8, "chu nhat": 8,
}

_ROOM_RE = re.compile(
    r"\b(?:[A-Z]{1,3}\d{0,2}-\d{2,4}[A-Z]?|P\.?\s*\d{3}[A-Z]?|SAN\s*[A-Z0-9]+|HOI\s*TRUONG\s*[A-Z0-9]*|ONLINE|LAB\s*\d+)\b",
    re.IGNORECASE,
)


def period_span(numbers):
    """Contiguous tiết runs -> (start, end, periods)."""
    nums = sorted({int(n) for n in numbers if int(n) in PERIODS})
    if not nums:
        return []
    runs = []
    start = prev = nums[0]
    group = [start]
    for num in nums[1:]:
        if num == prev + 1:
            group.append(num)
            prev = num
            continue
        runs.append((PERIODS[group[0]][0], PERIODS[group[-1]][1], group))
        group = [num]
        prev = num
    runs.append((PERIODS[group[0]][0], PERIODS[group[-1]][1], group))
    return runs


def _parse_int_ranges(text: str, min_val: int = 1, max_val: int = 30) -> list[int]:
    """Parse expressions like '1-4, 6, 8-10' or '1..5' into sorted unique ints."""
    out = set()
    cleaned = str(text or "").replace("–", "-").replace("—", "-").replace("..", "-")
    for m in re.finditer(r"(\d{1,2})\s*(?:-\s*(\d{1,2}))?", cleaned):
        a = int(m.group(1))
        b = int(m.group(2)) if m.group(2) else a
        if a > b:
            a, b = b, a
        for n in range(max(min_val, a), min(max_val, b) + 1):
            out.add(n)
    return sorted(out)


def _explode(words):
    """Split an OCR blob like '1 2 3', 'x x', or 'TC-207 x x x' into one word per token.
    Uses actual bounding-box width (word['w']) when provided for pixel-exact columns."""
    out = []
    for word in words:
        text = _text(word)
        conf = word.get("conf")
        if re.fullmatch(r"[xX×]{2,}", text):  # hai dấu x ở hai ô cạnh nhau bị đọc dính
            text = " ".join(text)
        parts = text.split()
        is_pure_marks = len(parts) > 1 and all(re.fullmatch(r"\d{1,2}|[xX×]", part) for part in parts)
        has_trailing_marks = len(parts) > 1 and any(re.fullmatch(r"[xX×]", p) for p in parts[1:]) and all(
            re.fullmatch(r"[xX×]", p) for p in parts[1:] if p == parts[-1]
        ) and re.fullmatch(r"[xX×]", parts[-1])
        if is_pure_marks or (has_trailing_marks and word.get("w")):
            real_w = word.get("w")
            width = float(real_w) if real_w and float(real_w) > 0 else max(24, 14 * len(text))
            if real_w and float(real_w) > 0:
                left_edge = float(word["x"]) - width / 2.0
                n_chars = len(text)
                for m in re.finditer(r"\S+", text):
                    tok = m.group(0)
                    mid = (m.start() + m.end()) / 2.0
                    cx = left_edge + (mid / max(1, n_chars)) * width
                    item = {"text": tok, "x": cx, "y": word["y"]}
                    if conf is not None:
                        item["conf"] = conf
                    out.append(item)
            else:
                step = width / len(parts)
                start = word["x"] - width / 2 + step / 2
                for index, part in enumerate(parts):
                    item = {"text": part, "x": start + index * step, "y": word["y"]}
                    if conf is not None:
                        item["conf"] = conf
                    out.append(item)
        else:
            item = {"text": text, "x": word["x"], "y": word["y"]}
            if conf is not None:
                item["conf"] = conf
            if word.get("w") is not None:
                item["w"] = word["w"]
            out.append(item)
    return out


def _rows(words, tol=16):
    words = _explode(words)
    ordered = sorted(words, key=lambda w: (w["y"], w["x"]))
    rows = []
    for word in ordered:
        if rows and abs(word["y"] - rows[-1][0]["y"]) <= tol:
            rows[-1].append(word)
        else:
            rows.append([word])
    for row in rows:
        row.sort(key=lambda w: w["x"])
    return rows


def _row_conf(row) -> int:
    vals = []
    for w in row:
        c = w.get("conf")
        if c is not None:
            try:
                f = float(c)
                vals.append(f * 100 if f <= 1.0 else f)
            except (TypeError, ValueError):
                pass
    if not vals:
        return 72  # conservative neutral score when OCR engine omits conf
    return int(round(max(0, min(100, sum(vals) / len(vals)))))


def _blob(words):
    return normalize(" ".join(w.get("text") or w.get("t") or "" for w in words))


def _text(word):
    return str(word.get("text") or word.get("t") or "").strip()


def _code(text):
    raw = str(text or "")
    digits = re.sub(r"\D", "", raw)
    if re.fullmatch(r"\d{8}", digits):
        return digits
    m = re.search(r"\b(\d{8})\b", raw)
    return m.group(1) if m else ""


def _day(text):
    key = normalize(text).strip()
    if key in _DAY:
        return _DAY[key]
    match = re.search(r"thu\s*([2-7])", key)
    if match:
        return int(match.group(1))
    if key in {"cn", "chu nhat"}:
        return 8
    return None


def _iso_date(ddmmyyyy: str) -> str:
    m = re.fullmatch(r"(\d{2})-(\d{2})-(\d{4})", str(ddmmyyyy or "").strip())
    if not m:
        return ""
    return f"{m.group(3)}-{m.group(2)}-{m.group(1)}"


def _room(text: str) -> str:
    raw = str(text or "").strip()
    folded = normalize(raw)
    if re.search(r"\bsan\s+[a-z0-9]\b", folded):
        return raw
    if "hoi truong" in folded or folded == "online":
        return raw
    m = _ROOM_RE.search(raw)
    if m:
        return m.group(0).strip()
    if re.search(r"[A-Z]\d-\d{2,3}", raw) or re.search(r"\b[A-Z]\d-", raw):
        return raw
    return ""


def _header_kind(text):
    key = normalize(text)
    if key in {"stt", "tt"}:
        return "stt"
    if "ma hoc" in key or key in {"ma hp", "ma"}:
        return "ma"
    if "ten hoc" in key or "ten mon" in key or key == "ten":
        return "ten"
    if "hinh thuc" in key:
        return "hinh_thuc"
    if key == "gio" or key.startswith("gio thi"):
        return "gio"
    if "ngay" in key:
        return "ngay"
    if key == "buoi" or key.startswith("buoi"):
        return "buoi"
    if "nhom hoc" in key:
        return "nhom"
    if "nhom thi" in key:
        return "nhom_thi"
    if "so bao danh" in key or key in {"sbd", "ma dk"}:
        return "sbd"
    if "phong" in key:
        return "phong"
    if "si so" in key:
        return "si_so"
    if "can bo" in key or "giang vien" in key:
        return "giang_vien"
    if key in {"thu"}:
        return "thu"
    return ""


def _nearest(headers, x):
    if not headers:
        return ""
    kind, hx = min(headers, key=lambda item: abs(item[1] - x))
    pitch = 80
    xs = sorted(h[1] for h in headers)
    if len(xs) > 1:
        gaps = [b - a for a, b in zip(xs, xs[1:]) if b > a]
        if gaps:
            pitch = sorted(gaps)[len(gaps) // 2]
    if abs(hx - x) > max(pitch, 40):
        return ""
    return kind


def _term_from_blob(blob):
    nam = ""
    ky = ""
    year = re.search(r"nam hoc\D*(\d{4})\s*[-–]?\s*(\d{4})", blob)
    if year:
        y1, y2 = int(year.group(1)), int(year.group(2))
        if y2 == y1 + 1:
            nam = f"{y1}-{y2}"
    term = re.search(r"hoc k[yi]\s*(he|\d)", blob)
    if term:
        ky = term.group(1)
    return nam, ky


def _detect_exam_type(blob: str) -> str:
    if "giua ky" in blob or "giua hoc ky" in blob:
        return "Giữa kỳ"
    if "cuoi ky" in blob or "ket thuc" in blob:
        return "Cuối kỳ"
    return "Cuối kỳ"


def parse_exam(words) -> dict:
    rows = _rows(words)
    blob = _blob(words)
    nam, ky = _term_from_blob(blob)
    default_type = _detect_exam_type(blob)
    header_i = None
    headers = []
    for index, row in enumerate(rows):
        kinds = []
        for word in row:
            kind = _header_kind(_text(word))
            if kind:
                kinds.append((kind, word["x"]))
        if len({k for k, _x in kinds}) >= 3:
            header_i = index
            headers = kinds
            break

    parsed = []
    warnings = []
    candidate_rows = rows[header_i + 1:] if header_i is not None else rows
    if header_i is None and candidate_rows:
        warnings.append("Không thấy dòng tiêu đề đầy đủ của bảng lịch thi; đang thử nhận diện theo cấu trúc ngày/giờ/phòng.")

    for row in candidate_rows:
        cells = {}
        joined = " ".join(_text(w) for w in row)
        if header_i is not None:
            for word in row:
                kind = _nearest(headers, word["x"])
                if _room(_text(word)) and not kind == "ten":
                    if re.search(r"[A-Z]\d-\d{2,3}", _text(word)):
                        kind = "phong"
                if not kind:
                    continue
                cells.setdefault(kind, []).append(_text(word))

        code = ""
        for part in cells.get("ma", []) + [joined]:
            code = _code(part)
            if code:
                break

        gio = ""
        for part in cells.get("gio", []) + [joined]:
            found = re.search(r"(\d{1,2})\s*[:h]\s*(\d{2})", part, re.IGNORECASE)
            if found:
                hh, mm = int(found.group(1)), int(found.group(2))
                if 0 <= hh <= 23 and 0 <= mm <= 59:
                    gio = f"{hh:02d}:{mm:02d}"
                    break

        ngay = ""
        for part in cells.get("ngay", []) + [joined]:
            found = re.search(r"(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})", part)
            if found:
                d, m, y = int(found.group(1)), int(found.group(2)), int(found.group(3))
                if 1 <= d <= 31 and 1 <= m <= 12:
                    ngay = f"{d:02d}-{m:02d}-{y}"
                    break

        # Skip non-exam rows when falling back without table header
        if header_i is None and not (ngay and (code or gio)):
            continue
        if not code and not cells.get("ten") and not ngay:
            continue

        buoi = ""
        for part in cells.get("buoi", []) + ([joined] if header_i is None else []):
            key = normalize(part)
            if "sang" in key:
                buoi = "Sáng"
                break
            elif "chieu" in key:
                buoi = "Chiều"
                break
            elif "toi" in key:
                buoi = "Tối"
                break

        phong = " ".join(cells.get("phong", [])).strip()
        if not phong:
            rm = _room(joined)
            if rm:
                phong = rm

        sbd = " ".join(cells.get("sbd", [])).strip()
        if not sbd:
            sbd_m = re.search(r"\bSBD[:\s]*([A-Z0-9-]+)", joined, re.IGNORECASE)
            if sbd_m:
                sbd = sbd_m.group(1)

        ten = " ".join(cells.get("ten", [])).strip()
        if not ten and header_i is None:
            # Strip date/time/code/room from joined line to get subject guess
            temp = re.sub(r"\b\d{8}\b", " ", joined)
            temp = re.sub(r"\d{1,2}[-/.]\d{1,2}[-/.]\d{4}", " ", temp)
            temp = re.sub(r"\d{1,2}[:h]\d{2}", " ", temp, flags=re.IGNORECASE)
            if phong:
                temp = temp.replace(phong, " ")
            ten = re.sub(r"\s+", " ", temp).strip(" |-")

        row_conf = _row_conf(row)
        missing = []
        if not ngay:
            missing.append("ngày thi")
        if not gio:
            missing.append("giờ thi")
        if not phong:
            missing.append("phòng thi")
        completeness = 1.0 - 0.15 * len(missing)
        confidence = int(round(max(10, min(99, row_conf * completeness))))

        parsed.append({
            "ma_hp": code,
            "ten_mon": ten,
            "hinh_thuc": " ".join(cells.get("hinh_thuc", [])).strip(),
            "ky_thi": default_type,
            "gio": gio,
            "ngay": ngay,
            "iso_date": _iso_date(ngay),
            "buoi": buoi,
            "nhom": " ".join(cells.get("nhom", [])).strip(),
            "nhom_thi": " ".join(cells.get("nhom_thi", [])).strip(),
            "sbd": sbd,
            "phong": phong,
            "confidence": confidence,
            "validation_status": "needs_review" if missing else "ok",
            "missing_fields": missing,
        })

    return {
        "rows": parsed,
        "nam_hoc": nam,
        "hoc_ky": ky,
        "ky_thi": default_type,
        "warnings": warnings,
    }


def _number_line(rows):
    best = None
    for row in rows:
        nums = []
        for word in row:
            if re.fullmatch(r"\d{1,2}", _text(word)):
                value = int(_text(word))
                if 1 <= value <= 22:
                    nums.append((value, word["x"], word["y"]))
        if len(nums) >= 5 and (best is None or len(nums) > len(best)):
            best = nums
    return best or []


def _split_grids(nums):
    ordered = sorted(nums, key=lambda item: item[1])
    if len(ordered) < 5:
        return ordered, []
    # Prefer a number-sequence reset (e.g. periods 1..10 followed by weeks 1..15)
    # picking the reset boundary with the widest horizontal gap.
    resets = []
    for idx, (left, right) in enumerate(zip(ordered, ordered[1:])):
        if right[0] < left[0] and right[0] <= 2:
            resets.append((right[1] - left[1], idx, left, right))
    if resets:
        _gap, idx, _l, _r = max(resets, key=lambda item: item[0])
        return ordered[: idx + 1], ordered[idx + 1 :]
    gaps = []
    for left, right in zip(ordered, ordered[1:]):
        gaps.append((right[1] - left[1], left, right))
    split_at = max(gaps, key=lambda item: item[0])
    if split_at[0] < 40:
        return ordered, []
    left = [item for item in ordered if item[1] <= split_at[1][1]]
    right = [item for item in ordered if item[1] >= split_at[2][1]]
    return left, right


def _marks(row, headers):
    if len(headers) < 2:
        return []
    xs = [item[1] for item in headers]
    pitch = sorted(b - a for a, b in zip(xs, xs[1:]) if b > a)
    limit = (pitch[len(pitch) // 2] * 1.05) if pitch else 18
    found = []
    for word in row:
        raw_tok = _text(word)
        token = normalize(raw_tok)
        if raw_tok not in {"x", "X", "×", "v", "V"} and token not in {"x", "v"}:
            continue
        number, hx, _y = min(headers, key=lambda item: abs(item[1] - word["x"]))
        if abs(hx - word["x"]) <= limit:
            found.append(number)
    return sorted(set(found))


def _week_start(blob):
    match = re.search(r"tuan\s*1\s*bat dau\D+(\d{1,2})\s+(\d{1,2})\s+(\d{4})", blob)
    if not match:
        return ""
    return f"{match.group(3)}-{int(match.group(2)):02d}-{int(match.group(1)):02d}"


def _extract_inline_periods_and_weeks(joined: str):
    from utils import no_accent_vietnamese
    folded = no_accent_vietnamese(str(joined or "")).lower()
    periods = []
    weeks = []
    p_m = re.search(r"tiet\s*[:.]?\s*([\d\s,\-–—.]+)", folded)
    if p_m:
        periods = _parse_int_ranges(p_m.group(1), 1, 15)
    w_m = re.search(r"tuan\s*[:.]?\s*([\d\s,\-–—.]+)", folded)
    if w_m:
        weeks = _parse_int_ranges(w_m.group(1), 1, 25)
    return periods, weeks


def parse_timetable(words) -> dict:
    rows = _rows(words)
    blob = _blob(words)
    nam, ky = _term_from_blob(blob)
    nums = _number_line(rows)
    periods, weeks = _split_grids(nums)
    if periods and max(n for n, _x, _y in periods) > 16 and not weeks:
        # A single 1..19 run is the week grid; tiết headers were missed.
        weeks, periods = periods, []
    # Locate labelled columns independently of sequence numbers and credits.
    cols = {}
    for header in rows:
        labels = {normalize(_text(w)): w["x"] for w in header}
        if "thu" in labels and any(k in labels for k in ("phong", "ma hp", "buoi", "ten hp", "tc")):
            cols = labels
            break
    def column(row, *labels):
        points = [cols[k] for k in labels if k in cols]
        if not points:
            return ""
        x = points[0]
        width = min((abs(z-x) for z in cols.values() if z != x), default=70)
        return " ".join(_text(w) for w in row if abs(w["x"]-x) <= max(9, width*.48))

    parsed = []
    warnings = []
    for row in rows:
        day = None
        code = ""
        name_parts = []
        room = ""
        lecturer = ""
        group = ""
        size = ""
        buoi = ""
        loai_hp = ""
        joined = " ".join(_text(w) for w in row)
        folded_row = normalize(joined)
        if "thuc hanh" in folded_row or re.search(r"\bth\b", folded_row):
            loai_hp = "Thực hành"
        elif "ly thuyet" in folded_row or re.search(r"\blt\b", folded_row):
            loai_hp = "Lý thuyết"

        for word in row:
            text = _text(word)
            if not code:
                code = _code(text)
            key = normalize(text)
            if "sang" == key:
                buoi = "Sáng"
            elif "chieu" == key:
                buoi = "Chiều"
            elif "toi" == key:
                buoi = "Tối"
        explicit = re.search(r"\b(?:thu\s*(?:[2-7]|hai|ba|tu|nam|sau|bay)|t\s*[2-7]|chu nhat|cn)\b", folded_row)
        if explicit:
            day = _day(re.sub(r"^t\s+([2-7])$", r"t\1", explicit[0]))
        if not day:
            day = _day(column(row,"thu"))
        if not day and not cols:
            # A bare number immediately before the session, or first in a grid.
            for idx, w in enumerate(row):
                if idx and normalize(_text(w)) in ("sang","chieu","toi"):
                    day = _day(_text(row[idx-1]))
                    break
            if not day and periods and row and not cols and not code:
                day = _day(_text(row[0]))
        if day is None and not code:
            continue

        grid_x = min((item[1] for item in periods), default=10**9)
        for word in row:
            text = _text(word)
            key = normalize(text)
            if key in {"sang", "chieu", "toi"} or _day(text) or _code(text):
                continue
            if word["x"] >= grid_x - 15:
                continue
            if re.fullmatch(r"\d{1,3}", text) and not group:
                size = text
                continue
            if re.fullmatch(r"\d{2}-\d{3,4}", text):
                group = text
                continue
            if not room:
                rm = _room(text)
                if rm:
                    room = rm
                    continue
            if len(text) > 2:
                name_parts.append(text)

        period_marks = _marks(row, periods)
        week_marks = _marks(row, weeks)
        if not period_marks or not week_marks:
            inline_p, inline_w = _extract_inline_periods_and_weeks(joined)
            if not period_marks and inline_p:
                period_marks = inline_p
            if not week_marks and inline_w:
                week_marks = inline_w

        if not period_marks and not code:
            continue
        name = " ".join(name_parts).strip(" |-")
        # Remove trailing "Tiết ..." or "Tuần ..." noise from inline mobile parses
        name = re.sub(r"\b(ti[eêế]t|tu[aầ]n)\s*[:.]?\s*[\d,\-\s–]+", "", name, flags=re.IGNORECASE).strip(" |-")
        a = column(row,"tiet bat dau","tiet bd")
        n = column(row,"so tiet")
        if not period_marks and a.isdigit() and n.isdigit() and 1 <= int(a) <= 15 and 1 <= int(n) <= 16-int(a):
            period_marks = list(range(int(a),int(a)+int(n)))
        teacher = column(row,"giang vien","ten cb","gv","can bo")
        lecturer = teacher if re.fullmatch(r"[^\W\d_][^\d]{3,70}",teacher) and not _marks_only(teacher) else ""
        credits = column(row,"tc","tin chi","so tc")
        room = _room(column(row,"phong","phong hoc")) or room
        if not group:
            g = re.search(r"\b\d{2}-\d{3,4}\b", joined)
            group = g[0] if g else ""
        mask = re.search(r"(?<!\S)[0-9-]{10,25}(?!\S)",joined)
        if not week_marks and mask and all(c=="-" or c==str(i%10) for i,c in enumerate(mask[0],1)):
            week_marks = [i for i,c in enumerate(mask[0],1) if c!="-"]
        # Một dòng của cổng chỉ có một khối tiết liền nhau. Ra nhiều khối là đã lẫn dấu x của tuần sang tiết: để trống cho người dùng điền, không đoán.
        if len(period_span(period_marks)) > 1:
            period_marks, week_marks = [], []
        row_conf = _row_conf(row)
        missing = []
        if not day:
            missing.append("thứ")
        if not period_marks:
            missing.append("tiết học")
        if not week_marks:
            missing.append("tuần học")
        if not room:
            missing.append("phòng học")
        completeness = 1.0 - 0.12 * len(missing)
        confidence = int(round(max(10, min(99, row_conf * completeness))))

        for start, end, group_periods in period_span(period_marks) or [("", "", [])]:
            parsed.append({
                "thu": day,
                "tin_chi": int(credits) if credits.isdigit() and 1 <= int(credits) <= 15 else None,
                "ma_hp": code,
                "nhom": group,
                "si_so": size,
                "ten_mon": name,
                "buoi": buoi,
                "loai_hp": loai_hp,
                "tiet": group_periods,
                "start": start,
                "end": end,
                "giang_vien": lecturer,
                "phong": room,
                "tuan": week_marks,
                "confidence": confidence,
                "validation_status": "needs_review" if missing else "ok",
                "missing_fields": missing,
            })

    if not parsed:
        warnings.append("Không tách được hàng thời khóa biểu nào từ ảnh. Hãy cắt sát bảng và đảm bảo ảnh rõ nét.")

    return {
        "rows": [row for row in parsed if row["ma_hp"] or row["ten_mon"]],
        "week_start": _week_start(blob),
        "nam_hoc": nam,
        "hoc_ky": ky,
        "periods": {str(k): v for k, v in PERIODS.items()},
        "warnings": warnings,
    }


def attach_catalog(rows):
    """Prefer the course database when the code or the name matches."""
    import db
    fixed = []
    for row in rows:
        item = dict(row)
        if item.get("phong"):
            item["phong"] = fix_room(item["phong"])
        code = item.get("ma_hp") or ""
        name = item.get("ten_mon") or ""
        agrees = True
        if code:
            code, hit, agrees = db.match_course(code, name)
        else:
            hit = None
        if hit and not agrees:
            # Mã và tên trên ảnh nói hai môn khác nhau: giữ nguyên cả hai để sinh viên chọn.
            item["match"] = ""
            item["validation_status"] = "needs_review"
            item["confidence"] = min(item.get("confidence", 50), 50)
        elif hit:
            item["ma_hp"] = code
            item["ten_mon"] = hit["ten_mon"]
            if hit.get("tin_chi") and not item.get("tin_chi"):
                item["tin_chi"] = hit["tin_chi"]
            item["match"] = "ma_hp"
            item["validation_status"] = "matched_code" if not item.get("missing_fields") else "needs_review"
            item["confidence"] = min(99, max(item.get("confidence", 75), 85))
        elif name and not code:
            found = db.search_subjects(name, limit=1)
            if found and normalize(found[0]["ten_mon"]) == normalize(name):
                item["ten_mon"] = found[0]["ten_mon"]
                if found[0].get("ma_hp") and not item.get("ma_hp"):
                    item["ma_hp"] = found[0]["ma_hp"]
                if found[0].get("tin_chi") and not item.get("tin_chi"):
                    item["tin_chi"] = found[0]["tin_chi"]
                item["match"] = "ten"
                item["validation_status"] = "matched_name" if not item.get("missing_fields") else "needs_review"
            else:
                item["match"] = ""
                item["validation_status"] = "unverified"
                item["confidence"] = min(item.get("confidence", 60), 62)
        else:
            item["match"] = ""
            item["validation_status"] = "unverified"
            item["confidence"] = min(item.get("confidence", 50), 50)
        fixed.append(item)
    return fixed


def fix_room(text):
    """D5-404 hay bị đọc thành DS-404, B2-207 thành 82-207, B1.102 thành B1 102. Phòng UED: một chữ, một số, dấu nối, ba số."""
    m = re.search(r"(?<![A-Z0-9])([A-Z0-9])\s?([0-9SOIBZ])\s?([-–.,: ]?)\s?([0-9SOIBZ]{3})$", str(text or "").strip().upper())
    if not m:
        return text
    digit = str.maketrans("SOIBZ", "50182")
    block = {"8": "B", "0": "D", "4": "A", "6": "C", "3": "B"}.get(m[1], m[1])
    if not block.isalpha():
        return text
    floor = m[2].translate(digit)
    dot = m[3] == "." or (m[3] not in "-–" or not m[3]) and block + floor == "B1"  # chỉ nhà B1 viết bằng dấu chấm
    return f"{block}{floor}{'.' if dot else '-'}{m[4].translate(digit)}"


_FAMILY = ("Nguyễn Trần Lê Phạm Hoàng Huỳnh Phan Vũ Võ Đặng Bùi Đỗ Hồ Ngô Dương Lý Đinh Đoàn Trương Mai Lâm Tôn Thái Châu Cao Hà Tạ Lương Lưu "
           "Trịnh Đào Tô Kiều Nghiêm Quách Thân La Từ Hứa Chu Phùng Vương Triệu Tăng Bạch Đàm Khổng Doãn Mạc Nông Ông").split()
_GIVEN = ("Thị Văn Đình Quang Minh Thu Thanh Hồng Ngọc Xuân Hữu Đức Công Quốc Bá Duy Anh Hải Hà Hương Hằng Hạnh Hiền Hiếu Hòa Hoa Hoàng Hùng Huy Huyền "
          "Hưng Khải Khánh Khoa Kim Lan Lâm Lầu Liên Linh Loan Long Lộc Mai Mạnh Mỹ Nam Nga Nghĩa Nguyên Nhân Nhật Nhi Nhung Phong Phúc Phương Phượng Quân "
          "Quý Quyên Quỳnh Sơn Tâm Tân Thái Thảo Thắng Thành Thạch Thịnh Thọ Thơm Thủy Thúy Thư Tiến Toàn Trà Trang Trí Trinh Trọng Trung Trúc Trường Tú Tuấn "
          "Tùng Tuyết Tường Uyên Vân Việt Vinh Vũ Yến An Bích Bình Bảo Châu Chi Chính Chung Cường Diễm Diệu Dung Dũng Dương Đạt Đông Giang Hào Viết Thế Trần").split()


def _room_only(text):
    """Ô phòng mà không có chữ số thì là chữ của cột bên cạnh (Sáng, Chiều), trừ sân tập, hội trường, thi online."""
    return text if re.search(r"\d", text or "") or re.search(r"\b(san|online|hoi truong|phong|nha|xuong)\b", normalize(text or "")) else ""


def fix_teacher(text):
    """Tên giảng viên trong ảnh hay mất dấu hoặc sai một nét. So từng tiếng với họ và tên đệm thường gặp, chỉ sửa khi rất giống."""
    from difflib import SequenceMatcher
    words = [re.sub(r"[^\w]", "", w) for w in str(text or "").replace(":", "i").split()]
    words = [w for w in words if w]
    if not 2 <= len(words) <= 6:
        return str(text or "").strip()

    def nearest(word, names, floor):
        plain = normalize(word.translate(str.maketrans("0385δō", "oeasoo")))
        same = [n for n in names if normalize(n) == plain]
        if same:  # cùng chữ: giữ cách bỏ dấu giống ảnh nhất
            return max(same, key=lambda n: SequenceMatcher(None, n, word).ratio())
        best = max(names, key=lambda n: SequenceMatcher(None, normalize(n), plain).ratio())
        near = SequenceMatcher(None, normalize(best), plain).ratio()
        return best if near >= floor and normalize(best)[0] == plain[:1] else word

    if len(words) >= 3 and re.fullmatch(r"t[hr]\w?", normalize(words[1])) and normalize(words[1]) != "thu":
        words[1] = "Thị"
    if len(words[0]) == 2 and words[0][0] in "VY":
        words[0] = "Vũ" if words[0][1] in "ũuUÜü" else "Võ"
    out = [nearest(words[0], _FAMILY, .6)] + [nearest(w, _GIVEN, .74) for w in words[1:]]
    return " ".join(w[:1].upper() + w[1:] for w in out)


def _marks_only(text):
    """Chuỗi chỉ gồm dấu x của lưới tuần, không phải tên người."""
    return bool(re.fullmatch(r"[\s.,:;|xX×*+-]*", str(text or "")))


_DAY_LOOK = {"a": "4", "A": "4", "s": "5", "S": "5", "b": "6", "G": "6", "z": "2", "Z": "2", "?": "7", "T": "7"}


def _read_day(text):
    """Thứ trong ô: một chữ số, có khi bị đọc thành chữ giống nó."""
    text = str(text or "").strip()
    return _day(text) or _day(_DAY_LOOK.get(text, "")) or next((int(c) for c in reversed(text) if len(text) <= 3 and c in "234567"), None)


def _separators(red, top, bottom):
    """Vạch trắng dọc trong dòng tiêu đề: sáng suốt chiều cao, khác chữ số chỉ sáng vài hàng."""
    import numpy as np
    strip = np.percentile(red[top:bottom], 25, axis=0).astype(float)
    width = len(strip)
    half = max(6, width // 160)
    padded = np.pad(strip, half, mode="edge")
    around = np.median(np.lib.stride_tricks.sliding_window_view(padded, 2 * half + 1), axis=1)
    rise = strip - around
    level = max(10.0, 0.35 * float(np.percentile(rise, 98.5)))
    lines = []
    for x in np.flatnonzero(rise > level):
        if lines and x - lines[-1][-1] <= 2:
            lines[-1].append(int(x))
        else:
            lines.append([int(x)])
    return [float(np.average(run, weights=rise[run])) for run in lines], rise


def _timetable_columns(image, top, bottom, numbers, centres, reach):
    """Cột của thời khóa biểu lấy từ vạch kẻ trong dòng tiêu đề, dùng được cho ảnh chụp và ảnh nén.

    Trả về 6 cột mô tả, 15 cột tiết, giảng viên, phòng rồi các cột tuần, kèm việc số tuần có chắc không.
    """
    import numpy as np
    lines, rise = _separators(image[:, :, 2], top, bottom)
    width = image.shape[1]
    # Hai mép ngoài của tiêu đề không có vạch trắng riêng, lấy theo màu xanh.
    band = np.flatnonzero((image[top:bottom, :, 0].astype(int) - image[top:bottom, :, 2] > 38).mean(axis=0) > .5)
    if len(lines) < 24 or not len(band):
        return None
    left, right = float(band[0]), float(band[-1])
    lines = [x for x in lines if left + 8 < x < right - 8]

    def peak(at):
        return min(60.0, float(rise[max(0, int(at) - 2):int(at) + 3].max(initial=0)))

    gray = image.min(axis=2)

    def ink_of(x0, x1):
        """Độ đậm trung bình theo cột ảnh của các dòng môn, từ 0 đến 1."""
        ink = np.zeros(width)
        for cy in centres:
            strip = gray[max(0, int(cy - reach)):int(cy + reach) + 1].astype(float)
            ink += np.median(strip[:, int(x0):int(x1)]) - np.percentile(strip, 15, axis=0)
        return np.clip(ink / max(1e-6, float(np.percentile(ink[int(x0):int(x1)], 95))), 0, 1)

    def fit(start, end, count, ink):
        """Chia đoạn thành `count` ô. Vạch kẻ nằm ở mép ô, chữ số và dấu x nằm giữa ô, chia sai thì hai thứ lẫn nhau."""
        best, chosen = (-1e9, None), -1e9
        # Cột có hai chữ số (từ 10) thường rộng hơn cột một chữ số một chút.
        for wider in (1, 1.05, 1.1, 1.15, 1.2, 1.3) if count > 9 else (1,):
            step = (end - start) / (min(count, 9) + max(0, count - 9) * wider)
            grid = [start + step * (min(k, 9) + max(0, k - 9) * wider) for k in range(count + 1)]
            inner, middle = grid[1:-1], [(a + b) / 2 for a, b in zip(grid, grid[1:])]
            value = float(np.mean([peak(x) for x in inner]) - np.mean([peak(x) for x in middle]))
            if ink is not None:
                dark = lambda x: ink[max(0, int(x - step * .18)):int(x + step * .18) + 1].mean()
                value += 60 * float(np.mean([dark(x) for x in middle]) - np.mean([dark(x) for x in inner]))
            near = [min(lines, key=lambda x: abs(x - want)) for want in grid]
            snapped = [abs(n - want) < step * .15 for n, want in zip(near, grid)]
            # Hai cách chia gần ngang điểm thì lấy cách khớp nhiều vạch thật hơn.
            if value + 30 * float(np.mean(snapped)) > chosen:
                chosen = value + 30 * float(np.mean(snapped))
                best = (value, [n if ok else want for n, want, ok in zip(near, grid, snapped)])
        return best

    usual = float(np.median(sorted((peak(x) for x in lines), reverse=True)[:24]))
    strong = [x for x in lines if peak(x) > .55 * usual]
    periods = (-1e9, None)
    for start in (x for x in strong if .25 * width < x < .65 * width):
        for end in (x for x in strong if .1 * width < x - start < .35 * width):
            value, edges = fit(start, end, 15, None)
            # Bìa trái và phải của khối tiết cũng phải là vạch thật.
            value += (peak(start) + peak(end)) / 4
            if value > periods[0]:
                periods = (value, edges)
    if periods[1] is None or periods[0] < .5 * usual:
        return None
    periods = periods[1]
    pitch = (periods[-1] - periods[0]) / 15
    before = [left]
    for x in strong:
        if x - before[-1] > pitch * 1.2 and x < periods[0] - pitch * 1.2:
            before.append(x)
    after = []
    for x in strong:
        if len(after) < 2 and x - (after[-1] if after else periods[-1]) > pitch * 1.6:
            after.append(x)
    if len(before) < 6 or len(after) < 2:
        return None
    room_end = after[1]

    ink = ink_of(room_end, right)
    marks = [(n, x) for n, x in numbers if x > room_end]
    scored = []
    for count in range(5, 31):
        if not .5 < (right - room_end) / count / pitch < 2:
            continue
        value, edges = fit(room_end, right, count, ink)
        named = sum(1 for n, x in marks if n <= count and edges[n-1] < x < edges[n])
        scored.append((value + 60 * named / max(4, len(marks)), named, edges))
    if not scored:
        return None
    scored.sort(key=lambda t: t[0], reverse=True)
    value, named, weeks = scored[0]
    sure = named >= max(4, .7 * len(marks)) or (value > 15 and (len(scored) == 1 or value > 1.25 * scored[1][0]))
    pairs = lambda edges: list(zip(edges, edges[1:]))
    return pairs(before[-6:] + [periods[0]]) + pairs(periods) + [(periods[-1], after[0]), (after[0], room_end)] + pairs(weeks), sure


def _marked_cells(gray, centres, columns, reach):
    """Ô nào có dấu x, xét chung cả bảng: ô có dấu tối hơn hẳn nền của chính nó."""
    import cv2
    import numpy as np
    depth = np.zeros((len(centres), len(columns)))
    if columns:  # làm mịn theo cỡ ô: dấu x thành một chấm đậm, hạt nhiễu và sọc màn hình thì tan đi
        gray = cv2.GaussianBlur(np.asarray(gray, np.float32), (0, 0), max(.6, .085 * float(np.median([b - a for a, b in columns]))))
    for i, cy in enumerate(centres):
        for j, (a, b) in enumerate(columns):
            inset = max(2, (b - a) * .2)
            box = gray[max(0, int(cy - reach)):int(cy + reach) + 1, int(a + inset):int(b - inset) + 1]
            if not box.size:
                continue
            # Cột điểm ảnh tối suốt chiều cao là mép màn hình hoặc vạch kẻ, không phải dấu x.
            tops = np.percentile(box, 80, axis=0)
            box = box[:, tops > tops.max() - 25]
            depth[i, j] = np.percentile(box, 80) - np.percentile(box, 6)
    cap = np.clip(depth, 0, 255).astype(np.uint8)
    cut, _ = cv2.threshold(cap.reshape(-1, 1), 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    on = cap > cut
    if not on.any() or on.all():
        return on, False
    # Rõ khi hai nhóm cách nhau hẳn và không ô nào lơ lửng ở giữa.
    gap = float(np.median(cap[on])) - float(np.median(cap[~on]))
    clear = np.percentile(cap[on], 10) - np.percentile(cap[~on], 90) > 10 and float(cap[on].min()) - float(cap[~on].max()) > .12 * gap
    return on, bool(clear)


def measure_portal_grid(image, words, mode="timetable", columns=None):
    """Đo bảng QLHT trên ảnh: dòng tiêu đề, các cột và ô nào có dấu x. None nếu không phải bảng xanh của cổng.

    Bước này cần ảnh nên điện thoại tự làm được bằng public/scan/grid.js; sửa bên này thì sửa cả bên kia.
    """
    import cv2
    import numpy as np

    if image is None or image.shape[1] < 1200 or image.shape[1] < image.shape[0]:
        return None
    from ocr.prepare import blue_mask
    blue = blue_mask(image) > 0
    width = image.shape[1]
    anchors = _grid_anchors(words, width)
    if not anchors:
        return None
    top = int(anchors[0]["y"])
    bands = np.flatnonzero(blue[:top].mean(axis=1) > .72)
    if not len(bands):
        return None
    # Bảng xanh thứ hai (nếu có) liệt kê các môn khoa tự xếp lịch thi.
    later = np.flatnonzero(blue[top:].mean(axis=1) > .72)
    facts = dict(width=width, bottom=int(bands[-1]), stop=top + int(later[0]) if len(later) else len(blue), cols=None)
    if mode != "timetable":
        return facts

    # Thời khóa biểu: dòng tiêu đề cuối có 6 cột mô tả, 15 tiết, giảng viên, phòng, rồi mỗi tuần một ô.
    scale = width / 1780
    cols, sure = columns or (None, True)
    for y in ([] if columns else reversed(bands[-6:])):
        edges = np.flatnonzero(np.diff(np.r_[False, blue[y], False])).reshape(-1, 2)
        runs = [(int(a), int(b)) for a, b in edges if b-a > 6*scale]
        if 30 <= len(runs) <= 53 and runs[4][1]-runs[4][0] > width*.15 and runs[21][1]-runs[21][0] > width*.04:
            cols = runs
            break
    centres = [w["y"] for w in anchors]
    pitch = _row_pitch(centres, scale)
    if cols is None:
        high = int(bands[-1])
        tall = max(8, int(pitch*.62))
        numbers = [(int(_text(w)), w["x"]) for w in _explode(words)
                   if high-1.6*tall < w["y"] <= high+3 and re.fullmatch(r"[1-9]|[12]\d|30", _text(w))]
        found = _timetable_columns(image, max(0, high-tall), max(1, high-2), numbers, centres, pitch*.3)
        if not found:
            return facts
        cols, sure = found
    marks, clear = _marked_cells(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY), centres, cols[6:21] + cols[23:], pitch*.3)
    facts.update(cols=cols, marks=[[i for i, hit in enumerate(row, 1) if hit] for row in marks], clear=bool(clear and sure))
    return facts


def _grid_anchors(words, width):
    return sorted((w for w in words if re.fullmatch(r"\d{8}", _text(w)) and w["x"] < width * .25), key=lambda w: w["y"])


def _row_pitch(centres, scale):
    return min((b-a for a, b in zip(centres, centres[1:]) if b-a > 6), default=20*scale)


def parse_portal_grid(grid, words, mode):
    """Decode blue portal tables before falling back to generic OCR boxes. `grid` lấy từ measure_portal_grid."""
    if not grid:
        return None
    width, bottom = grid["width"], grid["bottom"]
    anchors = _grid_anchors(words, width)
    if not anchors:
        return None
    scale = width / 1780
    rows = []
    nam, ky = _term_from_blob(_blob(words))
    result = dict(rows=rows, nam_hoc=nam, hoc_ky=ky,
                  warnings=["Hãy đối chiếu mã, nhóm, phòng và giờ với ảnh trước khi lưu."])

    def cell(left, right):
        return " ".join(_text(w) for w in sorted(line, key=lambda w: w["x"]) if left <= w["x"] < right)

    if mode == "timetable":
        cols = grid["cols"]
        if not cols or len(grid["marks"]) != len(anchors):
            return None
        pitch = _row_pitch([w["y"] for w in anchors], scale)
        date = re.search(r"\b(\d{2})[-/. ](\d{2})[-/. ](\d{4})\b", " ".join(map(_text, words)))
        result["week_start"] = _iso_date("-".join(date.groups())) if date else ""
        clear = grid["clear"]
        if not clear:
            result["warnings"].append("Dấu x trong ảnh khá mờ. Hãy kiểm tra kỹ tiết và tuần của từng môn.")
        for anchor, on in zip(anchors, grid["marks"]):
            line = [w for w in words if abs(w["y"]-anchor["y"]) < pitch*.45]
            day = _read_day(cell(*cols[0]))
            periods, weeks = [i for i in on if i <= 15], [i-15 for i in on if i > 15]
            missing = [name for name, ok in (("thứ", day), ("tiết học", periods), ("tuần học", weeks)) if not ok]
            for start, end, span in period_span(periods) or [("", "", [])]:
                rows.append(dict(ma_hp=_text(anchor), ten_mon=cell(*cols[4]), thu=day,
                                 nhom=cell(*cols[2]), si_so=cell(*cols[3]), tiet=span, tuan=weeks,
                                 giang_vien="" if _marks_only(cell(*cols[21])) else fix_teacher(cell(*cols[21])), phong=_room_only(fix_room(cell(*cols[22]))),
                                 buoi=("Sáng" if span[0] <= 6 else "Chiều" if span[0] <= 12 else "Tối") if span else cell(*cols[5]),
                                 start=start, end=end, confidence=75 if clear and not missing else 55,
                                 validation_status="needs_review", missing_fields=missing))
    elif mode == "exam":
        stop = grid["stop"]
        if not any("nhom" in normalize(_text(w)) for w in words if bottom-45*scale < w["y"] <= bottom):
            return None
        group_lines = sorted((w for w in words if bottom < w["y"] < stop and
                              .575*width <= w["x"] < .633*width), key=lambda w: w["y"])
        # Use row boundaries, not nearest centres: a wrapped group can be
        # much taller than an adjacent one-line exam.
        lower = bottom
        ys = [w["y"] for w in anchors if w["y"] < stop]
        row_pitch = min((b-a for a, b in zip(ys, ys[1:]) if b-a > 6), default=20*scale)
        for anchor in anchors:
            cy = anchor["y"]
            if cy >= stop:
                line = [w for w in words if abs(w["y"]-cy) < 9*scale]
                info = cell(width*.51, width).split(maxsplit=1)
                if info and info[0].isdigit():
                    result.setdefault("faculty_courses", []).append(dict(
                        ma_hp=_text(anchor), ten_mon=cell(width*.138, width*.41),
                        nhom=cell(width*.41,width*.51), tin_chi=int(info[0]),
                        hinh_thuc=info[1] if len(info)>1 else ""))
                continue
            line = [w for w in words if abs(w["y"]-cy) < max(9*scale, row_pitch*.42)]
            def field(a,b):
                return cell(width*a, width*b)
            # Chữ sát nhau có thể bị gộp thành một ô, nên tìm cả dòng khi ô ngày thi trống.
            whole = field(0, 1)
            date = next(filter(None, (re.search(r"(\d{2})\s?[-/. ]\s?(\d{2})\s?[-/.]\s?(20\d{2})", t) for t in (field(.46,.54), whole))), None)
            time = next(filter(None, (re.search(r"(\d{1,2})\s?[:.h]\s?([0-5]\d)(?!\d)", t) for t in (field(.46,.54), whole))), None)
            if not date and not time:
                result["warnings"].append(f"Môn mã {_text(anchor)} có trên ảnh nhưng chưa đọc được ngày và giờ thi.")
            day = "-".join(date.groups()) if date else ""
            clock = f"{int(time[1]):02d}:{time[2]}" if time else ""
            missing = [n for n, ok in (("ngày thi", day), ("giờ thi", clock)) if not ok]
            upper = max(cy+10*scale, 2*cy-lower)
            groups = [w for w in group_lines if lower <= w["y"] < upper]
            lower = upper
            method = field(.40,.46)
            if re.fullmatch(r"t. lu.n", normalize(method)):
                method = "Tự luận"
            elif normalize(method) == "bao cao":
                method = "Báo cáo"
            rows.append(dict(ma_hp=_text(anchor), ten_mon=field(.206,.40), hinh_thuc=method,
                             gio=clock, ngay=day, iso_date=_iso_date(day), ky_thi=_detect_exam_type(_blob(words)),
                             buoi=("Sáng" if clock < "12" else "Chiều") if clock else "",
                             nhom="".join(map(_text, groups)), nhom_thi=field(.633,.69), phong=_room_only(fix_room(field(.69,.757))) or _room(whole),
                             hoan=field(.757,.835), ly_do=field(.835,.861), duyet=field(.861,.919),
                             ngay_duyet=field(.919,1), confidence=50 if missing else 70,
                             validation_status="needs_review", missing_fields=missing))
    return result if rows else None
