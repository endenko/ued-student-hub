# -*- coding: utf-8 -*-
"""Cửa vào của Student Hub trên AWS Lambda: CloudFront, HTTP API, rồi tới Flask."""
import hmac
import os
from urllib.parse import urlsplit

from apig_wsgi import make_lambda_handler

from app import app

_wsgi = make_lambda_handler(app)
_SECRET = os.environ["ORIGIN_SECRET"]
_SITE = urlsplit(os.environ["PUBLIC_BASE_URL"]).netloc


def handler(event, context):
    headers = event["headers"]
    # Chỉ CloudFront biết mã này. Gọi thẳng HTTP API thì giả được địa chỉ IP nên bị chặn.
    if not hmac.compare_digest(headers.pop("x-origin-secret", "").encode(), _SECRET.encode()):
        return {"statusCode": 403, "headers": {"content-type": "text/plain; charset=utf-8"}, "body": "Hãy mở trang qua địa chỉ chính."}
    # CloudFront thêm IP người dùng, HTTP API thêm IP của CloudFront: IP thật đứng thứ hai từ cuối.
    hops = [h.strip() for h in headers.get("x-forwarded-for", "").split(",")]
    if len(hops) > 1:
        event["requestContext"]["http"]["sourceIp"] = hops[-2]
    headers["host"] = _SITE
    return _wsgi(event, context)
