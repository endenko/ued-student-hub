# -*- coding: utf-8 -*-
"""Chuẩn bị ảnh điện thoại trước OCR: EXIF, HEIC, nghiêng, phối cảnh, tương phản.

Ảnh được thu nhỏ trước các bước nặng để RAM không vượt gói Render 512 MB.
"""
from __future__ import annotations

import os
import tempfile

import cv2
import numpy as np
from PIL import Image, ImageOps

PHOTO_SIDE = int(os.environ.get("OCR_PHOTO_SIDE", "3200"))
SCAN_WIDTH = int(os.environ.get("OCR_SCAN_WIDTH", "1900"))
SCAN_PIXELS = int(os.environ.get("OCR_SCAN_PIXELS", "2400000"))
MAX_PIXELS = 50_000_000  # JPEG được giải mã ở cỡ nhỏ sẵn, các loại khác phải mở hết ra RAM
_HEIC_MESSAGE = (
    "Ảnh HEIC/HEIF chưa đọc được. Trên iPhone hãy gửi dạng JPEG: "
    "mở ảnh → Chia sẻ → Lưu thành JPEG, hoặc tắt Định dạng hiệu quả cao trong Cài đặt → Máy ảnh."
)


class PhotoPrepareError(Exception):
    pass


def _is_heic(path: str) -> bool:
    try:
        with open(path, "rb") as handle:
            blob = handle.read(64)
    except OSError:
        return False
    return any(tag in blob for tag in (b"ftypheic", b"ftypheix", b"ftypheif", b"ftypmif1", b"ftypmsf1"))


def _open_pil(path: str, max_side: int = PHOTO_SIDE) -> Image.Image:
    """Đọc ảnh, xoay theo EXIF, thu nhỏ ngay để không giữ bitmap lớn trên RAM."""
    if _is_heic(path):
        try:
            import pillow_heif
            pillow_heif.register_heif_opener()
        except ImportError as exc:
            raise PhotoPrepareError(_HEIC_MESSAGE) from exc
    try:
        image = Image.open(path)
        if image.format != "JPEG" and image.width * image.height > MAX_PIXELS:
            raise PhotoPrepareError("Ảnh quá lớn. Hãy cắt bớt hoặc lưu thành JPG rồi quét lại.")
        try:
            image.draft("RGB", (max_side, max_side))
        except Exception:
            pass
        image = ImageOps.exif_transpose(image)
        image.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        return image.convert("RGB")
    except PhotoPrepareError:
        raise
    except Exception as exc:
        if _is_heic(path):
            raise PhotoPrepareError(_HEIC_MESSAGE) from exc
        raise PhotoPrepareError("Không đọc được file ảnh. Hãy gửi JPG hoặc PNG.") from exc


def _to_bgr(image: Image.Image) -> np.ndarray:
    return cv2.cvtColor(np.asarray(image), cv2.COLOR_RGB2BGR)


def _fit_side(bgr: np.ndarray, min_side: int, max_side: int) -> np.ndarray:
    """Đưa cạnh dài vào khoảng đọc được, không phóng quá 4 lần."""
    height, width = bgr.shape[:2]
    long_side = max(height, width)
    if long_side < min_side:
        scale = min(4.0, min_side / float(long_side))
        bgr = cv2.resize(bgr, (max(1, int(width * scale)), max(1, int(height * scale))), interpolation=cv2.INTER_CUBIC)
    return _downscale(bgr, max_side)


def _downscale(bgr: np.ndarray, max_side: int) -> np.ndarray:
    height, width = bgr.shape[:2]
    long_side = max(height, width)
    if long_side <= max_side:
        return bgr
    scale = max_side / float(long_side)
    return cv2.resize(bgr, (max(1, int(width * scale)), max(1, int(height * scale))), interpolation=cv2.INTER_AREA)


def _order_quad(pts: np.ndarray) -> np.ndarray:
    pts = pts.reshape(4, 2).astype(np.float32)
    s = pts.sum(axis=1)
    d = np.diff(pts, axis=1).reshape(-1)
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], dtype=np.float32)


