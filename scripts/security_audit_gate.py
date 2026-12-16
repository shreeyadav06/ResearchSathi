"""
Deterministic Static Security Gate (SAST + Rules-File Trojan Source + RLS Checks).

Runs both locally and in GitHub Actions to catch:
1. Hidden/bidi Unicode characters (Trojan Source / rules-file backdoors).
2. Dangerous code execution or XSS primitives in backend/app and apps/web/src.
3. Regressions in Firestore RLS rules, Swagger gating, and CSRF protection.
"""

from __future__ import annotations

import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]

SKIP_EXTENSIONS = {
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf",
    ".woff", ".woff2", ".exe", ".bin", ".db", ".pyc", ".csv",
}

BANNED_SECRET_PATTERNS = [
    (re.compile(r"AIza[0-9A-Za-z_-]{20,}"), "Google/Firebase API key literal detected"),
    (re.compile(r"sk-[0-9A-Za-z]{20,}"), "OpenAI-style API key literal detected"),
    (re.compile(r"ghp_[0-9A-Za-z]{20,}"), "GitHub PAT literal detected"),
    (re.compile(r"BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY"), "Private key material detected"),
]

BANNED_BACKEND_PATTERNS = [
    (re.compile(r"\bshell\s*=\s*True\b"), "subprocess shell=True is prohibited"),
    (re.compile(r"\bos\.system\("), "os.system() is prohibited"),
    (re.compile(r"\bos\.popen\("), "os.popen() is prohibited"),
    (re.compile(r"\bpickle\.loads\("), "pickle.loads() is prohibited"),
    (re.compile(r"\byaml\.load\("), "yaml.load() without SafeLoader is prohibited"),
]

BANNED_FRONTEND_PATTERNS = [
    (re.compile(r"\bdangerouslySetInnerHTML\b"), "dangerouslySetInnerHTML is prohibited"),
    (re.compile(r"\bdocument\.write\("), "document.write() is prohibited"),
    (re.compile(r"\bnew\s+Function\("), "new Function() is prohibited"),
]


def _tracked_files() -> list[pathlib.Path]:
    out = subprocess.check_output(["git", "ls-files"], cwd=ROOT, text=True)
    files: list[pathlib.Path] = []
    for rel in out.splitlines():
        p = ROOT / rel
        if p.is_file():
            files.append(p)
    return files


def check_hidden_unicode(files: list[pathlib.Path]) -> list[str]:
    failures: list[str] = []
    for p in files:
        if p.suffix.lower() in SKIP_EXTENSIONS:
            continue
        try:
            text = p.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        for idx, ch in enumerate(text):
            cp = ord(ch)
            if (
                (0x202A <= cp <= 0x202E)
                or (0x2066 <= cp <= 0x2069)
                or (0xE0000 <= cp <= 0xE007F)
                or (0x200B <= cp <= 0x200F)
            ):
                line = text.count("\n", 0, idx) + 1
                failures.append(f"{p.relative_to(ROOT)}:{line}: disallowed hidden/bidi Unicode U+{cp:04X}")
                break
    return failures


def check_dangerous_primitives(files: list[pathlib.Path]) -> list[str]:
    failures: list[str] = []
    for p in files:
        rel = p.relative_to(ROOT).as_posix()
        if rel.startswith("backend/app/") and p.suffix == ".py":
            text = p.read_text(encoding="utf-8")
            for rx, msg in BANNED_BACKEND_PATTERNS:
                m = rx.search(text)
                if m:
                    line = text.count("\n", 0, m.start()) + 1
                    failures.append(f"{rel}:{line}: {msg}")
        elif rel.startswith("apps/web/src/") and p.suffix in {".ts", ".tsx", ".js", ".jsx"}:
            text = p.read_text(encoding="utf-8")
            for rx, msg in BANNED_FRONTEND_PATTERNS:
                m = rx.search(text)
                if m:
                    line = text.count("\n", 0, m.start()) + 1
                    failures.append(f"{rel}:{line}: {msg}")
    return failures


def check_policy_invariants() -> list[str]:
    failures: list[str] = []
    rules = (ROOT / "firestore.rules").read_text(encoding="utf-8")
    for required in (
        "request.auth.uid == userId",
        "sign_in_provider != 'anonymous'",
        "allow read, write: if false;",
    ):
        if required not in rules:
            failures.append(f"firestore.rules missing invariant: {required}")

    main_py = (ROOT / "backend" / "app" / "main.py").read_text(encoding="utf-8")
    for required in (
        'docs_url="/docs" if _ENABLE_API_DOCS else None',
        "Cross-site request blocked (CSRF protection).",
    ):
        if required not in main_py:
            failures.append(f"backend/app/main.py missing security invariant: {required}")

    return failures


def check_current_tree_secrets(files: list[pathlib.Path]) -> list[str]:
    failures: list[str] = []
    for p in files:
        if p.suffix.lower() in SKIP_EXTENSIONS or p.name == "package-lock.json":
            continue
        rel = p.relative_to(ROOT).as_posix()
        if rel == "scripts/security_audit_gate.py":
            continue
        try:
            text = p.read_text(encoding="utf-8")
        except UnicodeDecodeError:
            continue
        for rx, msg in BANNED_SECRET_PATTERNS:
            m = rx.search(text)
            if m:
                line = text.count("\n", 0, m.start()) + 1
                failures.append(f"{rel}:{line}: {msg}")
    return failures


def main() -> int:
    files = _tracked_files()
    failures = []
    failures.extend(check_hidden_unicode(files))
    failures.extend(check_dangerous_primitives(files))
    failures.extend(check_current_tree_secrets(files))
    failures.extend(check_policy_invariants())

    if failures:
        print("SECURITY AUDIT GATE FAILED:")
        for item in failures:
            print(f"  - {item}")
        return 1

    print(f"Security audit gate passed ({len(files)} tracked files checked).")
    return 0


if __name__ == "__main__":
    sys.exit(main())
