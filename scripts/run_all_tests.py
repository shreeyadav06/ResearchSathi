#!/usr/bin/env python3
"""
ResearchSathi - Unified Full-Batch Test and Verification Runner.

Executes all test suites across the stack in sequential stages:
  1. Backend Storage Concurrency and Security Negative Tests
  2. Modular Router Integration and Auth Tests
  3. PDF Ingestion Pipeline Verification
  4. Next.js Web App Module Tests
  5. Frontend Production Build Verification

Usage:
  python scripts/run_all_tests.py
"""

import sys
import os
import time
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
BACKEND_VENV_PYTHON = ROOT_DIR / "backend" / "venv" / "Scripts" / "python.exe"
if not BACKEND_VENV_PYTHON.exists():
    BACKEND_VENV_PYTHON = ROOT_DIR / "backend" / "venv" / "bin" / "python"
if not BACKEND_VENV_PYTHON.exists():
    BACKEND_VENV_PYTHON = Path(sys.executable)


def run_stage(name: str, cmd: list, cwd: Path = ROOT_DIR) -> bool:
    print(f"\n=======================================================")
    print(f"STAGE: {name}")
    print(f"COMMAND: {' '.join(str(c) for c in cmd)}")
    print(f"DIRECTORY: {cwd}")
    print(f"=======================================================")
    start_time = time.time()
    try:
        proc = subprocess.run(
            [str(c) for c in cmd],
            cwd=str(cwd),
            check=False,
            shell=(os.name == "nt" and cmd[0] in ("npm", "npx"))
        )
        duration = time.time() - start_time
        if proc.returncode == 0:
            print(f"RESULT: PASSED ({duration:.2f}s)")
            return True
        else:
            print(f"RESULT: FAILED with exit code {proc.returncode} ({duration:.2f}s)")
            return False
    except Exception as exc:
        duration = time.time() - start_time
        print(f"RESULT: ERROR - {exc} ({duration:.2f}s)")
        return False


def main():
    print("Starting ResearchSathi Unified Test Suite...")
    total_start = time.time()

    stages = [
        (
            "Backend Storage Concurrency & Security Controls",
            [
                str(BACKEND_VENV_PYTHON),
                "-m", "pytest",
                "backend/tests/test_storage_concurrency.py",
                "backend/tests/test_security_and_edge_cases.py"
            ],
            ROOT_DIR
        ),
        (
            "Backend Modular Routers & Auth Access Control",
            [
                str(BACKEND_VENV_PYTHON),
                "-m", "pytest",
                "backend/tests/test_modular_routers.py",
                "backend/tests/test_firebase_auth.py",
                "backend/tests/test_upload_endpoint.py"
            ],
            ROOT_DIR
        ),
        (
            "PDF Parser and LaTeX Workspace Verification",
            [
                str(BACKEND_VENV_PYTHON),
                "-m", "pytest",
                "backend/tests/test_pdf_parser.py",
                "backend/tests/test_latex_workspace.py"
            ],
            ROOT_DIR
        ),
        (
            "Web Application Module Tests",
            ["npm", "--prefix", "apps/web", "run", "test:m1"],
            ROOT_DIR
        ),
        (
            "Production Next.js Build Verification",
            ["npm", "run", "build"],
            ROOT_DIR
        )
    ]

    results = []
    for stage_name, cmd, cwd in stages:
        passed = run_stage(stage_name, cmd, cwd)
        results.append((stage_name, passed))

    total_duration = time.time() - total_start
    print("\n=======================================================")
    print("RESEARCHSATHI BATCH TEST SUMMARY")
    print(f"Total Duration: {total_duration:.2f}s")
    print("=======================================================")
    all_passed = True
    for stage_name, passed in results:
        status_text = "PASSED" if passed else "FAILED"
        if not passed:
            all_passed = False
        print(f"[{status_text:6}] {stage_name}")
    print("=======================================================\n")

    sys.exit(0 if all_passed else 1)


if __name__ == "__main__":
    main()
