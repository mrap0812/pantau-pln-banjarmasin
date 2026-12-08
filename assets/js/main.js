import './lingkungan.js';
import {D, $, getJSON, jam, hitung, render, siarkan, esc, amanUrl, tgl} from './inti.js';
import * as beranda from './beranda.js';
import * as cari from './cari.js';
import {mulaiNavigasi, siapNavigasi} from './navigasi.js';

mulaiNavigasi();
let aktif = false, sibuk = false, gagal = false, salinan = false, paket;
const jamLokal = iso => iso && Number.isFinite(Date.parse(iso))
  ? new Date(iso).toLocaleString('id-ID', {dateStyle:'medium', timeStyle:'short', timeZone:'Asia/Makassar'}) + ' WITA'
  : 'belum tersedia';

async function baca(nama, hash, keadaan) {
  const r = await fetch('data/' + nama + '.json', {cache:'no-cache'});
  if (!r.ok) throw Error(nama);
  if (r.headers.has('X-Pantau-Salinan')) keadaan.salinan = true;
  const bytes = await r.arrayBuffer();
  if (hash && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const aktual = Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2,'0')).join('');
    if (aktual !== hash) throw Error('Versi berbeda: ' + nama);
  }
  return JSON.parse(new TextDecoder().decode(bytes));
}

function kondisi() {
  const s = D.sinkron, offline = !navigator.onLine || salinan;
  const lambat = !s?.diperiksa || Date.now() - Date.parse(s.diperiksa) > 2 * 36e5;
  const lama = !paket?.jadwal.diperbarui || Date.now() - Date.parse(paket.jadwal.diperbarui) > 48 * 36e5;
  const belum = Object.values(s?.artikel || {}).filter(x => x === 'Tanggal belum ada di jadwal').length;
  const masalah = belum || gagal || offline || lambat || lama || s?.gagal?.length || s?.selisih?.length ||
    Object.values(s?.akses || {}).some(x => x.gagal);
  $('.kondisi').classList.toggle('waspada', !!masalah);
  $('#sumber-data').textContent = !aktif ? 'Data belum tersedia' : offline ? 'Salinan tersimpan atau koneksi terputus' :
    gagal ? 'Pembaruan tertunda' : lambat ? 'Pemeriksaan sumber belum mutakhir' :
    lama ? 'Jadwal belum diperbarui selama 48 jam' : 'Jadwal diperbarui ' + jamLokal(paket.jadwal.diperbarui);
  $('#usia-data').textContent = aktif ? 'Semua jam dalam WITA. Waktu padam dan menyala adalah perkiraan.' + (belum ? ' Ada '+belum+' berita dengan tanggal yang belum tercatat. Lihat pantauan sumber.' : '') : 'Periksa koneksi lalu coba lagi.';
  $('#muat-ulang').textContent = sibuk ? 'Memeriksa…' : gagal ? 'Coba lagi' : 'Perbarui';
  $('#muat-ulang').disabled = sibuk;
}

function panel(s) {
  const isi = $('#rincian-sinkron');
  if (!s) {
    $('#ringkas-sinkron').textContent = 'Status sumber belum tersedia';
    isi.textContent = 'Jadwal yang tersimpan masih dapat dibaca.';
    return;
  }
  const akses = Object.entries(s.akses || {});
  const beda = s.selisih || [], kosong = s.celah || [], rss = s.gagal || [];
  const tertunda = Object.values(s.artikel || {}).filter(x => x !== 'Sesi cocok' && x !== 'Sumber tercatat').length;
  const gagal = rss.length + akses.filter(([,x]) => x.gagal).length;
  $('#ringkas-sinkron').textContent = 'Pemeriksaan sumber terakhir ' + jamLokal(s.diperiksa) +
    (tertunda ? ' · ' + tertunda + ' berita masih dicocokkan' : '') + (gagal ? ' · sebagian sumber sedang tidak terbaca' : '') + ' (rincian)';
  const daftar = (xs, fn, kosong) => xs.length ? '<ul>'+xs.map(x=>'<li>'+fn(x)+'</li>').join('')+'</ul>' : '<p>'+kosong+'</p>';
  isi.innerHTML = '<p>Waktu di atas adalah pemeriksaan sumber yang terakhir dicatat. Jika hasil sama, pencatatan berikutnya menunggu sekitar satu jam. Berita terakhir berubah ' +
    esc(jamLokal(s.berita)) + '. Ada <b>' + esc(s.antre) + '</b> blok dalam antrean pemeriksaan.</p>' +
    '<div class="grid-status"><div><h3>Akses penerbit</h3>' +
    daftar(akses, ([host,x])=>esc(host)+' · '+esc(x.dibaca)+' terbaca, '+esc(x.gagal)+' gagal', 'Belum ada hasil pembacaan artikel.') +
    daftar(rss, x=>'RSS gagal · '+esc(x), 'Tidak ada kegagalan RSS yang tercatat.') +
    '</div><div><h3>Cakupan 10 hari terakhir</h3><p>Tanggal berikut belum memiliki sesi untuk ULP yang disebut. Ini bisa berarti tidak ada jadwal atau datanya belum terkumpul.</p>' +
    daftar(kosong, x=>esc(tgl(x.tanggal))+' · '+esc(x.ulp.join(', ')), 'Semua tanggal memiliki entri untuk setiap ULP.') +
    '</div></div><h3>Wilayah yang hanya cocok sebagian</h3><p>Nama jalan berikut terdeteksi di berita. Periksa sumber sebelum menyimpulkan seluruh kelompok terdampak.</p>' +
    daftar((s.sebagian || []).slice(0,20), x=>esc([x.tanggal,x.jam,x.rincian].join(' · '))+
      ' · <a target="_blank" rel="noopener noreferrer" href="'+esc(amanUrl(x.url))+'">Baca berita</a>', 'Belum ada kecocokan parsial dalam antrean.') +
    '<h3>Rincian artikel yang belum cocok</h3>' +
    daftar(beda.slice(0,30), x=>esc([x.tanggal,x.jam,x.ulp,x.kelompok].join(' · '))+
      ' · <a target="_blank" rel="noopener noreferrer" href="'+esc(amanUrl(x.url))+'">Sumber</a>', 'Tidak ada selisih pada rincian yang berhasil dibaca. Artikel yang belum terbaca tetap perlu diperiksa.') +
    '<p><a href="#berita">Periksa status tiap berita</a> · <a href="data/sinkron.json">Semua hasil pencocokan</a> · <a href="data/perlu_tinjau.json">Antrean pemeriksaan</a> · <a href="https://github.com/mrap0812/pantau-pln-banjarmasin/actions/workflows/berita.yml">Riwayat publikasi</a></p>';
}

