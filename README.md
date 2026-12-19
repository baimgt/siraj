# SIRAJ -- Smart Islamic Digital Ecosystem

Implementasi lengkap **Phase 1 (Foundation)** hingga **Phase 5 (Optimization & Production Deployment)** untuk **SIRAJ (Smart Islamic Digital Ecosystem)** berdasarkan **PRD v1.1 (Security, Data Integrity & Anti-Manipulation)** — mencakup seluruh **19 modul aktif** (10 Utama + 9 Tambahan), **Continuous Integrity Monitoring**, **Dual Approval**, **Dockerfile produksi**, **CI/CD GitHub Actions**, dan **uji E2E keamanan HTTP**.

## Struktur Proyek

```text
.
├── backend/                     # NestJS + TypeScript + Mongoose REST API
│   ├── src/
│   │   ├── config/              # Validasi environment & konfigurasi keamanan
│   │   ├── common/              # Guards (JWT/RBAC), NoSQL Sanitizer, Idempotency, Crypto (Argon2id/HMAC/AES/TOTP)
│   │   └── modules/             # auth, users, audit, security, notifications, catalog, dashboard, health
│   ├── scripts/                 # MongoDB $jsonSchema validator + encrypted backup scripts (PS1 & Bash)
│   └── test/                    # Security & Data Integrity automated test suite
├── mobile/                      # React Native (Expo + TypeScript) Mobile Application
│   └── src/
│       ├── theme/               # Emerald Green, Dark Green, Soft Gold (Light & Dark Mode)
│       ├── store/               # Zustand (authStore & themeStore)
│       ├── services/            # SecureStore + API client (auto token refresh, Correlation ID, Idempotency)
│       ├── navigation/          # Stack + 5 Bottom Tabs (Home, Explore, Activity, Notification, Profile)
│       └── screens/             # Welcome, Login, Register, Home, Explore, ModuleDetail, Activity, Notification, Profile, SecurityCenter
├── docs/                        # PRD v1.1 + Panduan Arsitektur, RBAC DB & Backup/DR
└── docker-compose.yml           # Opsional: MongoDB 7 Replica Set lokal untuk pengembangan
```

---

## Fitur Phase 1 yang Telah Diimplementasikan

### Backend (`backend/`)
- **Autentikasi & Manajemen Sesi (`/api/auth/*`):**
  - Hashing kata sandi dengan **Argon2id** (`@node-rs/argon2`).
  - Access Token JWT berumur pendek (`15m`) + **Refresh Token Rotation** (`7d`) dengan **Reuse Detection** (otomatis mencabut seluruh keluarga token & mencatat `SecurityEvent` level `critical`).
  - Account lockout setelah percobaan login gagal berulang, notifikasi login perangkat baru, dan **TOTP MFA** (enkripsi secret dengan **AES-256-GCM**).
  - Manajemen sesi aktif & pencabutan sesi langsung (dicek real-time pada `JwtAuthGuard`).
- **Otorisasi & Anti-Manipulasi:**
  - **Deny by Default** (`JwtAuthGuard` + `RolesGuard` global).
  - Enam peran RBAC (`guest`, `user`, `admin`, `content_reviewer`, `partner_organization`, `security_auditor`) dan verifikasi kepemilikan (`assertOwnership`).
  - Proteksi **NoSQL Injection** (`NoSqlSanitizeMiddleware` + Mongoose `sanitizeFilter`), `helmet`, CORS terbatas, batas ukuran body, dan rate limiting (`@nestjs/throttler`).
  - **Idempotency Interceptor** (`Idempotency-Key` + unique index + hash payload).
  - **Correlation ID** (`X-Correlation-Id`) di setiap request/response.
- **Immutable Audit Log (`/api/audit/*`):**
  - Append-only dengan Mongoose pre-hooks yang memblokir `update`/`delete`.
  - **HMAC-SHA256 Hash Chaining** (`previousHash` -> `entryHash`) beserta endpoint verifikasi keutuhan rantai (`GET /api/audit/verify`).
