{
const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const jam = t => { const [h, m] = t.split(':').map(Number); return h + m / 60; };
const fmt = x => (Math.round(x * 10) / 10).toLocaleString('id-ID');
const HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const tgl = d => { const x = new Date(d + 'T00:00:00'); return `${HARI[x.getDay()]}, ${x.getDate()} ${x.toLocaleString('id-ID',{month:'short'})}`; };
const jm = t => String(t).replace(':', '.');
const tglPendek = d => { const x = new Date(d + 'T00:00:00'); return `${x.getDate()}/${x.getMonth()+1}`; };
const norm = s => String(s).toLowerCase().replace(/\bsei\b/g, 'sungai').replace(/\bkp\.?\s/g, 'komplek ').replace(/\bayani\b/g, 'a yani').replace(/\bahmad yani\b/g, 'a yani').replace(/\b(jl|jalan|gg|gang|komp|komplek|kp|perum|perumahan|sebagian|dan|sekitarnya)\b\.?/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
const amanUrl = u => { try { const x = new URL(u, location.href); return ['http:', 'https:'].includes(x.protocol) ? x.href : '#'; } catch { return '#'; } };
const kecil = p => String(p || '').replace('assets/poster/', 'assets/poster/kecil/');
const store = { get(k){ try { return localStorage.getItem(k); } catch { return null; } }, set(k,v){ try { localStorage.setItem(k,v); } catch {} }, hapus(){ try { Object.keys(localStorage).filter(k => !k.startsWith('rekor-')).forEach(k => localStorage.removeItem(k)); } catch {} } };

let GANGGUAN = [], CFG = {}, JALL = [], J = [], KALL = [], K = [], KEL = null, JALAN = null, ST = {}, map, kelLayer, jalanLayer, titikLayer, metrik = 'malam';
const F = {ulp: store.get('ulp') || 'semua', periode: store.get('periode') || 'bersama'};
const SINGKAT = {'Lambung Mangkurat': 'LM', 'Ahmad Yani': 'AY'};

const getJSON = u => fetch(u, {cache:'no-cache'}).then(r => { if (!r.ok) throw new Error(u); return r.json(); });

Promise.all([getJSON('config.json').catch(() => ({})), getJSON('data/jadwal.json'), getJSON('data/kelompok.json'),
             getJSON('data/geo/kelurahan.geojson').catch(() => null), getJSON('data/geo/jalan.geojson').catch(() => null), getJSON('data/berita.json').catch(() => null)])
.then(([c, j, k, kel, jl, br]) => {
  GANGGUAN = j.gangguan || [];
  CFG = c; KALL = k; KEL = kel; JALAN = jl;
  JALL = j.jadwal.filter(e => e.status === 'terverifikasi').map(e => {
    const a = jam(e.mulai); let b = jam(e.selesai); if (b <= a) b += 24;
    return {...e, ulp: e.ulp || 'Lambung Mangkurat', a, b, dur: b - a, mal: Math.max(0, Math.min(b, 24) - Math.max(a, 18))};
  }).sort((x, y) => (x.tanggal + x.mulai).localeCompare(y.tanggal + y.mulai));
  JALL.forEach(e => e.kelompok.forEach(kd => { if (!KALL.find(g => g.kode === kd)) KALL.push({kode: kd, ulp: e.ulp, nama: 'Kelompok ' + kd, teks: '(belum dipetakan)', jalan: [], jalan_bersama: []}); }));
  const umur = (Date.now() - new Date(j.diperbarui)) / 36e5;
  $('#catatan-periode').insertAdjacentHTML('beforebegin', `<p class="segar${umur > 48 ? ' basi' : ''}">${umur > 48 ? `Belum ada jadwal baru selama ${Math.floor(umur / 24)} hari. Bisa jadi memang tidak ada pemadaman, atau pengumumannya belum terkumpul.` : 'Jadwal terakhir masuk ' + (umur < 1 ? 'kurang dari 1 jam lalu' : umur < 24 ? Math.round(umur) + ' jam lalu' : Math.floor(umur / 24) + ' hari lalu')}.</p>`);
  $('#diperbarui').textContent = `Data diperbarui: ${new Date(j.diperbarui).toLocaleString('id-ID',{dateStyle:'long',timeStyle:'short'})} · ${j.unit}`;
  filterUI(); hitung(); cari(); cariCepat(); navigasi(); lokasiSaya(); peta(); lapor(); poster(); berita(br); gim(); render(); warga();
}).catch(err => { $('#judul-temuan').textContent = 'Data belum bisa dimuat. Periksa koneksi internet lalu muat ulang halaman. (Pengelola: jalankan lewat server web, lihat README.)'; console.error(err); });

const ULPS = () => [...new Set(JALL.map(e => e.ulp))];
const awalBersama = () => ULPS().map(u => JALL.find(e => e.ulp === u).tanggal).sort().pop();
function hitung() {
  const dari = F.periode === 'bersama' && F.ulp === 'semua' ? awalBersama() : '';
  J = JALL.filter(e => (F.ulp === 'semua' || e.ulp === F.ulp) && e.tanggal >= dari);
  K = KALL.filter(g => F.ulp === 'semua' || (g.ulp || 'Lambung Mangkurat') === F.ulp);
  ST = {}; K.forEach(g => ST[g.kode] = {n:0, tot:0, mal:0, ev:[]});
  J.forEach(e => e.kelompok.forEach(kd => { const s = ST[kd]; if (!s) return; s.n++; s.tot += e.dur; s.mal += e.mal; s.ev.push(e); }));
}
function filterUI() {
  const u = $('#f-ulp'), p = $('#f-periode');
  u.innerHTML = `<option value="semua">Semua ULP</option>` + ULPS().map(x => `<option value="${esc(x)}">ULP ${esc(x)}</option>`).join('');
  u.value = ULPS().includes(F.ulp) ? F.ulp : 'semua'; F.ulp = u.value; p.value = F.periode;
  const ubah = () => { F.ulp = u.value; F.periode = p.value; store.set('ulp', F.ulp); store.set('periode', F.periode); hitung(); render(); };
  u.addEventListener('change', ubah); p.addEventListener('change', ubah);
}
function render() {
  $('#f-periode').disabled = F.ulp !== 'semua';
  $('#catatan-periode').textContent = F.ulp === 'semua' && F.periode === 'bersama'
    ? `Dibandingkan pada periode yang sama untuk semua ULP: ${tgl(awalBersama())} s.d. ${tgl(J[J.length - 1].tanggal)}. Data ULP Lambung Mangkurat sebelum tanggal itu tidak dihitung agar perbandingan adil.`
    : `Periode data: ${tgl(J[0].tanggal)} s.d. ${tgl(J[J.length - 1].tanggal)}.`;
  hero(); bars(); ketimpangan(); tren(); kalender(); grafikJam(); posterRender(); isiPilihanLapor(); isiPilihanGim(); lencana(); if (map) gayaPeta(); $('#q').dispatchEvent(new Event('input'));
}
const ulpDari = kd => (KALL.find(g => g.kode === kd) || {}).ulp || 'Lambung Mangkurat';
const tagULP = kd => F.ulp === 'semua' ? `[${SINGKAT[ulpDari(kd)] || ulpDari(kd)}] ` : '';
const nama = kd => (KALL.find(g => g.kode === kd) || {nama: kd}).nama;
// nama untuk kalimat: "Tembus Mantuil, Kelayan B, dan KS Tubun" + ULP bila semua ULP ditampilkan
const namaKalimat = kd => { const a = nama(kd).split(' / '); const t = a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + (a.length > 2 ? ', dan ' : ' dan ') + a[a.length - 1];
  return t + (F.ulp === 'semua' ? ` (ULP ${ulpDari(kd)})` : ''); };
const urut = () => K.map(g => g.kode).filter(kd => ST[kd] && ST[kd].n);

function hero() {
  const ks = urut();
  if (!J.length || !ks.length) { $('#judul-temuan').textContent = 'Belum ada jadwal pada pilihan ini.'; $('#lede').textContent = ''; $('#kpi').innerHTML = ''; $('#hari-ini').innerHTML = ''; return; }
  const berat = ks.slice().sort((a, b) => ST[b].mal - ST[a].mal || ST[b].tot - ST[a].tot)[0];
  const ringan = ks.slice().sort((a, b) => ST[a].tot - ST[b].tot)[0];
  const sb = ST[berat], sr = ST[ringan];
  const totJam = J.reduce((s, e) => s + e.dur * e.kelompok.length, 0), totMal = J.reduce((s, e) => s + e.mal * e.kelompok.length, 0);
  const tanpaMalam = ks.filter(kd => ST[kd].mal === 0).length;
  $('#judul-temuan').textContent = `${namaKalimat(berat)}: ${sb.n} kali padam, ${Math.round(sb.mal / sb.tot * 100)}% di malam hari`;
  $('#lede').textContent = `Sementara ${namaKalimat(ringan)} hanya ${sr.n} kali (${fmt(sr.tot)} jam). ${tanpaMalam} dari ${ks.length} kelompok wilayah tidak pernah dipadamkan setelah pukul 18.00, padahal 18.00-21.00 adalah jam yang paling dibutuhkan rumah tangga.`;
  const hari = new Set(J.map(e => e.tanggal)).size;
  $('#kpi').innerHTML = [
    [J.length, `pengumuman padam dalam ${hari} hari`],
    [fmt(totJam / ks.length), 'jam padam rata-rata per wilayah'],
    [`${fmt(sb.tot / sr.tot)}×`, 'wilayah terberat dibanding teringan', 1],
    [`${Math.round(totMal / totJam * 100)}%`, 'jam padam terjadi malam hari (18.00-24.00)', 1]
  ].map(([v, t, m]) => `<div class="${m ? 'merah' : ''}"><b>${esc(v)}</b><span>${esc(t)}</span></div>`).join('');
  statusHariIni();
}
const sekarang = () => { const d = new Date(); return {iso: d.toLocaleDateString('sv-SE'), jam: d.getHours() + d.getMinutes() / 60}; };
function statusHariIni() {
  const n = sekarang();
  let hariIni = J.filter(e => e.tanggal === n.iso), label = 'Jadwal hari ini';
  if (!hariIni.length) { const next = J.find(e => e.tanggal > n.iso); if (next) { hariIni = J.filter(e => e.tanggal === next.tanggal); label = 'Jadwal berikutnya, ' + tgl(next.tanggal); } }
  if (!hariIni.length) { const last = J[J.length - 1]; hariIni = J.filter(e => e.tanggal === last.tanggal); label = 'Jadwal terakhir yang tercatat, ' + tgl(last.tanggal); }
  const st = e => e.tanggal !== n.iso ? '' : n.jam >= e.a && n.jam < e.b ? '<em class="live">sedang padam</em>' : n.jam < e.a ? '<em class="nanti">akan datang</em>' : '<em class="lewat">selesai</em>';
  const slot = e => `<div class="slot"><time>${esc(jm(e.mulai))}-${esc(jm(e.selesai))}</time><span>${st(e)}${e.jenis === 'darurat' ? '<em class="live">darurat</em>' : ''}${e.kelompok.map(kd => `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}`).join(' · ')}</span></div>`;
  const bsk = new Date(n.iso + 'T00:00:00'); bsk.setDate(bsk.getDate() + 1); const isoB = bsk.toLocaleDateString('sv-SE');
  const besok = label === 'Jadwal hari ini' ? JALL.filter(e => e.tanggal === isoB && (F.ulp === 'semua' || e.ulp === F.ulp)) : [];
  // slot yang sudah selesai hari ini dilipat, agar yang sedang dan akan padam langsung terlihat
  const isHariIni = label === 'Jadwal hari ini', lewat = isHariIni ? hariIni.filter(e => n.jam >= e.b) : [], aktif = isHariIni ? hariIni.filter(e => n.jam < e.b) : hariIni;
  $('#hari-ini').innerHTML = `<h3>${esc(label)}</h3>` + (aktif.length ? aktif.map(slot).join('') : '<p class="muted">Semua jadwal hari ini sudah selesai.</p>')
    + (lewat.length ? `<details class="lewat-lipat"><summary>${lewat.length} jadwal hari ini sudah selesai</summary>${lewat.map(slot).join('')}</details>` : '') + (besok.length ? `<h3 class="besok">Besok, ${esc(tgl(isoB))}</h3>` + besok.map(slot).join('') : '');
  wilayahSaya();
}
function wilayahSaya() {
  const el = $('#wilayah-saya'), kd = store.get('kel'), g = KALL.find(x => x.kode === kd);
  if (!g) { el.classList.add('kosong'); el.innerHTML = `<p>Cari wilayah Anda lalu tekan <b>Jadikan wilayah saya</b>, agar status padamnya selalu tampil di sini.</p>`; return; }
  el.classList.remove('kosong');
  const n = sekarang(), evs = JALL.filter(e => e.kelompok.includes(kd)), aktif = evs.find(e => e.tanggal === n.iso && n.jam >= e.a && n.jam < e.b);
  const next = evs.find(e => e.tanggal > n.iso || (e.tanggal === n.iso && e.a > n.jam)), last = evs.filter(e => e.tanggal < n.iso || (e.tanggal === n.iso && e.b <= n.jam)).pop();
  const status = aktif ? `<b class="live">Sedang padam</b> sampai ${esc(jm(aktif.selesai))}` : next ? `Padam berikutnya: <b>${esc(tgl(next.tanggal))}, ${esc(jm(next.mulai))}-${esc(jm(next.selesai))}</b>` : 'Belum ada jadwal padam berikutnya yang diumumkan.';
  el.innerHTML = `<p class="kicker">Wilayah saya</p><h3>${esc(kd)} · ${esc(g.nama)} <small>(ULP ${esc(g.ulp || 'Lambung Mangkurat')})</small></h3>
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
  if (!J.length) return;
  statusHariIni();
  const kd = store.get('kel');
  if (store.get('ingat') !== '1' || !kd || !('Notification' in window) || Notification.permission !== 'granted') return;
  const n = sekarang(), e = JALL.find(x => x.kelompok.includes(kd) && x.tanggal === n.iso && x.a - n.jam > 0 && x.a - n.jam <= 0.25);
  if (e && store.get('notif-' + e.id) !== '1') { store.set('notif-' + e.id, '1'); new Notification('Listrik akan padam', {body: `${nama(kd)}: ${jm(e.mulai)}-${jm(e.selesai)}`, icon: 'assets/ikon-192.png'}); }
}, 60000);

function indeksCari() {
  const kelPer = {};
  (KEL?.features || []).forEach(f => f.properties.kelompok.forEach(kd => (kelPer[kd] ||= []).push(f.properties.nama)));
  return K.map(g => ({g, kel: kelPer[g.kode] || [], hay: norm([g.nama, g.teks, ...(g.jalan || []), ...(g.jalan_bersama || []), ...(kelPer[g.kode] || [])].join(' '))}));
}

// Pola dari jadwal yang tercatat: sesi tersering, jarak rata-rata, terakhir padam. Deskripsi, bukan ramalan.
function pola(ev) {
  const jd = ev.filter(e => e.jenis !== 'darurat');
  if (jd.length < 2) return '';
  const hit = {}; jd.forEach(e => { const k = `${jm(e.mulai)}-${jm(e.selesai)}`; hit[k] = (hit[k] || 0) + 1; });
  const [sesi, nSesi] = Object.entries(hit).sort((a, b) => b[1] - a[1])[0];
  const hari = [...new Set(jd.map(e => e.tanggal))].sort(), d = (a, b) => (new Date(b) - new Date(a)) / 864e5;
  const jarak = hari.length > 1 ? d(hari[0], hari[hari.length - 1]) / (hari.length - 1) : 0;
  const akhir = hari[hari.length - 1], lalu = Math.round(d(akhir, sekarang().iso));
  const bagian = [`sesi tersering <b>${esc(sesi)}</b> (${nSesi} dari ${jd.length} kali)`];
  if (hari.length > 2) bagian.push(`rata-rata padam setiap <b>${fmt(jarak)} hari</b>`);
  bagian.push(lalu > 0 ? `terakhir padam ${lalu} hari lalu (${esc(tgl(akhir))})` : lalu === 0 ? 'terakhir padam hari ini' : `jadwal berikutnya ${esc(tgl(akhir))}`);
  return `<p class="pola"><span>Pola</span> ${bagian.join(' · ')}.</p>`;
}

function kartu(kd, kel) {
  const ev = JALL.filter(e => e.kelompok.includes(kd)), g = K.find(x => x.kode === kd);
  const s = {n: ev.length, tot: ev.reduce((a, e) => a + e.dur, 0), mal: ev.reduce((a, e) => a + e.mal, 0), ev};
  return `<article class="kartu"><h3>${esc(kd)} · ${esc(g.nama)}</h3><p class="teks">ULP ${esc(g.ulp || 'Lambung Mangkurat')}${ev.length ? ` · seluruh jadwal tercatat sejak ${esc(tgl(ev[0].tanggal))}` : ''}</p>
  <div class="angka"><span><b>${s.n}×</b> padam</span><span><b>${fmt(s.tot)}</b> jam</span><span><b style="color:var(--red)">${s.tot ? Math.round(s.mal / s.tot * 100) : 0}%</b> di malam hari</span></div>
  ${pola(s.ev)}
  <p class="teks">${esc(g.teks)}${kel.length ? `<br>Kelurahan (perkiraan): ${esc(kel.join(', '))}` : ''}</p>
  <ul class="daftar">${s.ev.map(e => `<li class="${e.mal ? 'm' : ''}">${esc(tgl(e.tanggal))} · ${esc(jm(e.mulai))}-${esc(jm(e.selesai))}${e.jenis === 'darurat' ? ' · padam darurat' : ''}${!e.poster && e.sumber_url ? ` · <a href="${esc(amanUrl(e.sumber_url))}" rel="noopener noreferrer" target="_blank">sumber berita</a>` : ''}</li>`).join('')}</ul>
  <p><a class="btn ghost" href="#lapor" data-pilih="${esc(kd)}">Buat laporan untuk wilayah ini</a><button type="button" class="ghost bagikan" data-simpan="${esc(kd)}">${store.get('kel') === kd ? 'Wilayah saya ✓' : 'Jadikan wilayah saya'}</button><button type="button" class="ghost bagikan" data-bagi="${esc(kd)}">Bagikan</button><button type="button" class="ghost bagikan" data-peta="${esc(kd)}">Lihat di peta</button><button type="button" class="ghost bagikan" data-gambar="${esc(kd)}">Gambar untuk dibagikan</button></p></article>`;
}

function navigasi() {
  // tandai menu bagian yang sedang dibaca
  const links = [...document.querySelectorAll('.top nav a[href^="#"]')], peta = new Map(links.map(a => [a.getAttribute('href').slice(1), a]));
  const io = new IntersectionObserver(es => es.forEach(e => { if (!e.isIntersecting) return; links.forEach(a => a.removeAttribute('aria-current')); const a = peta.get(e.target.id);
    if (a) { a.setAttribute('aria-current', 'true'); const nav = a.parentElement; nav.scrollLeft = a.offsetLeft - nav.clientWidth / 2 + a.offsetWidth / 2; } }), {rootMargin: '-45% 0px -50% 0px'});
  peta.forEach((_, id) => { const el = document.getElementById(id); if (el) io.observe(el); });
  // tombol kembali ke atas
  const naik = document.createElement('button'); naik.type = 'button'; naik.className = 'naik'; naik.setAttribute('aria-label', 'Kembali ke atas'); naik.textContent = '↑'; naik.hidden = true;
  naik.addEventListener('click', () => { scrollTo({top: 0, behavior: 'smooth'}); $('#q-cepat')?.focus({preventScroll: true}); }); document.body.appendChild(naik);
  addEventListener('scroll', () => { naik.hidden = scrollY < innerHeight * 1.5; }, {passive: true});
  // tombol "/" untuk langsung mencari
  addEventListener('keydown', e => { if (e.key === '/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) { e.preventDefault(); $('#q-cepat')?.focus(); } });
}
function cariCepat() {
  const f = $('#cari-cepat'), i = $('#q-cepat'); if (!f) return;
  f.addEventListener('submit', ev => { ev.preventDefault(); const q = $('#q'); q.value = i.value; q.dispatchEvent(new Event('input')); $('#cek').scrollIntoView({behavior: 'smooth'}); });
}
function jarakEdit(a, b) {
  const m = a.length, n = b.length, d = Array.from({length: m + 1}, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

function cari() {
  const q = $('#q'), out = $('#hasil-cari');
  const run = () => {
    const idx = indeksCari(), kodeQ = /^kode:(\w+)$/i.exec(q.value.trim()), t = kodeQ ? 'xxx' : norm(q.value);
    if (t.length < 3) { out.innerHTML = ''; return; }
    const kata = t.split(' ');
    let hit = kodeQ ? idx.filter(x => x.g.kode.toLowerCase() === kodeQ[1].toLowerCase()) : idx.filter(x => kata.every(w => x.hay.includes(w))), kira = false;
    if (!hit.length && !kodeQ) {
      // salah ketik ringan: tiap kata boleh berbeda 1 huruf (kata ≥ 5 huruf boleh 2) dari kata di daftar wilayah
      const dekat = (w, h) => h.split(' ').some(x => x.startsWith(w) || (Math.abs(x.length - w.length) <= 2 && jarakEdit(w, x) <= (w.length >= 5 ? 2 : 1)));
      hit = idx.filter(x => kata.every(w => w.length < 3 || dekat(w, x.hay))); kira = hit.length > 0;
    }
    out.innerHTML = hit.length ? (kira ? '<p class="muted">Tidak ada yang persis sama; ini hasil yang ejaannya mirip.</p>' : '') + hit.map(x => kartu(x.g.kode, x.kel)).join('')
      : `<p class="muted">Tidak ditemukan pada pengumuman yang tercatat untuk pilihan ULP ini. Coba pilih "Semua ULP"; bila tetap kosong, wilayah Anda mungkin dilayani ULP lain atau belum pernah masuk jadwal.</p>`;
    store.set('q', q.value);
  };
  q.addEventListener('input', run);
  q.value = store.get('q') || ''; run();
  document.addEventListener('click', async ev => {
    const pt = ev.target.closest('[data-peta]'); if (pt) sorotKelompok(pt.dataset.peta);
    const gb = ev.target.closest('[data-gambar]'); if (gb) raporGambar(gb.dataset.gambar, gb);
    if (ev.target.id === 'hapus-sorot') { SOROT = null; gayaPeta(); }
    const a = ev.target.closest('[data-pilih]'); if (a) { $('#f-kel').value = a.dataset.pilih; tulisLaporan(); }
    const sv = ev.target.closest('[data-simpan]'); if (sv) { store.set('kel', sv.dataset.simpan); sv.textContent = 'Wilayah saya ✓'; wilayahSaya(); isiPilihanGim(); }
    const b = ev.target.closest('[data-bagi]'); if (b) { const u = location.origin + location.pathname + '?kel=' + encodeURIComponent(b.dataset.bagi) + '#cek';
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({title: 'Jadwal padam ' + nama(b.dataset.bagi), text: 'Cek jadwal dan rekap pemadaman listrik wilayah ini:', url: u}); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(u); b.textContent = 'Tautan tersalin'; } catch { b.textContent = u; } }
  });
  const pk = new URLSearchParams(location.search).get('kel'), g = pk && KALL.find(x => x.kode === pk);
  if (g) { q.value = 'kode:' + g.kode; store.set('kel', pk); if (F.ulp !== 'semua' && F.ulp !== (g.ulp || 'Lambung Mangkurat')) { F.ulp = 'semua'; $('#f-ulp').value = 'semua'; } }
}

const SKALA = ['#f6e7e9','#f0b8c1','#e97a8c','#e4002b','#8f001b'];
function warna(v, max) { if (!v) return '#3a3a38'; const i = Math.min(SKALA.length - 1, Math.floor(v / max * SKALA.length)); return SKALA[i]; }
let TGL_PETA = '', SOROT = null, JAM_PETA = null, PUTAR = 0;
// Mode "Per tanggal" memakai semua jadwal ULP terpilih (tidak dibatasi periode pembanding), agar tiap hari bisa dilihat.
const evHari = kd => JALL.filter(e => e.tanggal === TGL_PETA && e.kelompok.includes(kd) && (F.ulp === 'semua' || e.ulp === F.ulp));
const padamJam = (kd, h) => evHari(kd).some(e => h >= e.a && h < e.b);
const nilai = kd => metrik === 'hari' ? (JAM_PETA !== null ? (padamJam(kd, JAM_PETA) ? 1 : 0) : evHari(kd).reduce((s, e) => s + e.dur, 0)) : metrik === 'malam' ? ST[kd]?.mal || 0 : metrik === 'total' ? ST[kd]?.tot || 0 : ST[kd]?.n || 0;
const satuan = () => metrik === 'n' ? 'kali' : 'jam';
const padamKini = kd => { if (JAM_PETA !== null) return padamJam(kd, JAM_PETA); const n = sekarang(); return TGL_PETA === n.iso && padamJam(kd, n.jam); };
const jamTeks = h => `${String(Math.floor(h)).padStart(2, '0')}.${h % 1 ? '30' : '00'}`;
const tglPeta = () => [...new Set(JALL.filter(e => F.ulp === 'semua' || e.ulp === F.ulp).map(e => e.tanggal))].sort();

function tombol(html, judul, aksi) {
  const C = L.Control.extend({onAdd() { const b = L.DomUtil.create('button', 'peta-tbl'); b.type = 'button'; b.innerHTML = html; b.title = judul; b.setAttribute('aria-label', judul);
    L.DomEvent.disableClickPropagation(b); L.DomEvent.on(b, 'click', () => aksi(b)); return b; }});
  return new C({position: 'topleft'});
}

function peta() {
  if (!window.L || !KEL) { $('#map').innerHTML = '<p style="padding:16px">Peta tidak dapat dimuat.</p>'; return; }
  const sentuh = L.Browser.mobile;
  // Di HP, peta tidak ikut tergeser saat jari menggulir halaman; geser diaktifkan lewat tombol ✋ atau dicubit dua jari.
  map = L.map('map', {scrollWheelZoom: false, zoomSnap: 0.25, preferCanvas: true, dragging: !sentuh, tap: false}).setView([-3.31, 114.59], 13);
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Citra © Esri'});
  osm.addTo(map);
  kelLayer = L.geoJSON(KEL, {style: gayaKel, onEachFeature: (f, l) => {
    l.on('click', ev => popupKel(f, ev.latlng));
    if (!sentuh) l.bindTooltip(() => tipKel(f), {sticky: true, direction: 'top', opacity: .95});
  }}).addTo(map);
  const jalan = jalanLayer = L.geoJSON(JALAN, {style: gayaJalan, onEachFeature: (f, l) => l.bindPopup(() => `<b>${esc(f.properties.nama)}</b><br>${f.properties.kelompok.map(kd => `<a href="#cek" data-kode="${esc(kd)}">Kelompok ${esc(kd)}</a>`).join(', ')}${f.properties.bersama ? '<br><i>disebut "sebagian" oleh beberapa kelompok</i>' : ''}`)}).addTo(map);
  const titik = titikLayer = L.layerGroup(KALL.filter(g => g.titik).map(g => L.marker([g.titik[1], g.titik[0]], {icon: L.divIcon({className: 'penanda', html: `<span>${esc(g.kode)}</span>`, iconSize: null})})
    .bindPopup(() => `<b>${esc(g.kode)} · ${esc(g.nama)}</b><br>${ST[g.kode]?.n || 0}× · ${fmt(ST[g.kode]?.tot || 0)} jam · ${fmt(ST[g.kode]?.mal || 0)} jam malam<br><a href="#cek" data-kode="${esc(g.kode)}">Lihat jadwal</a> · <a href="https://www.google.com/maps/search/?api=1&query=${g.titik[1]},${g.titik[0]}" rel="noopener noreferrer" target="_blank">Google Maps</a>`))).addTo(map);
  L.control.layers({'Peta jalan': osm, 'Citra satelit': sat}, {'Kelurahan': kelLayer, 'Ruas jalan': jalan, 'Penanda kelompok': titik}).addTo(map);
  L.control.scale({imperial: false}).addTo(map);
  const wadah = $('#map');
  const kecilkan = () => wadah.classList.toggle('jauh', map.getZoom() < 13.5);
  map.on('zoomend', kecilkan);
  tombol('⛶', 'Layar penuh', b => { const on = !wadah.classList.contains('penuh'); wadah.classList.toggle('penuh', on); document.body.classList.toggle('kunci', on); b.innerHTML = on ? '✕' : '⛶'; b.title = on ? 'Keluar layar penuh' : 'Layar penuh'; setTimeout(() => map.invalidateSize(), 50); }).addTo(map);
  tombol('⌖', 'Lokasi saya di peta', () => {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(pos => {
      const ll = [pos.coords.latitude, pos.coords.longitude];
      (peta.saya ||= L.circleMarker(ll, {radius: 8, color: '#fff', weight: 3, fillColor: '#2b6cb0', fillOpacity: 1}).addTo(map).bindPopup('Lokasi Anda')).setLatLng(ll);
      map.setView(ll, 15); const f = (KEL?.features || []).find(x => diDalam([ll[1], ll[0]], x.geometry)); if (f) popupKel(f, L.latLng(ll));
    }, () => {}, {enableHighAccuracy: true, timeout: 15000, maximumAge: 300000});
  }).addTo(map);
  if (sentuh) tombol('✋', 'Aktifkan geser peta dengan satu jari', b => { const on = !map.dragging.enabled(); on ? map.dragging.enable() : map.dragging.disable(); b.classList.toggle('on', on); b.title = on ? 'Matikan geser peta' : 'Aktifkan geser peta dengan satu jari'; }).addTo(map);
  const area = L.geoJSON({type: 'FeatureCollection', features: KEL.features.filter(f => f.properties.kelompok.length)}).getBounds();
  const pas = () => { map.invalidateSize(); map.fitBounds(area.isValid() ? area : kelLayer.getBounds(), {padding: [8, 8]}); kecilkan(); };
  pas(); setTimeout(pas, 300);
  document.querySelectorAll('.seg button').forEach(b => b.addEventListener('click', () => {
    document.querySelectorAll('.seg button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
    metrik = b.dataset.m; gayaPeta();
  }));
  const sel = $('#peta-tgl');
  sel.addEventListener('change', () => { TGL_PETA = sel.value; gayaPeta(); });
  const rj = $('#peta-jam'), tj = $('#peta-jam-teks'), bp = $('#peta-putar');
  const setJam = h => { JAM_PETA = h < 0 ? null : h; rj.value = h; tj.textContent = h < 0 ? 'sepanjang hari' : 'pukul ' + jamTeks(h); gayaPeta(); };
  rj.addEventListener('input', () => { berhenti(); setJam(Number(rj.value)); });
  const berhenti = () => { clearInterval(PUTAR); PUTAR = 0; bp.textContent = '▶ Putar'; bp.setAttribute('aria-pressed', 'false'); };
  bp.addEventListener('click', () => {
    if (PUTAR) return berhenti();
    let h = JAM_PETA === null || JAM_PETA >= 23.5 ? 0 : JAM_PETA;
    bp.textContent = '❚❚ Jeda'; bp.setAttribute('aria-pressed', 'true'); setJam(h);
    PUTAR = setInterval(() => { h += 0.5; if (h > 23.5) { berhenti(); return; } setJam(h); }, 600);
  });
  $('#peta-hari').addEventListener('click', ev => { const d = ev.target.closest('[data-geser]'); if (!d) return; const t = tglPeta(), i = t.indexOf(TGL_PETA) + Number(d.dataset.geser); if (t[i]) { TGL_PETA = t[i]; gayaPeta(); } });
  // tautan "Lihat jadwal" di popup → isi pencarian dengan kode kelompok
  wadah.addEventListener('click', ev => { const a = ev.target.closest('[data-kode]'); if (!a) return; ev.preventDefault(); keluarPenuh(); const q = $('#q'); q.value = 'kode:' + a.dataset.kode; q.dispatchEvent(new Event('input')); $('#cek').scrollIntoView({behavior: 'smooth'}); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') keluarPenuh(); });
  setInterval(() => { if (metrik === 'hari') gayaPeta(); }, 5 * 60e3);
  gayaPeta();
}
function keluarPenuh() { const w = $('#map'); if (w?.classList.contains('penuh')) w.parentElement.querySelector('.peta-tbl')?.click(); }
function sorotKelompok(kd) {
  SOROT = kd; if (!map) return; gayaPeta();
  const b = L.latLngBounds([]);
  kelLayer.eachLayer(l => { if (l.feature.properties.kelompok.includes(kd)) b.extend(l.getBounds()); });
  jalanLayer.eachLayer(l => { if (l.feature.properties.kelompok.includes(kd)) b.extend(l.getBounds()); });
  $('#peta').scrollIntoView({behavior: 'smooth'});
  if (b.isValid()) setTimeout(() => { map.invalidateSize(); map.fitBounds(b, {padding: [30, 30], maxZoom: 15}); }, 350);
  $('#peta-sorot').innerHTML = `Disorot: <b>kelompok ${esc(kd)}</b> · ${esc(nama(kd))} <button type="button" class="linkish" id="hapus-sorot">hapus sorotan</button>`;
}
function gayaJalan(f) {
  const kd = f.properties.kelompok.filter(k => ST[k]); if (!kd.length) return {opacity: 0, weight: 0};
  const sorot = SOROT && kd.includes(SOROT);
  if (metrik === 'hari' && JAM_PETA !== null) { const on = kd.some(k => padamJam(k, JAM_PETA)); return on || sorot ? {color: sorot ? '#ffd400' : '#fff', weight: sorot ? 6 : 3.5, dashArray: null, opacity: .95} : {opacity: 0, weight: 0}; }
  if (metrik === 'hari') { const v = Math.max(0, ...kd.map(nilai)); if (!v && !sorot) return {opacity: 0, weight: 0};
    return {color: sorot || kd.some(padamKini) ? '#ffd400' : kd.some(k => evHari(k).some(e => e.mal)) ? '#e4002b' : '#111', weight: sorot ? 6 : 4, dashArray: null, opacity: .95}; }
  const malam = kd.some(k => ST[k].mal > 0);
  return {color: sorot ? '#ffd400' : malam ? '#e4002b' : '#111', weight: sorot ? 6 : f.properties.bersama ? 3 : 4.5, dashArray: f.properties.bersama && !sorot ? '6 5' : null, opacity: .9};
}
function gayaPeta() {
  const t = tglPeta(), n = sekarang();
  if (!t.includes(TGL_PETA)) TGL_PETA = t.includes(n.iso) ? n.iso : t[t.length - 1] || '';
  const hari = metrik === 'hari';
  $('#peta-hari').hidden = !hari;
  if (hari) {
    const sel = $('#peta-tgl');
    sel.innerHTML = t.slice().reverse().map(d => `<option value="${d}">${esc(tgl(d))}${d === n.iso ? ' (hari ini)' : ''}</option>`).join(''); sel.value = TGL_PETA;
    const kena = urut().filter(kd => evHari(kd).length), kini = kena.filter(padamKini);
    if (JAM_PETA !== null) { const pj = urut().filter(kd => padamJam(kd, JAM_PETA)); $('#peta-ringkas').textContent = `Pukul ${jamTeks(JAM_PETA)}: ${pj.length ? pj.length + ' kelompok padam (' + pj.join(', ') + ')' : 'tidak ada kelompok yang terjadwal padam'}.`; }
    else $('#peta-ringkas').textContent = kena.length ? `${kena.length} kelompok terjadwal padam${kini.length ? ` · sedang padam sekarang: ${kini.join(', ')}` : ''}.` : 'Tidak ada jadwal pada tanggal ini.';
  }
  if (!SOROT) $('#peta-sorot').textContent = '';
  kelLayer.setStyle(gayaKel); jalanLayer.setStyle(gayaJalan); legenda();
}
function maxNilai() { if (metrik === 'hari' && JAM_PETA !== null) return 1; return Math.max(metrik === 'hari' ? 4 : 1, ...urut().map(nilai)); }
function gayaKel(f) {
  const kk = f.properties.kelompok.filter(k => ST[k]), v = Math.max(0, ...kk.map(nilai)), saya = store.get('kel');
  const sorot = SOROT && kk.includes(SOROT), milik = saya && kk.includes(saya), kini = metrik === 'hari' && JAM_PETA === null && kk.some(padamKini);
  return {fillColor: metrik === 'hari' && JAM_PETA !== null ? (v ? (JAM_PETA >= 18 ? '#e4002b' : '#8f001b') : '#3a3a38') : warna(v, maxNilai()), fillOpacity: kk.length ? (metrik === 'hari' && !v ? .18 : .62) : .12,
    color: sorot ? '#ffd400' : kini ? '#ffd400' : milik ? '#4da3ff' : '#fff', weight: sorot || kini ? 3.5 : milik ? 3 : 1, dashArray: kini && !sorot ? '4 4' : null};
}
function tipKel(f) {
  const kk = f.properties.kelompok.filter(k => ST[k]);
  const v = Math.max(0, ...kk.map(nilai));
  return `<b>${esc(f.properties.nama)}</b>${kk.length ? `<br>${fmt(v)} ${satuan()}${metrik === 'hari' ? ' padam pada tanggal ini' : metrik === 'malam' ? ' padam malam' : metrik === 'n' ? ' padam' : ' padam total'} · kelompok ${esc(kk.join(', '))}` : '<br>tidak terpetakan'}`;
}
function popupKel(f, ll) {
  const p = f.properties;
  const kk = p.kelompok.filter(k => ST[k]);
  const baris = kd => metrik === 'hari'
    ? `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}: ${evHari(kd).map(e => `${esc(jm(e.mulai))}-${esc(jm(e.selesai))}`).join(', ') || 'tidak padam'}${padamKini(kd) ? ' <b style="color:#b45309">· sedang padam</b>' : ''}`
    : `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}: ${ST[kd]?.n || 0}×, ${fmt(ST[kd]?.tot || 0)} jam (${fmt(ST[kd]?.mal || 0)} malam)`;
  const isi = kk.length ? kk.map(kd => `${baris(kd)} · <a href="#cek" data-kode="${esc(kd)}">jadwal</a>`).join('<br>') : 'Tidak ada kelompok terpetakan di sini untuk pilihan ULP ini.';
  L.popup({maxWidth: 320}).setLatLng(ll).setContent(`<b>${esc(p.jenis || 'Kel.')} ${esc(p.nama)}</b> · Kec. ${esc(p.kecamatan)}${metrik === 'hari' ? ` · ${esc(tgl(TGL_PETA))}` : ''}<br>${isi}<br><small>Satu kelurahan bisa dilayani beberapa kelompok; pastikan dengan nama jalan Anda.</small>`).openOn(map);
}
function legenda() {
  const m = maxNilai();
  if (metrik === 'hari' && JAM_PETA !== null) { $('#legend').innerHTML = `<span><i style="background:#e4002b"></i>padam pada jam ini (malam)</span><span><i style="background:#8f001b"></i>padam pada jam ini (siang)</span><span><i style="background:#3a3a38"></i>tidak padam / tidak terpetakan</span><span><i style="background:#fff;height:4px;border:1px solid #888"></i>ruas jalan yang padam</span>` + (store.get('kel') ? `<span><i style="border:3px solid #4da3ff;height:8px"></i>wilayah saya</span>` : ''); return; }
  $('#legend').innerHTML = SKALA.map((c, i) => `<span><i style="background:${c}"></i>${fmt(m * i / SKALA.length)}-${fmt(m * (i + 1) / SKALA.length)} ${satuan()}</span>`).join('')
    + `<span><i style="background:#3a3a38"></i>${metrik === 'hari' ? 'tidak padam / tidak terpetakan' : 'tidak terpetakan/0'}</span>`
    + (metrik === 'hari' ? `<span><i style="border:2px dashed #ffd400;height:8px"></i>sedang padam sekarang</span><span><i style="background:#e4002b;height:4px"></i>jalan, padam malam</span>`
      : `<span><i style="background:#e4002b;height:4px"></i>jalan, kelompoknya pernah padam malam</span>`)
    + (store.get('kel') ? `<span><i style="border:3px solid #4da3ff;height:8px"></i>wilayah saya</span>` : '');
}

function bars() {
  const ks = urut().sort((a, b) => ST[b].tot - ST[a].tot), m = Math.max(...ks.map(k => ST[k].tot)), saya = store.get('kel');
  $('#bars').innerHTML = ks.map(kd => { const s = ST[kd];
    return `<div class="bar ${kd === saya ? 'saya' : ''}"><span class="lbl">${esc(kd)} · ${esc(tagULP(kd) + nama(kd))}</span>
    <span class="trk"><span class="d" style="width:${(s.tot - s.mal) / m * 100}%"></span><span class="n" style="width:${s.mal / m * 100}%"></span></span>
    <span class="v">${s.n}× · ${fmt(s.tot)} j</span></div>`; }).join('')
    + `<p class="muted"><span style="color:var(--red)">■</span> malam (18.00-24.00) · <span style="color:var(--day)">■</span> siang/sore</p>`;
}

function kalender() {
  const hari = [...new Set(J.map(e => e.tanggal))], ks = urut();
  const sel = (kd, d) => { const ev = ST[kd].ev.filter(e => e.tanggal === d); if (!ev.length) return '<td></td>';
    const dur = ev.reduce((s, e) => s + e.dur, 0), mal = ev.some(e => e.mal), dar = ev.some(e => e.jenis === 'darurat');
    return `<td class="${mal ? 'n' : 'd'}" title="${esc(ev.map(e => jm(e.mulai) + '-' + jm(e.selesai) + (e.jenis === 'darurat' ? ' (darurat)' : '')).join(', '))}">${fmt(dur)}${dar ? '*' : ''}</td>`; };
  $('#kalender').innerHTML = `<thead><tr><th class="row">Kelompok</th>${hari.map(d => `<th>${tglPendek(d)}</th>`).join('')}</tr></thead><tbody>`
    + ks.map(kd => `<tr><th class="row">${esc(kd)} · ${esc(tagULP(kd) + nama(kd).split(' / ')[0])}</th>${hari.map(d => sel(kd, d)).join('')}</tr>`).join('') + '</tbody>';
  const w = $('#kalender').parentElement; requestAnimationFrame(() => { w.scrollLeft = w.scrollWidth; });
}

function grafikJam() {
  const s = $('#jam'), h = Array(24).fill(0); if (grafikJam.ro) grafikJam.ro.disconnect();
  J.forEach(e => { for (let t = Math.floor(e.a); t < Math.ceil(e.b); t++) { const ov = Math.min(e.b, t + 1) - Math.max(e.a, t); if (ov > 0) h[t % 24] += ov * e.kelompok.length; } });
  const draw = () => { const W = s.clientWidth, H = s.clientHeight, pl = 32, pb = 26, m = Math.max(...h), bw = (W - pl) / 24;
    s.innerHTML = h.map((v, i) => { const bh = (H - pb - 8) * v / m;
      return `<rect x="${pl + i * bw + 1}" y="${H - pb - bh}" width="${bw - 2}" height="${bh}" fill="${i >= 18 ? '#e4002b' : 'var(--day)'}"><title>${i}.00: ${fmt(v)} jam-kelompok</title></rect>`
        + (i % (W < 520 ? 6 : 3) === 0 ? `<text x="${pl + i * bw}" y="${H - 8}" font-size="12" fill="currentColor">${String(i).padStart(2, '0')}.00</text>` : ''); }).join('')
      + `<text x="0" y="14" font-size="12" fill="currentColor">${fmt(m)}</text><line x1="${pl}" x2="${W}" y1="${H - pb}" y2="${H - pb}" stroke="currentColor"/>`; };
  const ro = grafikJam.ro = new ResizeObserver(draw); ro.observe(s);
}

function poster() {
  const ig = CFG.instagram_pln, wa = CFG.saluran_wa_pln;
  $('#sumber-link').innerHTML = 'Disalin dari kanal resmi PLN (UP3 Banjarmasin) dan diverifikasi sebelum tayang.'
    + (ig ? ` <a href="${esc(amanUrl(ig))}" rel="noopener noreferrer">Instagram PLN</a>` : '') + (wa ? ` · <a href="${esc(amanUrl(wa))}" rel="noopener noreferrer">Saluran WhatsApp PLN</a>` : '');
  const lb = $('#lightbox');
  $('#poster').addEventListener('click', ev => { if (ev.target.id === 'semua-poster') { poster.semua = true; posterRender(); return; } const b = ev.target.closest('[data-img]'); if (!b) return; lb.querySelector('img').src = b.dataset.img; lb.hidden = false; });
  lb.addEventListener('click', () => { lb.hidden = true; });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') lb.hidden = true; });
}
function posterRender() {
  const semua = poster.semua, rev = J.slice().reverse();
  // Jadwal yang berasal dari berita dikelompokkan per artikel: satu kartu ringkas, bukan satu kotak per jam.
  const art = new Map();
  rev.filter(e => !e.poster && e.sumber_url).forEach(e => { const k = e.sumber_url; if (!art.has(k)) art.set(k, {url: k, tanggal: e.tanggal, ev: []}); art.get(k).ev.push(e); });
  const arts = [...art.values()], na = semua ? arts.length : 4;
  $('#arsip-berita').innerHTML = arts.length ? `<h3>Dari berita (salinan pengumuman PLN)</h3><ul class="arsip">${arts.slice(0, na).map(a => `<li><div><b>${esc(tgl(a.tanggal))}</b> <a href="${esc(amanUrl(a.url))}" rel="noopener noreferrer" target="_blank">artikel sumber</a></div><ul>${a.ev.slice().sort((x, y) => x.mulai.localeCompare(y.mulai) || x.ulp.localeCompare(y.ulp)).map(e => `<li class="${e.mal ? 'm' : ''}"><span>${esc(jm(e.mulai))}-${esc(jm(e.selesai))}</span> ${esc(SINGKAT[e.ulp] || e.ulp)} · ${esc(e.kelompok.join(', '))}</li>`).join('')}</ul></li>`).join('')}</ul>` : '';
  const list = rev.filter(e => e.poster);
  { $('#poster').innerHTML = (list.length ? '<h3>Poster resmi</h3>' : '') + (semua ? list : list.slice(0, 10)).map(e => `<figure><button data-img="${esc(e.poster)}" aria-label="Perbesar pengumuman ${esc(e.tanggal)}"><img loading="lazy" decoding="async" width="300" height="467" src="${esc(kecil(e.poster))}" alt="Pengumuman PLN ${esc(tgl(e.tanggal))} ${esc(jm(e.mulai))}-${esc(jm(e.selesai))}"></button>
    <figcaption><b>${esc(tgl(e.tanggal))} · ${esc(jm(e.mulai))}-${esc(jm(e.selesai))}</b>${e.jenis === 'darurat' ? '<span style="color:var(--red)">DARURAT</span> · ' : ''}ULP ${esc(e.ulp)} · Kelompok ${esc(e.kelompok.join(', '))} · ${esc(e.alasan)}</figcaption></figure>`).join('')
    + (!semua && (list.length > 10 || arts.length > na) ? `<p><button type="button" class="ghost" id="semua-poster">Tampilkan semua (${arts.length} artikel, ${list.length} poster)</button></p>` : ''); }
}

function statULP(u) {
  const JU = JALL.filter(e => e.ulp === u), S = {};
  KALL.filter(g => (g.ulp || 'Lambung Mangkurat') === u).forEach(g => S[g.kode] = {n: 0, tot: 0, mal: 0, ev: []});
  JU.forEach(e => e.kelompok.forEach(k => { const x = S[k]; if (x) { x.n++; x.tot += e.dur; x.mal += e.mal; x.ev.push(e); } }));
  const ks = Object.keys(S).filter(k => S[k].n && S[k].ev.some(e => e.jenis !== 'darurat'));
  return {JU, S, ks, awal: JU[0]?.tanggal, akhir: JU[JU.length - 1]?.tanggal};
}
function tulisLaporan() {
  const v = id => ($(id)?.value || '').trim(), kd = v('#f-kel'); if (!kd) return;
  const ulp = ulpDari(kd), U = statULP(ulp), s = U.S[kd]; if (!s || !s.n) return;
  store.set('kel', kd); ['#f-nama', '#f-id', '#f-alamat', '#f-kontak', '#f-jenis', '#f-dampak-lain', '#f-tipe', '#f-tiket', '#f-tgl-awal'].forEach(id => store.set(id, v(id)));
  const dampak = [...document.querySelectorAll('[name="dampak"]:checked')].map(x => x.value); store.set('dampak', dampak.join('|'));
  const g = KALL.find(x => x.kode === kd), ks = U.ks, n = ks.length;
  const urutTot = ks.slice().sort((a, b) => U.S[b].tot - U.S[a].tot), urutMal = ks.slice().sort((a, b) => U.S[b].mal - U.S[a].mal);
  const pTot = urutTot.indexOf(kd) + 1, pMal = urutMal.indexOf(kd) + 1, pct = Math.round(s.mal / s.tot * 100);
  const median = (a => a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2)(ks.map(k => U.S[k].tot).sort((a, b) => a - b));
  const ringan = urutTot[urutTot.length - 1], berat = urutTot[0], terlama = s.ev.slice().sort((a, b) => b.dur - a.dur)[0];
  const perHari = {}; s.ev.forEach(e => perHari[e.tanggal] = (perHari[e.tanggal] || 0) + 1);
  const beruntun = Object.entries(perHari).filter(([, c]) => c > 1).map(([t]) => tgl(t)), darurat = s.ev.filter(e => e.jenis === 'darurat');
  const tanpaMalam = ks.filter(k => U.S[k].mal === 0 && k !== kd);
  const profil = pct >= 50 ? 'malam' : pTot <= Math.ceil(n / 3) ? 'berat' : s.tot < median ? 'ringan' : 'sedang';
  const prabayar = v('#f-jenis') === 'prabayar';
  const situs = location.origin && location.origin !== 'null' ? location.origin + location.pathname : 'situs Pantau PLN Banjarmasin';
  const pendek = k => nama(k).split(' / ').slice(0, 2).join(' / '), jm = t => t.replace(':', '.');
  const tl = d => { const x = new Date(d + 'T00:00:00'); return `${HARI[x.getDay()]}, ${x.getDate()} ${x.toLocaleString('id-ID', {month: 'long'})}`; };
  const nw = k => 'wilayah ' + daftar(nama(k).split(' / ')), daftar = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + (a.length > 2 ? ', dan ' : ' dan ') + a[a.length - 1];
  const JUDUL = profil === 'malam' && ringan && ringan !== kd
    ? `Wilayah Saya Padam ${s.n} Kali${pct === 100 ? ' dan Semuanya di Malam Hari' : `, ${pct}% di Malam Hari`}, Sementara ${pendek(ringan).replace(' / ', ' dan ')} Hanya ${fmt(U.S[ringan].tot)} Jam. Giliran Pemadaman PLN ULP ${ulp} Timpang dan Pengaduan Diabaikan`
    : `Pemadaman Bergilir PLN ULP ${ulp} Timpang, Terpusat pada Jam Malam, dan Pengaduan Pelanggan Tak Ditanggapi`;
  const P = [];  // paragraf isi
  P.push(`Saya merekap seluruh pengumuman resmi PLN ULP ${ulp} di saluran WhatsApp-nya, dilengkapi pemberitaan media lokal yang menyalin pengumuman tersebut, untuk periode ${tl(U.awal)} sampai ${tl(U.akhir)} 2026. Berikut hasil rekapitulasinya.`);
  P.push(`Wilayah saya mengalami pemadaman ${s.n} kali dengan total ${fmt(s.tot)} jam, ${pct === 100 ? 'dan semuanya pada pukul 18.00-24.00' : s.mal ? `${fmt(s.mal)} jam di antaranya (${pct}%) pada pukul 18.00-24.00` : 'tidak satu pun pada pukul 18.00-24.00'}. Wilayah ini mencakup ${g.teks}. ${s.n > 1 ? 'Rinciannya adalah' : 'Pemadaman itu terjadi pada'} ${daftar(s.ev.map(e => `${tl(e.tanggal)} pukul ${jm(e.mulai)}-${jm(e.selesai)}${e.jenis === 'darurat' ? ' (padam darurat)' : ''}`))}.`);
  const tambahan = [];
  if (terlama && s.n > 1) tambahan.push(`pemadaman terlama selama ${fmt(terlama.dur)} jam (${tl(terlama.tanggal)})`);
  if (beruntun.length) tambahan.push(`pemadaman lebih dari sekali dalam sehari pada ${beruntun.join(', ')}`);
  if (darurat.length) tambahan.push(`${darurat.length} kali padam darurat di luar jadwal bergilir`);
  P.push(`Di antara ${n} kelompok wilayah ULP ${ulp}, wilayah saya berada di urutan ${pTot} untuk total jam padam${s.mal ? ` dan urutan ${pMal} untuk jam padam malam` : ''} (nilai tengah semua wilayah ${fmt(median)} jam).${tambahan.length ? ' Selain itu, wilayah saya mengalami ' + daftar(tambahan) + '.' : ''}`);
  if (profil !== 'ringan' && ringan && ringan !== kd)
    P.push(`Sebagai pembanding, ${nw(ringan)} hanya padam ${U.S[ringan].n} kali dengan total ${fmt(U.S[ringan].tot)} jam. Beban wilayah saya ${fmt(s.tot / U.S[ringan].tot)} kali lipat lebih berat.`);
  else if (berat !== kd)
    P.push(`Wilayah saya relatif lebih jarang padam, tetapi wilayah lain menanggung jauh lebih berat, ${nw(berat)} padam ${U.S[berat].n} kali dengan total ${fmt(U.S[berat].tot)} jam. Ketimpangan ini tetap merugikan sesama pelanggan.`);
  P.push(`Rekap ini mencakup ${U.JU.length} jadwal untuk ${n} kelompok wilayah. Pembagian gilirannya tidak merata, dan kriterianya tidak pernah diumumkan. ${tanpaMalam.length ? `Ada ${tanpaMalam.length} kelompok yang tidak pernah dipadamkan setelah pukul 18.00, yaitu ${tanpaMalam.map(nw).join(', serta ')}.` : 'Hampir semua kelompok pernah dipadamkan malam hari, tetapi beban jam malamnya sangat berbeda antarwilayah.'}`);
  P.push(`PLN meminta warga berhemat pukul 18.00-21.00, tetapi permukiman${s.mal ? ' seperti wilayah saya' : ''} justru dipadamkan pada jam-jam itu. Jam tersebut adalah waktu istirahat, ibadah, bersih-bersih, dan berkumpul dengan keluarga sepulang kerja, yaitu saat listrik paling dibutuhkan. Pengumuman PLN juga menyebut pemeliharaan pembangkit sebagai salah satu alasan pemadaman, padahal pemeliharaan adalah kegiatan terencana, tetapi tetap dijadwalkan di tengah defisit daya.`);
  // ketimpangan antar-ULP pada periode yang sama
  const dari = awalBersama(), GX = ULPS().map(u => { const X = statULP(u), T = {}; X.JU.filter(e => e.tanggal >= dari && e.jenis !== 'darurat').forEach(e => e.kelompok.forEach(k => T[k] = (T[k] || 0) + e.dur));
    const ks2 = X.ks.filter(k => k in T || X.S[k]); return {u, gi: gini(ks2.map(k => T[k] || 0)), X}; }).sort((a, b) => b.gi - a.gi);
  if (GX.length > 1) P.push(`Ketimpangan pembagian jam padam juga terukur dengan indeks Gini (0 berarti merata, 1 berarti seluruh beban jatuh pada satu wilayah). Nilainya ${daftar(GX.map(x => `${x.gi.toFixed(2).replace('.', ',')} untuk ULP ${x.u}`))}, dihitung pada periode yang sama (${tl(dari)} sampai ${tl(JALL[JALL.length - 1].tanggal)}). Padahal semuanya berada di bawah UP3 Banjarmasin dan menghadapi defisit pasokan yang sama.`);
  ULPS().filter(u => u !== ulp).forEach(u => { const X = statULP(u), top = X.ks.slice().sort((a, b) => X.S[b].tot - X.S[a].tot).slice(0, 2);
    if (top.length) P.push(`Pelanggan di ULP ${u} juga terdampak, dengan ${X.JU.length} jadwal padam sejak ${tl(X.awal)}. Wilayah terberatnya adalah ${top.map(k => `${daftar(nama(k).split(' / '))} (${X.S[k].n} kali, ${fmt(X.S[k].tot)} jam)`).join(', serta ')}.`); });
  if (GANGGUAN.length) P.push(`Di luar jadwal, PLN juga mengumumkan ${GANGGUAN.length} gangguan tidak terencana tanpa estimasi waktu (${GANGGUAN.map(x => `${tl(x.tanggal)} di ULP ${x.ulp} karena ${x.penyebab.replace(/;/g, ',')}`).join(', ')}).`);
  const DP = dampak.concat(v('#f-dampak-lain') ? [v('#f-dampak-lain')] : []);
  if (DP.length) P.push(`Dampak yang saya alami antara lain ${daftar(DP.map(d => d.charAt(0).toLowerCase() + d.slice(1)))}.`);
  const bulan = Math.max(1, Math.round((Date.now() - new Date('2026-07-30T00:00:00+08:00')) / 2.63e9));
  P.push(`Saluran WhatsApp PLN hanya menyiarkan pengumuman satu arah, sehingga pelanggan tidak dapat bertanya atau mengadu di sana. Di Instagram resmi PLN, keluhan dan pertanyaan warga di kolom komentar umumnya tidak dijawab secara substantif, atau hanya diarahkan ke PLN Mobile atau Call Center 123. Pengaduan melalui PLN Mobile pun tidak mendapat penyelesaian yang patut.`);
  P.push(`Ombudsman RI Perwakilan Kalimantan Selatan telah mencatat masalah yang sama dan, pada pertemuan 30 Juli 2026, meminta PLN memperbaiki pengelolaan pengaduan di PLN Mobile serta memublikasikan perkembangan penanganan secara berkala. Sekitar ${bulan} bulan kemudian, pemadaman masih berulang, dan saya tidak menemukan publikasi rekap penanganan, penjelasan kriteria giliran, ataupun kompensasi dari PLN UP3 Banjarmasin. Menyiarkan jadwal padam secara rutin tetapi diam atas pertanyaan dan pengaduan pelanggan adalah sikap tidak bertanggung jawab.`);
  const T = [
    'Buka kriteria penentuan giliran pemadaman per penyulang, beserta rekap frekuensi dan durasi tiap wilayah.',
    'Umumkan daftar wilayah atau beban yang dikecualikan dari pemadaman beserta dasar hukumnya, atau jelaskan ketimpangan beban padam dan jam malam yang saya uraikan di atas.',
    'Ratakan giliran pemadaman, hentikan pemadaman beruntun pada ruas yang sama, dan jangan jadwalkan pemeliharaan pada jam beban puncak, ketika warga paling membutuhkan listrik.',
    `Umumkan realisasi Tingkat Mutu Pelayanan ULP ${ulp}, dan tegaskan apakah pemadaman bergilir dihitung dalam indikatornya.`,
    `Berikan kompensasi otomatis kepada seluruh pelanggan terdampak, berupa ${prabayar ? 'tambahan kWh token bagi pelanggan prabayar seperti saya, dan pengurangan tagihan bagi pelanggan pascabayar' : 'pengurangan tagihan bagi pelanggan pascabayar seperti saya, dan tambahan kWh token bagi pelanggan prabayar'}.`,
    'Sampaikan rencana aksi tertulis berisi penyebab, langkah perbaikan, penanggung jawab, dan tanggal target berakhirnya pemadaman bergilir. Laporkan kemajuannya setiap minggu secara terbuka.',
    'Publikasikan progres penanganan secara berkala di media sosial dan situs resmi PLN UP3 Banjarmasin, serta seluruh klarifikasi atas hal yang saya laporkan ini.',
    'Buka informasi anggaran sesuai UU 14/2008 yang mencakup biaya penanganan dan pemeliharaan, total kompensasi yang dibayarkan, denda kontraktual kepada pembangkit swasta yang gagal memasok daya, dan ke mana dana itu dialirkan.',
    'Jadikan Instagram, WhatsApp, dan PLN Mobile kanal dua arah dengan batas waktu respons yang diumumkan. Pengaduan yang ditutup tanpa penyelesaian substantif harus dibuka kembali.'
  ];
  if (DP.some(d => /rusak/i.test(d))) T.push('Jelaskan dan jalankan mekanisme ganti rugi atas kerusakan alat listrik akibat padam-nyala yang mendadak.');
  const URUT = ['Pertama', 'Kedua', 'Ketiga', 'Keempat', 'Kelima', 'Keenam', 'Ketujuh', 'Kedelapan', 'Kesembilan', 'Kesepuluh'];
  const kalimat = (t, i) => `${URUT[i]}, ${t.charAt(0).toLowerCase() + t.slice(1)}`;
  const TP = [T.slice(0, 3), T.slice(3, 6), T.slice(6)].map((g, j) => g.map((t, i) => kalimat(t, j * 3 + i)).join(' '));
  const NAMA = v('#f-nama') || '[nama]', tipe = v('#f-tipe') || 'awal', tiket = v('#f-tiket') || '[nomor tiket]';
  const tglAwal = v('#f-tgl-awal') ? tl(v('#f-tgl-awal')) + ' ' + v('#f-tgl-awal').slice(0, 4) : '[tanggal laporan awal]';
  const identitas = `Saya ${NAMA}, pelanggan ${v('#f-jenis')} PLN${v('#f-id') ? ` dengan ID pelanggan ${v('#f-id')}` : ''}, beralamat di ${v('#f-alamat') || '[alamat]'}, Banjarmasin.`;
  const fakta = `Berdasarkan pengumuman resmi PLN ULP ${ulp} periode ${tl(U.awal)} sampai ${tl(U.akhir)} 2026, wilayah saya dipadamkan ${s.n} kali dengan total ${fmt(s.tot)} jam, ${pct === 100 ? 'seluruhnya' : pct + '%'}${s.mal ? '' : ' tidak satu pun'} pada pukul 18.00-24.00${ringan && ringan !== kd ? `, sementara ${nw(ringan)} hanya padam ${U.S[ringan].n} kali selama ${fmt(U.S[ringan].tot)} jam` : ''}.${tanpaMalam.length ? ` Sebanyak ${tanpaMalam.length} dari ${n} kelompok wilayah tidak pernah dipadamkan setelah pukul 18.00.` : ''}${GX.length > 1 ? ` Indeks Gini jam padam (0 berarti merata, 1 berarti seluruh beban jatuh pada satu wilayah) tercatat ${daftar(GX.map(x => `${x.gi.toFixed(2).replace('.', ',')} untuk ULP ${x.u}`))}.` : ''} Kriteria pembagian ini tidak pernah diumumkan.`;
  const lampiran = `${situs}?kel=${encodeURIComponent(kd)}`;
  const tutup = `Hormat saya,\n${NAMA}${v('#f-kontak') ? '\n' + v('#f-kontak') : ''}`;
  const TEKS = {
    awal: () => `JUDUL:
