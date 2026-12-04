// Titik masuk: muat jadwal, siapkan beranda dan pencarian; modul lain dimuat saat tabnya dibuka.
import {D, $, getJSON, jam, hitung, render} from './inti.js';
import * as beranda from './beranda.js';
import * as cari from './cari.js';
import {mulaiNavigasi, siapNavigasi} from './navigasi.js';

mulaiNavigasi();
$('#muat-ulang').onclick = () => location.reload();
let salinan = false;
async function dataUtama(url) {
  const r = await fetch(url, {cache:'no-cache'});
  if (!r.ok) throw new Error(url);
  if (r.headers.has('X-Pantau-Salinan')) salinan = true;
  return r.json();
}

Promise.all([getJSON('config.json').catch(() => ({})), dataUtama('data/jadwal.json'), dataUtama('data/kelompok.json')])
.then(([c, j, k]) => {
  D.GANGGUAN = j.gangguan || [];
  D.CFG = c; D.KALL = k;
  D.JALL = j.jadwal.filter(e => e.status === 'terverifikasi').map(e => {
    const a = jam(e.mulai); let b = jam(e.selesai); if (b <= a) b += 24;
    return {...e, ulp: e.ulp || 'Lambung Mangkurat', a, b, dur: b - a, mal: Math.max(0, Math.min(b, 24) - Math.max(a, 18))};
  }).sort((x, y) => (x.tanggal + x.mulai).localeCompare(y.tanggal + y.mulai));
  D.JALL.forEach(e => e.kelompok.forEach(kd => { if (!D.KALL.find(g => g.kode === kd)) D.KALL.push({kode: kd, ulp: e.ulp, nama: 'Kelompok ' + kd, teks: '(belum dipetakan)', jalan: [], jalan_bersama: []}); }));
  const waktu = new Date(j.diperbarui);
  const cap = Number.isFinite(+waktu) ? waktu.toLocaleString('id-ID', {
    dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Makassar'
  }) + ' WITA' : 'tidak diketahui';
  function kondisi() {
    const lama = !Number.isFinite(+waktu) || Date.now() - waktu > 48 * 36e5;
    const offline = !navigator.onLine;
    $('.kondisi').classList.toggle('waspada', lama || offline || salinan);
    $('#sumber-data').textContent = salinan ? 'Menggunakan salinan tersimpan' :
      offline ? 'Koneksi terputus' : 'Jadwal Banjarmasin · WITA';
    $('#usia-data').textContent = 'Pembaruan data ' + cap +
      (lama ? '. Belum ada data terkini.' : '') +
      (offline || salinan ? ' Tekan Perbarui saat terhubung.' : ' Waktu padam dan menyala adalah perkiraan.');
  }
  $('#diperbarui').textContent = 'Data diperbarui: ' + cap + ' · ' + j.unit;
  kondisi();
  for (const event of ['online','offline','pageshow']) addEventListener(event, kondisi);
  setInterval(kondisi, 60000);
  beranda.mulai();          // filter ULP/periode lebih dulu
  cari.mulai();             // bisa mengubah filter bila dibuka dari tautan ?kel=
  hitung(); render();
  siapNavigasi();
}).catch(err => {
  $('#judul-temuan').textContent = 'Data belum bisa dimuat. Periksa koneksi internet lalu muat ulang halaman. (Pengelola: jalankan lewat server web, lihat README.)';
  $('.kondisi').classList.add('waspada');
  $('#sumber-data').textContent = 'Jadwal belum bisa ditampilkan';
  $('#usia-data').textContent = 'Periksa koneksi lalu coba lagi.';
  $('#muat-ulang').textContent = 'Coba lagi';
  console.error(err);
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
