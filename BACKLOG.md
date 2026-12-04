# DevOps & Product Backlog — منظومة وحدة ضمان الجودة

## Completed (Done)
- [x] **Official Branding**: Applied official Giza Higher Institute seal across app UI, login, favicon, standalone offline HTML printable reports, and Android APK launcher icons.
- [x] **High-Precision Arabic Voice & Text Assistant**: Multi-person parsing, negation-aware scoring, spoken Arabic numerals, fuzzy faculty name matching, and Cloud Gemini transcription.
- [x] **In-App Automatic APK Updates**: GitHub Releases auto-check on launch, foreground resume, login screen, and manual check button with consistent keystore signing for seamless in-place updates.
- [x] **15-Point Pre-Launch Security Hardening**:
  - Firestore default-deny & per-user `ownerId` isolation (`firestore.rules`).
  - Strict CORS allowlist, per-IP rate limiting, daily AI request spending cap, security headers, and safe error responses (`server.ts`, `AuthGate.tsx`, `ErrorBoundary.tsx`).
  - Verified JSON Backup & Restore with integrity checksum and duplicate prevention (`src/lib/backupRestore.ts`).
- [x] **5 DevOps Pillars**:
  - `Rollback` runbook (`SECURITY_AND_OPS.md`)
  - `Observability` structured JSON request/error logs + `/api/health`
  - `Tests CI/CD` GitHub Actions secret scanner + `npm run lint` + `npm test` + `npm run build`
  - `Review` PR Security Checklist (`.github/PULL_REQUEST_TEMPLATE.md`)
  - `Backlog` tracking (`BACKLOG.md`)

## Next Priority (In Queue)
- [ ] **GitHub Branch Protection**: Enable "Require status checks to pass before merging" (`CI Quality, Security & Tests`) on `main` in GitHub Settings → Branches.
- [ ] **Google Cloud Billing Alert**: Set monthly budget alert (e.g., $10 / $25) in Google Cloud Console for Gemini API and Firebase usage.
- [ ] **Android Native Google Sign-In Secret**: Store `google-services.json` (after adding APK SHA-1 in Firebase Console) in GitHub Secrets as `GOOGLE_SERVICES_JSON_BASE64`.

## Future Enhancements
- [ ] Semester-over-semester trend comparison reports per academic department.
- [ ] Scheduled automated server-side Firestore exports to Google Cloud Storage.
- [ ] Role-based department head read-only dashboards with formal review approvals.
