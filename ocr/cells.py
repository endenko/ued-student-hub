# -*- coding: utf-8 -*-
"""Đọc bù từng ô của bảng QLHT.

Bộ dò chữ hay bỏ sót ô chỉ có một ký tự (thứ, tín chỉ) và chữ mờ trong ảnh chụp. Khi đã biết dòng và cột thì cắt đúng
ô đó ra đọc lại. Bản cho điện thoại là public/scan/cells.js, sửa bên này thì sửa cả bên kia.
"""
from __future__ import annotations

import re

import cv2
import numpy as np

from ocr.prepare import _header_line

# Những thứ mỗi dòng môn chỉ có một, dùng để biết dòng nằm ở đâu và cột có bị xiên không.
_KINDS = {
    "code": re.compile(r"\d{7,9}"),
    "group": re.compile(r"\d{2}\s?[-.]?\s?\d{4}"),
    "room": re.compile(r"[A-Z]\w?\s?[-. ]\s?\d{3}"),
    "part": re.compile(r"(S[aáàä]ng|Chi[eêềéè]u)"),
}


def _kind(word):
    return next((k for k, r in _KINDS.items() if r.fullmatch(word["text"].strip())), None)


def _slope(ys, xs):
    """Độ xiên của một cột: trung vị độ dốc của mọi cặp dòng."""
    pairs = [(xs[j] - xs[i]) / (ys[j] - ys[i]) for i in range(len(xs)) for j in range(i) if abs(ys[j] - ys[i]) > 20]
    return float(np.median(pairs)) if pairs else 0.0


def _upright(bgr, words, base):
    """Cột còn xiên sau khi nắn (ảnh không có mép dọc nào để dựa) thì dựng lại theo các cột mã, nhóm, phòng."""
    columns = []
    for kind in _KINDS:
        found = [w for w in words if w["y"] > base and _kind(w) == kind]
        if not found:
            continue
        middle = np.median([w["x"] for w in found])
        found = [w for w in found if abs(w["x"] - middle) < .05 * bgr.shape[1]]
        ys = [w["y"] for w in found]
        if len(found) >= 3 and max(ys) - min(ys) > 60:
            columns.append((middle, _slope(ys, [w["x"] for w in found]), len(found)))
    height, width = bgr.shape[:2]
    tall = height - base
    turn = start = 0.0
    if columns:
        at, lean, weight = (np.array(v, float) for v in zip(*columns))
        if len(columns) > 1 and at.max() - at.min() > .25 * width:
            turn, start = np.polyfit(at, lean, 1, w=np.sqrt(weight))
        else:
            start = float(np.average(lean, weights=weight))
    left, right = start * tall, (start + turn * width) * tall
    # Dòng cũng có thể xòe dần xuống dưới: so độ cao của mã môn với phòng, nhóm với buổi trên cùng một dòng.
    marks = [(w, _kind(w)) for w in words if w["y"] > base]
    falls = []
    for one, two in (("code", "room"), ("code", "part"), ("group", "room")):
        for w in (w for w, k in marks if k == one):
            pair = min((v for v, k in marks if k == two and v["x"] > w["x"] + .2 * width), key=lambda v: abs(v["y"] - w["y"]), default=None)
            if pair is not None and abs(pair["y"] - w["y"]) < .008 * width:
                falls.append(((w["y"] + pair["y"]) / 2 - base, (pair["y"] - w["y"]) / (pair["x"] - w["x"])))
    fall = float(np.median([s / y for y, s in falls if y > .25 * tall] or [0])) * tall if len(falls) >= 3 else 0.0
    if max(abs(left), abs(right), abs(fall) * width) < 3 or max(abs(left), abs(right)) > .12 * width:
        return bgr, words
    pin = .1 * width
    move = cv2.getPerspectiveTransform(np.float32([[0, base], [width, base], [width + right, height + (width - pin) * fall], [left, height - pin * fall]]),
                                       np.float32([[0, base], [width, base], [width, height], [0, height]]))
    for w in words:
        x, y, z = move @ (w["x"], w["y"], 1)
        w["x"], w["y"] = float(x / z), float(y / z)
    return cv2.warpPerspective(bgr, move, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), words


def rows_of(words, base, stop, width):
    """Tâm các dòng môn: nơi có mã, nhóm, phòng hoặc buổi."""
    marks = sorted((w["y"], k) for w in words if base < w["y"] < stop and (k := _kind(w)))
    groups = []
    for y, kind in marks:
        if groups and y - groups[-1][-1][0] < .0045 * width:
            groups[-1].append((y, kind))
        else:
            groups.append([(y, kind)])
    return [float(np.median([y for y, _ in g])) for g in groups if len(g) > 1 or g[0][1] == "code"]


