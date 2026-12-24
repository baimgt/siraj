# SIRAJ — Master Prompt & Panduan Pindah Project ke PC Baru

Dokumen ini berisi **ringkasan penuh proyek, master prompt siap copy-paste untuk AI di PC baru, arsitektur, riwayat perbaikan penting, jebakan teknis yang wajib dihindari, serta panduan migrasi step-by-step** agar Anda bisa langsung lanjut mengembangkan **SIRAJ (Smart Islamic Digital Ecosystem)** di PC baru tanpa kehilangan konteks apa pun.

> **PERINGATAN KEAMANAN:** File ini sengaja **tidak** memuat nilai rahasia (API Key, password MongoDB, JWT secret) agar aman di-push ke GitHub. Saat pindah ke PC baru, salin file `backend/.env` dan `mobile/.env` secara manual (via flashdisk/private note) atau ambil ulang dari dashboard **Render**.

---

## 1. Master Prompt Siap Copy-Paste ke AI di PC Baru

Salin seluruh teks di dalam blok berikut dan tempel di chat baru pada PC Anda:

```markdown
Saya sedang melanjutkan pengembangan proyek **SIRAJ — Smart Islamic Digital Ecosystem (PRD v1.1 — Security, Data Integrity & Anti-Manipulation)** setelah pindah ke PC baru.

### 1. Ringkasan Proyek & Tech Stack
- **Root Proyek:** `C:\APLIKASIAGAMA` (WAJIB path pendek & TANPA SPASI karena build Android CMake/NDK gagal jika ada spasi atau melebihi batas 260 karakter Windows).
- **Backend (`backend/`):** NestJS 12 + TypeScript + Mongoose 9 + MongoDB Atlas, deploy produksi di **Render** (`render.yaml`, Docker).
  - **Live API URL:** `https://siraj-backend-d4jl.onrender.com/api`
  - **Email OTP:** Resend API (menggunakan domain kustom dari IDCloudHost).
  - **OAuth:** Google OAuth 2.0 dengan mobile deep link `siraj://auth/google-callback`.
  - **AI Engine:** Gemini API (mendukung Vertex AI Express Mode prefix `AQ.` maupun Google AI Studio prefix `AIza...`) + fallback lokal aman.
- **Mobile (`mobile/`):** React Native 0.88 + Expo SDK 58 (Prebuilt Native Android `mobile/android/`) — dikonfigurasi **100% standalone APK** (tidak perlu Expo Go / Metro server menyala di laptop).
  - **Package ID Android:** `id.siraj.ecosystem`
  - **State & Data:** Zustand (`authStore`, `themeStore`, `locationStore`), TanStack Query v5, `expo-secure-store`, React Navigation (Native Stack + 5 Bottom Tabs).

### 2. Fitur Utama yang Sudah Terbangun & Aktif
1. **Keamanan & Integritas PRD v1.1:**
   - Argon2id password hashing, JWT Access (15m) + Refresh Token Rotation (7d) dengan Reuse Detection, Account Lockout, TOTP MFA (terenkripsi AES-256-GCM), Manajemen Sesi Aktif.
   - Immutable Audit Log (append-only + HMAC-SHA256 Hash Chaining + endpoint verifikasi `/api/audit/verify`).
   - Deny-by-default RBAC (`JwtAuthGuard`, `RolesGuard`, `assertOwnership`), NoSQL sanitization di HTTP boundary, Idempotency-Key, Correlation-ID, Rate Limiting, dan Dual Approval / Continuous Integrity Monitoring.
