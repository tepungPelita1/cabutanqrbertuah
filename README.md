# 🌸 Cabutan QR Bertuah — Majlis Setempayan Kasih

Cabutan bertuah live untuk **Hari Keluarga Hj Selamat Legasi 2026**.
80 QR code disusun jadi kelopak bunga 3D yang berpusing. Bila admin tekan **CABUT**, bunga kuncup, berpusing laju, mekar semula, dan satu kelopak QR terbang keluar sebagai pemenang. Semua skrin penonton nampak animasi yang sama secara serentak.

### 🔴 Live: **https://qrbertuah.ajamlab.my**

| | Link |
|---|---|
| 🌐 **Public / penonton** | https://qrbertuah.ajamlab.my |
| 👑 **Admin** | `https://qrbertuah.ajamlab.my/?admin` |

---

## ✨ Ciri-ciri
- **Bunga 3D berpusing**: 80 kelopak, setiap kelopak satu QR (NO-1 hingga NO-80).
- **Live untuk semua**: admin tekan CABUT, dan semua telefon dan skrin penonton nampak animasi yang sama pada masa yang sama.
- **Penonton nampak QR sahaja**: nombor tak dipaparkan. Pemenang scan QR dengan kamera telefon untuk tahu nombor mereka.
- **Admin sahaja boleh cabut**: dilindungi kunci rahsia (Cloudflare secret) dan disemak di server.
- **🏆 QR Menang**: senarai semua QR yang dah menang. Klik untuk paparkan semula.
- **Bunyi**: dram dan desir masa berpusing, dan satu "ting" bila QR keluar. Semuanya dijana dengan Web Audio, tiada fail audio.
- **Masuk lambat pun tak apa**: penonton yang buka atau refresh terus nampak keadaan semasa.
- **Sambung semula sendiri** kalau internet terputus sekejap.
- **Mod backup tanpa server**: `?local=1`.

## 🛠️ Tech stack
| Bahagian | Teknologi |
|---|---|
| Animasi 3D | [Three.js](https://threejs.org) r170 (WebGL) |
| Latar & ilustrasi | Canvas 2D (dilukis dengan kod) |
| Bunyi | Web Audio API (synth) |
| Frontend | HTML + CSS + JavaScript biasa (tiada framework, tiada build step) |
| Backend | [Cloudflare Workers](https://developers.cloudflare.com/workers/) |
| State & live sync | [Durable Objects](https://developers.cloudflare.com/durable-objects/) (SQLite) + WebSocket Hibernation API |
| Hosting | Workers Static Assets + custom domain |
| Rawak | `crypto.getRandomValues` + rejection sampling |
| Font | Anton, Alfa Slab One, Poppins (self-hosted via Fontsource) |
| Tool | Wrangler 4 |

## ⚙️ How it works

```
 Admin (laptop)                Cloudflare Worker + Durable Object              Penonton (telefon)
 ─────────────                 ──────────────────────────────────              ──────────────────
 tekan CABUT ── WebSocket ──▶  1. sahkan kunci admin
                               2. pilih nombor rawak (rahsia)
                               3. tetapkan masa mula = sekarang + 0.9s
                               4. hantar "draw {startAt}" ke SEMUA ───────────▶ bunga mula berpusing
                                                                                 pada saat yang sama
                               5. 5 saat kemudian (alarm):
                                  simpan pemenang, hantar "reveal {QR}" ───────▶ kelopak QR terbang keluar
                                                                                 → scan untuk tengok nombor
```

1. **Satu bilik, semua skrin.** Semua browser sambung ke satu Durable Object melalui WebSocket. Durable Object simpan senarai pemenang dan fasa semasa (`idle`, `drawing` atau `showing`).
2. **Jam diselaraskan.** Setiap browser ping server beberapa kali dan kira beza jam (`offset = masa server − (masa hantar + RTT/2)`). Jadi `startAt` yang sama bermaksud saat yang sama di semua skrin.
3. **Nombor dirahsiakan sampai detik akhir.** Server pilih pemenang awal, tapi hanya hantar QR pemenang bila animasi sampai ke saat ke-5. Tiada siapa boleh intai dari network.
4. **Adil.** Nombor dipilih dengan RNG kriptografi dan *rejection sampling*, supaya setiap QR yang belum menang ada peluang sama rata dan tiada bias modulo:
   ```js
   const limit = 2**32 - (2**32 % n);
   do { crypto.getRandomValues(a); } while (a[0] >= limit);
   return a[0] % n;
   ```
5. **Admin.** `?admin=KUNCI` disimpan dalam `localStorage` dan terus dibuang dari address bar. Server bandingkan kunci dengan `timingSafeEqual`. Selain admin, semua arahan (cabut, tutup, reset) ditolak.
6. **Smooth.** Timeline animasi ikut masa sebenar, bukan bilangan frame. Bunyi dijadualkan pada jam audio. Resolusi turun sendiri kalau FPS jatuh bawah 45, dan telefon guna confetti dan latar yang lebih ringan. Tambah `?perf=1` untuk tengok FPS.

## 📁 Struktur
```
web/
  index.html        # app penuh: scene 3D, UI, audio, klien live
  qr-data.js        # matriks 80 QR (21×21)
  vendor/           # three.module.min.js + font (self-hosted)
src/worker.js       # Worker + Durable Object "Room" (state, rawak, WebSocket)
wrangler.jsonc      # config Cloudflare (assets, DO, custom domain)
scripts/vendor.mjs  # salin Three.js & font dari node_modules ke web/vendor
DEPLOY.md           # panduan deploy penuh
```

## 🚀 Jalankan sendiri
```bash
npm install
npx wrangler dev                       # http://localhost:8787  (kunci admin dari .dev.vars)
npx wrangler secret put ADMIN_KEY      # tetapkan kunci admin production
npm run deploy
```
Panduan penuh ada dalam [DEPLOY.md](DEPLOY.md).

---
Dibuat untuk Majlis Setempayan Kasih · Hj Selamat Legasi 2026 💗
