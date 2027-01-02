"""Lịch 7 ngày tới, nhận chương trình đào tạo và kế hoạch tín chỉ của sinh viên."""
import json
import os
import subprocess
import unittest

import app as app_mod


def js(code, tz="Asia/Ho_Chi_Minh"):
    out = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, encoding="utf-8", env={**os.environ, "TZ": tz})
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


SEM = {"semesterId": "s1", "weekStartDate": "2026-08-17", "totalWeeks": 16, "academicYear": "2026-2027", "semesterType": "1"}


def lesson(i, day, start, end, weeks=()):
    return {"timetableId": i, "semesterId": "s1", "courseName": f"Môn {i}", "weekday": day, "startTime": start, "endTime": end, "studyWeeks": list(weeks)}


def agenda(now, **data):
    data = {"classes": [], "exams": [], "reminders": [], "sem": SEM, **data}
    return js("import {buildAgenda,nextClass} from './static/app/hub/agenda.js';"
              f"const d={json.dumps(data, ensure_ascii=False)};d.now=new Date('{now}');const a=buildAgenda(d);"
              "const n=nextClass(d.classes,d.sem,d.now);const id=(x)=>x.id;"
              "console.log(JSON.stringify({days:a.days.map(x=>[x.title,x.items.map(id)]),overdue:a.overdue.map(id),later:a.later.map(id),next:n&&[n.timetableId,n.date,n.state]}))")


class AgendaTests(unittest.TestCase):
    def test_local_date_before_seven_in_the_morning(self):
        # 6 giờ sáng ở Việt Nam vẫn là ngày hôm trước theo UTC.
        self.assertEqual(js("import {localIso} from './static/app/hub/agenda.js';console.log(JSON.stringify(localIso(new Date('2026-10-14T06:00:00'))))"), "2026-10-14")

    def test_seven_days_sorted_with_overdue_and_later(self):
        r = agenda("2026-10-14T10:00:00",
                   classes=[lesson("a", 4, "07:00", "09:40"), lesson("b", 4, "13:00", "15:40", [9]), lesson("c", 5, "07:00", "08:45", [3])],
                   exams=[{"examId": "e1", "examDate": "2026-10-16", "startTime": "07:30"}, {"examId": "e2", "examDate": "2026-10-21", "startTime": "07:30"},
                          {"examId": "e3", "examDate": "2026-10-15", "startTime": "07:30", "status": "completed"}],
                   reminders=[{"reminderId": "t1", "title": "x", "dueDate": "2026-10-13T23:59"}, {"reminderId": "t2", "title": "y", "dueDate": "2026-10-16T06:00"}])
        self.assertEqual(r["days"], [["Hôm nay", ["a", "b"]], ["Thứ Sáu 16/10", ["t2", "e1"]]])
        self.assertEqual((r["overdue"], r["later"]), (["t1"], ["e2"]))
        self.assertEqual(r["next"], ["b", "2026-10-14", "next"])

    def test_no_class_before_or_after_the_semester(self):
        cl = [lesson("a", 4, "07:00", "09:40")]
        self.assertEqual(agenda("2026-08-10T08:00:00", classes=cl)["next"], ["a", "2026-08-19", "next"])
        self.assertIsNone(agenda("2026-12-28T08:00:00", classes=cl)["next"])
        self.assertEqual(agenda("2026-10-14T08:00:00", classes=cl)["next"][2], "now")

    def test_countdown_counts_calendar_days(self):
        r = js("globalThis.window={};const R=Date;const at=new R('2026-12-28T15:40:00').getTime();"
               "globalThis.Date=class extends R{constructor(...a){a.length?super(...a):super(at)}static now(){return at}};"
               "const {formatCountdown:f}=await import('./static/app/ui.js');"
               "console.log(JSON.stringify([f('2026-12-30','07:30'),f('2027-01-03','13:30'),f('2026-12-29','07:30'),f('2026-12-28','16:10'),f('2026-12-28','15:00')].map(x=>x.past?'past':x.label+x.unit)))")
        self.assertEqual(r, ["2NGÀY", "6NGÀY", "15GIỜ", "30PHÚT", "past"])

    def test_exams_close_together(self):
        ex = [{"examId": i, "examDate": d, "startTime": "07:30"} for i, d in enumerate(["2026-12-30", "2026-12-31", "2027-01-05", "2027-01-05"])]
        r = js("import {tightExams} from './static/app/hub/agenda.js';"
               f"console.log(JSON.stringify(tightExams({json.dumps(ex)},new Date('2026-12-28T08:00:00')).map(x=>[x.a.examId,x.b.examId,x.gap])))")
        self.assertEqual(r, [[0, 1, 1], [2, 3, 0]])


class StudyPathTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = app_mod.app.test_client()
        cls.programs = cls.client.get("/api/programs").get_json()

    def match(self, **profile):
        return js("import {matchProgram} from './static/app/hub/study-path.js';"
                  f"console.log(JSON.stringify(matchProgram({json.dumps(profile, ensure_ascii=False)},{json.dumps(self.programs, ensure_ascii=False)})))")

    def test_program_follows_major_and_cohort(self):
        self.assertEqual(self.match(major="Sư phạm Tin học", cohort="K2024"), "Sư phạm Tin học (khóa 2024)")
        self.assertEqual(self.match(major="sư phạm tin học", cohort="K2022"), "Sư phạm Tin học")
        self.assertEqual(self.match(major="Sư phạm Toán học", cohort="K2023", programId="Sư phạm Tin học"), "Sư phạm Tin học")
        self.assertEqual(self.match(major="Tin học", cohort="K2024"), "")
        self.assertEqual(self.match(major="", cohort="K2024"), "")

    def test_next_term_and_number(self):
        r = js("import {nextTerm,termNumber} from './static/app/hub/study-path.js';"
               "const a=nextTerm({academicYear:'2026-2027',semesterType:'1'}),b=nextTerm({academicYear:'2026-2027',semesterType:'he'});"
               "console.log(JSON.stringify([a,b,termNumber('K2024',a),termNumber('K2024',b),termNumber('',a)]))")
        self.assertEqual(r, [{"type": "2", "academicYear": "2026-2027"}, {"type": "1", "academicYear": "2027-2028"}, 6, 7, None])

    def plan(self, **kw):
        body = {"nganh": "Sư phạm Tin học (khóa 2024)", "cohort": "K2024", "target_credits": 18, "courses": [], "next_semester_type": "2",
                "next_academic_year": "2026-2027", "current_semester_no": 6, **kw}
        r = self.client.post("/api/academic/planner/recommend", json=body)
        self.assertEqual(r.status_code, 200)
        return r.get_json()

    def test_limits_follow_the_cohort(self):
        old, new = self.plan(target_credits=30), self.plan(target_credits=30, cohort="K2025")
        self.assertEqual((old["target_credits"], new["target_credits"]), (25, 20))
        self.assertTrue(all(s["credits"] <= 20 for s in new["auto_schedule"]))

    def test_real_semester_names_and_summer_after_term_two(self):
        labels = [(s["semester_type"], s["academic_year"]) for s in self.plan(include_summer=True)["auto_schedule"]][:4]
        self.assertEqual(labels, [("2", "2026-2027"), ("he", "2026-2027"), ("1", "2027-2028"), ("2", "2027-2028")])

    def test_internship_and_thesis_come_last_and_nothing_is_lost(self):
        for nganh in [p["nganh"] for p in self.programs]:
            with self.subTest(nganh):
                r = self.plan(nganh=nganh, current_semester_no=1)
                sems = r["auto_schedule"]
                self.assertEqual(r["unplaced"], 0)
                for i, s in enumerate(sems[:3]):
                    late = [c["ten_mon"] for c in s["courses"] if not c.get("hoc_ky") and "khóa luận tốt nghiệp" in c["ten_mon"].lower()]
                    self.assertEqual(late, [], f"{s['label']} có khóa luận")


if __name__ == "__main__":
    unittest.main()