- **Katalog Modul & Dashboard (`/api/modules`, `/api/dashboard/home`, `/api/activity`, `/api/notifications`, `/api/users/*`, `/api/security/*`):**
  - 10 Modul Utama + 9 Modul Tambahan terstruktur dalam 6 kategori Explore.
  - Ekspor data pribadi & penghapusan/anonimisasi akun (UU PDP).

### Mobile (`mobile/`)
- **Desain Visual PRD §11.1:** Emerald Green, Dark Green, Soft Gold, Off White (Light Mode) & Deep Navy + Dark Emerald (Dark Mode).
- **Penyimpanan Aman:** Token disimpan dengan `expo-secure-store` (Keychain/Keystore).
- **Navigasi 5 Tab:** `Home`, `Explore`, `Activity`, `Notifikasi` (dengan toggle penyamaran konten sensitif layar terkunci), dan `Profile` (termasuk `Pusat Keamanan & Sesi Aktif` serta `Edit Profil`).
- **Mode Tamu (Guest Mode):** Pengguna dapat menjelajahi beranda, jadwal salat, dan seluruh katalog 19 modul sebelum masuk.

---

## Cara Menjalankan Proyek

### 1. Menjalankan Backend NestJS
```powershell
cd backend
Copy-Item .env.example .env
# Edit .env dan isi MONGODB_URI (MongoDB Atlas atau lokal) serta secret key acak minimal 32 karakter
npm install
npm run start:dev
```
API aktif di `http://localhost:3000/api` (cek kesehatan layanan di `GET http://localhost:3000/api/health`).

Untuk menerapkan validasi skema native `$jsonSchema` langsung di MongoDB Atlas:
```powershell
cd backend
npm run db:validate-schemas
```

### 2. Menjalankan Mobile App (React Native Expo)
```powershell
cd mobile
Copy-Item .env.example .env
npm install
npm run start
```
Tekan `a` untuk Android Emulator, `i` untuk iOS Simulator, atau scan QR dengan **Expo Go** di HP Android/iOS (lihat panduan lengkap API key & cara run di HP di [docs/PANDUAN-ENV-APIKEY-DAN-HP.md](docs/PANDUAN-ENV-APIKEY-DAN-HP.md)).

### 3. Menjalankan Pengujian Keamanan & Integritas
```powershell
cd backend
npm test
npm run build
```
```powershell
cd mobile
npm run typecheck
```

---

## Ringkasan Endpoint REST API (Phase 1)

