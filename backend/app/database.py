"""
=============================================================================
ResearchSathi - Persistent Relational & Conversation Vector Database
=============================================================================
Storage implementation using SQLite with binary embedding serialization
for full conversation history persistence and semantic turn retrieval.
"""

import os
import time
import json
import hashlib
import logging
import sqlite3
import numpy as np
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional, Iterator
from app.core.config import get_settings

logger = logging.getLogger("researchsathi.db")

settings = get_settings()
DB_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "data"))
DB_PATH = os.environ.get("RESEARCHSATHI_DB_PATH", os.path.join(DB_DIR, settings.RESEARCHSATHI_DB_PATH))


def _utc_now_iso() -> str:
    """Returns timezone-aware UTC ISO-8601 timestamp without deprecation warnings."""
    return datetime.now(timezone.utc).isoformat()


def _safe_json_loads(raw: Optional[str], default: Any, field: str, doc_id: str) -> Any:
    if not raw:
        return default
    try:
        parsed = json.loads(raw)
        return parsed if isinstance(parsed, type(default)) else default
    except (json.JSONDecodeError, TypeError) as exc:
        logger.warning("Corrupt %s JSON for paper '%s': %s", field, doc_id, exc)
        return default


def get_db_connection() -> sqlite3.Connection:
    """Provides a thread-safe connection with dictionary row factory, WAL mode, and secure_delete."""
    db_dir = os.path.dirname(DB_PATH)
    if db_dir:
        os.makedirs(db_dir, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, check_same_thread=False, timeout=10.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode = WAL;")
    conn.execute("PRAGMA synchronous = NORMAL;")
    conn.execute("PRAGMA foreign_keys = ON;")
    conn.execute("PRAGMA secure_delete = ON;")
    conn.execute("PRAGMA busy_timeout = 5000;")
    conn.execute("PRAGMA temp_store = MEMORY;")
    conn.execute("PRAGMA cache_size = -16000;")
    conn.execute("PRAGMA mmap_size = 67108864;")
    conn.execute("PRAGMA wal_autocheckpoint = 1000;")
    return conn


@contextmanager
def db_session() -> Iterator[sqlite3.Connection]:
    """Context manager wrapping SQLite connection commit/rollback and cleanup."""
    conn = get_db_connection()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def init_db():
    """Initializes tables for sessions, messages, and vector representations."""
    conn = get_db_connection()
    cursor = conn.cursor()

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        active_document_id TEXT NOT NULL,
        mode TEXT NOT NULL DEFAULT 'qa',
        project_id TEXT DEFAULT '',
        user_id TEXT DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)
    cursor.execute("PRAGMA table_info(sessions)")
    cols = [col[1] for col in cursor.fetchall()]
    if "project_id" not in cols:
        cursor.execute("ALTER TABLE sessions ADD COLUMN project_id TEXT DEFAULT ''")
    if "user_id" not in cols:
        cursor.execute("ALTER TABLE sessions ADD COLUMN user_id TEXT DEFAULT ''")

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        sender TEXT NOT NULL,
        text TEXT NOT NULL,
        citations_json TEXT DEFAULT '[]',
        model TEXT DEFAULT 'arc-1a',
        detected_language TEXT DEFAULT 'auto',
        timestamp TEXT NOT NULL,
        metadata_json TEXT DEFAULT '{}',
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS conversation_vectors (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        message_id TEXT NOT NULL,
        sender TEXT NOT NULL,
        turn_index INTEGER NOT NULL,
        text_chunk TEXT NOT NULL,
        embedding BLOB NOT NULL,
        timestamp TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (session_id) REFERENCES sessions (id) ON DELETE CASCADE,
        FOREIGN KEY (message_id) REFERENCES messages (id) ON DELETE CASCADE
    )
    """)

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_messages_session ON messages(session_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_messages_session_created ON messages(session_id, created_at DESC)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_sessions_user_proj_updated ON sessions(user_id, project_id, updated_at DESC)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_vectors_session ON conversation_vectors(session_id)")

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS papers (
        id TEXT PRIMARY KEY,
        owner_id TEXT DEFAULT '',
        title TEXT NOT NULL,
        author TEXT DEFAULT '',
        year INTEGER DEFAULT 2026,
        doi TEXT DEFAULT '',
        abstract TEXT DEFAULT '',
        translated_abstract TEXT DEFAULT '',
        sections_json TEXT DEFAULT '[]',
        languages_json TEXT DEFAULT '["EN"]',
        orientation TEXT DEFAULT 'portrait',
        is_draft INTEGER DEFAULT 0,
        metadata_json TEXT DEFAULT '{}',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)
    cursor.execute("PRAGMA table_info(papers)")
    paper_cols = [col[1] for col in cursor.fetchall()]
    if "owner_id" not in paper_cols:
        cursor.execute("ALTER TABLE papers ADD COLUMN owner_id TEXT DEFAULT ''")
        # Backfill owner_id from legacy metadata_json for fast indexed lookups and erasure
        for row in cursor.execute("SELECT id, metadata_json FROM papers").fetchall():
            meta = _safe_json_loads(row[1], {}, "metadata_json", str(row[0]))
            backfill_owner = str(meta.get("owner_id") or meta.get("user_id") or "").strip()
            if backfill_owner:
                cursor.execute("UPDATE papers SET owner_id = ? WHERE id = ?", (backfill_owner, row[0]))
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_papers_draft ON papers(is_draft)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_papers_owner_updated ON papers(owner_id, updated_at DESC)")

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS guest_quotas (
        quota_key TEXT PRIMARY KEY,
        guest_uid TEXT NOT NULL,
        window_start REAL NOT NULL,
        expires_at REAL NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)

    cursor.execute("""
    CREATE TABLE IF NOT EXISTS user_settings (
        user_id TEXT PRIMARY KEY,
        settings_json TEXT NOT NULL,
        updated_at TEXT NOT NULL
    )
    """)

    conn.commit()
    conn.close()


# Ensure database is prepared at module import
init_db()


# ---------------------------------------------------------------------------
# SESSION CRUD OPERATIONS
# ---------------------------------------------------------------------------

def create_session(
    session_id: str,
    title: str,
    active_document_id: str,
    mode: str = "qa",
    project_id: str = "",
    user_id: str = ""
) -> Dict[str, Any]:
    now = _utc_now_iso()
    conn = get_db_connection()
    try:
        conn.execute(
            """
            INSERT INTO sessions (id, title, active_document_id, mode, project_id, user_id, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (session_id, title, active_document_id, mode, project_id or "", user_id or "", now, now)
        )
        conn.commit()
        return {
            "id": session_id,
            "title": title,
            "activeDocumentId": active_document_id,
            "mode": mode,
            "projectId": project_id or "",
            "userId": user_id or "",
            "createdAt": now,
            "updatedAt": now,
            "messageCount": 0
        }
    finally:
        conn.close()