2. **Alur Auth Lengkap:**
   - **Registrasi 2 Langkah + Resend OTP 6 Digit:** Data pendaftar (`pendingName`, `pendingPasswordHash`) hanya ditahan di `otp_records` (TTL 10 menit). Dokumen `User` & `Profile` di MongoDB **TIDAK dibuat sebelum OTP diverifikasi** (`POST /api/auth/verify-otp`).
   - **Login Password / Login OTP Email / Reset Password OTP / Login Google OAuth 2.0**.
   - **Hapus Akun (UU PDP):** Mendukung konfirmasi kata sandi (mengembalikan `400 BadRequest` jika salah, bukan `401`) dan konfirmasi ketik `HAPUS` untuk akun khusus Google, melalui `DELETE /api/users/account` & `POST /api/users/account/delete`.
   - UI Auth sudah dilengkapi toggle mata password, `KeyboardAvoidingView behavior="padding"` + auto-scroll, kotak OTP 6 digit visual, dan custom modal `SirajFeedbackModal` (bukan `Alert.alert` bawaan).
3. **19 Modul Ekosistem Islami + SIRAJ AI:**
   - **10 Modul Utama:** Smart Zakat, Smart Faraidh, Smart Accounting (ledger immutable + reversal), Smart Ibadah, Smart Tabayyun AI, Smart Digital Akhlak, Smart Muhasabah (jurnal terenkripsi AES-256-GCM), Smart Sedekah (webhook HMAC-SHA256), Smart Moderation, Green Islam.
   - **9 Modul Tambahan:** Smart Quran (114 Surah / 30 Juz), Smart Hadith, Smart Halal, Smart Wakaf, Smart Masjid, Smart Muslim Finance, Smart Kalender Muslim, Smart Volunteer, Smart Family.
   - **SIRAJ AI Assistant (`SirajAi` / `POST /api/ai/chat`):** Mode Tanya Islami, Ringkasan/Tafsir Al-Qur'an, Tabayyun Cek Hoaks, dan Digital Akhlak.
4. **Al-Qur'an 114 Surah Anti-Loading & Deteksi Lokasi Otomatis:**
   - `mobile/src/data/quranSurahs114.ts`: Surah offline populer langsung tampil instan (0ms); surah lainnya balapan paralel ke 4 sumber (`eQuran.id`, `jsDelivr CDN`, `AlQuran.cloud`, dan proxy backend Render) dengan hard `Promise.race` timeout 7 detik + `retry: 0`.
   - `mobile/src/services/locationPrayerService.ts` + `locationStore.ts` + `LocationPickerModal.tsx`: Deteksi otomatis lokasi pengguna (balapan `ipwho.is`, `get.geojs.io`, `ipapi.co` + fallback WIB/WITA/WIT), jadwal salat resmi **Kemenag RI (20°/18°)** real-time via Aladhan `method=20`, dan pemilih 29 kota besar Indonesia di `HomeScreen` & `SmartIbadahScreen`.
5. **Branding, UI/UX & Build Android Mandiri:**
   - Tema Emerald Green, Dark Green & Soft Gold (Light & Dark Mode) dengan Safe Area Android Edge-to-Edge (`react-native-safe-area-context`).
   - Logo aplikasi SIRAJ baru (bintang Rub el Hizb hijau zamrud + berlian emas tengah + tulisan SIRAJ) dipasang melalui `mobile/scripts/apply-siraj-logo.ps1`, `SirajLogo.tsx`, serta Splash Screen Android 12+ (`values-v31/styles.xml`, `siraj_splash_layer.xml`).
   - APK 100% mandiri tanpa Metro (`debuggableVariants = []` di `mobile/android/app/build.gradle` + `useDevSupport = false` di `MainApplication.kt`).

