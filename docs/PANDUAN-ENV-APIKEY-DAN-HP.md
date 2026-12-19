# Panduan Lengkap API Key (.env), Tempat Mengambilnya, & Cara Menjalankan SIRAJ di HP

Dokumen ini merangkum seluruh variabel `.env` untuk **Backend NestJS** dan **Mobile React Native (Expo)**, lokasi resmi pengambilan setiap API key, serta panduan lengkap menjalankan aplikasi SIRAJ di **HP Android dan iOS**.

---

## Bagian 1: Daftar Variabel `.env` & Tempat Mengambil API Key

### A. Yang WAJIB Diisi Agar Aplikasi Langsung Jalan (Cukup 2 Langkah!)

| Variabel (`backend/.env`) | Fungsi | Tempat Mengambil / Cara Buat |
| :--- | :--- | :--- |
| `MONGODB_URI` | Koneksi database MongoDB Atlas | **MongoDB Atlas (Gratis M0 Sandbox):** Daftar/login di https://cloud.mongodb.com → **Create Cluster (M0 Free)** → **Database Access** (buat username & password) → **Network Access** (tambahkan IP Anda atau `0.0.0.0/0` untuk dev) → **Database → Connect → Drivers → Node.js** → salin connection string `mongodb+srv://...` |
| `JWT_ACCESS_SECRET`<br>`JWT_REFRESH_SECRET`<br>`AUDIT_HMAC_SECRET`<br>`PAYMENT_WEBHOOK_SECRET`<br>`DATA_ENCRYPTION_KEY` | Token sesi, rotasi refresh token, HMAC audit log, verifikasi webhook, dan enkripsi AES-256-GCM (jurnal & MFA) | **Tidak perlu daftar ke mana pun — buat acak sendiri!** Jalankan skrip bawaan di PowerShell:<br>`.\backend\scripts\generate-secrets.ps1`<br>Lalu salin hasil output ke `backend/.env`. |

---

### B. API Key Pihak Ketiga (OPSIONAL — Untuk Integrasi Layanan Nyata / Produksi)

Aplikasi **tetap berjalan penuh** tanpa key di bawah ini (Smart Tabayyun & Digital Akhlak memakai engine lokal aman, OTP tampil di log console dev, dan Sedekah/Wakaf bekerja di mode pending/webhook test). Isi bila ingin menyambungkan layanan eksternal nyata:

| Layanan | Variabel (`backend/.env`) | Tempat Resmi Mengambil API Key |
| :--- | :--- | :--- |
| **Google Gemini AI** *(Smart Tabayyun & Digital Akhlak)* | `AI_PROVIDER=gemini`<br>`GEMINI_API_KEY` | **Google AI Studio:** https://aistudio.google.com/apikey → klik **Create API key** (tersedia kuota gratis). |
| **OpenAI** *(Alternatif AI)* | `AI_PROVIDER=openai`<br>`OPENAI_API_KEY` | **OpenAI Platform:** https://platform.openai.com/api-keys → **Create new secret key**. |
| **Midtrans** *(Payment Gateway Indonesia — Smart Sedekah & Wakaf)* | `PAYMENT_GATEWAY=midtrans`<br>`MIDTRANS_IS_PRODUCTION=false`<br>`MIDTRANS_SERVER_KEY`<br>`MIDTRANS_CLIENT_KEY` | **Midtrans Dashboard:** https://dashboard.midtrans.com → pilih environment **Sandbox** → menu **Settings → Access Keys** → salin **Server Key** & **Client Key**. |
| **Xendit** *(Alternatif Payment Gateway)* | `PAYMENT_GATEWAY=xendit`<br>`XENDIT_SECRET_KEY`<br>`XENDIT_CALLBACK_TOKEN` | **Xendit Dashboard:** https://dashboard.xendit.co → mode **Test** → **Settings → Developers → API Keys** & **Webhooks (Verification Token)**. |
| **Cloudinary** *(Upload foto profil & bukti Green Islam)* | `CLOUDINARY_CLOUD_NAME`<br>`CLOUDINARY_API_KEY`<br>`CLOUDINARY_API_SECRET` | **Cloudinary Console (Gratis):** https://console.cloudinary.com → **Dashboard / Settings → API Keys**. |
| **Firebase Cloud Messaging (FCM)** *(Push notification salat & login baru)* | `FIREBASE_PROJECT_ID`<br>`FIREBASE_CLIENT_EMAIL`<br>`FIREBASE_PRIVATE_KEY` | **Firebase Console:** https://console.firebase.google.com → pilih proyek → **Project Settings (ikon gerigi) → Service Accounts → Generate new private key** (ambil dari file JSON yang terunduh). |
| **Email / SMTP OTP** *(Forgot Password & Verifikasi OTP)* | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | **Gmail App Password:** aktifkan 2-Step Verification lalu buka https://myaccount.google.com/apppasswords untuk membuat sandi 16 digit (atau gunakan **Resend** di https://resend.com/api-keys). |
| **Sentry** *(Monitoring error backend & mobile)* | `SENTRY_DSN` (backend) | **Sentry:** https://sentry.io → buat project **Node.js (NestJS)** → **Settings → Client Keys (DSN)**. |

