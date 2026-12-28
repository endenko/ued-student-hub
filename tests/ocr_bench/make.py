# -*- coding: utf-8 -*-
"""Dựng ảnh giống trang QLHT để đo việc quét ảnh. Mọi tên người và điểm đều bịa.

    python tests/ocr_bench/make.py /tmp/ocr      dựng ảnh và đáp án (cần node và playwright)
    python tests/ocr_bench/run.py /tmp/ocr       quét rồi so với đáp án
"""
import csv
import json
import os
import random
import subprocess
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else "/tmp/ocr")
CSS = """*{box-sizing:border-box}body{margin:0;background:#c8c8c8;padding:16px;font:12px "DejaVu Sans Condensed",Tahoma,sans-serif;color:#111}
.p{background:#fff;padding:14px}h4{display:inline-block;margin:0 0 8px;background:#2a68a3;color:#fff;padding:5px 10px;font-size:12px}
table{border-collapse:collapse;width:100%}th{background:#2a68a3;color:#fff;border:1px solid #fff;padding:4px 2px}
td{padding:3px 2px;border-right:1px solid #ddd}tr:nth-child(odd) td{background:#eee}.c{text-align:center}
.f{display:grid;grid-template-columns:28% 22% 28% 22%;row-gap:6px;padding:14px 4px}"""
TEACHERS = ["Nguyễn Văn An", "Trần Thị Bích", "Lê Hoàng Cường", "Phạm Thu Dung", "Võ Minh Đức", "Đặng Thị Hà", "Hồ Quang Khải"]
ROOMS = ["A5-301", "B3-102", "D5-404", "A1-201", "C2-105", "D9-301", "B2-207"]


def catalog():
    with open(os.path.join(HERE, "..", "..", "data", "hoc_phan_ued.csv"), encoding="utf-8-sig") as fh:
        rows = [r for r in csv.DictReader(fh)]
    return list({r["ma_hp"]: (r["ma_hp"], r["ten_mon"], int(float(r["tin_chi"]))) for r in rows
            if len(r["ma_hp"]) == 8 and r["ma_hp"].isdigit() and float(r["tin_chi"] or 0) >= 1 and 8 < len(r["ten_mon"]) < 48}.values())


def page(title, table, foot=""):
    return f"<!doctype html><meta charset=utf-8><style>{CSS}</style><div class=p><h4>{title}</h4>{table}{foot}</div>"


def cells(items):
    return "".join(f'<td class="{"" if i in (99,) else "c"}">{v}</td>' for i, v in enumerate(items))


def letter(x):
    for low, name in ((8.5, "A"), (8, "B+"), (7, "B"), (6.5, "C+"), (5.5, "C"), (5, "D+"), (4, "D")):
        if x >= low:
            return name
    return "F"


def transcript(rng, subs):
    rows, truth = "", []
    for i, (code, name, tc) in enumerate(subs, 1):
        score = round(rng.uniform(4.2, 9.8), 1)
        rows += (f"<tr>{cells([f'<b>{i}</b>'])}<td>{code}</td><td>{name}</td>" + cells(
            [f"23-01{rng.randint(1, 9):02d}", tc, str(score).replace(".", ","), "", letter(score), "", "*", "●", "✚"]) + "</tr>")
        truth.append(dict(ma_hp=code, tin_chi=tc, diem_10=score))
    head = ("<tr><th rowspan=2>Stt<th rowspan=2>Mã HP<th rowspan=2 width=30%>Tên học phần<th rowspan=2>Nhóm<th rowspan=2>ĐVHT"
            "<th colspan=2>Điểm HP hệ 10<th colspan=2>Điểm HP hệ 4<th rowspan=2>N<th rowspan=2>Chi tiết<th rowspan=2>Phúc khảo</tr>"
            "<tr><th>Lần 1<th>Lần 2<th>Lần 1<th>Lần 2</tr>")
    foot = ("<div class=f><span>Tổng số tín chỉ học kỳ</span><b>22.00</b><span>Số tín chỉ tích lũy</span><b>74</b>"
            "<span>Điểm trung bình học kỳ hệ 10</span><b>8.67</b><span>Điểm trung bình học kỳ hệ 4</span><b>3.81</b>"
            "<span>Điểm trung bình tích lũy hệ 10</span><b>8.20</b><span>Điểm trung bình tích lũy hệ 4</span><b>3.46</b></div>")
    return page("Học kỳ: 1 - Năm học: 2025 - 2026", f"<table>{head}{rows}</table>", foot), truth


