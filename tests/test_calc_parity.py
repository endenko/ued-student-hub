# -*- coding: utf-8 -*-
"""Exact parity verification between offline JS calc-engine.js and Python regulations.py."""
from __future__ import annotations

import json
import math
import random
import subprocess
import unittest
from fractions import Fraction

import regulations


def _run_js_calc(courses, options):
    script = f"""
import {{ calculateAcademicStats }} from './static/app/calc-engine.js';
const courses = {json.dumps(courses, ensure_ascii=False)};
const options = {json.dumps(options, ensure_ascii=False)};
const out = calculateAcademicStats(courses, options);
console.log(JSON.stringify({{
    rule: out.rule,
    cpa: out.cpa,
    creditsInGpa: out.creditsInGpa,
    passedCredits: out.passedCredits,
    passOnlyCredits: out.passOnlyCredits,
    debtCredits: out.debtCredits,
    retakeCreditsSecond: out.retakeCreditsSecond,
    downgraded: out.downgraded,
    classification: out.classification,
    finalGraduationRank: out.finalGraduationRank,
    semesters: out.semesters.map(s => ({{
        semesterId: s.semesterId,
        gpa: s.gpa,
        cumulativeCpa: s.cumulativeCpa,
        credits: s.credits,
    }})),
}}));
"""
    proc = subprocess.run(
        ["node", "--input-type=module", "-e", script],
        capture_output=True,
        text=True,
        encoding="utf-8",
        check=True,
    )
    return json.loads(proc.stdout.strip())


def _to_py_courses(js_courses):
    out = []
    for c in js_courses:
        out.append({
            "ma_hp": c.get("courseCode") or "",
            "ten_mon": c.get("courseName") or "",
            "tin_chi": c.get("credits") or 0,
            "diem_10": c.get("score10"),
            "diem_he_4": c.get("letterGrade") or "",
            "nam_hoc": c.get("academicYear") or "",
            "hoc_ky": c.get("semesterType") or "1",
            "lan": c.get("attemptNumber") or 1,
            "pass_only": bool(c.get("passOnly")),
        })
    return out