### 3. Aturan & Jebakan Teknis Kritis (JANGAN DILANGGAR!)
1. **JANGAN aktifkan `sanitizeFilter: true` global di Mongoose 9 (`backend/src/app.module.ts`)** — di Mongoose 9, opsi ini membungkus operator server-side `{ expiresAt: { $gt: new Date() } }` menjadi `$eq` dan memicu `CastError` HTTP 500 pada OTP serta error "Sesi tidak valid". Sanitasi NoSQL dilakukan oleh `NoSqlSanitizeMiddleware`.
2. **JANGAN ubah konfigurasi build Android berikut:**
   - `compileSdkVersion = 37` di `mobile/android/build.gradle` (wajib untuk Expo SDK 58).
   - `expo.android.cmakeObjectPathMax=220` di `mobile/android/gradle.properties` dan `buildStagingDirectory new File(rootDir.parentFile.parentFile, ".c")` di `mobile/android/app/build.gradle` (mencegah error 260-char Ninja CMake di Windows).
   - `debuggableVariants = []` di `mobile/android/app/build.gradle` dan `useDevSupport = false` di `MainApplication.kt` (agar build Android Studio ▶ dan `installRelease` tidak pernah memunculkan error `Unable to load script`).
3. **JANGAN tampilkan nama env var (`GEMINI_API_KEY`, `RESEND_API_KEY`, `.env`, dll.) ke teks UI atau pesan error end-user.**
4. **Pertahankan auto-deteksi prefix `AQ.` (Vertex AI Express) & `AIza` (AI Studio)** di `backend/src/modules/ai/ai.service.ts`.
5. **Pertahankan helper `getQueryParam`** di `mobile/src/navigation/RootNavigator.tsx` (karena `URLSearchParams.get()` tidak didukung bawaan React Native).
6. **Gunakan `SafeAreaView` / `useSafeAreaInsets` dari `'react-native-safe-area-context'`**, bukan dari `'react-native'`.
7. **Preferensi komunikasi:** Jawab dalam **Bahasa Indonesia** secara ringkas dan praktis; berikan perintah terminal dalam format **Git Bash (MINGW64)** bila diminta perintah CLI.

