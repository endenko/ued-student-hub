"""Bảng điểm và trợ lý trên máy sinh viên: tìm lỗi nhập, học cải thiện, đọc bảng điểm dán vào, hiểu câu hỏi."""
import json
import unittest

from tests.test_hub_risk import course, js

GI = "import * as G from './static/app/hub/grade-insights.js';"
TI = "import * as T from './static/app/hub/transcript-import.js';"
BRAIN = ("import fs from 'fs';import {respond} from './static/app/hub/assistant-brain.js';"
         "import {assessRisk} from './static/app/hub/risk-engine.js';")
P = {"cohort": "K2024", "programCredits": 130}


def grades(code, rows, profile=P):
    return js(f"{GI}const rows={json.dumps(rows, ensure_ascii=False)},o=G.optionsOf({json.dumps(profile)});console.log(JSON.stringify({code}))")


def named(i, name, year, term, score, credits=3, **kw):
    return {**course(i, year, term, score, credits, **kw), "courseName": name}


class GradeInsightTests(unittest.TestCase):
    def test_clean_transcript_has_no_issue(self):
        rows = [course(i, "2025-2026", "1", 8.0, letter="B+") for i in range(4)]
        self.assertEqual(grades("G.checkGrades(rows,o)", rows), [])

    def test_common_entry_mistakes_are_found_with_a_fix(self):
        rows = [course(1, "2025-2026", "1", 75), course(2, "2025-2026", "1", 8.0, letter="C"),
                course(3, "2025-2026", "1", 7.0, letter="B"), {**course(3, "2025-2026", "1", 7.0, letter="B"), "recordId": "r3b"},
                named(4, "Giáo dục thể chất 1", "2025-2026", "1", 9.0, 1, letter="A")]
        issues = {i["id"]: i for i in grades("G.checkGrades(rows,o)", rows)}
        self.assertLessEqual({"score-range", "letter", "duplicate", "condition"}, set(issues))
        self.assertEqual(issues["letter"]["fix"]["put"][0]["letterGrade"], "B+")
        self.assertEqual(issues["duplicate"]["fix"]["remove"], ["r3b"])

    def test_teaching_method_course_is_not_a_condition_course(self):
        rows = [named(1, "Phương pháp dạy học Giáo dục thể chất", "2025-2026", "1", 8.0, letter="B+")]
        self.assertEqual(grades("G.checkGrades(rows,o)", rows), [])

    def test_retake_uses_best_mark_and_ranks_by_gain(self):
        rows = [course(1, "2025-2026", "1", 5.0, 3), course(2, "2025-2026", "1", 7.0, 3), course(3, "2025-2026", "1", 9.0, 3)]
        r = grades("(()=>{const x=G.improveOptions(rows,o);return {base:x.base.cpa,l:x.list.map(i=>[i.course.recordId,i.cpaAfter])}})()", rows)
        self.assertEqual(r["base"], 2.83)
        self.assertEqual(r["l"], [["r1", 3.67], ["r2", 3.17]])

    def test_plan_stops_before_five_percent_retake_limit(self):
        rows = [course(i, "2025-2026", "1", 5.5, 3) for i in range(8)]
        r = grades("(()=>{const p=G.planForTarget(rows,o,3.6);return {c:p.improve.credits,reached:p.improve.reached,left:p.retakeLeft}})()", rows)
        self.assertEqual(r, {"c": 6, "reached": False, "left": 6})

    def test_what_if_fills_a_running_course_without_counting_a_retake(self):
        rows = [course(1, "2025-2026", "1", 7.0), course(2, "2025-2026", "2", None, status="in_progress")]
        r = grades("(()=>{const w=G.whatIf(rows,[{course:rows[1],letter:'A'}],o);return [w.base.cpa,w.after.cpa,w.after.retakeCreditsSecond]})()", rows)
        self.assertEqual(r, [3.0, 3.5, 0])

    def test_component_marks(self):
        r = js(GI + "console.log(JSON.stringify([G.combineParts([{weight:20,score:8},{weight:30,score:7},{weight:50,score:8.5}]).letter,"
                    "G.combineParts([{weight:20,score:8},{weight:30,score:7}]).error]))")
        self.assertEqual(r[0], "B+")
        self.assertIn("50%", r[1])


