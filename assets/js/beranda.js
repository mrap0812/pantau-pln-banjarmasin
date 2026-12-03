// Beranda: filter, temuan utama, status hari ini, wilayah saya, pengingat.
import {D, $, esc, fmt, tgl, jm, store, unduh, nama, namaKalimat, tagULP, urut, sekarang, ULPS, awalBersama, hitung, render, pada} from './inti.js';

export function filterUI() {
  const u = $('#f-ulp'), p = $('#f-periode');
  u.innerHTML = `<option value="semua">Semua ULP</option>` + ULPS().map(x => `<option value="${esc(x)}">ULP ${esc(x)}</option>`).join('');
  u.value = ULPS().includes(D.F.ulp) ? D.F.ulp : 'semua'; D.F.ulp = u.value; p.value = D.F.periode;
  const ubah = () => { D.F.ulp = u.value; D.F.periode = p.value; store.set('ulp', D.F.ulp); store.set('periode', D.F.periode); hitung(); render(); };
  u.addEventListener('change', ubah); p.addEventListener('change', ubah);
}

export function hero() {
  const ks = urut();
  if (!D.J.length || !ks.length) { $('#judul-temuan').textContent = 'Belum ada jadwal pada pilihan ini.'; $('#lede').textContent = ''; $('#kpi').innerHTML = ''; $('#hari-ini').innerHTML = ''; return; }
  const berat = ks.slice().sort((a, b) => D.ST[b].mal - D.ST[a].mal || D.ST[b].tot - D.ST[a].tot)[0];
  const ringan = ks.slice().sort((a, b) => D.ST[a].tot - D.ST[b].tot)[0];
  const sb = D.ST[berat], sr = D.ST[ringan];
  const totJam = D.J.reduce((s, e) => s + e.dur * e.kelompok.length, 0), totMal = D.J.reduce((s, e) => s + e.mal * e.kelompok.length, 0);
  const tanpaMalam = ks.filter(kd => D.ST[kd].mal === 0).length;
  $('#judul-temuan').textContent = `${namaKalimat(berat)}: ${sb.n} kali padam, ${Math.round(sb.mal / sb.tot * 100)}% di malam hari`;
  $('#lede').textContent = `Sementara ${namaKalimat(ringan)} hanya ${sr.n} kali (${fmt(sr.tot)} jam). ${tanpaMalam} dari ${ks.length} kelompok wilayah tidak pernah dipadamkan setelah pukul 18.00, padahal 18.00-21.00 adalah jam yang paling dibutuhkan rumah tangga.`;
  const hari = new Set(D.J.map(e => e.tanggal)).size;
  $('#kpi').innerHTML = [
    [D.J.length, `pengumuman padam dalam ${hari} hari`],
    [fmt(totJam / ks.length), 'jam padam rata-rata per wilayah'],
    [`${fmt(sb.tot / sr.tot)}×`, 'wilayah terberat dibanding teringan', 1],
    [`${Math.round(totMal / totJam * 100)}%`, 'jam padam terjadi malam hari (18.00-24.00)', 1]
  ].map(([v, t, m]) => `<div class="${m ? 'merah' : ''}"><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('');
  statusHariIni();
}

function statusHariIni() {
  const n = sekarang();
  let hariIni = D.J.filter(e => e.tanggal === n.iso), label = 'Jadwal hari ini';
  if (!hariIni.length) { const next = D.J.find(e => e.tanggal > n.iso); if (next) { hariIni = D.J.filter(e => e.tanggal === next.tanggal); label = 'Jadwal berikutnya, ' + tgl(next.tanggal); } }
  if (!hariIni.length) { const last = D.J[D.J.length - 1]; hariIni = D.J.filter(e => e.tanggal === last.tanggal); label = 'Jadwal terakhir yang tercatat, ' + tgl(last.tanggal); }
  const st = e => e.tanggal !== n.iso ? '' : n.jam >= e.a && n.jam < e.b ? '<em class="live">sedang padam</em>' : n.jam < e.a ? '<em class="nanti">akan datang</em>' : '<em class="lewat">selesai</em>';
  const slot = e => `<div class="slot"><time>${esc(jm(e.mulai))}-${esc(jm(e.selesai))}</time><span>${st(e)}${e.jenis === 'darurat' ? '<em class="live">darurat</em>' : ''}${e.kelompok.map(kd => `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}`).join(' · ')}</span></div>`;
  const bsk = new Date(n.iso + 'T00:00:00'); bsk.setDate(bsk.getDate() + 1); const isoB = bsk.toLocaleDateString('sv-SE');
  const besok = label === 'Jadwal hari ini' ? D.JALL.filter(e => e.tanggal === isoB && (D.F.ulp === 'semua' || e.ulp === D.F.ulp)) : [];
  // slot yang sudah selesai hari ini dilipat, agar yang sedang dan akan padam langsung terlihat
  const isHariIni = label === 'Jadwal hari ini', lewat = isHariIni ? hariIni.filter(e => n.jam >= e.b) : [], aktif = isHariIni ? hariIni.filter(e => n.jam < e.b) : hariIni;
  $('#hari-ini').innerHTML = `<h2 class="h3">${esc(label)}</h2>` + (aktif.length ? aktif.map(slot).join('') : '<p class="muted">Semua jadwal hari ini sudah selesai.</p>')
    + (lewat.length ? `<details class="lewat-lipat"><summary>${lewat.length} jadwal hari ini sudah selesai</summary>${lewat.map(slot).join('')}</details>` : '') + (besok.length ? `<h2 class="h3 besok">Besok, ${esc(tgl(isoB))}</h2>` + besok.map(slot).join('') : '');
  wilayahSaya();
}
export function wilayahSaya() {
  const el = $('#wilayah-saya'), kd = store.get('kel'), g = D.KALL.find(x => x.kode === kd);
  if (!g) { el.classList.add('kosong'); el.innerHTML = `<p>Cari wilayah Anda lalu tekan <b>Jadikan wilayah saya</b>, agar status padamnya selalu tampil di sini.</p>`; return; }
  el.classList.remove('kosong');
  const n = sekarang(), evs = D.JALL.filter(e => e.kelompok.includes(kd)), aktif = evs.find(e => e.tanggal === n.iso && n.jam >= e.a && n.jam < e.b);
  const next = evs.find(e => e.tanggal > n.iso || (e.tanggal === n.iso && e.a > n.jam)), last = evs.filter(e => e.tanggal < n.iso || (e.tanggal === n.iso && e.b <= n.jam)).pop();
  const status = aktif ? `<b class="live">Sedang padam</b> sampai ${esc(jm(aktif.selesai))}` : next ? `Padam berikutnya: <b>${esc(tgl(next.tanggal))}, ${esc(jm(next.mulai))}-${esc(jm(next.selesai))}</b>` : 'Belum ada jadwal padam berikutnya yang diumumkan.';
  el.innerHTML = `<p class="kicker">Wilayah saya</p><h2 class="h3">${esc(kd)} · ${esc(g.nama)} <small>(ULP ${esc(g.ulp || 'Lambung Mangkurat')})</small></h2>
    <p>${status}${last ? `<br><span class="muted">Terakhir: ${esc(tgl(last.tanggal))}, ${esc(jm(last.mulai))}-${esc(jm(last.selesai))} · total ${evs.length} kali tercatat</span>` : ''}</p>
    <div class="aksi"><button type="button" id="ingatkan" class="ghost">Ingatkan saya</button><button type="button" id="ics" class="ghost">Tambah ke kalender</button><a class="btn ghost" href="#cek">Ganti wilayah</a></div><p class="muted" id="ingat-info" role="status"></p>`;
  $('#ics').onclick = () => {
    const nanti = evs.filter(e => e.tanggal >= n.iso);
    if (!nanti.length) { $('#ingat-info').textContent = 'Belum ada jadwal mendatang untuk wilayah ini.'; return; }
    const t = (d, h) => d.replace(/-/g, '') + 'T' + h.replace(':', '') + '00';
    const isi = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Pantau PLN Banjarmasin//ID', ...nanti.flatMap(e => ['BEGIN:VEVENT', `UID:${e.id}@pantau-pln`, `DTSTART;TZID=Asia/Makassar:${t(e.tanggal, e.mulai)}`,
      `DTEND;TZID=Asia/Makassar:${t(e.tanggal, e.selesai === '24:00' ? '23:59' : e.selesai)}`, `SUMMARY:Padam listrik (${kd})`, `DESCRIPTION:${(g.teks || '').replace(/[,;\n\\]/g, ' ')}`,
      'BEGIN:VALARM', 'TRIGGER:-PT30M', 'ACTION:DISPLAY', 'DESCRIPTION:Listrik padam 30 menit lagi', 'END:VALARM', 'END:VEVENT']), 'END:VCALENDAR'].join('\r\n');
    unduh(`padam-${kd}.ics`, isi, 'text/calendar');
    $('#ingat-info').textContent = `${nanti.length} jadwal diunduh. Buka berkasnya untuk menambah ke kalender HP/laptop (pengingat 30 menit sebelumnya).`;
  };
  $('#ingatkan').onclick = async () => {
    if (!('Notification' in window)) { $('#ingat-info').textContent = 'Browser ini tidak mendukung notifikasi. Gunakan "Tambah ke kalender".'; return; }
    const izin = await Notification.requestPermission();
    store.set('ingat', izin === 'granted' ? '1' : '');
    $('#ingat-info').textContent = izin === 'granted' ? 'Anda akan diberi tahu 15 menit sebelum padam selama halaman ini terbuka. Agar tetap diingatkan saat halaman ditutup, gunakan "Tambah ke kalender".' : 'Izin notifikasi ditolak.';
  };
}
setInterval(() => {
  if (!D.J.length) return;
  statusHariIni();
  const kd = store.get('kel');
  if (store.get('ingat') !== '1' || !kd || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = sekarang(), e = D.JALL.find(x => x.kelompok.includes(kd) && x.tanggal === n.iso && x.a - n.jam > 0 && x.a - n.jam <= 0.25);
  if (e && store.get('notif-' + e.id) !== '1') { store.set('notif-' + e.id, '1'); new Notification('Listrik akan padam', {body: `${nama(kd)}: ${jm(e.mulai)}-${jm(e.selesai)}`, icon: 'assets/ikon-192.png'}); }
}, 60000);

export function catatanPeriode() {
  $('#f-periode').disabled = D.F.ulp !== 'semua';
  if (!D.J.length) { $('#catatan-periode').textContent = ''; return; }
  $('#catatan-periode').textContent = D.F.ulp === 'semua' && D.F.periode === 'bersama'
    ? `Dibandingkan pada periode yang sama untuk semua ULP: ${tgl(awalBersama())} s.d. ${tgl(D.J[D.J.length - 1].tanggal)}. Data ULP Lambung Mangkurat sebelum tanggal itu tidak dihitung agar perbandingan adil.`
    : `Periode data: ${tgl(D.J[0].tanggal)} s.d. ${tgl(D.J[D.J.length - 1].tanggal)}.`;
}
export function mulai() {
  filterUI();
  pada('render', () => { catatanPeriode(); hero(); });
  pada('kel', wilayahSaya);
}
