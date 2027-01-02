import subprocess
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize("script", ["schedule_check.mjs", "student_check.mjs", "notify_check.mjs", "quick_check.mjs", "team_check.mjs", "events_check.mjs", "sync_check.mjs", "study_check.mjs"])
def test_student_logic(script):
    """Cùng một mã mà ứng dụng chạy, gọi bằng node với giờ Việt Nam."""
    import os
    run = subprocess.run(["node", f"tests/{script}"], cwd=ROOT, capture_output=True, text=True, env={**os.environ, "TZ": "Asia/Bangkok"})
    assert run.returncode == 0, run.stderr[-2000:]


def test_planner_counts_each_course_once():
    """Học cải thiện không cộng tín chỉ hai lần, môn đã đạt không còn nằm trong danh sách phải học lại."""
    from app import app
    row = lambda name, letter, score, lan=1, **k: {"ma_hp": name, "ten_mon": name, "tin_chi": 3, "diem_he_4": letter, "diem_10": score, "lan": lan, **k}
    data = app.test_client().post("/api/academic/planner/recommend", json={"cohort": "2023", "courses": [
        row("Triết học", "F", 2.0), row("Triết học", "C", 6.0, 2), row("Đại số", "D", 4.5), row("Đại số", "B", 7.5, 2),
        row("Giải tích", "F", 3.0), row("Giáo dục thể chất 1", "A", 9.0)]}).get_json()
    assert data["summary"]["completed_credits"] == 6
    assert ["Giải tích"] == [x["ten_mon"] for x in data["recommendations"]["retake_failed"]]
    assert "Đại số" not in str(data["recommendations"]["gpa_boost_candidates"])


def test_pass_only_course_needs_a_passing_score():
    import roadmap
    assert roadmap.course_passed({"pass_only": True, "diem_10": 6})
    assert roadmap.course_passed({"pass_only": True, "diem_he_4": "P"})
    assert not roadmap.course_passed({"pass_only": True, "diem_10": 3})
    assert not roadmap.course_passed({"pass_only": True, "diem_he_4": "F"})