class TranscriptImportTests(unittest.TestCase):
    def read(self, text):
        return js(f"{TI}console.log(JSON.stringify(T.readTranscript(T.textToRows({json.dumps(text)}),{{rule:'qd1586',fallback:{{semesterId:'2025-2026__hk1',academicYear:'2025-2026',semesterType:'1'}}}})))")["courses"]

    def test_pasted_table_with_terms(self):
        rows = self.read("Học kỳ 1 năm học 2024-2025\nSTT\tMã HP\tTên học phần\tSố TC\tĐiểm 10\tĐiểm chữ\n"
                         "1\t00101201\tGiải tích 1\t3\t7,5\tB\n2\t00101215\tTiếng Anh I\t4\t8,2\tB+\nTổng số tín chỉ\t\t\t7\t\t\n")
        self.assertEqual([(c["courseName"], c["credits"], c["score10"], c["semesterId"]) for c in rows],
                         [("Giải tích 1", 3, 7.5, "2024-2025__hk1"), ("Tiếng Anh I", 4, 8.2, "2024-2025__hk1")])

    def test_numbers_in_a_course_name_are_not_credits(self):
        c = self.read("Giải tích 1 3 7,5")[0]
        self.assertEqual((c["courseName"], c["credits"], c["score10"]), ("Giải tích 1", 3, 7.5))

    def test_older_attempt_added_later_is_numbered_first(self):
        r = js(f"{TI}const old={json.dumps([course(1, '2025-2026', '2', 8.0)])},n={json.dumps([course(1, '2024-2025', '1', 3.0)])};n[0].recordId='';"
               "const m=T.mergeTranscript(n,old);console.log(JSON.stringify(m.map(x=>[x.action,x.course.attemptNumber])))")
        self.assertEqual(r, [["add", 1]])


ROWS = [named(1, "Giải tích 1", "2025-2026", "1", 6.2, letter="C"), named(2, "Triết học Mác – Lênin", "2025-2026", "1", 5.2, letter="D+"),
        named(3, "Lập trình Java", "2025-2026", "2", 8.2, 4, letter="B+"), named(4, "Nhập môn lập trình", "2025-2026", "1", 8.6, letter="A"),
        named(5, "Xác suất thống kê", "2026-2027", "1", None, status="in_progress"), named(6, "Tiếng Anh II", "2026-2027", "1", None, 4, status="in_progress"),
        named(7, "Đại số tuyến tính", "2025-2026", "1", 7.5, letter="B")]
SEM = {"semesterId": "2026-2027__hk1", "semesterType": "1", "weekStartDate": "2026-09-07", "totalWeeks": 19}
TABLE = [{"semesterId": SEM["semesterId"], "courseName": "Xác suất thống kê", "weekday": 3, "startTime": "08:50", "endTime": "11:40", "classroom": "D3-101", "studyWeeks": []}]
EXAMS = [{"examId": "e1", "courseName": "Xác suất thống kê", "examDate": "2026-12-30", "startTime": "07:30", "classroom": "D5-104", "status": "upcoming"}]


