"""Authentication: verifies the Supabase access token server-side and loads the profile."""
from __future__ import annotations

import time
from dataclasses import dataclass

from fastapi import Depends, Header, HTTPException, status

from app.db import DB, get_db


@dataclass(frozen=True)
class CurrentUser:
    id: str
    role: str  # 'parent' | 'teacher'
    display_name: str
    locale: str = "fr"
    email: str | None = None


_token_cache: dict[str, tuple[float, str, str | None]] = {}
_TTL = 60.0


def _verify_token(db: DB, token: str) -> tuple[str, str | None]:
    # Local dev mode (only when SUPABASE_URL is unset and ENVIRONMENT=development):
    # accepts "dev:<user_id>" tokens issued by the local dev auth endpoint.
    from app.config import get_settings
    from app.db import InMemoryDB

    if isinstance(db, InMemoryDB) and get_settings().environment == "development" and token.startswith("dev:"):
        uid = token.split(":", 1)[1].strip()
        return uid, f"{uid[:8]}@demo.edu.tn"

    hit = _token_cache.get(token)
    if hit and hit[0] > time.time():
        return hit[1], hit[2]
    try:
        res = db.auth.get_user(token)  # validated by Supabase Auth (signature + expiry)
        user = res.user
    except Exception:  # noqa: BLE001 - any failure is an auth failure
        user = None
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"code": "session_expired", "message": "Session invalide ou expirée."})
    _token_cache[token] = (time.time() + _TTL, user.id, getattr(user, "email", None))
    return user.id, getattr(user, "email", None)


def get_current_user(authorization: str | None = Header(default=None), db: DB = Depends(get_db)) -> CurrentUser:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail={"code": "unauthenticated", "message": "Authentification requise."})
    token = authorization.split(" ", 1)[1].strip()
    user_id, email = _verify_token(db, token)
    profile = db.table("profiles").select("*").eq("id", user_id).maybe_single().execute()
    data = profile.data if profile else None
    if not data:
        raise HTTPException(status.HTTP_403_FORBIDDEN, detail={"code": "no_profile", "message": "Profil introuvable."})
    return CurrentUser(id=data["id"], role=data["role"], display_name=data["display_name"], locale=data.get("locale", "fr"), email=email)
