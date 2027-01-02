# -*- coding: utf-8 -*-
"""Dựng ảnh như điện thoại chụp màn hình máy tính: điểm ảnh RGB của màn hình (nên có vân thật), phối cảnh ba chiều,
ống kính cong, lệch nét, rung tay, bóng đèn phản chiếu, màu lệch, nhiễu và làm nét của máy ảnh.

    python tests/ocr_bench/camera.py /tmp/cam     rồi chấm bằng run.py hoặc phone.js như make.py
Khó hơn hẳn monitor_photo trong make.py, dùng để tìm lỗi chứ không để khoe số."""
import json
import multiprocessing
import os
import random
import subprocess
import sys

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
sys.argv, ARGS = sys.argv[:1] + sys.argv[1:2], sys.argv[1:]
import make  # noqa: E402

OUT = os.path.abspath(ARGS[0] if ARGS else "/tmp/cam")
SEEDS = int(os.environ.get("SEEDS", "3"))
LONG = ["Giáo dục STEM trong môn Tin học ở trường trung học", "Phương pháp dạy học môn Toán ở trường trung học phổ thông", "Rèn luyện nghiệp vụ sư phạm thường xuyên cho sinh viên năm ba"]
# tên: (ngang, bề rộng màn hình so với khung hình, quay ngang, ngửa, nghiêng, mờ, sáng, nhiễu, lóa)
SHOTS = {
    "flat": (True, .90, 3, 3, 1.0, 1.0, 1.0, 3, 0),
    "tilt": (True, .86, 15, 9, 3.5, 1.1, .95, 4, .15),
    "portrait": (False, .97, 6, 8, 2.0, 1.1, .95, 4, .1),
    "close": (True, 1.0, 4, 6, 2.5, 1.2, 1.0, 4, .1),
    "dark": (True, .88, 9, 7, 2.5, 1.7, .55, 9, .35),
    "dim": (True, .92, 6, 5, 2.0, 1.2, .62, 6, .1),
    "yellow": (True, .92, 6, 5, 1.5, 1.1, .95, 4, .1),
    "blue": (True, .92, 6, 5, 1.5, 1.1, .95, 4, .1),
    "bright": (True, .92, 6, 5, 1.5, 1.1, 1.45, 3, .2),
    "glare": (True, .92, 6, 5, 1.5, 1.1, .85, 4, .9),
    "soft": (True, .92, 6, 5, 1.5, 2.6, .95, 4, .1),
    "shaken": (True, .92, 6, 5, 1.5, 1.1, .95, 4, .1),
    "steep": (True, .80, 27, 14, 5.0, 1.1, .95, 4, .1),
    "far": (True, .62, 6, 5, 2.0, 1.1, .95, 4, .1),
    "cut": (True, 1.0, 4, 4, 1.5, 1.1, .95, 4, .1),
    "turned": (True, .92, 6, 5, 1.5, 1.1, .95, 4, .1),
    "upside": (True, .92, 6, 5, 1.5, 1.1, .95, 4, .1),
    "zalo": (True, .92, 6, 5, 1.5, 1.1, .95, 4, .1),
}


