# Changelog

All notable changes to **ResearchSathi** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [1.0.0] - 2026-11-09

### 🚀 Major Release: Version 1.0.0 Production Ready

This milestone marks the official production release of **ResearchSathi**, the multilingual academic research discovery, evidence synthesis, and split-screen writing workspace.

### 🛡️ Security & DevSecOps Hardening (Phase 2)
- **Secret Sanitation**: Removed hardcoded Firebase API keys and credentials from `apps/web/src/lib/firebase.ts`; migrated all secrets to environment variables with strict fallback defaults.
- **Environment Templates**: Created comprehensive `.env.example` templates across project root and `apps/web/` with dummy values.
- **Enterprise HTTP Security Headers**: Implemented automated middleware injecting:
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: SAMEORIGIN`
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains`
  - `X-XSS-Protection: 1; mode=block`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - `Content-Security-Policy`: scoped directives with framed ancestor protection
  - `Permissions-Policy: camera=(), microphone=(), geolocation=()`
- **Rate Limiting & DoS Protection**: Added thread-safe sliding-window in-memory rate limiting (180 requests/min default) with `429 Too Many Requests` responses and `Retry-After` headers.
- **Payload Guard**: Early inspection of `Content-Length` headers to reject oversized requests exceeding 25MB (`413 Payload Too Large`).
- **Input Validation & Sanitization**: Implemented strict `pydantic.Field` constraints (`min_length`, `max_length`, regex) across all API payload contracts.
- **Injection Resilience**: Verified parameterized SQL execution across SQLite session and history models, and ensured path traversal sanitization on project and reference document IDs.

### 📦 Dependency & Package Health (Phase 1)
- **Vulnerability Remediation**: Patched PostCSS high-severity CVE and minimatch moderate-severity advisory in `apps/web` via npm overrides (`postcss ^8.5.32`, `minimatch ^11.0.5`), achieving **zero vulnerabilities** in `npm audit`.
- **Lockfile & Clean Build**: Synchronized `package-lock.json` manifests and confirmed clean production builds on Next.js 15 App Router.
- **Manifest Cleanup**: Removed legacy typo manifest `backend/requirments.txt` in favor of single source of truth `backend/requirements.txt`.

### 🧪 Comprehensive Testing Suite (Phase 3)
- **Unified Test Commands**: Standardized `npm test` to run full backend pytest, web verification assertions, and frontend type checking.
- **Full Backend Suite Passing (100%)**:
  - `test_security_and_edge_cases.py`: 10/10 security, headers, rate limiting, and SQL injection tests passing.
  - `test_pipeline_e2e.py`: 7/7 end-to-end authoring, citation generation, and math-preserving translation tests passing.
  - `test_comprehensive_benchmarks.py`: 6/6 retriever and classifier latency benchmarks passing.
  - `test_firebase_auth.py`: 7/7 auth token and guest verification tests passing.
  - `test_latex_workspace.py`: 5/5 LaTeX compilation and bibtex generation tests passing.
  - `test_orientation_reasoning.py`: 3/3 PDF orientation reasoning tests passing.
  - `test_pdf_parser.py`: 5/5 multi-engine parser fallback tests passing.
  - `test_upload_endpoint.py`: 2/2 upload boundary tests passing.
- **Frontend Verification Suite**: 47/47 passing tests in `apps/web` verification script (`test:m1`), including CSS variables, Plus Jakarta Sans typography, and prerendered static routes.

### 🔧 Architecture & Code Refactoring (Phase 4)
- **Centralized Exception Handling**: Implemented global FastAPI exception handlers intercepting unhandled errors into standardized JSON responses, preventing internal stack trace leaks.
- **Math-Preserving Multilingual Translation**: Expanded German and French academic dictionaries in `AcademicTranslator._fallback_translate` to ensure accurate formula invariant translation.
- **Citation Verifier Preservation**: Enhanced `ClaimVerifier` to protect bibliography definitions from being overwritten during citation entailment checks.
- **Version Harmonization**: Aligned application version manifests across root, web, and backend to `1.0.0`.

[1.0.0]: https://github.com/ResearchSathi/ResearchSathi/releases/tag/v1.0.0

