# -*- coding: utf-8 -*-
"""
Database layer — MongoDB Atlas (PyMongo) with zero-crash in-memory fallback.

Collections
  danh_muc_mon   { ten_mon (unique), tin_chi, ma_hp, khoa, khoa_cu, so_nganh }
  hoc_phan       { ma_hp, ten_mon, tin_chi, khoa, khoa_cu, nganh, nguon }
  calendar_feed  { token (unique), schedule_json, created_at, revoked }
  google_calendar{ session_id (unique), refresh_token, calendar_id, updated_at }

Seed files
  data/danh_muc_mon.csv      original IT-faculty list (ten_mon,tin_chi)
  data/hoc_phan_ued.csv      all faculties, extracted from official UED CTĐT PDFs

Environment variables
  MONGODB_URI (or MONGO_URI) — MongoDB Atlas connection string
  MONGODB_DB_NAME            — Database name (default: 'ued_calculate')
  MONGODB_ALLOW_FALLBACK     — '1' to fall back to in-memory store if Atlas ping fails
"""
from __future__ import annotations

import copy
import csv
import functools
import os
import re
import threading
import time
from collections import Counter, defaultdict
from urllib.parse import urlparse

import certifi
import pymongo

from utils import no_accent_vietnamese

BASE = os.path.dirname(os.path.abspath(__file__))
SEED_CSV = os.path.join(BASE, 'data', 'danh_muc_mon.csv')
UED_CSV = os.path.join(BASE, 'data', 'hoc_phan_ued.csv')

# Vercel và AWS Lambda: nhiều bản chạy song song, không giữ trạng thái và ổ đĩa chỉ đọc.
SERVERLESS = any(os.environ.get(k) for k in ('VERCEL', 'AWS_LAMBDA_FUNCTION_NAME'))

_lock = threading.Lock()
_client = None
_mongo_db = None
_backend = None  # "mongodb_atlas" | "memory_mongo_fallback"
_db_name = None
_cache = None  # in-memory subject list for fuzzy matching
_lookup_cache = {}
_course_index = None


def _load_dotenv_if_present() -> None:
    """Lightweight .env loader (only sets keys not already defined in os.environ)."""
    for fname in ('.env.local', '.env'):
        path = os.path.join(BASE, fname)
        if not os.path.exists(path):
            continue
        try:
            with open(path, 'r', encoding='utf-8') as fh:
                for raw in fh:
                    line = raw.strip()
                    if not line or line.startswith('#') or '=' not in line:
                        continue
                    k, v = line.split('=', 1)
                    k = k.strip()
                    v = v.strip().strip('"').strip("'")
                    if k and k not in os.environ:
                        os.environ[k] = v
        except OSError:
            pass


_load_dotenv_if_present()


# ========================================================
# Pure-Python PyMongo-compatible fallback (used only when MONGODB_URI is unset)
# ========================================================
def _match_filter(doc: dict, flt: dict | None) -> bool:
    if not flt:
        return True
    for k, cond in flt.items():
        if k == "$or":
            if not any(_match_filter(doc, sub) for sub in (cond or [])):
                return False
            continue
        if k == "$and":
            if not all(_match_filter(doc, sub) for sub in (cond or [])):
                return False
            continue
        val = doc.get(k)
        if isinstance(cond, dict):
            for op, target in cond.items():
                if op == "$ne" and val == target:
                    return False
                if op == "$nin" and val in (target or []):
                    return False
                if op == "$in" and val not in (target or []):
                    return False
                if op in ("$gte", "$lt") and (val is None or (val < target) == (op == "$gte")):
                    return False
                if op == "$exists":
                    exists = k in doc
                    if bool(target) != exists:
                        return False
        else:
            if val != cond:
                return False
    return True


def _apply_projection(doc: dict, proj: dict | None) -> dict:
    if not proj:
        return copy.deepcopy(doc)
    excludes = {k for k, v in proj.items() if not v}
    includes = {k for k, v in proj.items() if v}
    if includes:
        out = {k: copy.deepcopy(doc[k]) for k in includes if k in doc}
        if "_id" not in excludes and "_id" in doc:
            out["_id"] = copy.deepcopy(doc["_id"])
        return out
    return {k: copy.deepcopy(v) for k, v in doc.items() if k not in excludes}