def spoil(img, shot):
    """Những chuyện hay gặp ngoài góc chụp: ám màu, rung tay, cắt mất phần trên, xoay ngang, gửi qua Zalo."""
    height, width = img.shape[:2]
    if shot in ("yellow", "blue"):
        img = np.clip(img * np.array([.55, .88, 1.08] if shot == "yellow" else [1.2, .95, .68], np.float32), 0, 255).astype(np.uint8)
    elif shot == "shaken":
        move = np.zeros((15, 15), np.float32)
        cv2.line(move, (2, 5), (12, 9), 1)
        img = cv2.filter2D(img, -1, move / move.sum())
    elif shot == "cut":  # chỉ còn từ sát trên dải tiêu đề bảng, không thấy mép màn hình
        img = img[int(.30 * height):int(.86 * height)]
    elif shot == "turned":
        img = cv2.rotate(img, cv2.ROTATE_90_CLOCKWISE)
    elif shot == "upside":
        img = cv2.rotate(img, cv2.ROTATE_180)
    elif shot == "zalo":
        img = cv2.resize(img, (2048, 2048 * height // width), interpolation=cv2.INTER_AREA)
    return img


SHELL = """<!doctype html><meta charset=utf-8><style>%s
body{padding:0;background:#fff}.top{height:74px;background:#dee1e6;font:13px sans-serif;padding:8px 12px;color:#444}.bar{background:#fff;border-radius:14px;padding:6px 14px;margin-top:10px}
.ban{height:%dpx;background:linear-gradient(#1c5a96,#3f83bd);color:#fff;font:bold 20px sans-serif;padding:14px 20px}.menu{background:#2a68a3;color:#fff;padding:7px 14px;font-size:12px}.p{padding:12px %dpx}
.x{height:600px}</style><div class=top>Quản lý học tập<div class=bar>qlht.example.edu.vn/sinhvien/thoikhoabieu</div></div><div class=ban>TRƯỜNG ĐẠI HỌC SƯ PHẠM</div>
<div class=menu>Trang chủ &nbsp; Đăng ký học phần &nbsp; Thời khóa biểu &nbsp; Lịch thi &nbsp; Bảng điểm</div>%s<div class=x></div>"""


def timetable(rng, subs):
    """Như make.timetable nhưng có tên môn dài xuống dòng, một môn hai buổi, buổi tối, phòng kiểu B1.102 và tiêu đề của trang thật."""
    weeks, rows, truth = rng.randint(17, 20), "", []
    subs = [(c, rng.choice(LONG) if rng.random() < .3 else n, t) for c, n, t in subs]
    for code, name, _tc in sorted(subs + [subs[0]], key=lambda _s: rng.random()):
        day, start, n = rng.randint(2, 7), rng.choice([1, 2, 4, 7, 9, 11]), rng.choice([2, 3, 4])
        while any(t["ma_hp"] == code and t["thu"] == day for t in truth):
            day = rng.randint(2, 7)
        periods = list(range(start, start + n))
        first = rng.choice([1, 1, 4, 11])
        on = sorted(set(range(first, weeks - 2)) - set(rng.sample(range(1, weeks + 1), rng.randint(0, 6))))
        room = rng.choice(make.ROOMS + ["B1.102", "A5-408"])
        teacher = rng.choice(make.TEACHERS)
        group = f"{rng.choice(['23', '26'])}-01{rng.randint(1, 9):02d}"
        rows += (f"<tr>{make.cells([day, code, group, rng.randint(30, 60)])}<td>{name}</td>"
                 + make.cells(["Sáng" if start < 7 else "Chiều"] + ["x" if p in periods else "" for p in range(1, 16)])
                 + f"<td>{teacher}</td>" + make.cells([room] + ["x" if w in on else "" for w in range(1, weeks + 1)]) + "</tr>")
        truth.append(dict(ma_hp=code, thu=day, tiet=periods, tuan=on, phong=room, giang_vien=teacher))
    head = ("<tr><th rowspan=2>Thứ<th rowspan=2>Mã học phần<th rowspan=2>Nhóm học phần<th rowspan=2>Sĩ số<th rowspan=2 width=17%%>Tên học phần<th rowspan=2>Buổi"
            "<th colspan=15>Tiết học<th rowspan=2 width=9%%>Tên cán bộ<th rowspan=2>Tên phòng<th colspan=%d>Tuần (Tuần 1 bắt đầu từ 28-12-2026)</tr><tr>" % weeks
            + "".join(f"<th width=17>{i}" for i in range(1, 16)) + "".join(f"<th width=17>{i}" for i in range(1, weeks + 1)) + "</tr>")
    return make.page("Thời khóa biểu - Học kỳ: 2 - Năm học: 2026 - 2027", f"<table>{head}{rows}</table>"), truth


def shoot(screen, rng, landscape, fill, yaw, pitch, roll, blur, light, noise, glare):
    """Một ảnh JPEG 12 triệu điểm của màn hình `screen`."""
    W, H = (4032, 3024) if landscape else (3024, 4032)
    h, w = screen.shape[:2]
    k = 6  # mỗi điểm ảnh màn hình: ba sọc đỏ, lục, lam và khe đen
    lit = np.full((k, k, 3), .10, np.float32)
    for c, col in ((2, 0), (1, 2), (0, 4)):
        lit[:k - 1, col:col + 2, c] = 1.9
    panel = np.clip(np.repeat(np.repeat(screen, k, 0), k, 1) * np.tile(lit, (h, w, 1)), 0, 255).astype(np.uint8)
    sign = lambda v: np.radians(v * rng.uniform(.7, 1.1) * rng.choice([-1, 1]))
    a, b, c = sign(pitch), sign(yaw), sign(roll)
    rx = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    ry = np.array([[np.cos(b), 0, np.sin(b)], [0, 1, 0], [-np.sin(b), 0, np.cos(b)]])
    rz = np.array([[np.cos(c), -np.sin(c), 0], [np.sin(c), np.cos(c), 0], [0, 0, 1]])
    rot = rz @ ry @ rx
    s, focal = 2, .72 * 4032
    dist = focal / (fill * W)  # màn hình rộng 1 đơn vị
    cam = np.array([[focal * s, 0, W * s / 2 + rng.uniform(-60, 60)], [0, focal * s, H * s / 2 + rng.uniform(-80, 80)], [0, 0, 1]])
    plane = np.array([[1 / (w * k), 0, -.5], [0, 1 / (w * k), -.5 * h / w], [0, 0, 1]])
    hom = np.linalg.inv(cam @ np.column_stack([rot[:, 0], rot[:, 1], [0, 0, dist]]) @ plane)
    out = np.zeros((H, W, 3), np.uint8)
    desk = np.array([52, 60, 74])
    band = 504
    for y0 in range(0, H, band):  # từng dải để đỡ tốn RAM
        yy, xx = np.mgrid[y0 * s:min(H, y0 + band) * s, 0:W * s].astype(np.float32)
        u, v = (xx - W * s / 2) / (W * s), (yy - H * s / 2) / (W * s)
        bend = 1 - .015 * (u * u + v * v)  # ống kính cong nhẹ
        px, py = u * bend * W * s + W * s / 2, v * bend * W * s + H * s / 2
        d = hom[2, 0] * px + hom[2, 1] * py + hom[2, 2]
        mx, my = (hom[0, 0] * px + hom[0, 1] * py + hom[0, 2]) / d, (hom[1, 0] * px + hom[1, 1] * py + hom[1, 2]) / d
        part = cv2.remap(panel, mx.astype(np.float32), my.astype(np.float32), cv2.INTER_LINEAR, borderValue=(22, 20, 20))
        far = (mx < -.02 * w * k) | (mx > 1.02 * w * k) | (my < -.03 * h * k) | (my > 1.06 * h * k)
        part[far] = desk
        out[y0:y0 + band] = cv2.resize(part, (W, part.shape[0] // s), interpolation=cv2.INTER_AREA)
    img = cv2.GaussianBlur(out, (0, 0), blur).astype(np.float32)
    shake = np.zeros((7, 7), np.float32)
    cv2.line(shake, (3 - int(blur), 3), (3 + int(blur), 3 + rng.choice([-1, 0, 1])), 1)
    img = cv2.filter2D(img, -1, shake / shake.sum())
    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
    img *= (1.5 * light * (1.06 - .3 * ((xx / W - .5) ** 2 + (yy / H - .5) ** 2) - .15 * (xx / W)))[..., None]
    if glare:
        gx, gy = rng.uniform(.2, .8) * W, rng.uniform(.3, .7) * H
        img += (glare * 150 * np.exp(-(((xx - gx) / (.16 * W)) ** 2 + ((yy - gy) / (.10 * H)) ** 2)))[..., None]
    img *= np.array([rng.uniform(.92, 1.08), 1, rng.uniform(.92, 1.08)], np.float32)
    grain = np.random.default_rng(rng.randint(0, 9999)).normal(0, noise, (H // 2, W // 2, 3)).astype(np.float32)
    img += cv2.resize(grain, (W, H), interpolation=cv2.INTER_LINEAR)
    img = cv2.addWeighted(img, 1.6, cv2.GaussianBlur(img, (0, 0), 1.6), -.6, 0)
    return np.clip(img, 0, 255).astype(np.uint8)


def save(task):
    screen, stem, shot = task
    cv2.setNumThreads(1)
    cv2.imwrite(os.path.join(OUT, f"{stem}-{shot}.jpg"), spoil(shoot(screen, random.Random(stem + shot), *SHOTS[shot]), shot), [cv2.IMWRITE_JPEG_QUALITY, 62 if shot == "zalo" else 88])


def main():
    os.makedirs(OUT, exist_ok=True)
    subs, jobs, truths, index = make.catalog(), [], {}, []
    kinds = {"timetable": timetable, "exam": make.exam, "transcript": make.transcript}
    for seed in range(SEEDS):
        for kind, fn in kinds.items():
            if kind != "timetable" and seed >= max(1, SEEDS // 2):
                continue
            rng = random.Random(f"cam{seed}{kind}")
            html, truth = fn(rng, rng.sample(subs, rng.randint(5, 9)))
            stem = f"{kind}{seed}"
            body = html.split("</style>", 1)[1]
            with open(os.path.join(OUT, stem + ".html"), "w", encoding="utf-8") as fh:
                fh.write(SHELL % (make.CSS, rng.choice([60, 90]), rng.choice([8, 20]), body))
            truths[stem] = (kind, truth)
            jobs.append([stem, rng.choice([1366, 1536])])
    subprocess.run(["node", os.path.join(HERE, "shoot.js"), OUT, json.dumps(jobs)], check=True)
    tasks = []
    for stem, width in jobs:
        kind, truth = truths[stem]
        full = cv2.imread(os.path.join(OUT, f"_{stem}-{width}.png"))
        screen = full[:int(width * 9 / 16)]
        for shot in SHOTS:
            if len(ARGS) > 1 and shot not in ARGS[1:]:
                continue
            tasks.append((screen, stem, shot))
            index.append(dict(file=f"{stem}-{shot}.jpg", kind=kind, rows=truth))
    with multiprocessing.Pool(min(4, os.cpu_count())) as pool:
        pool.map(save, tasks, 1)
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as fh:
        json.dump(index, fh, ensure_ascii=False)
    print(len(index), "ảnh trong", OUT)


if __name__ == "__main__":
    main()
