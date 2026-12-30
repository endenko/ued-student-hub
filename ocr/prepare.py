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

PHOTO_SIDE = int(os.environ.get("OCR_PHOTO_SIDE", "4000"))
SCAN_WIDTH = int(os.environ.get("OCR_SCAN_WIDTH", "2600"))
SCAN_PIXELS = int(os.environ.get("OCR_SCAN_PIXELS", "3200000"))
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


def _segments(bgr: np.ndarray, shortest: int) -> np.ndarray:
    """Các nét thẳng dài: mép màn hình, dải tiêu đề, vạch kẻ, chân chữ. Tìm trên bản thu nhỏ."""
    scale = min(1.0, 1200 / max(bgr.shape[:2]))
    gray = cv2.cvtColor(cv2.resize(bgr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA), cv2.COLOR_BGR2GRAY)
    gray = cv2.GaussianBlur(cv2.createCLAHE(2.0, (8, 8)).apply(gray), (0, 0), 1.4)
    found = cv2.HoughLinesP(cv2.Canny(gray, 30, 90), 1, np.pi / 360, max(30, shortest - 10), minLineLength=shortest, maxLineGap=6)
    return np.zeros((0, 4)) if found is None else found.reshape(-1, 4) / scale


def _vanish(lines: np.ndarray, upright: bool, centre, focal: float):
    """Điểm tụ của các nét gần ngang (hoặc gần dọc), kèm phần nét đồng ý với nó. None nếu quá ít nét."""
    ends = (lines.reshape(-1, 2, 2) - np.array(centre)) / focal
    step = ends[:, 1] - ends[:, 0]
    length = np.hypot(step[:, 0], step[:, 1])
    angle = np.degrees(np.arctan2(np.abs(step[:, 1]), np.abs(step[:, 0])))
    keep = angle > 62 if upright else angle < 28
    ends, step, length = ends[keep], step[keep], length[keep]
    if len(length) < 4:
        return None, 0.0
    step = step / length[:, None]
    normal = np.column_stack([step[:, 1], -step[:, 0]])
    rows = np.column_stack([normal, -(normal * ends[:, 0]).sum(axis=1)])
    middle = ends.mean(axis=1)

    def off(point):
        to = point[:2] - point[2] * middle
        return np.abs((to * normal).sum(axis=1)) / (np.hypot(to[:, 0], to[:, 1]) + 1e-9)

    # Thử từng cặp nét dài nhất, giữ điểm tụ được nhiều nét đồng ý nhất.
    long = np.argsort(-length)[:60]
    best, vote = None, -1.0
    for n, i in enumerate(long):
        for j in long[:n]:
            point = np.cross(rows[i], rows[j])
            size = float(np.linalg.norm(point))
            if size < 1e-9:
                continue
            score = float((length * np.clip(1 - off(point / size) / .008, 0, 1)).sum())
            if score > vote:
                best, vote = point / size, score
    if best is None:
        return None, 0.0
    for _ in range(4):
        near = length * (off(best) < .008)
        best = np.linalg.eigh((rows * near[:, None]).T @ rows)[1][:, 0]
    return best, vote / float(length.sum())


