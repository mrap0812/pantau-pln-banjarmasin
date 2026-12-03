// Peta beban pemadaman (Leaflet dimuat hanya saat tab Peta dibuka).
import {D, $, esc, fmt, tgl, jm, store, nama, tagULP, urut, sekarang, diDalam, muatKel, muatJalan, muatSkrip, muatGaya, pada, halus} from './inti.js';
import {buka} from './navigasi.js';

let map, kelLayer, jalanLayer, titikLayer, metrik = 'malam';
const LEAFLET = 'assets/vendor/leaflet/';   // Leaflet 1.9.4 (BSD-2), disimpan sendiri

const SKALA = ['#f6e7e9','#f0b8c1','#e97a8c','#e4002b','#8f001b'];
function warna(v, max) { if (!v) return '#3a3a38'; const i = Math.min(SKALA.length - 1, Math.floor(v / max * SKALA.length)); return SKALA[i]; }
let TGL_PETA = '', SOROT = null, JAM_PETA = null, PUTAR = 0;
// Mode "Per tanggal" memakai semua jadwal ULP terpilih (tidak dibatasi periode pembanding), agar tiap hari bisa dilihat.
const evHari = kd => D.JALL.filter(e => e.tanggal === TGL_PETA && e.kelompok.includes(kd) && (D.F.ulp === 'semua' || e.ulp === D.F.ulp));
const padamJam = (kd, h) => evHari(kd).some(e => h >= e.a && h < e.b);
const nilai = kd => metrik === 'hari' ? (JAM_PETA !== null ? (padamJam(kd, JAM_PETA) ? 1 : 0) : evHari(kd).reduce((s, e) => s + e.dur, 0)) : metrik === 'malam' ? D.ST[kd]?.mal || 0 : metrik === 'total' ? D.ST[kd]?.tot || 0 : D.ST[kd]?.n || 0;
const satuan = () => metrik === 'n' ? 'kali' : 'jam';
const padamKini = kd => { if (JAM_PETA !== null) return padamJam(kd, JAM_PETA); const n = sekarang(); return TGL_PETA === n.iso && padamJam(kd, n.jam); };
const jamTeks = h => `${String(Math.floor(h)).padStart(2, '0')}.${h % 1 ? '30' : '00'}`;
const tglPeta = () => [...new Set(D.JALL.filter(e => D.F.ulp === 'semua' || e.ulp === D.F.ulp).map(e => e.tanggal))].sort();

function tombol(html, judul, aksi) {
  const C = L.Control.extend({onAdd() { const b = L.DomUtil.create('button', 'peta-tbl'); b.type = 'button'; b.innerHTML = html; b.title = judul; b.setAttribute('aria-label', judul);
    L.DomEvent.disableClickPropagation(b); L.DomEvent.on(b, 'click', () => aksi(b)); return b; }});
  return new C({position: 'topleft'});
}

