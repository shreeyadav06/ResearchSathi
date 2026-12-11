# Security Policy

This document describes how to report security vulnerabilities in **ResearchSathi**. For the full OWASP threat model, sandbox rules, and GenAI guardrails, see [docs/SECURITY.md](docs/SECURITY.md).

## Supported Versions

| Version | Branch | Python / Node | Status |
| :--- | :--- | :--- | :--- |
| `1.4.x` | `main` | Python `3.12+` / Node `22+` | Supported |
| `< 1.4.0` | — | — | Unsupported |

## Reporting a Vulnerability

> [!CAUTION]
> **Do not** report suspected security vulnerabilities through public GitHub issues or pull requests.

Please report suspected vulnerabilities privately using one of the following channels:

1. **Email:** Send details to `shettyshlok87@gmail.com` with subject `[SECURITY] ResearchSathi Vulnerability Report`.
2. **GitHub:** Use **GitHub Private Vulnerability Reporting** under the repository's **Security** tab.

Please include:

- Affected module and file path (for example `backend/app/latex_compiler.py` or `backend/scrap/scraper/downloader.py`).
- Minimal reproduction steps, request payload, or `curl` command.
- Potential security impact and suggested mitigation, if known.

## Response SLA

| Stage | Target SLA |
| :--- | :--- |
| Initial acknowledgment | Within 24 hours |
| Triage and severity classification | Within 72 hours |
| Patch development (Critical / High) | Within 7 days |
| Patch development (Medium / Low) | Within 14 days |
| Coordinated advisory publication | Upon patched release |

## Key Defensive Controls Summary

- **Workspace & Session Isolation:** Per-user `owner.json` checks, signed guest session tokens (`POST /api/auth/guest`), and traversal-safe file resolution (`safe_resolve_path`).
- **SSRF & LaTeX Sandboxing:** URL checks blocking loopback/RFC 1918/metadata targets (`is_ssrf_safe_url`) and pre-compile rejection of `\write18`, `\openout`, `\openin`, and `\catcode`.
- **Prompt Isolation:** Untrusted reference context wrapped in `<untrusted_context>` / `<untrusted_query>` XML boundaries (`sanitize_genai_prompt`).
