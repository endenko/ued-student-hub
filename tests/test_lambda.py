"""Cửa vào Lambda: chặn gọi thẳng, lấy đúng IP người dùng và địa chỉ trang."""
import base64
import importlib.util
import pathlib

import pytest

pytest.importorskip("apig_wsgi")
FILE = pathlib.Path(__file__).resolve().parents[1] / "deploy/aws/serverless/handler.py"


@pytest.fixture
def handler(monkeypatch):
    monkeypatch.setenv("ORIGIN_SECRET", "ma-bi-mat")
    monkeypatch.setenv("PUBLIC_BASE_URL", "https://hub.example.vn")
    spec = importlib.util.spec_from_file_location("lambda_handler", FILE)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def event(path, **headers):
    return {"version": "2.0", "rawPath": path, "rawQueryString": "", "body": "", "isBase64Encoded": False,
            "headers": {"host": "abc.execute-api.ap-southeast-1.amazonaws.com", "x-forwarded-proto": "https", **headers},
            "requestContext": {"http": {"method": "GET", "sourceIp": "130.176.0.1", "protocol": "HTTP/1.1"}}}


def test_direct_calls_are_refused(handler):
    assert handler.handler(event("/health"), None)["statusCode"] == 403
    assert handler.handler(event("/health", **{"x-origin-secret": "sai"}), None)["statusCode"] == 403


def test_real_client_and_public_address(handler, monkeypatch):
    seen = {}

    def fake(ev, _context):
        seen.update(ip=ev["requestContext"]["http"]["sourceIp"], **ev["headers"])
        return {"statusCode": 200}
    monkeypatch.setattr(handler, "_wsgi", fake)
    # Người dùng tự khai 6.6.6.6 thì vẫn lấy IP do CloudFront ghi
    handler.handler(event("/", **{"x-origin-secret": "ma-bi-mat", "x-forwarded-for": "6.6.6.6, 203.0.113.9, 130.176.0.1"}), None)
    assert (seen["ip"], seen["host"]) == ("203.0.113.9", "hub.example.vn")
    assert "x-origin-secret" not in seen


def test_page_comes_through(handler):
    got = handler.handler(event("/", **{"x-origin-secret": "ma-bi-mat"}), None)
    body = base64.b64decode(got["body"]).decode() if got.get("isBase64Encoded") else got["body"]
    assert got["statusCode"] == 200 and "main.js" in body