Tolong pelajari struktur workspace ini terlebih dahulu jika diperlukan, lalu beri tahu saya bahwa Anda siap melanjutkan tugas berikutnya.
```

---

## 2. Daftar File Kunci dalam Proyek

### Backend (`backend/`)
| File | Fungsi |
| :--- | :--- |
| `render.yaml` & `backend/Dockerfile` | Blueprint deployment produksi Docker di Render (region Singapore, healthcheck `/api/health`) |
| `backend/src/app.module.ts` | Konfigurasi root NestJS, Mongoose 9 (tanpa global `sanitizeFilter`), Throttler, Guards & Interceptors global |
| `backend/src/config/configuration.ts` & `env.validation.ts` | Validasi ketat env vars (`MONGODB_URI`, JWT, HMAC, AES-256-GCM 64-hex, Resend, Google OAuth, Gemini) |
| `backend/src/modules/auth/auth.service.ts` | Registrasi pending-OTP, Verifikasi OTP Resend, Login Password/OTP, Google OAuth 2.0, MFA TOTP, Refresh Rotation |
| `backend/src/modules/auth/resend-mail.service.ts` | Integrasi pengiriman email HTML OTP via Resend API |
| `backend/src/modules/auth/schemas/otp-record.schema.ts` & `oauth-state.schema.ts` | Penyimpanan sementara pendaftaran pending OTP (TTL 10 menit) & state anti-CSRF OAuth |
| `backend/src/modules/users/users.service.ts` & `users.controller.ts` | Profil, keamanan akun, ekspor data, dan hapus/anonimisasi akun (`DELETE /api/users/account` & `POST /api/users/account/delete`) |
| `backend/src/modules/ai/ai.service.ts` | SIRAJ AI (`POST /api/ai/chat`), Tabayyun, Digital Akhlak — auto-deteksi Gemini `AQ.` (Vertex Express) & `AIza` (AI Studio) |
| `backend/src/modules/quran-hadith/quran-hadith.service.ts` | Proxy Al-Qur'an 114 Surah paralel (`eQuran.id` + `jsDelivr CDN`) + bookmark & kalkulator khatam |
| `backend/src/modules/audit/audit.service.ts` | Audit log immutable berantai HMAC-SHA256 (dengan retry otomatis jika bentrok sequence `11000`) |

### Mobile (`mobile/`)
| File | Fungsi |
| :--- | :--- |
| `mobile/app.json` | Metadata Expo/Android (`id.siraj.ecosystem`, deep link scheme `siraj`, icon & splash `#F7F8F5`) |
| `mobile/src/config/env.ts` | Konfigurasi `API_URL` (default fallback langsung ke `https://siraj-backend-d4jl.onrender.com/api`) |
| `mobile/android/build.gradle` | `compileSdkVersion = 37`, target/min SDK & repositori |
| `mobile/android/gradle.properties` | `reactNativeArchitectures=arm64-v8a`, `expo.android.cmakeObjectPathMax=220`, memory JVM |
| `mobile/android/app/build.gradle` | `debuggableVariants = []` (bundle JS selalu masuk APK) & `buildStagingDirectory` pendek `.c` |
| `mobile/android/app/src/main/java/id/siraj/ecosystem/MainApplication.kt` | `useDevSupport = false` (selalu load `assets://index.android.bundle`, tanpa Metro) |
| `mobile/scripts/apply-siraj-logo.ps1` | Script otomatis pembuat semua ukuran ikon launcher (`mipmap-*`), splash (`drawable-*`), dan `mobile/assets/*` |
| `mobile/src/components/SirajLogo.tsx` & `SirajFeedbackModal.tsx` | Komponen logo resmi SIRAJ & modal notifikasi kustom Emerald-Gold |
| `mobile/src/data/quranSurahs114.ts` & `screens/additional/SmartQuranScreen.tsx` | Al-Qur'an 114 Surah instan (offline + balapan 4 sumber paralel 7 detik + font control + tanya AI) |
| `mobile/src/services/locationPrayerService.ts`, `store/locationStore.ts`, `components/LocationPickerModal.tsx` | Deteksi lokasi otomatis + jadwal salat resmi Kemenag RI + pemilih 29 kota Indonesia |
| `mobile/src/components/PrayerTimesCard.tsx`, `screens/home/HomeScreen.tsx`, `screens/modules/SmartIbadahScreen.tsx` | Integrasi tampilan jadwal salat lokasi otomatis di Beranda & Smart Ibadah |
| `mobile/src/screens/modules/SmartAiAssistantScreen.tsx` & `services/localSirajAi.ts` | Layar chat SIRAJ AI + fallback offline aman tanpa bocoran pesan developer |
| `mobile/src/screens/auth/WelcomeScreen.tsx`, `LoginScreen.tsx`, `RegisterScreen.tsx` | Alur masuk, daftar 2 langkah + 6 kotak OTP, Google OAuth, password eye toggle & anti ketutup keyboard |

---

## 3. Checklist Lengkap Pindah dari Laptop Lama ke PC Baru

### Langkah A — Di Laptop Lama (Sebelum Pindah)
1. **Jalankan script logo dulu** (kalau belum sempat dijalankan, supaya gambar logo tersimpan di `mobile/assets/` dan `mobile/android/app/src/main/res/` dan ikut ter-push ke GitHub!):
   ```bash
   powershell.exe -ExecutionPolicy Bypass -File "C:/APLIKASIAGAMA/mobile/scripts/apply-siraj-logo.ps1"
   ```
2. **Commit & push semua perubahan terakhir ke GitHub:**
   ```bash
   cd /c/APLIKASIAGAMA
   git status
   git add .
   git commit -m "chore: standalone apk fix, new SIRAJ logo, auto-location prayer times, and PC handoff doc"
   git push
   ```
3. **Salin manual file rahasia yang tidak di-push ke Git** (simpan ke flashdisk / private vault):
   - `C:\APLIKASIAGAMA\backend\.env`
   - `C:\APLIKASIAGAMA\mobile\.env`
   - (Opsional) Salinan gambar mentah logo SIRAJ Anda jika ingin menyimpannya terpisah.

