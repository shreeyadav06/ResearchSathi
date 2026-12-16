"""
Unit tests for ResearchSathi Storage Engine v2:
- SQLite PRAGMA secure_delete = ON and indexed papers.owner_id backfill migration
- prune_expired_guest_quotas()
- Bounded ContentAddressedCache (TTL expiry + oldest-mtime disk LRU eviction + stats)
- assert_path_within symlink/traversal containment
- check_project_storage_quota, get_user_disk_usage, and delete_user_project_storage
"""

from __future__ import annotations

import json
import os
import sqlite3
import time
import uuid

import pytest

from app import database as db
from app.core.cache import ContentAddressedCache, compute_sha256
from app.ingestion import storage
from app.ingestion.schema import ReferenceCounts, ReferenceDetail


def test_sqlite_secure_delete_and_legacy_owner_migration(tmp_path, monkeypatch):
    test_db = str(tmp_path / "legacy_upgrade.db")
    # Build a legacy schema without papers.owner_id column first
    raw_conn = sqlite3.connect(test_db)
    raw_conn.execute(
        """
        CREATE TABLE sessions (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, active_document_id TEXT NOT NULL,
            mode TEXT NOT NULL DEFAULT 'qa', created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        )
        """
    )
    raw_conn.execute(
        """
        CREATE TABLE papers (
            id TEXT PRIMARY KEY, title TEXT NOT NULL, author TEXT DEFAULT '',
            year INTEGER DEFAULT 2026, doi TEXT DEFAULT '', abstract TEXT DEFAULT '',
            translated_abstract TEXT DEFAULT '', sections_json TEXT DEFAULT '[]',
            languages_json TEXT DEFAULT '["EN"]', orientation TEXT DEFAULT 'portrait',
            is_draft INTEGER DEFAULT 0, metadata_json TEXT DEFAULT '{}',
            created_at TEXT NOT NULL, updated_at TEXT NOT NULL
        )
        """
    )
    raw_conn.execute(
        """
        INSERT INTO papers (id, title, metadata_json, created_at, updated_at)
        VALUES ('p-leg-1', 'Legacy Paper', '{"owner_id": "u_alpha"}', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z')
        """
    )
    raw_conn.commit()
    raw_conn.close()

    monkeypatch.setattr(db, "DB_PATH", test_db)
    db.init_db()

    conn = db.get_db_connection()
    try:
        sd = conn.execute("PRAGMA secure_delete;").fetchone()[0]
        assert int(sd) == 1
        cols = [r[1] for r in conn.execute("PRAGMA table_info(papers)").fetchall()]
        assert "owner_id" in cols
        idxs = [r[1] for r in conn.execute("PRAGMA index_list(papers)").fetchall()]
        assert "idx_papers_owner_updated" in idxs
    finally:
        conn.close()

    alpha_records = db.list_paper_records(owner_id="u_alpha")
    beta_records = db.list_paper_records(owner_id="u_beta")
    assert [r["id"] for r in alpha_records] == ["p-leg-1"]
    assert beta_records == []

    stats = db.get_user_storage_stats("u_alpha")
    assert stats["papers"] == 1
    assert stats["sessions"] == 0