> **Peringatan Keamanan (PRD §8.13 & §8.17):** Semua API key rahasia (`MONGODB_URI`, `GEMINI_API_KEY`, `MIDTRANS_SERVER_KEY`, `JWT_*`, `CLOUDINARY_API_SECRET`) **HANYA** ditaruh di `backend/.env` dan **TIDAK BOLEH** ditaruh di `mobile/.env`.

---

## Bagian 2: Cara Menjalankan SIRAJ di HP (Android & iOS)

Ada **2 cara**: cara cepat untuk pengembangan/demo (**Expo Go**), dan cara install mandiri permanen (**Build APK Android**).

### Cara 1 (Paling Cepat & Direkomendasikan): Menggunakan Aplikasi **Expo Go**

#### Langkah 1 — Install Expo Go di HP Anda
- **Android:** Buka Google Play Store → cari dan install **Expo Go**.
- **iOS (iPhone):** Buka App Store → cari dan install **Expo Go**.
- Pastikan **HP dan laptop/PC terhubung ke jaringan Wi-Fi yang sama** (bukan data seluler).

#### Langkah 2 — Siapkan `backend/.env` & Cek IP LAN Laptop
Buka PowerShell di folder `c:\APLIKASI TUGAS AGAMA`:
```powershell
Copy-Item backend\.env.example backend\.env
Copy-Item mobile\.env.example mobile\.env
.\backend\scripts\generate-secrets.ps1
```
1. Buka `backend\.env`, tempelkan 5 secret hasil skrip di atas, dan isi `MONGODB_URI` dari MongoDB Atlas.
2. Catat alamat **IP LAN** yang ditampilkan skrip (contoh: `192.168.1.15`).
3. Buka `mobile\.env` dan ubah `EXPO_PUBLIC_API_URL` memakai IP LAN laptop Anda (JANGAN pakai `localhost`, karena di HP `localhost` merujuk ke HP itu sendiri!):
   ```env
   EXPO_PUBLIC_API_URL=http://192.168.1.15:3000/api
   ```
4. *(Opsional jika HP gagal terhubung ke port 3000)* Izinkan port `3000` pada Windows Firewall (jalankan PowerShell sebagai Administrator):
   ```powershell
   New-NetFirewallRule -DisplayName "SIRAJ Backend Dev 3000" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow
   ```

#### Langkah 3 — Jalankan Backend NestJS (Terminal 1)
```powershell
cd "c:\APLIKASI TUGAS AGAMA\backend"
npm run start:dev
```
Tunggu hingga muncul log:
`SIRAJ Backend API listening on http://localhost:3000/api`
Coba uji di browser HP dengan membuka `http://<IP_LAN_ANDA>:3000/api/health` — jika muncul JSON `{"success":true,"service":"siraj-backend",...}`, artinya HP sudah tersambung ke backend!

#### Langkah 4 — Jalankan Expo Mobile & Scan QR di HP (Terminal 2)
```powershell
cd "c:\APLIKASI TUGAS AGAMA\mobile"
npx expo start
```
> **Tips jika Wi-Fi kampus/kantor memblokir koneksi antar-perangkat:** gunakan mode tunnel:
> ```powershell
> npx expo start --tunnel
> ```
> (Untuk backend agar bisa diakses dari luar jaringan Wi-Fi, Anda bisa memakai tunnel seperti Cloudflare Tunnel `cloudflared tunnel --url http://localhost:3000` atau `ngrok http 3000`, lalu masukkan URL `https://.../api` ke `EXPO_PUBLIC_API_URL` di `mobile/.env`).