${JUDUL}

ISI LAPORAN:
Kepada PT PLN (Persero) UP3 Banjarmasin c.q. ULP ${ulp}
Tembusan: Kementerian ESDM c.q. Ditjen Ketenagalistrikan; Kementerian BUMN/BPI Danantara; Gubernur Kalimantan Selatan; Wali Kota Banjarmasin; DPRD Kota Banjarmasin; Ombudsman Republik Indonesia (Pusat dan Perwakilan Kalimantan Selatan).

Saya ${NAMA}, pelanggan ${v('#f-jenis')} PLN${v('#f-id') ? ` dengan ID pelanggan ${v('#f-id')}` : ''}, beralamat di ${v('#f-alamat') || '[alamat]'}, Banjarmasin. Saya melapor atas nama pribadi dan juga menyuarakan keluhan warga terdampak lainnya, baik pelanggan prabayar maupun pascabayar. Kami membayar listrik dan pajak, sehingga layanan listrik yang andal adalah hak kami, bukan kemurahan hati PLN.

${P.join('\n\n')}

Keadaan ini saya duga bertentangan dengan asas persamaan perlakuan, tidak diskriminatif, dan keterbukaan dalam Pasal 4 UU 25/2009 tentang Pelayanan Publik, serta kewajiban penyelenggara menyediakan sarana pengaduan dan pengelola pengaduan yang kompeten dalam Pasal 36 undang-undang yang sama. Keadaan ini juga mengabaikan hak konsumen atas tenaga listrik yang berkelanjutan dan andal sebagaimana diatur Pasal 29 UU 30/2009 tentang Ketenagalistrikan, hak atas informasi yang benar, hak untuk didengar keluhannya, dan hak atas kompensasi dalam Pasal 4 UU 8/1999 tentang Perlindungan Konsumen, serta kewajiban memenuhi Tingkat Mutu Pelayanan dan memberi kompensasi menurut Permen ESDM 27/2017 jo. 18/2019 jo. 2/2025.

