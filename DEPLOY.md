# QR Bertuah — Cara hosting di Cloudflare (ajamlab.my)

## Ringkas
| Siapa | Link | Boleh buat apa |
|---|---|---|
| **Admin (kau)** | `https://qrbertuah.ajamlab.my/?admin=KUNCI_RAHSIA` (buka **sekali** je) | CABUT, Cabut Lagi, Tutup, Tunjuk Nombor, Reset |
| **Penonton (family)** | `https://qrbertuah.ajamlab.my` | Tengok live: bunga berpusing + QR menang. Tiada butang. Nombor tak dipaparkan — scan QR untuk tahu. |

- Server (Cloudflare Durable Object) yang pilih nombor rawak (crypto + rejection sampling), dan nombor hanya dihantar bila kad dipaparkan.
- Semua skrin mula animasi pada masa yang sama (jam diselaraskan dengan server).
- Penonton yang buka lambat / refresh akan terus nampak keadaan semasa.
- Kalau internet putus sekejap, skrin sambung semula sendiri (≤ 4 saat).

---

## 1. Persediaan (sekali sahaja)
Domain `ajamlab.my` mesti dah ada dalam akaun Cloudflare kau (nameserver Cloudflare, status **Active**).

Dalam folder projek (`Hari Keluarga Qr`):

```powershell
npm install
```

```powershell
npx wrangler login
```

## 2. Tetapkan kunci admin (rahsia)
Jana kunci rawak:

```powershell
-join ((48..57)+(65..90)+(97..122) | Get-Random -Count 24 | % {[char]$_})
```

Simpan kunci itu (contoh dalam password manager), kemudian:

```powershell
npx wrangler secret put ADMIN_KEY
```

Tampal kunci bila diminta. (Nak tukar kunci nanti? Jalankan arahan yang sama sekali lagi — kunci lama terus tak boleh guna.)

## 3. Deploy

```powershell
npm run deploy
```

Wrangler akan sambungkan Worker ke subdomain `https://qrbertuah.ajamlab.my` (custom domain). Root `ajamlab.my` bebas untuk website lain.
Nak tukar alamat? Ubah `"pattern"` dalam `wrangler.jsonc` dan deploy semula.

## 4. Masuk sebagai admin
Pada laptop/skrin besar yang kau guna malam tu, buka:

```
https://qrbertuah.ajamlab.my/?admin=KUNCI_RAHSIA
```

- Kunci disimpan dalam browser itu dan **terus dibuang dari address bar** — selamat untuk projektor/screen share.
- Badge **👑 ADMIN** akan keluar di atas. Kalau keluar mesej "Kunci admin salah", semak kunci.
- Selepas itu cukup buka `https://qrbertuah.ajamlab.my` dalam browser yang sama — masih admin.
- **Jangan kongsi link yang ada `?admin=`.** Kongsi `https://qrbertuah.ajamlab.my` sahaja.

## 5. Butang admin
| Butang | Fungsi |
|---|---|
| **CABUT!** / `Space` | Mula cabutan (semua skrin) |
| **CABUT LAGI** | Tutup kad semasa + terus cabut seterusnya |
| **TUTUP** / `Esc` | Tutup kad di semua skrin |
| **TUNJUK NOMBOR** | Papar nombor di skrin admin sahaja |
| **↺** | Reset semua (2 kali pengesahan) |

## 6. Sebelum majlis bermula (checklist)
1. Buka link admin, buat 1–2 cabutan test (semak bunyi + skrin).
2. Tekan **↺ Reset** supaya baki kembali 80 sebelum majlis bermula.
3. Buka `https://qrbertuah.ajamlab.my` di telefon untuk pastikan penonton nampak `LIVE`.
4. Penonton telefon: tekan **🔊 KETIK UNTUK BUNYI** sekali (browser telefon perlukan sentuhan untuk bunyi).

## 7. Backup kalau internet tak ada
Buka `https://qrbertuah.ajamlab.my/?local=1`. Kalau internet langsung tiada, jalankan `npx wrangler dev` di laptop dan buka `http://localhost:8787/?local=1` (semua fail — Three.js, font — dah ada dalam projek, tak perlu internet).
Mod LOKAL: cabutan berjalan dalam laptop sahaja (disimpan dalam browser), tiada live untuk penonton.

## 8. Uji secara lokal
```powershell
npx wrangler dev
```
- Admin: `http://localhost:8787/?admin=<ADMIN_KEY dalam .dev.vars>`
- Penonton: `http://127.0.0.1:8787` (origin lain supaya tak kongsi kunci admin dalam browser yang sama)

## 9. Undian Video Terbaik (`/undian`)
Worker yang sama, deploy yang sama (`npm run deploy`). Durable Object baru `Vote` (migration `v2`) simpan undi.

| Siapa | Link |
|---|---|
| **Penonton (telefon)** | `https://qrbertuah.ajamlab.my/undian` (atau imbas QR di skrin) |
| **Skrin besar** | `https://qrbertuah.ajamlab.my/undian/live` |

- **Masuk admin:** buka skrin live, tekan kekunci **A**, taip kunci (sama macam cabutan), tekan **Masuk**. Kunci disimpan dalam `sessionStorage` sahaja: tutup tab atau Chrome = kena masuk semula. `?admin=` dalam link tidak digunakan lagi.
- Penonton tak nampak langsung butang admin. ⚙ hanya muncul selepas server sahkan kunci.

- Undian **mula TUTUP**. Selepas masuk admin, tekan ikon ⚙ kecil di bucu kanan bawah skrin live → **Buka undian**.
- ⚙ juga ada **Sembunyi keputusan** (podium dan bar jadi "?", susunan tak bocor), **Kosongkan undi** (perlu taip `RESET`) dan **Log keluar**.
- Satu telefon satu undi: cookie HttpOnly bertandatangan + ID rawak, dan telefon yang sama dalam browser lain (IP + saiz skrin + zon masa sama) ditolak. Had 50 undi/minit dan 100 undi sepanjang majlis bagi setiap IP. Rekod undi (IP, masa): `GET /undian/api/log` dengan header `x-admin-key`.
- Thumbnail: `web/undian/thumbs/1-3.jpg` (dalam `FAMILIES` tulis `/undian/thumbs/N.jpg`: mesti mula dengan `/` atau `https://`, kalau tidak server tak hantar) (screenshot dari video). Kod QR: `web/undian/qr.svg`.
- **Tambah keluarga:** tambah satu baris dalam `FAMILIES` di `src/vote.js` (nama, thumbnail, durasi), letak screenshot dalam `web/undian/thumbs/`, kemudian `npm run deploy`. Page undi dan papan kedudukan ikut sendiri (sesuai sampai ±10 keluarga). Jangan ubah susunan selepas undian bermula.
- Skrin live = papan kedudukan: setiap keluarga satu baris sama saiz, naik turun ikut undi; yang mendahului (atau seri) jadi merah dengan trofi.
- Sebelum majlis: buka, undi test dari 1 telefon, kemudian **Kosongkan undi** dan **Tutup undian**.

## Kos
Workers + Durable Objects (SQLite) masuk dalam **Workers Free plan** — cukup untuk ratusan penonton satu malam.