def test_prune_expired_guest_quotas(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_PATH", str(tmp_path / "guest_prune.db"))
    db.init_db()

    now = 1_700_000_000.0
    conn = db.get_db_connection()
    try:
        conn.execute(
            "INSERT INTO guest_quotas (quota_key, guest_uid, window_start, expires_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            ("stale-key", "guest_old", now - 200_000.0, now - 196_400.0, "2026-01-01T00:00:00Z"),
        )
        conn.execute(
            "INSERT INTO guest_quotas (quota_key, guest_uid, window_start, expires_at, updated_at) VALUES (?, ?, ?, ?, ?)",
            ("fresh-key", "guest_new", now - 100.0, now + 3500.0, "2026-01-01T00:00:00Z"),
        )
        conn.commit()
    finally:
        conn.close()

    removed = db.prune_expired_guest_quotas(now=now, max_age_seconds=172800)
    assert removed == 1

    conn = db.get_db_connection()
    try:
        remaining = [r[0] for r in conn.execute("SELECT quota_key FROM guest_quotas").fetchall()]
        assert remaining == ["fresh-key"]
    finally:
        conn.close()


def test_bounded_content_addressed_cache_ttl_and_eviction(tmp_path):
    cache = ContentAddressedCache("unit_bounded", max_disk_bytes=300, ttl_seconds=60)
    cache.base_dir = tmp_path / "cache_unit"
    cache.base_dir.mkdir(parents=True, exist_ok=True)

    k1 = compute_sha256("payload-1")
    k2 = compute_sha256("payload-2")
    cache.set(k1, {"data": "A" * 180})
    time.sleep(0.02)
    cache.set(k2, {"data": "B" * 180})

    # set(k2) already triggers automatic oldest-mtime eviction on oversized writes
    prune_res = cache.prune_disk()
    assert prune_res["remaining_bytes"] <= 300
    assert not cache._file_path(k1).exists()
    assert cache._file_path(k2).exists()

    # Verify explicit prune_disk() also evicts manually placed stale files over quota
    k_extra = compute_sha256("payload-extra")
    p_extra = cache._file_path(k_extra)
    p_extra.write_text(json.dumps({"data": "C" * 180}), encoding="utf-8")
    os.utime(p_extra, (time.time() - 10, time.time() - 10))
    prune_res2 = cache.prune_disk()
    assert prune_res2["evicted"] >= 1
    assert prune_res2["remaining_bytes"] <= 300

    stats = cache.stats()
    assert stats["disk_bytes"] <= 300
    assert stats["disk_entries"] >= 1

    # Expired TTL entry gets purged on read
    k3 = compute_sha256("payload-expired")
    cache.set(k3, {"data": "stale"})
    cache.clear_memory()
    p3 = cache._file_path(k3)
    old_ts = time.time() - 3600
    os.utime(p3, (old_ts, old_ts))
    assert cache.get(k3) is None
    assert not p3.exists()

    removed_all = cache.clear_disk()
    assert removed_all >= 1


def test_assert_path_within_and_workspace_quotas(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DATA_ROOT", str(tmp_path / "projects"))
    os.makedirs(storage.DATA_ROOT, exist_ok=True)

    pdir = storage.get_project_dir("proj_a")
    safe_file = os.path.join(pdir, "manuscript.tex")
    assert storage.assert_path_within(pdir, safe_file).endswith("manuscript.tex")

    with pytest.raises(PermissionError):
        storage.assert_path_within(pdir, os.path.join(pdir, "..", "proj_b", "secret.pdf"))

    # Quota check: byte cap
    monkeypatch.setenv("RS_MAX_PROJECT_STORAGE_MB", "1")
    ok_small, _ = storage.check_project_storage_quota("proj_a", 1024, is_guest=False, incoming_ref_count=1)
    assert ok_small is True
    ok_big, msg_big = storage.check_project_storage_quota("proj_a", 2 * 1024 * 1024, is_guest=False, incoming_ref_count=1)
    assert ok_big is False
    assert "quota exceeded" in msg_big.lower()

    # Quota check: reference count cap
    monkeypatch.setenv("RS_MAX_PROJECT_REFERENCES", "1")
    detail = ReferenceDetail(
        id="ref-1",
        projectId="proj_a",
        filename="ref1.pdf",
        title="Ref One",
        authors=["Author A"],
        year=2025,
        citeKey="author2025",
        status="ready",
        counts=ReferenceCounts(),
    )
    storage.save_reference("proj_a", detail, pdf_bytes=b"%PDF-1.4 sample payload bytes")
    ok_ref_cap, msg_ref_cap = storage.check_project_storage_quota("proj_a", 100, is_guest=False, incoming_ref_count=1)
    assert ok_ref_cap is False
    assert "reference limit" in msg_ref_cap.lower()


def test_user_disk_usage_and_gdpr_erasure_isolation(tmp_path, monkeypatch):
    monkeypatch.setattr(storage, "DATA_ROOT", str(tmp_path / "projects"))
    uploads_root = tmp_path / "papers"
    uploads_root.mkdir(parents=True, exist_ok=True)
    monkeypatch.setattr("app.paper_ingestion.ensure_local_papers_dir", lambda: str(uploads_root))

    u1 = f"user_a_{uuid.uuid4().hex[:6]}"
    u2 = f"user_b_{uuid.uuid4().hex[:6]}"

    p1 = storage.get_project_dir(f"ws_{u1}_default")
    with open(os.path.join(p1, "owner.json"), "w", encoding="utf-8") as f:
        json.dump({"owner": u1}, f)
    with open(os.path.join(p1, "manuscript.tex"), "wb") as f:
        f.write(b"x" * 2048)

    p2 = storage.get_project_dir(f"ws_{u2}_default")
    with open(os.path.join(p2, "owner.json"), "w", encoding="utf-8") as f:
        json.dump({"owner": u2}, f)
    with open(os.path.join(p2, "manuscript.tex"), "wb") as f:
        f.write(b"y" * 4096)

    u1_up = uploads_root / u1
    u1_up.mkdir(parents=True, exist_ok=True)
    (u1_up / "doc1.pdf").write_bytes(b"%PDF-1.4 " + b"z" * 1024)

    usage1 = storage.get_user_disk_usage(u1)
    assert usage1["project_count"] == 1
    assert usage1["total_bytes"] >= 3072

    erased = storage.delete_user_project_storage(u1)
    assert erased["projects_removed"] == 1
    assert erased["uploaded_files_removed"] == 1
    assert not os.path.exists(p1)
    assert not u1_up.exists()
    assert os.path.exists(p2)
