# Panduan Lengkap Deploy Backend SIRAJ ke Render + Resend OTP + Login Google + Gemini AI

Panduan ini menjelaskan langkah demi langkah dari nol sampai **backend SIRAJ online di Render**, **kode OTP terkirim lewat Resend**, **Login Google aktif**, **SIRAJ AI aktif**, dan **HP Android menjalankan APK `release` mandiri (tanpa `npx expo start` & tanpa laptop)**.

---

## Bagian 1 — Siapkan Semua API Key (Semuanya Punya Paket Gratis)

### 1. MongoDB Atlas (Database) — *Sudah Anda punya di `backend/.env`*
Pastikan **IP Render diizinkan** masuk ke cluster Atlas Anda:
1. Buka https://cloud.mongodb.com → pilih proyek/cluster Anda.
2. Di menu kiri klik **Network Access** → **+ ADD IP ADDRESS**.
3. Klik **ALLOW ACCESS FROM ANYWHERE** (`0.0.0.0/0`) → **Confirm**.
   *(Wajib, karena IP server Render Free bersifat dinamis.)*

---

### 2. Resend API Key (Untuk Kode OTP Email)
1. Buka https://resend.com → daftar/login gratis (kuota 3.000 email/bulan).
2. Di menu kiri klik **API Keys** (https://resend.com/api-keys) → **Create API Key**.
3. Isi nama: `SIRAJ-Render`, Permission: **Sending access** → klik **Add**.
4. **Salin API Key** (awalan `re_...`, contoh: `re_AbCdEf123456...`) — simpan untuk Langkah 3.
5. Untuk pengirim (`RESEND_FROM_EMAIL`):
   - **Cara tercepat (gratis, tanpa beli domain):** isi:
     ```text
     SIRAJ <onboarding@resend.dev>
     ```
     > **Penting (aturan sandbox Resend):** alamat `onboarding@resend.dev` hanya bisa mengirim OTP ke **email yang Anda pakai saat daftar akun Resend**. Jika ingin kirim OTP ke email semua orang, tambahkan domain pribadi di menu **Domains** Resend, lalu ubah menjadi `SIRAJ <noreply@domainanda.com>`.

---

### 3. Google Cloud OAuth Client ID & Secret (Untuk Login Google)
1. Buka **Google Cloud Console**: https://console.cloud.google.com/apis/credentials.
2. Klik dropdown proyek di kiri atas → **New Project** → beri nama `SIRAJ` → **Create** → pilih proyek `SIRAJ`.
3. Di menu kiri pilih **APIs & Services → OAuth consent screen** (atau **Google Auth Platform → Overview**):
   - Klik **Get Started** / pilih User Type: **External**.
   - **App name:** `SIRAJ`
   - **User support email:** email Google Anda.
   - **Developer contact email:** email Google Anda.
   - Klik **Save / Create**.
   - Di menu **Audience / Test users** → jika status masih *Testing*, klik **+ Add Users** dan tambahkan email Gmail Anda yang dipakai login di HP *(atau klik **Publish App** agar semua akun Gmail bisa login)*.
4. Buka menu **Clients / Credentials** → klik **+ Create Credentials → OAuth client ID**:
   - **Application type:** pilih **`Web application`** *(bukan Android! Karena proses tukar token dilakukan aman di backend Render agar Client Secret tidak pernah bocor di APK).*
   - **Name:** `SIRAJ Render Backend`
   - **Authorized redirect URIs:** klik **+ ADD URI**, masukkan URL Render Anda *(bisa ditambahkan/diedit lagi setelah service Render dibuat di Bagian 2)*:
     ```text
     https://<nama-service-anda>.onrender.com/api/auth/google/callback
     ```
     Contoh jika nama service Render Anda `siraj-backend`:
     ```text
     https://siraj-backend.onrender.com/api/auth/google/callback
     ```
5. Klik **Create**, lalu **salin**:
   - **`Client ID`** (`xxxx.apps.googleusercontent.com`) → untuk `GOOGLE_CLIENT_ID`
   - **`Client Secret`** (`GOCSPX-xxxx`) → untuk `GOOGLE_CLIENT_SECRET`

---

### 4. Google Gemini API Key *(Opsional — Agar SIRAJ AI Menjawab Bebas dengan Gemini)*
1. Buka https://aistudio.google.com/apikey → login akun Google.
2. Klik **Create API key** → salin kuncinya (`AIzaSy...`) → untuk `GEMINI_API_KEY`.
   *(Jika belum diisi pun, SIRAJ AI tetap berfungsi menggunakan Smart Islamic Engine lokal.)*

---

## Bagian 2 — Push Kode ke GitHub & Deploy Backend ke Render

### A. Push Proyek ke GitHub (Git Bash)
> **Keamanan:** File `backend/.env` dan `mobile/.env` sudah otomatis diabaikan oleh `.gitignore`, dan `backend/.env.example` sudah dibersihkan dari password asli sehingga aman untuk di-push ke GitHub.

```bash
cd /c/APLIKASIAGAMA
git status
git add .
git commit -m "SIRAJ v1.1: UI safe-area, 114 Surah Quran, SIRAJ AI, Resend OTP, Google OAuth & Render config"
git push
```
*(Jika belum punya repo GitHub: buat repo baru di https://github.com/new lalu jalankan `git remote add origin https://github.com/<username>/<repo>.git` dan `git push -u origin master`.)*

---

### B. Buat Web Service di Render.com
1. Daftar/login di https://dashboard.render.com (gunakan akun GitHub Anda).
2. Klik tombol **+ New** di kanan atas → pilih **Web Service**.
   *(Alternatif otomatis: pilih **Blueprint**, pilih repo GitHub Anda — Render otomatis membaca file `render.yaml` di root proyek!)*
3. Pilih repositori GitHub proyek SIRAJ Anda → klik **Connect**.
4. Isi pengaturan berikut:
   - **Name:** `siraj-backend` *(URL Anda nanti menjadi `https://siraj-backend.onrender.com`)*
   - **Region:** `Singapore (Southeast Asia)` *(tercepat untuk Indonesia)*
   - **Branch:** `master` *(atau `main` sesuai branch repo Anda)*
   - **Root Directory:** `backend` *(WAJIB diisi `backend`!)*
   - **Language / Runtime:** `Docker` *(Render otomatis memakai `backend/Dockerfile`)*
   - **Instance Type:** `Free`
   - **Health Check Path:** `/api/health`
5. Gulir ke bagian **Environment Variables** → klik **Add Environment Variable** satu per satu dan isi sesuai tabel di bawah:

| Key | Value (Isi dengan Nilai Anda) |
|---|---|
| `NODE_ENV` | `production` |
| `API_PREFIX` | `api` |
| `PUBLIC_BASE_URL` | `https://siraj-backend.onrender.com` *(sesuaikan URL service Render Anda)* |
| `MONGODB_URI` | Salin persis dari baris 23 file `backend/.env` Anda |
| `JWT_ACCESS_SECRET` | Salin dari baris 30 file `backend/.env` Anda |
| `JWT_REFRESH_SECRET` | Salin dari baris 32 file `backend/.env` Anda |
| `AUDIT_HMAC_SECRET` | Salin dari baris 36 file `backend/.env` Anda |
| `PAYMENT_WEBHOOK_SECRET` | Salin dari baris 39 file `backend/.env` Anda |
| `DATA_ENCRYPTION_KEY` | Salin dari baris 42 file `backend/.env` Anda (64 karakter hex) |
| `RESEND_API_KEY` | `re_xxxxxxxxxxxxx` *(dari Resend)* |
| `RESEND_FROM_EMAIL` | `SIRAJ <onboarding@resend.dev>` |
| `GOOGLE_CLIENT_ID` | `xxxx.apps.googleusercontent.com` *(dari Google Cloud)* |
| `GOOGLE_CLIENT_SECRET` | `GOCSPX-xxxxxxxxxxxx` *(dari Google Cloud)* |
| `GOOGLE_MOBILE_REDIRECT` | `siraj://auth/google-callback` |
| `GEMINI_API_KEY` | *(Opsional)* `AIzaSyxxxxxxxxx` *(dari Google AI Studio)* |
| `GEMINI_MODEL` | `gemini-2.5-flash` |
| `CORS_ORIGINS` | `http://localhost:8081,http://localhost:19006` |

6. Klik **Deploy Web Service** dan tunggu 2–4 menit sampai status berubah menjadi **`Live`** (hijau).
7. Salin URL publik Render di kiri atas dashboard (mis. `https://siraj-backend.onrender.com`), lalu:
   - Pastikan URL tersebut sama persis dengan `PUBLIC_BASE_URL` di Render Variables.
   - Pastikan di **Google Cloud Console → Credentials → OAuth Client → Authorized redirect URIs** terisi persis:
     ```text
     https://siraj-backend.onrender.com/api/auth/google/callback
     ```
8. **Tes langsung di browser laptop/HP:**
   - Buka `https://<nama-service-anda>.onrender.com/api/health` → harus muncul `{"status":"ok",...}`
   - Buka `https://<nama-service-anda>.onrender.com/api/auth/providers` → pastikan tampil:
     ```json
     {"success":true,"data":{"emailPassword":true,"emailOtpResend":true,"googleOAuth":true}}
     ```

> **Catatan Render Paket Free:** Server gratis Render otomatis tidur (*sleep*) jika tidak diakses selama 15 menit. Saat pertama kali dibuka lagi, butuh ±30–45 detik untuk bangun. Aplikasi SIRAJ sudah saya atur timeout-nya menjadi **45 detik** agar tetap aman saat *cold start*!

---

## Bagian 3 — Hubungkan HP ke Render & Build APK Mandiri (`release`)

1. Buka file `C:\APLIKASIAGAMA\mobile\.env`, ganti isinya menjadi URL Render Anda:
   ```env
   EXPO_PUBLIC_API_URL=https://<nama-service-anda>.onrender.com/api
   ```
   *(Jangan lupa akhiran `/api`, dan pakai `https://`, tanpa garis miring `/` di paling akhir!)*

2. Colok HP via USB sekali ini saja, lalu jalankan di **Git Bash** untuk menanam **APK Release Mandiri** ke HP:
   ```bash
   export ANDROID_HOME="/c/Users/ASUS ID/AppData/Local/Android/Sdk"
   export ANDROID_SDK_ROOT="$ANDROID_HOME"
   export JAVA_HOME="/c/Program Files/Android/Android Studio/jbr"
   export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

   cd /c/APLIKASIAGAMA/mobile/android
   ./gradlew installRelease --console=plain && adb shell monkey -p id.siraj.ecosystem -c android.intent.category.LAUNCHER 1
   ```

3. **Selesai!** Sekarang cabut kabel USB:
   - **Tidak perlu `npx expo start`** lagi selamanya!
   - **Tidak perlu menyalakan backend di laptop** lagi!
   - Login Google, Kode OTP Resend, Al-Qur’an 114 Surah, SIRAJ AI, Zakat, Faraidh, dan semua 19 modul langsung online lewat Render!
   - File APK siap bagi/kumpul tugas ada di: `C:\APLIKASIAGAMA\mobile\android\app\build\outputs\apk\release\app-release.apk`.
