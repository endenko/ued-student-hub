"""Rà soát học vụ, điểm thi cần đạt và tìm kiếm trong trợ lý (mã JS chạy trên máy sinh viên)."""
import json
import os
import random
import subprocess
import unittest
from unittest import mock

import regulations


def js(code):
    out = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, encoding="utf-8")
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


def course(i, year, term, score, credits=3, **kw):
    letter = kw.pop("letter", "F" if score is not None and score < 4 else "")
    return {"recordId": f"r{i}", "courseCode": f"M{i}", "courseName": f"Môn {i}", "credits": credits, "score10": score,
            "letterGrade": letter, "academicYear": year, "semesterType": term, "semesterId": f"{year}__hk{term}",
            "courseStatus": kw.pop("status", "completed"), "attemptNumber": 1, **kw}


def assess(**data):
    return js("import {assessRisk} from './static/app/hub/risk-engine.js';"
              f"const d={json.dumps(data, ensure_ascii=False)}; if(d.now) d.now=new Date(d.now);"
              "const r=assessRisk(d);console.log(JSON.stringify({level:r.level,rule:r.rule,ids:r.items.map(i=>i.id),warned:r.warned,"
              "sem:r.history.semesters.map(s=>[s.semesterId,s.warning]),forecast:r.forecast}))")


class RiskTests(unittest.TestCase):
    NOW = "2026-11-01T08:00:00"
    P = {"cohort": "K2024", "programCredits": 130}

    def test_good_student_has_no_alert(self):
        rows = [course(i, "2025-2026", "1", 8.0) for i in range(6)]
        r = assess(courses=rows, profile=self.P, now=self.NOW)
        self.assertEqual((r["level"], r["ids"]), ("ok", []))

    def test_no_data_is_unknown_not_ok(self):
        self.assertEqual(assess(profile=self.P, now=self.NOW)["level"], "unknown")

    def test_two_bad_semesters_mean_dismissal_risk(self):
        rows = [course(i, "2025-2026", "1", 2.0) for i in range(5)] + [course(i + 10, "2025-2026", "2", 2.0) for i in range(5)]
        r = assess(courses=rows, profile=self.P, now=self.NOW)
        self.assertEqual(r["level"], "critical")
        self.assertIn("dismissal", r["ids"])

    def test_cohort_2025_is_out_after_two_warnings_in_a_row(self):
        bad = lambda n, year, term: [course(n + i, year, term, 2.0) for i in range(5)]
        good = lambda n, year, term: [course(n + i, year, term, 8.0) for i in range(5)]
        k25 = {"cohort": "K2025", "programCredits": 130}
        why = lambda rows, profile: js("import {assessRisk} from './static/app/hub/risk-engine.js';"
                                       f"const r=assessRisk({json.dumps({'courses': rows, 'profile': profile})});console.log(JSON.stringify(r.dismissal))")
        one = bad(0, "2025-2026", "1")
        self.assertEqual(why(one, k25)["state"], "near")
        self.assertIsNone(why(one, self.P), "khóa 2024 bị một lần thì chưa sát mức")
        self.assertEqual(why(one + bad(10, "2025-2026", "2"), k25)["state"], "met")
        self.assertEqual(why(one + bad(10, "2025-2026", "2"), self.P)["state"], "near")
        self.assertEqual(why(one + bad(10, "2025-2026", "2") + bad(20, "2026-2027", "1"), self.P)["state"], "met")
        self.assertIsNone(why(one + good(10, "2025-2026", "2"), k25))

    def test_no_warning_after_the_standard_four_years(self):
        rows = [course(i, "2025-2026", "1", 2.0) for i in range(5)]
        self.assertEqual(assess(courses=rows, profile={"cohort": "K2021", "programCredits": 130}, now=self.NOW)["warned"], 0)
        self.assertEqual(assess(courses=rows, profile={"cohort": "K2022", "programCredits": 130}, now=self.NOW)["warned"], 1)

    def test_half_failed_is_not_over_half(self):
        half = [course(i, "2025-2026", "1", 9.0 if i < 3 else 2.0) for i in range(6)]
        self.assertFalse(assess(courses=half, profile=self.P, now=self.NOW)["sem"][0][1])
        more = [course(i, "2025-2026", "1", 9.0 if i < 2 else 2.0) for i in range(6)]
        self.assertTrue(assess(courses=more, profile=self.P, now=self.NOW)["sem"][0][1])

    def test_repeat_fail_and_absent_exam(self):
        rows = [course(1, "2024-2025", "1", 2.0), course(1, "2025-2026", "1", 3.0)] + [course(i, "2025-2026", "1", 8.0) for i in range(5, 12)]
        exams = [{"examId": "e1", "courseName": "Môn 5", "examDate": "2026-10-20", "status": "absent"}]
        ids = assess(courses=rows, exams=exams, profile=self.P, now=self.NOW)["ids"]
        self.assertTrue(any(i.startswith("repeat-f:") for i in ids))
        self.assertIn("exam-absent:e1", ids)

    def test_not_registered(self):
        sem = {"semesterId": "2026-2027__hk1", "semesterType": "1", "weekStartDate": "2026-08-17"}
        rows = [course(i, "2025-2026", "1", 8.0) for i in range(6)]
        self.assertIn("unregistered:2026-2027__hk1", assess(courses=rows, semester=sem, profile=self.P, now=self.NOW)["ids"])
        # Người mới chưa nhập gì thì không bị báo động
        self.assertNotIn("unregistered:2026-2027__hk1", assess(courses=[], semester=sem, profile=self.P, now=self.NOW)["ids"])

    def test_at_most_two_reminders(self):
        r = js("""import {planAlerts} from './static/app/hub/risk-engine.js';
            const it=[{id:'a',title:'A',severity:'high'}], D=86400000; let s=[]; const n=[];
            for (const t of [0,1,8,20,40]) { const p=planAlerts(it,s,1e12+t*D); if(p.save.length) s=p.save; n.push(p.notify.length); }
            console.log(JSON.stringify(n));""")
        self.assertEqual(r, [1, 0, 1, 0, 0])


