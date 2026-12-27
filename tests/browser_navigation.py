"""Run manually from repo root with PYTHONPATH=. python tests/browser_navigation.py.
Requires Playwright Chromium. All writes stay in a disposable browser context.
"""
import os
from threading import Thread

from playwright.sync_api import sync_playwright
from werkzeug.serving import make_server

os.environ.setdefault("OCR_LIGHT", "1")
from app import app


def audit(page):
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("https://**", lambda route: route.abort())
    page.route("**/api/news", lambda route: route.fulfill(json={"posts": []}))
    page.goto(f"http://127.0.0.1:{server.server_port}/")
    page.wait_for_selector("main .hero-blue")
    nav = page.locator(".sidebar [data-route]")
    routes = nav.evaluate_all("nodes => nodes.map(n => n.dataset.route)")
    assert len(set(routes)) == 23
    for width in [1366, 320, 390]:
        page.set_viewport_size({"width": width, "height": 800})
        for key in routes:
            if width < 821:
                page.click("#mobileMenu")
                page.click(f'[data-mobile-route="{key}"]')
            else:
                page.click(f'.sidebar [data-route="{key}"]')
            page.wait_for_url("**/#" + key)
            page.wait_for_selector("main > [role=status]", state="detached")
            assert not page.locator("#activeModal").count(), key
            assert "Lỗi hiển thị trang" not in page.inner_text("main"), key
    for phrase, key in [('quan ly hoc ky', 'semesters'), ('lich hoc', 'timetable'), ('lich thi', 'exams'),
                        ('tin tuc', 'news'), ('diem ren luyen', 'conduct')]:
        page.click("#btnGlobalSearch")
        page.fill("#gsearchInp", phrase)
        page.press("#gsearchInp", "Enter")
        page.wait_for_url("**/#" + key)
    page.wait_for_selector("#conduct")
    assert not errors, errors


if __name__ == "__main__":
    server = make_server("127.0.0.1", 0, app, threaded=True)
    Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH"))
            audit(browser.new_page(service_workers="block"))
            browser.close()
    finally:
        server.shutdown()
