"""Secure teacher invitation codes.

* Codes are random (≈ 40 bits from an unambiguous alphabet), shown once to the parent.
* Only a SHA-256 hash (peppered with the server secret) is stored.
* The internal child id is never part of the code.
"""
from __future__ import annotations

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from app.config import get_settings

ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no 0/O, 1/I/L
MAX_FAILED_ATTEMPTS = 5


def generate_code() -> str:
    raw = "".join(secrets.choice(ALPHABET) for _ in range(8))
    return f"{raw[:4]}-{raw[4:]}"


def normalize_code(code: str) -> str:
    c = "".join(ch for ch in code.upper() if ch.isalnum())
    return f"{c[:4]}-{c[4:]}" if len(c) == 8 else c


def hash_code(code: str) -> str:
    pepper = (get_settings().supabase_secret_key or "dev-pepper").encode()
    return hmac.new(pepper, normalize_code(code).encode(), hashlib.sha256).hexdigest()


def new_expiry(now: datetime | None = None) -> datetime:
    return (now or datetime.now(timezone.utc)) + timedelta(hours=get_settings().invitation_ttl_hours)


@dataclass
class InvitationCheck:
    ok: bool
    code: str  # machine-readable reason
    message: str


def _parse_ts(v) -> datetime:
    if isinstance(v, datetime):
        return v if v.tzinfo else v.replace(tzinfo=timezone.utc)
    return datetime.fromisoformat(str(v).replace("Z", "+00:00"))


def check_invitation(inv: dict | None, now: datetime | None = None) -> InvitationCheck:
    """Pure validation used by the redemption endpoint (and unit tests)."""
    now = now or datetime.now(timezone.utc)
    if not inv:
        return InvitationCheck(False, "invalid", "Code d'invitation invalide.")
    if inv.get("status") == "revoked":
        return InvitationCheck(False, "revoked", "Cette invitation a été révoquée par le parent.")
    if inv.get("status") == "used":
        return InvitationCheck(False, "used", "Cette invitation a déjà été utilisée.")
    if inv.get("failed_attempts", 0) >= MAX_FAILED_ATTEMPTS:
        return InvitationCheck(False, "locked", "Invitation bloquée après plusieurs essais.")
    if _parse_ts(inv["expires_at"]) <= now:
        return InvitationCheck(False, "expired", "Cette invitation a expiré. Demandez un nouveau code au parent.")
    return InvitationCheck(True, "ok", "Invitation valide.")