Atas dasar itu, saya menuntut PLN menjawab secara tertulis setiap tuntutan berikut paling lambat 14 hari kerja. ${TP[0]}

${TP[1]}

${TP[2]}

Saya juga memohon kepada Kementerian ESDM, Kementerian BUMN/BPI Danantara, dan DPRD, atas nama pribadi dan mewakili warga yang resah dengan pemadaman bergilir ini, untuk melakukan audit dan kunjungan mendadak secara langsung atas penentuan giliran, penanganan gangguan, dan penggunaan dananya, lalu mengumumkan hasilnya.

Laporan ini adalah pengaduan resmi saya kepada PLN sebagai penyelenggara layanan. Jika dalam 14 hari kerja tidak ada jawaban tertulis yang menanggapi setiap tuntutan, atau jawabannya hanya permintaan maaf dan pernyataan normatif, sikap diam itu akan saya ajukan kepada Ombudsman RI, Pusat maupun Perwakilan Kalimantan Selatan, sebagai bukti bahwa saya telah melapor langsung kepada penyelenggara tetapi tidak mendapat penyelesaian sebagaimana mestinya, sekaligus dasar dugaan maladministrasi berupa pengabaian kewajiban hukum dan penundaan berlarut.

Sebagai lampiran, saya menyertakan grafik dan peta dari ${situs}?kel=${encodeURIComponent(kd)}. Datanya bersumber dari pengumuman resmi PLN di saluran WhatsApp dan dari media lokal yang rutin memuat jadwal pemadaman di Kota Banjarmasin dan Kabupaten Banjar.