class ParityTests(unittest.TestCase):
    """Trang sinh viên và regulations.py phải báo cùng những học kỳ bị cảnh báo."""

    def test_warnings_match_server(self):
        rnd = random.Random(11)
        for cohort in ("K2024", "K2025", "K2023", "K2021"):
            for _ in range(4):
                rows = [course(rnd.randrange(30), year, term, round(rnd.uniform(1, 8), 1), rnd.choice([2, 3, 4]))
                        for year, terms in (("2024-2025", "12"), ("2025-2026", ("1", "2", "he"))) for term in terms for _ in range(4)]
                for i, c in enumerate(rows):
                    c["recordId"] = f"x{i}"
                    c["letterGrade"] = ""
                mine = assess(courses=rows, profile={"cohort": cohort, "programCredits": 130}, now=RiskTests.NOW)
                server = regulations.summarize({"rule": mine["rule"], "cohort": cohort, "program_credits": 130, "courses": [
                    {"ma_hp": c["courseCode"], "ten_mon": c["courseName"], "tin_chi": c["credits"], "diem_10": c["score10"],
                     "diem_he_4": "", "nam_hoc": c["academicYear"], "hoc_ky": c["semesterType"], "lan": 1} for c in rows]})
                want = [bool(s["warning"]) for s in server["semesters"]]
                self.assertEqual([w for _, w in mine["sem"]], want, (cohort, rows))


class TargetTests(unittest.TestCase):
    def rows(self, parts, weight=50):
        r = js("import {examTargets} from './static/app/hub/exam-target.js';"
               f"console.log(JSON.stringify(examTargets({json.dumps(parts)},{weight},'qd1586')))")
        return {x["letter"]: x["exam"] for x in r["rows"]}

    def test_same_targets_as_server(self):
        rnd = random.Random(7)
        for _ in range(12):
            scores = [round(rnd.uniform(0, 10), 1) for _ in range(2)]
            server = regulations.component_result([{"score": scores[0], "weight": 0.2}, {"score": scores[1], "weight": 0.3},
                                                   {"score": None, "weight": 0.5, "exam": True}])
            mine = self.rows([{"name": "a", "weight": 20, "score": scores[0]}, {"name": "b", "weight": 30, "score": scores[1]}])
            self.assertEqual(mine, {n["letter"]: n["exam_score"] for n in server["needed"]}, scores)

    def test_blank_parts_are_not_counted_as_zero(self):
        blank = [{"name": "a", "weight": 20, "score": None}, {"name": "b", "weight": 30, "score": None}]
        self.assertAlmostEqual(self.rows(blank)["B"], 7.0, delta=0.05)


class SwitchTests(unittest.TestCase):
    def test_ocr_can_be_switched_off(self):
        from app import app
        with mock.patch.dict(os.environ, {"OCR_ENABLED": "0"}):
            for url in ("/api/ocr/jobs", "/api/process_ocr"):
                self.assertEqual(app.test_client().post(url).status_code, 503)


if __name__ == "__main__":
    unittest.main()
