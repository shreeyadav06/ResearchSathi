<a id="readme-top"></a>

# Security Policy and Threat Model

This document details ResearchSathi's vulnerability disclosure workflow, OWASP Top 10:2025 application controls, and OWASP GenAI Top 10:2026 mitigations. See also [../SECURITY.md](../SECURITY.md).

<details open>
<summary><b>📑 Table of Contents</b></summary>

- [Supported Versions](#supported-versions)
- [Vulnerability Disclosure Process](#vulnerability-disclosure-process)
- [Application Threat Model (OWASP Top 10)](#application-threat-model-owasp-top-10)
- [Generative AI Threat Model (OWASP GenAI)](#generative-ai-threat-model-owasp-genai)

</details>

---

## Supported Versions

| Version | Branch | Runtime Baseline | Status |
| :--- | :--- | :--- | :--- |
| `1.4.x` | `main` | Python `3.12+` / Node `22+` | Supported (Active) |
| `< 1.4.0` | — | — | Unsupported |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Vulnerability Disclosure Process

> [!CAUTION]
> **Do not** disclose suspected security vulnerabilities in public GitHub issues.

1. Email **shettyshlok87@gmail.com** (or submit via **GitHub Private Vulnerability Reporting**) with subject `[SECURITY] ResearchSathi Vulnerability Report`.
2. Include the affected module path (e.g., `backend/app/latex_compiler.py`), minimal reproduction request/payload, and potential impact.

| Response Stage | Target SLA |
| :--- | :--- |
| Initial Acknowledgment | Within 24 hours |
| Triage & Severity Classification | Within 72 hours |
| Critical / High Patch Verification | Within 7 days (14 days Medium) |
| Coordinated Advisory | Upon release of patched version |

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Application Threat Model (OWASP Top 10)

- **Access Control & Workspace Isolation (`A01:2025`):** `backend/app/auth.py` requires a verified Firebase JWT or signed 1h/24h guest token (`rsg.*`) across workspace, chat, document, settings, and authoring routes. `check_session_access`, `_resolve_owned_project_id`, and `_gather_unified_references` enforce fail-closed non-empty `owner.json` checks (`HTTP 403`), block `ws_{victim}_default`/`_manuscript` squatting, and scope uploaded PDFs per owner (`backend/data/papers/{uid}/`) without cross-user directory scanning.
- **Path & Symlink Containment (`A01:2025`):** Identifiers (`projectId`, `paper_id`, `ref_id`) pass `sanitize_identifier`, and all file/asset/compiled PDF serving enforces `assert_path_within` (`os.path.realpath` symlink resolution + `os.path.commonpath`) inside workspace/paper roots.
- **Storage Hardening & GDPR Erasure (`A04:2025`):** SQLite WAL connections enable `PRAGMA secure_delete = ON` (zeroing freed pages), maintain an indexed `papers.owner_id` column, and auto-prune expired guest quota rows. Per-workspace disk/reference quotas (`250 MB` / `50 refs` verified; `50 MB` / `10 refs` guest) and bounded LRU/TTL disk caches (`ContentAddressedCache`) prevent storage exhaustion. Authenticated users can audit usage (`GET /api/storage/usage`) and trigger full SQLite + disk deletion (`DELETE /api/auth/account/data`), while the client purges user-scoped `localStorage` caches on logout.
- **Transport & HTTP Headers (`A02/A04:2025`):** FastAPI middleware injects `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, `Permissions-Policy`, and `Content-Security-Policy`.
- **SQL & SSRF Injection Defenses (`A03/A05:2025`):** SQLite WAL queries use `?` parameterized placeholders exclusively. `is_ssrf_safe_url` (`backend/scrap/scraper/downloader.py`) blocks non-HTTP(S) schemes, loopback (`127.0.0.0/8`, `::1`), RFC 1918 ranges (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), link-local (`169.254.0.0/16`), and cloud metadata IPs (`169.254.169.254`).
- **Atomic Persistence & Error Shielding:** `atomic_write_bytes` / `atomic_write_text` prevent partial writes; unhandled server errors return sanitized `HTTP 500` envelopes without raw stack traces.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>

## Generative AI Threat Model (OWASP GenAI)

Primary generation runs through Google Gemini REST (`gemini-2.5-flash` + fallback chain in `backend/app/core/config.py`), while optional local PyTorch models (`MiniLM-L12-v2`, `xlm-roberta-base`, `nli-deberta-v3-base`) respect CUDA/heuristic fallbacks (`Qwen2.5-1.5B` disabled in server build).

- **Prompt Injection Boundary (`LLM01`):** External chunks and queries pass through `sanitize_genai_prompt` (length capped at 8,000 chars) and strict `<untrusted_context>` / `<untrusted_query>` XML delimiters with non-execution system instructions.
- **LaTeX Command Sandboxing (`LLM06`):** Before calling `tectonic --untrusted` (60s timeout), `sanitize_and_validate_latex` rejects `\write18`, `\immediate\write18`, `\openout`, `\openin`, `\catcode`, and traversal `\input{../...}` paths.
- **Hardware & Rate Caps (`LLM08`):** GPU VRAM is bounded at `2,176 MB` (`torch.cuda.set_per_process_memory_fraction`), paired with explicit model unloading and a `180 req/min` sliding-window rate limiter.
- **Evidence Grounding & Untrusted PDFs (`LLM04/LLM09`):** Synthesized claims are verified against indexed passages via `ClaimVerifier`, uploaded files require `%PDF-` magic headers, extracted text uses Unicode **NFC**, and extracted figures are sanitized through Pillow PNG re-encoding.

<p align="right"><a href="#readme-top">↑ Back to top</a></p>