class _LocalCursor:
    def __init__(self, docs: list[dict], projection: dict | None = None):
        self._docs = docs
        self._projection = projection

    def sort(self, key_or_list, direction=1):
        specs = key_or_list if isinstance(key_or_list, list) else [(key_or_list, direction)]
        docs = list(self._docs)
        for field, order in reversed(specs):
            reverse = order == -1
            docs.sort(key=lambda d: (d.get(field) is None, str(d.get(field) or "")), reverse=reverse)
        self._docs = docs
        return self

    def skip(self, n: int):
        self._docs = self._docs[max(0, int(n)):]
        return self

    def limit(self, n: int):
        if n and int(n) > 0:
            self._docs = self._docs[:int(n)]
        return self

    def __iter__(self):
        for d in self._docs:
            yield _apply_projection(d, self._projection)


class _LocalMongoCollection:
    def __init__(self, name: str):
        self.name = name
        self._docs: list[dict] = []
        self._lock = threading.Lock()
        self._unique_keys: list[tuple[str, ...]] = []
        self._unique_sets: dict[tuple[str, ...], set[tuple]] = {}

    def create_index(self, keys, unique: bool = False, **_kwargs):
        if unique:
            fields = tuple(k for k, _d in (keys if isinstance(keys, list) else [(keys, 1)]))
            if fields and fields not in self._unique_keys:
                self._unique_keys.append(fields)
                self._unique_sets[fields] = {tuple(d.get(f) for f in fields) for d in self._docs}
        return "local_index"

    def _matches_unique(self, candidate: dict) -> bool:
        for fields in self._unique_keys:
            key = tuple(candidate.get(f) for f in fields)
            if key in self._unique_sets[fields]:
                return True
        return False

    def _record_unique(self, candidate: dict) -> None:
        for fields in self._unique_keys:
            self._unique_sets[fields].add(tuple(candidate.get(f) for f in fields))

    def delete_many(self, flt: dict | None = None):
        with self._lock:
            before = len(self._docs)
            if not flt:
                self._docs.clear()
                for fields in self._unique_keys:
                    self._unique_sets[fields].clear()
            else:
                self._docs = [d for d in self._docs if not _match_filter(d, flt)]
                for fields in self._unique_keys:
                    self._unique_sets[fields] = {tuple(d.get(f) for f in fields) for d in self._docs}
            return type("DeleteResult", (), {"deleted_count": before - len(self._docs)})()

    def insert_one(self, doc: dict):
        with self._lock:
            item = copy.deepcopy(doc)
            if self._matches_unique(item):
                raise pymongo.errors.DuplicateKeyError(f"Duplicate key in local collection '{self.name}'")
            self._docs.append(item)
            self._record_unique(item)
            return type("InsertOneResult", (), {"inserted_id": item.get("_id")})()

    def insert_many(self, docs: list[dict], ordered: bool = True):
        with self._lock:
            count = 0
            for doc in docs:
                item = copy.deepcopy(doc)
                if self._matches_unique(item):
                    if ordered:
                        raise pymongo.errors.DuplicateKeyError(f"Duplicate key in local collection '{self.name}'")
                    continue
                self._docs.append(item)
                self._record_unique(item)
                count += 1
            return type("InsertManyResult", (), {"inserted_count": count})()

    def update_one(self, flt: dict, update: dict, upsert: bool = False):
        with self._lock:
            for d in self._docs:
                if _match_filter(d, flt):
                    if "$set" in update:
                        d.update(copy.deepcopy(update["$set"]))
                    for key, value in (update.get("$push") or {}).items():
                        d.setdefault(key, []).append(copy.deepcopy(value))
                    return type("UpdateResult", (), {"matched_count": 1, "modified_count": 1})()
            if upsert:
                new_doc = {k: v for k, v in (flt or {}).items() if not isinstance(v, dict)}
                if "$setOnInsert" in update:
                    new_doc.update(copy.deepcopy(update["$setOnInsert"]))
                if "$set" in update:
                    new_doc.update(copy.deepcopy(update["$set"]))
                self._docs.append(new_doc)
                self._record_unique(new_doc)
                return type("UpdateResult", (), {"matched_count": 0, "modified_count": 1})()
            return type("UpdateResult", (), {"matched_count": 0, "modified_count": 0})()

    def find(self, flt: dict | None = None, projection: dict | None = None):
        with self._lock:
            matched = [copy.deepcopy(d) for d in self._docs if _match_filter(d, flt)]
        return _LocalCursor(matched, projection)

    def find_one(self, flt: dict | None = None, projection: dict | None = None):
        with self._lock:
            for d in self._docs:
                if _match_filter(d, flt):
                    return _apply_projection(d, projection)
        return None

    def count_documents(self, flt: dict | None = None) -> int:
        with self._lock:
            if not flt:
                return len(self._docs)
            return sum(1 for d in self._docs if _match_filter(d, flt))

    def distinct(self, key: str, flt: dict | None = None) -> list:
        with self._lock:
            seen = []
            seen_set = set()
            for d in self._docs:
                if not _match_filter(d, flt):
                    continue
                v = d.get(key)
                if v not in seen_set:
                    seen_set.add(v)
                    seen.append(v)
            return seen


