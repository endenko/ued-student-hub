# -*- coding: utf-8 -*-
"""OCR parsers for GPA/CPA summary screenshots, component scores, and auto-detection.

IMPORTANT:
- A summary screenshot (only GPA/CPA/credits totals) NEVER fabricates course rows.
- Every field carries confidence + needs_confirmation so users confirm before saving.
"""
from __future__ import annotations

import re
import unicodedata

from utils import normalize


def _fold_keep_punct(text: str) -> str:
    """Fold Unicode (including Latin Extended marks emitted by RapidOCR like ü, ä, ō, ë)
    to plain lowercase ASCII letters while keeping digits and punctuation (.,-:+) intact.
    """
    raw = str(text or "")
    # Map common stroked/non-decomposing Latin characters produced by RapidOCR
    raw = (
        raw.replace("đ", "d").replace("Đ", "D")
        .replace("ō", "o").replace("Ō", "O")
        .replace("ø", "o").replace("Ø", "O")
        .replace("ł", "l").replace("Ł", "L")
        .replace("ı", "i")
    )
    nfd = unicodedata.normalize("NFD", raw)
    stripped = "".join(ch for ch in nfd if unicodedata.category(ch) != "Mn")
    # Common OCR confusions restricted to Vietnamese semester labels.
    return re.sub(r"\bh[aoρ]c\s+k[ygji]\b", "hoc ky", stripped.lower())


def _num_from(text: str) -> float | None:
    if text is None:
        return None
    m = re.search(r"(\d{1,3}(?:[.,]\d{1,3})?)", str(text))
    if not m:
        return None
    try:
        return float(m.group(1).replace(",", "."))
    except ValueError:
        return None


def _term_from_text(text: str) -> dict | None:
    raw = _fold_keep_punct(text)
    hk = re.search(r"h\w{0,3}c\s*k[yi]\w*\s*[:\-]?\s*(he(?!\s*(?:4|10)\b)|\d)", raw)
    nam = re.search(r"n\w{0,3}m\s*[hb]\w{0,3}c\s*[:\-]?\s*(20\d{2})\s*[-–]?\s*(20\d{2})", raw)
    if hk and not nam:
        # Strict same-line/header fallback when year label was garbled by OCR (e.g. "Nm boc:")
        nam_fb = re.search(r"\b(20\d{2})\s*[-–]\s*(20\d{2})\b", raw)
        if nam_fb:
            nam = nam_fb
    if not hk and not nam:
        return None
    hoc_ky = None
    nam_hoc = None
    if hk:
        ky = hk.group(1)
        if ky in ("1", "2", "he"):
            hoc_ky = ky
    if nam:
        y1, y2 = int(nam.group(1)), int(nam.group(2))
        if y2 == y1 + 1:
            nam_hoc = f"{y1}-{y2}"
    if hoc_ky or nam_hoc:
        return {"hoc_ky": hoc_ky, "nam_hoc": nam_hoc}
    return None


def _extract_classification(folded: str) -> str | None:
    for label, pattern in (
        ("Xuất sắc", r"xuat\s*sac"),
        ("Giỏi", r"\bgioi\b"),
        ("Khá", r"\bkha\b"),
        ("Trung bình", r"trung\s*binh(?!\s*hoc|\s*tich|\s*chung)"),
        ("Yếu", r"\byeu\b"),
        ("Kém", r"\bkem\b"),
    ):
        if re.search(r"xep\s*loai\D{0,18}" + pattern, folded):
            return label
    return None


def _avg_conf(words) -> int:
    confs = []
    for w in words or []:
        c = w.get("conf")
        if c is None:
            continue
        try:
            f = float(c)
            confs.append(f * 100 if f <= 1 else f)
        except (TypeError, ValueError):
            pass
    return int(round(sum(confs) / len(confs))) if confs else 74


