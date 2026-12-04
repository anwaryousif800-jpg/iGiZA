# Security Policy — وحدة ضمان الجودة (معهد الجيزة العالي للعلوم الإدارية)

## Public Repository Security Controls
This repository (`IGIZA`) is intentionally **Public** so installed Android APK clients can automatically check GitHub Releases for new app updates. To keep the project safe in a public repository:

1. **Zero Secrets in Git**:
   - `GEMINI_API_KEY`, server environment files (`.env*`), Android signing keystores (`*.keystore`, `*.jks`), and Firebase Admin service account JSON files are strictly blocked by `.gitignore` and enforced automatically on every push/PR by `.github/workflows/ci-security-tests.yml`.
   - Use **GitHub Repository Secrets** (`GOOGLE_SERVICES_JSON_BASE64`, `ANDROID_KEYSTORE_BASE64`) for build-time mobile configuration.
2. **Database Isolation (Firestore Security Rules)**:
   - Every Firestore collection is protected by default-deny rules (`firestore.rules`).
   - Users must authenticate with a verified account and can only read/write documents matching `ownerId == request.auth.uid`.
   - Admin access is validated strictly inside Firestore Security Rules — never trusted from client UI state.
3. **Backend API Hardening (`server.ts`)**:
   - Explicit CORS allowlist (no wildcard `*` origin).
   - Per-IP sliding-window Rate Limiting (`80 req/min` general API, `25 req/min` AI routes).
   - Daily AI spending guard (`MAX_DAILY_AI_REQUESTS`, default `2000/day`).
   - Strict payload size/MIME/schema validation and safe error handling that never leaks stack traces.

## Reporting a Vulnerability
If you discover a security issue, please **do not** open a public GitHub issue containing exploit details or credentials. Contact the Quality Assurance Unit administrator directly or report privately via GitHub Security Advisories.