Hormat saya,
${NAMA}${v('#f-kontak') ? '\n' + v('#f-kontak') : ''}`,
    tanggapan: () => `JUDUL:
Tanggapan atas Jawaban Laporan ${tiket}: Tuntutan tentang Kriteria Giliran dan Ketimpangan Jam Malam Belum Dijawab

ISI TANGGAPAN:
Terima kasih atas tanggapannya. Namun, tanggapan tersebut belum menjawab satu pun tuntutan dalam laporan saya bernomor ${tiket} tanggal ${tglAwal}, dan tidak menjelaskan pokok aduan, yaitu mengapa beban pemadaman di ULP ${ulp} dibagi tidak merata.

${fakta}

Keterbatasan pasokan menjelaskan perlunya pemadaman, bukan ketimpangan pembagiannya. Jika pengaturan beban dilakukan secara terukur, mohon ukuran dan kriterianya dibuka. Pengalihan ke kanal PLN 123 juga tidak menyelesaikan masalah, karena tidak tertanggapinya pengaduan di kanal-kanal tersebut adalah salah satu pokok laporan saya.

Mohon laporan ini didisposisikan ke PT PLN (Persero) UP3 Banjarmasin dan ULP ${ulp} sebagai unit yang memegang data dan kewenangan penentuan giliran, lalu dijawab tertulis untuk setiap tuntutan. Tanggapan saat ini saya catat sebagai belum menyelesaikan pengaduan, dan bersama tanggapan ini akan menjadi bahan apabila pengaduan saya teruskan kepada Ombudsman RI.

