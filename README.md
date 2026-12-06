# Ar FPS Shooterz — Online Internet Multiplayer

Game tactical 3D FPS berbasis **React + Three.js + TypeScript + Capacitor Android + Node.js Express WebSocket (`ws`)** oleh **ARDY LASRO GANDA SIHOMBING (ArdyProject)**.

---

## Fitur Utama

- **Online Internet Multiplayer (`wss://.../ws`)**: Bermain bersama lintas jaringan menggunakan Wi-Fi maupun Data Seluler melalui server terpusat.
- **Sistem Room & Kode Room**: Buat room, bagikan kode room (contoh `#A7K2`), pilih tim Alpha/Bravo (hingga 8v8), Ready check, pemilihan mode (`Deathmatch` & `Eliminasi`), dan pemilihan map (`Mansion`, `Burning Hall`, `Crackdown`).
- **Sinkronisasi Real-Time**: Pergerakan pemain, tembakan, deteksi hit/headshot, damage, kill feed, skor tim, dan respawn tersinkronisasi melalui WebSocket server.
- **Mode Full Offline (Solo / Bot)**: Tetap tersedia untuk latihan melawan AI Bot & uji custom `.GLB` / `.WAV` tanpa koneksi internet.
- **Mode LAN / Hotspot (Opsional)**: Tetap tersedia secara opsional di panel lipat pada layar awal tanpa mengganggu mode online.

---

## 1. Deploy Server ke Render (Web Service)

Project ini sudah dilengkapi file `render.yaml` dan konfigurasi port dinamis `process.env.PORT` pada `server.ts`.

### Opsi A — Menggunakan Blueprint (`render.yaml`)
1. Push repository ini ke GitHub Anda (`ArdyProject/Ar-FPS-Shooterz`).
2. Buka [Render Dashboard](https://dashboard.render.com/) → klik **New +** → **Blueprint**.
3. Pilih repository `ArdyProject/Ar-FPS-Shooterz`.
4. Render otomatis membaca `render.yaml` dan men-deploy service `ar-fps-shooterz`.
5. Setelah live, Anda akan mendapat URL HTTPS, misalnya:
   `https://ar-fps-shooterz.onrender.com`

### Opsi B — Setup Manual Web Service di Render
1. Buka **New +** → **Web Service** → hubungkan ke repository GitHub Anda.
2. Isi konfigurasi berikut:
   - **Runtime**: `Node`
   - **Build Command**: `npm install --legacy-peer-deps && npm run build`
   - **Start Command**: `npm start`
   - **Health Check Path**: `/api/health`
3. Tambahkan Environment Variable:
   - `NODE_ENV` = `production`
   *(Catatan: `PORT` otomatis disuntikkan oleh Render, jangan di-hardcode).*
4. Klik **Create Web Service**.

### Verifikasi Deployment Render
Buka URL berikut di browser:
- Health Check: `https://nama-service-anda.onrender.com/api/health`
  Harus mengembalikan JSON `{ "ok": true, "status": "healthy", ... }`.
- Web App: `https://nama-service-anda.onrender.com/`
- WebSocket Endpoint: `wss://nama-service-anda.onrender.com/ws`

---

## 2. Konfigurasi Environment Variable

Lihat `.env.example`:

| Variabel | Lokasi | Keterangan |
|---|---|---|
| `PORT` | Server (Render / Lokal) | Port HTTP & WebSocket. Render mengisi otomatis; lokal fallback ke `3000`. |
| `NODE_ENV` | Server | `development` untuk lokal (Vite middleware), `production` untuk Render. |
| `VITE_SERVER_URL` | Frontend / APK Build | Opsional. URL server online default (contoh: `https://ar-fps-shooterz.onrender.com`). Otomatis dikonversi ke `wss://.../ws`. |

---

## 3. Build Android APK via GitHub Actions

Workflow `.github/workflows/build-apk.yml` membangun debug APK Capacitor Android secara otomatis.

### Menyetel URL Server Online Default untuk APK (Tanpa Hardcode Credential)
1. Buka repository GitHub Anda → **Settings** → **Secrets and variables** → **Actions** → tab **Variables**.
2. Klik **New repository variable**:
   - **Name**: `ONLINE_SERVER_URL`
   - **Value**: `https://nama-service-anda.onrender.com` *(ganti dengan URL Render Anda)*
3. Jalankan workflow **Build Android APK** (otomatis saat `push` ke `main`/`master`, atau manual via tab **Actions** → **Run workflow**).
4. Anda juga dapat mengisi input `online_server_url` saat menjalankan **Run workflow** secara manual.
5. Setelah workflow selesai, download artifact **`ar-fps-shooterz-apk`** (`app-debug.apk`).

> **Catatan**: Meskipun `ONLINE_SERVER_URL` belum diisi saat build APK, pemain tetap bisa membuka tombol **Server Online / Ubah URL Server** di dalam aplikasi Android dan mengetikkan URL Render secara langsung (tersimpan di perangkat).

### Build APK Secara Lokal (Opsional)
```bash
npm install --legacy-peer-deps
VITE_SERVER_URL=https://nama-service-anda.onrender.com npm run build
npm install --legacy-peer-deps @capacitor/core@^6.2.0 @capacitor/cli@^6.2.0 @capacitor/android@^6.2.0
npx cap add android   # jika folder android belum ada
npx cap sync android
cd android && ./gradlew assembleDebug
```
Output APK berada di `android/app/build/outputs/apk/debug/app-debug.apk`.

---

## 4. Pengembangan & Pengujian Lokal

### Menjalankan Server Secara Lokal
```bash
npm install --legacy-peer-deps
npm run dev
```
Server berjalan di `http://localhost:3000` dengan endpoint WebSocket `ws://localhost:3000/ws`.

### Menjalankan Tes Multiplayer Otomatis
Pastikan server berjalan atau jalankan skrip pengujian integrasi yang memverifikasi:
- `/api/health`
- Koneksi WebSocket `/ws`
- Pembuatan room (`create_room`) & bergabung dengan kode room (`join_room`)
- Sinkronisasi 2 pemain (`player_move`, `player_fire`, `player_damaged`)
- Perilaku disconnect & reconnect

```bash
npm run test:multiplayer
```