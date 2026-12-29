"""Regression tests without live MongoDB, external sites or student records."""
import os
from unittest.mock import patch, Mock

from app import app
import db
import ocr_summary
import schedule_ocr


def test_personal_backup_is_private_and_never_uses_local_fallback():
    client = app.test_client()
    key = "x" * 40
    auth = {"Authorization": "Bearer " + key}
    url = "/api/personal/backup"
    with patch.dict(os.environ, UED_OWNER_TOKEN=""):
        assert client.post(url, json={}).status_code == 503
    with patch.dict(os.environ, UED_OWNER_TOKEN=key), patch.object(db, "db_status") as status:
        assert client.post(url, json={}).status_code == 403
        status.return_value = {"backend": "memory_mongo_fallback"}
        assert client.post(url, json={}, headers=auth).status_code == 503
        status.return_value = {"backend": "mongodb_atlas"}
        with patch.object(db, "get_collection") as collection:
            snapshot = {"app": "UED Calculate", "stores": {"timetables": []}}
            result = client.post(url, json={"action": "save", "snapshot": snapshot}, headers=auth)
            assert result.status_code == 200
            update = collection.return_value.update_one.call_args.args[1]["$push"]["history"]
            assert update["$slice"] == -2
            collection.return_value.find_one.return_value = {"history": update["$each"]}
            download = client.post(url, json={"action": "download"}, headers=auth)
            assert download.json == snapshot and download.cache_control.no_store
            assert client.post(url, json={"action": "download", "previous": True}, headers=auth).status_code == 404


def test_course_pagination_and_profiles():
    collection = Mock()
    collection.find.return_value = [
        dict(ma_hp=str(10000000+i), ten_mon="Học phần "+str(i), tin_chi=2, nganh=str(n))
        for i in range(106) for n in range(7)]
    with patch.object(db, "get_collection", return_value=collection):
        total, results = db.query_courses(q="hoc phan", offset=100)
        assert total == 106 and len(results) == 6
        assert len(results[0]["programs"]) == 7
        assert db.query_courses(q="10000007")[0] == 1


def test_grid_with_repeated_subject_and_exception_week(tmp_path):
    import cv2
    from PIL import Image, ImageDraw
    image = Image.new("RGB", (1780, 180), "white")
    draw = ImageDraw.Draw(image)
    x = 20
    cells = []
    for width in [86,105,130,44,383,46]+[21]*15+[115,82]+[22]*19:
        cells.append(x+width//2)
        draw.rectangle((x,40,x+width-2,78),fill=(40,96,160))
        x += width
    words = [dict(text="Tuần 1 bắt đầu từ 28-12-2026", x=140, y=15)]
    for y, week, room in [(88,1,"A5-404A"),(108,11,"B1.102")]:
        for i,text in [(0,"6"),(1,"31221045"),(2,"23-0101"),(3,"35"),(4,"Học phần"),(22,room)]:
            words.append(dict(text=text,x=cells[i],y=y))
        for i in [9,10,11,22+week]:
            draw.text((cells[i]-3,y-5),"x",fill="black")
    file = str(tmp_path/"grid.png")
    image.save(file)
    result = schedule_ocr.parse_portal_grid(schedule_ocr.measure_portal_grid(cv2.imread(file), words), words, "timetable")
    assert result["week_start"] == "2026-12-28"
    assert [(r["phong"],r["tuan"],r["start"],r["end"]) for r in result["rows"]] == [
        ("A5-404A",[1],"09:40","12:15"),("B1.102",[11],"09:40","12:15")]
    assert ocr_summary.detect_screenshot_type([dict(text="31221045 31231016 × × × × × ×")])["detected_mode"]=="timetable"