def _chains(lines, pitch):
    """Các dãy vạch cách đều nhau cỡ một ô số. Thiếu một vạch thì tự điền, vạch lạc chen giữa thì bỏ qua."""
    left, out = sorted(lines), []
    while left:
        best = []
        for start in left:
            chain, step, missed = [start], pitch, 0
            while True:
                want = chain[-1] + step
                near = min(left, key=lambda x: abs(x - want))
                if abs(near - want) < .2 * pitch and near > chain[-1]:
                    step, missed = .7 * step + .3 * (near - chain[-1]), 0
                    chain.append(near)
                elif not missed and any(abs(x - want - step) < .25 * pitch for x in left):
                    chain.append(want)
                    missed = 1
                else:
                    break
            if len(chain) > len(best):
                best = chain
        if len(best) < 5:
            break
        out.append(best)
        left = [x for x in left if not best[0] - 1 <= x <= best[-1] + 1]
    return sorted(out, key=lambda c: c[0])


def _numbered(strip, chain, read):
    """Ô đầu tiên của dãy là số mấy, theo số đọc được trong từng ô tiêu đề. Trả về (số, số ô đồng ý)."""
    votes = {}
    crops = [strip[:, max(0, int(a) + 1):int(b)] for a, b in zip(chain, chain[1:])]
    for n, (text, conf) in enumerate(read(crops)):
        if conf > .5 and re.fullmatch(r"[1-9]|[12]\d|30", text.strip()):
            votes[int(text) - n] = votes.get(int(text) - n, 0) + 1
    return max(votes.items(), key=lambda v: v[1]) if votes else (1, 0)


def _shift(chain, first, count):
    """Dịch dãy sao cho ô đầu là số 1 và có đúng `count` ô (None: giữ mép phải)."""
    head, tail = chain[1] - chain[0], chain[-1] - chain[-2]
    while first > 1:
        chain, first = [chain[0] - head] + chain, first - 1
    chain = chain[max(0, 1 - first):]
    while count and len(chain) < count + 1:
        chain = chain + [chain[-1] + tail]
    return chain[:count + 1] if count else chain


def timetable_columns(bgr, words, head, lines, read):
    """Cột của thời khóa biểu: 6 cột mô tả, 15 tiết, giảng viên, phòng, rồi mỗi tuần một ô. Trả về (cột, có chắc không) hoặc None."""
    left, right, top, bottom, _ = head
    gaps = np.diff(lines)
    if len(lines) < 20:
        return None
    near = [g for g in gaps if .008 * (right - left) < g < .03 * (right - left)]
    if len(near) < 12:
        return None
    chains = _chains(list(lines) + ([right] if right - lines[-1] > .4 * np.median(near) else []), float(np.median(near)))
    middle = (left + right) / 2
    parts = [max((c for c in chains if (c[0] + c[-1]) / 2 < left + .66 * (right - left)), key=len, default=None),
             max((c for c in chains if (c[0] + c[-1]) / 2 > left + .7 * (right - left)), key=len, default=None)]
    if parts[0] is None or parts[1] is None or middle < parts[0][0] - .2 * (right - left):
        return None
    strip = bgr[int(bottom - .46 * (bottom - top)):int(bottom + 2)]
    first, agree = _numbered(strip, parts[0], read)
    periods = _shift(parts[0], first if agree >= 3 else 1, 15)
    begin, again = _numbered(strip, parts[1], read)
    weeks = _shift(parts[1], begin if again >= 3 else 1, None)
    sure = (agree >= 5 or len(parts[0]) == 16) and again >= 5
    pitch = (periods[-1] - periods[0]) / 15
    wide = [x for x in lines if x < periods[0] - 1.2 * pitch or periods[-1] + 1.6 * pitch < x < weeks[0] - 1.6 * pitch]
    if weeks[0] - periods[-1] < 4 * pitch:
        return None

    kinds = {}
    for kind in _KINDS:
        found = [w for w in words if w["y"] > bottom and _kind(w) == kind]
        if found:
            kinds[kind] = (float(np.median([w["x"] for w in found])), float(np.median([w.get("w", 0) for w in found])) / 2)

    def split(low, high, guess):
        """Vạch thật nằm giữa hai cột, không thấy thì dùng chỗ đoán."""
        inside = [x for x in wide if low <= x <= high]
        return min(inside, key=lambda x: abs(x - guess)) if inside else guess

    width = right - left
    code, half = kinds.get("code", (left + .055 * width, .025 * width))
    group, wing = kinds.get("group", (code + .08 * width, .02 * width))
    part, arm = kinds.get("part", (periods[0] - .02 * width, .012 * width))
    size = split(group + wing, group + wing + .05 * width, group + wing + .02 * width)
    name = split(size + 1.2 * pitch, size + 3.2 * pitch, size + 2 * pitch)
    edges = [left, split(left + pitch, code - half + 4, code - half - 8), split(code + half - 4, group - wing + 4, (code + half + group - wing) / 2),
             size, name, split(part - arm - 3 * pitch, part - arm + 4, part - arm - 8), periods[0]]
    room, reach = kinds.get("room", (weeks[0] - 2.4 * pitch, 1.6 * pitch))
    desk = split(periods[-1] + 3 * pitch, room - reach + 4, room - reach - 10)
    pairs = lambda e: [(float(a), float(b)) for a, b in zip(e, e[1:])]
    return pairs(edges) + pairs(periods) + [(float(periods[-1]), float(desk)), (float(desk), float(weeks[0]))] + pairs(weeks), sure