---

### Langkah B — Persiapan Software di PC Baru
Install aplikasi berikut di PC baru:
1. **Git for Windows** (sudah termasuk **Git Bash / MINGW64**).
2. **Node.js 22 LTS** (`node -v` → pastikan v20/v22+).
3. **Android Studio** (termasuk JDK bawaan di `C:\Program Files\Android\Android Studio\jbr`), lalu buka **SDK Manager** dan pastikan terpasang:
   - **Android SDK Platform 37** (`compileSdk 37`)
   - **Android SDK Build-Tools** terbaru
   - **Android SDK Platform-Tools** (`adb`)
   - **NDK (Side by side)** & **CMake**

---

### Langkah C — Clone & Jalankan Project di PC Baru
1. **Clone repository ke folder pendek TANPA SPASI** (penting untuk Windows CMake/NDK!):
   ```bash
   cd /c
   git clone <URL_REPO_GITHUB_ANDA> APLIKASIAGAMA
   cd /c/APLIKASIAGAMA
   ```
2. **Tempel kembali file `.env`:**
   - Masukkan `backend/.env` ke `C:\APLIKASIAGAMA\backend\.env`
   - Masukkan `mobile/.env` ke `C:\APLIKASIAGAMA\mobile\.env` (isinya cukup: `EXPO_PUBLIC_API_URL=https://siraj-backend-d4jl.onrender.com/api`)
3. **Install dependencies Backend & Mobile:**
   ```bash
   cd /c/APLIKASIAGAMA/backend && npm install
   cd /c/APLIKASIAGAMA/mobile && npm install
   ```
4. **Build & Install APK Mandiri ke HP Android (via USB Debugging):**
   - **Cara 1 (Android Studio):** Buka folder `C:\APLIKASIAGAMA\mobile\android` di Android Studio → tunggu Gradle Sync selesai → colok HP → klik tombol **Run ▶**.
   - **Cara 2 (Git Bash):**
     *(Sesuaikan `<NAMA_USER_PC>` dengan username Windows PC baru Anda)*
     ```bash
     export ANDROID_HOME="/c/Users/<NAMA_USER_PC>/AppData/Local/Android/Sdk"
     export ANDROID_SDK_ROOT="$ANDROID_HOME"
     export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
     export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

     cd /c/APLIKASIAGAMA/mobile/android
     ./gradlew installRelease -PreactNativeArchitectures=arm64-v8a
     adb shell monkey -p id.siraj.ecosystem -c android.intent.category.LAUNCHER 1
     ```
5. *(Opsional)* Jika ingin menjalankan backend secara lokal di PC baru:
   ```bash
   cd /c/APLIKASIAGAMA/backend
   npm run start:dev
   ```

---

## 4. Daftar Environment Variables di Render Dashboard (Produksi)

Pastikan variabel berikut tetap terisi di **Render → Service `siraj-backend` → Environment**:

