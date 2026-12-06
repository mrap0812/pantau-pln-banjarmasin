// Cek wilayah: pencarian, kartu wilayah, lokasi, gambar rapor untuk dibagikan.
import {D, $, esc, fmt, tgl, jm, norm, amanUrl, store, nama, ulpDari, sekarang, diDalam, daftarKata, muatKel, pada, siarkan} from './inti.js';
import {buka} from './navigasi.js';

let indeks;
function indeksCari() {
  if (indeks && indeks.grup === D.K && indeks.geo === D.KEL) return indeks.baris;
  const kelPer = {};
  (D.KEL?.features || []).forEach(f => f.properties.kelompok.forEach(kd => (kelPer[kd] ||= []).push(f.properties.nama)));
  const baris = D.K.map(g => ({g, kel: kelPer[g.kode] || [], hay: norm([g.nama, g.teks, ...(g.jalan || []), ...(g.jalan_bersama || []), ...(kelPer[g.kode] || [])].join(' '))}));
  for (const x of baris) x.kata = [...new Set(x.hay.split(' '))];
  indeks = {grup:D.K, geo:D.KEL, baris};
  return baris;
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

export function kartu(kd, kel) {
  const ev = D.J.filter(e => e.kelompok.includes(kd)), g = D.K.find(x => x.kode === kd);
  const s = {n: ev.length, tot: ev.reduce((a, e) => a + e.dur, 0), mal: ev.reduce((a, e) => a + e.mal, 0), ev};
  return `<article class="kartu"><h2 class="h3">${esc(kd)} · ${esc(g.nama)}</h2><p class="teks">ULP ${esc(g.ulp || 'Lambung Mangkurat')}${ev.length ? ` · dalam filter sejak ${esc(tgl(ev[0].tanggal))}` : ''}</p>
  <div class="angka"><span><b>${s.n}×</b> sesi</span><span><b>${fmt(s.tot)}</b> jam</span><span><b style="color:var(--red)">${s.tot ? Math.round(s.mal / s.tot * 100) : 0}%</b> di malam hari</span></div>
  ${(D.sinkron?.sebagian || []).filter(x=>x.kelompok===kd).slice(0,3).map(x=>
    `<p><b>Perlu konfirmasi wilayah</b> · ${esc(x.tanggal)} ${esc(x.jam)} WITA. ${esc(x.rincian)}. <a href="${esc(amanUrl(x.url))}" target="_blank" rel="noopener noreferrer">Periksa berita</a></p>`).join('')}
  ${pola(s.ev)}
  <p class="teks">${esc(g.teks)}${kel.length ? `<br>Kelurahan (perkiraan): ${esc(kel.join(', '))}` : ''}</p>
  <p class="muted">Jadwal terbaru di atas · estimasi WITA</p><ul class="daftar">${[...s.ev].reverse().map(e => `<li class="${e.mal ? 'm' : ''}">${esc(tgl(e.tanggal))} · ${esc(jm(e.mulai))}-${esc(jm(e.selesai))}${e.jenis === 'darurat' ? ' · padam darurat' : ''}${e.poster ? ` · <a href="${esc(amanUrl(e.poster))}" rel="noopener noreferrer" target="_blank">poster PLN</a>` : ''}${e.sumber_url ? ` · <a href="${esc(amanUrl(e.sumber_url))}" rel="noopener noreferrer" target="_blank">sumber berita</a>` : ''}</li>`).join('')}</ul>
  <p><a class="btn ghost" href="#lapor" data-pilih="${esc(kd)}">Buat laporan untuk wilayah ini</a><button type="button" class="ghost bagikan" data-simpan="${esc(kd)}">${store.get('kel') === kd ? 'Wilayah saya ✓' : 'Jadikan wilayah saya'}</button><button type="button" class="ghost bagikan" data-bagi="${esc(kd)}">Bagikan</button><button type="button" class="ghost bagikan" data-peta="${esc(kd)}">Lihat di peta</button>${g.titik ? `<button type="button" class="ghost bagikan" data-cuaca-kel="${esc(kd)}">Cuaca terdekat</button>` : ''}<button type="button" class="ghost bagikan" data-gambar="${esc(kd)}">Gambar untuk dibagikan</button></p></article>`;
}

function cariCepat() {
  const f = $('#cari-cepat'), i = $('#q-cepat'); if (!f) return;
  f.addEventListener('submit', ev => { ev.preventDefault(); const q = $('#q'); q.value = i.value; q.dispatchEvent(new Event('input')); buka('cek'); });
}
function jarakEdit(a, b) {
  const m = a.length, n = b.length, d = Array.from({length: m + 1}, (_, i) => [i, ...Array(n).fill(0)]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[m][n];
}

let lokasi = null;
function tampilLokasi() {
  const cocok = lokasi.filter(kd => D.K.some(g => g.kode === kd));
  $('#jumlah-hasil').textContent = cocok.length ? '' : 'Wilayah terdekat di luar filter. Pilih Semua ULP.';
  $('#hasil-cari').innerHTML = cocok.map(kd => kartu(kd, [])).join('');
}

function cari() {
  const q = $('#q'), out = $('#hasil-cari');
  const run = () => {
    store.set('q', q.value);
    const info = $('#jumlah-hasil');
    info.textContent = '';
    const kodeQ = /^kode:(\w+)$/i.exec(q.value.trim()), t = kodeQ ? 'xxx' : norm(q.value);
    if (t.length < 3) {
      out.innerHTML = '';
      if (t) info.textContent = 'Ketik minimal 3 karakter untuk mencari wilayah.';
      return;
    }
    const idx = indeksCari();
    const kata = t.split(' ');
    let hit = kodeQ ? idx.filter(x => x.g.kode.toLowerCase() === kodeQ[1].toLowerCase()) : idx.filter(x => kata.every(w => /^\d+$/.test(w) ? x.kata.includes(w) : x.hay.includes(w))), kira = false;
    if (!hit.length && !kodeQ && kata.some(w => w.length >= 3)) {
      // salah ketik ringan: tiap kata boleh berbeda 1 huruf (kata ≥ 5 huruf boleh 2) dari kata di daftar wilayah
      const dekat = (w, h) => h.some(x => x.startsWith(w) || (Math.abs(x.length - w.length) <= 2 && jarakEdit(w, x) <= (w.length >= 5 ? 2 : 1)));
      hit = idx.filter(x => kata.every(w => /^\d+$/.test(w) ? x.kata.includes(w) : w.length < 3 || dekat(w, x.kata))); kira = hit.length > 0;
    }
    out.innerHTML = hit.length ? (kira ? '<p class="muted">Tidak ada yang persis sama; ini hasil yang ejaannya mirip.</p>' : '') + hit.map(x => kartu(x.g.kode, x.kel)).join('')
      : `<p class="muted">Tidak ditemukan pada pengumuman yang tercatat untuk pilihan ULP ini. Coba pilih "Semua ULP"; bila tetap kosong, wilayah Anda mungkin dilayani ULP lain atau belum pernah masuk jadwal.</p>`;
    info.textContent = hit.length + ' kelompok wilayah ditemukan' + (kira ? ' berdasarkan kemiripan ejaan.' : '.');
  };
  q.addEventListener('input', () => { lokasi = null; run(); });
  q.value = store.get('q') || ''; run();
  document.addEventListener('click', async ev => {
    const pt = ev.target.closest('[data-peta]'); if (pt) { const m = await buka('peta'); m?.sorotKelompok(pt.dataset.peta); }
    const gb = ev.target.closest('[data-gambar]'); if (gb) raporGambar(gb.dataset.gambar, gb);
    const a = ev.target.closest('[data-pilih]'); if (a) { store.set('kel', a.dataset.pilih); siarkan('kel', a.dataset.pilih); }
    const sv = ev.target.closest('[data-simpan]'); if (sv) { store.set('kel', sv.dataset.simpan); sv.textContent = 'Wilayah saya ✓'; siarkan('kel', sv.dataset.simpan); }
    const b = ev.target.closest('[data-bagi]'); if (b) { const u = location.origin + location.pathname + '?kel=' + encodeURIComponent(b.dataset.bagi) + '#cek';
      if (navigator.share && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({title: 'Jadwal padam ' + nama(b.dataset.bagi), text: 'Cek jadwal dan rekap pemadaman listrik wilayah ini:', url: u}); return; } catch (e) { if (e.name === 'AbortError') return; } }
      try { await navigator.clipboard.writeText(u); b.textContent = 'Tautan tersalin'; } catch { b.textContent = u; } }
  });
  const pk = new URLSearchParams(location.search).get('kel'), g = pk && D.KALL.find(x => x.kode === pk);
  if (g) { q.value = 'kode:' + g.kode; store.set('kel', pk); if (D.F.ulp !== 'semua' && D.F.ulp !== (g.ulp || 'Lambung Mangkurat')) { D.F.ulp = 'semua'; $('#f-ulp').value = 'semua'; } }
}

function lokasiSaya() {
  const btn = $('#pakai-lokasi'), info = $('#lokasi-info');
  btn.addEventListener('click', async () => {
    if (!navigator.geolocation) { info.textContent = 'Browser ini tidak mendukung lokasi.'; return; }
    info.textContent = 'Mencari lokasi…'; await muatKel();
    navigator.geolocation.getCurrentPosition(pos => {
      const pt = [pos.coords.longitude, pos.coords.latitude], f = (D.KEL?.features || []).find(x => diDalam(pt, x.geometry));
      const dekat = D.KALL.filter(g => g.titik).map(g => ({g, d: Math.hypot((g.titik[0] - pt[0]) * 111, (g.titik[1] - pt[1]) * 111)})).sort((a, b) => a.d - b.d).slice(0, 3);
      if (!f && (!dekat.length || dekat[0].d > 8)) { info.textContent = 'Lokasi Anda di luar wilayah yang dipantau situs ini.'; return; }
      const kk = [...new Set([...dekat.filter(x => x.d <= 1.5).map(x => x.g.kode), ...(f ? [...f.properties.kelompok, ...(f.properties.sebagian || [])] : [])])];
      info.textContent = f ? `Anda di ${f.properties.jenis || 'Kel.'} ${f.properties.nama}, Kec. ${f.properties.kecamatan}.` : 'Kelurahan tidak terdeteksi.';
      info.textContent += kk.length ? ` Kemungkinan dilayani kelompok ${kk.join(', ')} (terdekat lebih dulu). Pastikan dengan nama jalan/komplek di kartu.` : ` Kelompok terdekat: ${dekat.map(x => `${x.g.kode} (${x.d.toFixed(1)} km)`).join(', ')}.`;
      lokasi = kk.length ? kk : dekat.map(x => x.g.kode);
      tampilLokasi();
    }, err => { info.textContent = err.code === 1 ? 'Izin lokasi ditolak. Ketik nama jalan Anda saja.' : 'Lokasi tidak didapat. Ketik nama jalan Anda saja.'; }, {enableHighAccuracy: true, timeout: 15000, maximumAge: 300000});
  });
}

// ===== Gambar rapor wilayah 1080x1350 untuk dibagikan ke WA/IG =====
async function raporGambar(kd, tombol) {
  const ev = D.J.filter(e => e.kelompok.includes(kd)); if (!ev.length) return;
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  try { await document.fonts.ready; } catch {}
  const FN = (w, px) => `${w} ${px}px Archivo, system-ui, sans-serif`;
  const tot = ev.reduce((a, e) => a + e.dur, 0), mal = ev.reduce((a, e) => a + e.mal, 0);
  const bungkus = (t, maks, px, w) => { x.font = FN(w, px); const kata = t.split(' '), baris = []; let b = '';
    kata.forEach(k => { const c2 = b ? b + ' ' + k : k; if (x.measureText(c2).width > maks && b) { baris.push(b); b = k; } else b = c2; }); if (b) baris.push(b); return baris; };
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H); x.fillStyle = '#e4002b'; x.fillRect(0, 0, W, 18);
  x.fillStyle = '#111'; x.font = FN(800, 34); x.fillText('Pantau PLN', 72, 92); x.fillStyle = '#e4002b'; x.fillText('Banjarmasin', 72 + x.measureText('Pantau PLN ').width, 92);
  x.fillStyle = '#555'; x.font = FN(500, 28); x.fillText(`Kelompok ${kd} · ULP ${ulpDari(kd)}`, 72, 150);
  let y = 214; x.fillStyle = '#111';
  bungkus(daftarKata(nama(kd).split(' / ')), W - 144, 58, 800).slice(0, 3).forEach(b => { x.font = FN(800, 58); x.fillText(b, 72, y); y += 66; });
  y += 30; x.fillStyle = '#111'; x.fillRect(72, y, W - 144, 4); y += 90;
  const kpi = [[`${ev.length}×`, 'padam'], [fmt(tot), 'jam padam'], [`${tot ? Math.round(mal / tot * 100) : 0}%`, 'di malam hari']];
  kpi.forEach(([a, b], i) => { const kx = 72 + i * 320; x.fillStyle = i === 2 ? '#e4002b' : '#111'; x.font = FN(800, 84); x.fillText(a, kx, y); x.fillStyle = '#555'; x.font = FN(500, 26); x.fillText(b, kx, y + 42); });
  y += 110;
  // jalur 24 jam per kejadian (paling baru di atas)
  const L = 250, R = W - 72, lebar = R - L, daftar = ev.slice(-12).reverse(), tinggi = Math.min(48, Math.floor((H - y - 170) / Math.max(daftar.length, 1)));
  x.font = FN(500, 20); x.fillStyle = '#777'; [0, 6, 12, 18, 24].forEach(h => x.fillText(`${String(h).padStart(2, '0')}.00`, L + lebar * h / 24 - 26, y));
  if (ev.length > 12) { x.fillStyle = '#777'; x.fillText('12 terbaru', 72, y); }
  y += 16;
  daftar.forEach((e, i) => { const yy = y + i * tinggi;
    x.fillStyle = '#f2f2ef'; x.fillRect(L, yy, lebar, tinggi - 10); x.fillStyle = '#e4002b'; x.globalAlpha = .08; x.fillRect(L + lebar * 18 / 24, yy, lebar * 6 / 24, tinggi - 10); x.globalAlpha = 1;
    const a = Math.min(e.a, 24), b = Math.min(e.b, 24);
    if (a < 18) { x.fillStyle = '#555'; x.fillRect(L + lebar * a / 24, yy, lebar * (Math.min(b, 18) - a) / 24, tinggi - 10); }
    if (b > 18) { x.fillStyle = '#e4002b'; x.fillRect(L + lebar * Math.max(a, 18) / 24, yy, lebar * (b - Math.max(a, 18)) / 24, tinggi - 10); }
    x.fillStyle = '#111'; x.font = FN(600, 22); x.fillText(tgl(e.tanggal), 72, yy + tinggi / 2 + 2); });
  x.fillStyle = '#555'; x.font = FN(500, 24);
  x.fillText(`Sejak ${tgl(ev[0].tanggal)} · sumber: pengumuman resmi PLN`, 72, H - 96);
  x.fillStyle = '#111'; x.font = FN(700, 26); x.fillText(location.host + location.pathname.replace(/\/$/, '') + `/?kel=${kd}`, 72, H - 54);
  c.toBlob(async blob => {
    const file = new File([blob], `pantau-pln-${kd}.png`, {type: 'image/png'});
    if (navigator.canShare?.({files: [file]}) && matchMedia('(pointer: coarse)').matches) { try { await navigator.share({files: [file], title: 'Rekap padam ' + nama(kd)}); return; } catch (e) { if (e.name === 'AbortError') return; } }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    if (tombol) tombol.textContent = 'Gambar diunduh';
  }, 'image/png');
}

export function mulai() {
  cari(); cariCepat(); lokasiSaya();
  const q = $('#q'), ulang = () => lokasi ? tampilLokasi() : q.dispatchEvent(new Event('input'));
  pada('render', ulang);
  // nama kelurahan ikut dicari setelah batas wilayah termuat; berkasnya baru diunduh saat orang mulai mencari
  const kel = () => muatKel().then(k => { if (k && q.value.trim().length >= 3) ulang(); });
  if (q.value.trim().length >= 3) kel();
  else ['focus', 'keydown'].forEach(ev => [q, $('#q-cepat')].forEach(i => i?.addEventListener(ev, kel, {once: true})));
}