function terapkan(next) {
  const j = next.jadwal;
  if (!Array.isArray(j.jadwal) || !Array.isArray(next.kelompok)) throw Error('Format jadwal');
  const jadwalBerubah = !aktif || paket.jadwal !== j || paket.kelompok !== next.kelompok ||
    JSON.stringify(paket.sinkron?.sebagian) !== JSON.stringify(next.sinkron?.sebagian);
  const semua = j.jadwal.filter(e => e.status === 'terverifikasi').map(e => {
    const a = jam(e.mulai); let b = jam(e.selesai); if (b <= a) b += 24;
    return {...e, ulp:e.ulp || 'Lambung Mangkurat', a, b, dur:b-a, mal:Math.max(0,Math.min(b,24)-Math.max(a,18))};
  }).sort((x,y)=>(x.tanggal+x.mulai).localeCompare(y.tanggal+y.mulai));
  const grup = new Map(next.kelompok.map(g=>[g.kode,g]));
  for (const e of semua) for (const kode of e.kelompok) {
    if (!grup.has(kode)) grup.set(kode,{kode,ulp:e.ulp,nama:'Kelompok '+kode,teks:'(belum dipetakan)',jalan:[],jalan_bersama:[]});
  }
  paket = next;
  D.sinkron = next.sinkron;
  D.berita = next.berita;
  panel(D.sinkron);
  if (jadwalBerubah) {
    D.JALL = semua;
    D.KALL = [...grup.values()];
    D.semuaGangguan = j.gangguan || [];
    $('#diperbarui').textContent = 'Data diperbarui ' + jamLokal(j.diperbarui) + ' · ' + j.unit;
    if (!aktif) {
      beranda.mulai();
      hitung();
      cari.mulai();
    } else beranda.opsiULP();
    hitung();
    render();
  }
  if (!aktif) siapNavigasi();
  aktif = true;
  siarkan('sumber');
}

// Simpan satu paket publik utuh agar pergantian deployment tidak mencampur versi saat offline.
async function simpanPaket(data) {
  const cache = await caches.open('pantau-salinan-utuh');
  await cache.put('data/salinan-utuh',new Response(JSON.stringify(data)));
}
async function periksa(paksa = false) {
  if (sibuk || (!paksa && document.hidden)) return;
  sibuk = true;
  $('#muat-ulang').disabled = true;
  try {
    const keadaan = {salinan:false};
    const s = await baca('sinkron', null, keadaan).catch(err => {
      if (aktif && paket.sinkron) throw err;
      return null;
    });
    const berikut = {sinkron:s};
    await Promise.all(['jadwal','kelompok','berita'].map(async n=>{
      const hash = s?.hash?.[n];
      berikut[n] = !paksa && !salinan && hash && paket?.sinkron?.hash[n] === hash
        ? paket[n] : await baca(n,hash,keadaan).catch(err=>{
          if (n === 'berita' && !aktif) return null;
          throw err;
        });
    }));
    if (berikut.berita === null && s) berikut.sinkron = null;
    if (paksa || !aktif || !s || !berikut.sinkron || JSON.stringify(s)!==JSON.stringify(paket.sinkron)) {
      terapkan(berikut);
      if (berikut.sinkron && !keadaan.salinan) simpanPaket(berikut).catch(()=>{});
    }
    salinan = keadaan.salinan;
    gagal = !berikut.berita;
  } catch (err) {
    gagal = true;
    console.warn('Pembaruan tertunda',err);
    if (!aktif) {
      try {
        const cache = await caches.open('pantau-salinan-utuh');
        const lama = await cache.match('data/salinan-utuh');
        if (lama) { salinan = true; terapkan(await lama.json()); }
      } catch { /* Belum ada salinan utuh. */ }
    }
    if (!aktif) $('#judul-temuan').textContent = 'Jadwal belum dapat dimuat. Silakan coba lagi.';
  } finally {
    sibuk = false;
    kondisi();
  }
}
$('#muat-ulang').onclick = () => periksa(true);
getJSON('config.json').catch(()=>({})).then(c=>{D.CFG=c; periksa(true);});
setInterval(()=>{ kondisi(); periksa(); },120000);
document.addEventListener('visibilitychange',()=>periksa());
addEventListener('online',()=>periksa(true));
addEventListener('offline',kondisi);
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
