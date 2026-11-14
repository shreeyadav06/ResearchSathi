"""
ResearchSathi - Storage Concurrency, Atomic Writes, and Persistence Tests.
"""

import os
import tempfile
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
import pytest

from app.security_utils import atomic_write_bytes, atomic_write_text
from app.database import (
    create_session,
    add_message,
    get_messages,
    save_paper_record,
    get_paper_record,
    list_paper_records,
    delete_paper_record,
)


def test_atomic_write_bytes():
    with tempfile.TemporaryDirectory() as tmpdir:
        target_file = os.path.join(tmpdir, "test_binary.bin")
        data = b"ResearchSathi binary test data" * 100
        atomic_write_bytes(target_file, data)

        assert os.path.exists(target_file)
        with open(target_file, "rb") as f:
            read_back = f.read()
        assert read_back == data

        # Overwrite atomically
        new_data = b"Updated research payload"
        atomic_write_bytes(target_file, new_data)
        with open(target_file, "rb") as f:
            assert f.read() == new_data

        # Ensure no temporary sibling files remained
        remaining_files = os.listdir(tmpdir)
        assert len(remaining_files) == 1
        assert remaining_files[0] == "test_binary.bin"


def test_atomic_write_text():
    with tempfile.TemporaryDirectory() as tmpdir:
        target_file = os.path.join(tmpdir, "test_doc.md")
        content = "# Research Paper Title\n\nAbstract: Structured text content."
        atomic_write_text(target_file, content)

        assert os.path.exists(target_file)
        with open(target_file, "r", encoding="utf-8") as f:
            assert f.read() == content


def test_sqlite_paper_record_persistence():
    paper_id = "test-paper-wal-001"
    paper_data = {
        "id": paper_id,
        "title": "Scalable Vector Indexing in Edge Hardware",
        "authors": ["A. Sharma", "B. Patel"],
        "year": 2026,
        "abstract": "Evaluation of SQLite WAL mode in low-latency search.",
        "embedding_count": 42
    }

    # Save
    save_paper_record(paper_data)

    # Retrieve
    retrieved = get_paper_record(paper_id)
    assert retrieved is not None
    assert retrieved["title"] == paper_data["title"]
    assert retrieved["year"] == 2026

    # List
    all_papers = list_paper_records()
    found = any(p.get("id") == paper_id for p in all_papers)
    assert found is True

    # Delete
    deleted = delete_paper_record(paper_id)
    assert deleted is True
    assert get_paper_record(paper_id) is None


def test_sqlite_concurrent_multithreaded_writes():
    """Verifies that SQLite WAL mode handles concurrent worker writes without locking errors."""
    num_threads = 8
    writes_per_thread = 5

    def worker_task(thread_id: int):
        results = []
        for i in range(writes_per_thread):
            session_id = f"sess-worker-{thread_id}-{i}"
            create_session(
                session_id=session_id,
                title=f"Worker {thread_id} Session {i}",
                active_document_id="doc-test",
                mode="qa",
                user_id=f"user-{thread_id}"
            )
            msg_id = f"msg-{thread_id}-{i}"
            add_message(
                session_id=session_id,
                message_id=msg_id,
                sender="user",
                text=f"Thread {thread_id} step {i} query payload",
                citations=[],
                model="test-model"
            )
            retrieved = get_messages(session_id)
            results.append(len(retrieved) >= 1)
        return all(results)

    with ThreadPoolExecutor(max_workers=num_threads) as executor:
        futures = [executor.submit(worker_task, tid) for tid in range(num_threads)]
        for future in as_completed(futures):
            assert future.result() is True