# OCR-tolerant Vietnamese portal keyword patterns (handles RapidOCR typos like "tlic Ilty", "tin dli", "h4 4")
_TC = r"(?:tc|(?:tin|t[i1]n)\s*(?:chi|cli|dli|ch))"
_TL = r"(?:tich|tlic|tlch)\s*(?:luy|liy|ly|ilty|lu)"
_TB = r"(?:tb|trung\s*[bh]inh)"
_HE4 = r"(?:he\s*4|h[4e]\s*4|h\s*4|\(4\))"
_HE10 = r"(?:he\s*10|h[4e]\s*10|h\s*10|\(10\))"
_DRL = r"(?:diem|prem|ciem|p[rl]em|d[rl]em)?\s*r[e3]n\s*luy[e3]?n"


def parse_cpa_summary(words, lines=None) -> dict:
    """Parse GPA/CPA summary values from UED student portal screenshots.

    Returns { kind: 'summary', fields: {...}, summary: {...}, term, warnings, needs_confirmation }.
    NEVER generates fake individual course rows.
    """
    if lines is None:
        raw_text = " ".join(str(w.get("text") or w.get("t") or "") for w in (words or []))
        lines = [raw_text]
    joined = "\n".join(str(ln or "") for ln in lines)
    folded = normalize(joined)
    # OCR hay rơi một chữ trong "học kỳ" ("hc ky", "hac ky").
    raw_lines = [re.sub(r"\bh\w?c\s*k[yi]\b", "hoc ky", _fold_keep_punct(ln)) for ln in lines]
    raw_blob = "\n".join(raw_lines)

    base_conf = _avg_conf(words)

    def find_value(patterns, min_v=0.0, max_v=10.0, is_int=False):
        for pat in patterns:
            for ln in raw_lines + [raw_blob]:
                m = re.search(pat, ln)
                if m:
                    v = _num_from(m.group(1))
                    if v is not None and min_v <= v <= max_v:
                        return int(round(v)) if is_int else round(v, 2)
        return None

    # Semester GPA (4-scale and 10-scale) — require decimal point to avoid grabbing scale labels "4"/"10"
    gpa_4 = find_value([
        rf"{_TB}\s*(?:hoc ky|hk|chung hoc ky)\s*{_HE4}?\s*[:=]?\s*([0-3][.,]\d{{1,2}}|4[.,]0{{1,2}})",
        rf"{_TB}\s*(?:hoc ky|hk)[^\n]{{0,18}}?{_HE4}\s*[:=]?\s*([0-3][.,]\d{{1,2}}|4[.,]0{{1,2}})",
        r"gpa\s*(?:hoc ky|hk)?[^\d]{0,12}([0-3][.,]\d{1,2}|4[.,]0{1,2})",
    ], 0.0, 4.0)

    gpa_10 = find_value([
        rf"{_TB}\s*(?:hoc ky|hk|chung hoc ky)\s*{_HE10}\s*[:=]?\s*(\d{{1,2}}[.,]\d{{1,2}})",
        rf"{_TB}\s*(?:hoc ky|hk)[^\n]{{0,14}}?{_HE10}\s*[:=]?\s*(\d{{1,2}}[.,]\d{{1,2}})",
        rf"{_TB}\s*(?:hoc ky|hk)\s*[:=]?\s*(\d{{1,2}}[.,]\d{{1,2}})",
    ], 0.0, 10.0)
    if gpa_10 is not None and gpa_4 is not None and abs(gpa_10 - gpa_4) < 0.001:
        gpa_10 = find_value([
            rf"{_TB}\s*(?:hoc ky|hk)[^\n]{{0,16}}?{_HE10}\s*[:=]?\s*([4-9][.,]\d{{1,2}}|10[.,]0{{1,2}})",
            rf"{_HE10}\s*[:=]?\s*([4-9][.,]\d{{1,2}}|10[.,]0{{1,2}})",
        ], 4.01, 10.0)

    # Cumulative CPA (4-scale and 10-scale)
    cpa_4 = find_value([
        rf"{_TB}\s*{_TL}\s*{_HE4}\s*[:=]?\s*([0-3][.,]\d{{1,2}}|4[.,]0{{1,2}})",
        rf"{_TB}\s*{_TL}[^\n]{{0,18}}?{_HE4}\s*[:=]?\s*([0-3][.,]\d{{1,2}}|4[.,]0{{1,2}})",
        r"cpa[^\d]{0,12}([0-3][.,]\d{1,2}|4[.,]0{1,2})",
    ], 0.0, 4.0)

    cpa_10 = find_value([
        rf"{_TB}\s*{_TL}\s*{_HE10}\s*[:=]?\s*(\d{{1,2}}[.,]\d{{1,2}})",
        rf"{_TB}\s*{_TL}[^\n]{{0,14}}?{_HE10}\s*[:=]?\s*(\d{{1,2}}[.,]\d{{1,2}})",
        rf"{_TB}\s*{_TL}\s*[:=]?\s*(\d{{1,2}}[.,]\d{{1,2}})",
    ], 0.0, 10.0)
    if cpa_10 is not None and cpa_4 is not None and abs(cpa_10 - cpa_4) < 0.001:
        cpa_10 = find_value([
            rf"{_TB}\s*{_TL}[^\n]{{0,16}}?{_HE10}\s*[:=]?\s*([4-9][.,]\d{{1,2}}|10[.,]0{{1,2}})",
        ], 4.01, 10.0)

    # Credits (supports "5ō tin chi tich lüy 74", "s0 tin dli tich liy 13", "Tong so tin chi hoc ky 22.00")
    accumulated_credits = find_value([
        rf"(?:[s5][o0a]\s*)?{_TC}\s*{_TL}[^\d]{{0,16}}(\d{{1,3}})",
        rf"tong\s*(?:[s5][o0a]\s*)?{_TC}\s*{_TL}[^\d]{{0,16}}(\d{{1,3}})",
    ], 0, 260, is_int=True)

    registered_credits = find_value([
        rf"(?:[s5][o0a]\s*)?{_TC}\s*(?:dang ky|hoc ky|dk)[^\d]{{0,16}}(\d{{1,3}}(?:[.,]00)?)",
        rf"tong\s*(?:[s5][o0a]\s*)?{_TC}\s*(?:dang ky|hoc ky|dk)[^\d]{{0,16}}(\d{{1,3}}(?:[.,]00)?)",
    ], 0, 260, is_int=True)

    failed_credits = find_value([
        rf"(?:[s5][o0a]\s*)?{_TC}\s*(?:no|khong dat|rot|chua dat)[^\d]{{0,16}}(\d{{1,3}})",
    ], 0, 150, is_int=True)

    # Training points (Điểm rèn luyện)
    drl_semester = find_value([
        rf"{_DRL}(?!\s*{_TL})[^\d]{{0,10}}(\d{{1,3}})\b",
    ], 0, 100, is_int=True)

    drl_cumulative = find_value([
        rf"{_DRL}\s*{_TL}[^\d]{{0,10}}(\d{{1,3}})\b",
    ], 0, 100, is_int=True)

    classification = _extract_classification(folded)
    term = _term_from_text(joined)

    fields = {
        "gpa_4": {"value": gpa_4, "confidence": base_conf if gpa_4 is not None else 0, "needs_confirmation": True},
        "gpa_10": {"value": gpa_10, "confidence": base_conf if gpa_10 is not None else 0, "needs_confirmation": True},
        "cpa_4": {"value": cpa_4, "confidence": base_conf if cpa_4 is not None else 0, "needs_confirmation": True},
        "cpa_10": {"value": cpa_10, "confidence": base_conf if cpa_10 is not None else 0, "needs_confirmation": True},
        "accumulated_credits": {"value": accumulated_credits, "confidence": base_conf if accumulated_credits is not None else 0, "needs_confirmation": True},
        "registered_credits": {"value": registered_credits, "confidence": base_conf if registered_credits is not None else 0, "needs_confirmation": True},
        "failed_credits": {"value": failed_credits, "confidence": base_conf if failed_credits is not None else 0, "needs_confirmation": True},
        "drl_semester": {"value": drl_semester, "confidence": base_conf if drl_semester is not None else 0, "needs_confirmation": True},
        "drl_cumulative": {"value": drl_cumulative, "confidence": base_conf if drl_cumulative is not None else 0, "needs_confirmation": True},
        "classification": {"value": classification, "confidence": base_conf if classification else 0, "needs_confirmation": True},
    }

    found_any = any(item["value"] is not None for item in fields.values())
    warnings = []
    if not found_any:
        warnings.append("Chưa nhận diện rõ chỉ số GPA/CPA. Hãy nhập hoặc kiểm tra lại thủ công trước khi lưu.")
    else:
        warnings.append("Đây là dữ liệu tóm tắt từ ảnh chụp CPA/GPA — ứng dụng KHÔNG tự tạo môn học chi tiết từ ảnh này.")
    if not term or not term.get("nam_hoc") or not term.get("hoc_ky"):
        warnings.append("Không đọc đủ học kỳ/năm học trên ảnh; vui lòng chọn đúng học kỳ trước khi xác nhận.")

    return {
        "kind": "summary",
        "fields": fields,
        "summary": {k: v["value"] for k, v in fields.items()},
        "term": term,
        "confidence": base_conf if found_any else 0,
        "needs_confirmation": True,
        "warnings": warnings,
    }