class _LocalMongoDatabase:
    def __init__(self, name: str):
        self.name = name
        self._collections: dict[str, _LocalMongoCollection] = {}
        self._lock = threading.Lock()

    def __getitem__(self, name: str) -> _LocalMongoCollection:
        with self._lock:
            col = self._collections.get(name)
            if col is None:
                col = _LocalMongoCollection(name)
                self._collections[name] = col
            return col

    def get_collection(self, name: str) -> _LocalMongoCollection:
        return self[name]


# ========================================================
# Connection Management
# ========================================================
def get_mongo_uri() -> str:
    return (os.environ.get("MONGODB_URI") or os.environ.get("MONGO_URI") or "").strip()


def tls_options(uri: str) -> dict:
    """Atlas luôn dùng TLS; MongoDB tự dựng cùng mạng nội bộ thì theo tham số trong URI."""
    secure = uri.startswith("mongodb+srv://") or re.search(r"[?&](tls|ssl)=true", uri, re.I)
    return {"tlsCAFile": certifi.where()} if secure else {}


def get_db_name(uri: str = "") -> str:
    env_name = (os.environ.get("MONGODB_DB_NAME") or "").strip()
    if env_name:
        return env_name
    if uri:
        parsed = urlparse(uri)
        path_db = (parsed.path or "").lstrip("/").strip()
        if path_db:
            return path_db
    return "ued_calculate"


def reset_connection() -> None:
    global _client, _mongo_db, _backend, _db_name, _cache
    with _lock:
        if _client is not None:
            try:
                _client.close()
            except Exception:
                pass
        _client = None
        _mongo_db = None
        _backend = None
        _db_name = None
        _cache = None
    clear_lookup_cache()


def connect_mongo(uri: str | None = None, db_name: str | None = None, force_reconnect: bool = False):
    global _client, _mongo_db, _backend, _db_name
    with _lock:
        if _mongo_db is not None and not force_reconnect and uri is None and db_name is None:
            return _mongo_db
        if _client is not None:
            try:
                _client.close()
            except Exception:
                pass
            _client = None

        resolved_uri = (uri if uri is not None else get_mongo_uri()).strip()
        resolved_db = (db_name if db_name is not None else get_db_name(resolved_uri)).strip() or "ued_calculate"
        _db_name = resolved_db

        if resolved_uri:
            allow_fallback = os.environ.get("MONGODB_ALLOW_FALLBACK", "0") == "1"
            try:
                options = tls_options(resolved_uri)
                client = pymongo.MongoClient(
                    resolved_uri,
                    **options,
                    serverSelectionTimeoutMS=5000,
                    connectTimeoutMS=5000,
                    # Mỗi tiến trình một nhóm kết nối; đủ cho số luồng của nó mà không vượt trần của Atlas.
                    maxPoolSize=int(os.environ.get("MONGODB_POOL", "10" if SERVERLESS else "40")),
                    minPoolSize=1,
                    maxIdleTimeMS=120000,
                    waitQueueTimeoutMS=5000,
                    socketTimeoutMS=20000,
                )
                client.admin.command("ping")
                _client = client
                _mongo_db = client[resolved_db]
                _backend = "mongodb_atlas"
                return _mongo_db
            except Exception:
                if not allow_fallback:
                    raise

        _client = None
        _mongo_db = _LocalMongoDatabase(resolved_db)
        _backend = "memory_mongo_fallback"
        return _mongo_db


def get_mongo_db():
    if _mongo_db is None:
        return connect_mongo()
    return _mongo_db


def get_collection(name: str):
    return get_mongo_db()[name]