def _straighten(bgr: np.ndarray) -> tuple[np.ndarray, bool]:
    """Nắn ảnh chụp nghiêng về như nhìn thẳng, không cần thấy đủ bốn góc màn hình. Ảnh vốn đã thẳng thì để nguyên."""
    height, width = bgr.shape[:2]
    centre, focal = (width / 2, height / 2), .74 * max(height, width)  # máy ảnh chính của điện thoại
    lines = _segments(bgr, 70)
    across, _ = _vanish(lines, False, centre, focal)
    if across is None:
        return bgr, False
    down, trust = _vanish(lines, True, centre, focal)
    if down is None or trust < .3:
        down, trust = _vanish(_segments(bgr, 36), True, centre, focal)
    across = across / np.linalg.norm(across) * (np.sign(across[0]) or 1)
    # Trên trang thật, ngang và dọc vuông góc. Lệch nhiều là nét dọc bị nhận nhầm (chữ, vân màn hình).
    if down is not None and abs(float(across @ down)) / float(np.linalg.norm(down)) > .1:
        down = None
    if down is None or trust < .3:  # không thấy nét dọc: lấy hướng vuông góc với chiều ngang
        down = np.array([0, 1.0, 0]) - across * across[1]
    down = down / np.linalg.norm(down) * (np.sign(down[1]) or 1)
    if max(abs(across[1]), abs(across[2]), abs(down[0]), abs(down[2])) < .004:
        return bgr, False
    lens = np.array([[focal, 0, centre[0]], [0, focal, centre[1]], [0, 0, 1]])
    back = np.linalg.inv(lens @ np.column_stack([across, down, [0, 0, 1]]))
    corner = back @ np.array([[0, 0, 1], [width, 0, 1], [width, height, 1], [0, height, 1]]).T
    if (corner[2] <= .3 * np.abs(corner[2]).max()).any():
        return bgr, False
    flat = corner[:2] / corner[2]
    low, high = flat.min(axis=1), flat.max(axis=1)
    scale = min(focal, 4000 / float((high - low).max()))
    move = np.array([[scale, 0, -low[0] * scale], [0, scale, -low[1] * scale], [0, 0, 1]])
    size = tuple(int(v) for v in (high - low) * scale)
    paper = tuple(float(v) for v in np.percentile(bgr[::16, ::16].reshape(-1, 3), 80, axis=0))  # phần ngoài ảnh tô như giấy để không bị coi là nét chữ
    return cv2.warpPerspective(bgr, move @ back, size, flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_CONSTANT, borderValue=paper), True


def blue_mask(bgr: np.ndarray) -> np.ndarray:
    """Màu xanh của dòng tiêu đề QLHT, so với độ sáng chung nên chịu được ảnh chụp tối hoặc ám màu."""
    b, r = bgr[:, :, 0].astype(np.int16), bgr[:, :, 2].astype(np.int16)
    white = float(np.percentile(bgr[::8, ::8, 1], 95))
    return ((b - r > max(14, .16 * white)) & (b > r * 1.35)).astype(np.uint8)


