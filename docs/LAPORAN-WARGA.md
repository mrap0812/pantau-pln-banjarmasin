# Memasang "Lapor padam warga"

Fitur ini mati sampai `laporan_warga_url` di `config.json` diisi. Penampungnya Google Sheets milik pengelola, lewat Apps Script. Gratis, tanpa server.

1. Buat Google Sheets baru, misalnya "Pantau PLN - laporan warga".
2. Buka **Ekstensi > Apps Script**, hapus isi bawaan, tempel seluruh isi `alat/laporan-warga.gs`, lalu simpan.
3. Klik **Terapkan > Penerapan baru**, pilih jenis **Aplikasi web**.
   - Jalankan sebagai: **Saya**
   - Yang memiliki akses: **Siapa saja**
4. Klik **Terapkan**, izinkan akses, lalu salin URL yang berakhiran `/exec`.
5. Tempel URL itu ke `config.json` pada `"laporan_warga_url"`, commit, dan push.
6. Opsional: di Apps Script, buka **Pemicu** dan jadwalkan fungsi `bersihkan` sekali sehari.

Yang disimpan hanya waktu, kode kelompok, status (padam/nyala), dan kode acak perangkat. Situs hanya menampilkan ringkasan 6 jam terakhir. Pengaman bawaan: isian jebakan bot, satu perangkat paling sering sekali per 10 menit untuk tiap status, dan batas 400 kiriman per jam.

Laporan warga tidak diverifikasi. Situs menandainya "di luar jadwal" bila tidak ada jadwal PLN yang tercatat untuk kelompok itu pada jam tersebut. Jangan memasukkannya ke laporan resmi sebagai fakta; gunakan sebagai petunjuk untuk diperiksa.
