# -*- coding: utf-8 -*-
"""
🌸 UED Calculate Grade — Docker-ready Flask server
====================================================
Ported from LocalOCR.py (original repo) with these changes:
  * No hardcoded Windows paths (tesseract path, Google key.json) — all env-driven
  * Database: MongoDB Atlas via PyMongo (db.py), same danh_muc_mon/hoc_phan collections (local fallback when MONGODB_URI unset)
  * Handwriting OCR: Google Cloud Vision -> Vietnamese OCR (PaddleOCR lang='vi'),
    with Tesseract (vie+eng) kept for computer-screenshot mode
  * Google Vision remains available as an OPTIONAL engine (OCR_HANDWRITING_ENGINE=google
    + GOOGLE_APPLICATION_CREDENTIALS + requirements-google.txt)

Original parsing logic (regex, fuzzy matching, grade conversion) is unchanged.
"""
import os
import time
os.environ.setdefault("MALLOC_ARENA_MAX", "2")
os.environ.setdefault("OMP_NUM_THREADS", "1")
os.environ.setdefault("RAPID_LIMIT_SIDE", "2600")

import re
from rapidfuzz import fuzz, process

from flask import Flask, Response, redirect, render_template, request, jsonify, send_from_directory
from werkzeug.utils import secure_filename

import db
import export_xlsx
import hub
import newsfeed
import ocr_queue
import regulations
import roadmap
import solver
import advising
import calendar_feed
import schedule_ocr
from ocr.tidy import tidy
import ocr_summary
from api_v2 import api_v2
from ocr import engines
from utils import no_accent_vietnamese, normalize
from flask_limiter.errors import RateLimitExceeded
from limits_config import make_limiter, per_student

app = Flask(__name__)
if os.environ.get("TRUST_PROXY") == "1":
    # Đứng sau đúng một proxy HTTPS; nếu không có dòng này mọi sinh viên dùng chung một giới hạn theo IP.
    from werkzeug.middleware.proxy_fix import ProxyFix
    app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)
app.register_blueprint(api_v2)
limiter = make_limiter(app)
# One bucket for all OCR entry points so none can dodge the cap.
ocr_limit = per_student(limiter, os.environ.get("OCR_RATE_LIMIT", "12 per minute; 60 per hour"), "ocr")
words_limit = per_student(limiter, "30 per minute; 200 per hour", "ocr-words")
hub.init_app(app, limiter)


@app.after_request
def _browser_guards(response):
    """Không cho trang khác nhúng ứng dụng vào khung, không cho trình duyệt đoán kiểu tệp."""
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    if request.path.startswith("/static/") and response.status_code == 200:
        # Trình duyệt hỏi lại mỗi lần; CDN giữ bản sao gần người dùng tới lần phát hành sau.
        response.headers["Cache-Control"] = ("public, max-age=31536000, immutable" if request.path.endswith(".woff2")
                                             else "public, max-age=0, s-maxage=86400, must-revalidate")
    return response


@app.before_request
def _json_shape():
    """Thân JSON phải là một đối tượng; dòng không phải đối tượng trong các danh sách thì bỏ qua, khỏi vỡ ở từng hàm tính."""
    if not request.path.startswith("/api/") or request.path.startswith("/api/hub/") or not request.is_json:
        return None
    data = request.get_json(silent=True)
    if data is None:
        return None
    if not isinstance(data, dict):
        return jsonify(success=False, error="Dữ liệu gửi lên không hợp lệ."), 400
    for key in ("schedule", "summary"):
        if not isinstance(data.get(key, {}), dict):
            data[key] = {}
    for part in (data, data.get("schedule") or {}):
        for key in ("courses", "classes", "exams", "items", "timetable", "weeks"):
            if key in part:
                rows = part[key] if isinstance(part[key], list) else []
                part[key] = [r for r in rows if isinstance(r, dict)] if key != "weeks" else rows
    return None


@app.before_request
def _ocr_switch():
    """OCR_ENABLED=0: máy chủ không nhận ảnh bảng điểm. Dùng khi chưa được phép lưu hay xử lý hồ sơ thật.

    OCR_ENABLED=phone: điện thoại tự đọc ảnh, máy chủ chỉ nhận chữ đã đọc để xếp thành bảng."""
    allowed = os.environ.get("OCR_ENABLED", "1")
    if request.method == "POST" and allowed in ("0", "phone") and (
            request.path.startswith("/api/ocr/") or request.path in ("/api/process_ocr", "/api/scan_detail_score")) and not (
            allowed == "phone" and request.path == "/api/ocr/words"):
        return jsonify(success=False, error="Máy chủ này đang tắt quét ảnh. Bạn nhập tay hoặc nhập tệp giúp nhé."), 503
    return None

# --- CẤU HÌNH (từ biến môi trường, không còn đường dẫn Windows cứng) ---
UPLOAD_FOLDER = os.environ.get('UPLOAD_FOLDER', '/tmp/uploads' if db.SERVERLESS else 'uploads')
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
app.config['UPLOAD_FOLDER'] = UPLOAD_FOLDER
app.config['MAX_CONTENT_LENGTH'] = 32 * 1024 * 1024  # 32MB


# ========================================================
# 👁️ LÕI THỊ GIÁC HYBRID (Tesseract + Vietnamese OCR)
# ========================================================
def _x_overlap(group_a, group_b):
    """True if two word-groups share any horizontal extent (same table columns)."""
    a1 = min(w['x'] for w in group_a)
    a2 = max(w['x'] for w in group_a)
    b1 = min(w['x'] for w in group_b)
    b2 = max(w['x'] for w in group_b)
    return not (a2 < b1 or b2 < a1)


def _x_separated(group, word, min_gap=150):
    """True if `word` sits clearly to the left/right of the group (different
    table columns) — used to merge same-row column splits without merging
    stacked rows (which share x positions)."""
    g_min = min(w['x'] for w in group)
    g_max = max(w['x'] for w in group)
    if word['x'] < g_min:
        return (g_min - word['x']) >= min_gap
    if word['x'] > g_max:
        return (word['x'] - g_max) >= min_gap
    return False


def reconstruct_lines_anchor(word_list):
    """Handwriting rows: anchor each row on its left-most text (subject name) and
    attach every other token (credits / grade columns) to the anchor with the
    nearest skew-corrected Y. Robust to tilted photos where the right columns
    drift up/down relative to the names."""
    if not word_list:
        return []
    xs = sorted(w['x'] for w in word_list)
    x_min, x_max = xs[0], xs[-1]
    split = x_min + 0.35 * (x_max - x_min)
    anchors = sorted([w for w in word_list if w['x'] <= split and re.search(r'[^\W\d_]{2,}', w['text'])],
                     key=lambda w: w['y'])
    if len(anchors) < 2:
        return None
    # estimate skew: median slope between each right token and its naive-nearest anchor
    import statistics
    slopes = []
    for w in word_list:
        if w['x'] > split:
            a = min(anchors, key=lambda a: abs(a['y'] - w['y']))
            if w['x'] - a['x'] > 50:
                slopes.append((w['y'] - a['y']) / (w['x'] - a['x']))
    slope = statistics.median(slopes) if slopes else 0.0
    if abs(slope) > 0.15:
        slope = 0.0
    rows = {id(a): [a] for a in anchors}
    for w in word_list:
        if any(w is a for a in anchors):
            continue
        a = min(anchors, key=lambda a: abs(w['y'] - (a['y'] + slope * (w['x'] - a['x']))))
        rows[id(a)].append(w)
    lines = []
    for a in anchors:
        row = sorted(rows[id(a)], key=lambda k: k['x'])
        lines.append(" ".join(item['text'] for item in row))
    return lines