def timetable(rng, subs):
    weeks = rng.randint(15, 19)
    rows, truth = "", []
    for code, name, _tc in subs:
        day, start, n = rng.randint(2, 7), rng.choice([1, 4, 7, 10]), rng.choice([2, 3])
        periods = list(range(start, start + n))
        on = sorted(set(range(1, weeks + 1)) - set(rng.sample(range(1, weeks + 1), rng.randint(2, 7))))
        room, group = rng.choice(ROOMS), f"26-01{rng.randint(1, 9):02d}"
        teacher = rng.choice(TEACHERS)
        rows += (f"<tr>{cells([day, code, group, rng.randint(30, 60)])}<td>{name}</td>"
                 + cells(["Sáng" if start < 7 else "Chiều"] + ["x" if p in periods else "" for p in range(1, 16)])
                 + f"<td>{teacher}</td>" + cells([room] + ["x" if w in on else "" for w in range(1, weeks + 1)]) + "</tr>")
        truth.append(dict(ma_hp=code, thu=day, tiet=periods, tuan=on, phong=room))
    head = ("<tr><th rowspan=2>Thứ<th rowspan=2>Mã HP<th rowspan=2>Nhóm<th rowspan=2>Sĩ số<th rowspan=2 width=19%%>Tên HP<th rowspan=2>Buổi"
            "<th colspan=15>Tiết<th rowspan=2 width=9%%>Giảng viên<th rowspan=2>Phòng<th colspan=%d>Tuần (Tuần 1 bắt đầu từ ngày 17-08-2026)</tr><tr>" % weeks
            + "".join(f"<th width=17>{i}" for i in range(1, 16)) + "".join(f"<th width=17>{i}" for i in range(1, weeks + 1)) + "</tr>")
    return page("Thời khóa biểu - Học kỳ: 1 - Năm học: 2026 - 2027", f"<table>{head}{rows}</table>"), truth


def exam(rng, subs):
    rows, truth = "", []
    for i, (code, name, _tc) in enumerate(subs, 1):
        day, month = rng.randint(1, 28), rng.choice([12, 1])
        year, hour = (2026 if month == 12 else 2027), rng.choice(["07:30", "09:30", "13:30", "15:30"])
        room = rng.choice(ROOMS)
        date = f"{day:02d}-{month:02d}-{year}"
        rows += (f"<tr><td class=c>{i}<td>{code}<td class=c>{rng.randint(100, 999)}<td>{name}<td class=c>{rng.choice(['Tự luận', 'Trắc nghiệm', 'Báo cáo'])}"
                 f"<td class=c>{hour} {date}<td class=c>{'Sáng' if hour < '12' else 'Chiều'}<td class=c>26-01{rng.randint(1, 9):02d}<td class=c>{rng.randint(1, 4)}<td class=c>{room}<td><td><td><td></tr>")
        truth.append(dict(ma_hp=code, gio=hour, iso_date=f"{year}-{month:02d}-{day:02d}", phong=room))
    widths = [("Stt", 5), ("Mã học phần", 8.8), ("SBD", 6.8), ("Tên học phần", 19.4), ("Hình thức", 6), ("Ngày thi", 8), ("Buổi", 3.5), ("Nhóm học", 5.8),
              ("Nhóm thi", 5.7), ("Phòng", 6.7), ("Hoãn thi", 7.8), ("Lý do", 2.6), ("Duyệt", 5.8), ("Ngày duyệt", 8.1)]
    head = "<tr>" + "".join(f"<th style='width:{w}%'>{t}" for t, w in widths) + "</tr>"
    return page("Lịch thi - Học kỳ: 1 - Năm học: 2026 - 2027", f"<table style='table-layout:fixed'>{head}{rows}</table>"), truth


