"""Simple JSON-file storage for users, documents, conversations, runtime settings.

For production swap with a real DB (Postgres + SQLAlchemy). Kept dependency-free
here so the project runs out of the box.
"""
from __future__ import annotations

import json
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional
from uuid import uuid4

from .config import get_settings
from .security import hash_password, verify_password

settings = get_settings()
_LOCK = threading.RLock()


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def _path(name: str) -> Path:
    return Path(settings.data_dir) / name


def _load(name: str, default: Any) -> Any:
    p = _path(name)
    if not p.exists():
        return default
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return default


def _save(name: str, value: Any) -> None:
    p = _path(name)
    p.parent.mkdir(parents=True, exist_ok=True)
    tmp = p.with_suffix(p.suffix + ".tmp")
    tmp.write_text(json.dumps(value, indent=2, default=str), encoding="utf-8")
    tmp.replace(p)


# ---------------- Users ----------------

USERS_FILE = "users.json"


def seed_admin_if_empty() -> None:
    with _LOCK:
        users = _load(USERS_FILE, [])
        if users:
            return
        users.append({
            "email": settings.admin_email.lower(),
            "password_hash": hash_password(settings.admin_password),
            "role": "admin",
            "created_at": _now(),
        })
        _save(USERS_FILE, users)


def authenticate(email: str, password: str) -> Optional[Dict[str, Any]]:
    with _LOCK:
        users = _load(USERS_FILE, [])
        for u in users:
            if u["email"].lower() == email.lower() and verify_password(password, u["password_hash"]):
                return {"email": u["email"], "role": u.get("role", "admin")}
    return None


# ---------------- Documents ----------------

DOCS_FILE = "documents.json"


def list_documents() -> List[Dict[str, Any]]:
    with _LOCK:
        return _load(DOCS_FILE, [])


def add_document(filename: str, size_bytes: int, chunks: int, status: str = "ready",
                 error: Optional[str] = None, doc_id: Optional[str] = None) -> Dict[str, Any]:
    doc = {
        "id": doc_id or uuid4().hex,
        "filename": filename,
        "size_bytes": size_bytes,
        "uploaded_at": _now(),
        "chunks": chunks,
        "status": status,
        "error": error,
    }
    with _LOCK:
        docs = _load(DOCS_FILE, [])
        docs.append(doc)
        _save(DOCS_FILE, docs)
    return doc


def remove_document(doc_id: str) -> Optional[Dict[str, Any]]:
    with _LOCK:
        docs = _load(DOCS_FILE, [])
        for i, d in enumerate(docs):
            if d["id"] == doc_id:
                removed = docs.pop(i)
                _save(DOCS_FILE, docs)
                return removed
    return None


def get_document(doc_id: str) -> Optional[Dict[str, Any]]:
    with _LOCK:
        for d in _load(DOCS_FILE, []):
            if d["id"] == doc_id:
                return d
    return None


def clear_documents() -> None:
    with _LOCK:
        _save(DOCS_FILE, [])


# ---------------- Conversations ----------------

CONVS_FILE = "conversations.json"


def list_conversations(user_email: Optional[str] = None) -> List[Dict[str, Any]]:
    with _LOCK:
        convs = _load(CONVS_FILE, [])
    if user_email is not None:
        convs = [c for c in convs if c.get("user_email") == user_email]
    convs.sort(key=lambda c: c.get("updated_at", ""), reverse=True)
    return convs


def get_conversation(conv_id: str, user_email: Optional[str] = None) -> Optional[Dict[str, Any]]:
    with _LOCK:
        for c in _load(CONVS_FILE, []):
            if c["id"] == conv_id:
                if user_email is not None and c.get("user_email") != user_email:
                    return None
                return c
    return None


def upsert_conversation(conv: Dict[str, Any]) -> Dict[str, Any]:
    with _LOCK:
        convs = _load(CONVS_FILE, [])
        for i, c in enumerate(convs):
            if c["id"] == conv["id"]:
                convs[i] = conv
                _save(CONVS_FILE, convs)
                return conv
        convs.append(conv)
        _save(CONVS_FILE, convs)
        return conv


def delete_conversation(conv_id: str, user_email: Optional[str] = None) -> bool:
    with _LOCK:
        convs = _load(CONVS_FILE, [])
        target = next((c for c in convs if c["id"] == conv_id), None)
        if target is None:
            return False
        if user_email is not None and target.get("user_email") != user_email:
            return False
        new = [c for c in convs if c["id"] != conv_id]
        _save(CONVS_FILE, new)
        return True


def append_message(conv_id: Optional[str], role: str, content: str,
                   citations: Optional[List[Dict[str, Any]]] = None,
                   title_hint: Optional[str] = None,
                   user_email: Optional[str] = None) -> Dict[str, Any]:
    with _LOCK:
        convs = _load(CONVS_FILE, [])
        conv = None
        if conv_id:
            for c in convs:
                if c["id"] == conv_id:
                    conv = c
                    break
        if conv is None:
            conv = {
                "id": uuid4().hex,
                "title": (title_hint or content)[:60],
                "created_at": _now(),
                "updated_at": _now(),
                "user_email": user_email,
                "messages": [],
            }
            convs.append(conv)

        conv["messages"].append({
            "role": role,
            "content": content,
            "timestamp": _now(),
            "citations": citations,
        })
        conv["updated_at"] = _now()
        _save(CONVS_FILE, convs)
        return conv


# ---------------- Runtime settings ----------------

RUNTIME_FILE = "runtime_settings.json"


def get_runtime_settings() -> Dict[str, Any]:
    with _LOCK:
        data = _load(RUNTIME_FILE, {})
    return {
        "active_provider": data.get("active_provider", settings.default_llm_provider),
        "active_model": data.get("active_model", settings.default_llm_model),
        "default_temperature": data.get("default_temperature", settings.default_temperature),
        "default_top_k": data.get("default_top_k", settings.default_top_k),
        "rerank_enabled": data.get("rerank_enabled", settings.rerank_enabled),
    }


def update_runtime_settings(patch: Dict[str, Any]) -> Dict[str, Any]:
    with _LOCK:
        current = get_runtime_settings()
        for k, v in patch.items():
            if v is not None:
                current[k] = v
        _save(RUNTIME_FILE, current)
    return current
