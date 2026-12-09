import os
import sys
import shutil
import tempfile
import uuid
import pytest

# Ensure tests run against an isolated test SQLite DB and isolated project storage root
os.environ.setdefault("TESTING", "1")
os.environ.setdefault("ENVIRONMENT", "development")
test_db_path = os.path.join(tempfile.gettempdir(), f"pytest_researchsathi_{uuid.uuid4().hex}.db")
test_projects_root = os.path.join(tempfile.gettempdir(), f"pytest_projects_{uuid.uuid4().hex}")
os.environ["RESEARCHSATHI_DB_PATH"] = test_db_path
os.makedirs(test_projects_root, exist_ok=True)


@pytest.fixture(scope="session", autouse=True)
def isolate_storage_and_cleanup():
    import app.ingestion.storage as storage_mod
    orig_root = storage_mod.DATA_ROOT
    storage_mod.DATA_ROOT = test_projects_root
    yield
    storage_mod.DATA_ROOT = orig_root
    for p in (test_db_path, f"{test_db_path}-wal", f"{test_db_path}-shm"):
        try:
            if os.path.exists(p):
                os.remove(p)
        except Exception:
            pass
    shutil.rmtree(test_projects_root, ignore_errors=True)