Data lengkap: ${lampiran}

${tutup}`,
    ombudsman: () => `JUDUL:
Pengaduan ke PLN UP3 Banjarmasin Tidak Diselesaikan, Ketimpangan Giliran Pemadaman dan Beban Jam Malam Tidak Dijawab

ISI LAPORAN:
Kepada Ombudsman Republik Indonesia c.q. Perwakilan Kalimantan Selatan.

${identitas} Melalui laporan ini saya mengadukan dugaan maladministrasi oleh PT PLN (Persero) UP3 Banjarmasin, khususnya ULP ${ulp}, berupa pengabaian kewajiban hukum, penundaan berlarut, dan perlakuan yang tidak sama dalam pembagian giliran pemadaman listrik.

Pada ${tglAwal} saya telah menyampaikan pengaduan tertulis kepada PLN melalui SP4N-LAPOR dengan nomor tiket ${tiket}. Pengaduan itu memuat rekap jadwal dari pengumuman resmi PLN beserta tuntutan keterbukaan kriteria giliran per penyulang, rekap frekuensi dan durasi tiap wilayah, rencana aksi dengan tanggal target, realisasi Tingkat Mutu Pelayanan, dan kompensasi. Jawaban yang saya terima tidak menanggapi satu pun tuntutan tersebut.

