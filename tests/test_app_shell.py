"""Danh sách tệp mở app phải khớp mã nguồn, vì service worker mở app từ bản lưu và không hỏi lại máy chủ từng tệp."""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
import build_shell  # noqa: E402

import app as server  # noqa: E402


def test_lists_are_fresh():
    for file, text in build_shell.built().items():
        assert file.read_text() == text, f"{file.name} cũ rồi, chạy: python scripts/build_shell.py"


def test_every_listed_file_is_served():
    client = server.app.test_client()
    sw = (ROOT / "static/sw.js").read_text()
    urls = re.findall(r"^    '(/[^']*)',$", sw, re.M)
    assert len(urls) > 80
    for url in urls:
        assert client.get(url).status_code == 200 or url in ("/offline.html",), url


def test_every_icon_exists():
    known = set(re.findall(r"^'([a-z0-9-]+)':", (ROOT / "static/app/icons.js").read_text(), re.M))
    for file in [ROOT / "templates/index.html", *(ROOT / "static/app").rglob("*.js")]:
        for name in re.findall(r"""\bicon\('([a-z0-9-]+)'|data-lucide="([a-z0-9-]+)"|\b(?:ic|icon): '([a-z0-9-]+)'""", file.read_text()):
            name = next(filter(None, name))
            assert name in known, f"{file.name}: thiếu biểu tượng {name}, chạy: node scripts/build-icons.mjs"


def test_static_files_can_stay_at_the_edge():
    client = server.app.test_client()
    assert "s-maxage" in client.get("/static/app/main.js").headers["Cache-Control"]
    assert "immutable" in client.get("/static/fonts/bvp-latin-400.woff2").headers["Cache-Control"]
    assert client.get("/sw.js").headers["Cache-Control"] == "no-cache"
