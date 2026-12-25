# Camera Stamp

Web app sederhana untuk mengambil foto baru atau memberi/mengubah stempel pada foto lama. Stempel berisi **lokasi** (di atas) dan **tanggal** (di bawah), keduanya bisa di-custom.

## Fitur

- **Kamera**: ambil foto dari kamera belakang/depan, bisa ganti kamera.
- **Foto lama**: pilih gambar dari galeri/file untuk diberi atau diubah stempelnya.
- **Tanggal**:
  - Pemilih kalender (`date picker`) dan tombol **Hari Ini**.
  - Format Indonesia, tanggal saja: `Jumat, 25 Desember 2026`.
  - Tetap bisa diedit manual.
- **Lokasi**:
  - Ketik bebas (nama tempat atau koordinat), atau tombol **Ambil Lokasi** untuk koordinat GPS saat ini.
  - **Riwayat lokasi** tersimpan otomatis di `localStorage` (maks. 20 item, tanpa duplikat) dan bisa dipilih ulang dari dropdown, serta tombol **Hapus Riwayat**.
- **Stempel**:
  - Font **Droid Sans Mono**, ukuran 45px pada lebar foto 1152px (skala proporsional), bobot ~500, warna putih, tanpa background dan tanpa bayangan.
  - Menempel di **bawah kanan** (opsi posisi lain tersedia).
  - Edit yang didukung: **hanya tambah/ubah stempel** (tanpa crop/rotate/filter).
- **Unduh hasil**: gambar baru (JPEG) dengan stempel permanen; foto asli tidak diubah.

## Cara menjalankan secara lokal (Termux)

Karena akses kamera dan lokasi membutuhkan konteks aman, jalankan lewat server lokal:

```bash
cd camera-stamp
python -m http.server 8080 --bind 127.0.0.1
```

Lalu buka di browser Android:

```
http://localhost:8080
```

Izinkan akses **kamera** dan/atau **lokasi** saat diminta browser.

## Deploy ke GitHub Pages

1. Buat repo baru di GitHub (mis. `camera-stamp`), pilih **Public** (wajib untuk GitHub Pages gratis).
2. Push isi folder ini ke branch `main`:

```bash
cd camera-stamp
git init -b main
git config user.name "Nama Kamu"
git config user.email "email@github.com"
git add index.html style.css app.js README.md
git commit -m "Initial camera stamp web app"
git remote add origin https://github.com/<username>/<repo>.git
git push -u origin main
```

> GitHub memerlukan **Personal Access Token** saat push (bukan password akun).

3. Di repo GitHub, buka **Settings → Pages → Build and deployment**:
   - Source: **Deploy from a branch**
   - Branch: **main**, folder: **/ (root)** → Save
4. Buka `https://<username>.github.io/<repo>/` setelah build selesai.

GitHub Pages otomatis menyediakan **HTTPS**, jadi kamera dan GPS tetap berfungsi tanpa perlu server di Termux.

## Pasang sebagai aplikasi (PWA)
Buka `https://hilmifirmansyah15-sys.github.io/camera-stamp/` di Chrome Android, lalu pilih **Menu (⋮) → Install app / Add to Home screen**. App akan tampil dengan ikon sendiri dan layar penuh tanpa address bar.

PWA ini memakai `manifest.json`, ikon `icon-192.png` / `icon-512.png`, dan `sw.js` (network-first: selalu mengambil versi terbaru saat online, tetap bisa dibuka saat offline). Pembaruan kode cukup dengan `git push`, tidak perlu instal ulang.

## Catatan

- Semua pemrosesan gambar dilakukan **di browser**; foto tidak diunggah ke server mana pun.
- Riwayat lokasi tersimpan di perangkat (`localStorage`) dan **terikat domain**: data dari `localhost:8080` tidak akan muncul di domain `username.github.io`.
- Font **Droid Sans Mono** dimuat dari Google Fonts, sehingga membutuhkan koneksi internet saat pertama kali membuka app (jika offline, browser memakai fallback `monospace`).
- Link GitHub Pages pada plan gratis bersifat publik.
# camera-stamp