class CalcParityTests(unittest.TestCase):
    def _assert_parity(self, js_courses, rule, program_credits=130):
        js_res = _run_js_calc(js_courses, {"rule": rule, "programCredits": program_credits})
        py_res = regulations.summarize({
            "courses": _to_py_courses(js_courses),
            "rule": rule,
            "program_credits": program_credits,
        })
        self.assertEqual(js_res["cpa"], py_res["cumulative"]["gpa"], f"CPA mismatch under {rule}")
        self.assertEqual(js_res["creditsInGpa"], py_res["cumulative"]["credits_in_gpa"])
        self.assertEqual(js_res["passOnlyCredits"], py_res["cumulative"]["pass_only_credits"])
        self.assertEqual(js_res["debtCredits"], py_res["debt_credits"])
        self.assertEqual(js_res["retakeCreditsSecond"], py_res["retake_credits_second_attempt"])
        self.assertEqual(js_res["downgraded"], py_res["cumulative"]["downgraded"])
        self.assertEqual(js_res["classification"], py_res["cumulative"]["hoc_luc"])
        self.assertEqual(js_res["finalGraduationRank"], py_res["cumulative"]["hang_sau_ha_bac"])
        self.assertEqual(len(js_res["semesters"]), len(py_res["semesters"]))
        for js_s, py_s in zip(js_res["semesters"], py_res["semesters"]):
            self.assertEqual(js_s["gpa"], py_s["gpa"], f"Semester GPA mismatch {js_s['semesterId']}")
            self.assertEqual(js_s["cumulativeCpa"], py_s["cumulative_gpa"])

    def test_qd1586_retakes_improvement_and_pass_only(self):
        courses = [
            {"recordId": "1", "semesterId": "2023-2024__hk1", "academicYear": "2023-2024", "semesterType": "1", "courseName": "Giai tich 1", "credits": 3, "score10": 9.6, "letterGrade": "A+", "attemptNumber": 1},
            {"recordId": "2", "semesterId": "2023-2024__hk1", "academicYear": "2023-2024", "semesterType": "1", "courseName": "Dai so", "credits": 3, "score10": 3.5, "letterGrade": "F", "attemptNumber": 1},
            {"recordId": "3", "semesterId": "2023-2024__hk1", "academicYear": "2023-2024", "semesterType": "1", "courseName": "Triet hoc", "credits": 3, "score10": 6.0, "letterGrade": "C", "attemptNumber": 1},
            {"recordId": "4", "semesterId": "2023-2024__hk1", "academicYear": "2023-2024", "semesterType": "1", "courseName": "GDTC 1", "credits": 2, "score10": 7.0, "letterGrade": "P", "attemptNumber": 1, "passOnly": True},
            {"recordId": "5", "semesterId": "2023-2024__hk2", "academicYear": "2023-2024", "semesterType": "2", "courseName": "Dai so", "credits": 3, "score10": 7.5, "letterGrade": "B", "attemptNumber": 2},
            {"recordId": "6", "semesterId": "2023-2024__hk2", "academicYear": "2023-2024", "semesterType": "2", "courseName": "Triet hoc", "credits": 3, "score10": 8.6, "letterGrade": "A", "attemptNumber": 2},
            {"recordId": "7", "semesterId": "2023-2024__hk2", "academicYear": "2023-2024", "semesterType": "2", "courseName": "Lap trinh C", "credits": 4, "score10": 8.1, "letterGrade": "B+", "attemptNumber": 1},
            # Lower improvement attempt should keep higher B+
            {"recordId": "8", "semesterId": "2024-2025__hk1", "academicYear": "2024-2025", "semesterType": "1", "courseName": "Lap trinh C", "credits": 4, "score10": 6.0, "letterGrade": "C", "attemptNumber": 2},
        ]
        # Second-attempt credits = 3 + 3 + 4 = 10 > 6.5 (5% of 130) -> downgraded!
        self._assert_parity(courses, "qd1586", 130)

    def test_qd1473_no_plus_grades_and_best_attempt(self):
        courses = [
            {"recordId": "a1", "semesterId": "2020-2021__hk1", "academicYear": "2020-2021", "semesterType": "1", "courseName": "Toan cao cap", "credits": 3, "score10": 8.2, "letterGrade": "", "attemptNumber": 1},
            {"recordId": "a2", "semesterId": "2020-2021__hk1", "academicYear": "2020-2021", "semesterType": "1", "courseName": "Vat ly", "credits": 4, "score10": 6.6, "letterGrade": "", "attemptNumber": 1},
            {"recordId": "a3", "semesterId": "2020-2021__hk2", "academicYear": "2020-2021", "semesterType": "2", "courseName": "Vat ly", "credits": 4, "score10": 5.0, "letterGrade": "", "attemptNumber": 2},
            {"recordId": "a4", "semesterId": "2020-2021__hk2", "academicYear": "2020-2021", "semesterType": "2", "courseName": "GDQP", "credits": 4, "score10": 8.0, "letterGrade": "P", "attemptNumber": 1, "passOnly": True},
        ]
        self._assert_parity(courses, "qd1473", 130)

    def test_random_transcripts_match_independent_arithmetic(self):
        """600 bảng điểm ngẫu nhiên: app, máy chủ và phép tính phân số viết riêng ở đây phải ra cùng một số."""
        rnd = random.Random(1586)
        cases = [(_random_transcript(rnd), rnd.choice(["qd1586", "qd1473", "qd2025"])) for _ in range(600)]
        for (courses, rule), js in zip(cases, _run_js_many(cases)):
            want = _by_hand(courses, rule)
            py = regulations.summarize({"courses": _to_py_courses(courses), "rule": rule, "program_credits": 130})
            note = json.dumps({"rule": rule, "courses": courses}, ensure_ascii=False)
            self.assertEqual(js["cpa"], want["cpa"], note)
            self.assertEqual(py["cumulative"]["gpa"], want["cpa"], note)
            self.assertEqual(js["creditsInGpa"], want["credits"], note)
            self.assertEqual(js["debtCredits"], want["debt"], note)
            self.assertEqual(py["debt_credits"], want["debt"], note)
            self.assertEqual({s["semesterId"]: s["gpa"] for s in js["semesters"]}, want["terms"], note)
            self.assertEqual([s["gpa"] for s in py["semesters"]], [want["terms"][k] for k in sorted(want["terms"])], note)

    def test_missing_or_changed_code_is_still_one_course(self):
        """Lần đầu thiếu mã hoặc mã đổi giữa hai kỳ: vẫn là một môn. Hai mã học cùng kỳ: hai môn."""
        row = lambda i, term, code, name, score: {"recordId": i, "semesterId": f"2023-2024__hk{term}", "academicYear": "2023-2024", "semesterType": term,
                                                  "courseCode": code, "courseName": name, "credits": 3, "score10": score, "letterGrade": "", "attemptNumber": 1}
        same = [row("1", "1", "", "Giải tích 1", 3.0), row("2", "2", "001", "Giai tich  1", 8.0), row("3", "1", "A1", "Triết học", 5.0), row("4", "2", "B1", "Triết học", 7.0)]
        self._assert_parity(same, "qd1586")
        js = _run_js_calc(same, {"rule": "qd1586"})
        self.assertEqual((js["creditsInGpa"], js["debtCredits"], js["retakeCreditsSecond"]), (6, 0, 6))
        two = [row("1", "1", "T1", "Tự chọn", 7.0), row("2", "1", "T2", "Tự chọn", 7.0)]
        self._assert_parity(two, "qd1586")
        self.assertEqual(_run_js_calc(two, {"rule": "qd1586"})["creditsInGpa"], 6)

    def test_exempted_then_graded_course_counts_once(self):
        """Được miễn (P) rồi vẫn học lấy điểm: tín chỉ tính một lần; lần học thêm bị F thì không thành nợ."""
        row = lambda i, year, letter: {"recordId": i, "semesterId": f"{year}__hk1", "academicYear": year, "semesterType": "1", "courseCode": "T1", "courseName": "Tin học", "credits": 3, "score10": None, "letterGrade": letter, "attemptNumber": 1}
        for letter, want in (("B", (3, 0, 0)), ("F", (0, 3, 0))):
            rows = [row("1", "2023-2024", "P"), row("2", "2024-2025", letter)]
            self._assert_parity(rows, "qd1586")
            js = _run_js_calc(rows, {"rule": "qd1586"})
            self.assertEqual((js["creditsInGpa"], js["passOnlyCredits"], js["debtCredits"]), want)

    def test_pass_only_needs_five_and_failing_it_is_a_debt(self):
        row = lambda i, term, score, letter: {"recordId": i, "semesterId": f"2023-2024__hk{term}", "academicYear": "2023-2024", "semesterType": term,
                                             "courseName": "Kỹ năng mềm", "credits": 2, "score10": score, "letterGrade": letter, "attemptNumber": 1, "passOnly": True}
        for rows, done, debt in (([row("1", "1", 4.5, "")], 0, 2), ([row("1", "1", None, "F")], 0, 2), ([row("1", "1", 4.5, ""), row("2", "2", 5.0, "")], 2, 0)):
            self._assert_parity(rows, "qd1586")
            js = _run_js_calc(rows, {"rule": "qd1586"})
            self.assertEqual((js["passOnlyCredits"], js["debtCredits"]), (done, debt))

    def test_only_two_top_ranks_are_lowered(self):
        """Học lại quá 5%: hạng Giỏi xuống Khá, hạng Khá giữ nguyên (QĐ 1586 Điều 13 khoản 4)."""
        def rows(score):
            out = []
            for i in range(4):
                for t, sc in (("1", 3.0), ("2", score)):
                    out.append({"recordId": f"{i}{t}", "semesterId": f"2023-2024__hk{t}", "academicYear": "2023-2024", "semesterType": t, "courseName": f"M{i}",
                                "credits": 3, "score10": sc, "letterGrade": "", "attemptNumber": int(t)})
            return out
        for score, want in ((8.0, "Khá"), (6.5, "Khá")):
            self._assert_parity(rows(score), "qd1586")
            self.assertEqual(_run_js_calc(rows(score), {"rule": "qd1586"})["finalGraduationRank"], want)

    def test_cohort_spellings(self):
        texts = ["2020", "K20", "2021-2025", "K24", "24SPT1", "Khóa 2025", "K25", "K47", "", "123456"]
        want = [2020, 2020, 2021, 2024, 2024, 2025, 2025, None, None, None]
        script = f"import {{ cohortYear }} from './static/app/calc-engine.js'; console.log(JSON.stringify({json.dumps(texts)}.map(cohortYear)));"
        js = json.loads(subprocess.run(["node", "--input-type=module", "-e", script], capture_output=True, text=True, encoding="utf-8", check=True).stdout)
        self.assertEqual(js, want)
        self.assertEqual([regulations.cohort_year(t) for t in texts], want)