def parse_component_scores(words, lines=None) -> dict:
    """Parse course component score detail screenshots (CC, BP/QT, GK, CK, Tổng kết)."""
    if lines is None:
        raw_text = " ".join(str(w.get("text") or w.get("t") or "") for w in (words or []))
        lines = [raw_text]
    raw_lines = [_fold_keep_punct(ln) for ln in lines]
    blob = "\n".join(raw_lines)
    base_conf = _avg_conf(words)

    def grab(patterns):
        for pat in patterns:
            m = re.search(pat, blob)
            if m:
                v = _num_from(m.group(1))
                if v is not None and 0.0 <= v <= 10.0:
                    return round(v, 2)
        return None

    cc = grab([r"chuyen can\s*[:=]?\s*(\d{1,2}(?:[.,]\d{1,2})?)"])
    bp = grab([r"(?:bo phan|qua trinh|diem bp|diem qt|thuong ky)\s*[:=]?\s*(\d{1,2}(?:[.,]\d{1,2})?)"])
    gk = grab([r"(?:giua ky|diem gk)\s*[:=]?\s*(\d{1,2}(?:[.,]\d{1,2})?)"])
    ck = grab([r"(?:cuoi ky|ket thuc|diem thi|diem ck)\s*[:=]?\s*(\d{1,2}(?:[.,]\d{1,2})?)"])
    # Avoid matching the literal "10" in table header "Diêm HP hê 10"
    total = grab([
        r"(?:tong ket|diem tong ket)\s*[:=]?\s*(\d{1,2}(?:[.,]\d{1,2})?)",
        r"(?:diem hp|diem hoc phan)(?!\s*he\s*(?:10|4))\s*[:=]\s*(\d{1,2}(?:[.,]\d{1,2})?)",
        r"diem he 10\s*[:=]?\s*([0-9][.,]\d{1,2}|10[.,]0{1,2})",
    ])

    code_m = re.search(r"\b(\d{8})\b", blob)
    tc_m = re.search(r"(?:tin chi|so tc)\s*[:=]?\s*([1-9]\d?)\b", blob)
    letter_m = re.search(r"(?:diem chu|xep loai)[^A-DFa-df]{0,12}([A-DF]\+?)(?![A-Za-z])", blob, re.IGNORECASE)

    # Also attempt tabular rows (if screenshot shows multiple courses' BP/GK/CK)
    rows = []
    for ln in lines:
        s = str(ln or "").strip()
        m = re.match(r"^(.+?)\s+(\d{1,2}(?:[.,]\d{1,2})?)\s+(\d{1,2}(?:[.,]\d{1,2})?)(?:\s+(\d{1,2}(?:[.,]\d{1,2})?))?$", s)
        if m and len(normalize(m.group(1))) >= 3:
            nums = [_num_from(g) for g in m.groups()[1:] if g is not None]
            if all(n is not None and 0 <= n <= 10 for n in nums):
                rows.append({
                    "ten_mon": m.group(1).strip(),
                    "bp": nums[0],
                    "gk": nums[1] if len(nums) > 1 else None,
                    "ck": nums[2] if len(nums) > 2 else None,
                    "confidence": base_conf,
                })

    summary = {
        "ma_hp": code_m.group(1) if code_m else "",
        "tin_chi": int(tc_m.group(1)) if tc_m else None,
        "chuyen_can": cc,
        "bp": bp,
        "gk": gk,
        "ck": ck,
        "diem_10": total,
        "diem_chu": letter_m.group(1).upper() if letter_m else None,
        "confidence": base_conf,
    }
    found = any(summary.get(k) is not None for k in ("chuyen_can", "bp", "gk", "ck", "diem_10")) or bool(rows)
    warnings = []
    if not found:
        warnings.append("Chưa tìm thấy cột điểm bộ phận/giữa kỳ/cuối kỳ. Hãy cắt sát khu vực điểm thành phần.")
    return {
        "kind": "grade_summary",
        "summary": summary,
        "rows": rows,
        "confidence": base_conf if found else 0,
        "needs_confirmation": True,
        "warnings": warnings,
    }


