"""Data access.

The backend uses the Supabase *secret* (service-role) key and enforces authorization
explicitly in `app.security.authz` before every operation. RLS policies in the
database provide defence in depth for any direct client access.

`InMemoryDB` implements the small subset of the PostgREST query-builder API that the
repositories use, so the whole HTTP API can be integration-tested without a network.
"""
from __future__ import annotations

import copy
import uuid
from datetime import datetime, timezone
from typing import Any, Protocol

from app.config import get_settings


class DB(Protocol):
    def table(self, name: str) -> Any: ...
    @property
    def storage(self) -> Any: ...


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


# --------------------------------------------------------------------------- real

_client = None


def get_db() -> DB:
    global _client
    if _client is None:
        s = get_settings()
        if s.supabase_url and s.supabase_secret_key:
            from supabase import create_client

            _client = create_client(s.supabase_url, s.supabase_secret_key)
        elif s.environment == "development":
            from scripts.seed_demo import populate_local_dev_db

            mem = InMemoryDB()
            populate_local_dev_db(mem)
            _client = mem
        else:
            raise RuntimeError("SUPABASE_URL and SUPABASE_SECRET_KEY must be configured")
    return _client


def is_local_dev_db() -> bool:
    return isinstance(_client, InMemoryDB) or (not get_settings().supabase_url and get_settings().environment == "development")


# --------------------------------------------------------------------------- fake

class _Result:
    def __init__(self, data: Any):
        self.data = data


class _Query:
    def __init__(self, db: "InMemoryDB", name: str):
        self.db, self.name = db, name
        self.filters: list = []
        self.op = "select"
        self.payload: Any = None
        self.on_conflict: str | None = None
        self._order: list[tuple[str, bool]] = []
        self._limit: int | None = None
        self._single = False

    # builders
    def select(self, *_a, **_k):
        self.op = "select" if self.op == "select" else self.op
        return self

    def insert(self, payload):
        self.op, self.payload = "insert", payload
        return self

    def upsert(self, payload, on_conflict: str | None = None, **_k):
        self.op, self.payload, self.on_conflict = "upsert", payload, on_conflict
        return self

    def update(self, payload):
        self.op, self.payload = "update", payload
        return self

    def delete(self):
        self.op = "delete"
        return self

    def eq(self, col, val):
        self.filters.append(lambda r: r.get(col) == val)
        return self

    def neq(self, col, val):
        self.filters.append(lambda r: r.get(col) != val)
        return self

    def in_(self, col, vals):
        vals = list(vals)
        self.filters.append(lambda r: r.get(col) in vals)
        return self

    def is_(self, col, val):
        target = None if val in (None, "null") else val
        self.filters.append(lambda r: r.get(col) is target)
        return self

    def gte(self, col, val):
        self.filters.append(lambda r: r.get(col) is not None and r.get(col) >= val)
        return self

    def lte(self, col, val):
        self.filters.append(lambda r: r.get(col) is not None and r.get(col) <= val)
        return self

    def order(self, col, desc: bool = False):
        self._order.append((col, desc))
        return self

    def limit(self, n):
        self._limit = n
        return self

    def maybe_single(self):
        self._single = True
        return self

    def _match(self, r):
        return all(f(r) for f in self.filters)

    def execute(self):
        rows = self.db.tables.setdefault(self.name, [])
        if self.op == "select":
            out = [copy.deepcopy(r) for r in rows if self._match(r)]
            for col, desc in reversed(self._order):
                out.sort(key=lambda r: (r.get(col) is None, r.get(col)), reverse=desc)
            if self._limit is not None:
                out = out[: self._limit]
            if self._single:
                return _Result(out[0] if out else None)
            return _Result(out)
        if self.op in ("insert", "upsert"):
            items = self.payload if isinstance(self.payload, list) else [self.payload]
            created = []
            for item in items:
                item = copy.deepcopy(item)
                if self.op == "upsert" and self.on_conflict:
                    keys = [k.strip() for k in self.on_conflict.split(",")]
                    existing = next((r for r in rows if all(r.get(k) == item.get(k) for k in keys)), None)
                    if existing:
                        existing.update(item)
                        created.append(copy.deepcopy(existing))
                        continue
                self.db.check_unique(self.name, item)
                item.setdefault("id", str(uuid.uuid4()) if self.name not in self.db.text_pk else item.get("id"))
                item.setdefault("created_at", now_iso())
                for k, v in self.db.defaults.get(self.name, {}).items():
                    item.setdefault(k, copy.deepcopy(v))
                rows.append(item)
                created.append(copy.deepcopy(item))
            return _Result(created)
        if self.op == "update":
            out = []
            for r in rows:
                if self._match(r):
                    r.update(copy.deepcopy(self.payload))
                    out.append(copy.deepcopy(r))
            return _Result(out)
        if self.op == "delete":
            keep, out = [], []
            for r in rows:
                (out if self._match(r) else keep).append(r)
            self.db.tables[self.name] = keep
            return _Result(out)
        raise ValueError(self.op)


class UniqueViolation(Exception):
    pass


class _Bucket:
    def __init__(self, store: dict, name: str):
        self.store, self.name = store, name

    def upload(self, path, file, file_options=None):
        self.store[(self.name, path)] = (file, (file_options or {}).get("content-type"))
        return {"path": path}

    def download(self, path):
        return self.store[(self.name, path)][0]

    def create_signed_url(self, path, expires_in):
        return {"signedURL": f"https://storage.test/{self.name}/{path}?expires={expires_in}"}


class _Storage:
    def __init__(self):
        self.files: dict = {}

    def from_(self, bucket):
        return _Bucket(self.files, bucket)


class InMemoryDB:
    """Test double for the Supabase client (tables + storage)."""

    unique_keys = {
        "exercise_attempts": ["idempotency_key"],
        "assessment_responses": ["idempotency_key"],
        "assessment_observations": ["idempotency_key"],
        "parent_questionnaire_responses": ["child_id"],
        "teacher_invitations": ["token_hash"],
        "child_logins": ["login_id", "child_id"],
        "child_sessions": ["token_hash"],
        "adaptive_attempts": ["idempotency_key"],
    }
    text_pk = {"educational_concepts", "assessment_items"}
    defaults = {
        "children": {"interests": [], "strengths": [], "favorite_activities": [], "stated_content_preferences": [],
                     "share_educational_context": False, "share_observations": True, "onboarding_step": 1,
                     "onboarding_completed": False, "profile_version": 1, "avatar": "owl"},
        "classroom_memberships": {"status": "active"},
        "teacher_invitations": {"status": "active", "failed_attempts": 0},
        "adapted_variants": {"is_current": True, "version": 1, "status": "pending", "source_references": []},
        "educational_recommendations": {"status": "proposed", "supporting_observations": []},
        "parent_teacher_observations": {"shared": True},
    }

    def __init__(self):
        self.tables: dict[str, list[dict]] = {}
        self._storage = _Storage()

    def table(self, name):
        return _Query(self, name)

    @property
    def storage(self):
        return self._storage

    def check_unique(self, name, item):
        for key in self.unique_keys.get(name, []):
            if item.get(key) is not None and any(r.get(key) == item.get(key) for r in self.tables.get(name, [])):
                raise UniqueViolation(f"duplicate key {key} on {name}")
