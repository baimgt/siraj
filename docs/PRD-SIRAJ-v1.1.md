# PRODUCT REQUIREMENT DOCUMENT (PRD)

# SIRAJ -- SMART ISLAMIC DIGITAL ECOSYSTEM

**Versi:** 1.1 -- Security, Data Integrity & Anti-Manipulation
**Tanggal:** 19 Desember 2026
**Platform:** Android dan iOS
**Frontend:** React Native + TypeScript
**Backend:** Node.js + NestJS + TypeScript
**Database:** MongoDB Atlas
**ODM:** Mongoose

---

## 1. Pendahuluan

### 1.1 Latar Belakang
SIRAJ (Smart Islamic Digital Ecosystem) merupakan aplikasi mobile yang mengintegrasikan berbagai layanan Islami dalam satu ekosistem digital. Aplikasi ini menggabungkan fikih, ekonomi Islam, pendidikan, ibadah, teknologi informasi, kecerdasan buatan, kegiatan sosial, dan kepedulian lingkungan.

Keamanan informasi, integritas data, transparansi aktivitas, dan perlindungan terhadap manipulasi menjadi bagian mendasar dari produk. Setiap data yang masuk, diproses, disimpan, atau diubah harus melalui validasi. Sistem dilengkapi pemantauan aktivitas, audit log, deteksi anomali, dan pemulihan data.

### 1.2 Prinsip Produk
- **Prevent:** Mencegah manipulasi sebelum data diproses atau disimpan.
- **Validate:** Memeriksa setiap permintaan dan perubahan data.
- **Detect:** Mendeteksi aktivitas tidak normal dan penyalahgunaan hak akses.
- **Audit:** Mencatat perubahan penting agar dapat ditelusuri.
- **Recover:** Memulihkan data apabila terjadi kerusakan atau insiden.

---

## 2. Target Pengguna dan Hak Akses (RBAC)
- **Guest:** Mengakses fitur umum tanpa akun.
- **Registered User:** Mengakses fitur personal setelah registrasi.
- **Admin:** Mengelola sistem sesuai hak akses (wajib MFA).
- **Content Reviewer:** Memeriksa materi keislaman sebelum dipublikasikan.
- **Partner Organization:** Lembaga atau organisasi mitra dengan akses terbatas.
- **Security Auditor:** Melakukan pemeriksaan keamanan sesuai kewenangan.

Prinsip: RBAC, pemeriksaan kepemilikan data (ownership), least privilege, dan deny by default.

---

## 3. Sepuluh Modul Utama (Core Modules)
1. **Smart Zakat** — Fikih zakat dan algoritma (backend calculation, versioned nisab & algorithm).
2. **Smart Faraidh** — Hukum waris Islam & komputasi matematis (awl/radd, snapshot & disclaimer).
3. **Smart Accounting** — Ekonomi Islam & ledger (immutable transactions, reversal/adjustment).
4. **Smart Ibadah** — Fikih ibadah, jadwal salat, kalender Hijriah, panduan & checklist ibadah.
5. **Smart Tabayyun** — Etika Islam & AI fact-checking (prompt injection mitigation, verifiable sources).
6. **Smart Digital Akhlak** — Akhlak & analisis bahasa (kesopanan, sentimen, saran kalimat santun).
7. **Smart Muhasabah** — Jurnal refleksi privat (terenkripsi, hanya pemilik yang dapat mengakses).
8. **Smart Sedekah** — Filantropi Islam & pembayaran terverifikasi (signed webhook, idempotency).
9. **Smart Moderation** — Moderasi beragama & gamifikasi backend-calculated.
10. **Green Islam** — Ekoteologi Islam & pelacakan aktivitas lingkungan.

## 4. Sembilan Modul Tambahan (Additional Modules)
1. Smart Quran
2. Smart Hadith
3. Smart Halal
4. Smart Wakaf
5. Smart Masjid
6. Smart Muslim Finance
7. Smart Kalender Muslim
8. Smart Volunteer
9. Smart Family

---

## 5. Struktur Navigasi
1. **Home** — Greeting, tanggal Hijriah/Masehi, jadwal salat, pencarian, shortcut, ringkasan aktivitas.
2. **Explore** — 6 kategori (Islamic Finance, Worship & Spirituality, Islamic Education, Digital Ethics, Social & Humanity, Environment).
3. **Activity** — Riwayat aktivitas pribadi dengan filter tanggal & kategori.
4. **Notification** — Notifikasi keamanan, transaksi, ibadah, dan pengingat (masking layar terkunci).
5. **Profile** — Profil, keamanan akun, sesi aktif, tema, ekspor data, dan penghapusan akun.

---

## 6. Roadmap Phase 1 -- Foundation (Implementasi Saat Ini)
- Setup React Native (Expo + TypeScript)
- Setup NestJS (TypeScript + REST API)
- Setup MongoDB Atlas + Mongoose Schema Validation
- Autentikasi (Argon2id, JWT, Refresh Token Rotation, MFA readiness) & RBAC (Deny by Default)
- Dashboard & Bottom Navigation (5 Tabs)
- Struktur 10 Modul Utama + 9 Modul Tambahan
- Audit Log dasar (Append-Only + HMAC-SHA256 Hash Chaining + Verifikasi Integritas)
- Validasi API & Anti-Manipulasi (NoSQL Sanitization, Rate Limiting, Correlation ID, Idempotency)
- Konfigurasi & Prosedur Backup / Disaster Recovery (RPO <= 15m, RTO <= 4h)