def _phone_row_cut(gaps):
    """Ngưỡng tách dòng cho ảnh điện thoại: khe trong một dòng nhỏ, khe giữa hai dòng lớn."""
    import statistics
    positive = sorted(gap for gap in gaps if gap >= 0.6)
    if len(positive) < 4:
        return 14.0
    median = statistics.median(positive)
    intra = [gap for gap in positive if gap <= max(median, 3.0) * 1.8]
    typical = statistics.median(intra) if intra else median
    big = [gap for gap in positive if gap >= max(8.0, typical * 2.8)]
    if big:
        return max(typical * 2.2, min(big) * 0.72)
    return max(10.0, typical * 3.0)


def reconstruct_lines_phone(word_list):
    """Nhóm từ theo khoảng cách dọc. Không gộp cột lệch sang dòng kế bên như ảnh chụp màn hình."""
    if not word_list:
        return []
    words = sorted(word_list, key=lambda item: item['y'])
    gaps = [words[index + 1]['y'] - words[index]['y'] for index in range(len(words) - 1)]
    cut = _phone_row_cut(gaps)
    lines = []
    current = [words[0]]
    for word, gap in zip(words[1:], gaps):
        if gap > cut:
            current.sort(key=lambda item: item['x'])
            lines.append(" ".join(item['text'] for item in current))
            current = [word]
        else:
            current.append(word)
    if current:
        current.sort(key=lambda item: item['x'])
        lines.append(" ".join(item['text'] for item in current))
    return lines


def reconstruct_lines(word_list, mode):
    # Dense portal rows are closer together than the generic merge threshold.
    # Measure their spacing from the course code column before joining words.
    if mode in ('phone', 'computer') and word_list:
        import statistics
        ys = sorted(w['y'] for w in word_list if re.fullmatch(r'\d{8}', w['text']))
        groups = sum(bool(re.fullmatch(r'\d{2}-\d{4}', w['text'])) for w in word_list)
        if len(ys) >= 3 and groups >= 2:
            pitch = statistics.median(b-a for a,b in zip(ys,ys[1:]))
            if pitch > 6:
                rows = []
                for word in sorted(word_list, key=lambda w: w['y']):
                    if not rows or word['y'] - rows[-1][0]['y'] > pitch * .55:
                        rows.append([])
                    rows[-1].append(word)
                return [' '.join(w['text'] for w in sorted(row, key=lambda w: w['x'])) for row in rows]
    if mode == 'phone':
        return reconstruct_lines_phone(word_list)
    if mode == 'handwriting':
        anchored = reconstruct_lines_anchor(list(word_list))
        if anchored:
            return anchored
    """Group words into lines by Y. Handwriting OCR boxes within one row can be
    vertically offset (subject column vs grade column), so side-by-side groups
    (clearly separated X positions) within a moderate Y gap are merged back."""
    if not word_list:
        return []
    word_list.sort(key=lambda k: k['y'])
    y_tolerance = 15 if mode == 'computer' else 40
    merge_gap = y_tolerance * 3
    lines = []
    current_line = []
    current_y = -100
    last_y = -100
    for w in word_list:
        if abs(w['y'] - current_y) > y_tolerance:
            if (current_line and abs(w['y'] - last_y) <= merge_gap
                    and _x_separated(current_line, w)):
                # same visual row, side-by-side columns with vertical offset -> merge
                current_line.append(w)
                last_y = w['y']
                continue
            if current_line:
                current_line.sort(key=lambda k: k['x'])
                lines.append(" ".join([item['text'] for item in current_line]))
            current_line = [w]
            current_y = w['y']
            last_y = w['y']
        else:
            current_line.append(w)
            last_y = w['y']
    if current_line:
        current_line.sort(key=lambda k: k['x'])
        lines.append(" ".join([item['text'] for item in current_line]))
    return lines


# ========================================================
# 🛡️ TRUNG TÂM SỬA TÊN & LẤY TÍN CHỈ CỨU HỘ
# ========================================================
def quy_doi_chuan(diem_so):
    """Thang A/B/C/D/F của Thông tư 08/2021 Điều 9 và QĐ 1473 Điều 20. Không có A+/B+."""
    try:
        clean = re.sub(r"[^\d,\.]", "", str(diem_so))
        d = float(clean.replace(',', '.'))
        letter, _pts = regulations.letter_from_score10(d)
        return letter
    except Exception:
        return 'F'


_ABBR = {
    'vn': 'viet nam', 'hcm': 'ho chi minh', 'ml': 'mac lenin', 'cnxh': 'chu nghia xa hoi',
    'gd': 'giao duc', 'gdtc': 'giao duc the chat', 'gdqp': 'giao duc quoc phong', 'pp': 'phuong phap',
    'ppdh': 'phuong phap day hoc', 'nckh': 'nghien cuu khoa hoc', 'csdl': 'co so du lieu',
    'ctdl': 'cau truc du lieu', 'cntt': 'cong nghe thong tin', 'th': 'tieu hoc', 'mn': 'mam non',
    'tv': 'tieng viet', 'ta': 'tieng anh', 'dc': 'dai cuong', 'ktdg': 'kiem tra danh gia',
}


def expand_abbr(q):
    return ' '.join(_ABBR.get(t, t) for t in q.split())


def auto_correct_universal(raw_name, mode, code=None, credit=None):
    """Fuzzy-match an OCR'd subject name against the all-faculty UED database.

    1. 8-digit UED course code found in the line -> exact lookup (100%).
    2. Diacritic-insensitive normalisation (utils.normalize).
    3. rapidfuzz: combined score = max(token_set_ratio, WRatio, ratio) with a
       length-penalty so short noise does not match long names.
    Returns (ten_mon, "NN%", tin_chi).
    """
    try:
        if code:
            hit = db.by_code(code)
            if hit:
                return hit['ten_mon'], "100%", hit['tin_chi']
        q = expand_abbr(normalize(raw_name))
        q = re.sub(r'^\d+\s+', '', q)
        subjects = db.all_subjects()
        if not q or not subjects:
            return raw_name, "0%", 3
        choices = [s['norm'] for s in subjects]
        idxs = []
        for scorer in (fuzz.WRatio, fuzz.ratio, fuzz.token_sort_ratio):
            idxs += [i for _, _, i in process.extract(q, choices, scorer=scorer, limit=15)]
        best, best_score = None, -1.0
        for idx in dict.fromkeys(idxs):
            n = choices[idx]
            sc = 0.6 * fuzz.ratio(q, n) + 0.4 * max(fuzz.partial_ratio(q, n), fuzz.token_set_ratio(q, n))
            # exact numeric suffix matters ("Giải tích 1" vs "Giải tích 2")
            dq, dn = re.findall(r'\d+', q), re.findall(r'\d+', n)
            if dq and dn and dq[-1] != dn[-1]:
                sc -= 15
            elif dq and dn and dq[-1] == dn[-1] and set(q.split()) <= set(n.split()):
                # "giai tich 1" should beat "giai tich so" when the DB name contains those tokens.
                sc += 22
            elif bool(dq) != bool(dn):
                sc -= 6
            if credit is not None and subjects[idx]['tin_chi'] == credit:
                sc += 4  # OCR'd credit agrees with the DB -> tie-breaker
            if sc > best_score:
                best, best_score = subjects[idx], sc
        pct = f"{int(round(min(max(best_score, 0), 100)))}%"
        threshold = 75 if mode == 'computer' else 65
        if best_score >= threshold:
            return best['ten_mon'], pct, best['tin_chi']
        return raw_name, pct, best['tin_chi'] if best_score >= 45 else 3
    except Exception as e:
        print("Lỗi matching:", e)
        return raw_name, "0%", 3


# ========================================================
# 💻 PARSER MÁY TÍNH + DÒNG HỌC KỲ TRÊN PORTAL
# ========================================================
_SKIP_FOLDED = (
    "trung binh", "tich luy", "ren luyen", "tong so", "so tin chi",
    "diem hp", "ten hoc phan", "phuc khao", "chi tiet", "dvht",
)


def _fold_line(line):
    return no_accent_vietnamese(line).lower()


