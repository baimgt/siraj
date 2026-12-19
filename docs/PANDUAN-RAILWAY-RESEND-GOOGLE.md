# Panduan Deploy Backend ke Railway + Resend OTP + Login Google (SIRAJ)

Dengan setup ini, **backend jalan 24 jam online di Railway**, **OTP dikirim otomatis via Resend**, **Login Google berfungsi langsung di HP Android**, dan **APK `release` di HP berjalan 100% mandiri tanpa `npx expo start` dan tanpa menyalakan laptop**.

---

## Langkah 1 — Siapkan API Key (Gratis)

### A. Resend API Key (untuk Kode OTP Email)
1. Daftar / login di https://resend.com (gratis 3.000 email/bulan).
2. Buka **API Keys** (https://resend.com/api-keys) → **Create API Key** → salin kuncinya (`re_xxxxxxxxx`).
3. Untuk pengirim email:
   - **Testing / tugas (tanpa beli domain):** gunakan `RESEND_FROM_EMAIL=SIRAJ <onboarding@resend.dev>` *(catatan Resend: mode sandbox `onboarding@resend.dev` hanya bisa mengirim ke alamat email akun Resend Anda sendiri)*.
   - **Kirim ke semua email user:** verifikasi domain Anda di menu **Domains** Resend, lalu isi misalnya `RESEND_FROM_EMAIL=SIRAJ <noreply@domainanda.com>`.

### B. Google OAuth Client ID & Secret (untuk Login Google)
1. Buka **Google Cloud Console** → https://console.cloud.google.com/apis/credentials.
2. Buat proyek baru (mis. `SIRAJ Ecosystem`), lalu buka **OAuth consent screen** → pilih **External** → isi App Name `SIRAJ` & email Anda → Save.
3. Kembali ke **Credentials** → **+ Create Credentials** → **OAuth client ID**.
4. Pilih Application type: **Web application** (Nama: `SIRAJ Railway Auth`).
5. Pada bagian **Authorized redirect URIs**, tambahkan URL Railway Anda *(lengkapi setelah Langkah 2 jika belum punya domainnya)*:
   ```text
   https://<domain-railway-anda>.up.railway.app/api/auth/google/callback
   ```
6. Klik **Create**, lalu salin **`Client ID`** dan **`Client Secret`**.

### C. Gemini API Key *(Opsional — agar SIRAJ AI memakai Google Gemini Live)*
- Ambil gratis di https://aistudio.google.com/apikey → salin `GEMINI_API_KEY`.

---

## Langkah 2 — Deploy Backend SIRAJ ke Railway

1. Push repo proyek Anda ke **GitHub** (pastikan file `.env` tidak ikut ter-push — sudah otomatis dicegah oleh `.gitignore`).
2. Login ke https://railway.com → **New Project** → **Deploy from GitHub Repo** → pilih repo SIRAJ.
3. Buka tab **Settings** pada service tersebut:
   - **Root Directory:** isi `backend` *(penting! karena `Dockerfile` dan `railway.json` ada di dalam folder `backend/`)*.
   - **Networking → Public Networking → Generate Domain** → salin domain Anda, mis. `https://siraj-backend-production.up.railway.app`.
4. Buka tab **Variables** → masukkan variabel berikut:

| Variable | Contoh / Nilai |
|---|---|
| `NODE_ENV` | `production` |
| `API_PREFIX` | `api` |
| `PUBLIC_BASE_URL` | `https://<domain-railway-anda>.up.railway.app` |
| `MONGODB_URI` | URI MongoDB Atlas Anda (`mongodb+srv://...`) |
| `JWT_ACCESS_SECRET` | Salin dari `backend/.env` Anda (min 32 char acak) |
| `JWT_REFRESH_SECRET` | Salin dari `backend/.env` Anda (min 32 char acak, beda dari access) |
| `AUDIT_HMAC_SECRET` | Salin dari `backend/.env` Anda (min 32 char acak, beda dari JWT) |
| `PAYMENT_WEBHOOK_SECRET` | Salin dari `backend/.env` Anda (min 32 char acak) |
| `DATA_ENCRYPTION_KEY` | Salin dari `backend/.env` Anda (tepat 64 hex char) |
| `RESEND_API_KEY` | `re_xxxxxxxxxxxxx` |
| `RESEND_FROM_EMAIL` | `SIRAJ <onboarding@resend.dev>` |
| `GOOGLE_CLIENT_ID` | `xxxx.apps.googleusercontent.com` |
| `GOOGLE_CLIENT_SECRET` | `GOCSPX-xxxxxxxxxxxx` |
| `GOOGLE_MOBILE_REDIRECT` | `siraj://auth/google-callback` |
| `GEMINI_API_KEY` | *(Opsional)* `AIzaSy...` |

5. **Di MongoDB Atlas → Network Access:** tambahkan `0.0.0.0/0` (*Allow Access from Anywhere*) agar server Railway bisa terhubung ke cluster Atlas Anda.
6. Kembali ke **Google Cloud Console → Credentials → OAuth Client** dan pastikan **Authorized redirect URI** sudah persis:
   ```text
   https://<domain-railway-anda>.up.railway.app/api/auth/google/callback
   ```
7. Cek health server Anda di browser:
   ```text
   https://<domain-railway-anda>.up.railway.app/api/health
   https://<domain-railway-anda>.up.railway.app/api/auth/providers
   ```
   Pastikan `emailOtpResend: true` dan `googleOAuth: true`!

---

## Langkah 3 — Arahkan Mobile ke Railway & Build APK Mandiri (`release`)

1. Buka file `C:\APLIKASIAGAMA\mobile\.env`, ganti URL lokal menjadi URL Railway Anda:
   ```env
   EXPO_PUBLIC_API_URL=https://<domain-railway-anda>.up.railway.app/api
   ```
2. Jalankan perintah ini sekali di **Git Bash** (HP tercolok USB) untuk membangun & meng-install **APK Release Mandiri**:
   ```bash
   export ANDROID_HOME="/c/Users/ASUS ID/AppData/Local/Android/Sdk"
   export ANDROID_SDK_ROOT="$ANDROID_HOME"
   export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
   export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

   cd /c/APLIKASIAGAMA/mobile/android
   ./gradlew installRelease --console=plain && adb shell monkey -p id.siraj.ecosystem -c android.intent.category.LAUNCHER 1
   ```
3. **Selesai!** Cabut kabel USB — aplikasi **SIRAJ** di HP kini 100% mandiri:
   - Tidak perlu `npx expo start`
   - Tidak perlu menjalankan backend di laptop
   - Login Google, Kode OTP Resend, Al-Qur’an 114 Surah, SIRAJ AI, dan semua 19 modul langsung aktif 24 jam lewat Railway!
