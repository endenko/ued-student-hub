"""Bố cục thật của các trang QLHT tháng 12/2026. Mã môn, tên môn và điểm trong tệp này là số bịa."""
import json
import re
import unittest

import regulations
from tests.test_hub_risk import course, js

TI = "import * as T from './static/app/hub/transcript-import.js';import * as G from './static/app/hub/grade-insights.js';"
SI = "import * as S from './static/app/hub/schedule-paste.js';"
HEAD = "Stt\tMã HP\tTên học phần\tNhóm\tĐVHT\tĐiểm HP hệ 10\tĐiểm HP hệ 4\tN\tChi tiết\tPhúc khảo\nLần 1\tLần 2\tLần 1\tLần 2\n"


def row(i, code, name, group, credits, s1="", l1="", s2="", l2=""):
    return "\t".join([str(i), code, name, group, str(credits), s1, s2, l1, l2, "*" if group else "(BL)", "", ""])


def term(k, year, rows, total, acc, gpa, cpa):
    foot = (f"Tổng số tín chỉ học kỳ\t{total}.00\tSố tín chỉ tích lũy\t{acc}\nĐiểm trung bình học kỳ hệ 10\t7.00\tĐiểm trung bình học kỳ hệ 4\t{gpa}\n"
            f"Điểm trung bình tích lũy hệ 10\t7.00\tĐiểm trung bình tích lũy hệ 4\t{cpa}\nĐiểm rèn luyện\t80\tĐiểm rèn luyện tích lũy\t80\n")
    return f"Học kỳ: {k} - Năm học: {year} - {year + 1}\n{HEAD}" + "\n".join(rows) + "\n" + foot


PAGE = "\n".join([
    "\nKết quả học tập sinh viên\nHệ: Đại học  NH: 2026-2027  HK: 2",
    term(1, 2024, [row(1, "00109901", "Giáo dục thể chất 1", "24-0101", 1), row(2, "31109902", "Môn thử A", "24-0101", 3, "7,2", "B"),
                   row(3, "31109903", "Môn thử B 2", "24-0102", 2, "3,1", "F", "5,6", "C")], 6, 5, "2.60", "2.60"),
    term(2, 2024, [row(1, "00209904", "Giáo dục quốc phòng", "24-0101", 0), row(2, "3030003", "Chứng chỉ GDQP", "", 0, "Điểm đạt", "Điểm đạt"),
                   row(3, "3030001", "Chứng chỉ Giáo dục thể chất", "", 0, "Điểm đạt", "Điểm đạt"), row(4, "31109905", "Môn thử C", "24-0101", 5, "8,8", "A")], 5, 10, "4.00", "3.30"),
    term(1, 2025, [row(1, "31109906", "Môn thử D", "24-0101", 3, "3,0", "F"), row(2, "31109907", "Môn thử E", "24-0101", 3)], 6, 0, "0.00", "0"),
])


def read(text):
    return js(f"{TI}const o={{rule:'qd1586',cohort:'K2024',programCredits:130}};const r=T.readTranscript(T.textToRows({json.dumps(text)}),o);"
              "r.courses.forEach((c,i)=>c.recordId='r'+i);r.check=G.compareWithPortal(r.courses,r.printed,o);console.log(JSON.stringify(r))")


class PortalGradePage(unittest.TestCase):
    def check(self, text):
        r = read(text)
        self.assertEqual(r["skipped"], [])
        self.assertEqual([c["courseCode"][-2:] for c in r["courses"]], ["01", "02", "03", "05", "06", "07"])
        self.assertTrue(r["check"]["ok"], r["check"])
        self.assertEqual(len(r["check"]["rows"]), 2)
        self.assertEqual([w["semesterId"] for w in r["check"]["waiting"]], ["2025-2026__hk1"])
        return r

    def test_copied_table_matches_the_portal_totals(self):
        r = self.check(PAGE)
        pe, _, retaken = r["courses"][:3]
        self.assertEqual((pe["letterGrade"], pe["passOnly"], pe["courseStatus"]), ("P", True, "completed"))
        self.assertEqual((retaken["letterGrade"], retaken["score10"]), ("C", 5.6))
        self.assertEqual(r["printed"][0]["conduct"], 80)

    def test_table_that_lost_its_tabs(self):
        r = self.check(re.sub(r"\t+", " ", PAGE))
        self.assertEqual(r["courses"][2]["courseName"], "Môn thử B 2")

    def test_wrong_mark_is_reported(self):
        r = read(PAGE.replace("8,8", "6,0").replace("\tA\t", "\tC\t"))
        self.assertFalse(r["check"]["ok"])

    def test_physical_education_is_outside_accumulated_credits(self):
        rows = [{**course(1, "2025-2026", "1", None, 1, letter="P"), "courseName": "Giáo dục thể chất 1", "passOnly": True}, course(2, "2025-2026", "1", 8.0, 3)]
        got = js("import {calculateAcademicStats as f} from './static/app/calc-engine.js';" f"console.log(f({json.dumps(rows)},{{}}).accumulatedCredits)")
        py = regulations.summarize({"rule": "qd1586", "courses": [
            {"ten_mon": "Giáo dục thể chất 1", "tin_chi": 1, "diem_he_4": "P", "nam_hoc": "2025-2026", "hoc_ky": "1", "pass_only": True},
            {"ten_mon": "Môn 2", "tin_chi": 3, "diem_10": 8.0, "nam_hoc": "2025-2026", "hoc_ky": "1"}]})
        self.assertEqual((got, py["cumulative"]["pass_only_credits"]), (3, 0))

    def test_term_with_marks_missing_is_not_judged_yet(self):
        rows = [course(1, "2025-2026", "1", 8.0, 3), course(2, "2025-2026", "2", 2.0, 3), course(3, "2025-2026", "2", None, 3, status="in_progress")]
        code = "import {assessRisk as f} from './static/app/hub/risk-engine.js';console.log(JSON.stringify(f({courses:%s,profile:{cohort:'K2025'}}).items.map(i=>i.id)))"
        self.assertFalse([i for i in js(code % json.dumps(rows)) if i.startswith("warning")])
        self.assertTrue([i for i in js(code % json.dumps(rows[:2])) if i.startswith("warning")])