def extract_term(lines):
    """Đọc 'Học kỳ: 2 - Năm học: 2024 - 2025'. Thiếu kỳ hoặc thiếu năm thì không đoán."""
    folded = _fold_line("\n".join(lines or []))
    # Normalize Latin Extended characters (e.g. Näm -> nam, boc -> hoc) while keeping hyphens
    raw_lines = [ocr_summary._fold_keep_punct(ln) for ln in (lines or [])]
    raw_joined = "\n".join(raw_lines)
    hk = re.search(r"h\w{0,3}c\s*k[yi]\w*\s*[:\-]?\s*(he(?!\s*(?:4|10)\b)|\d)", folded)
    if not hk:
        hk = re.search(r"h\w{0,3}c\s*k[yi]\w*\s*[:\-]?\s*(he(?!\s*(?:4|10)\b)|\d)", raw_joined)
    nam = re.search(r"n\w{0,3}m\s*[hb]\w{0,3}c\s*[:\-]?\s*(20\d{2})\s*[-–]\s*(20\d{2})", raw_joined)
    if not nam:
        nam = re.search(r"n\w{0,3}m\s*h\w{0,3}c\s*[:\-]?\s*(20\d{2})\s*-\s*(20\d{2})", folded)
    if hk and not nam:
        # Strict fallback only when semester header line explicitly contains a valid YYYY - YYYY range
        for rln in raw_lines[:4]:
            if re.search(r"h\w{0,3}c\s*k[yi]\w*", rln):
                nam = re.search(r"\b(20\d{2})\s*[-–]\s*(20\d{2})\b", rln)
                if nam:
                    break
    if not hk or not nam:
        return None
    ky = hk.group(1)
    if ky == "he":
        hoc_ky = "he"
    elif ky in ("1", "2"):
        hoc_ky = ky
    else:
        return None
    y1, y2 = int(nam.group(1)), int(nam.group(2))
    if y2 != y1 + 1:
        return None
    return {"hoc_ky": hoc_ky, "nam_hoc": f"{y1}-{y2}"}


def term_label(term):
    if not term:
        return "Không xác định được kỳ/năm"
    ky = {"1": "1", "2": "2", "he": "hè"}.get(term.get("hoc_ky"), term.get("hoc_ky"))
    return f"Học kỳ {ky} · {term.get('nam_hoc')}"


def _grades_from_tail(tail):
    """Điểm ở đuôi dòng portal: hệ 10 lần 1 [lần 2] rồi hệ 4 lần 1 [lần 2].

    Có lần 2 thì lấy lần 2 (học lại). Không có điểm thập phân và không có chữ
    thì là môn đang học, không gán F.
    """
    decimals = []
    for raw in re.findall(r"\d+[\.,]\d+", tail or ""):
        val = float(raw.replace(",", "."))
        if 0 <= val <= 10:
            decimals.append(val)
    letters = [(m.group(1) + (m.group(2) or "")).upper()
               for m in re.finditer(r"(?<![A-Z])([A-DF])(\+)?(?![A-Z])", tail or "", re.I)]
    lan, conflict = 1, False
    if len(decimals) >= 2:
        score, lan = decimals[1], 2
    elif len(decimals) == 1:
        score = decimals[0]
    else:
        score = None
    if len(decimals) == 1 and len(letters) >= 2:
        # Một điểm số mà hai chữ: chữ thừa thường là biểu tượng ở cột cuối đọc nhầm.
        derived = quy_doi_chuan(score)
        lan = 1 if letters[0][0] == derived[0] or letters[1][0] != derived[0] else 2
        letters = [letters[lan - 1]]
    if len(letters) >= 2:
        letter, lan = letters[-1], 2
        if score is not None and quy_doi_chuan(score)[0] != letter[0]:
            letter = quy_doi_chuan(score)
    elif len(letters) == 1:
        letter = letters[0]
        if score is not None:
            derived = quy_doi_chuan(score)
            conflict = derived[0] != letter[0]  # điểm số và điểm chữ không khớp: một trong hai bị đọc sai
            if conflict or len(derived) > len(letter):
                letter = derived
    elif score is not None:
        letter = quy_doi_chuan(score)
    else:
        letter = None
    return {
        "diem_10": score,
        "diem_he_4": letter,
        "lan": lan if letter or score is not None else 1,
        "in_progress": letter is None and score is None,
        "conflict": conflict,
    }


def _skip_ocr_line(line):
    folded = _fold_line(line)
    if any(bit in folded for bit in _SKIP_FOLDED):
        return True
    if (re.search(r"h\w{0,3}c\s*k[yi]", folded) and re.search(r"20\d{2}\s*-\s*20\d{2}", folded)
            and not re.search(r"\b\d{8}\b", line)):
        return True
    return False


def _clean_raw_name(raw_name):
    raw_name = re.sub(r'^\d+\s+\d{5,10}\s+', '', raw_name)
    raw_name = re.sub(r'^\d{5,10}\s+', '', raw_name)
    raw_name = re.sub(r'^\d+\s+', '', raw_name).strip()
    return raw_name


def _row_from_parts(raw_name, tin_chi, grades, line):
    raw_name = _clean_raw_name(raw_name)
    folded = _fold_line(raw_name)
    if any(bit in folded for bit in ("trung binh", "tich luy", "ren luyen", "tong so")):
        return None
    if len(raw_name) < 2:
        return None
    code_m = re.search(r'\b(\d{8})\b', line)
    credit = int(tin_chi) if str(tin_chi).isdigit() else None
    code, agrees = (code_m.group(1) if code_m else None), True
    if code:
        code, _hit, agrees = db.match_course(code, raw_name)
    ten_mon, pct, db_credit = auto_correct_universal(raw_name, 'computer', code if agrees else None, credit=credit)
    if (code and not agrees) or grades.get("conflict"):
        pct = "50%"
    if len(ten_mon) < 2:
        return None
    return {
        "raw_name": raw_name,
        "ten_mon": ten_mon,
        "percentage": pct,
        "tin_chi": credit if credit is not None else (db_credit or 3),
        "diem_he_4": grades["diem_he_4"],
        "diem_10": grades["diem_10"],
        "lan": grades["lan"],
        "in_progress": grades["in_progress"],
        "ma_hp": code,
    }


def parse_computer(lines):
    results = []
    pat_A = re.compile(r"(.+?)\s+(\d{2}[-.\s]\d{4})\s*(\d)\b(?![.,]\d)")
    pat_no_credit = re.compile(r"(\d{8}\s+.+?)\s+(\d{2}[-.\s]\d{4})(?!\d)")
    pat_B = re.compile(r"(.+?)\s+(\d)\s+(\d+[\.,]\d+)")
    pat_score = re.compile(r"^(.+?)\s+([1-9])\s+(\d+[\.,]\d+)\s*([A-DF]\+?)?\s*$", re.I)
    pat_letter = re.compile(r"^(.+?)\s+([1-9])\s+([A-DF]\+?|F)\s*$", re.I)

    for line in lines:
        line = line.strip()
        if not line or _skip_ocr_line(line):
            continue
        match = pat_A.search(line)
        mode = "A"
        if not match:
            mode = "B"
            match = pat_B.search(line)
        if match:
            raw_name = match.group(1).strip()
            tin_chi = match.group(3) if mode == "A" else match.group(2)
            tail = line[match.end():]
            if mode == "B":
                tail = f"{match.group(3)} {tail}"
            row = _row_from_parts(raw_name, tin_chi, _grades_from_tail(tail), line)
            if row:
                results.append(row)
            continue
        blank = pat_no_credit.search(line)
        if blank:
            # Chữ số tín chỉ đứng một mình hay bị rơi: lấy theo danh mục và để người dùng kiểm tra.
            row = _row_from_parts(blank.group(1).strip(), "", _grades_from_tail(line[blank.end():]), line)
            if row:
                row["percentage"] = "50%"
                results.append(row)
            continue
        # Dòng ngắn kiểu "Giải tích 1  3  A" hoặc "Toán  3  8.5  A" — chỉ khi không phải dòng portal.
        simple = pat_score.match(line) or pat_letter.match(line)
        if not simple or re.search(r"\b\d{8}\b", line) or re.search(r"\d{2}-\d{4}", line):
            continue
        if simple.re is pat_score:
            tail = simple.group(3) + " " + (simple.group(4) or "")
        else:
            tail = simple.group(3)
        row = _row_from_parts(simple.group(1), simple.group(2), _grades_from_tail(tail), line)
        if row:
            results.append(row)
    return results