function peta() {
  if (!window.L || !D.KEL) { $('#map').innerHTML = '<p class="peta-muat">Peta belum bisa dimuat. Peta butuh koneksi internet; buka lagi tab ini saat sinyal ada.</p>'; return; }
  const sentuh = L.Browser.mobile;
  // Di HP, peta tidak ikut tergeser saat jari menggulir halaman; geser diaktifkan lewat tombol ✋ atau dicubit dua jari.
  map = L.map('map', {scrollWheelZoom: false, zoomSnap: 0.25, preferCanvas: true, dragging: !sentuh, tap: false}).setView([-3.31, 114.59], 13);
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Citra © Esri'});
  osm.addTo(map);
  kelLayer = L.geoJSON(D.KEL, {style: gayaKel, onEachFeature: (f, l) => {
    l.on('click', ev => popupKel(f, ev.latlng));
    if (!sentuh) l.bindTooltip(() => tipKel(f), {sticky: true, direction: 'top', opacity: .95});
  }}).addTo(map);
  const jalan = jalanLayer = L.geoJSON(D.JALAN, {style: gayaJalan, onEachFeature: (f, l) => l.bindPopup(() => `<b>${esc(f.properties.nama)}</b><br>${f.properties.kelompok.map(kd => `<a href="#cek" data-kode="${esc(kd)}">Kelompok ${esc(kd)}</a>`).join(', ')}${f.properties.bersama ? '<br><i>disebut "sebagian" oleh beberapa kelompok</i>' : ''}`)}).addTo(map);
  const titik = titikLayer = L.layerGroup(D.KALL.filter(g => g.titik).map(g => L.marker([g.titik[1], g.titik[0]], {icon: L.divIcon({className: 'penanda', html: `<span>${esc(g.kode)}</span>`, iconSize: null})})
    .bindPopup(() => `<b>${esc(g.kode)} · ${esc(g.nama)}</b><br>${D.ST[g.kode]?.n || 0}× · ${fmt(D.ST[g.kode]?.tot || 0)} jam · ${fmt(D.ST[g.kode]?.mal || 0)} jam malam<br><a href="#cek" data-kode="${esc(g.kode)}">Lihat jadwal</a> · <a href="https://www.google.com/maps/search/?api=1&query=${g.titik[1]},${g.titik[0]}" rel="noopener noreferrer" target="_blank">Google Maps</a>`))).addTo(map);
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
      map.setView(ll, 15); const f = (D.KEL?.features || []).find(x => diDalam([ll[1], ll[0]], x.geometry)); if (f) popupKel(f, L.latLng(ll));
    }, () => {}, {enableHighAccuracy: true, timeout: 15000, maximumAge: 300000});
  }).addTo(map);
  if (sentuh) tombol('✋', 'Aktifkan geser peta dengan satu jari', b => { const on = !map.dragging.enabled(); on ? map.dragging.enable() : map.dragging.disable(); b.classList.toggle('on', on); b.title = on ? 'Matikan geser peta' : 'Aktifkan geser peta dengan satu jari'; }).addTo(map);
  const area = L.geoJSON({type: 'FeatureCollection', features: D.KEL.features.filter(f => f.properties.kelompok.length)}).getBounds();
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
  wadah.addEventListener('click', ev => { const a = ev.target.closest('[data-kode]'); if (!a) return; ev.preventDefault(); keluarPenuh(); const q = $('#q'); q.value = 'kode:' + a.dataset.kode; q.dispatchEvent(new Event('input')); buka('cek'); });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') keluarPenuh(); });
  setInterval(() => { if (metrik === 'hari') gayaPeta(); }, 5 * 60e3);
  gayaPeta();
}
function keluarPenuh() { const w = $('#map'); if (w?.classList.contains('penuh')) w.parentElement.querySelector('.peta-tbl')?.click(); }
export function sorotKelompok(kd) {
  SOROT = kd; if (!map) return; gayaPeta();
  const b = L.latLngBounds([]);
  kelLayer.eachLayer(l => { if (l.feature.properties.kelompok.includes(kd)) b.extend(l.getBounds()); });
  jalanLayer.eachLayer(l => { if (l.feature.properties.kelompok.includes(kd)) b.extend(l.getBounds()); });
  $('#map').scrollIntoView({behavior: halus(), block: 'center'});
  if (b.isValid()) setTimeout(() => { map.invalidateSize(); map.fitBounds(b, {padding: [30, 30], maxZoom: 15}); }, 350);
  $('#peta-sorot').innerHTML = `Disorot: <b>kelompok ${esc(kd)}</b> · ${esc(nama(kd))} <button type="button" class="linkish" id="hapus-sorot">hapus sorotan</button>`;
}
function gayaJalan(f) {
  const kd = f.properties.kelompok.filter(k => D.ST[k]); if (!kd.length) return {opacity: 0, weight: 0};
  const sorot = SOROT && kd.includes(SOROT);
  if (metrik === 'hari' && JAM_PETA !== null) { const on = kd.some(k => padamJam(k, JAM_PETA)); return on || sorot ? {color: sorot ? '#ffd400' : '#fff', weight: sorot ? 6 : 3.5, dashArray: null, opacity: .95} : {opacity: 0, weight: 0}; }
  if (metrik === 'hari') { const v = Math.max(0, ...kd.map(nilai)); if (!v && !sorot) return {opacity: 0, weight: 0};
    return {color: sorot || kd.some(padamKini) ? '#ffd400' : kd.some(k => evHari(k).some(e => e.mal)) ? '#e4002b' : '#111', weight: sorot ? 6 : 4, dashArray: null, opacity: .95}; }
  const malam = kd.some(k => D.ST[k].mal > 0);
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
// Kelurahan yang hanya dilintasi jalan kelompok (properti "sebagian") diwarnai pudar dengan garis putus-putus:
// padamnya mengenai sebagian wilayah, bukan seluruh kelurahan.
const kelPenuh = f => f.properties.kelompok.filter(k => D.ST[k]);
const kelSebagian = f => (f.properties.sebagian || []).filter(k => D.ST[k]);
function gayaKel(f) {
  const kk = kelPenuh(f), ks = kelSebagian(f), semua = kk.concat(ks), saya = store.get('kel');
  const v = Math.max(0, ...kk.map(nilai)), vs = Math.max(0, ...ks.map(nilai)), pudar = !v && vs > 0, isi = pudar ? vs : v;
  const sorot = SOROT && semua.includes(SOROT), milik = saya && semua.includes(saya), kini = metrik === 'hari' && JAM_PETA === null && semua.some(padamKini);
  return {fillColor: metrik === 'hari' && JAM_PETA !== null ? (isi ? (JAM_PETA >= 18 ? '#e4002b' : '#8f001b') : '#3a3a38') : warna(isi, maxNilai()),
    fillOpacity: pudar ? .3 : semua.length ? (metrik === 'hari' && !isi ? .18 : .62) : .12,
    color: sorot || kini ? '#ffd400' : milik ? '#4da3ff' : pudar ? '#ff8a9a' : '#fff', weight: sorot || kini ? 3.5 : milik ? 3 : pudar ? 1.5 : 1,
    dashArray: (kini && !sorot) || pudar ? '4 4' : null};
}
function tipKel(f) {
  const kk = kelPenuh(f), ks = kelSebagian(f);
  const v = Math.max(0, ...kk.map(nilai)), vs = Math.max(0, ...ks.map(nilai)), ket = metrik === 'hari' ? ' padam pada tanggal ini' : metrik === 'malam' ? ' padam malam' : metrik === 'n' ? ' padam' : ' padam total';
  return `<b>${esc(f.properties.nama)}</b>${kk.length ? `<br>${fmt(v)} ${satuan()}${ket} · kelompok ${esc(kk.join(', '))}` : ''}${ks.length ? `<br>Sebagian wilayah: ${fmt(vs)} ${satuan()}${ket} · kelompok ${esc(ks.join(', '))}` : ''}${kk.length || ks.length ? '' : '<br>tidak terpetakan'}`;
}
function popupKel(f, ll) {
  const p = f.properties;
  const kk = p.kelompok.filter(k => D.ST[k]);
  const baris = kd => metrik === 'hari'
    ? `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}: ${evHari(kd).map(e => `${esc(jm(e.mulai))}-${esc(jm(e.selesai))}`).join(', ') || 'tidak padam'}${padamKini(kd) ? ' <b style="color:#b45309">· sedang padam</b>' : ''}`
    : `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}: ${D.ST[kd]?.n || 0}×, ${fmt(D.ST[kd]?.tot || 0)} jam (${fmt(D.ST[kd]?.mal || 0)} malam)`;
  const ks = (p.sebagian || []).filter(k => D.ST[k]), daftar = a => a.map(kd => `${baris(kd)} · <a href="#cek" data-kode="${esc(kd)}">jadwal</a>`).join('<br>');
  const isi = (kk.length ? daftar(kk) : '') + (ks.length ? `${kk.length ? '<br>' : ''}<i>Sebagian wilayah, hanya di jalan yang disebut pengumuman:</i><br>${daftar(ks)}` : '') || 'Tidak ada kelompok terpetakan di sini untuk pilihan ULP ini.';
  L.popup({maxWidth: 320}).setLatLng(ll).setContent(`<b>${esc(p.jenis || 'Kel.')} ${esc(p.nama)}</b> · Kec. ${esc(p.kecamatan)}${metrik === 'hari' ? ` · ${esc(tgl(TGL_PETA))}` : ''}<br>${isi}<br><small>Satu kelurahan bisa dilayani beberapa kelompok; pastikan dengan nama jalan Anda.</small>`).openOn(map);
}
function legenda() {
  const m = maxNilai();
  if (metrik === 'hari' && JAM_PETA !== null) { $('#legend').innerHTML = `<span><i style="background:#e4002b"></i>padam pada jam ini (malam)</span><span><i style="background:#8f001b"></i>padam pada jam ini (siang)</span><span><i style="background:#3a3a38"></i>tidak padam / tidak terpetakan</span><span><i style="background:#fff;height:4px;border:1px solid #888"></i>ruas jalan yang padam</span><span><i style="background:rgba(228,0,43,.3);border:1.5px dashed #ff8a9a;height:8px"></i>pudar: hanya sebagian wilayah (jalan yang disebut)</span>` + (store.get('kel') ? `<span><i style="border:3px solid #4da3ff;height:8px"></i>wilayah saya</span>` : ''); return; }
  $('#legend').innerHTML = SKALA.map((c, i) => `<span><i style="background:${c}"></i>${fmt(m * i / SKALA.length)}-${fmt(m * (i + 1) / SKALA.length)} ${satuan()}</span>`).join('')
    + `<span><i style="background:#3a3a38"></i>${metrik === 'hari' ? 'tidak padam / tidak terpetakan' : 'tidak terpetakan/0'}</span><span><i style="background:rgba(228,0,43,.3);border:1.5px dashed #ff8a9a;height:8px"></i>pudar: hanya sebagian wilayah (jalan yang disebut)</span>`
    + (metrik === 'hari' ? `<span><i style="border:2px dashed #ffd400;height:8px"></i>sedang padam sekarang</span><span><i style="background:#e4002b;height:4px"></i>jalan, padam malam</span>`
      : `<span><i style="background:#e4002b;height:4px"></i>jalan, kelompoknya pernah padam malam</span>`)
    + (store.get('kel') ? `<span><i style="border:3px solid #4da3ff;height:8px"></i>wilayah saya</span>` : '');
}

export async function mulai() {
  muatGaya(LEAFLET + 'leaflet.min.css');
  $('#map').innerHTML = '<p class="peta-muat">Memuat peta…</p>';
  try {
    await Promise.all([muatSkrip(LEAFLET + 'leaflet.min.js'), muatKel(), muatJalan()]);
  } catch (e) { console.error(e); }
  $('#map').innerHTML = '';
  peta();
  if (!map) throw new Error('peta belum termuat');   // tab Peta akan mencoba lagi saat dibuka berikutnya
  pada('render', gayaPeta); pada('kel', gayaPeta);
  pada('tab', t => { if (t === 'peta') setTimeout(() => map.invalidateSize(), 0); });
  document.addEventListener('click', ev => { if (ev.target.id === 'hapus-sorot') { SOROT = null; gayaPeta(); } });
}