def list_sessions(project_id: Optional[str] = None, user_id: Optional[str] = None) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        query = """
            SELECT s.*, 
                   (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS message_count,
                   (SELECT text FROM messages m WHERE m.session_id = s.id ORDER BY m.created_at DESC LIMIT 1) AS last_message
            FROM sessions s
        """
        conditions = []
        params = []
        if project_id is not None:
            if project_id == "":
                conditions.append("(s.project_id = '' OR s.project_id IS NULL)")
            else:
                conditions.append("s.project_id = ?")
                params.append(project_id)
        if user_id:
            conditions.append("s.user_id = ?")
            params.append(user_id)
        if conditions:
            query += " WHERE " + " AND ".join(conditions)
        query += " ORDER BY s.updated_at DESC"
        cursor.execute(query, params)
        rows = cursor.fetchall()
        result = []
        for r in rows:
            row_dict = dict(r)
            result.append({
                "id": row_dict["id"],
                "title": row_dict["title"],
                "activeDocumentId": row_dict["active_document_id"],
                "mode": row_dict["mode"],
                "projectId": row_dict.get("project_id", ""),
                "userId": row_dict.get("user_id", ""),
                "createdAt": row_dict["created_at"],
                "updatedAt": row_dict["updated_at"],
                "messageCount": row_dict["message_count"],
                "lastMessagePreview": (row_dict["last_message"][:80] + "...") if row_dict.get("last_message") else None
            })
        return result
    finally:
        conn.close()