# ========================================================
# ✍️ PARSER VIẾT TAY (CHỐNG LƯỜI V38)
# ========================================================
def _split_handwriting_line(line):
    """Token-based split: <name> [credit] <score10> [letter...].
    The score is the LAST decimal token (7.5 / 7,5); if the decimal point was
    lost by OCR ("95"), a 2-digit 11..99 token is read as 9.5. Names may end
    in digits ("Giải tích 1", "Tiếng Anh B1.1") so we anchor from the score."""
    toks = line.split()
    score_i = None
    for i in range(len(toks) - 1, 0, -1):
        if re.fullmatch(r"\d{1,2}[\.,]\d{1,2}", toks[i]) and float(toks[i].replace(',', '.')) <= 10:
            score_i = i
            break
    fixed = None
    if score_i is None:
        for i in range(len(toks) - 1, 0, -1):
            t = toks[i]
            if re.fullmatch(r"\d{2}", t) and 11 <= int(t) <= 99:
                score_i, fixed = i, f"{t[0]}.{t[1]}"
                break
            if re.fullmatch(r"\d{1,2}", t) and int(t) <= 10 and i >= 2:
                score_i = i
                break
    if score_i is None:
        return None
    credit = None
    name_end = score_i
    if score_i >= 2 and re.fullmatch(r"[1-9]", toks[score_i - 1]):
        credit = toks[score_i - 1]
        name_end = score_i - 1
    name = " ".join(toks[:name_end]).strip()
    if not re.search(r"[^\W\d_]{2,}", name):
        return None
    return name, credit, fixed or toks[score_i], " ".join(toks[score_i + 1:])


def parse_handwriting(lines):
    results = []

    pat_score = re.compile(r"^(.+?)\s+([1-9])\s+(\d+[\.,]\d+)\s*([A-DF]\+?)?\s*$", re.I)
    pat_letter = re.compile(r"^(.+?)\s+([1-9])\s+([A-DF]\+?|F)\s*$", re.I)

    for line in lines:
        line = line.strip()
        simple = pat_letter.match(line)
        if simple and not re.search(r"\d+[\.,]\d+", line):
            raw_name, tin_chi, letter = simple.group(1), simple.group(2), simple.group(3).upper()
            ten_mon, pct, db_credit = auto_correct_universal(raw_name, 'handwriting', credit=int(tin_chi))
            results.append({
                "raw_name": raw_name.strip(),
                "ten_mon": ten_mon,
                "percentage": pct,
                "tin_chi": int(tin_chi) if tin_chi else db_credit,
                "diem_he_4": letter,
                "diem_10": None,
                "lan": 1,
                "in_progress": False,
            })
            continue
        scored = pat_score.match(line)
        if scored:
            line = f"{scored.group(1)} {scored.group(3)} {scored.group(4) or ''}".strip()
            # giữ tín chỉ bằng cách nhét lại sau khi tách theo điểm
            credit_hint = scored.group(2)
        else:
            credit_hint = None
        parts = _split_handwriting_line(line)
        if parts:
            raw_name_ocr, tin_chi_ocr, diem_10_str, phan_duoi = parts

            diem_chu_ocr = None
            match_chu = re.search(r"([A-DF])\s*([\+\-tTyY\*%\d]?)", phan_duoi, re.IGNORECASE)
            if match_chu:
                chu_cai = match_chu.group(1).upper()
                dau_kem_theo = match_chu.group(2).upper()
                # 't/y/*' AND digits are almost always a misread '+' in handwriting (e.g. C4 = C+)
                if dau_kem_theo in ['T', 'Y', '*', '%'] or dau_kem_theo.isdigit():
                    dau_kem_theo = '+'
                diem_chu_ocr = chu_cai + dau_kem_theo

            ten_mon_chuan, similarity_pct, db_credit = auto_correct_universal(
                raw_name_ocr, 'handwriting', credit=int(tin_chi_ocr) if tin_chi_ocr else None)

            final_tin_chi = int(credit_hint) if credit_hint else (int(tin_chi_ocr) if tin_chi_ocr is not None else db_credit)

            try:
                diem_10 = float(diem_10_str.replace(',', '.'))
            except Exception:
                diem_10 = -1.0
            decimal_seen = bool(re.search(r'[\.,]', diem_10_str or '')) and diem_10_str in line
            if diem_chu_ocr and not decimal_seen:
                # decimal point was lost/reconstructed -> the written letter is more reliable
                final_diem_he_4 = diem_chu_ocr
            elif 0.0 <= diem_10 <= 10.0 and decimal_seen:
                # the 10-point score is the source of truth; handwritten letters
                # (B+ vs B4 vs B%) are the most error-prone part of OCR
                final_diem_he_4 = quy_doi_chuan(diem_10)
            elif diem_chu_ocr:
                final_diem_he_4 = diem_chu_ocr
            else:
                final_diem_he_4 = quy_doi_chuan(max(diem_10, 0.0))

            if len(ten_mon_chuan) < 2:
                continue

            results.append({
                "raw_name": raw_name_ocr,
                "ten_mon": ten_mon_chuan,
                "percentage": similarity_pct,
                "tin_chi": final_tin_chi,
                "diem_he_4": final_diem_he_4,
                "diem_10": diem_10 if 0 <= diem_10 <= 10 else None,
                "lan": 1,
                "in_progress": False,
            })
    return results


# ========================================================
# 🚀 API ENDPOINTS
# ========================================================
# Chrome từ 137 cho trang này dùng nhiều nhân khi đọc ảnh, nhanh hơn gần ba lần. Trình duyệt khác bỏ qua dòng này.
# Không dùng COEP vì nó chặn khung bản đồ OpenStreetMap.
ISOLATED = {"Document-Isolation-Policy": "isolate-and-credentialless"}


@app.route('/')
def home():
    page = Response(render_template('index.html'))
    page.headers.update(ISOLATED)
    return page


@app.route('/health')
def health():
    try:
        # Trên Vercel và Lambda không có hàng đợi: ảnh đọc ở máy sinh viên hoặc đọc ngay trong yêu cầu.
        if not db.SERVERLESS:
            ocr_queue.queue.ensure()
        worker_alive = None if db.SERVERLESS else ocr_queue.queue.worker_alive()
    except Exception:
        app.logger.exception("OCR queue health check failed")
        worker_alive = False
    if worker_alive is False:
        app.logger.error("OCR queue consumer is not alive in pid %s", os.getpid())
    return jsonify({
        "success": True,
        "status": "ok",
        "ocr": engines.engine_status(),
        "database": db.db_status(),
        "queue_worker": worker_alive,
        "queue_pid": os.getpid(),
    })


@app.route('/api/stats')
def api_stats():
    return jsonify(db.stats())


@app.route('/healthz')
def healthz():
    """Kiểm tra nhẹ cho bộ cân bằng tải: tiến trình sống và MongoDB trả lời."""
    try:
        db.ping()
    except Exception:
        app.logger.exception("MongoDB ping failed")
        return jsonify(ok=False), 503
    return jsonify(ok=True)