def db_status() -> dict:
    if _mongo_db is None:
        connect_mongo()
    return {
        "backend": _backend or "memory_mongo_fallback",
        "atlas_configured": bool(get_mongo_uri()),
        "db_name": _db_name or get_db_name(),
        "pymongo_version": pymongo.__version__,
    }


def ping() -> None:
    if _client is not None:
        _client.admin.command("ping")


def init_db() -> None:
    mdb = get_mongo_db()
    hp = mdb["hoc_phan"]
    hp.create_index([("ma_hp", 1), ("nganh", 1), ("ten_mon", 1)], unique=True)
    hp.create_index([("ten_mon", 1)])
    hp.create_index([("nganh", 1)])
    hp.create_index([("ma_hp", 1)])
    hp.create_index([("khoa", 1)])

    dm = mdb["danh_muc_mon"]
    dm.create_index([("ten_mon", 1)], unique=True)
    dm.create_index([("ma_hp", 1)])
    dm.create_index([("khoa", 1)])

    cf = mdb["calendar_feed"]
    cf.create_index([("token", 1)], unique=True)

    gc = mdb["google_calendar"]
    gc.create_index([("session_id", 1)], unique=True)


# ========================================================
# Course Name Normalization & CSV Seeding
# ========================================================
# Headings glued on by the CTĐT scan ("Kiến thức Nghiệp vụ sư phạm ...").
_NAME_HEADINGS = (
    "kiến thức thực tập và khóa luận tốt nghiệp",
    "kiến thức thực tập và đồ án tốt nghiệp",
    "kiến thức nghiệp vụ sư phạm",
    "kiến thức cơ sở ngành",
    "kiến thức chuyên ngành",
    "kiến thức cơ sở",
    "kiến thức đại cương",
    "kiến thức thực tập",
    "nghiệp vụ sư phạm",
    "cơ sở ngành",
    "chuyên ngành",
)


def clean_course_name(name: str) -> str:
    """Drop a curriculum-block heading stuck to the front of a subject name."""
    text = " ".join((name or "").split())
    if not text:
        return text
    heads = sorted((no_accent_vietnamese(h).lower() for h in _NAME_HEADINGS), key=len, reverse=True)
    changed = True
    while changed and text:
        changed = False
        folded = no_accent_vietnamese(text).lower()
        for head in heads:
            if folded.startswith(head + " ") or folded == head:
                text = text[len(head):].strip()
                text = re.sub(r"^\d+\s+", "", text)
                changed = True
                break
    return text or " ".join((name or "").split())


def _read_csv(path: str) -> list[dict]:
    if not os.path.exists(path):
        return []
    with open(path, 'r', encoding='utf-8-sig') as f:
        return list(csv.DictReader(f))


def seed_from_csv(csv_path: str = SEED_CSV, ued_csv: str = UED_CSV) -> int:
    global _cache
    init_db()
    mdb = get_mongo_db()

    hp_seen = set()
    hp_docs = []
    n_hp = 0

    for r in _read_csv(ued_csv):
        ma_hp = (r.get('ma_hp') or '').strip() or None
        ten_mon = clean_course_name(r.get('ten_mon') or '')
        nganh = (r.get('nganh') or '').strip()
        n_hp += 1
        key = (ma_hp, nganh, ten_mon)
        if key in hp_seen:
            continue
        hp_seen.add(key)
        hp_docs.append({
            "ma_hp": ma_hp,
            "ten_mon": ten_mon,
            "tin_chi": int(r['tin_chi']) if r.get('tin_chi') else None,
            "khoa": r.get('khoa') or "",
            "khoa_cu": r.get('khoa_cu') or "",
            "nganh": nganh,
            "nguon": r.get('nguon') or "",
        })

    # original list (khoa Tin) kept as-is
    for r in _read_csv(csv_path):
        try:
            tc = int(float(r.get('tin_chi') or 3))
        except ValueError:
            tc = 3
        ten_mon = clean_course_name(r.get('ten_mon') or '')
        nganh = 'Danh sách gốc (repo)'
        key = (None, nganh, ten_mon)
        if key in hp_seen:
            continue
        hp_seen.add(key)
        hp_docs.append({
            "ma_hp": None,
            "ten_mon": ten_mon,
            "tin_chi": tc,
            "khoa": 'Toán – Tin',
            "khoa_cu": 'Tin học',
            "nganh": nganh,
            "nguon": 'repo gốc',
        })

    # unique-name view used by fuzzy matching
    groups = defaultdict(list)
    for row in hp_docs:
        groups[row['ten_mon']].append(row)

    dm_docs = []
    for name, rows in groups.items():
        credits = Counter(r['tin_chi'] for r in rows if r['tin_chi'] is not None)
        tc = credits.most_common(1)[0][0] if credits else 3
        codes = Counter(r['ma_hp'] for r in rows if r['ma_hp'])
        khoa = Counter(r['khoa'] for r in rows if r['khoa'])
        kcu = Counter(r['khoa_cu'] for r in rows if r['khoa_cu'])
        dm_docs.append({
            "ten_mon": name,
            "tin_chi": tc,
            "ma_hp": codes.most_common(1)[0][0] if codes else None,
            "khoa": khoa.most_common(1)[0][0] if khoa else None,
            "so_nganh": str(len({r['nganh'] for r in rows})),
            "khoa_cu": kcu.most_common(1)[0][0] if kcu else None,
        })

    hp_col = mdb["hoc_phan"]
    dm_col = mdb["danh_muc_mon"]
    hp_col.delete_many({})
    dm_col.delete_many({})
    if hp_docs:
        hp_col.insert_many(hp_docs, ordered=False)
    if dm_docs:
        dm_col.insert_many(dm_docs, ordered=False)

    _cache = None
    clear_lookup_cache()
    total = len(dm_docs)
    print(f"[db] Seed ({_backend}): {n_hp} dòng học phần UED ({len(hp_docs)} unique), {total} môn vào MongoDB db='{_db_name}'")
    return total


