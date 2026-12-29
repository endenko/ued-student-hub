# -*- coding: utf-8 -*-
"""Quét bộ ảnh do make.py dựng và đếm số ô đúng. Thêm --auto để thử chế độ tự nhận diện, --bad để in ô sai.
--phone chấm kết quả do phone.js quét trong trình duyệt thay vì quét ở đây."""
import json
import os
import shutil
import sys
import tempfile
import time
from collections import defaultdict

sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
os.environ.setdefault("OCR_LIGHT", "1")
import app  # noqa: E402

FIELDS = {"transcript": ("tin_chi", "diem_10"), "timetable": ("thu", "tiet", "tuan", "phong"), "exam": ("gio", "iso_date", "phong")}


def scan(path, mode):
    tmp = tempfile.NamedTemporaryFile(suffix=os.path.splitext(path)[1], delete=False)
    tmp.close()
    shutil.copy(path, tmp.name)
    start = time.perf_counter()
    result = app._run_ocr_file(tmp.name, mode)
    return result, time.perf_counter() - start


def score(kind, truth, rows):
    """Trả về (ô đúng, tổng ô, ô sai). Dòng thiếu tính là sai mọi ô."""
    good, bad = 0, []
    by_code = {str(r.get("ma_hp")): r for r in rows}
    for want in truth:
        row = by_code.get(want["ma_hp"])
        good += bool(row)
        if not row:
            bad.append(f"thiếu {want['ma_hp']}")
            continue
        for f in FIELDS[kind]:
            if row.get(f) == want[f]:
                good += 1
            else:
                bad.append(f"{want['ma_hp']}.{f}: {row.get(f)} thay vì {want[f]}")
    return good, len(truth) * (1 + len(FIELDS[kind])), bad


def main():
    folder, auto = sys.argv[1], "--auto" in sys.argv
    only = [a for a in sys.argv[2:] if not a.startswith("--")]
    with open(os.path.join(folder, "index.json"), encoding="utf-8") as fh:
        index = json.load(fh)
    phone = {}
    if "--phone" in sys.argv:
        with open(os.path.join(folder, "phone.json"), encoding="utf-8") as fh:
            phone = json.load(fh)
        index = [i for i in index if i["file"] in phone]
    table, times, wrong_kind = defaultdict(lambda: [0, 0]), [], []
    for item in index:
        if only and not any(o in item["file"] for o in only):
            continue
        if phone:
            result = phone[item["file"]]
            took = result["took"]
        else:
            result, took = scan(os.path.join(folder, item["file"]), "auto" if auto else item["kind"])
        times.append(took)
        if auto and result.get("mode") != item["kind"]:
            wrong_kind.append(f"{item['file']}: {result.get('mode')}")
        good, total, bad = score(item["kind"], item["rows"], result.get("rows") or [])
        cell = table[(item["kind"], item["file"].split("-")[1].split(".")[0])]
        cell[0] += good
        cell[1] += total
        if "--bad" in sys.argv and bad:
            print(item["file"], result.get("error") or "", f"{good}/{total}", "; ".join(bad[:6]))
    for (kind, look), (good, total) in sorted(table.items()):
        print(f"{kind:11} {look:10} {good / total:6.1%}  ({good}/{total})")
    good, total = map(sum, zip(*table.values()))
    print(f"Tổng {good / total:.1%}, {sum(times) / len(times):.2f} giây một ảnh, lâu nhất {max(times):.2f}")
    if wrong_kind:
        print("Nhận sai loại:", *wrong_kind, sep="\n  ")


if __name__ == "__main__":
    main()