def detect_screenshot_type(words, lines=None) -> dict:
    """Heuristically classify an uploaded UED screenshot into one of 5 OCR modes."""
    if lines is None:
        raw_text = " ".join(str(w.get("text") or w.get("t") or "") for w in (words or []))
        lines = [raw_text]
    blob = _fold_keep_punct("\n".join(str(ln or "") for ln in lines))
    if not blob.strip():
        return {
            "detected_mode": "transcript",
            "confidence": 0,
            "scores": {},
            "reason": "Không đọc được văn bản trên ảnh.",
        }

    codes = set(re.findall(r"\b\d{8}\b", blob))
    dates = re.findall(r"\b\d{1,2}[-/.]\d{1,2}[-/.]\d{4}\b", blob)
    times = re.findall(r"\b\d{1,2}\s*[:h]\s*\d{2}\b", blob)
    x_marks = len(re.findall(r"(?:^|\s)[xX](?=\s|$)", blob))

    scores = {
        "exam": 0,
        "timetable": 0,
        "transcript": 0,
        "cpa": 0,
        "grade_summary": 0,
    }

    raw = " ".join(str(w.get("text") or "") for w in (words or []))
    if len(codes) >= 2 and len(re.findall(r"\d{1,2}:\d{2}", raw)) >= 2 and re.search(r"\d{2}[-/]\d{2}[-/]\d{4}", raw):
        scores["exam"] += 100
    if len(codes) >= 2 and len(re.findall(r"(?<!\S)[xX×](?!\S)", raw)) >= 6:
        scores["timetable"] += 100

    # Exam signals
    if re.search(r"lich\s*thi", blob):
        scores["exam"] += 60
    if re.search(r"hinh\s*thuc\s*thi|ngay\s*thi|gio\s*thi|phong\s*thi|so\s*bao\s*danh|\bsbd\b|buoi\s*thi", blob):
        scores["exam"] += 35
    if dates and times:
        scores["exam"] += 25
    if re.search(r"\b[a-z]\d-\d{2,3}\b", blob) and dates:
        scores["exam"] += 15

    # Timetable signals
    if re.search(r"thoi\s*khoa\s*bieu|\btkb\b", blob):
        scores["timetable"] += 60
    if re.search(r"tuan\s*1\s*bat\s*dau|tiet\s*hoc|tiet\s*:", blob):
        scores["timetable"] += 40
    if re.search(r"\bthu\s*[2-7]\b", blob):
        scores["timetable"] += 25
    if x_marks >= 2:
        scores["timetable"] += 25
    if re.search(r"\btuan\s*:", blob):
        scores["timetable"] += 20
    # Ảnh nén làm mất dấu x và tên bảng, nhưng phòng học, sĩ số và giảng viên thì chỉ thời khóa biểu mới có.
    if re.search(r"gi.ng\s*vien|\bsi\s*so\b|\btiet\b", blob):
        scores["timetable"] += 35
    if len(re.findall(r"\b[a-z0-9][0-9s]-\d{3}\b", blob)) >= 2 and not dates[1:]:
        scores["timetable"] += 45

    # Transcript signals
    if re.search(r"dvht|diem\s*hp|lan\s*1|lan\s*2|ma\s*hp|ten\s*hoc\s*phan", blob):
        scores["transcript"] += 40
    if len(codes) >= 3:
        scores["transcript"] += 40
    elif len(codes) >= 1 and not scores["exam"] and not scores["timetable"]:
        scores["transcript"] += 18
    if re.search(r"\b[0-9][.,]\d\s+[a-df]\+?(?![a-z])", blob):
        scores["transcript"] += 25

    # CPA summary signals
    cpa_hits = 0
    if re.search(rf"{_TB}\s*{_TL}|cpa", blob):
        cpa_hits += 1
        scores["cpa"] += 40
    if re.search(rf"{_TB}\s*(?:hoc ky|hk)|gpa", blob):
        cpa_hits += 1
        scores["cpa"] += 30
    if re.search(rf"{_TC}\s*{_TL}", blob):
        cpa_hits += 1
        scores["cpa"] += 25
    if re.search(_DRL, blob):
        scores["cpa"] += 15
    # If the screenshot has many course rows, prefer transcript over summary
    if len(codes) >= 3:
        scores["cpa"] = max(0, scores["cpa"] - 35)

    # Component scores signals
    if re.search(r"chuyen\s*can|bo\s*phan|qua\s*trinh|diem\s*bp|diem\s*qt|thuong\s*ky", blob):
        scores["grade_summary"] += 45
    if re.search(r"giua\s*ky|diem\s*gk", blob):
        scores["grade_summary"] += 30
    if re.search(r"cuoi\s*ky|diem\s*ck|diem\s*thi", blob) and not scores["exam"]:
        scores["grade_summary"] += 25
    if len(codes) >= 4 and scores["grade_summary"] < 60:
        scores["grade_summary"] = max(0, scores["grade_summary"] - 20)

    best_mode = max(scores, key=lambda k: scores[k])
    best_score = scores[best_mode]
    second_score = sorted(scores.values(), reverse=True)[1]
    if best_score <= 0:
        return {
            "detected_mode": "transcript",
            "confidence": 20,
            "scores": scores,
            "reason": "Không có từ khóa rõ ràng; mặc định chọn bảng điểm.",
        }

    margin = best_score - second_score
    conf = int(round(max(35, min(98, 45 + best_score * 0.45 + margin * 0.35))))
    reasons = {
        "exam": "Phát hiện cấu trúc lịch thi (tiêu đề/ngày/giờ/phòng thi).",
        "timetable": "Phát hiện cấu trúc thời khóa biểu (thứ/tiết/tuần học).",
        "transcript": "Phát hiện danh sách học phần & điểm (mã HP 8 số/DVHT/điểm chữ).",
        "cpa": "Phát hiện bảng tổng kết GPA/CPA & tín chỉ tích lũy.",
        "grade_summary": "Phát hiện điểm thành phần (chuyên cần/BP/GK/CK).",
    }
    return {
        "detected_mode": best_mode,
        "confidence": conf,
        "scores": scores,
        "reason": reasons.get(best_mode, ""),
    }


def annotate_transcript_rows(rows: list[dict], word_list: list[dict] | None = None) -> list[dict]:
    """Attach numeric confidence, validation status, and suggested course_status."""
    word_avg = _avg_conf(word_list) if word_list else 76

    out = []
    for row in rows:
        item = dict(row)
        pct_raw = str(item.get("percentage") or "70").replace("%", "").strip()
        try:
            match_pct = float(pct_raw)
        except ValueError:
            match_pct = 70.0
        conf = int(round(max(10, min(99, 0.55 * word_avg + 0.45 * match_pct))))
        item["confidence"] = conf
        if item.get("in_progress"):
            item["course_status"] = "in_progress"
        elif str(item.get("diem_he_4") or "").upper() == "F":
            item["course_status"] = "failed"
        elif item.get("diem_he_4") or item.get("diem_10") is not None:
            item["course_status"] = "completed_suggested"  # User confirms before marking passed
        else:
            item["course_status"] = "unverified"
        if item.get("ma_hp") and match_pct >= 80:
            item["validation_status"] = "matched_code"
        elif match_pct >= 75:
            item["validation_status"] = "matched_name"
        else:
            item["validation_status"] = "needs_review"
        out.append(item)
    return out
