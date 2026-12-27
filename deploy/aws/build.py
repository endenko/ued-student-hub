"""Overlay the UEDCalculate sources on the matching staging dependency ZIPs.
Run in a private build folder containing the two original Lambda archives.
No seed operations or .env files are included in a release.
"""
import ast
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

root = Path(__file__).resolve().parents[2]
def src(name):
    return (root / name).read_text(encoding="utf-8-sig")

app = src('app.py')
def section(start, end):
    i = app.index(start)
    return app[i:app.index(end, i)]

def build(kind, files):
    original, = Path.cwd().glob("ued-grade-staging-" + kind + "-*.zip")
    with ZipFile(original) as old, ZipFile(kind + ".zip", "w", ZIP_DEFLATED) as out:
        assert "integrations/cloud_jobs.py" in old.namelist()
        assert not any(Path(x).name == ".env" for x in old.namelist())
        for item in old.infolist():
            if item.filename not in files and not item.filename.endswith(".pyc"):
                out.writestr(item, old.read(item))
        for name, data in files.items():
            if name.endswith('.py'):
                ast.parse(data, name)
            out.writestr(name, data)
    with ZipFile(kind + ".zip") as check:
        assert sum(x.file_size for x in check.infolist()) < 250 * 1024**2
        print(kind, Path(kind + ".zip").stat().st_size, "bytes")

# Use Lambda's system CA trust store for PyMongo, leaving TLS verification on.
database = src("db.py").replace("import certifi\n","").replace("tlsCAFile=certifi.where(),","maxPoolSize=5,")
database = database[:database.index("def seed_from_csv")] + database[database.index("def all_subjects"):]
database += '''
os.environ["MONGODB_ALLOW_FALLBACK"] = "0"
os.environ["MONGODB_DB_NAME"] = "ued_grade"
if not get_mongo_uri():
    raise RuntimeError("Missing Atlas configuration")
mongo = get_mongo_db
'''
common = {n + ".py": src(n + ".py") for n in ("utils","regulations","schedule_ocr","ocr_summary")}
common["db.py"] = database
web = dict(common)
for name in ("advising","solver","api_v2","calendar_feed","newsfeed","export_xlsx","roadmap","ke_hoach","hub"):
    web[name + ".py"] = src(name + ".py")
web["data/ke_hoach_dao_tao.json"] = src("data/ke_hoach_dao_tao.json")
for name in ("templates/xac-nhan.html","static/data/faq.json","static/data/procedures.json"):
    web[name] = src(name)
web["app.py"] = (
    section("import os\n", "@app.route('/')").replace("import ocr_queue\n","").replace("from ocr import engines\n","")
    + src("deploy/aws/routes.py") + "\n"
    + section("@app.route('/api/stats')","def _run_ocr_file")
    + section("@app.errorhandler(RateLimitExceeded)", "def _save_upload")
    + section("@app.route('/api/ocr/timetable'", "@app.route('/legacy')")
    + section("@app.route('/api/process_ocr'", "@app.route('/api/scan_detail_score'")
    + section("@app.route('/api/academics'", "db.connect_mongo()")
)
web["lambda_api/web.py"] = '''
import os
os.environ["UPLOAD_FOLDER"] = "/tmp/uploads"
from apig_wsgi import make_lambda_handler
from app import app
handler = make_lambda_handler(app, binary_support=True)
'''
worker = dict(common)
for f in ["ocr/engines.py","ocr/prepare.py"]:
    worker[f] = src(f)
worker["ocr/pipeline.py"] = '''
import os, re, db, regulations, schedule_ocr, ocr_summary
os.environ.setdefault("RAPID_LIMIT_SIDE","1440")
from ocr import engines
from utils import no_accent_vietnamese, normalize
from rapidfuzz import fuzz, process
''' + section("def _x_overlap", "@app.route('/')") + section("def _run_ocr_file","ocr_queue.queue.set_runner").replace(
    "        norm_mode = (mode",'''        if mode == "detail":
            text = " ".join(w["text"] for w in engines.computer_words(path))
            scores = {}
            for key, label in (("bp","bộ phận"),("gk","giữa kỳ")):
                m = re.search(label + r"[^0-9]*([0-9]+[.,][0-9]+)", text, re.I)
                scores[key] = float(m[1].replace(",", ".")) if m else None
            return {"success": any(v is not None for v in scores.values()), "error": "Không tìm thấy điểm", **scores}
        norm_mode = (mode''')
if __name__ == "__main__":
    build("Web", web)
    build("Worker", worker)
