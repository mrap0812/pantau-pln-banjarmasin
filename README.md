# Pantau PLN Banjarmasin

Situs statis pantauan warga atas pemadaman bergilir PLN UP3 Banjarmasin, yaitu ULP Lambung Mangkurat (data sejak 2 Nov 2026) dan ULP Ahmad Yani (data sejak 15 Nov 2026).

Saat ini, situs memiliki fitur berupa cek wilayah (+ tautan berbagi `?kel=KODE`), peta kelurahan/desa + ruas jalan, statistik siang/malam, tren harian, indeks ketimpangan (Gini) per ULP, berita otomatis, arsip poster, dan template laporan SP4N-LAPOR. Perbandingan antar-ULP memakai periode yang sama (mulai tanggal data terakhir yang tersedia di semua ULP), bisa diubah di filter.

## Cuaca dan lingkungan

Buka Peta dan pilih Rincian cuaca. Tautan lama `#cuaca` membuka panel yang sama. Jalankan `python alat/lingkungan.py` untuk menghasilkan `data/lingkungan.json`. GitHub Actions menjalankannya bersama siklus berita. Browser memakai satu salinan bersama, tanpa mengirim alamat pengguna ke penyedia prakiraan. Waktu cek dan unduh sukses disimpan terpisah per sumber. Jika permintaan gagal, salinan lama dipertahankan dan diberi tanda.

| Sumber | Jeda minimum antarpercobaan | Arti data |
|---|---:|---|
| Open-Meteo Forecast | 30 menit | Model per jam. Peluang dan volume hujan memakai akhir interval |
| CAMS melalui Open-Meteo | 60 menit | Model polusi regional, US AQI, PM2.5, PM10 dan CO |
| PetaBencana | 10 menit | Laporan banjir, api dan asap dalam 24 jam |
| NASA FIRMS VIIRS dan MODIS | 30 menit | Anomali panas 24 jam, dapat terlambat atau tertutup awan |

Interval aktual mengikuti antrean Actions, publikasi Pages dan ketersediaan sumber. Untuk perluasan, tambahkan titik di LOKASI, pecah permintaan per wilayah dan sesuaikan pusat serta radius kejadian yang kini tetap di Banjarmasin Tengah. Evaluasi prakiraan terhadap observasi lokal sebelum mengklaim akurasi. Gunakan Brier score dan diagram kalibrasi untuk hujan, serta galat absolut rata-rata untuk suhu dan kelembapan, dipisahkan menurut lokasi dan jarak waktu prakiraan.

## Peta kejadian

Tab Peta menampilkan linimasa dan penanda yang saling terhubung. Setiap jadwal diwakili satu catatan per kelompok. Beberapa pengamatan dapat merujuk kejadian yang sama. Pemutaran menampilkan catatan secara kumulatif sampai batas waktu pilihan. Arsip lingkungan bergulir tujuh hari sejak pengumpulan dimulai. Posko dan hidran tersedia di pengaturan lapisan.

Pilih jalan OpenStreetMap, citra arsip Esri atau citra harian NASA GIBS (NOAA-21, NOAA-20 atau Aqua) dalam UTC. Citra beresolusi regional dan bisa tertutup awan. Waktu citra, prakiraan, dan linimasa terpisah. Pin dapat dibuat di tengah peta, lewat klik kanan atau pencarian lintang dan bujur. Pengukuran mengikuti garis antartitik. Rute jalan dibuka di Google Maps.

## Peta terpadu

Tab Peta memakai data yang sama dengan Cuaca. Lapisan prakiraan menampilkan nilai di titik acuan tanpa interpolasi antarjalan. Jam prakiraan dapat dipakai untuk memilih waktu PLN bila tanggal tersedia. Catatan warga dan satelit tetap memakai jendela 24 jam.

