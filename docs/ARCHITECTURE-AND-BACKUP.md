# SIRAJ -- Architecture, Database Security & Disaster Recovery Guide

Dokumen ini mendampingi implementasi **Phase 1 -- Foundation** sesuai **PRD SIRAJ v1.1 (Security, Data Integrity & Anti-Manipulation)**.

---

## 1. Arsitektur Pertahanan Berlapis (Defense in Depth)

```text
React Native (Expo + TypeScript + SecureStore)
        │  HTTPS + Bearer JWT + X-Correlation-Id + Idempotency-Key
        ▼
NestJS REST API
  ├── Helmet Security Headers + Restricted CORS + Body Size Limit (256kb)
  ├── NoSQL Injection Sanitize Middleware (blocks $, ., __proto__, constructor)
  ├── Global Rate Limiting (@nestjs/throttler) + Strict Auth Limits
  ├── Global JwtAuthGuard (Deny by Default + Live Session Revocation Check)
  ├── Global RolesGuard (RBAC + Mandatory MFA for Admin & Security Auditor)
  ├── Strict ValidationPipe (whitelist + forbidNonWhitelisted)
  ├── IdempotencyInterceptor (unique index + payload hash comparison)
  ├── Ownership Validation (assertOwnership pada setiap resource personal)
  └── Safe GlobalExceptionFilter (tidak membocorkan stack trace / kredensial)
        │
        ▼
MongoDB Atlas (TLS + Native $jsonSchema Validation + Unique Indexes + Transactions)
```

---

## 2. Pemisahan Hak Akses Database MongoDB Atlas (PRD §9.5)

Aplikasi **tidak boleh** menggunakan akun database superuser (`atlasAdmin`) untuk operasional harian. Buat 5 akun terpisah pada MongoDB Atlas -> **Database Access**:

| Akun DB | Role / Privilege | Penggunaan |
| :--- | :--- | :--- |
| `siraj_app_svc` | `readWrite` hanya pada koleksi operasional (`users`, `profiles`, `sessions`, `otp_records`, `modules`, `notifications`, `idempotency_records`, `security_events`) + **`insert` only** pada `audit_logs` | Koneksi utama backend (`MONGODB_URI`) |
| `siraj_audit_svc` | `insert` dan `find` pada `audit_logs` (TANPA `update`/`remove`) | Audit Service & verifikasi hash chain |
| `siraj_report_svc` | `read` only pada koleksi laporan/analitik (TANPA akses `journals` privat) | Reporting / Admin analytics |
| `siraj_backup_svc` | Built-in `backup` role | `backup-mongodb.ps1` / `backup-mongodb.sh` |
| `siraj_maint_admin` | Terbatas, akses sementara (JIT), wajib MFA & tercatat di audit | Pemeliharaan skema & indeks (`npm run db:validate-schemas`) |

---

## 3. Audit Log Anti-Manipulasi (PRD §8.9)

- Setiap catatan `audit_logs` memiliki nomor urut `sequence`, `previousHash`, dan `entryHash = HMAC-SHA256(AUDIT_HMAC_SECRET, canonicalPayload)`.
- `AUDIT_HMAC_SECRET` harus disimpan terpisah di Secret Manager / KMS (berbeda dari `JWT_ACCESS_SECRET` dan `JWT_REFRESH_SECRET`).
- Aplikasi memblokir seluruh operasi `update`/`delete` pada `AuditLogSchema` melalui Mongoose pre-hooks **dan** dilengkapi pembatasan role database.
- Pemeriksaan integritas berantai dilakukan melalui endpoint `GET /api/audit/verify` (khusus peran `admin` atau `security_auditor` dengan MFA aktif).

---

## 4. Backup & Disaster Recovery Runbook (PRD §8.19)

- **Target RPO:** Maksimal **15 menit** (aktifkan **Continuous Cloud Backup / Point-in-Time Recovery (PITR)** di MongoDB Atlas M10+).
- **Target RTO:** Maksimal **4 jam** untuk layanan inti.
- **Off-cluster Encrypted Backup:**
  - Windows PowerShell: `.\backend\scripts\backup-mongodb.ps1`
  - Linux/CI: `./backend/scripts/backup-mongodb.sh`
  - Simpan arsip `.archive.gz.enc` dan file `.sha256` di object storage terpisah (mis. AWS S3 / GCS dengan Object Lock & KMS encryption).
- **Uji Pemulihan Berkala (Minimal 1x/kuartal):**
  1. Verifikasi checksum SHA-256 file arsip.
  2. Dekripsi arsip ke lingkungan staging terisolasi.
  3. Jalankan `mongorestore --uri="$STAGING_URI" --archive=<file> --gzip`.
  4. Jalankan `GET /api/audit/verify` pada staging untuk memastikan rantai hash audit utuh 100%.
  5. Dokumentasikan durasi pemulihan aktual terhadap target RTO 4 jam.