def chat(*questions, rows=ROWS):
    data = {"courses": rows, "profile": P, "semester": SEM, "timetables": TABLE, "exams": EXAMS,
            "attendance": [{"courseName": "Tiếng Anh II", "credits": 4, "absences": [{"periods": 3}]}],
            "reminders": [{"reminderId": "r1", "title": "Nộp Lab 4", "dueDate": "2026-12-30T20:00"}], "flashcards": [{"cardId": "f1"}],
            "expenses": [{"kind": "out", "amount": 50000, "date": "2026-12-27"}], "budget": 1000000}
    return js(f"{BRAIN}const x={json.dumps(data, ensure_ascii=False)};x.now=new Date('2026-12-28T10:00:00');const d={{...assessRisk(x),...x}};let c={{}};"
              f"console.log(JSON.stringify({json.dumps(questions, ensure_ascii=False)}.map(q=>{{const r=respond(q,d,c);c=r?.ctx||{{}};return r?[r.intent,r.text,r.actions.map(a=>a.label)]:null}})))")


class AssistantBrainTests(unittest.TestCase):
    def test_personal_questions_reach_the_right_answer(self):
        cases = {
            "CPA của em bao nhiêu?": ("cpa", "CPA của bạn là"), "cpa em đc bn r": ("cpa", "CPA của bạn là"),
            "7,8 là điểm gì": ("convert", "7,8 là B,"), "8.4 có được A không": ("convert", "A cần từ 8,5"), "B+ là mấy điểm": ("convert", "từ 8,0 đến 8,4"),
            "quá trình 8 giữa kỳ 7 cần thi bao nhiêu để được B+": ("parts", "từ 8,5"), "qt 9 gk 8 ck 7 thì được mấy điểm": ("parts", "7,7, tức B"),
            "điểm môn java bao nhiêu": ("grade", "Lập trình Java: B+"), "em nên học lại môn nào": ("improve", "Triết học"),
            "học lại môn giải tích thì tăng bao nhiêu": ("improve", "Giải tích 1 đang là C"), "nếu xác suất được A thì CPA bao nhiêu": ("whatif", "tăng"),
            "nếu kỳ này toàn A thì sao": ("whatif", "A thì CPA là"), "em muốn ra trường loại giỏi": ("goal", "3,2"), "em còn nợ môn nào không": ("debts", "không nợ"),
            "em có được học bổng không": ("scholarship", "GPA học kỳ 2"), "em có bị cảnh báo không": ("risk", "chưa thuộc diện"), "8,5 là chữ gì": ("convert", "8,5 là A"), "tuần này học gì": ("timetable", "Thứ Ba 29/12"),
            "ngày 5/1 em học gì": ("timetable", "05/01/2027"), "ngày 5 tháng 1 em có lịch gì": ("timetable", "D3-101"), "hôm qua em học gì": ("timetable", "27/12/2026"),
            "deadline sắp tới": ("todo", "Nộp Lab 4: 30/12/2026 lúc 20:00"), "hôm nay có việc gì cần làm": ("todo", "Gần nhất là"), "tháng này em tiêu bao nhiêu": ("money", "đã chi 50.000 đ"),
            "em còn bao nhiêu tiền": ("money", "Còn lại 950.000 đ"), "hôm nay em cần ôn gì": ("review", "1 thẻ nhớ"), "phòng D5-104 ở đâu": ("room", "Tầng 1"), "gpa kỳ trước": ("semester", "3,50"),
            "em còn bao nhiêu tín chỉ": ("credits", "/130"), "ngày mai em học gì": ("timetable", "D3-101"), "khi nào thi xác suất": ("exams", "30/12/2026"),
            "thi xac suat khi nao": ("exams", "D5-104"), "em được nghỉ mấy buổi tiếng anh 2 nữa": ("attendance", "còn được vắng 9"),
        }
        for (q, (intent, text)), got in zip(cases.items(), [chat(q)[0] for q in cases]):
            with self.subTest(q):
                self.assertIsNotNone(got)
                self.assertEqual(got[0], intent)
                self.assertIn(text, got[1])

    def test_debts_follow_the_warning_page(self):
        rows = [named(1, "Giải tích 1", "2025-2026", "1", 3.0, letter="F"), named(2, "Triết học", "2025-2026", "1", None, letter="P"), named(3, "Triết học", "2026-2027", "1", 2.0, letter="F"),
                {**named(4, "Giáo dục thể chất 1", "2025-2026", "1", None, 1, letter="F"), "passOnly": True}]
        text = chat("em nợ môn nào", rows=rows)[0][1]
        self.assertIn("2 môn chưa đạt, 4 tín chỉ", text)
        self.assertNotIn("Triết học", text)

    def test_general_questions_are_left_to_the_sourced_answers(self):
        for q, got in zip(GENERAL, chat(*GENERAL)):
            with self.subTest(q):
                self.assertIsNone(got)

    def test_follow_up_keeps_course_and_marks(self):
        r = chat("xstk cần thi bao nhiêu để được A", "quá trình 8 giữa kỳ 7", "còn được B thì sao")
        self.assertIn("chưa có điểm quá trình", r[0][1])
        self.assertIn("từ 9,5", r[1][1])
        self.assertIn("từ 6,5", r[2][1])
        r = chat("điểm môn java bao nhiêu", "còn môn triết thì sao")
        self.assertIn("Triết học Mác – Lênin: D+", r[1][1])

    def test_unclear_course_is_asked_not_guessed(self):
        self.assertEqual(chat("điểm lập trình bao nhiêu")[0][2], ["Lập trình Java", "Nhập môn lập trình"])

    def test_no_grades_says_so(self):
        for got in chat("CPA của em bao nhiêu?", "em nên học lại môn nào", "em muốn bằng giỏi", rows=[]):
            self.assertIn("chưa có bảng điểm", got[1])


