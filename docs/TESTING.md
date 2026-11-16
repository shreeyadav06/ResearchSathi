# Multi-Tier Automated Testing Strategy & Runbook

This guide specifies the testing taxonomy, execution procedures, and quality gates for the ResearchSathi academic research and authoring platform.

---

## 1. Testing Hierarchy & Directory Organization

The test suite is structured into dedicated tiers under `backend/tests/`:

```text
backend/tests/
├── unit/                       # Level 1: Deterministic unit tests & property fuzzing
│   ├── test_core_config.py     # Settings boundaries, CORS parsing, and domain exceptions
│   └── test_fuzz.py            # Hypothesis property-based fuzz testing
├── security/                   # Level 2: Red-team & OWASP compliance tests
│   └── test_security_redteam.py# LaTeX sandboxing, SSRF, path traversal & IDOR guards
├── performance/                # Level 3: Laptop hardware budgets & latency benchmarks
│   └── test_vram_budget.py     # Hard VRAM ceiling (<= 2,176 MB) & sub-ms cache latency
├── integration/                # Level 4: Router integration & state synchronization
│   ├── test_modular_routers.py # REST router contracts, session lifecycles & IDOR
│   └── test_storage_concurrency.py # Multithreaded SQLite WAL concurrency & atomic writes
└── e2e/                        # Level 5: End-to-end full pipeline validation
    └── test_pipeline_e2e.py    # Ingestion -> Classification -> Retrieval -> Synthesis
```

---

## 2. Test Execution Commands

### 2.1 Complete Test Suite Execution

Run the complete multi-tier test suite using the activated Python virtual environment:

```bash
# Windows PowerShell
.\backend\venv\Scripts\python.exe -m pytest backend/tests

# Linux / macOS
./backend/venv/bin/python -m pytest backend/tests
```

### 2.2 Running by Specific Test Tier

```bash
# Run unit and Hypothesis fuzz tests
.\backend\venv\Scripts\python.exe -m pytest backend/tests/unit

# Run red-team security verification
.\backend\venv\Scripts\python.exe -m pytest backend/tests/security

# Run laptop VRAM and performance benchmarks
.\backend\venv\Scripts\python.exe -m pytest backend/tests/performance

# Run storage concurrency and router integration tests
.\backend\venv\Scripts\python.exe -m pytest backend/tests/test_storage_concurrency.py backend/tests/test_modular_routers.py
```

---

## 3. Tier Specifications

### 3.1 Unit & Property-Based Fuzzing (`tests/unit/`)
- **Hypothesis Invariant Fuzzing (`test_fuzz.py`)**:
  - `test_fuzz_sanitize_identifier`: Tests against 100 arbitrary strings containing null bytes, path traversal sequences (`../`, `..\`), Unicode control characters, and emoji symbols. Invariant: output strictly matches `^[a-zA-Z0-9_\-]+$`.
  - `test_fuzz_math_masking_roundtrip`: Fuzzes arbitrary mathematical formulas inside KaTeX `$..$` delimiters. Invariant: token masking (`__MATH_ENTITY_N__`) and unmasking are bijective with zero character loss.
  - `test_fuzz_sha256_determinism`: Validates that content-addressed digests are idempotent across 50 random binary payloads.
- **Core Configuration (`test_core_config.py`)**:
  - Validates `pydantic-settings` schema boundaries: ports outside `(0, 65535]` and VRAM ceilings below 256 MB raise `ValidationError`.
  - Asserts domain exception serialization conforms to standard JSON envelopes with status codes (401, 403, 422, 500, 503).

### 3.2 Security Red-Team Suite (`tests/security/`)
- **LaTeX Sandboxing**:
  - Asserts that all dangerous TeX commands (`\write18`, `\immediate\write18`, `\openout`, `\openin`, `\catcode`, `\input{../..}`) are blocked by pre-compilation analysis before invoking the Tectonic binary.
- **SSRF Defenses**:
  - Validates rejection of RFC 1918 addresses (`10.0.0.1`, `192.168.1.1`), loopback (`127.0.0.1`), link-local (`169.254.169.254`), and cloud provider metadata endpoints (`metadata.google.internal`).
- **Path Traversal Defenses**:
  - Verifies that directory resolvers reject traversal tokens (`../../etc/passwd`, `..\..\windows\system32`) and enforce `Path.is_relative_to` boundaries.
- **BOLA / IDOR Verification**:
  - Verifies that unauthenticated or non-owner tokens cannot read, update, or delete chat sessions owned by another user.

### 3.3 Hardware Budget & Benchmark Suite (`tests/performance/`)
- **Hard VRAM Allocation Budget**:
  - Asserts that total GPU memory allocation is bounded at **2,176 MB** (NVIDIA RTX 4050 Laptop Profile).
  - Asserts that `check_vram_ceiling` rejects requests that would push total memory above 2,176 MB.
- **Deterministic Content-Addressed Caching**:
  - Verifies that repeated lookups of parsed document ASTs return in `< 10 ms` (sub-millisecond in-memory cache hit).
