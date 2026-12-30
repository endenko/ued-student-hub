"""Quét lại ảnh thì sửa buổi cũ chứ không thêm buổi chồng giờ. Luật nằm ở static/app/scan-merge.js."""
import json
import pathlib
import shutil
import subprocess
import unittest

ROOT = pathlib.Path(__file__).resolve().parents[1]


def run(body: str):
    code = f"import * as m from {json.dumps((ROOT / 'static/app/scan-merge.js').as_uri())};console.log(JSON.stringify((() => {{{body}}})()));"
    done = subprocess.run(["node", "--input-type=module", "-e", code], capture_output=True, text=True, timeout=60)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


SAVED = """const saved = (o) => ({timetableId: 'a', courseCode: '31721088', courseName: 'Ngữ văn', weekday: 2, startTime: '07:00', endTime: '09:45',
    classroom: 'A5-301', courseGroup: '26-0108', studyWeeks: [1, 2, 3], ...o});
const row = (o) => ({ma_hp: '31721088', ten_mon: 'Ngữ văn', thu: 2, start: '07:00', end: '09:45', phong: 'A5-301', nhom: '26-0108', tuan: [1, 2, 3], ...o});
const states = (kind, old, rows) => { const p = m.planMerge(kind, old, rows); return [p.rows.map((x) => x.state), p.left.length]; };"""


@unittest.skipUnless(shutil.which("node"), "cần node")
class ScanMergeTests(unittest.TestCase):
    def test_timetable(self):
        cases = {
            "giống hệt": ("[saved()]", "[row()]", [["same"], 0]),
            "lần trước đọc thiếu tuần": ("[saved({studyWeeks: [1]})]", "[row()]", [["update"], 0]),
            "lần trước sai phòng và tiết": ("[saved({classroom: 'AS-301', startTime: '07:50'})]", "[row()]", [["update"], 0]),
            "khác thứ là buổi khác": ("[saved({weekday: 4})]", "[row()]", [["new"], 1]),
            "đổi phòng giữa kỳ, tuần không chung": ("[saved({studyWeeks: [4, 5]})]", "[row()]", [["new"], 1]),
            "sáng và chiều cùng ngày": ("[saved({startTime: '13:00', endTime: '14:45'})]", "[row()]", [["new"], 1]),
            "một dòng đọc hai lần": ("[]", "[row(), row()]", [["new", "same"], 0]),
            "môn khác còn lại từ lần quét sai": ("[saved(), saved({courseCode: '99999999'})]", "[row()]", [["same"], 1]),
            "hai dòng không cùng sửa một buổi": ("[saved({studyWeeks: [1, 5]})]", "[row({tuan: [1, 2]}), row({tuan: [5, 6]})]", [["update", "new"], 0]),
        }
        for name, (old, rows, want) in cases.items():
            with self.subTest(name):
                self.assertEqual(run(f"{SAVED} return states('timetable', {old}, {rows});"), want)

    def test_exam(self):
        exam = "const old = {examId: 'e', courseCode: '1', examType: 'Cuối kỳ', examDate: '2027-01-20', startTime: '13:30', classroom: 'B2-207'};"
        for row, want in (("{ma_hp: '1', ngay: '20-01-2027', gio: '13:30', phong: 'B2-207'}", "same"), ("{ma_hp: '1', ngay: '20-01-2027', gio: '13:30', phong: ''}", "same"),
                          ("{ma_hp: '1', iso_date: '2027-01-21', gio: '13:30', phong: 'B2-207'}", "update"), ("{ma_hp: '1', ky_thi: 'Giữa kỳ', iso_date: '2026-11-01', gio: '07:30'}", "new")):
            with self.subTest(row):
                self.assertEqual(run(f"{SAVED}{exam} return states('exam', [old], [{row}])[0];"), [want])

    def test_transcript_gets_new_scores(self):
        old = "const old = {recordId: 's', courseCode: '1', attemptNumber: 1, score10: null, letterGrade: '', courseStatus: 'in_progress', note: 'giữ'};"
        self.assertEqual(run(f"{SAVED}{old} return states('transcript', [old], [{{ma_hp: '1', diem_10: 8.2, diem_he_4: 'B'}}])[0];"), ["update"])
        self.assertEqual(run(f"{SAVED}{old} return states('transcript', [{{...old, score10: 8.2, letterGrade: 'B'}}], [{{ma_hp: '1', diem_10: null, diem_he_4: ''}}])[0];"), ["same"])
        self.assertEqual(run(f"{SAVED}{old} return states('transcript', [old], [{{ma_hp: '1', lan: 2, diem_10: 7}}])[0];"), ["new"])
        self.assertEqual(run(f"{old} return m.updated('transcript', old, {{recordId: 'moi', score10: 8.2, letterGrade: 'B', courseCode: ''}});"),
                         {"recordId": "s", "courseCode": "1", "attemptNumber": 1, "score10": 8.2, "letterGrade": "B", "courseStatus": "in_progress", "note": "giữ"})

    def test_clash_inside_one_photo(self):
        self.assertEqual(run(f"{SAVED} return m.clashesInside([row(), row({{ma_hp: '2', ten_mon: 'Toán', start: '08:00', end: '08:50'}}), row({{ma_hp: '3', ten_mon: 'Lý', tuan: [9]}})]);"), ["Toán", "Ngữ văn", ""])
        self.assertEqual(run(f"{SAVED} return m.clashesInside([row(), row({{ten_mon: 'Toán', _include: false}})]);"), ["", ""])


if __name__ == "__main__":
    unittest.main()