def _random_transcript(rnd):
    out = []
    for i in range(rnd.randint(1, 45)):
        year, term = rnd.randint(2020, 2025), rnd.choice("12")
        name = f"Môn {rnd.randint(1, 30)}"
        # Một môn học hai lần trong cùng kỳ là không có thật.
        if any(c["courseName"] == name and c["semesterId"] == f"{year}-{year + 1}__hk{term}" for c in out):
            continue
        out.append({"recordId": str(i), "semesterId": f"{year}-{year + 1}__hk{term}", "academicYear": f"{year}-{year + 1}", "semesterType": term,
                    "courseName": name, "courseCode": rnd.choice(["", f"HP{int(name.split()[1]):03d}"]), "credits": int(name.split()[1]) % 5 + 1, "score10": rnd.choice([rnd.randint(0, 100) / 10, 3.9, 4.0, 5.5, 6.9, 8.4, 8.5]),
                    "letterGrade": "", "attemptNumber": 1})
    return out


def _by_hand(courses, rule):
    plus = [(85, 4), (80, Fraction(7, 2)), (70, 3), (65, Fraction(5, 2)), (55, 2), (50, Fraction(3, 2)), (40, 1), (0, 0)]
    plain = [(85, 4), (70, 3), (55, 2), (40, 1), (0, 0)]
    mark = lambda c: Fraction(next(p for low, p in (plain if rule == "qd1473" else plus) if round(c["score10"] * 10) >= low))
    two = lambda q: math.floor(q * 100 + Fraction(1, 2)) / 100
    best, terms = {}, {}
    for c in courses:
        old = best.get(c["courseName"])
        best[c["courseName"]] = max(old, (mark(c), c["credits"])) if old else (mark(c), c["credits"])
        terms.setdefault(c["semesterId"], []).append((mark(c), c["credits"]))
    done = [x for x in best.values() if x[0] > 0]
    credits = sum(n for _, n in done)
    return {"cpa": two(sum(p * n for p, n in done) / credits) if credits else None, "credits": credits,
            "debt": sum(n for p, n in best.values() if p == 0),
            "terms": {k: two(sum(p * n for p, n in v) / sum(n for _, n in v)) for k, v in terms.items()}}


def _run_js_many(cases):
    script = """
import { calculateAcademicStats } from './static/app/calc-engine.js';
import { readFileSync } from 'node:fs';
const cases = JSON.parse(readFileSync(0, 'utf8'));
console.log(JSON.stringify(cases.map(([courses, rule]) => { const o = calculateAcademicStats(courses, { rule, programCredits: 130 }); return { cpa: o.cpa, creditsInGpa: o.creditsInGpa, debtCredits: o.debtCredits, semesters: o.semesters }; })));
"""
    proc = subprocess.run(["node", "--input-type=module", "-e", script], input=json.dumps(cases, ensure_ascii=False), capture_output=True, text=True, encoding="utf-8", check=True)
    return json.loads(proc.stdout)


if __name__ == "__main__":
    unittest.main()