@app.post('/api/personal/backup')
@limiter.limit("12 per minute")
def personal_backup():
    """Single-owner snapshots. No public enrolment or student-ID authentication."""
    import hmac
    import json
    from datetime import datetime, timezone
    expected = os.environ.get("UED_OWNER_TOKEN", "")
    if len(expected) < 32:
        return jsonify(error="Chưa bật sao lưu cá nhân trên máy chủ."), 503
    auth = request.headers.get("Authorization", "")
    if not hmac.compare_digest(auth.encode(), ("Bearer " + expected).encode()):
        return jsonify(error="Khóa cá nhân không hợp lệ."), 403
    if db.db_status()["backend"] != "mongodb_atlas":
        return jsonify(error="Chưa kết nối Atlas."), 503
    data = request.get_json(silent=True)
    if not isinstance(data, dict):
        return jsonify(error="Yêu cầu không hợp lệ."), 400
    collection = db.get_collection("personal_snapshots")
    if data.get("action") == "save":
        snapshot = data.get("snapshot")
        if not isinstance(snapshot, dict) or snapshot.get("app") != "UED Calculate" or not isinstance(snapshot.get("stores"), dict):
            return jsonify(error="Bản sao không hợp lệ."), 400
        encoded = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
        if len(encoded.encode()) > 3 * 1024**2:
            return jsonify(error="Bản sao quá 3 MB. Hãy dùng Xuất JSON."), 413
        item = {"savedAt": datetime.now(timezone.utc).isoformat(), "body": encoded}
        collection.update_one({"_id": "owner"},
            {"$push": {"history": {"$each": [item], "$slice": -2}}},
            upsert=True)
        response = jsonify(savedAt=item["savedAt"])
    elif data.get("action") == "download":
        history = (collection.find_one({"_id": "owner"}) or {}).get("history", [])
        index = 2 if data.get("previous") is True else 1
        if len(history) < index:
            return jsonify(error="Chưa có bản sao này."), 404
        response = Response(history[-index]["body"], mimetype="application/json")
    else:
        return jsonify(error="Thao tác không hợp lệ."), 400
    response.headers["Cache-Control"] = "private, no-store"
    return response


@app.route('/api/programs')
def api_programs():
    return jsonify(roadmap.list_programs())


@app.route('/api/roadmap', methods=['POST'])
def api_roadmap():
    data = request.get_json(silent=True) or {}
    return jsonify(roadmap.build_roadmap(data.get('nganh') or '', data.get('courses') or []))


@app.route('/api/gpa_series', methods=['POST'])
def api_gpa_series():
    data = request.get_json(silent=True) or {}
    try:
        out = regulations.summarize({
            "courses": data.get("courses") or [],
            "program_credits": data.get("program_credits") or 130,
            "rule": data.get("rule") or "qd1586",
            "cohort": data.get("cohort"),
        })
    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400
    return jsonify({"success": True, "semesters": out["semesters"], "cumulative": out["cumulative"]})


@app.route('/api/export.xlsx', methods=['POST'])
def api_export_xlsx():
    data = request.get_json(silent=True) or {}
    body = export_xlsx.build_xlsx(export_xlsx.grade_sheets(data))
    return Response(
        body,
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        headers={'Content-Disposition': 'attachment; filename="bang-diem-ued.xlsx"'},
    )


@app.route('/sw.js')
def service_worker():
    resp = send_from_directory(app.static_folder, 'sw.js')
    resp.headers['Content-Type'] = 'application/javascript; charset=utf-8'
    resp.headers['Service-Worker-Allowed'] = '/'
    resp.headers['Cache-Control'] = 'no-cache'
    return resp


@app.route('/chia-se', methods=['GET', 'POST'])
def shared_text():
    # Máy đã cài app thì service worker nhận chữ được chia sẻ và không gửi lên đây. Máy chủ không đọc nội dung.
    return redirect('/#quick', code=303)


@app.route('/manifest.webmanifest')
def web_manifest():
    resp = send_from_directory(app.static_folder, 'manifest.webmanifest')
    resp.headers['Content-Type'] = 'application/manifest+json; charset=utf-8'
    return resp


@app.route('/offline.html')
def offline_page():
    return send_from_directory(app.static_folder, 'offline.html')


@app.route('/api/lookup')
@per_student(limiter, "40 per minute", "lookup")
def api_lookup():
    query = request.args.get('q', '')
    try:
        limit = int(request.args.get('limit') or 12)
    except ValueError:
        limit = 12
    payload = db.lookup_courses(query, limit=limit)
    response = jsonify(payload)
    response.headers['Cache-Control'] = 'public, max-age=120'
    return response


@app.route('/api/advise', methods=['POST'])
def api_advise():
    data = request.get_json(silent=True) or {}
    courses = data.get('courses') or []
    program = data.get('program_credits') or 130
    try:
        return jsonify({
            "success": True,
            "retake": advising.retake_suggestions(courses, target=data.get('target') or 'A', top_n=int(data.get('top_n') or 5)),
            "scholarship": advising.scholarship_report(courses, drl=data.get('drl'), discipline=bool(data.get('discipline')), program_credits=program),
            "warning": advising.warning_report(courses, program_credits=program, rule=data.get('rule') or 'qd1586'),
        })
    except ValueError as exc:
        return jsonify({"success": False, "error": str(exc)}), 400


@app.route('/api/calendar/feed', methods=['POST'])
def calendar_feed_create():
    data = request.get_json(silent=True) or {}
    token = calendar_feed.save_feed(data.get("schedule") or {}, data.get("previous") or "")
    base = request.host_url.rstrip("/")
    return jsonify({
        "success": True,
        "token": token,
        "https": f"{base}/cal/{token}.ics",
        "webcal": f"webcal://{request.host}/cal/{token}.ics",
    })


@app.route('/api/calendar/feed/revoke', methods=['POST'])
def calendar_feed_revoke():
    calendar_feed.revoke_feed((request.get_json(silent=True) or {}).get("token") or "")
    return jsonify({"success": True})


@app.route('/cal/<token>.ics')
def calendar_ics(token):
    schedule = calendar_feed.load_feed(token)
    if schedule is None:
        return Response("Không thấy lịch này.", status=404, mimetype="text/plain")
    return Response(calendar_feed.build_ics(schedule), mimetype="text/calendar; charset=utf-8")


@app.route('/api/calendar/google/status')
def google_calendar_status():
    return jsonify({"enabled": calendar_feed.oauth_enabled()})


@app.route('/api/calendar/google/start')
def google_calendar_start():
    if not calendar_feed.oauth_enabled():
        return jsonify({"success": False, "error": "Chưa cấu hình Google OAuth"}), 404
    import secrets
    state = secrets.token_urlsafe(16)
    sid = request.cookies.get("ued_gcal") or secrets.token_urlsafe(18)
    redirect_uri = request.host_url.rstrip("/") + "/api/calendar/google/callback"
    response = app.redirect(calendar_feed.auth_url(redirect_uri, state))
    response.set_cookie("ued_gcal", sid, httponly=True, samesite="Lax", max_age=180 * 24 * 3600)
    response.set_cookie("ued_gcal_state", state, httponly=True, samesite="Lax", max_age=600)
    return response


@app.route('/api/calendar/google/callback')
def google_calendar_callback():
    if not calendar_feed.oauth_enabled():
        return jsonify({"success": False, "error": "Chưa cấu hình Google OAuth"}), 404
    if request.args.get("state") != request.cookies.get("ued_gcal_state"):
        return Response("Phiên OAuth không khớp.", status=400)
    import secrets
    redirect_uri = request.host_url.rstrip("/") + "/api/calendar/google/callback"
    token = calendar_feed.exchange_code(request.args.get("code") or "", redirect_uri)
    sid = request.cookies.get("ued_gcal") or secrets.token_urlsafe(18)
    calendar_feed.save_google(sid, token.get("refresh_token") or "")
    response = app.redirect("/#lich")
    response.set_cookie("ued_gcal", sid, httponly=True, samesite="Lax", max_age=180 * 24 * 3600)
    return response