${fakta}

Saya menduga keadaan ini bertentangan dengan asas persamaan perlakuan, tidak diskriminatif, dan keterbukaan dalam Pasal 4 UU 25/2009 tentang Pelayanan Publik serta kewajiban pengelolaan pengaduan dalam Pasal 36 undang-undang yang sama, dan mengabaikan hak konsumen menurut Pasal 29 UU 30/2009 tentang Ketenagalistrikan dan Pasal 4 UU 8/1999 tentang Perlindungan Konsumen.

Oleh karena itu, saya memohon Ombudsman RI memeriksa laporan ini dan meminta PT PLN (Persero) UP3 Banjarmasin menjawab secara tertulis setiap tuntutan dalam pengaduan saya, terutama kriteria penentuan giliran per penyulang beserta rekap tiap wilayah, rencana aksi dengan penanggung jawab dan tanggal target berakhirnya pemadaman bergilir, serta kompensasi bagi pelanggan terdampak. Saya juga memohon Ombudsman memeriksa penanganan pengaduan saya di SP4N, lalu mengumumkan hasilnya kepada publik.

Sebagai lampiran, saya menyertakan tangkapan layar jawaban PLN di SP4N, teks pengaduan awal, dan rekap grafik serta peta di ${lampiran}.

${tutup}`,
    pemko: () => `Banjarmasin, ${tl(sekarang().iso)} ${sekarang().iso.slice(0, 4)}

Perihal: Permohonan Pembahasan Kriteria Giliran Pemadaman Listrik dan Keterbukaan Jawaban PLN

Kepada Yth.
Wali Kota Banjarmasin
c.q. Bagian Hukum Sekretariat Daerah Kota Banjarmasin
di Banjarmasin

Tembusan: Ketua DPRD Kota Banjarmasin; Ombudsman Republik Indonesia Perwakilan Kalimantan Selatan.

Dengan hormat,

${identitas} Saya menyampaikan terima kasih atas langkah Pemerintah Kota Banjarmasin menyurati PLN terkait pemadaman listrik yang berulang. Namun, ada satu persoalan yang belum tersentuh, yaitu ketidakadilan pembagian giliran pemadaman antarwilayah.

${fakta}

Sehubungan dengan itu, saya memohon Bapak Wali Kota berkenan membahas hal ini dalam koordinasi dengan PLN. Pertama, meminta PLN membuka kriteria penentuan giliran dan jam pemadaman per penyulang, beserta rekap frekuensi dan durasi pemadaman tiap wilayah di Kota Banjarmasin. Kedua, meminta PLN meratakan giliran, khususnya beban jam malam, dan tidak menjadwalkan pemeliharaan pada jam beban puncak. Ketiga, meminta kompensasi bagi seluruh pelanggan terdampak. Saya juga memohon agar jawaban tertulis PLN kepada Pemerintah Kota dapat dibuka kepada publik.

Rekap jadwal, grafik, dan peta pemadaman dapat dibuka di ${lampiran}. Atas perhatian Bapak Wali Kota, saya ucapkan terima kasih.