def ensure_catalog(wait: float = 20) -> None:
    """Nạp danh mục môn khi MongoDB còn trống, chỉ một tiến trình làm.

    Máy chủ kiểu Vercel mở nhiều bản cùng lúc trên một MongoDB mới tinh. Bản nào giành được
    khóa thì nạp, các bản khác chờ; bản nạp chết giữa chừng thì bản khác nạp lại.
    """
    global _cache
    if _backend != "mongodb_atlas":
        if not all_subjects():
            seed_from_csv()
        return
    from pymongo.errors import DuplicateKeyError
    locks = _mongo_db["app_locks"]
    if get_collection("danh_muc_mon").count_documents({}, limit=1) and not locks.find_one({"_id": "catalog"}):
        return
    deadline = time.time() + wait
    while True:
        try:
            claim = locks.update_one({"_id": "catalog", "until": {"$lt": time.time()}},
                                     {"$set": {"until": time.time() + 60}}, upsert=True)
        except DuplicateKeyError:  # bản khác đang nạp
            if time.time() > deadline:
                raise RuntimeError("Danh mục môn đang được nạp, thử lại sau ít giây.")
            time.sleep(.3)
            if locks.find_one({"_id": "catalog"}) is None:
                _cache = None
                return
            continue
        try:
            # Khóa cũ bị bỏ lại nghĩa là lần nạp trước dở dang, phải nạp lại dù đã có vài dòng.
            if claim.upserted_id is None or not get_collection("danh_muc_mon").count_documents({}, limit=1):
                seed_from_csv()
        finally:
            locks.delete_one({"_id": "catalog"})
        return


# ========================================================
# Query Helpers
# ========================================================
def all_subjects() -> list[dict]:
    """Cached list of dicts with precomputed normalized names for fuzzy matching."""
    global _cache
    if _cache is None:
        from utils import normalize
        rows = list(get_collection("danh_muc_mon").find(
            {},
            {"_id": 0, "ten_mon": 1, "tin_chi": 1, "ma_hp": 1, "khoa": 1, "khoa_cu": 1},
        ))
        cleaned = []
        seen = set()
        for r in rows:
            name = clean_course_name(r.get('ten_mon') or '')
            if name in seen:
                continue
            seen.add(name)
            cleaned.append({
                "ten_mon": name,
                "tin_chi": r.get('tin_chi'),
                "ma_hp": r.get('ma_hp'),
                "khoa": r.get('khoa'),
                "khoa_cu": r.get('khoa_cu'),
                "norm": normalize(name),
            })
        _cache = cleaned
    return _cache


def by_code(code: str) -> dict | None:
    r = get_collection("hoc_phan").find_one({"ma_hp": code}, {"_id": 0, "ten_mon": 1, "tin_chi": 1})
    if not r:
        return None
    return {"ten_mon": clean_course_name(r.get("ten_mon") or ""), "tin_chi": r.get("tin_chi")}


