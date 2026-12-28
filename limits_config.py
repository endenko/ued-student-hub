# -*- coding: utf-8 -*-
"""Giới hạn số lần gọi, dùng chung cho mọi tiến trình.

Cả trường đi chung một địa chỉ IP khi dùng Wi-Fi của Trường, nên không thể giới hạn theo IP như
một người. Mỗi máy có mã ngẫu nhiên riêng (X-Ued-Device) và chịu giới hạn thường; mỗi IP chịu
thêm một trần cao hơn nhiều lần để người đổi mã liên tục vẫn bị chặn.
"""
from __future__ import annotations

import os
import re

from flask import Blueprint, request
from flask_limiter import Limiter
from flask_limiter.util import get_remote_address

IP_FACTOR = max(1, int(os.environ.get("RATE_LIMIT_IP_FACTOR", "1500")))
_DEVICE = re.compile(r"[A-Za-z0-9-]{16,64}")


def _device() -> str:
    value = request.headers.get("X-Ued-Device", "")
    return value if _DEVICE.fullmatch(value) else ""


def client_key() -> str:
    device = _device()
    return f"{get_remote_address()}|{device}" if device else get_remote_address()


def _wide(rule: str) -> str:
    return re.sub(r"\d+(?= per)", lambda m: str(int(m.group()) * IP_FACTOR), rule)


def make_limiter(app) -> Limiter:
    # Nhiều tiến trình phải đếm chung ở Redis. Redis hỏng thì mỗi tiến trình tự đếm, web vẫn chạy.
    uri = os.environ.get("RATE_LIMIT_STORAGE", "memory://")
    shared = uri != "memory://"
    return Limiter(key_func=client_key, app=app, default_limits=[], storage_uri=uri,
                   storage_options={"socket_connect_timeout": 1, "socket_timeout": 1} if shared else {},
                   in_memory_fallback_enabled=shared, swallow_errors=shared)


def per_student(limiter: Limiter, rule: str, scope: str):
    """Giới hạn từng máy, cộng trần theo IP cho cả mạng."""
    own = limiter.shared_limit(rule, scope=scope)
    network = limiter.shared_limit(_wide(rule), scope=scope + "-ip", key_func=get_remote_address)


    def apply(target):
        if isinstance(target, Blueprint):
            own(target)
            network(target)
            return target
        return own(network(target))
    return apply
