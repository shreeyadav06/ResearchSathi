# Security Policy

## 1. Supported Versions

The following versions of **ResearchSathi** receive active security patches and dependency audits:

| Version | Branch | Python / Node | Status |
| :--- | :--- | :--- | :--- |
| **`v2.0.x`** | `main` | Python `3.12+` / Node `18+` | Supported (Active Production) |
| **`v1.0.x`** | `v1-legacy` | Python `3.10+` / Node `18+` | Security Fixes Only |
| **`< v1.0.0`** | — | — | Unsupported |

---

## 2. Vulnerability Disclosure Process

**Do NOT report security vulnerabilities through public GitHub issues.**

To report a suspected vulnerability (such as malicious PDF payload execution, SQLite injection, SSRF in image/DOI resolution, or XSS in ProseMirror/TipTap rendering):

1. Email **security@researchsathi.edu** (or contact the repository maintainer via GitHub Private Vulnerability Reporting) with the subject `[SECURITY] ResearchSathi Vulnerability Report`.
2. Include:
   - Affected module and file path (e.g., `backend/app/pdf_parser.py` or `backend/app/paper_exporter.py`).
   - Minimal reproduction payload or `curl` command.
   - Potential impact assessment.

### Response SLA Timeline

| Stage | Target SLA |
| :--- | :--- |
| **Initial Acknowledgment** | Within **24 hours** |
| **Triage & Severity Classification** | Within **72 hours** |
| **Patch Development & Verification** | Within **7 days** (Critical/High) / **14 days** (Medium) |
| **Coordinated Advisory Publication** | Upon release of patched version |

---

## 3. Built-In Security Controls

- **PDF Binary & Control-Character Sanitization (`backend/app/pdf_parser.py` & `frontend/src/utils/documentSanitizer.ts`)**: All extracted PDF text undergoes Unicode `NFKC` normalization, raw stream stripping (`%PDF-`, `<<...>>`, `endobj`), and control-character removal (`[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]`) before indexing or UI rendering.
- **Parameterized SQLite Queries (`backend/app/database.py`)**: All CRUD operations on `sessions`, `messages`, and `conversation_vectors` use parameterized `?` placeholders, preventing SQL injection.
- **Safe Image Decoding (`backend/app/paper_exporter.py`)**: External or Base64 figure URIs are decoded through Pillow (`PIL.Image.open`) and re-encoded into clean RGB/RGBA PNG byte streams before embedding into `.docx` or `.zip` bundles.
- **Bounded Outbound HTTP Timeouts (`backend/app/web_verifier.py`)**: Crossref REST lookups enforce a strict `6.0s` timeout via `httpx.Client(timeout=6.0)`.