_CATALOG = {}


def match_course(code: str, name: str) -> tuple[str, dict | None, bool]:
    """Đối chiếu mã đọc từ ảnh với tên cùng dòng. Trả về (mã, môn, tên và mã có khớp nhau không).

    Ảnh mờ hay đọc sai một hai chữ số, và mã sai có thể trùng mã của môn khác. Chỉ sửa mã khi
    tên trên ảnh khớp rõ với đúng môn mang mã gần giống.
    """
    from rapidfuzz import fuzz
    from utils import normalize
    q = re.sub(r"^[\d\s-]+", "", normalize(name or ""))
    own = by_code(code) if code else None
    if not code or len(q) < 4:
        return code, own, True
    alike = fuzz.ratio(q, normalize(own["ten_mon"])) if own else 0
    if alike >= 72:
        return code, own, True
    best = None
    for other, norm, hit in _codes():
        off = sum(a != b for a, b in zip(code, other)) if len(other) == len(code) else 9
        if off > 2:
            continue
        near = fuzz.ratio(q, norm)
        if near >= 82 and near > alike + 15 and (best is None or (near, -off) > best[0]):
            best = ((near, -off), other, hit)
    if best:
        return best[1], best[2], True
    if own is None:  # mã không có trong danh mục thì chắc chắn đọc sai: nhận môn có mã gần giống nếu tên vượt hẳn các môn khác
        near = sorted(((fuzz.ratio(q, norm), other, hit) for other, norm, hit in _codes()
                       if len(other) == len(code) and sum(a != b for a, b in zip(code, other)) <= 2), key=lambda v: -v[0])
        if near and near[0][0] >= 60 and (len(near) == 1 or near[0][0] - near[1][0] >= 12):
            return near[0][1], near[0][2], False
    return code, own, bool(own) and alike >= 45
_catalog_lock = threading.RLock()


def _catalog(fn):
    """Danh mục môn chỉ đổi khi nạp lại CSV, nên mỗi tiến trình đọc MongoDB một lần rồi giữ trong bộ nhớ."""
    @functools.wraps(fn)
    def cached(*args):
        key = (fn.__name__, args)
        found = _CATALOG.get(key)
        if found is None:
            with _catalog_lock:  # nhiều luồng hỏi cùng lúc thì chỉ một luồng tính
                found = _CATALOG.get(key)
                if found is None:
                    if len(_CATALOG) > 1000:
                        _CATALOG.clear()
                    found = _CATALOG[key] = fn(*args)
        return found
    return cached


@_catalog
def _programs() -> list[dict]:
    rows = list(get_collection("hoc_phan").find(
        {"nganh": {"$nin": [None, "", "Danh sách gốc (repo)"]}},
        {"_id": 0, "nganh": 1, "khoa": 1, "tin_chi": 1},
    ))
    grouped = defaultdict(lambda: {"khoas": [], "count": 0, "credits": 0})
    for r in rows:
        nganh = r.get("nganh")
        if not nganh:
            continue
        g = grouped[nganh]
        if r.get("khoa"):
            g["khoas"].append(r["khoa"])
        g["count"] += 1
        g["credits"] += int(r.get("tin_chi") or 0)
    out = [{
        "nganh": nganh,
        "khoa": min(g["khoas"]) if g["khoas"] else "",
        "so_mon": g["count"],
        "tin_chi": g["credits"],
    } for nganh, g in grouped.items()]
    out.sort(key=lambda x: (x["khoa"] or "", x["nganh"] or ""))
    return out


def list_programs() -> list[dict]:
    return copy.deepcopy(_programs())


@_catalog
def _program_rows(nganh: str) -> list[dict]:
    rows = list(get_collection("hoc_phan").find(
        {"nganh": nganh},
        {"_id": 0, "ma_hp": 1, "ten_mon": 1, "tin_chi": 1},
    ).sort([("ten_mon", 1), ("ma_hp", 1)]))
    return rows


def program_courses(nganh: str) -> list[dict]:
    return copy.deepcopy(_program_rows(nganh))