def complete(bgr, words, read):
    """Trả về (ảnh, chữ, cột) đã dựng thẳng cột và đọc bù ô trống. `read(các ảnh ô)` trả về [(chữ, độ chắc)].

    cột là kết quả của timetable_columns, None nếu bảng không phải thời khóa biểu."""
    from schedule_ocr import _separators
    head = _header_line(bgr)
    if head is None:
        return bgr, words, None
    left, right, top, bottom, _ = head
    bgr, words = _upright(bgr, words, bottom)
    height, width = bgr.shape[:2]
    lines, rise = _separators(bgr[:, :, 2], int(max(0, bottom - .42 * (bottom - top))), int(bottom - 2))
    if not lines:
        return bgr, words, None
    found = timetable_columns(bgr, words, head, lines, read)
    rows = rows_of(words, bottom, height, width)
    if not rows:
        return bgr, words, found
    if found:
        cells = found[0][:4] + found[0][5:6] + found[0][21:23]  # tên môn có thể hai dòng, đã có mã để tra
    else:
        peak = lambda x: float(rise[max(0, int(x) - 2):int(x) + 3].max(initial=0))
        usual = float(np.median(sorted((peak(x) for x in lines), reverse=True)[:12]))
        edges = [left] + [x for x in lines if left + 8 < x < right - 8 and peak(x) > .5 * usual] + [right]
        cells = list(zip(edges, edges[1:]))
    pitch = min((b - a for a, b in zip(rows, rows[1:])), default=.014 * width)
    half = int(min(.5 * pitch, .0078 * width))
    gray = cv2.GaussianBlur(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), (0, 0), 1.0)
    jobs = []
    for y in rows:
        for a, b in cells:
            def shared(w):
                size = max(1, w.get("w", 0))
                return min(b, w["x"] + size / 2) - max(a, w["x"] - size / 2) > .3 * min(b - a, size)
            inside = [w for w in words if abs(w["y"] - y) < .6 * half + 4 and shared(w)]
            if len(inside) > 1 or (inside and inside[0].get("conf", 1) > .85):
                continue
            y0, y1 = max(0, int(y - half)), min(height, int(y + half) + 1)
            x0, x1 = int(a + 4), int(b - 4)
            box = gray[y0:y1, x0:x1]
            if box.size < 60:
                continue
            paper = float(np.percentile(box, 75))
            # Cột tối suốt chiều cao là vạch kẻ hoặc mép ảnh, không phải chữ.
            ink = np.flatnonzero((np.percentile(box, 8, axis=0) < paper - 38) & (np.percentile(box, 80, axis=0) > paper - 38))
            if len(ink) < 3:
                continue
            pieces = np.split(ink, np.flatnonzero(np.diff(ink) > 14) + 1)
            if len(pieces) > 1 and pieces[0][0] < 3:  # mẩu dính mép trái là viền ảnh
                ink = np.concatenate(pieces[1:])
            c0, c1 = max(x0, x0 + int(ink[0]) - 8), min(x1, x0 + int(ink[-1]) + 9)
            if c1 - c0 < 8:
                continue
            jobs.append((y, c0, c1, inside[0] if inside else None, bgr[y0:y1, c0:c1]))
    gone = set()
    for (y, c0, c1, old, _), (text, conf) in zip(jobs, read([j[4] for j in jobs]) if jobs else []):
        text = text.strip()
        if not re.search(r"\w", text) or conf < .55 or (old and conf < old.get("conf", 0) + .03):
            continue
        if old:
            gone.add(id(old))
        words.append(dict(text=text, x=(c0 + c1) / 2, y=y, w=float(c1 - c0), conf=round(float(conf), 4)))
    return bgr, [w for w in words if id(w) not in gone], found