@app.route('/api/calendar/google/sync', methods=['POST'])
def google_calendar_sync():
    if not calendar_feed.oauth_enabled():
        return jsonify({"success": False, "error": "Chưa cấu hình Google OAuth"}), 404
    data = request.get_json(silent=True) or {}
    try:
        count = calendar_feed.sync_events(request.cookies.get("ued_gcal") or "", data.get("schedule") or {})
    except PermissionError as exc:
        return jsonify({"success": False, "error": str(exc), "auth": "/api/calendar/google/start"}), 401
    except Exception as exc:
        return jsonify({"success": False, "error": str(exc)}), 502
    return jsonify({"success": True, "events": count})


@app.route('/api/faculties')
def api_faculties():
    return jsonify([f['khoa'] for f in db.stats()['faculties']])


@app.route('/api/match', methods=['GET'])
def api_match():
    """Debug/demo: fuzzy-match a free-text subject name."""
    q = request.args.get('q', '')
    mode = request.args.get('mode', 'handwriting')
    name, pct, tc = auto_correct_universal(q, mode)
    return jsonify({"query": q, "ten_mon": name, "percentage": pct, "tin_chi": tc})


@app.route('/api/search_subject', methods=['GET'])
def search_subject():
    query = request.args.get('q', '')
    if not query:
        return jsonify([])
    return jsonify(db.search_subjects(query, khoa=request.args.get('khoa') or None))


OCR_FAILED = "Máy chủ chưa đọc được ảnh này. Hãy thử ảnh rõ hơn, hoặc cắt sát bảng rồi quét lại."


def _forget(*paths):
    """Ảnh của sinh viên chỉ nằm trên máy chủ trong lúc đọc."""
    for path in paths:
        try:
            if path:
                os.remove(path)
        except OSError:
            pass


def _upright(words):
    """Ảnh đúng chiều thì đọc ra được ít nhất hai mã môn hoặc vài từ của tiêu đề bảng."""
    text = normalize(" ".join(w["text"] for w in words))
    return len(re.findall(r"\b\d{8}\b", text)) >= 2 or sum(k in text for k in ("hoc phan", "hoc ky", "nam hoc", "ma hp", "diem", "trang chu")) >= 2


OCR_MODES = {"examination": "exam", "grade-summary": "grade_summary", "components": "grade_summary", "transcript": "computer"}


def _ocr_mode(mode):
    mode = (mode or "computer").strip().lower()
    return OCR_MODES.get(mode, mode)


def _attach_detection(payload, expected_key, detection, auto_detected=False):
    det_mode = detection.get("detected_mode") or expected_key
    det_conf = int(detection.get("confidence") or 0)
    payload["detectedMode"] = det_mode
    payload["detectionConfidence"] = det_conf
    payload["detectionReason"] = detection.get("reason") or ""
    payload["autoDetected"] = auto_detected
    if not auto_detected and det_mode != expected_key and det_conf >= 72:
        payload["modeMismatch"] = True
    return payload


def _build_schedule_payload(target_mode, words, grid, engine, detection, auto_detected=False):
    parsed = schedule_ocr.parse_portal_grid(grid, words, target_mode) or (schedule_ocr.parse_exam(words) if target_mode == "exam" else schedule_ocr.parse_timetable(words))
    if parsed.get("faculty_courses"):
        parsed["faculty_courses"] = schedule_ocr.attach_catalog(parsed["faculty_courses"])
    parsed["rows"] = schedule_ocr.attach_catalog(parsed.get("rows") or [])
    payload = {
        "success": True,
        "mode": target_mode,
        "jobType": "examination" if target_mode == "exam" else "timetable",
        "rows": parsed["rows"],
        "meta": {k: v for k, v in parsed.items() if k not in ("rows", "warnings")},
        "warnings": parsed.get("warnings") or [],
        "needs_confirmation": True,
        "engine": engine,
        "data": [],
    }
    return _attach_detection(payload, target_mode, detection, auto_detected)


def _build_summary_payload(target_mode, words, lines, engine, detection, auto_detected=False):
    parsed = ocr_summary.parse_cpa_summary(words, lines) if target_mode == "cpa" else ocr_summary.parse_component_scores(words, lines)
    payload = {
        "success": True,
        "mode": target_mode,
        "jobType": target_mode,
        "kind": parsed.get("kind"),
        "fields": parsed.get("fields"),
        "summary": parsed.get("summary"),
        "rows": parsed.get("rows") or [],
        "term": parsed.get("term"),
        "confidence": parsed.get("confidence", 0),
        "needs_confirmation": True,
        "warnings": parsed.get("warnings") or [],
        "engine": engine,
        "data": [],
    }
    return _attach_detection(payload, target_mode, detection, auto_detected)


def _build_transcript_payload(words, lines, engine, detection, auto_detected=False):
    extracted_data = parse_computer(lines)
    seen_codes = {w["text"] for w in words if re.fullmatch(r"\d{8}", w["text"])}
    if not seen_codes and not any(re.fullmatch(r"\d{2}-\d{4}", w["text"]) for w in words):
        # Không có mã môn hay nhóm lớp: bảng tự gõ hoặc viết tay, mỗi dòng bám theo tên môn.
        by_name = parse_handwriting(reconstruct_lines(list(words), "handwriting"))
        if sum(r["diem_10"] is not None for r in by_name) >= sum(r["diem_10"] is not None for r in extracted_data):
            extracted_data = by_name or extracted_data
    term = extract_term(lines)
    extracted_data = ocr_summary.annotate_transcript_rows(extracted_data, words)
    for row in extracted_data:
        row["hoc_ky"] = term["hoc_ky"] if term else None
        row["nam_hoc"] = term["nam_hoc"] if term else None
        row["term_unknown"] = term is None
    payload = {
        "success": True,
        "mode": "transcript",
        "jobType": "transcript",
        "data": extracted_data,
        "rows": extracted_data,
        "engine": engine,
        "term": term,
        "term_label": term_label(term),
        "needs_confirmation": True,
        "warnings": (["Không xác định được học kỳ/năm học trên ảnh; vui lòng chọn học kỳ trước khi lưu."] if term is None else []),
    }
    missing = len(seen_codes) - len({r.get("ma_hp") for r in extracted_data if r.get("ma_hp")})
    if missing > 0:
        payload["warnings"].append(f"Ảnh có {len(seen_codes)} mã học phần nhưng {missing} dòng không đọc được. Hãy so với ảnh và thêm tay dòng còn thiếu.")
    return _attach_detection(payload, "transcript", detection, auto_detected)


def _build_handwriting_payload(words, engine):
    lines = reconstruct_lines(words, 'handwriting')
    extracted_data = parse_handwriting(lines)
    term = extract_term(lines)
    extracted_data = ocr_summary.annotate_transcript_rows(extracted_data, words)
    for row in extracted_data:
        row["hoc_ky"] = term["hoc_ky"] if term else None
        row["nam_hoc"] = term["nam_hoc"] if term else None
        row["term_unknown"] = term is None
    return {
        "success": True,
        "mode": "transcript",
        "jobType": "transcript",
        "data": extracted_data,
        "rows": extracted_data,
        "engine": engine,
        "term": term,
        "term_label": term_label(term),
        "needs_confirmation": True,
        "warnings": (["Không xác định được học kỳ/năm học trên ảnh; vui lòng chọn học kỳ trước khi lưu."] if term is None else []),
    }