@_catalog
def _grouped_courses(khoa: str, nganh: str) -> list[dict]:
    hp_col = get_collection("hoc_phan")
    flt: dict = {"nganh": {"$ne": "Danh sách gốc (repo)"}}
    if khoa:
        flt["$or"] = [{"khoa": khoa}, {"khoa_cu": khoa}]
    if nganh:
        flt["nganh"] = nganh
    rows = list(hp_col.find(flt, {"_id": 0, "ma_hp": 1, "ten_mon": 1, "tin_chi": 1, "khoa": 1, "nganh": 1}))
    grouped = {}
    for r in rows:
        ma = r.get("ma_hp") or ""
        ten = r.get("ten_mon") or ""
        key = (ma, ten)
        g = grouped.get(key)
        if g is None:
            g = {
                "ma_hp": ma,
                "ten_mon": clean_course_name(ten),
                "tin_chi": int(r.get("tin_chi") or 0),
                "khoa": r.get("khoa") or "",
                "programs": [],
            }
            grouped[key] = g
        else:
            tc = int(r.get("tin_chi") or 0)
            if tc > g["tin_chi"]:
                g["tin_chi"] = tc
            if r.get("khoa") and (not g["khoa"] or r["khoa"] < g["khoa"]):
                g["khoa"] = r["khoa"]
        ng = r.get("nganh")
        if ng and ng not in g["programs"]:
            g["programs"].append(ng)
    return sorted(grouped.values(), key=lambda x: x["ten_mon"])


@_catalog
def _search_index(khoa: str, nganh: str) -> list[tuple]:
    from utils import normalize
    return [(normalize(c["ten_mon"]), normalize(c["ma_hp"]), c) for c in _grouped_courses(khoa, nganh)]


@_catalog
def _ranked_courses(q: str, khoa: str, nganh: str) -> list[dict]:
    if not q:
        return _grouped_courses(khoa, nganh)
    from utils import normalize
    from rapidfuzz import fuzz
    key = normalize(q)

    def rank(name, code):
        if key in (name, code):
            return 102
        if key in name or key in code:
            return 101
        return 0 if key.isdigit() else fuzz.WRatio(key, name)
    scored = [(rank(name, code), course) for name, code, course in _search_index(khoa, nganh)]
    return [course for score, course in sorted(scored, key=lambda pair: -pair[0]) if score >= 86]


def query_courses(q: str = "", khoa: str = "", nganh: str = "", limit: int = 30, offset: int = 0) -> tuple[int, list[dict]]:
    ordered = _ranked_courses(q, khoa, nganh)
    return len(ordered), copy.deepcopy(ordered[offset: offset + limit])


@_catalog
def stats() -> dict:
    hp_col = get_collection("hoc_phan")
    dm_col = get_collection("danh_muc_mon")
    rows = list(hp_col.find({}, {"_id": 0, "khoa": 1, "khoa_cu": 1, "nganh": 1, "ten_mon": 1, "ma_hp": 1}))
    by_khoa = defaultdict(lambda: {"nganhs": set(), "mons": set()})
    by_old = defaultdict(lambda: {"nganhs": set(), "mons": set()})
    codes = set()
    for r in rows:
        if r.get("ma_hp"):
            codes.add(r["ma_hp"])
        k = r.get("khoa") or ""
        by_khoa[k]["nganhs"].add(r.get("nganh") or "")
        by_khoa[k]["mons"].add(r.get("ten_mon") or "")
        kcu = r.get("khoa_cu") or ""
        if kcu:
            by_old[kcu]["nganhs"].add(r.get("nganh") or "")
            by_old[kcu]["mons"].add(r.get("ten_mon") or "")
    return {
        'subjects': dm_col.count_documents({}),
        'rows': len(rows),
        'codes': len(codes),
        'faculties': [
            {"khoa": k, "nganh": len(v["nganhs"]), "so_mon": len(v["mons"])}
            for k, v in sorted(by_khoa.items(), key=lambda item: item[0])
        ],
        'faculties_old': [
            {"khoa": k, "nganh": len(v["nganhs"]), "so_mon": len(v["mons"])}
            for k, v in sorted(by_old.items(), key=lambda item: item[0])
        ],
    }


@_catalog
def _codes() -> list[tuple]:
    from utils import normalize
    seen = {}
    for r in get_collection("hoc_phan").find({}, {"_id": 0, "ma_hp": 1, "ten_mon": 1, "tin_chi": 1}):
        name = clean_course_name(r.get("ten_mon") or "")
        if r.get("ma_hp"):
            seen.setdefault((str(r["ma_hp"]), name), {"ten_mon": name, "tin_chi": r.get("tin_chi")})
    return [(code, normalize(name), hit) for (code, name), hit in seen.items()]