Peta publik [e-Damkar Kota Banjarmasin](https://e-damkar.banjarmasinkota.go.id/) memasok lokasi posko dan hidran. Hanya nama posko dan koordinat dalam radius yang diterbitkan. Nomor kontak tidak disalin. Lapisan fasilitas bersifat opsional dan dikelompokkan saat peta diperkecil. Pembacaan ulang ditargetkan setiap enam jam, atau minimal 15 menit setelah kegagalan. Ketersediaan petugas, kondisi hidran dan insiden aktif tidak dapat disimpulkan dari lokasi fasilitas.

## Isi folder

| Berkas | Fungsi |
|---|---|
| `index.html`, `assets/style.css` | Halaman dengan enam tab (Beranda, Cek wilayah, Peta, Statistik, Lapor, Lainnya); tab dipilih lewat hash, mis. `#peta` |
| `assets/vendor/` | Leaflet 1.9.4 (BSD-2) dan font Archivo (OFL) disimpan sendiri, tanpa CDN |
| `assets/js/` | Modul JS tanpa build. `main.js`, `inti.js`, `navigasi.js`, `beranda.js`, `cari.js` dimuat di awal; `peta.js` (+ Leaflet dan GeoJSON), `statistik.js`, `lapor.js`, `lainnya.js` (+ berita), `gim-modul.js` (+ `assets/gim.js`), dan `warga.js` baru dimuat saat tabnya dibuka |
| `config.json` | Judul, tautan Instagram/saluran WA PLN, tautan lapor.go.id |
| `data/jadwal.json` | Jadwal terverifikasi |
| `data/kelompok.json` | Kelompok wilayah + nama jalan OSM + titik penanda |
| `data/geo/*.geojson` | Batas kelurahan (BIG 2026) dan ruas jalan terdampak (OpenStreetMap) |
| `alat/bangun_geo.py` | Membangun ulang `data/geo/` setelah `kelompok.json` berubah |
| `alat/ambil_berita.py`, `.github/workflows/` | Pengambil berita RSS + jadwal otomatis |
| `n8n/` | Tiga workflow n8n (poster/WA, berita harian, penerbitan manual) + `antrean-awal.csv` |

## Berita otomatis

**Pemantauan otomatis.** Workflow `berita.yml` meminta satu siklus tiap lima menit. GitHub dapat menunda atau melewatkan eksekusi. Waktu terbit di media, akses penerbit, antrean pemeriksaan dan publikasi Pages juga memengaruhi jeda. Tab aktif memeriksa perubahan jadwal tiap dua menit dan memperbarui tampilan langsung tanpa memuat ulang formulir.

- Google News juga mencari Pondok Metro, Kayutangi dan Hasan Basri. Daftar penerbit di menu Berita mengikuti PORTAL di alat/sumber_berita.py. Sistem mencoba RSS ANTARA Kalsel dan RRI, indeks Tribun, beranda Radar Banjarmasin serta RSS, beranda dan pencarian tujuh portal lain. Tautan perantara Google News hanya untuk daftar berita. Akses tiap sumber dapat berubah.
- Maksimal 150 berita. Parameter pelacakan dibuang. Artikel berbeda tentang kejadian yang sama tetap bisa muncul sebagai sumber. Jam statistik dihitung per kelompok dan interval WITA. Dua sumber untuk sesi identik menambah bukti, termasuk bila tengah malam ditulis 24:00 atau 00:00. Irisan waktu pada kelompok yang sama masuk antrean. Sesi bersebelahan tetap terpisah.
- Per siklus, maksimal 25 kandidat termasuk hingga enam pemeriksaan ulang bergilir dalam 72 jam sejak pertama dibaca, termasuk URL yang sudah turun dari beranda. Jika penerbit mendukung ETag atau Last-Modified, respons HTTP 304 menghemat unduhan artikel yang sama. Sidik isi dan kamus wilayah menghindari penguraian berulang setelah unduhan. Revisi terlambat atau artikel yang tidak pernah masuk indeks dapat terlewat.
- Status internal `terverifikasi` pada hasil otomatis berarti lolos aturan pengurai untuk ditampilkan. Ini tidak membuktikan konfirmasi langsung PLN atau kondisi listrik aktual. Periksa sumber sebelum mengandalkan jadwal. Media tambahan memerlukan label tanggal atau satu tanggal naratif dengan kecocokan wilayah lebih ketat (minimal tiga nama, 60% daftar dan dua nama unik dalam kamus).
- Periksa `data/perlu_tinjau.json` untuk benturan, koreksi, pembatalan dan format tak dikenal. Koreksi tidak otomatis mencabut entri lama. Cocokkan pengumuman, perbaiki jadwal dan waktu pembaruan, lalu hapus blok selesai. Untuk memproses ulang artikel yang ditahan, hapus catatan URL di `data/berita_diproses.json` setelah memeriksa alasan penahanan. Artikel dengan penanda pembatalan tetap ditahan.
- Jalankan `python -m unittest discover -s tests` dan `python alat/jadwal_dari_berita.py --kering`. Workflow `uji-berita.yml` mencoba jaringan serta memvalidasi hasil tanpa menerbitkan. Periksa log per penerbit. Pemicu Apps Script opsional di `alat/pemicu-actions.gs` tetap tersedia sebagai cadangan.

### Sinkronisasi dan pemulihan

- Panel **Pantauan sumber** menampilkan jam pemeriksaan, kendala RSS, hasil baca per penerbit, tanggal tanpa sesi per ULP dalam sepuluh hari terakhir, serta selisih waktu dan kelompok. Tanggal kosong belum tentu berarti ada pengumuman yang terlewat. Label berita membedakan kecocokan tanggal dari kecocokan rincian. Tautan Google News bisa tetap belum tertaut walaupun media lain sudah meliput sesi yang sama.
- Jika artikel luput dari indeks, tambahkan URL langsung penerbit terdaftar ke `data/sumber_tambahan.json`. Periksa `data/perlu_tinjau.json` sebelum memperbaiki data. Jangan menyimpulkan jadwal dari judul saja. Setelah koreksi, hapus blok yang selesai dan perbarui waktu data jadwal.
- Workflow mengambil ulang main dan mengulang proses maksimal empat kali saat push ditolak. Tidak ada force push. Validasi menghentikan publikasi jika dua sesi aktif bertumpang tindih untuk kelompok yang sama.
- `data/sinkron.json` menyimpan sidik SHA-256 jadwal, kelompok dan berita. Tanpa perubahan lain, penanda pemeriksaan diperbarui paling sering sekali per jam. Jika menjalankan proses secara lokal, jalankan `python alat/rekonsiliasi.py --siklus` setelah pengambilan dan validasi. Untuk perubahan manual tanpa penarikan, jalankan tanpa opsi tersebut.
- Setelah publikasi, Actions memeriksa berkas yang disajikan Pages dan mencoba meminta build jika masih berbeda. Bila gagal, lihat langkah verifikasi dan jalankan ulang workflow setelah mengatasi penyebabnya. Waktu pemeriksaan sumber di situs tidak menjamin deployment terakhir berhasil.
- Filter yang sama berlaku untuk ringkasan, kartu, peta, statistik, laporan, arsip dan CSV. Daftar berita serta pantauan sumber tetap mencakup semua ULP. Pengingat pribadi tetap mengikuti wilayah tersimpan. Perangkat dengan Web Crypto memeriksa hash sebelum mengganti data. Bila versi bercampur, aplikasi mempertahankan paket terakhir yang dapat dibaca.

**Arsip bukti** (`alat/arsipkan.py`, ikut berjalan di `jadwal.yml`): setiap artikel sumber jadwal disalin faktanya ke `data/bukti/<nomor-atau-hash>.json` (waktu ambil, SHA-256 halaman, daftar pengumuman PLN) dan dikirim ke Wayback Machine. Tanpa kunci, archive.org sering menolak permintaan dari server GitHub; buat kunci gratis di https://archive.org/account/s3.php lalu simpan sebagai secret `IA_S3_ACCESS` dan `IA_S3_SECRET` (Settings > Secrets and variables > Actions).

## Fitur warga

- **Wilayah saya**: status langsung (sedang padam / padam berikutnya), *Ingatkan saya* (notifikasi 15 menit sebelum padam selama halaman terbuka) dan *Tambah ke kalender* (.ics dengan pengingat 30 menit).
- **Tautan berbagi** `?kel=B` membuka langsung kartu wilayah itu.
- **Bisa dipasang di HP** (PWA) dan tetap terbuka saat sinyal lemah/padam (data terakhir di-cache).
- Template laporan: salin, unduh .txt, cetak/simpan PDF, hapus data pribadi dari perangkat.

## Keamanan & privasi

- Content-Security-Policy ketat (hanya skrip sendiri + Leaflet dari cdnjs dengan Subresource Integrity), tanpa iframe/form eksternal.
- Semua teks dari data/berita di-escape; tautan berita hanya `http(s)`.
- Data formulir laporan hanya disimpan di `localStorage` perangkat pengguna; tidak ada server yang menerima data pribadi.
- Webhook n8n wajib *Header Auth*, form n8n wajib *Basic Auth*; tanpa itu siapa pun bisa mengisi antrean.
- `alat/validasi.py` dijalankan otomatis (`.github/workflows/validasi.yml`) untuk menolak data rusak sebelum tayang.

## Merawat data

1. Tambah/ubah jadwal (lewat Sheet + n8n, atau langsung di `data/jadwal.json`).
2. Simpan poster ke `assets/poster/<id>.jpg`, lalu `python alat/buat_gambar_kecil.py`.
3. `python alat/validasi.py` harus 0 galat.
4. Jika server OSM sedang normal, `perbarui-peta.bat` menambah ruas Jl. A. Yani ke peta.

Saat aset statis berubah, naikkan `VERSI` di `sw.js` agar HP pengguna mengambil versi baru.

## Menjalankan di laptop

Halaman memuat JSON dengan `fetch`, jadi harus lewat server web (membuka `index.html` langsung tidak jalan):

```
jalankan.bat            (atau: python -m http.server 8000)
```
lalu buka http://localhost:8000.

## Alur data: poster → AI → verifikasi manusia → situs

**Panduan lengkap (termasuk jadwal dari berita, saluran WA, Instagram, dan aturan anti-duplikat): [docs/PANDUAN-N8N.md](docs/PANDUAN-N8N.md).**

```
Form n8n (unggah poster) ─┐
                          ├─► AI vision membaca tanggal/jam/wilayah ─► Google Sheet "antrean" (status: menunggu)
Gateway WA → webhook ─────┘                                                   │ verifikator memeriksa poster,
                                                                              │ membetulkan, set status "terverifikasi"
Jadwal 15 menit ─► baca Sheet ─► bangun jadwal.json ─► commit GitHub ─► situs diperbarui
```

1. **Google Sheet**: buat spreadsheet, tab bernama `antrean`, impor `n8n/antrean-awal.csv` (berisi 22 jadwal yang sudah diverifikasi).
2. **n8n**: impor `n8n/1-masukan-poster.json` dan `n8n/2-terbitkan-jadwal.json`. Isi variabel lingkungan:
   - `PANTAU_SITE_URL` - alamat situs (untuk mengambil `kelompok.json`)
   - `PANTAU_SHEET_URL` - URL Google Sheet
   - `PANTAU_AI_URL` - endpoint chat-completions yang mendukung gambar (OpenAI, OpenRouter, dll.); `PANTAU_AI_MODEL`, nama model
   - `PANTAU_GH_OWNER`, `PANTAU_GH_REPO` - repo situs
   Lalu pasang kredensial: *Header Auth* (`Authorization: Bearer <kunci API>`) di node AI, Google Sheets OAuth, dan GitHub.
3. **Saluran WA**: WhatsApp Channel tidak punya API publik. Teruskan poster ke nomor yang terhubung ke gateway WA (yang sudah dipakai n8n), lalu arahkan gateway mengirim gambar ke webhook `pantau-pln-poster` (field binari `poster`, opsional `sumber_url`).
4. **Instagram**: tidak di-scrape (melanggar ketentuan Meta dan rawan diblokir). Unggah posternya lewat form n8n, cantumkan tautan postingannya.
5. **Verifikasi**: AI hanya mengusulkan. Cocokkan setiap baris dengan poster asli; kode kelompok `BARU` berarti blok wilayah belum dikenal (lihat bawah). Hanya baris `terverifikasi` yang tayang.

Poster: simpan gambarnya di `assets/poster/<id>.jpg` (atau URL publik) dan isi kolom `poster`.

> Workflow n8n disusun untuk n8n 1.x tetapi belum diuji di instance Anda. Uji dengan satu poster dulu; bila sebuah node menolak parameter setelah impor, pilih ulang dokumen/sheet/repo di node tersebut.

## Menambah kelompok wilayah baru

1. Tambah entri di `data/kelompok.json`: `kode` (huruf berikutnya), `nama`, `teks` (salin persis kotak wilayah), `jalan` (nama jalan persis seperti di OpenStreetMap), `jalan_bersama` (jalan "sebagian" yang dipakai beberapa kelompok; awali dengan `re:` untuk pola regex, mis. `re:(?i)ahmad yani`), `radius_km` (batas jarak ruas dari titik penanda, bawaan 2,2 km), `titik` [bujur, lintang], `kelurahan_tambahan`.
2. Jalankan `python alat/bangun_geo.py` (butuh `pip install shapely`). Skrip mencetak nama jalan yang tidak ditemukan di OSM.
3. Sumber mentah di `alat/sumber/`: `kelurahan_bjm_big.geojson` (dari BIG 2026) dan `roads.json` (Overpass). Untuk menyegarkan jalan, jalankan ulang kueri Overpass (lihat `D:\Project\pantau-anggaran\bahan-peta\osm\q3.txt`).

## Batasan

- Hanya menampilkan pengumuman resmi PLN; tiap angka bisa ditelusuri ke posternya.
- Pemetaan jalan → kelurahan adalah perkiraan dan bukan peta jaringan PLN.
- Cakupan hanya ULP Lambung Mangkurat dan ULP Ahmad Yani. Wilayah yang tidak muncul ≠ tidak pernah padam.
- Koreksi data dicatat di kolom `catatan_verifikator` pada Sheet.

### Commit data otomatis

`alat/terbit.sh` hanya membuat commit bila isi data berubah (`alat/perlu_terbit.py`). Perubahan yang cuma stempel waktu atau penghitung diagnostik (`cek`, `sukses`, `diperiksa`, `akses`, `gagal`) ditahan dan diterbitkan paling sering sekali per jam, cukup untuk menjaga keterangan "diperiksa ... lalu" di situs tetap segar.

