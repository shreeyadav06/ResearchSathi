import os
import sys
import tempfile
import uuid
import pytest

# Ensure tests run against an isolated test SQLite DB
test_db_path = os.path.join(tempfile.gettempdir(), f"pytest_researchsathi_{uuid.uuid4().hex}.db")
os.environ["RESEARCHSATHI_DB_PATH"] = test_db_path

@pytest.fixture(scope="session", autouse=True)
def cleanup_test_db():
    yield
    try:
        if os.path.exists(test_db_path):
            os.remove(test_db_path)
    except Exception:
        pass