def _build_course_index() -> list[dict]:
    from utils import normalize
    rows = list(get_collection("hoc_phan").find(
        {"nganh": {"$nin": [None, "", "Danh sách gốc (repo)"]}},
        {"_id": 0, "ma_hp": 1, "ten_mon": 1, "tin_chi": 1, "khoa": 1, "nganh": 1},
    ))
    grouped = {}
    for row in rows:
        name = clean_course_name(row.get("ten_mon") or "")
        item = grouped.get(name)
        if item is None:
            item = {
                "ten_mon": name,
                "ma_hp": row.get("ma_hp") or "",
                "tin_chi": row.get("tin_chi"),
                "khoa": row.get("khoa") or "",
                "programs": [],
                "norm": normalize(name),
                "code": str(row.get("ma_hp") or "").lower(),
            }
            grouped[name] = item
        if row.get("ma_hp") and not item["ma_hp"]:
            item["ma_hp"] = row["ma_hp"]
            item["code"] = str(row["ma_hp"]).lower()
        program = row.get("nganh")
        if program and program not in item["programs"]:
            item["programs"].append(program)
    return list(grouped.values())


def course_index() -> list[dict]:
    global _course_index
    index = _course_index
    if index is None:
        with _catalog_lock:
            index = _course_index
            if index is None:
                index = _course_index = _build_course_index()
    return index


def warm_catalog() -> None:
    """Dựng sẵn danh mục môn để người đầu tiên mở app không phải chờ."""
    course_index()
    stats()
    _programs()
    _search_index("", "")


def lookup_courses(query, limit=12):
    """Accent-insensitive lookup. Results are cached in this process."""
    from utils import normalize
    q = normalize(query)
    if len(q) < 2:
        return []
    limit = max(1, min(int(limit or 12), 20))
    key = (q, limit)
    cached = _lookup_cache.get(key)
    if cached is not None:
        return cached
    rows = course_index()
    found = [row for row in rows if q in row["norm"] or (row["code"] and q in row["code"])]
    found.sort(key=lambda row: (not row["norm"].startswith(q), len(row["norm"]), row["ten_mon"]))
    if len(found) < limit:
        try:
            from rapidfuzz import fuzz, process
            seen = {row["ten_mon"] for row in found}
            for _match, score, idx in process.extract(q, [row["norm"] for row in rows], scorer=fuzz.WRatio, limit=limit * 2):
                row = rows[idx]
                if score >= 86 and row["ten_mon"] not in seen:
                    found.append(row)
                    seen.add(row["ten_mon"])
        except ImportError:
            pass
    out = [{
        "ten_mon": row["ten_mon"],
        "ma_hp": row["ma_hp"],
        "tin_chi": row["tin_chi"],
        "khoa": row["khoa"],
        "programs": row["programs"][:6],
        "program_count": len(row["programs"]),
    } for row in found[:limit]]
    if len(_lookup_cache) > 64:
        _lookup_cache.clear()
    _lookup_cache[key] = out
    return out


def clear_lookup_cache():
    global _course_index
    _CATALOG.clear()
    _lookup_cache.clear()
    _course_index = None


def search_subjects(query, limit=20, khoa=None):
    """Accent-insensitive substring + fuzzy search (rapidfuzz)."""
    from utils import normalize
    q = normalize(query)
    if not q:
        return []
    subs = all_subjects()
    if khoa:
        subs = [s for s in subs if khoa in (s['khoa'], s['khoa_cu'])]
    out = [s for s in subs if q in s['norm']]
    out.sort(key=lambda s: (not s['norm'].startswith(q), len(s['norm'])))
    if len(out) < limit:
        try:
            from rapidfuzz import process, fuzz
            seen = {s['ten_mon'] for s in out}
            for _, score, idx in process.extract(q, [s['norm'] for s in subs], scorer=fuzz.WRatio, limit=limit * 2):
                if score >= 86 and subs[idx]['ten_mon'] not in seen:
                    out.append(subs[idx])
                    seen.add(subs[idx]['ten_mon'])
        except ImportError:
            pass
    return [{
        'ten_mon': s['ten_mon'],
        'tin_chi': s['tin_chi'],
        'ma_hp': s['ma_hp'],
        'khoa': s['khoa'] + (f" (cũ: {s['khoa_cu']})" if s['khoa_cu'] else '') if s['khoa'] else s['khoa'],
    } for s in out[:limit]]