- **Di Android:** Buka aplikasi **Expo Go** → tekan **Scan QR Code** → arahkan ke QR code di terminal laptop.
- **Di iPhone (iOS):** Buka aplikasi **Kamera** bawaan → arahkan ke QR code → ketuk notifikasi **Open in Expo Go**.

Aplikasi **SIRAJ** akan langsung terbuka di HP Anda lengkap dengan seluruh 19 modul!

---

### Cara 2: Langsung ke HP Android via USB Debugging (Tanpa Akun Expo / Tanpa Expo Go)

Di laptop Anda, **Android SDK**, **`adb`**, dan **Java (JBR Android Studio)** sudah terpasang, sehingga Anda bisa langsung meng-install dan menjalankan SIRAJ ke HP lewat kabel USB:

#### Langkah 1 — Aktifkan USB Debugging di HP Android
1. Buka **Pengaturan (Settings)** → **Tentang Ponsel (About Phone)**.
2. Ketuk **Nomor Bentukan (Build Number)** / **Versi MIUI / Versi OS** sebanyak **7 kali** sampai muncul tulisan *"Anda sekarang adalah pengembang"*.
3. Kembali ke **Pengaturan** → masuk ke **Opsi Pengembang (Developer Options)** (biasanya di dalam *Sistem* / *Pengaturan Tambahan*).
4. Aktifkan **USB Debugging (Debugging USB)**.
   - *(Khusus Xiaomi/Redmi/POCO)*: aktifkan juga **Install via USB** dan **USB Debugging (Security Settings)**.
   - *(Khusus OPPO/Realme/Vivo)*: aktifkan **Disable Permission Monitoring** bila diminta saat install.
5. Colokkan HP ke laptop dengan **kabel data USB** (pilih mode **Transfer File / MTP**, bukan *Charge Only*).
6. Saat muncul pop-up **"Izinkan debugging USB? / Allow USB debugging?"** di layar HP → centang *Selalu izinkan* lalu ketuk **Izinkan (Allow)**.

#### Langkah 2 — Pastikan `.env` Siap untuk USB
Karena kita memakai **`adb reverse`**, HP bisa mengakses backend laptop langsung lewat `localhost` via kabel USB (bahkan tanpa Wi-Fi sama!):
- Di `mobile/.env`:
  ```env
  EXPO_PUBLIC_API_URL=http://localhost:3000/api
  ```
- Pastikan **Backend NestJS** sudah berjalan di Terminal 1:
  ```powershell
  cd "c:\APLIKASI TUGAS AGAMA\backend"
  npm run start:dev
  ```

#### Langkah 3 — Jalankan Langsung ke HP (1 Perintah!)
Buka Terminal 2 (PowerShell) dan jalankan skrip otomatis yang sudah disiapkan (otomatis mengatur `ANDROID_HOME`, `JAVA_HOME`, mengecek `adb devices`, menjalankan `adb reverse tcp:3000` & `tcp:8081`, lalu build & install langsung ke HP):
```powershell
cd "c:\APLIKASI TUGAS AGAMA\mobile"
.\scripts\run-android-usb.ps1
```

*(Build pertama membutuhkan waktu sekitar 3–7 menit untuk mengunduh dependensi Gradle & kompilasi APK; setelah terpasang, aplikasi **SIRAJ** akan langsung terbuka di layar HP Anda dan ikonnya otomatis ada di HP!)*

Jika ingin build file `.apk` mandiri secara manual di laptop:
```powershell
cd "c:\APLIKASI TUGAS AGAMA\mobile"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
npx expo prebuild --platform android
cd android
.\gradlew assembleDebug
```
File `.apk` jadi di `mobile\android\app\build\outputs\apk\debug\app-debug.apk`.

### Cara 3: Coba Langsung di Browser HP / Laptop (Tanpa Install Apa Pun)
```powershell
cd "c:\APLIKASI TUGAS AGAMA\mobile"
npm run web
```
Lalu buka alamat `http://<IP_LAN_LAPTOP>:8081` di Chrome/Safari HP Anda.