def _find_quad(bgr: np.ndarray):
    """Tứ giác lớn nhất trong ảnh (màn hình hoặc tờ giấy), tìm trên bản thu nhỏ cho nhanh."""
    height, width = bgr.shape[:2]
    scale = min(1.0, 1000 / max(height, width))
    small = cv2.resize(bgr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    edges = cv2.dilate(cv2.Canny(gray, 40, 140), np.ones((3, 3), np.uint8))
    bright = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1]
    bright = cv2.morphologyEx(bright, cv2.MORPH_CLOSE, np.ones((15, 15), np.uint8))
    total = float(gray.size)
    best, best_area = None, 0.0
    for mask in (edges, bright):
        for contour in cv2.findContours(mask, cv2.RETR_LIST, cv2.CHAIN_APPROX_SIMPLE)[0]:
            area = cv2.contourArea(contour)
            if not 0.18 * total <= area <= 0.92 * total or area <= best_area:
                continue
            quad = cv2.approxPolyDP(contour, 0.02 * cv2.arcLength(contour, True), True)
            if len(quad) == 4 and cv2.isContourConvex(quad):
                best, best_area = quad, area
    return None if best is None else _order_quad(best) / scale


def _perspective(bgr: np.ndarray) -> tuple[np.ndarray, bool]:
    """Gỡ phối cảnh. Khung vốn đã thẳng (ảnh chụp màn hình) thì để nguyên."""
    quad = _find_quad(bgr)
    if quad is None:
        return bgr, False
    tl, tr, br, bl = quad
    tilt = max(abs(tr[1] - tl[1]), abs(br[1] - bl[1])) / max(1, tr[0] - tl[0])
    lean = max(abs(bl[0] - tl[0]), abs(br[0] - tr[0])) / max(1, bl[1] - tl[1])
    if max(tilt, lean) < 0.006:
        return bgr, False
    out_w = int(max(np.linalg.norm(br - bl), np.linalg.norm(tr - tl)))
    out_h = int(max(np.linalg.norm(tr - br), np.linalg.norm(tl - bl)))
    if out_w < 200 or out_h < 80:
        return bgr, False
    dest = np.float32([[0, 0], [out_w - 1, 0], [out_w - 1, out_h - 1], [0, out_h - 1]])
    matrix = cv2.getPerspectiveTransform(quad.astype(np.float32), dest)
    return cv2.warpPerspective(bgr, matrix, (out_w, out_h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), True


def _blue(bgr: np.ndarray) -> np.ndarray:
    """Màu xanh của dòng tiêu đề QLHT, chịu được ảnh chụp thiếu sáng."""
    b, r = bgr[:, :, 0].astype(np.int16), bgr[:, :, 2].astype(np.int16)
    return ((b - r > 38) & (b > r * 1.45)).astype(np.uint8)


def _header_line(bgr: np.ndarray):
    """Mép dưới của dòng tiêu đề xanh dài nhất: (x trái, x phải, y trên, y dưới, độ dốc). None nếu không có bảng xanh."""
    height, width = bgr.shape[:2]
    scale = min(1.0, 1400 / width)
    mask = cv2.resize(_blue(bgr), None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 25), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    wide = [i for i in range(1, count) if stats[i, 2] > 0.35 * mask.shape[1] and stats[i, 3] < 0.45 * stats[i, 2]]
    if not wide:
        return None
    pick = min(wide, key=lambda i: stats[i, 1])
    x, y, w, h = stats[pick, :4]
    part = labels[y:y + h, x:x + w] == pick
    xs = np.flatnonzero(part.any(axis=0))
    ys = h - 1 - np.argmax(part[::-1][:, xs], axis=0)
    slope, base = np.polyfit(xs, ys, 1)
    for _ in range(3):  # bỏ các cột bị chữ hoặc nhiễu che
        off = np.abs(ys - (slope * xs + base))
        keep = off <= max(1.0, np.median(off) * 2)
        if keep.sum() < 20:
            break
        xs, ys = xs[keep], ys[keep]
        slope, base = np.polyfit(xs, ys, 1)
    return x / scale, (x + w) / scale, y / scale, (y + h) / scale, float(slope)


def _level(bgr: np.ndarray) -> tuple[np.ndarray, bool]:
    """Xoay cho dòng tiêu đề nằm ngang. Không có bảng xanh thì dò theo khối chữ."""
    head = _header_line(bgr)
    if head is None:
        out = _deskew(bgr)
        return out, out is not bgr
    angle = float(np.degrees(np.arctan(head[4])))
    if abs(angle) < 0.12 or abs(angle) > 20:
        return bgr, False
    height, width = bgr.shape[:2]
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
    return cv2.warpAffine(bgr, matrix, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE), True


def _deskew(bgr: np.ndarray) -> np.ndarray:
    gray = cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY)
    thr = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY_INV | cv2.THRESH_OTSU)[1]
    coords = np.column_stack(np.where(thr > 0))
    if len(coords) < 200:
        return bgr
    angle = cv2.minAreaRect(coords[::max(1, len(coords) // 200000)].astype(np.float32))[-1]
    if angle < -45:
        angle = 90 + angle
    elif angle > 45:
        angle = angle - 90
    if abs(angle) < 0.4 or abs(angle) > 15:
        return bgr
    height, width = bgr.shape[:2]
    matrix = cv2.getRotationMatrix2D((width / 2, height / 2), angle, 1.0)
    return cv2.warpAffine(bgr, matrix, (width, height), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def _crop_content(bgr: np.ndarray) -> np.ndarray:
    """Bỏ phần trống quanh bảng để chữ còn lại được đọc ở cỡ lớn hơn."""
    height, width = bgr.shape[:2]
    head = _header_line(bgr)
    if head is None:
        return bgr
    left, right, top, bottom, _ = head
    pad = max(8, 0.012 * (right - left))
    x0, x1 = int(max(0, left - pad)), int(min(width, right + pad))
    band = bottom - top
    y0 = int(max(0, top - max(3.5 * band, 0.06 * (right - left))))
    # Hàng cuối còn chữ: đếm nét dọc, vì vân màn hình và bóng đổ không tạo nét rõ như chữ.
    gray = cv2.GaussianBlur(cv2.cvtColor(bgr[:, x0:x1], cv2.COLOR_BGR2GRAY), (0, 0), 1.6)
    stroke = np.abs(cv2.Sobel(gray, cv2.CV_16S, 1, 0)) > 45
    inked = np.flatnonzero(stroke.mean(axis=1) > 0.008)
    inked = inked[inked > bottom]
    if not len(inked):
        return bgr
    y1 = int(min(height, inked[-1] + max(12, band * 0.5)))
    return bgr[y0:y1, x0:x1]


def _fit_area(bgr: np.ndarray) -> np.ndarray:
    """Cỡ đọc rõ nhất: bảng rộng khoảng SCAN_WIDTH, nhưng không quá SCAN_PIXELS điểm ảnh để giữ RAM."""
    height, width = bgr.shape[:2]
    scale = min(SCAN_WIDTH / width, (SCAN_PIXELS / (height * width)) ** 0.5, 3.0)
    if 0.95 < scale < 1.05:
        return bgr
    return cv2.resize(bgr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA if scale < 1 else cv2.INTER_CUBIC)


def _even_light(bgr: np.ndarray) -> np.ndarray:
    """San độ sáng: chia cho nền giấy ước lượng ở bản thu nhỏ."""
    height, width = bgr.shape[:2]
    small = cv2.resize(cv2.cvtColor(bgr, cv2.COLOR_BGR2GRAY), (max(8, width // 8), max(8, height // 8)), interpolation=cv2.INTER_AREA)
    paper = cv2.GaussianBlur(cv2.dilate(small, np.ones((9, 9), np.uint8)), (0, 0), 9)
    paper = cv2.resize(paper, (width, height), interpolation=cv2.INTER_LINEAR).astype(np.float32)
    gain = np.clip(235.0 / np.maximum(paper, 1), 0.8, 2.2)
    return np.clip(bgr * gain[..., None], 0, 255).astype(np.uint8)


def _contrast(bgr: np.ndarray) -> np.ndarray:
    """Khử nhiễu nhẹ rồi làm nét. Đo trên tests/ocr_bench: cách này đọc đủ mã môn ở ảnh mờ, lọc bilateral thì mất gần một phần năm."""
    soft = cv2.GaussianBlur(bgr, (0, 0), 1.1)
    return cv2.addWeighted(soft, 2.2, cv2.GaussianBlur(soft, (0, 0), 2.2), -1.2, 0)


def looks_like_phone_capture(path: str) -> bool:
    """Ảnh máy ảnh hoặc file rất lớn: dùng pipeline điện thoại kể cả khi người dùng chọn Portal."""
    try:
        with Image.open(path) as image:
            exif = image.getexif() or {}
            if exif.get(271) or exif.get(272):
                return True
            width, height = image.size
    except Exception:
        return _is_heic(path)
    return max(width, height) >= 2200 or _is_heic(path)


def prepare_scan(path: str, photo: bool = False) -> str:
    """Ảnh tạm đã xoay, nắn thẳng, cắt sát bảng và đưa về cỡ dễ đọc. Người gọi xóa file này."""
    bgr = _to_bgr(_open_pil(path))
    bgr, bent = _perspective(bgr)
    bgr, turned = _level(bgr)
    bgr = _fit_area(_crop_content(bgr))
    if photo or bent or turned:
        bgr = _contrast(_even_light(bgr))
    handle = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    handle.close()
    cv2.imwrite(handle.name, bgr, [cv2.IMWRITE_PNG_COMPRESSION, 1])
    return handle.name


def prepare_phone_image(path: str) -> str:
    return prepare_scan(path, photo=True)


def prepare_exif_image(path: str) -> str:
    return prepare_scan(path)