GENERAL = ["Khi nào bị cảnh báo học tập?", "Học lại thì tính điểm nào?", "Điều kiện học bổng khuyến khích học tập?", "em bị ốm không đi thi được thì sao", "CPA là gì",
           "Mỗi học kỳ được đăng ký bao nhiêu tín chỉ?", "vắng bao nhiêu thì bị cấm thi", "đăng ký tối đa bao nhiêu tín chỉ", "dang ky toi da bao nhieu tin chi",
           "điểm rèn luyện bao nhiêu là khá", "Bảo lưu cần giấy tờ gì?", "thi hộ bị phạt thế nào", "phúc khảo điểm thi như thế nào", "Điểm học phần tính theo tỉ lệ nào?",
           "thời tiết hôm nay thế nào", "cần làm gì để tốt nghiệp", "em rớt môn thì phải làm gì", "tiêu chí rèn luyện bao nhiêu điểm", "sinh viên sư phạm được hỗ trợ bao nhiêu tiền", "ngày 31/2 em học gì"]


class KnowledgeTests(unittest.TestCase):
    def test_every_sample_question_finds_its_own_answer(self):
        bad = js("import fs from 'fs';import {buildIndex,search} from './static/app/hub/knowledge.js';const J=n=>JSON.parse(fs.readFileSync('static/data/'+n+'.json'));"
                 "const f=J('faq'),ix=buildIndex(f,J('procedures')),bad=[];for(const e of f.entries)for(const q of [e.question,...e.variants]){const h=search(ix,q,1)[0];if(h?.ref.id!==e.id||h.score<.5)bad.push(q)}"
                 "console.log(JSON.stringify(bad))")
        self.assertEqual(bad, [])

    def test_entries_have_source_and_known_route(self):
        with open("static/data/faq.json", encoding="utf-8") as fh:
            entries = json.load(fh)["entries"]
        self.assertEqual(len({e["id"] for e in entries}), len(entries))
        for e in entries:
            with self.subTest(e["id"]):
                self.assertTrue(e["source"])
                self.assertTrue(e["url"].startswith("https://") or e["source"] == "Hướng dẫn của ứng dụng")
                self.assertIn(e["route"], {"", "warnings", "grades", "simulator", "targets", "planner", "procedures", "drl", "study", "timetable", "settings"})


if __name__ == "__main__":
    unittest.main()
