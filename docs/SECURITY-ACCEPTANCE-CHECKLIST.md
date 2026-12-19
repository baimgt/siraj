# SIRAJ -- Security, OWASP & PRD §15 Acceptance Verification Matrix

Dokumen ini memetakan setiap kriteria penerimaan (**PRD §15**) dan standar **OWASP Top 10 / OWASP API Security Top 10 / OWASP MASVS** ke implementasi aktual serta pengujian otomatis pada repositori SIRAJ.

---

## 1. PRD §15.1 -- Keamanan

| Kriteria | Status | Implementasi | Bukti Pengujian |
| :--- | :---: | :--- | :--- |
| Password tidak disimpan teks biasa | [x] | Argon2id (`@node-rs/argon2`) di `crypto.util.ts` & `auth.service.ts` | `security-integrity.spec.ts` |
| API memiliki autentikasi & otorisasi | [x] | Global `JwtAuthGuard` (deny-by-default) + `RolesGuard` di `app.module.ts` | `security-integrity.spec.ts`, `http-security-e2e.spec.ts` |
| Pengguna tidak dapat mengakses data pengguna lain | [x] | `assertOwnership()` pada sesi, faraidh, transaksi, jurnal, bookmark, notifikasi, keluarga | `security-integrity.spec.ts`, `core-modules.spec.ts`, `phase4-additional-modules.spec.ts` |
| Hak akses admin dibatasi (Least Privilege & Dual Approval) | [x] | `RolesGuard` + `AdminApprovalsService` (Maker-Checker memblokir self-approval) | `phase3-security-hardening.spec.ts` |
| MFA aktif & wajib untuk Admin / Security Auditor | [x] | RFC 6238 TOTP (`auth.service.ts`) + `mfaVerified` check di `RolesGuard` | `security-integrity.spec.ts`, `http-security-e2e.spec.ts` |
| Secret tidak tersimpan dalam repository | [x] | `.gitignore`, `.env.example`, `env.validation.ts`, CI `secret-hygiene` job | `security-integrity.spec.ts` |
| Database tidak diakses langsung dari mobile | [x] | Mobile hanya berkomunikasi via REST API (`mobile/src/services/apiClient.ts`) | Architecture verified |
| Input divalidasi di backend | [x] | Global `ValidationPipe` (`whitelist`, `forbidNonWhitelisted`) + `NoSqlSanitizeMiddleware` + MongoDB `$jsonSchema` | `http-security-e2e.spec.ts`, `setup-db-validation.ts` |
| Rate limiting berjalan | [x] | Global `ThrottlerGuard` + strict `@Throttle` pada auth & AI endpoints | `app.module.ts`, `auth.controller.ts`, `ai.controller.ts` |
| Backup terenkripsi tersedia | [x] | `backup-mongodb.ps1`, `backup-mongodb.sh`, `verify-backup.ps1` + Atlas PITR guide | `docs/ARCHITECTURE-AND-BACKUP.md` |

---

## 2. PRD §15.2 -- Integritas Data

| Kriteria | Status | Implementasi | Bukti Pengujian |
| :--- | :---: | :--- | :--- |
| Transaksi penting diproses melalui backend | [x] | Server-authoritative Zakat, Faraidh, Accounting, Sedekah, Wakaf, Moderation | `core-modules.spec.ts`, `http-security-e2e.spec.ts` |
| Saldo dihitung dari catatan transaksi (Ledger) | [x] | `AccountingService.computeLedgerSummary()` membaca `ledger_entries` | `core-modules.spec.ts` |
| Transaksi tidak dihapus permanen melalui aplikasi | [x] | Pre-hook `LedgerEntrySchema` + koreksi via `POST /api/transactions/:id/reversal` | `core-modules.spec.ts` |
| Request ganda dapat dideteksi | [x] | `IdempotencyInterceptor` (`Idempotency-Key` + unique compound index) | `idempotency.interceptor.ts` |
| Perubahan data tercatat di audit log | [x] | `AuditService.record()` terintegrasi di seluruh modul mutasi | `audit.service.ts` |
| Audit log tidak dapat diubah melalui aplikasi biasa | [x] | Pre-hooks immutability di `AuditLogSchema` + pemisahan akun DB `siraj_audit_svc` | `security-integrity.spec.ts` |
| Hash audit dapat diverifikasi | [x] | HMAC-SHA256 hash chaining + `GET /api/audit/verify` | `security-integrity.spec.ts`, `http-security-e2e.spec.ts` |
| Pemeriksaan konsistensi data berjalan | [x] | `IntegrityMonitorService` (terjadwal 15 menit & manual `POST /api/admin/security/integrity-check`) | `phase3-security-hardening.spec.ts` |
| Callback pembayaran diverifikasi | [x] | `SedekahService.processPaymentWebhook()` (HMAC-SHA256 + anti-replay timestamp & event ID + amount check) | `core-modules.spec.ts` |
| Poin & pencapaian dihitung backend | [x] | `ModerationService` (tidak mengirim `correctIndex`, anti-bot velocity) & `GreenIslamService` (anti-duplikat bukti) | `core-modules.spec.ts` |
| Zakat & Faraidh mencatat versi algoritma | [x] | `siraj-zakat-v1.0.0`, `siraj-faraidh-jumhur-v1.0.0` tersimpan pada setiap riwayat | `core-modules.spec.ts`, `http-security-e2e.spec.ts` |

---

## 3. Cakupan OWASP API Security Top 10 & MASVS

- **API1 (BOLA / IDOR):** `assertOwnership()` pada setiap operasi resource personal.
- **API2 (Broken Authentication):** Argon2id, JWT short-lived, refresh token rotation + reuse detection (cabut seluruh keluarga token), account lockout, TOTP MFA.
- **API3 (BOPLA / Mass Assignment):** `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` + role `user` dipaksa server-side saat registrasi.
- **API4 (Unrestricted Resource Consumption):** `ThrottlerGuard`, request body limit `256kb`, `TimeoutInterceptor` (15 detik), pagination pada seluruh list endpoint.
- **API5 (BFLA):** Deny-by-default `JwtAuthGuard` + `RolesGuard` + wajib MFA untuk Admin/SecurityAuditor.
- **API8 (Security Misconfiguration):** `helmet`, strict CORS, `GlobalExceptionFilter` tanpa kebocoran stack trace, Docker non-root user, secret validation saat boot.
- **MASVS-STORAGE:** Token di mobile disimpan menggunakan `expo-secure-store` (OS Keychain/Keystore), bukan plaintext storage.
- **LLM/AI Prompt Injection Defense:** `detectPromptInjection()` + isolasi input teks + `SecurityEvent` logging pada Smart Tabayyun & Smart Digital Akhlak.
