"""Ghi danh sách tệp cần để mở app: thẻ modulepreload trong templates/index.html và danh sách lưu sẵn trong static/sw.js.

Chạy lại khi thêm, bớt tệp .js trong static/app hoặc khi tăng phiên bản: python scripts/build_shell.py
tests/test_app_shell.py báo lỗi nếu quên chạy.
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
HTML, SW = ROOT / "templates/index.html", ROOT / "static/sw.js"
IMPORT = re.compile(r"""^\s*(?:import|export)\b[^;'"`]*?from\s*['"](\.[^'"]+)['"]|^\s*import\s*['"](\.[^'"]+)['"]|\bimport\(\s*['"](\.[^'"]+)['"]\s*\)""", re.M)


def graph(html: str) -> list[str]:
    """Mọi mô-đun mà main.js kéo theo, đúng địa chỉ trình duyệt sẽ gọi (kể cả ?v=)."""
    todo = re.findall(r'<script type="module" src="([^"]+)"', html)
    seen: dict[str, None] = {}
    while todo:
        url = todo.pop(0)
        if url in seen:
            continue
        seen[url] = None
        path = ROOT / url.split("?")[0].lstrip("/")
        for found in IMPORT.findall(path.read_text()):
            target = next(filter(None, found))
            name, _, query = target.partition("?")
            full = "/" + (path.parent / name).resolve().relative_to(ROOT).as_posix()
            todo.append(full + (f"?{query}" if query else ""))
    return list(seen)


def between(text: str, start: str, end: str, body: str) -> str:
    head, rest = text.split(start, 1)
    return head + start + body + end + rest.split(end, 1)[1]


def built() -> dict[pathlib.Path, str]:
    html, sw = HTML.read_text(), SW.read_text()
    version = re.search(r"VERSION = '(\w+)'", (ROOT / "static/app/version.js").read_text())[1]
    html = re.sub(r"\?v=kt\d+", f"?v={version}", html)
    modules = graph(html)
    links = "".join(f'  <link rel="modulepreload" href="{m}" />\n' for m in modules)
    html = between(html, "<!-- modulepreload -->\n", "  <!-- /modulepreload -->", links)
    fonts = sorted("/" + p.relative_to(ROOT).as_posix() for p in (ROOT / "static/fonts").glob("*.woff2"))
    styles = re.findall(r'<link rel="stylesheet" href="([^"]+)"', html)
    scripts = re.findall(r'<script (?:defer )?src="([^"]+)"', html)
    need = ["/", *styles, *scripts, *modules]
    sw = re.sub(r"const VERSION = '\w+'", f"const VERSION = '{version}'", sw)
    sw = between(sw, "const NEEDED = [\n", "];", "".join(f"    '{u}',\n" for u in need))
    sw = between(sw, "// phông chữ\n", "    // hết phông chữ", "".join(f"    '{u}',\n" for u in fonts))
    return {HTML: html, SW: sw}


if __name__ == "__main__":
    for file, text in built().items():
        file.write_text(text)
        print(file.relative_to(ROOT), len(text))