def get_session(session_id: str) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        row = cursor.fetchone()
        if not row:
            return None
        row_dict = dict(row)
        return {
            "id": row_dict["id"],
            "title": row_dict["title"],
            "activeDocumentId": row_dict["active_document_id"],
            "mode": row_dict["mode"],
            "projectId": row_dict.get("project_id", ""),
            "userId": row_dict.get("user_id", ""),
            "user_id": row_dict.get("user_id", ""),
            "createdAt": row_dict["created_at"],
            "updatedAt": row_dict["updated_at"]
        }
    finally:
        conn.close()


def update_session(
    session_id: str,
    title: Optional[str] = None,
    active_document_id: Optional[str] = None,
    mode: Optional[str] = None
) -> Optional[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        now = _utc_now_iso()
        cur = conn.execute(
            "SELECT id, title, active_document_id, mode FROM sessions WHERE id = ?",
            (session_id,),
        )
        row = cur.fetchone()
        if not row:
            return None

        new_title = title if title is not None else row["title"]
        new_doc = active_document_id if active_document_id is not None else row["active_document_id"]
        new_mode = mode if mode is not None else row["mode"]

        conn.execute(
            """
            UPDATE sessions
            SET title = ?, active_document_id = ?, mode = ?, updated_at = ?
            WHERE id = ?
            """,
            (new_title, new_doc, new_mode, now, session_id),
        )
        conn.commit()
        return {
            "id": session_id,
            "title": new_title,
            "activeDocumentId": new_doc,
            "mode": new_mode,
            "updatedAt": now,
        }
    finally:
        conn.close()


def delete_session(session_id: str) -> bool:
    conn = get_db_connection()
    try:
        conn.execute("DELETE FROM conversation_vectors WHERE session_id = ?", (session_id,))
        conn.execute("DELETE FROM messages WHERE session_id = ?", (session_id,))
        cursor = conn.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        conn.commit()
        return cursor.rowcount > 0
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# MESSAGE CRUD & VECTOR PERSISTENCE
# ---------------------------------------------------------------------------

def add_message(
    session_id: str,
    message_id: str,
    sender: str,
    text: str,
    citations: List[Dict[str, Any]],
    model: str = "arc-1a",
    detected_language: str = "auto",
    timestamp: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
    user_id: str = ""
) -> Dict[str, Any]:
    now = _utc_now_iso()
    ts = timestamp or datetime.now().strftime("%I:%M %p").lstrip("0")
    conn = get_db_connection()
    try:
        # Auto-create session if not present (binding owner user_id)
        cursor = conn.cursor()
        cursor.execute("SELECT id FROM sessions WHERE id = ?", (session_id,))
        if not cursor.fetchone():
            first_title = text[:40] + ("..." if len(text) > 40 else "")
            conn.execute(
                """
                INSERT INTO sessions (id, title, active_document_id, mode, user_id, created_at, updated_at)
                VALUES (?, ?, ?, 'qa', ?, ?, ?)
                """,
                (session_id, first_title or "Research Discussion", "doc-101", user_id or "", now, now)
            )

        citations_str = json.dumps(citations or [])
        metadata_str = json.dumps(metadata or {})

        conn.execute(
            """
            INSERT INTO messages (id, session_id, sender, text, citations_json, model, detected_language, timestamp, metadata_json, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (message_id, session_id, sender, text, citations_str, model, detected_language, ts, metadata_str, now)
        )
        conn.execute("UPDATE sessions SET updated_at = ? WHERE id = ?", (now, session_id))
        conn.commit()

        return {
            "id": message_id,
            "sessionId": session_id,
            "sender": sender,
            "text": text,
            "citations": citations or [],
            "model": model,
            "detectedLanguage": detected_language,
            "timestamp": ts,
            "metadata": metadata or {},
            "createdAt": now
        }
    finally:
        conn.close()


def get_messages(session_id: str, limit: int = 100) -> List[Dict[str, Any]]:
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT * FROM (
                SELECT *, rowid AS _rid FROM messages 
                WHERE session_id = ?
                ORDER BY created_at DESC, rowid DESC
                LIMIT ?
            ) ORDER BY created_at ASC, _rid ASC
            """,
            (session_id, limit)
        )
        rows = cursor.fetchall()
        result = []
        for r in rows:
            try:
                cits = json.loads(r["citations_json"] or "[]")
            except (json.JSONDecodeError, TypeError):
                cits = []
            try:
                meta = json.loads(r["metadata_json"] or "{}")
            except (json.JSONDecodeError, TypeError):
                meta = {}

            result.append({
                "id": r["id"],
                "sessionId": r["session_id"],
                "sender": r["sender"],
                "text": r["text"],
                "citations": cits,
                "model": r["model"],
                "detectedLanguage": r["detected_language"],
                "timestamp": r["timestamp"],
                "metadata": meta,
                "createdAt": r["created_at"]
            })
        return result
    finally:
        conn.close()


def save_message_vector(
    vector_id: str,
    session_id: str,
    message_id: str,
    sender: str,
    turn_index: int,
    text_chunk: str,
    embedding: np.ndarray,
    timestamp: str
):
    now = _utc_now_iso()
    emb_bytes = embedding.astype(np.float32).tobytes()
    conn = get_db_connection()
    try:
        conn.execute(
            """
            INSERT OR REPLACE INTO conversation_vectors 
            (id, session_id, message_id, sender, turn_index, text_chunk, embedding, timestamp, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (vector_id, session_id, message_id, sender, turn_index, text_chunk, emb_bytes, timestamp, now)
        )
        conn.commit()
    finally:
        conn.close()


def search_conversation_vectors(
    session_id: str,
    query_embedding: np.ndarray,
    top_k: int = 3,
    threshold: float = 0.30,
    exclude_message_ids: Optional[List[str]] = None
) -> List[Dict[str, Any]]:
    """
    Computes cosine similarity over conversation memory vectors stored in SQLite.
    Returns the most semantically relevant historical conversation turns.
    """
    conn = get_db_connection()
    try:
        cursor = conn.cursor()
        cursor.execute(
            """
            SELECT id, session_id, message_id, sender, turn_index, text_chunk, embedding, timestamp 
            FROM conversation_vectors 
            WHERE session_id = ?
            """,
            (session_id,)
        )
        rows = cursor.fetchall()
        if not rows:
            return []

        exclude_set = set(exclude_message_ids or [])
        q_norm = np.linalg.norm(query_embedding)
        if q_norm == 0:
            return []

        scored_results = []
        for r in rows:
            if r["message_id"] in exclude_set:
                continue

            v_bytes = r["embedding"]
            v_vec = np.frombuffer(v_bytes, dtype=np.float32)
            v_norm = np.linalg.norm(v_vec)
            if v_norm == 0:
                continue

            cos_sim = float(np.dot(query_embedding, v_vec) / (q_norm * v_norm))
            if cos_sim >= threshold:
                scored_results.append({
                    "id": r["id"],
                    "messageId": r["message_id"],
                    "sender": r["sender"],
                    "turnIndex": r["turn_index"],
                    "text": r["text_chunk"],
                    "timestamp": r["timestamp"],
                    "score": round(cos_sim, 4)
                })

        scored_results.sort(key=lambda x: x["score"], reverse=True)
        return scored_results[:top_k]
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# PAPER PERSISTENCE OPERATIONS
# ---------------------------------------------------------------------------

def save_paper_record(paper: Dict[str, Any]) -> None:
    """Persists a parsed or synced research paper into SQLite."""
    conn = get_db_connection()
    try:
        now = _utc_now_iso()
        doc_id = paper.get("id") or paper.get("document_id") or "doc"
        title = paper.get("title") or "Untitled Document"
        raw_author = paper.get("author") or paper.get("authors") or ""
        if isinstance(raw_author, list):
            author = ", ".join(str(a) for a in raw_author)
        else:
            author = str(raw_author)
        year = int(paper.get("year") or 2026)
        doi = paper.get("doi") or ""
        abstract = paper.get("abstract") or ""
        translated_abstract = paper.get("translated_abstract") or abstract
        sections = paper.get("sections") or []
        languages = paper.get("languages") or ["EN"]
        orientation = paper.get("orientation") or "portrait"
        is_draft = 1 if paper.get("isDraft") or doc_id == "doc-draft" else 0
        owner_id = str(paper.get("owner_id") or paper.get("user_id") or "").strip()

        conn.execute(
            """
            INSERT INTO papers (
                id, owner_id, title, author, year, doi, abstract, translated_abstract,
                sections_json, languages_json, orientation, is_draft, metadata_json,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                owner_id = excluded.owner_id,
                title = excluded.title,
                author = excluded.author,
                year = excluded.year,
                doi = excluded.doi,
                abstract = excluded.abstract,
                translated_abstract = excluded.translated_abstract,
                sections_json = excluded.sections_json,
                languages_json = excluded.languages_json,
                orientation = excluded.orientation,
                is_draft = excluded.is_draft,
                metadata_json = excluded.metadata_json,
                updated_at = excluded.updated_at
            """,
            (
                doc_id, owner_id, title, author, year, doi, abstract, translated_abstract,
                json.dumps(sections, ensure_ascii=False),
                json.dumps(languages, ensure_ascii=False),
                orientation, is_draft,
                json.dumps({k: v for k, v in paper.items() if k not in (
                    "id", "title", "author", "year", "doi", "abstract",
                    "translated_abstract", "sections", "languages", "orientation", "isDraft"
                )}, ensure_ascii=False),
                now, now
            )
        )
        conn.commit()
    finally:
        conn.close()


def _row_to_paper_dict(row: sqlite3.Row) -> Dict[str, Any]:
    doc_id = str(row["id"])
    meta = _safe_json_loads(row["metadata_json"], {}, "metadata_json", doc_id)
    row_owner = ""
    try:
        row_owner = str(row["owner_id"] or "").strip()
    except (KeyError, IndexError):
        row_owner = ""
    out = {
        "id": row["id"],
        "title": row["title"],
        "author": row["author"],
        "year": row["year"],
        "doi": row["doi"],
        "abstract": row["abstract"],
        "translated_abstract": row["translated_abstract"],
        "sections": _safe_json_loads(row["sections_json"], [], "sections_json", doc_id),
        "languages": _safe_json_loads(row["languages_json"], ["EN"], "languages_json", doc_id),
        "orientation": row["orientation"],
        "isDraft": bool(row["is_draft"]),
        **meta,
    }
    if row_owner and not out.get("owner_id"):
        out["owner_id"] = row_owner
    return out


def get_paper_record(doc_id: str) -> Optional[Dict[str, Any]]:
    """Retrieves a single paper record by id from SQLite."""
    conn = get_db_connection()
    try:
        cur = conn.execute("SELECT * FROM papers WHERE id = ?", (doc_id,))
        row = cur.fetchone()
        if not row:
            return None
        return _row_to_paper_dict(row)
    finally:
        conn.close()


def list_paper_records(owner_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """Returns persisted papers from SQLite, optionally scoped by indexed owner_id."""
    conn = get_db_connection()
    try:
        if owner_id is not None:
            clean_owner = str(owner_id).strip()
            cur = conn.execute(
                "SELECT * FROM papers WHERE owner_id = ? ORDER BY updated_at DESC",
                (clean_owner,),
            )
        else:
            cur = conn.execute("SELECT * FROM papers ORDER BY updated_at DESC")
        return [_row_to_paper_dict(row) for row in cur.fetchall()]
    finally:
        conn.close()


def delete_paper_record(doc_id: str) -> bool:
    """Deletes paper record from SQLite."""
    conn = get_db_connection()
    try:
        cur = conn.execute("DELETE FROM papers WHERE id = ?", (doc_id,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# EPHEMERAL GUEST DAILY QUOTA (1 HR / 24 HRS PER DEVICE OR IP+UA)
# ---------------------------------------------------------------------------
GUEST_ALLOWANCE_SECONDS = 3600.0
GUEST_RESET_WINDOW_SECONDS = 86400.0


def _active_guest_rows(cursor: sqlite3.Cursor, keys: List[str], current_ts: float) -> List[sqlite3.Row]:
    if not keys:
        return []
    placeholders = ",".join("?" for _ in keys)
    cursor.execute(
        f"SELECT quota_key, guest_uid, window_start, expires_at FROM guest_quotas WHERE quota_key IN ({placeholders})",
        keys,
    )
    rows = cursor.fetchall()
    return [r for r in rows if (current_ts - float(r["window_start"])) < GUEST_RESET_WINDOW_SECONDS]


def get_guest_quota_status(keys: List[str], now: Optional[float] = None) -> Dict[str, Any]:
    """Read-only check of remaining daily guest allowance across device/network keys."""
    current_ts = float(now if now is not None else time.time())
    clean_keys = [k for k in dict.fromkeys(keys) if k]
    if not clean_keys:
        return {"allowed": True, "remainingMinutes": 60, "resetHours": 24, "expiresAt": None}

    conn = get_db_connection()
    try:
        active = _active_guest_rows(conn.cursor(), clean_keys, current_ts)
        if not active:
            return {"allowed": True, "remainingMinutes": 60, "resetHours": 24, "expiresAt": None}

        # Enforce earliest expiration across matched keys so cookie-clearing cannot reset quota
        expired = [r for r in active if current_ts >= float(r["expires_at"])]
        if expired:
            earliest_start = min(float(r["window_start"]) for r in expired)
            reset_hrs = max(1, int(-(-(earliest_start + GUEST_RESET_WINDOW_SECONDS - current_ts) // 3600)))
            return {
                "allowed": False,
                "remainingMinutes": 0,
                "resetHours": reset_hrs,
                "expiresAt": float(expired[0]["expires_at"]),
            }

        best = min(active, key=lambda r: float(r["expires_at"]))
        rem_mins = max(1, int(-(-(float(best["expires_at"]) - current_ts) // 60)))
        reset_hrs = max(1, int(-(-(float(best["window_start"]) + GUEST_RESET_WINDOW_SECONDS - current_ts) // 3600)))
        return {
            "allowed": True,
            "guestUid": best["guest_uid"],
            "windowStart": float(best["window_start"]),
            "expiresAt": float(best["expires_at"]),
            "remainingMinutes": rem_mins,
            "resetHours": reset_hrs,
        }
    finally:
        conn.close()


def prune_expired_guest_quotas(now: Optional[float] = None, max_age_seconds: int = 172800) -> int:
    """Deletes expired guest_quotas rows older than max_age_seconds (default 48h)."""
    current_ts = float(now if now is not None else time.time())
    cutoff = current_ts - float(max_age_seconds)
    with db_session() as conn:
        cur = conn.execute("DELETE FROM guest_quotas WHERE window_start < ?", (cutoff,))
        return int(cur.rowcount or 0)


def get_or_start_guest_quota(keys: List[str], now: Optional[float] = None) -> Dict[str, Any]:
    """Starts or resumes a 1-hour-per-24-hour guest session window bound to all keys."""
    current_ts = float(now if now is not None else time.time())
    clean_keys = [k for k in dict.fromkeys(keys) if k]
    if not clean_keys:
        raise ValueError("At least one device or client key is required.")

    prune_expired_guest_quotas(now=current_ts)
    now_iso = _utc_now_iso()
    conn = get_db_connection()
    try:
        active = _active_guest_rows(conn.cursor(), clean_keys, current_ts)
        expired = [r for r in active if current_ts >= float(r["expires_at"])]
        if expired:
            ref = min(expired, key=lambda r: float(r["window_start"]))
            for k in clean_keys:
                conn.execute(
                    """
                    INSERT OR REPLACE INTO guest_quotas (quota_key, guest_uid, window_start, expires_at, updated_at)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (k, ref["guest_uid"], float(ref["window_start"]), float(ref["expires_at"]), now_iso),
                )
            conn.commit()
            reset_hrs = max(1, int(-(-(float(ref["window_start"]) + GUEST_RESET_WINDOW_SECONDS - current_ts) // 3600)))
            return {
                "allowed": False,
                "remainingMinutes": 0,
                "resetHours": reset_hrs,
                "expiresAt": float(ref["expires_at"]),
            }

        if active:
            ref = min(active, key=lambda r: float(r["expires_at"]))
            guest_uid = ref["guest_uid"]
            window_start = float(ref["window_start"])
            expires_at = float(ref["expires_at"])
        else:
            digest = hashlib.sha256(f"{clean_keys[0]}:{current_ts}".encode("utf-8")).hexdigest()[:12]
            guest_uid = f"guest_{digest}"
            window_start = current_ts
            expires_at = current_ts + GUEST_ALLOWANCE_SECONDS

        for k in clean_keys:
            conn.execute(
                """
                INSERT OR REPLACE INTO guest_quotas (quota_key, guest_uid, window_start, expires_at, updated_at)
                VALUES (?, ?, ?, ?, ?)
                """,
                (k, guest_uid, window_start, expires_at, now_iso),
            )
        conn.commit()

        rem_mins = max(1, int(-(-(expires_at - current_ts) // 60)))
        reset_hrs = max(1, int(-(-(window_start + GUEST_RESET_WINDOW_SECONDS - current_ts) // 3600)))
        return {
            "allowed": True,
            "guestUid": guest_uid,
            "windowStart": window_start,
            "expiresAt": expires_at,
            "remainingMinutes": rem_mins,
            "resetHours": reset_hrs,
        }
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# USER SETTINGS PERSISTENCE
# ---------------------------------------------------------------------------

DEFAULT_USER_SETTINGS: Dict[str, Any] = {
    "minCitations": 0,
    "openAccessOnly": False,
    "defaultGraphLayout": "network",
    "compactListDensity": False,
    "reducedMotion": False,
    "editorFontSize": 13,
    "editorWordWrap": True,
    "editorLineNumbers": True,
    "editorTabSize": 2,
    "autoCompile": True,
    "defaultCitationStyle": "ieee",
    "defaultTargetLanguage": "EN",
    "sectionAwareRetrieval": True,
    "showNliBadges": True,
    "citationFormatOnCopy": "cite",
    "zoteroUserId": "",
}


def get_user_settings(user_id: str) -> Dict[str, Any]:
    """Returns persisted preferences for user_id merged with defaults."""
    uid = (user_id or "").strip()
    if not uid:
        return dict(DEFAULT_USER_SETTINGS)
    conn = get_db_connection()
    try:
        row = conn.execute(
            "SELECT settings_json, updated_at FROM user_settings WHERE user_id = ?",
            (uid,),
        ).fetchone()
        merged = dict(DEFAULT_USER_SETTINGS)
        if row and row["settings_json"]:
            try:
                parsed = json.loads(row["settings_json"])
                if isinstance(parsed, dict):
                    merged.update({k: v for k, v in parsed.items() if k in DEFAULT_USER_SETTINGS})
            except json.JSONDecodeError:
                logger.warning("Corrupt settings_json ignored for user %s", uid)
        return merged
    finally:
        conn.close()


def upsert_user_settings(user_id: str, patch: Dict[str, Any]) -> Dict[str, Any]:
    """Merges validated preference patch for user_id and persists atomically."""
    uid = (user_id or "").strip()
    if not uid:
        raise ValueError("user_id is required")
    current = get_user_settings(uid)
    for k, v in (patch or {}).items():
        if k in DEFAULT_USER_SETTINGS and v is not None:
            current[k] = v
    now = _utc_now_iso()
    conn = get_db_connection()
    try:
        conn.execute(
            """
            INSERT INTO user_settings (user_id, settings_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET
                settings_json = excluded.settings_json,
                updated_at = excluded.updated_at
            """,
            (uid, json.dumps(current, ensure_ascii=False), now),
        )
        conn.commit()
        return current
    finally:
        conn.close()


def delete_user_settings(user_id: str) -> bool:
    """Resets user_id settings back to defaults by removing persisted row."""
    uid = (user_id or "").strip()
    if not uid:
        return False
    conn = get_db_connection()
    try:
        cur = conn.execute("DELETE FROM user_settings WHERE user_id = ?", (uid,))
        conn.commit()
        return cur.rowcount > 0
    finally:
        conn.close()


def delete_all_user_data(user_id: str) -> Dict[str, int]:
    """
    GDPR / account erasure: permanently removes all SQLite records owned by user_id
    across sessions, messages, conversation_vectors, papers, and user_settings.
    """
    uid = (user_id or "").strip()
    if not uid:
        return {"sessions": 0, "messages": 0, "vectors": 0, "papers": 0, "settings": 0}
    conn = get_db_connection()
    try:
        sess_rows = conn.execute("SELECT id FROM sessions WHERE user_id = ?", (uid,)).fetchall()
        sids = [str(r["id"]) for r in sess_rows]
        vec_count = 0
        msg_count = 0
        sess_count = 0
        if sids:
            placeholders = ",".join("?" for _ in sids)
            cur_v = conn.execute(f"DELETE FROM conversation_vectors WHERE session_id IN ({placeholders})", sids)
            vec_count = int(cur_v.rowcount or 0)
            cur_m = conn.execute(f"DELETE FROM messages WHERE session_id IN ({placeholders})", sids)
            msg_count = int(cur_m.rowcount or 0)
            cur_s = conn.execute(f"DELETE FROM sessions WHERE id IN ({placeholders})", sids)
            sess_count = int(cur_s.rowcount or 0)

        cur_p = conn.execute("DELETE FROM papers WHERE owner_id = ?", (uid,))
        paper_count = int(cur_p.rowcount or 0)
        # Defensive pass for any legacy rows whose owner_id column was empty
        legacy_rows = conn.execute("SELECT id, metadata_json FROM papers WHERE owner_id = ''").fetchall()
        legacy_ids: List[str] = []
        for row in legacy_rows:
            meta = _safe_json_loads(row["metadata_json"], {}, "metadata_json", str(row["id"]))
            if meta.get("owner_id") == uid or meta.get("user_id") == uid:
                legacy_ids.append(str(row["id"]))
        if legacy_ids:
            p_ph = ",".join("?" for _ in legacy_ids)
            cur_legacy = conn.execute(f"DELETE FROM papers WHERE id IN ({p_ph})", legacy_ids)
            paper_count += int(cur_legacy.rowcount or 0)

        cur_set = conn.execute("DELETE FROM user_settings WHERE user_id = ?", (uid,))
        set_count = int(cur_set.rowcount or 0)
        conn.commit()
        return {
            "sessions": sess_count,
            "messages": msg_count,
            "vectors": vec_count,
            "papers": paper_count,
            "settings": set_count,
        }
    finally:
        conn.close()


def get_user_storage_stats(user_id: str) -> Dict[str, int]:
    """Returns SQLite record counts owned strictly by user_id."""
    uid = (user_id or "").strip()
    if not uid:
        return {"sessions": 0, "messages": 0, "vectors": 0, "papers": 0}
    with db_session() as conn:
        sess_rows = conn.execute("SELECT id FROM sessions WHERE user_id = ?", (uid,)).fetchall()
        sids = [str(r["id"]) for r in sess_rows]
        msg_count = 0
        vec_count = 0
        if sids:
            placeholders = ",".join("?" for _ in sids)
            msg_count = int(
                conn.execute(f"SELECT COUNT(*) FROM messages WHERE session_id IN ({placeholders})", sids).fetchone()[0]
            )
            vec_count = int(
                conn.execute(
                    f"SELECT COUNT(*) FROM conversation_vectors WHERE session_id IN ({placeholders})", sids
                ).fetchone()[0]
            )
        paper_count = int(conn.execute("SELECT COUNT(*) FROM papers WHERE owner_id = ?", (uid,)).fetchone()[0])
        return {
            "sessions": len(sids),
            "messages": msg_count,
            "vectors": vec_count,
            "papers": paper_count,
        }