def _header_line(bgr: np.ndarray):
    """Dòng tiêu đề xanh của bảng: (x trái, x phải, y trên, y dưới, độ dốc). None nếu không có bảng xanh.

    Trang QLHT còn có biểu ngữ và thanh menu cùng màu nằm trên: tiêu đề bảng là dải có chữ trải khắp bề ngang bên dưới.
    """
    height, width = bgr.shape[:2]
    scale = min(1.0, 1400 / width)
    small = _even_light(cv2.medianBlur(cv2.resize(bgr, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA), 3))
    # Bỏ viền màu mảnh quanh mép màn hình trước, không thì nó nối tiêu đề với mọi thứ khác.
    mask = cv2.morphologyEx(blue_mask(small), cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
    mask = cv2.morphologyEx(mask, cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 25), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask)
    wide = sorted((i for i in range(1, count) if stats[i, 2] > 0.35 * mask.shape[1] and stats[i, 3] < 0.45 * stats[i, 2]), key=lambda i: stats[i, 1])
    if not wide:
        return None
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (0, 0), 1.0)
    stroke = np.abs(cv2.Sobel(gray, cv2.CV_16S, 1, 0)) > 45
    pick, most = wide[0], -1
    for i, after in zip(wide, wide[1:] + [None]):
        x, y, w, h = stats[i, :4]
        stop = stats[after, 1] if after else min(mask.shape[0], y + h + int(.3 * w))
        part = stroke[y + h + 2:max(y + h + 2, stop), x:x + w] & (mask[y + h + 2:max(y + h + 2, stop), x:x + w] == 0)
        # chia bề ngang thành 24 khoang, đếm khoang có chữ
        filled = sum(1 for piece in np.array_split(part.any(axis=0), 24) if piece.mean() > .12) if part.size else 0
        if filled > most + 4:
            pick, most = i, filled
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
    wide, band = right - left, bottom - top
    pad = max(8, 0.012 * wide)
    x0, x1 = int(max(0, left - pad)), int(min(width, right + pad))
    y0 = int(max(0, top - max(3.5 * band, 0.06 * wide)))
    # Hàng cuối còn chữ: đếm nét dọc trên bản thu nhỏ đã san sáng, so với nền nhiễu của chính ảnh.
    scale = min(1.0, 1400 / wide)
    below = cv2.resize(bgr[int(bottom):, int(left):int(right)], None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    if below.shape[0] < 12:
        return bgr[y0:, x0:x1]
    gray = cv2.GaussianBlur(cv2.cvtColor(_even_light(cv2.medianBlur(below, 3)), cv2.COLOR_BGR2GRAY), (0, 0), 1.2)
    stroke = (np.abs(cv2.Sobel(gray, cv2.CV_16S, 1, 0)) > 45).mean(axis=1)
    inked = np.flatnonzero(stroke > np.percentile(stroke, 10) + 0.01)
    if not len(inked):
        return bgr[y0:, x0:x1]
    # Chữ của bảng nằm liền nhau: gặp khoảng trống lớn (mép màn hình, mặt bàn) thì dừng.
    gaps = np.flatnonzero(np.diff(inked) > max(60, 3.5 * band * scale))
    last = inked[gaps[0]] if len(gaps) else inked[-1]
    y1 = int(min(height, bottom + last / scale + max(12, band * 0.5)))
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
    gain = np.clip(235.0 / np.maximum(paper, 1), 0.8, 3.2)
    return np.clip(bgr * gain[..., None], 0, 255).astype(np.uint8)


def _neutral(bgr: np.ndarray) -> np.ndarray:
    """Bỏ ám vàng, ám xanh: nền trang là phần sáng nhất nên phải trắng."""
    small = bgr[::8, ::8].reshape(-1, 3).astype(np.float32)
    light = small.max(axis=1)
    low, high = np.percentile(light, (72, 98))
    paper = np.median(small[(light >= low) & (light <= high)], axis=0)
    gain = np.clip(paper.max() / np.maximum(paper, 1), 1, 2.5)
    return bgr if gain.max() < 1.05 else np.clip(bgr * gain.astype(np.float32), 0, 255).astype(np.uint8)


def _turn(bgr: np.ndarray) -> np.ndarray:
    """Ảnh nằm ngang mà máy không ghi hướng chụp (hay gặp khi gửi qua Zalo): thử xoay để dải tiêu đề xanh nằm ngang."""
    small = _downscale(bgr, 1200)
    if _header_line(small) is not None:
        return bgr
    for way in (cv2.ROTATE_90_COUNTERCLOCKWISE, cv2.ROTATE_90_CLOCKWISE):
        head = _header_line(cv2.rotate(small, way))
        if head is not None and head[2] < .55 * small.shape[1]:  # bảng nằm dưới tiêu đề nên tiêu đề ở nửa trên
            return cv2.rotate(bgr, way)
    return bgr


def _unripple(light: np.ndarray, tile: int = 256) -> np.ndarray:
    """Bớt sọc chéo do lưới điểm ảnh màn hình (moiré): trong từng ô, sọc là vài đỉnh nhọn lệch trục của phổ tần số."""
    height, width = light.shape
    half = tile // 2
    ph, pw = (-height) % half + half, (-width) % half + half
    page = cv2.copyMakeBorder(light, half, ph, half, pw, cv2.BORDER_REFLECT_101).astype(np.float32)
    ramp = np.sin(np.pi * (np.arange(tile) + .5) / tile).astype(np.float32)
    window = np.outer(ramp, ramp)
    f = np.fft.fftfreq(tile)
    fy, fx = np.abs(f)[:, None], np.abs(f)[None, : half + 1]
    free = (np.hypot(fx, fy) > .055) & (fx > .02) & (fy > .02)  # chữ nằm quanh hai trục và ở tần số thấp
    out = np.zeros_like(page)
    for y in range(0, page.shape[0] - tile + 1, half):
        for x in range(0, page.shape[1] - tile + 1, half):
            spec = np.fft.rfft2(page[y:y + tile, x:x + tile] * window)
            size = np.abs(spec).astype(np.float32)
            around = cv2.blur(size, (17, 17), borderType=cv2.BORDER_REFLECT_101)
            peak = ((size > 4.5 * around) & (size > 2500) & free).astype(np.uint8)
            if peak.any():
                near = cv2.GaussianBlur(cv2.dilate(peak, np.ones((5, 5), np.uint8)).astype(np.float32), (0, 0), 1)
                spec *= 1 - np.minimum(near * 1.1, 1)
            out[y:y + tile, x:x + tile] += np.fft.irfft2(spec, (tile, tile)).astype(np.float32) * window
    return np.clip(out[half:half + height, half:half + width], 0, 255).astype(np.uint8)


def _contrast(bgr: np.ndarray) -> np.ndarray:
    """Khử nhiễu nhẹ rồi làm nét phần sáng tối. Màu thì làm mịn mạnh: vân màn hình và nhiễu ảnh tối chủ yếu nằm ở màu."""
    light, cr, cb = cv2.split(cv2.cvtColor(bgr, cv2.COLOR_BGR2YCrCb))
    light = _unripple(light)
    soft = cv2.GaussianBlur(light, (0, 0), 1.4)
    light = cv2.addWeighted(soft, 2.2, cv2.GaussianBlur(soft, (0, 0), 2.2), -1.2, 0)
    return cv2.cvtColor(cv2.merge([light, cv2.GaussianBlur(cr, (0, 0), 5), cv2.GaussianBlur(cb, (0, 0), 5)]), cv2.COLOR_YCrCb2BGR)


def looks_like_phone_capture(path: str) -> bool:
    """Ảnh từ máy ảnh, kể cả đã gửi qua Zalo nên mất thông tin máy. Ảnh chụp màn hình có phần lớn điểm cạnh nhau giống hệt nhau, ảnh thật thì không."""
    try:
        with Image.open(path) as image:
            exif = image.getexif() or {}
            if exif.get(271) or exif.get(272):
                return True
            width, height = image.size
            if max(width, height) < 2200:
                gray = np.asarray(image.convert("L"))[::7].astype(np.int16)
                return width > 1 and float((np.diff(gray, axis=1) == 0).mean()) < .6
    except Exception:
        return _is_heic(path)
    return max(width, height) >= 2200 or _is_heic(path)


def prepare_scan(path: str, photo: bool = False, flip: bool = False) -> str:
    """Ảnh tạm đã xoay, nắn thẳng, cắt sát bảng và đưa về cỡ dễ đọc. Người gọi xóa file này."""
    bgr = _to_bgr(_open_pil(path))
    if photo:
        bgr = _turn(_neutral(bgr))
        if flip:
            bgr = cv2.rotate(bgr, cv2.ROTATE_180)
    bgr, bent = _straighten(bgr)
    bgr, turned = _level(bgr)
    bgr = _fit_area(_crop_content(bgr))
    if photo or bent or turned:
        bgr = _contrast(_even_light(bgr))
    handle = tempfile.NamedTemporaryFile(suffix=".png", delete=False)
    handle.close()
    cv2.imwrite(handle.name, bgr, [cv2.IMWRITE_PNG_COMPRESSION, 1])
    return handle.name


def prepare_phone_image(path: str, flip: bool = False) -> str:
    return prepare_scan(path, photo=True, flip=flip)


def prepare_exif_image(path: str) -> str:
    return prepare_scan(path)
