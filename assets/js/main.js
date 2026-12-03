// Titik masuk: muat jadwal, siapkan beranda dan pencarian; modul lain dimuat saat tabnya dibuka.
import {D, $, getJSON, jam, hitung, render} from './inti.js';
import * as beranda from './beranda.js';
import * as cari from './cari.js';
import {mulaiNavigasi, siapNavigasi} from './navigasi.js';

mulaiNavigasi();

Promise.all([getJSON('config.json').catch(() => ({})), getJSON('data/jadwal.json'), getJSON('data/kelompok.json')])
.then(([c, j, k]) => {
  D.GANGGUAN = j.gangguan || [];
  D.CFG = c; D.KALL = k;
  D.JALL = j.jadwal.filter(e => e.status === 'terverifikasi').map(e => {
    const a = jam(e.mulai); let b = jam(e.selesai); if (b <= a) b += 24;
    return {...e, ulp: e.ulp || 'Lambung Mangkurat', a, b, dur: b - a, mal: Math.max(0, Math.min(b, 24) - Math.max(a, 18))};
  }).sort((x, y) => (x.tanggal + x.mulai).localeCompare(y.tanggal + y.mulai));
  D.JALL.forEach(e => e.kelompok.forEach(kd => { if (!D.KALL.find(g => g.kode === kd)) D.KALL.push({kode: kd, ulp: e.ulp, nama: 'Kelompok ' + kd, teks: '(belum dipetakan)', jalan: [], jalan_bersama: []}); }));
  const umur = (Date.now() - new Date(j.diperbarui)) / 36e5;
  $('#catatan-periode').insertAdjacentHTML('beforebegin', `<p class="segar${umur > 48 ? ' basi' : ''}">${umur > 48 ? `Belum ada jadwal baru selama ${Math.floor(umur / 24)} hari. Bisa jadi memang tidak ada pemadaman, atau pengumumannya belum terkumpul.` : 'Jadwal terakhir masuk ' + (umur < 1 ? 'kurang dari 1 jam lalu' : umur < 24 ? Math.round(umur) + ' jam lalu' : Math.floor(umur / 24) + ' hari lalu')}.</p>`);
  $('#diperbarui').textContent = `Data diperbarui: ${new Date(j.diperbarui).toLocaleString('id-ID', {dateStyle: 'long', timeStyle: 'short'})} · ${j.unit}`;
  beranda.mulai();          // filter ULP/periode lebih dulu
  cari.mulai();             // bisa mengubah filter bila dibuka dari tautan ?kel=
  hitung(); render();
  siapNavigasi();
}).catch(err => {
  $('#judul-temuan').textContent = 'Data belum bisa dimuat. Periksa koneksi internet lalu muat ulang halaman. (Pengelola: jalankan lewat server web, lihat README.)';
  console.error(err);
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