def monitor_photo(img, rng, hard=False):
    """Chụp màn hình máy tính bằng điện thoại: nghiêng, méo phối cảnh, mờ nhẹ, vân màn hình, sáng không đều."""
    h, w = img.shape[:2]
    W, H = 4032, 3024
    k = 3500 / w
    big = cv2.resize(img, None, fx=k, fy=k, interpolation=cv2.INTER_CUBIC)
    screen_h = int(3500 * 9 / 16)
    screen = np.full((screen_h, 3500, 3), 200, np.uint8)
    screen[:min(screen_h, big.shape[0])] = big[:screen_h]
    j = 170 if hard else 70
    d = lambda: rng.uniform(-j, j)
    x0, y0 = (W - 3500) / 2, (H - screen_h) / 2
    src = np.float32([[0, 0], [3500, 0], [3500, screen_h], [0, screen_h]])
    dst = np.float32([[x0 + d(), y0 + d()], [x0 + 3500 + d(), y0 + d()], [x0 + 3500 + d(), y0 + screen_h + d()], [x0 + d(), y0 + screen_h + d()]])
    out = cv2.warpPerspective(screen, cv2.getPerspectiveTransform(src, dst), (W, H), borderValue=(38, 34, 32), flags=cv2.INTER_AREA)
    out = cv2.GaussianBlur(out, (0, 0), 3.2 if hard else 2.0).astype(np.int16)
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    light = 1 - 0.28 * (xx / W) - 0.10 * (yy / H)
    moire = 5 * np.sin(xx * 0.9 + yy * 0.23)
    noise = np.random.default_rng(rng.randint(0, 9999)).normal(0, 7 if hard else 4, (H, W)).astype(np.float32)
    return np.clip(out * light[..., None] + (moire + noise)[..., None], 0, 255).astype(np.uint8)


def write(name, img, truth, kind, quality=None):
    ext = "jpg" if quality else "png"
    cv2.imwrite(os.path.join(OUT, f"{name}.{ext}"), img, [cv2.IMWRITE_JPEG_QUALITY, quality] if quality else [])
    INDEX.append(dict(file=f"{name}.{ext}", kind=kind, rows=truth))


INDEX = []
SEEDS = int(os.environ.get("SEEDS", "3"))


def main():
    os.makedirs(OUT, exist_ok=True)
    subs = catalog()
    jobs, truths = [], {}
    for seed in range(SEEDS):
        for kind, fn in (("transcript", transcript), ("timetable", timetable), ("exam", exam)):
            rng = random.Random(f"{seed}{kind}")
            html, truth = fn(rng, rng.sample(subs, rng.randint(6, 9)))
            stem = f"{kind}{seed}"
            with open(os.path.join(OUT, stem + ".html"), "w", encoding="utf-8") as fh:
                fh.write(html)
            truths[stem] = (kind, truth)
            for width in (1366, 1780):
                jobs.append([stem, width])
    subprocess.run(["node", os.path.join(HERE, "shoot.js"), OUT, json.dumps(jobs)], check=True)
    for stem, (kind, truth) in truths.items():
        rng = random.Random(stem)
        small, wide = (cv2.imread(os.path.join(OUT, f"_{stem}-{w}.png")) for w in (1366, 1780))
        write(f"{stem}-laptop", small, truth, kind)
        write(f"{stem}-wide", wide, truth, kind)
        write(f"{stem}-zalo", cv2.resize(wide, None, fx=1280 / 1780, fy=1280 / 1780, interpolation=cv2.INTER_AREA), truth, kind, 70)
        write(f"{stem}-photo", monitor_photo(small, rng), truth, kind, 85)
        write(f"{stem}-photohard", monitor_photo(small, rng, True), truth, kind, 80)
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(INDEX, fh, ensure_ascii=False)
    print(len(INDEX), "ảnh trong", OUT)


if __name__ == "__main__":
    main()