| Key | Keterangan |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `API_PREFIX` | `api` |
| `PUBLIC_BASE_URL` | `https://siraj-backend-d4jl.onrender.com` |
| `MONGODB_URI` | Connection string MongoDB Atlas (`mongodb+srv://...`) |
| `JWT_ACCESS_SECRET` | Random string aman (min 32 karakter) |
| `JWT_REFRESH_SECRET` | Random string aman berbeda (min 32 karakter) |
| `AUDIT_HMAC_SECRET` | Random string aman berbeda (min 32 karakter) |
| `PAYMENT_WEBHOOK_SECRET` | Random string aman berbeda (min 32 karakter) |
| `DATA_ENCRYPTION_KEY` | Tepat **64 karakter hex** (32 byte) untuk AES-256-GCM |
| `RESEND_API_KEY` | API key dari [resend.com](https://resend.com/api-keys) |
| `RESEND_FROM_EMAIL` | Alamat pengirim domain terverifikasi IDCloudHost, mis. `SIRAJ <noreply@domainanda.com>` |
| `GOOGLE_CLIENT_ID` | OAuth 2.0 Web Client ID dari Google Cloud Console |
| `GOOGLE_CLIENT_SECRET` | OAuth 2.0 Client Secret dari Google Cloud Console |
| `GOOGLE_MOBILE_REDIRECT` | `siraj://auth/google-callback` |
| `GEMINI_API_KEY` | Gemini API Key (mendukung `AQ.` Vertex Express maupun `AIza` AI Studio) |
| `GEMINI_MODEL` | `gemini-2.5-flash` |

> **Catatan Google Cloud Console:** Pastikan Authorized Redirect URI tetap berisi `https://siraj-backend-d4jl.onrender.com/api/auth/google/callback`.  
> **Catatan DNS IDCloudHost untuk Resend:** Pastikan record `resend._domainkey` (DKIM TXT), `send` (MX & SPF TXT), dan `_dmarc` (TXT) berstatus **Verified** di Resend agar OTP bisa dikirim ke semua alamat email user.

---

## 5. Ringkasan Kronologis Fitur & Bug yang Pernah Diselesaikan

1. **Implementasi PRD v1.1 (Phase 1–5):** 19 modul lengkap + keamanan backend/mobile + audit log berantai HMAC-SHA256 + pengujian keamanan.
2. **Perbaikan Build Android di Windows:** Mengatasi spasi folder (pindah ke `C:\APLIKASIAGAMA`), error `compileSdk 36 → 37`, dan error batas path 260 karakter Ninja CMake.
3. **Upgrade UI/UX & Safe Area:** Jarak atas/bawah Edge-to-Edge rapi, kartu jadwal salat modern, shortcut berwarna, Al-Qur'an 114 Surah lengkap, dan fitur chat **SIRAJ AI**.
4. **Deployment Render + Resend OTP + Google OAuth:** Migrasi backend ke Render (`render.yaml`), kirim OTP via Resend + domain IDCloudHost, serta login Google OAuth deep link.
5. **Perbaikan Auth & Keamanan Pendaftaran:**
   - Menambahkan tombol mata password, mencegah input ketutup keyboard, dan mengganti pop-up bawaan dengan `SirajFeedbackModal`.
   - Memperbaiki bug akun langsung terbuat sebelum OTP diisi (sekarang akun baru dibuat di MongoDB setelah OTP 6 digit valid).
   - Memperbaiki bug Mongoose 9 `sanitizeFilter: true` yang memicu HTTP 500 saat kirim OTP dan "Sesi tidak valid" saat hapus akun.
   - Memperbaiki hapus akun (HTTP `400` untuk password salah + konfirmasi `HAPUS` untuk akun Google).
6. **Perbaikan Gemini AI:** Auto-deteksi key Vertex AI Express (`AQ.`) dan AI Studio (`AIza`) serta menghapus semua pesan hint developer (`GEMINI_API_KEY`) dari tampilan user.
7. **Perbaikan Al-Qur'an Loading Terus & Deteksi Lokasi Otomatis:**
   - Al-Qur'an sekarang buka instan untuk surah offline dan balapan paralel 4 sumber (maks 7 detik) untuk seluruh 114 surah.
   - Lokasi pengguna terdeteksi otomatis saat membuka aplikasi dengan jadwal salat resmi Kemenag RI + pemilih 29 kota Indonesia.
8. **Logo Baru SIRAJ & APK 100% Mandiri Tanpa Metro:**
   - Script otomatis generator ikon & splash screen Android dari gambar logo baru SIRAJ.
   - `debuggableVariants = []` + `useDevSupport = false` agar build dari Android Studio ▶ maupun Gradle `installRelease` langsung membungkus `index.android.bundle` ke dalam APK dan tidak pernah menampilkan `Unable to load script` lagi.