${tutup}`
  };
  const teks = (TEKS[tipe] || TEKS.awal)();
  $('#teks-lapor').textContent = teks;
  const isi = teks.split(/\n(?:ISI LAPORAN|ISI TANGGAPAN):\n/)[1] || teks;
  $('#hitung-lapor').textContent = `${isi.length.toLocaleString('id-ID')} karakter isi · ${isi.split(/\s+/).filter(Boolean).length.toLocaleString('id-ID')} kata`;
  document.querySelectorAll('.perlu-tiket').forEach(x => x.hidden = !['tanggapan', 'ombudsman'].includes(tipe));
  $('#salin-judul').hidden = tipe === 'pemko';
  const tujuan = tipe === 'ombudsman' ? [CFG.ombudsman_url || 'https://ombudsman.go.id/pengaduan', 'Buka Ombudsman'] : tipe === 'pemko' ? ['', ''] : [CFG.lapor_url || 'https://www.lapor.go.id/', 'Buka lapor.go.id'];
  const tb = $('#ke-lapor'); tb.hidden = !tujuan[0]; if (tujuan[0]) { tb.href = tujuan[0]; tb.textContent = tujuan[1]; }
}

function lapor() {
  ['#f-nama', '#f-id', '#f-alamat', '#f-kontak', '#f-jenis', '#f-dampak-lain', '#f-tipe', '#f-tiket', '#f-tgl-awal'].forEach(id => { const x = store.get(id); if (x) $(id).value = x; });
  const dp = (store.get('dampak') || '').split('|'); document.querySelectorAll('[name="dampak"]').forEach(x => x.checked = dp.includes(x.value));
  $('#form-lapor').addEventListener('input', tulisLaporan); $('#form-lapor').addEventListener('submit', e => e.preventDefault());
  const salin = async (teks, apa) => { try { await navigator.clipboard.writeText(teks); $('#status-salin').textContent = `${apa} tersalin.`; } catch { $('#status-salin').textContent = 'Gagal menyalin; blok teks lalu salin manual.'; } };
  const bagian = () => { const t = $('#teks-lapor').textContent, m = /^JUDUL:\n(.*)\n\n(?:ISI LAPORAN|ISI TANGGAPAN):\n([\s\S]*)$/.exec(t); return m ? {judul: m[1], isi: m[2]} : {judul: '', isi: t}; };
  $('#salin').addEventListener('click', () => salin(bagian().isi, 'Isi'));
  $('#salin-judul').addEventListener('click', () => salin(bagian().judul, 'Judul'));
  $('#salin-semua').addEventListener('click', () => salin($('#teks-lapor').textContent, 'Semua teks'));
  $('#cetak').addEventListener('click', () => { document.body.classList.add('cetak-laporan'); window.print(); setTimeout(() => document.body.classList.remove('cetak-laporan'), 500); });
  $('#hapus-data').addEventListener('click', () => { store.hapus(); ['#f-nama', '#f-id', '#f-alamat', '#f-kontak', '#f-dampak-lain', '#f-tiket', '#f-tgl-awal'].forEach(id => $(id).value = ''); document.querySelectorAll('[name="dampak"]').forEach(x => x.checked = false); tulisLaporan(); wilayahSaya(); $('#status-salin').textContent = 'Data Anda di perangkat ini sudah dihapus.'; });
  $('#unduh').addEventListener('click', () => unduh('laporan-sp4n-lapor.txt', $('#teks-lapor').textContent, 'text/plain'));
  $('#csv').addEventListener('click', () => unduh('jadwal-pemadaman-up3-banjarmasin.csv',
    'ulp,tanggal,mulai,selesai,durasi_jam,jam_malam,kelompok,nama_kelompok,alasan\n' + JALL.flatMap(e => e.kelompok.map(kd =>
      [`"${e.ulp}"`, e.tanggal, e.mulai, e.selesai, e.dur, e.mal, kd, `"${nama(kd)}"`, `"${e.alasan}"`].join(','))).join('\n'), 'text/csv'));
}
function isiPilihanLapor() {
  const sel = $('#f-kel'), k = store.get('kel');
  const ks = KALL.map(g => g.kode).filter(kd => JALL.some(e => e.kelompok.includes(kd)));
  sel.innerHTML = ks.map(kd => `<option value="${esc(kd)}">${esc(kd)} · [${esc(SINGKAT[ulpDari(kd)] || '')}] ${esc(nama(kd))}</option>`).join('');
  if (k && ks.includes(k)) sel.value = k;
  tulisLaporan();
}

function unduh(fn, isi, tipe) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([isi], {type: tipe + ';charset=utf-8'})); a.download = fn;
  document.body.appendChild(a); a.click(); a.remove();
}

function gangguanRender() {
  $('#gangguan').innerHTML = GANGGUAN.map(g => `<article><b>${esc(tgl(g.tanggal))} · ULP ${esc(g.ulp)} · ${esc(g.jenis)}</b>
    <p>Penyebab menurut PLN: ${esc(g.penyebab)}. Wilayah: ${esc(g.wilayah)}.</p><p class="muted">${esc(g.catatan)} Sumber: ${esc(g.sumber)}${g.poster ? ` · <a href="${esc(amanUrl(g.poster))}">tangkapan layar</a>` : ''}</p></article>`).join('');
}

function berita(br) {
  gangguanRender();
  const info = $('#berita-info'), ol = $('#daftar-berita'), q = $('#qb'), lagi = $('#berita-lagi');
  if (!br || !br.berita?.length) { info.textContent = 'Berita belum tersedia. Jalankan alat/ambil_berita.py atau aktifkan GitHub Actions (lihat README).'; return; }
  const rel = iso => { if (!iso) return ''; const m = (Date.now() - new Date(iso)) / 6e4;
    return m < 60 ? `${Math.max(1, Math.round(m))} menit lalu` : m < 1440 ? `${Math.round(m / 60)} jam lalu` : new Date(iso).toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'}); };
  info.textContent = `${br.berita.length} berita dari Google News, ANTARA, RRI, dan media lokal · diperbarui otomatis ${rel(br.diperbarui)}. Judul dan isi milik media masing-masing.`;
  let n = innerWidth < 700 ? 10 : 25;
  const tampil = () => { const t = norm(q.value), list = br.berita.filter(b => !t || norm(b.judul + ' ' + b.sumber).includes(t));
    ol.innerHTML = list.slice(0, n).map(b => `<li><time datetime="${esc(b.terbit || '')}">${esc(rel(b.terbit))}</time><div>${/jadwal pemadaman|jadwal padam|pemadaman bergilir/i.test(b.judul) ? '<span class="tag">jadwal</span>' : ''}<a href="${esc(amanUrl(b.url))}" rel="noopener noreferrer" target="_blank">${esc(b.judul)}</a><small>${esc(b.sumber)}</small></div></li>`).join('') || '<li><span></span><span class="muted">Tidak ada yang cocok.</span></li>';
    lagi.hidden = list.length <= n; };
  q.addEventListener('input', () => { n = 25; tampil(); }); lagi.addEventListener('click', () => { n += 25; tampil(); }); tampil();
}

function lencana() {
  const ks = urut().filter(k => ST[k].ev.some(e => e.jenis !== 'darurat')); if (!ks.length) return;
  const by = f => ks.slice().sort((a, b) => f(b) - f(a))[0];
  const malam = by(k => ST[k].mal), sering = by(k => ST[k].n), aman = by(k => -ST[k].tot), siang = by(k => ST[k].tot - ST[k].mal);
  const kantorLibur = ks.filter(k => ST[k].ev.length && ST[k].ev.every(e => [0, 6].includes(new Date(e.tanggal + 'T00:00').getDay())));
  const L = [
    ['Piala Lilin Emas', malam, `${fmt(ST[malam].mal)} jam gelap di jam makan malam. Selamat, keluarga Anda kini mahir makan sambil meraba.`],
    ['Pelanggan Setia Gelap', sering, `${ST[sering].n} kali padam. Loyalitas yang tidak pernah Anda minta.`],
    ['Penghargaan Zona Nyaman', aman, `Hanya ${fmt(ST[aman].tot)} jam. Entah beruntung, entah prioritas; kriterianya belum diumumkan PLN.`],
    ['Juara Siang Bolong', siang, `${fmt(ST[siang].tot - ST[siang].mal)} jam padam saat jam kerja. Kipas angin kantor ikut libur.`],
    ...kantorLibur.map(k => ['Padam Saat Kantor Libur', k, `Semua ${ST[k].n} jadwal padamnya jatuh di Sabtu/Minggu. Hari kerja aman tenteram.`])
  ];
  $('#lencana').innerHTML = L.map(([j, k, t]) => `<div><b>${esc(j)}</b><span>${esc(k)} · ${esc(tagULP(k) + nama(k))}</span><p>${esc(t)}</p></div>`).join('');
}

function isiPilihanGim() {
  const sel = $('#g-kel'), simpan = store.get('kel') || sel.value;
  const ks = KALL.map(g => g.kode).filter(kd => JALL.some(e => e.kelompok.includes(kd)));
  sel.innerHTML = ks.map(kd => `<option value="${esc(kd)}">${esc(kd)} · ${esc(nama(kd))}</option>`).join('');
  if (ks.includes(simpan)) sel.value = simpan;
}

function gim() {
  const hasil = $('#g-hasil'), rekorEl = $('#g-rekor');
  const rekor = kd => Number(store.get('rekor-' + kd + '-' + $('#g-tingkat').value) || 0);
  const tulisRekor = () => { const kd = $('#g-kel').value; rekorEl.textContent = kd ? `Rekor Anda untuk ${kd} (${$('#g-tingkat').value}): ${rekor(kd)} poin` : ''; };
  $('#g-kel').addEventListener('change', tulisRekor);
  $('#g-tingkat').value = store.get('g-tingkat') || 'normal'; $('#g-bisu').checked = store.get('g-bisu') === '1';
  $('#g-tingkat').addEventListener('change', () => { store.set('g-tingkat', $('#g-tingkat').value); tulisRekor(); });
  $('#g-bisu').addEventListener('change', () => store.set('g-bisu', $('#g-bisu').checked ? '1' : '0'));
  const G = window.GimArcade({canvas: $('#g-kanvas'), events: [], tgl, tingkat: () => $('#g-tingkat').value, bisu: () => $('#g-bisu').checked, onSelesai(r) {
    const kd = $('#g-kel').value, baru = r.skor > rekor(kd); if (baru) store.set('rekor-' + kd + '-' + $('#g-tingkat').value, r.skor); tulisRekor();
    const teks = r.kalah
      ? `Malam ${r.level} dari ${r.total}: ${r.korban} kepanasan dan pindah tidur ke teras. Skor ${r.skor}.`
      : `Bertahan ${r.total} malam pemadaman dengan skor ${r.skor}. Sertifikat Pejuang Gelap diterbitkan oleh warga, bukan oleh PLN.`;
    hasil.innerHTML = `<b>${r.kalah ? 'Permainan berakhir' : 'Semua malam terlewati'}${baru ? ' · REKOR BARU' : ''}</b><p>${esc(teks)}</p>
      <p class="g-statistik">${r.tepuk} nyamuk ditepuk · ${r.ambil} barang diambil · ${r.gigit} gigitan · kombo tertinggi ×${r.comboMaks.toFixed(1).replace('.', ',')} · tingkat ${esc($('#g-tingkat').value)}</p>
      <p class="muted">Level berdasarkan jadwal asli ${esc(nama(kd))}. Ingin hasil nyata, bukan poin? Kirim laporan di bawah.</p>
      <div class="aksi"><button type="button" id="g-ulang">Main lagi</button><button type="button" class="ghost" id="g-salin">Salin skor</button><a class="btn ghost" href="#lapor">Buat laporan SP4N</a></div>`;
    hasil.hidden = false;
    $('#g-ulang').addEventListener('click', () => $('#g-mulai').click());
    $('#g-salin').addEventListener('click', async () => { try { await navigator.clipboard.writeText(`${teks} #PantauPLNBanjarmasin`); $('#g-salin').textContent = 'Tersalin'; } catch {} });
  }});
  $('#g-mulai').addEventListener('click', () => {
    const kd = $('#g-kel').value, evs = JALL.filter(e => e.kelompok.includes(kd));
    if (!evs.length) return;
    store.set('kel', kd); hasil.hidden = true;
    G.mulai(evs); $('#g-kanvas').scrollIntoView({block: 'center', behavior: 'smooth'});
  });
  tulisRekor();
}

function gini(xs) { const v = xs.slice().sort((a, b) => a - b), n = v.length, S = v.reduce((a, b) => a + b, 0); if (n < 2 || !S) return 0;
  return v.reduce((a, x, i) => a + (2 * (i + 1) - n - 1) * x, 0) / (n * S); }
function ketimpangan() {
  const per = ULPS().filter(u => F.ulp === 'semua' || u === F.ulp).map(u => {
    const ks = urut().filter(k => ulpDari(k) === u && ST[k].ev.some(e => e.jenis !== 'darurat'));
    const tot = ks.map(k => ST[k].tot), mal = ks.reduce((a, k) => a + ST[k].mal, 0), t = tot.reduce((a, b) => a + b, 0);
    const tanpa = ks.filter(k => ST[k].mal === 0).length;
    return [`ULP ${u}`, gini(tot).toFixed(2).replace('.', ','), `Gini jam padam · ${ks.length} kelompok · ${t ? Math.round(mal / t * 100) : 0}% malam · ${tanpa} kelompok tak pernah padam malam`];
  });
  $('#ketimpangan').innerHTML = per.map(([a, b, c]) => `<div><span>${esc(a)}</span><b>${esc(b)}</b><span>${esc(c)}</span></div>`).join('');
}
function tren() {
  const s = $('#tren'), hari = [...new Set(J.map(e => e.tanggal))].sort(), us = ULPS().filter(u => F.ulp === 'semua' || u === F.ulp);
  const WARNA = {'Lambung Mangkurat': 'var(--ink)', 'Ahmad Yani': '#a8a39a'};
  const d = hari.map(h => us.map(u => J.filter(e => e.tanggal === h && e.ulp === u).reduce((a, e) => a + e.dur * e.kelompok.length, 0)));
  $('#tren-leg').innerHTML = us.map(u => `<span><i style="background:${WARNA[u] || '#888'}"></i>ULP ${esc(u)}</span>`).join('');
  if (tren.ro) tren.ro.disconnect();
  const draw = () => { const W = s.clientWidth, H = s.clientHeight, pl = 34, pb = 26, m = Math.max(1, ...d.map(r => r.reduce((a, b) => a + b, 0))), bw = (W - pl) / Math.max(1, hari.length);
    s.innerHTML = d.map((r, i) => { let y = H - pb; return r.map((v, j) => { const bh = (H - pb - 10) * v / m; y -= bh;
        return `<rect x="${pl + i * bw + 2}" y="${y}" width="${Math.max(1, bw - 4)}" height="${bh}" fill="${WARNA[us[j]] || '#888'}"><title>${tglPendek(hari[i])} · ULP ${us[j]}: ${fmt(v)} jam-kelompok</title></rect>`; }).join('')
      + (i % Math.ceil(hari.length / (W < 520 ? 6 : 14)) === 0 ? `<text x="${pl + i * bw + 2}" y="${H - 8}" font-size="12" fill="currentColor">${tglPendek(hari[i])}</text>` : ''); }).join('')
      + `<text x="0" y="14" font-size="12" fill="currentColor">${fmt(m)}</text><line x1="${pl}" x2="${W}" y1="${H - pb}" y2="${H - pb}" stroke="currentColor"/>`; };
  tren.ro = new ResizeObserver(draw); tren.ro.observe(s);
}

