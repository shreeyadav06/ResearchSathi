"""
Async Ingestion and Generation Job Manager.
"""

import time
import uuid
import threading
from collections import OrderedDict
from typing import Dict, Optional, Any, Callable
from app.ingestion.schema import Job

MAX_JOB_STORE_ENTRIES = 200
JOB_TTL_SECONDS = 3600.0

JOB_STORE: OrderedDict[str, Job] = OrderedDict()
JOB_OWNERS: Dict[str, str] = {}
_JOB_CREATED_AT: Dict[str, float] = {}
_lock = threading.Lock()


def _prune_jobs_locked(now: float) -> None:
    """Evict expired terminal jobs first, then oldest completed/queued jobs past MAX_JOB_STORE_ENTRIES."""
    expired_ids = [
        jid
        for jid, job in JOB_STORE.items()
        if job.status in ("done", "error") and (now - _JOB_CREATED_AT.get(jid, now)) > JOB_TTL_SECONDS
    ]
    for jid in expired_ids:
        JOB_STORE.pop(jid, None)
        JOB_OWNERS.pop(jid, None)
        _JOB_CREATED_AT.pop(jid, None)

    while len(JOB_STORE) >= MAX_JOB_STORE_ENTRIES:
        terminal_id = next((jid for jid, job in JOB_STORE.items() if job.status in ("done", "error")), None)
        evict_id = terminal_id or next(iter(JOB_STORE), None)
        if not evict_id:
            break
        JOB_STORE.pop(evict_id, None)
        JOB_OWNERS.pop(evict_id, None)
        _JOB_CREATED_AT.pop(evict_id, None)


def create_job(kind: str = "parse", stage: str = "Queued", owner_id: str = "") -> Job:
    job_id = f"job-{uuid.uuid4().hex[:12]}"
    now = time.time()
    job = Job(id=job_id, kind=kind, status="queued", progress=0.0, stage=stage)
    with _lock:
        _prune_jobs_locked(now)
        JOB_STORE[job_id] = job
        _JOB_CREATED_AT[job_id] = now
        if owner_id:
            JOB_OWNERS[job_id] = owner_id
    return job


def get_job(job_id: str) -> Optional[Job]:
    with _lock:
        return JOB_STORE.get(job_id)


def get_job_owner(job_id: str) -> Optional[str]:
    with _lock:
        return JOB_OWNERS.get(job_id)


def update_job(
    job_id: str,
    status: Optional[str] = None,
    progress: Optional[float] = None,
    stage: Optional[str] = None,
    error: Optional[str] = None,
    result: Optional[Any] = None
) -> Optional[Job]:
    with _lock:
        job = JOB_STORE.get(job_id)
        if not job:
            return None
        if status is not None:
            job.status = status
        if progress is not None:
            job.progress = progress
        if stage is not None:
            job.stage = stage
        if error is not None:
            job.error = error
        if result is not None:
            job.result = result
        job.updatedAt = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        return job


def run_async_job(job_id: str, target: Callable[..., Any], *args, **kwargs) -> None:
    def worker():
        try:
            update_job(job_id, status="running", progress=0.1, stage="Starting process")
            res = target(job_id, *args, **kwargs)
            update_job(job_id, status="done", progress=1.0, stage="Completed", result=res)
        except Exception as e:
            print(f"[Jobs] Worker error in {job_id}: {e}")
            update_job(job_id, status="error", error=str(e), stage="Failed")

    t = threading.Thread(target=worker, daemon=True)
    t.start()