| Grup | Endpoint | Deskripsi |
| :--- | :--- | :--- |
| Health | `GET /api/health` | Status layanan & koneksi MongoDB |
| Auth | `POST /api/auth/register`, `login`, `refresh`, `logout`, `forgot-password`, `verify-otp`, `mfa/setup`, `mfa/enable`, `GET /api/auth/sessions`, `DELETE /api/auth/sessions/:id` | Autentikasi Argon2id, rotasi token, MFA & sesi |
| Users | `GET/PUT /api/users/profile`, `GET /api/users/security`, `GET /api/users/export`, `DELETE /api/users/account` | Profil, keamanan akun, ekspor & hapus akun (UU PDP) |
| Security | `GET /api/security/sessions`, `POST /api/security/revoke-session`, `GET /api/security/notifications`, `POST /api/security/report`, `GET /api/security/events` | Manajemen sesi, laporan insiden & monitoring keamanan |
| Audit | `GET /api/audit/logs`, `GET /api/audit/verify` | Audit log & verifikasi HMAC hash chain (Admin/Auditor + MFA) |
| Catalog & Dashboard | `GET /api/modules`, `GET /api/modules/:slug`, `GET /api/dashboard/home`, `GET /api/activity`, `GET /api/notifications` | Katalog 19 modul, beranda, aktivitas pribadi & notifikasi |
| Smart Zakat | `GET /api/zakat/references`, `POST /api/zakat/calculate`, `GET /api/zakat/history` | Kalkulator zakat server-side (6 jenis zakat) & versi nisab |
| Smart Faraidh | `POST /api/faraidh/calculate`, `GET /api/faraidh/history`, `GET /api/faraidh/:id` | Engine waris rasional eksak (Hijab, Asabah, Awl, Radd) |
| Smart Accounting | `POST/GET/PUT /api/transactions`, `POST /api/transactions/:id/reversal`, `GET /api/accounting/report` | Ledger immutable, saldo server-side & koreksi reversal |
| Smart Ibadah | `GET /api/ibadah/schedule`, `GET /api/ibadah/guides`, `GET/POST /api/ibadah/checklist` | Jadwal salat transparan, panduan fikih & checklist harian |
| Smart AI (Tabayyun & Akhlak) | `POST /api/ai/tabayyun`, `POST /api/ai/digital-akhlak`, `GET /api/ai/*/history` | Analisis berita & kesantunan bahasa dengan mitigasi prompt injection |
| Smart Muhasabah | `POST/GET /api/journals`, `PUT/DELETE /api/journals/:id` | Jurnal refleksi privat terenkripsi AES-256-GCM khusus pemilik |
| Smart Sedekah | `GET /api/campaigns`, `POST /api/donations`, `GET /api/donations/history`, `POST /api/payments/webhook` | Kampanye sosial & verifikasi webhook HMAC-SHA256 anti-replay |
| Smart Moderation | `GET /api/moderation/quizzes`, `POST /api/moderation/quizzes/:id/attempt`, `GET /api/moderation/progress` | Kuis & badge moderasi beragama tervalidasi server |
| Green Islam | `GET /api/green-islam/challenges`, `POST /api/green-islam/actions`, `GET /api/green-islam/summary` | Pencatatan aksi lingkungan dengan anti-duplikat bukti & timestamp server |
| Admin Security & Governance | `GET /api/admin/security/dashboard`, `POST /api/admin/security/integrity-check`, `PATCH /api/admin/security/events/:id/status`, `GET /api/admin/security/incident-response`, `GET/POST /api/admin/approvals`, `POST /api/admin/approvals/:id/decision` | Security Dashboard (10 indikator), Continuous Integrity Monitoring, Dual Approval (Maker-Checker) & Incident Playbook (Admin/Auditor + MFA) |
| Smart Quran & Hadith | `GET /api/quran/surahs`, `GET /api/quran/surahs/:number`, `POST /api/quran/khatam-target`, `GET/POST/DELETE /api/quran/bookmarks`, `GET /api/hadith`, `GET/POST /api/hadith/bookmarks` | Mushaf Uthmani Kemenag RI, kalkulator khatam, hadis terverifikasi & bookmark |
| Smart Halal & Wakaf | `GET /api/halal/products`, `POST /api/halal/reports`, `GET /api/wakaf/projects`, `POST /api/wakaf/contributions`, `GET /api/wakaf/contributions/history` | Registri sertifikat halal resmi (anti klaim AI) & proyek wakaf nazhir BWI |
| Smart Masjid, Kalender & Volunteer | `GET /api/masjid`, `GET /api/masjid/:slug`, `GET /api/kalender-muslim/overview`, `GET /api/volunteer/events`, `POST /api/volunteer/events/:slug/register`, `GET /api/volunteer/my-registrations` | Direktori masjid, kalender Hijriah & pendaftaran relawan anti-duplikat |
| Smart Muslim Finance & Family | `GET /api/muslim-finance/education`, `POST /api/muslim-finance/simulate-goal`, `GET/POST /api/muslim-finance/goals`, `GET /api/family/guides`, `GET/POST/PATCH/DELETE /api/family/reminders` | Simulasi tabungan bebas riba, literasi akad syariah & agenda keluarga privat |
# siraj