function giniTeks(ulp) {
  const nilai = u => { const S = {}; JALL.filter(e => e.ulp === u && e.jenis !== 'darurat').forEach(e => e.kelompok.forEach(k => S[k] = (S[k] || 0) + e.dur)); return gini(Object.values(S)); };
  const lain = ULPS().filter(u => u !== ulp), g = nilai(ulp);
  return `\n6. Ketimpangan pembagian jam padam di ULP ${ulp}: indeks Gini ${g.toFixed(2)} (0 = merata, 1 = seluruh beban pada satu wilayah)` +
    (lain.length ? `, dibanding ${lain.map(u => `ULP ${u} ${nilai(u).toFixed(2)}`).join(', ')}, padahal sama-sama di bawah UP3 Banjarmasin dan menghadapi defisit pasokan yang sama.` : '.');
}
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));

function diDalam(pt, geom) {
  const cincin = r => { let ada = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) ada = !ada; } return ada; };
  const poli = p => cincin(p[0]) && !p.slice(1).some(cincin);
  return geom.type === 'Polygon' ? poli(geom.coordinates) : geom.coordinates.some(poli);
}
function lokasiSaya() {
  const btn = $('#pakai-lokasi'), info = $('#lokasi-info');
  btn.addEventListener('click', () => {
    if (!navigator.geolocation) { info.textContent = 'Browser ini tidak mendukung lokasi.'; return; }
    info.textContent = 'Mencari lokasi…';
    navigator.geolocation.getCurrentPosition(pos => {
      const pt = [pos.coords.longitude, pos.coords.latitude], f = (KEL?.features || []).find(x => diDalam(pt, x.geometry));
      const dekat = KALL.filter(g => g.titik).map(g => ({g, d: Math.hypot((g.titik[0] - pt[0]) * 111, (g.titik[1] - pt[1]) * 111)})).sort((a, b) => a.d - b.d).slice(0, 3);
      if (map) L.circleMarker([pt[1], pt[0]], {radius: 8, color: '#fff', weight: 3, fillColor: '#2b6cb0', fillOpacity: 1}).addTo(map).bindPopup('Lokasi Anda');
      if (!f && dekat[0].d > 8) { info.textContent = 'Lokasi Anda di luar wilayah yang dipantau situs ini.'; return; }
      const kk = [...new Set([...dekat.filter(x => x.d <= 1.5).map(x => x.g.kode), ...(f ? f.properties.kelompok : [])])];
      info.textContent = f ? `Anda di ${f.properties.jenis || 'Kel.'} ${f.properties.nama}, Kec. ${f.properties.kecamatan}.` : 'Kelurahan tidak terdeteksi.';
      info.textContent += kk.length ? ` Kemungkinan dilayani kelompok ${kk.join(', ')} (terdekat lebih dulu). Pastikan dengan nama jalan/komplek di kartu.` : ` Kelompok terdekat: ${dekat.map(x => `${x.g.kode} (${x.d.toFixed(1)} km)`).join(', ')}.`;
      const cand = kk.length ? kk : dekat.map(x => x.g.kode);
      $('#hasil-cari').innerHTML = cand.filter(kd => KALL.find(g => g.kode === kd)).map(kd => kartu(kd, [])).join('');
    }, err => { info.textContent = err.code === 1 ? 'Izin lokasi ditolak. Ketik nama jalan Anda saja.' : 'Lokasi tidak didapat. Ketik nama jalan Anda saja.'; }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 300000});
  });
}

// ===== Gambar rapor wilayah 1080x1350 untuk dibagikan ke WA/IG =====
async function raporGambar(kd, tombol) {
  const ev = JALL.filter(e => e.kelompok.includes(kd)); if (!ev.length) return;
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  try { await document.fonts.ready; } catch {}
  const F = (w, px) => `${w} ${px}px Archivo, system-ui, sans-serif`;
  const tot = ev.reduce((a, e) => a + e.dur, 0), mal = ev.reduce((a, e) => a + e.mal, 0);
  const bungkus = (t, maks, px, w) => { x.font = F(w, px); const kata = t.split(' '), baris = []; let b = '';
    kata.forEach(k => { const c2 = b ? b + ' ' + k : k; if (x.measureText(c2).width > maks && b) { baris.push(b); b = k; } else b = c2; }); if (b) baris.push(b); return baris; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#e4002b'; x.fillRect(0, 0, W, 18);
  x.fillStyle = '#111'; x.font = F(800, 34); x.fillText('Pantau PLN', 72, 92); x.fillStyle = '#e4002b'; x.fillText('Banjarmasin', 72 + x.measureText('Pantau PLN ').width, 92);
  x.fillStyle = '#555'; x.font = F(500, 28); x.fillText(`Kelompok ${kd} · ULP ${ulpDari(kd)}`, 72, 150);
  let y = 214; x.fillStyle = '#111';
  bungkus(daftarKata(nama(kd).split(' / ')), W - 144, 58, 800).slice(0, 3).forEach(b => { x.font = F(800, 58); x.fillText(b, 72, y); y += 66; });
  y += 30; x.fillStyle = '#111'; x.fillRect(72, y, W - 144, 4); y += 90;
  const kpi = [[`${ev.length}×`, 'padam'], [fmt(tot), 'jam padam'], [`${tot ? Math.round(mal / tot * 100) : 0}%`, 'di malam hari']];
  kpi.forEach(([a, b], i) => { const kx = 72 + i * 320; x.fillStyle = i === 2 ? '#e4002b' : '#111'; x.font = F(800, 84); x.fillText(a, kx, y); x.fillStyle = '#555'; x.font = F(500, 26); x.fillText(b, kx, y + 42); });
  y += 110;
  // jalur 24 jam per kejadian (paling baru di atas)
  const L = 250, R = W - 72, lebar = R - L, daftar = ev.slice(-12).reverse(), tinggi = Math.min(48, Math.floor((H - y - 170) / Math.max(daftar.length, 1)));
  x.font = F(500, 20); x.fillStyle = '#777'; [0, 6, 12, 18, 24].forEach(h => x.fillText(`${String(h).padStart(2, '0')}.00`, L + lebar * h / 24 - 26, y));
  if (ev.length > 12) { x.fillStyle = '#777'; x.fillText('12 terbaru', 72, y); }
  y += 16;
  daftar.forEach((e, i) => { const yy = y + i * tinggi;
    x.fillStyle = '#f2f2ef'; x.fillRect(L, yy, lebar, tinggi - 10); x.fillStyle = '#e4002b'; x.globalAlpha = .08; x.fillRect(L + lebar * 18 / 24, yy, lebar * 6 / 24, tinggi - 10); x.globalAlpha = 1;
    const a = Math.min(e.a, 24), b = Math.min(e.b, 24);
    if (a < 18) { x.fillStyle = '#555'; x.fillRect(L + lebar * a / 24, yy, lebar * (Math.min(b, 18) - a) / 24, tinggi - 10); }
    if (b > 18) { x.fillStyle = '#e4002b'; x.fillRect(L + lebar * Math.max(a, 18) / 24, yy, lebar * (b - Math.max(a, 18)) / 24, tinggi - 10); }
    x.fillStyle = '#111'; x.font = F(600, 22); x.fillText(tgl(e.tanggal), 72, yy + tinggi / 2 + 2); });
  x.fillStyle = '#555'; x.font = F(500, 24);
  x.fillText(`Sejak ${tgl(ev[0].tanggal)} · sumber: pengumuman resmi PLN`, 72, H - 96);
  x.fillStyle = '#111'; x.font = F(700, 26); x.fillText(location.host + location.pathname.replace(/\/$/, '') + `/?kel=${kd}`, 72, H - 54);
  c.toBlob(async blob => {
    const file = new File([blob], `pantau-pln-${kd}.png`, {type: 'image/png'});
    if (navigator.canShare?.({files: [file]}) && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({files: [file], title: 'Rekap padam ' + nama(kd)}); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (tombol) tombol.textContent = 'Gambar diunduh';
  }, 'image/png');
}
const daftarKata = a => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + (a.length > 2 ? ', dan ' : ' dan ') + a[a.length - 1];

// ===== Lapor padam warga: kiriman ke Apps Script milik pengelola (config.json: laporan_warga_url) =====
let WARGA = [];
function warga() {
  const url = CFG.laporan_warga_url;
  if (!url || !/^https:\/\/script\.google\.com\//.test(url)) return;   // fitur mati bila belum dipasang
  $('#warga').hidden = false;
  const sel = $('#w-kel');
  sel.innerHTML = KALL.filter(g => JALL.some(e => e.kelompok.includes(g.kode))).map(g => `<option value="${esc(g.kode)}">${esc(g.kode)} · ${esc(nama(g.kode))}</option>`).join('');
  if (store.get('kel')) sel.value = store.get('kel');
  let dev = store.get('perangkat'); if (!dev) { dev = Array.from(crypto.getRandomValues(new Uint8Array(6)), b => b.toString(16).padStart(2, '0')).join(''); store.set('perangkat', dev); }
  $('#form-warga').addEventListener('submit', async ev => {
    ev.preventDefault();
    const status = ev.submitter?.dataset.status || 'padam';
    const kunciW = 'w-terakhir-' + status;
    if (Date.now() - Number(store.get(kunciW) || 0) < 10 * 60e3) { $('#w-status').textContent = 'Terima kasih, laporan Anda sudah tercatat. Kirim lagi setelah 10 menit.'; return; }
    $('#w-status').textContent = 'Mengirim...';
    try {
      await fetch(url, {method: 'POST', mode: 'no-cors', body: new URLSearchParams({kelompok: sel.value, status, perangkat: dev, hp: $('#w-hp').value})});
      store.set(kunciW, String(Date.now()));
      WARGA.push({w: new Date().toISOString(), k: sel.value, s: status, d: dev.slice(0, 6)}); wargaRingkas();
      $('#w-status').textContent = status === 'padam' ? 'Tercatat: padam. Tekan "Sudah menyala" saat listrik kembali.' : 'Tercatat: sudah menyala.';
    } catch { $('#w-status').textContent = 'Gagal mengirim. Periksa koneksi lalu coba lagi.'; }
  });
  const muat = () => fetch(url).then(r => r.json()).then(d => { WARGA = Array.isArray(d.laporan) ? d.laporan : []; wargaRingkas(); }).catch(() => {});
  muat(); setInterval(muat, 5 * 60e3);
}
function wargaRingkas() {
  // per kelompok, 6 jam terakhir: berapa perangkat berbeda melapor padam, dan apakah ada jadwal yang menaunginya
  const batas = Date.now() - 6 * 3600e3, per = {};
  WARGA.filter(x => Date.parse(x.w) >= batas && /^(?:[A-M]|Y[1-9])$/.test(x.k)).sort((a, b) => a.w.localeCompare(b.w)).forEach(x => {
    const p = per[x.k] ||= {padam: new Set(), nyala: new Set(), akhir: x.w, akhirS: x.s};
    p[x.s === 'nyala' ? 'nyala' : 'padam'].add(x.d); p.akhir = x.w; p.akhirS = x.s;
  });
  const terjadwal = (kd, iso) => { const t = new Date(iso), d = t.toLocaleDateString('sv-SE'), j = t.getHours() + t.getMinutes() / 60;
    return JALL.some(e => e.tanggal === d && e.kelompok.includes(kd) && j >= e.a - 0.5 && j <= e.b + 0.5); };
  const baris = Object.entries(per).filter(([, p]) => p.padam.size).sort((a, b) => b[1].padam.size - a[1].padam.size).map(([kd, p]) => {
    const jam = new Date(p.akhir).toLocaleTimeString('id-ID', {hour: '2-digit', minute: '2-digit'}).replace(':', '.');
    const luar = !terjadwal(kd, p.akhir);
    return `<li><div><b>${esc(kd)}</b> · ${esc(nama(kd))}</div><span>${p.padam.size} perangkat melapor padam${p.nyala.size ? `, ${p.nyala.size} melapor sudah menyala` : ''} · terakhir ${esc(jam)}</span>${luar ? '<em class="luar">di luar jadwal</em>' : '<em>sesuai jadwal</em>'}</li>`;
  });
  $('#w-ringkas').innerHTML = baris.length ? `<h4>Laporan warga 6 jam terakhir</h4><ul class="w-list">${baris.join('')}</ul><p class="muted">Laporan warga belum diverifikasi. "Di luar jadwal" berarti tidak ada jadwal PLN yang tercatat untuk kelompok itu pada jam tersebut.</p>` : '<p class="muted">Belum ada laporan warga dalam 6 jam terakhir.</p>';
}
}