def _table_from_words(words, mode, measure, engine, photo=False):
    """Từ chữ đã đọc tới bảng. Dùng chung cho ảnh máy chủ đọc và ảnh điện thoại tự đọc.

    `measure(kiểu)` trả số đo của bảng QLHT (schedule_ocr.measure_portal_grid).
    """
    if mode == "handwriting":
        return _build_handwriting_payload(words, engine)
    sure = sorted(w.get("conf", 1) for w in words if len(w["text"]) > 1)
    sure = sure[len(sure) // 2] if sure else 0
    if sure and sure < (.8 if photo else .7):  # đo trên bộ ảnh thử: dưới mức này hầu như không ô nào đúng
        return {"success": False, "error": UNREADABLE, "retake": True}
    result = _build_table(tidy(words), mode, measure, engine, photo)
    if photo and mode != "cpa" and "rows" in result and not result["rows"] and not result.get("fields") and not result.get("summary"):
        return {"success": False, "error": UNREADABLE, "retake": True}
    codes = [r["ma_hp"] for r in result.get("rows") or [] if r.get("ma_hp")]
    if photo and sure < .9 and len(codes) >= 3 and sum(db.by_code(c) is None for c in codes) > .6 * len(codes):
        return {"success": False, "error": UNREADABLE, "retake": True}  # phần lớn mã không có thật: đang đọc nhầm
    if photo and sure < .88:
        result.setdefault("warnings", []).insert(0, "Ảnh hơi mờ hoặc tối nên có thể sai vài chỗ. Chụp lại gần hơn, giữ chắc tay sẽ đúng hơn.")
    return result


UNREADABLE = "Ảnh quá mờ hoặc quá tối nên chưa đọc chắc được chữ nào. Hãy bật sáng màn hình, đứng gần cho bảng đầy khung hình, giữ chắc tay rồi chụp lại."


def _build_table(words, mode, measure, engine, photo):
    lines = reconstruct_lines(words, 'phone' if photo else 'computer')
    detection = ocr_summary.detect_screenshot_type(words, lines)
    auto = mode == "auto"
    target = detection["detected_mode"] if auto else mode
    if target in ("exam", "timetable"):
        return _build_schedule_payload(target, words, measure(target), engine, detection, auto_detected=auto)
    if target in ("cpa", "grade_summary"):
        return _build_summary_payload(target, words, lines, engine, detection, auto_detected=auto)
    return _build_transcript_payload(words, lines, engine + ('+phone' if photo else ''), detection, auto_detected=auto)


def _run_ocr_file(path, mode):
    prepared = None
    try:
        import cv2
        from ocr.cells import complete
        from ocr.prepare import PhotoPrepareError, looks_like_phone_capture, prepare_exif_image, prepare_phone_image
        mode = _ocr_mode(mode)
        engine = "rapidocr-onnx" if engines.OCR_HANDWRITING_ENGINE == "rapid" or not engines._tesseract_is_available() else "tesseract"
        columns = None
        photo = mode == "phone" or (mode != "handwriting" and looks_like_phone_capture(path))
        if mode == "handwriting":
            words, engine = engines.handwriting_words(path)
        else:
            prepared = prepare_phone_image(path) if photo else prepare_exif_image(path)
            words = engines.computer_words(prepared)
            if photo and not _upright(words):  # ảnh có thể bị lộn ngược: đọc lại một lần
                other = prepare_phone_image(path, flip=True)
                again = engines.computer_words(other)
                keep = _upright(again)
                _forget(prepared if keep else other)
                prepared, words = (other, again) if keep else (prepared, words)
            if engine == "rapidocr-onnx":
                page, words, columns = complete(cv2.imread(prepared), words, engines.rapid_read)
                cv2.imwrite(prepared, page)
        return _table_from_words(words, mode, lambda kind: schedule_ocr.measure_portal_grid(cv2.imread(prepared), words, kind, columns), engine, photo)
    except PhotoPrepareError as exc:
        return {"success": False, "error": str(exc)}
    except Exception:
        app.logger.exception("OCR failed (mode %s)", mode)
        return {"success": False, "error": OCR_FAILED}
    finally:
        _forget(path, prepared)


ocr_queue.queue.set_runner(_run_ocr_file)


@app.errorhandler(RateLimitExceeded)
def _rate_limited(exc):
    if exc.limit and exc.limit.error_message:
        message = exc.limit.error_message
    elif request.path.startswith('/api/lookup'):
        message = "Bạn tra cứu môn quá nhanh. Đợi một lát rồi gõ tiếp."
    elif request.path.startswith('/api/hub'):
        message = "Bạn thao tác quá nhanh. Đợi một lát rồi thử lại nhé."
    else:
        message = "Bạn gửi ảnh hơi nhanh. Đợi khoảng một phút rồi quét tiếp nhé."
    return jsonify({"success": False, "accepted": False, "error": message}), 429


def _save_upload():
    if 'file_anh' not in request.files:
        return None, (jsonify({"success": False, "error": "Chưa chọn file"}), 400)
    file = request.files['file_anh']
    if not file:
        return None, (jsonify({"success": False, "error": "File không hợp lệ"}), 400)
    filename = secure_filename(file.filename) or "scan.jpg"
    folder = app.config['UPLOAD_FOLDER']
    for name in os.listdir(folder):  # ảnh sót lại khi máy chủ tắt giữa chừng
        old = os.path.join(folder, name)
        if re.match(r"[0-9a-f]{8}_", name) and time.time() - os.path.getmtime(old) > 3600:
            _forget(old)
    path = os.path.join(folder, f"{os.urandom(4).hex()}_{filename}")
    file.save(path)
    return path, None


@app.route('/api/ocr/jobs', methods=['POST'])
@ocr_limit
def ocr_job_submit():
    path, err = _save_upload()
    if err:
        return err
    mode = request.form.get('mode', 'computer')
    ticket = ocr_queue.queue.submit(path, mode)
    if not ticket.get("accepted", True):
        _forget(path)
        return jsonify(ticket), 429
    return jsonify(ticket)


@app.route('/api/ocr/jobs/<job_id>')
def ocr_job_status(job_id):
    info = ocr_queue.queue.status(job_id)
    if not info.get("found"):
        return jsonify(info), 404
    return jsonify(info)


WORD_LIMIT = 1500  # bảng dày nhất đo được khoảng 400 khung chữ


def _number(value, low=0.0, high=10000.0):
    if isinstance(value, bool) or not isinstance(value, (int, float)) or not low <= value <= high:
        raise ValueError("số ngoài khoảng")
    return value


def _clean_scan(data):
    """Chữ và số đo do điện thoại gửi lên. Sai dạng thì ValueError."""
    words = []
    for word in data["words"][:WORD_LIMIT]:
        text = word["text"]
        if not isinstance(text, str):
            raise ValueError("chữ sai dạng")
        words.append({"text": text[:200], "x": _number(word["x"]), "y": _number(word["y"]), "w": _number(word["w"]), "conf": _number(word["conf"], 0, 1)})
    grid = data.get("grid")
    if grid:
        cols = grid.get("cols")
        grid = {"width": _number(grid["width"], 1), "bottom": _number(grid["bottom"]), "stop": _number(grid["stop"]), "cols": None}
        if cols:
            if not 24 <= len(cols) <= 60:
                raise ValueError("số cột sai")
            grid["cols"] = [(_number(a), _number(b)) for a, b in cols]
            grid["marks"] = [[int(_number(n, 1, 60)) for n in row[:60]] for row in data["grid"]["marks"][:60]]
            grid["clear"] = data["grid"].get("clear") is True
    return words, grid


@app.route('/api/ocr/words', methods=['POST'])
@words_limit
def ocr_words():
    """Điện thoại đã tự đọc ảnh, chỉ gửi chữ và vị trí. Không lưu gì, không giữ trạng thái giữa hai lần gọi."""
    if (request.content_length or 0) > 400_000:
        return jsonify(success=False, error="Ảnh có quá nhiều chữ. Hãy cắt sát một bảng rồi quét lại."), 413
    data = request.get_json(silent=True)
    try:
        words, grid = _clean_scan(data)
    except (AttributeError, KeyError, TypeError, ValueError):
        return jsonify(success=False, error="Dữ liệu quét không đúng dạng. Hãy tải lại trang rồi quét lại."), 400
    try:
        return jsonify(_table_from_words(words, _ocr_mode(str(data.get("mode") or "auto")), lambda _kind: grid, "phone", data.get("photo") is True))
    except Exception:
        app.logger.exception("Could not build a table from phone words")
        return jsonify(success=False, error=OCR_FAILED)


# Vercel và Lambda không giữ trạng thái giữa hai lần gọi nên không dùng được hàng chờ: đọc ngay trong lần gọi đó.
NO_QUEUE = db.SERVERLESS
# Gói Vercel miễn phí có 4 giờ CPU một tháng, mỗi ảnh tốn chừng 8 giây: 30 ảnh một ngày dùng khoảng một nửa.
SERVER_SCANS = int(os.environ.get("OCR_SERVER_DAILY", "30" if NO_QUEUE else "0"))


@app.route('/api/ocr/options')
def ocr_options():
    """Máy không tự đọc được ảnh thì còn cách nào."""
    server = "off" if os.environ.get("OCR_ENABLED", "1") != "1" else "direct" if NO_QUEUE else "queue"
    return jsonify(server=server, phone=os.environ.get("OCR_ENABLED", "1") != "0")


@app.route('/api/ocr/scan', methods=['POST'])
@ocr_limit
@limiter.limit(lambda: f"{SERVER_SCANS or 100000} per day", key_func=lambda: "ocr-server-all",
               error_message="Hôm nay máy chủ đã đọc đủ số ảnh dự phòng. Bạn quét bằng máy khác, hoặc dán bảng từ QLHT giúp nhé.")
def ocr_scan_now():
    """Dự phòng cho máy yếu: đọc một ảnh ngay trong lần gọi này, có trần mỗi ngày cho cả hệ thống."""
    path, err = _save_upload()
    if err:
        return err
    return jsonify(_run_ocr_file(path, request.form.get('mode', 'computer')))


@app.route('/scan/<path:name>')
def scan_assets(name):
    """Mô hình và thư viện để điện thoại tự đọc ảnh. Trên Vercel thư mục public/ do CDN phục vụ, không qua đây."""
    resp = send_from_directory(os.path.join(app.root_path, "public", "scan"), name)
    resp.headers["Cache-Control"] = "public, max-age=31536000, immutable" if request.args.get("v") or name.endswith((".wasm", ".onnx")) else "no-cache"
    resp.headers.update(ISOLATED)
    return resp


def _dispatch_sync_ocr(mode):
    path, err = _save_upload()
    if err:
        return err
    ticket = ocr_queue.queue.submit(path, mode)
    if not ticket.get("accepted", True):
        _forget(path)
        return jsonify({"success": False, "error": ticket.get("error") or "Hàng đợi OCR đang đầy"}), 429
    info = ocr_queue.queue.wait(ticket["id"], timeout=110)
    if info.get("status") == "done":
        return jsonify(info.get("result") or {"success": False, "error": "OCR không trả kết quả"})
    if info.get("status") == "error":
        return jsonify(info.get("result") or {"success": False, "error": info.get("error") or "OCR lỗi"})
    return jsonify({"success": False, "error": "OCR quá thời gian chờ hàng đợi"}), 504


@app.route('/api/ocr/timetable', methods=['POST'])
@ocr_limit
def api_ocr_timetable():
    return _dispatch_sync_ocr('timetable')


@app.route('/api/ocr/examination', methods=['POST'])
@ocr_limit
def api_ocr_examination():
    return _dispatch_sync_ocr('examination')


@app.route('/api/ocr/auto', methods=['POST'])
@ocr_limit
def api_ocr_auto():
    return _dispatch_sync_ocr('auto')


@app.route('/api/ocr/transcript', methods=['POST'])
@ocr_limit
def api_ocr_transcript():
    src = (request.form.get('source_mode') or request.form.get('mode') or 'transcript').strip().lower()
    if src not in ('computer', 'phone', 'handwriting', 'transcript'):
        src = 'transcript'
    return _dispatch_sync_ocr(src)


@app.route('/api/ocr/cpa', methods=['POST'])
@ocr_limit
def api_ocr_cpa():
    return _dispatch_sync_ocr('cpa')


@app.route('/api/ocr/grade-summary', methods=['POST'])
@ocr_limit
def api_ocr_grade_summary():
    return _dispatch_sync_ocr('grade_summary')


@app.route('/legacy')
def legacy_home():
    return render_template('index_ban_cu.html')


@app.route('/api/process_ocr', methods=['POST'])
@ocr_limit
def process_ocr():
    """Synchronous OCR. Same queue and rate limit as /api/ocr/jobs."""
    return _dispatch_sync_ocr(request.form.get('mode', 'computer'))


@app.route('/api/scan_detail_score', methods=['POST'])
@ocr_limit
def scan_detail_score():
    path, err = _save_upload()
    if err:
        return err
    try:
        text = engines.tesseract_full_text(path)
        bp_match = re.search(r'bộ phận[^\d]*(\d+[\.,]\d+)', text, re.IGNORECASE)
        gk_match = re.search(r'giữa kỳ[^\d]*(\d+[\.,]\d+)', text, re.IGNORECASE)
        bp = float(bp_match.group(1).replace(',', '.')) if bp_match else None
        gk = float(gk_match.group(1).replace(',', '.')) if gk_match else None
        if bp is None and gk is None:
            return jsonify({"success": False, "error": "Không tìm thấy Điểm Bộ Phận hay Giữa Kỳ!"})
        return jsonify({"success": True, "bp": bp, "gk": gk})
    except Exception:
        app.logger.exception("scan_detail_score failed")
        return jsonify({"success": False, "error": OCR_FAILED})
    finally:
        _forget(path)


@app.route('/api/academics', methods=['POST'])
def api_academics():
    try:
        return jsonify(regulations.summarize(request.get_json(force=True) or {}))
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route('/api/semester_options', methods=['POST'])
def api_semester_options():
    data = request.get_json(force=True) or {}
    try:
        weights = tuple(data.get("weights") or (0.2, 0.3, 0.5))
        options = solver.semester_options(
            data.get("table2") or [],
            float(data.get("target") or 3.2),
            weights,
            limit=5,
        )
    except (TypeError, ValueError) as exc:
        return jsonify({"error": str(exc)}), 400
    return jsonify({"options": options})


@app.route('/api/components', methods=['POST'])
def api_components():
    data = request.get_json(force=True) or {}
    try:
        return jsonify(regulations.component_result(data.get("parts") or []))
    except (ValueError, KeyError, TypeError) as exc:
        return jsonify({"error": str(exc)}), 400


@app.route('/api/drl', methods=['POST'])
def api_drl():
    data = request.get_json(force=True) or {}
    try:
        return jsonify(regulations.drl_result(data.get("scores") or {}, data.get("discipline") or "none", data.get("rubric") or "tt16"))
    except ValueError as exc:
        return jsonify({"error": str(exc)}), 400


@app.route('/api/news')
def api_news():
    board = newsfeed.get_board()
    return jsonify({
        "posts": board.get("posts") or [],
        "calendar": board.get("calendar") or [],
        "source": board.get("source"),
        "facebook": board.get("facebook"),
        "cache": board.get("cache"),
        "stale": bool(board.get("stale")),
        "error": board.get("error"),
        "fetched_at": board.get("fetched_at_epoch"),
    })


db.connect_mongo()
if os.environ.get('DB_PREPARED') != '1':  # compose đã chạy seed_db.py một lần trước khi mở các tiến trình
    db.init_db()
db.ensure_catalog()
if os.environ.get('DB_PREPARED') == '1':
    db.warm_catalog()

if os.environ.get('WARMUP', '0') == '1':
    import threading
    threading.Thread(target=lambda: engines._get_rapid() if engines.OCR_HANDWRITING_ENGINE == 'rapid' else (engines._vietocr_is_available() and engines._get_hybrid()), daemon=True).start()

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    app.run(host='0.0.0.0', port=port, debug=False)