class PortalSchedulePage(unittest.TestCase):
    HK1 = {"semesterId": "2026-2027__hk1", "academicYear": "2026-2027", "semesterType": "1"}
    HK2 = {"semesterId": "2026-2027__hk2", "academicYear": "2026-2027", "semesterType": "2"}

    def test_week_one_of_another_term_is_refused(self):
        r = js(f"{SI}console.log(JSON.stringify([S.weekStartFits('2026-12-28',{json.dumps(self.HK1)}),S.weekStartFits('2026-12-28',{json.dumps(self.HK2)}),S.weekStartFits('2026-08-17',{json.dumps(self.HK1)})]))")
        self.assertEqual(r, [False, True, True])

    def test_timetable_page_with_nbsp_cells(self):
        cells = lambda n, on: "\t".join("x" if i in on else "\u00a0" for i in range(1, n + 1))
        text = ("Tuần 1 bắt đầu từ 28-12-2026\nThứ\tMã học phần\tNhóm học phần\tSĩ số\tTên học phần\tBuổi\tTiết học\tTên cán bộ\tTên phòng\tTuần\n"
                + "\t".join(map(str, [*range(1, 16), *range(1, 20)])) + f"\n2\t31109902\t24-0101\t61\tMôn thử A\tChiều\t{cells(15, {11, 12})}\tGiảng viên A\tB3-201\t{cells(19, {4, 5, 19})}\n")
        r = js(f"{SI}const j=S.readSchedule(S.pastedRows({json.dumps(text)}),'timetable');console.log(JSON.stringify([j.rows,j.meta,S.semesterOfCodes(j.rows,[{{courseCode:'31109902',semesterId:'2026-2027__hk1'}}])]))")
        self.assertEqual((r[0][0]["thu"], r[0][0]["tiet"], r[0][0]["tuan"], r[0][0]["phong"]), (2, [11, 12], [4, 5, 19], "B3-201"))
        self.assertEqual((r[1]["week_start"], r[2]), ("2026-12-28", "2026-2027__hk1"))

    def test_exam_page(self):
        text = ("Lịch thi Năm học: 2026-2027 Học kỳ: 1\nLịch thi Học kỳ THU Năm 2026\nStt\tMã học phần\tTên học phần\tHình thức thi\t\u00a0\tNgày thi\tBuổi thi\tNhóm học phần\tNhóm thi\tTên phòng thi\tĐã đăng ký hoãn thi ngày\tLý do\n"
                "1\t31109902\tMôn thử A\tTự luận\t13:30\t07-12-2026\tChiều\t26-0101\t1\tB3-102\t\t\nDanh sách học phần Khoa bố trí\n1\t31109903\tMôn thử B\t24-0101\t2\t\n")
        r = js(f"{SI}console.log(JSON.stringify(S.readSchedule(S.pastedRows({json.dumps(text)}),'exam')))")
        self.assertEqual(len(r["rows"]), 1)
        x = r["rows"][0]
        self.assertEqual((x["iso_date"], x["gio"], x["phong"], x["hinh_thuc"], x["nhom"], x["nhom_thi"]), ("2026-12-07", "13:30", "B3-102", "Tự luận", "26-0101", "1"))
        self.assertEqual((r["meta"]["nam_hoc"], r["meta"]["hoc_ky"]), ("2026-2027", "1"))


if __name__ == "__main__":
    unittest.main()
