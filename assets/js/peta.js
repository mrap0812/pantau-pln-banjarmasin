// Peta beban pemadaman (Leaflet dimuat hanya saat tab Peta dibuka).
import {D, $, esc, fmt, tgl, jm, norm, store, nama, tagULP, urut, sekarang, diDalam, muatKel, muatJalan, muatSkrip, muatGaya, pada, halus} from './inti.js';
import {pasangLingkungan,ringkasDekat} from './peta-lingkungan.js';
import {waktuWilayah} from './linimasa.js';
import {buka} from './navigasi.js';
import {lingkungan} from './lingkungan.js';

let map, kelLayer, jalanLayer, titikLayer, metrik = 'malam';
const LEAFLET = 'assets/vendor/leaflet/';   // Leaflet 1.9.4 (BSD-2), disimpan sendiri

const SKALA = ['#f6e7e9','#f0b8c1','#e97a8c','#e4002b','#8f001b'];
function warna(v, max) { if (!v) return '#3a3a38'; const i = Math.min(SKALA.length - 1, Math.floor(v / max * SKALA.length)); return SKALA[i]; }
let TGL_PETA = '', SOROT = null, JAM_PETA = null, PUTAR = 0, aturJam = () => {}, pilihMetrik = () => {}, LABEL, TEMU;
// Semua metrik memakai cakupan yang sama.
// hasil per kelompok disimpan selama satu kali gambar (puluhan kelurahan dan ratusan ruas memakai kelompok yang sama)
let MEMO = new Map();
const memo = (k, f) => { if (!MEMO.has(k)) MEMO.set(k, f()); return MEMO.get(k); };
const esok = t => new Date(Date.parse(t+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const evHari = kd => memo('e'+kd+TGL_PETA+D.F.ulp, () => D.J.flatMap(e => {
  if (!e.kelompok.includes(kd)) return [];
  if (e.tanggal === TGL_PETA) return e.b <= 24 ? [e] : [{...e,b:24,selesai:'24:00',dur:24-e.a}];
  if (e.b > 24 && esok(e.tanggal) === TGL_PETA) return [{...e,a:0,b:e.b-24,mulai:'00:00',dur:e.b-24,mal:0}];
  return [];
}));
const padamJam = (kd, h) => evHari(kd).some(e => h >= e.a && h < e.b);
const nilai = kd => memo('n' + kd, () => nilai0(kd));
const nilai0 = kd => metrik === 'hari' ? (JAM_PETA !== null ? (padamJam(kd, JAM_PETA) ? 1 : 0) : evHari(kd).reduce((s, e) => s + e.dur, 0)) : metrik === 'malam' ? D.ST[kd]?.mal || 0 : metrik === 'total' ? D.ST[kd]?.tot || 0 : D.ST[kd]?.n || 0;
const satuan = () => metrik === 'n' ? 'kali' : 'jam';
const padamKini = kd => { if (JAM_PETA !== null) return padamJam(kd, JAM_PETA); const n = sekarang(); return TGL_PETA === n.iso && padamJam(kd, n.jam); };
const jamTeks = h => `${String(Math.floor(h)).padStart(2, '0')}.${h % 1 ? '30' : '00'}`;
const tglPeta = () => [...new Set(D.J.flatMap(e => e.b > 24 ? [e.tanggal,esok(e.tanggal)] : [e.tanggal]))].sort();

function tombol(html, judul, aksi) {
  const C = L.Control.extend({onAdd() { const b = L.DomUtil.create('button', 'peta-tbl'); b.type = 'button'; b.innerHTML = html; b.title = judul; b.setAttribute('aria-label', judul);
    L.DomEvent.disableClickPropagation(b); L.DomEvent.on(b, 'click', () => {aksi(b);b.setAttribute('aria-label',b.title);}); return b; }});
  return new C({position: 'topleft'});
}

function peta() {
  if (!window.L || !D.KEL) { $('#map').innerHTML = '<p class="peta-muat">Peta belum bisa dimuat. Peta butuh koneksi internet; buka lagi tab ini saat sinyal ada.</p>'; return; }
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&$('#map').classList.contains('penuh')&&!$('#map .leaflet-popup'))keluarPenuh();
  });
  const sentuh = L.Browser.mobile;
  // Di HP, peta tidak ikut tergeser saat jari menggulir halaman; geser diaktifkan lewat tombol ✋ atau dicubit dua jari.
  map = L.map('map', {fadeAnimation:false,scrollWheelZoom: false, zoomSnap: 0.25, preferCanvas: true, dragging: !sentuh, tap: false}).setView([-3.31, 114.59], 13);
  const osm = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {maxZoom: 19, className: 'tile-abu', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'});
  const sat = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', {maxZoom: 19, attribution: 'Citra © Esri'});
  osm.addTo(map);
  kelLayer = L.geoJSON(D.KEL, {style: gayaKel, onEachFeature: (f, l) => {
    l.on('click', ev => popupKel(f, ev.latlng));
    if (!sentuh) { l.bindTooltip(() => tipKel(f), {sticky: true, direction: 'top', opacity: .95});
      l.on('mouseover', () => l.setStyle({weight: 3, color: '#ffd400'})); l.on('mouseout', () => kelLayer.resetStyle(l)); }
  }}).addTo(map);
  const jalan = jalanLayer = L.geoJSON(D.JALAN, {style: gayaJalan, onEachFeature: (f, l) => l.bindPopup(() => `<b>${esc(f.properties.nama)}</b><br>${f.properties.kelompok.map(kd => `<a href="#cek" data-kode="${esc(kd)}">Kelompok ${esc(kd)}</a>`).join(', ')}${f.properties.bersama ? '<br><i>disebut "sebagian" oleh beberapa kelompok</i>' : ''}${ringkasDekat(l.getBounds().getCenter())}`)}).addTo(map);
  const titik = titikLayer = L.layerGroup(D.KALL.filter(g => g.titik).map(g => L.marker([g.titik[1], g.titik[0]], {icon: L.divIcon({className: 'penanda', html: `<span>${esc(g.kode)}</span>`, iconSize: null})})
    .bindPopup(() => `<b>${esc(g.kode)} · ${esc(g.nama)}</b><br>${D.ST[g.kode]?.n || 0}× · ${fmt(D.ST[g.kode]?.tot || 0)} jam · ${fmt(D.ST[g.kode]?.mal || 0)} jam malam<br><a href="#cek" data-kode="${esc(g.kode)}">Lihat jadwal</a>${ringkasDekat(L.latLng(g.titik[1],g.titik[0]))} · <a href="https://www.google.com/maps/search/?api=1&query=${g.titik[1]},${g.titik[0]}" rel="noopener noreferrer" target="_blank">Google Maps</a>`))).addTo(map);
  L.control.layers({}, {'Kelurahan': kelLayer, 'Ruas jalan': jalan, 'Penanda kelompok': titik}).addTo(map);
  dasarPeta(osm,sat);
  L.control.scale({imperial: false}).addTo(map);
  // nama kelurahan tampil saat diperbesar
  const lbl = []; kelLayer.eachLayer(l => lbl.push(L.tooltip({permanent: true, direction: 'center', className: 'label-kel', interactive: false}).setLatLng(l.getCenter()).setContent(esc(l.feature.properties.nama))));
  LABEL = L.layerGroup(lbl);
  const label = () => { (map.getZoom() >= 14 && map.hasLayer(kelLayer)) ? LABEL.addTo(map) : LABEL.remove(); };
  map.on('zoomend overlayadd overlayremove', label);
  // pencarian di peta
  const nmJalan = [...new Set(D.JALAN.features.map(f => f.properties.nama))].sort((a, b) => a.localeCompare(b));
  $('#peta-daftar').innerHTML = D.KEL.features.map(f => `<option value="${esc((f.properties.jenis || 'Kel.') + ' ' + f.properties.nama)}">`).join('') + nmJalan.map(n => `<option value="${esc(n)}">`).join('');
  const opsiJalan=$('#peta-daftar').innerHTML;
  let versiPos;
  function daftarPos(){
    const d=lingkungan().damkar;
    if(!d||versiPos===d.sukses)return;
    versiPos=d.sukses;
    $('#peta-daftar').innerHTML=opsiJalan+(d.pos||[]).map(p=>`<option value="${esc(p.nama)}">Posko e-Damkar</option>`).join('');
  }
  daftarPos();pada('lingkungan',daftarPos);
  $('#peta-cari').addEventListener('submit', ev => { ev.preventDefault(); cariPeta($('#peta-q').value); });
  $('#peta-q').addEventListener('change', () => { if ($('#peta-q').value.trim().length >= 3) cariPeta($('#peta-q').value); });
  $('#peta-saya').addEventListener('click', () => { const kd = store.get('kel'); if (kd) sorotKelompok(kd); });
  $('#peta-kini').addEventListener('click', () => { const n = sekarang(); pilihMetrik('hari'); TGL_PETA = n.iso; aturJam(Math.floor(n.jam * 2) / 2); });
  $('#jam-grafik').addEventListener('click', ev => { const svg = ev.currentTarget.querySelector('svg'); if (!svg) return; const r = svg.getBoundingClientRect(); aturJam(Math.max(0, Math.min(23.5, Math.floor((ev.clientX - r.left) / r.width * 48) / 2))); });
  $('#peta-top').addEventListener('click', ev => { const b = ev.target.closest('[data-kel]'); if (b) keKel(b.dataset.kel); });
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
  $('#luas').onclick = () => { map.closePopup(); pas(); };
  map.setView([-3.31,114.59],map.getSize().x<360?12:map.getSize().x<600?12.25:13);kecilkan();
  pilihMetrik = m => { if(!map.hasLayer(kelLayer))kelLayer.addTo(map); $('#info-jam').textContent=''; metrik = m; document.querySelectorAll('#peta .seg button').forEach(x => { x.classList.toggle('on', x.dataset.m === m); x.setAttribute('aria-pressed', x.dataset.m === m); }); gayaPeta(); };
  document.querySelectorAll('#peta .seg button').forEach(b => b.addEventListener('click', () => pilihMetrik(b.dataset.m)));
  $('#samakan-jam').onclick=()=>{
    const w=new Date(Number($('#jam-lapis').value)*1000+8*3600000);
    const d=w.toISOString().slice(0,10),h=w.getUTCHours();
    berhenti();
    if(!tglPeta().includes(d)){
      $('#info-jam').textContent='Belum ada tanggal '+d+' pada filter PLN. Tampilan PLN tidak diubah.';
      return;
    }
    if(!$('#lapis-pln').checked)$('#lapis-pln').click();
    TGL_PETA=d;pilihMetrik('hari');aturJam(h);
    $('#info-jam').textContent='PLN ditampilkan untuk '+d+' pukul '+jamTeks(h)+' WITA. Perubahan berikutnya dapat diatur terpisah.';
  };
  const sel = $('#peta-tgl');
  sel.addEventListener('change', () => { TGL_PETA = sel.value; gayaPeta(); });
  const rj = $('#peta-jam'), tj = $('#peta-jam-teks'), bp = $('#peta-putar');
  const setJam = aturJam = h => { $('#info-jam').textContent=''; JAM_PETA = h < 0 ? null : h; rj.value = h; tj.textContent = h < 0 ? 'sepanjang hari' : 'pukul ' + jamTeks(h); gayaPeta(); };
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
  // ada jadwal hari ini: buka langsung tampilan hari ini
  if (tglPeta().includes(sekarang().iso)) { TGL_PETA = sekarang().iso; pilihMetrik('hari'); } else pilihMetrik('total');
}

// ===== pencarian, peringkat, grafik jam =====
const normPeta = x => norm(x).replace(/\b(achmad|ahmad)\b/g, 'a').replace(/\b(jenderal|jendral|brigadir|brigjend|brigjen|letjen|mayjen|pangeran|haji|h|kh|gubernur|gub|dr|ir|kel|kelurahan|desa)\b/g, ' ').replace(/\s+/g, ' ').trim();
function keKel(nm) {
  let lay; kelLayer.eachLayer(l => { if (l.feature.properties.nama === nm) lay = l; }); if (!lay) return;
  keluarPenuh(); $('#map').scrollIntoView({behavior: halus(), block: 'center'});
  map.fitBounds(lay.getBounds(), {padding: [30, 30], maxZoom: 15}); popupKel(lay.feature, lay.getCenter());
}
let pencarianTerakhir='',waktuCari=0;
function cariPeta(q) {
  if(q===pencarianTerakhir&&Date.now()-waktuCari<350)return;
  pencarianTerakhir=q;waktuCari=Date.now();
  $('#peta-sorot').textContent='';
  if(koordinat(q))return;
  const pos=(lingkungan().damkar?.pos||[]).filter(p=>normPeta(p.nama).includes(normPeta(q)));
  const cocok=pos.find(p=>normPeta(p.nama)===normPeta(q))||(pos.length===1&&normPeta(q).length>=3?pos[0]:null);
  if(cocok){
    koordinat(cocok.lat+','+cocok.lon);
    $('#peta-sorot').textContent='Posko e-Damkar · '+cocok.nama+' · Kesiapan belum dikonfirmasi.';
    return;
  }
  if(!$('#lapis-pln').checked)$('#lapis-pln').click();
  const n = normPeta(q), nk = norm(q).replace(/\b(kel|kelurahan|desa)\b/g, ' ').replace(/\s+/g, ' ').trim(), info = $('#peta-sorot');
  if (nk.length < 3) return;
  if (TEMU) { TEMU.remove(); TEMU = null; }
  let kel = null; kelLayer.eachLayer(l => { const m = norm(l.feature.properties.nama); if (m === nk || (!kel && m.includes(nk))) kel = l; });
  const jl = n.length >= 3 ? D.JALAN.features.filter(f => normPeta(f.properties.nama).includes(n)) : [];
  if (kel && (norm(kel.feature.properties.nama) === nk || /^\s*(kel|kelurahan|desa)\b/i.test(q) || !jl.length)) { keKel(kel.feature.properties.nama); info.textContent = ''; return; }
  if (!jl.length) { info.innerHTML = `"${esc(q)}" belum ada di peta. Peta hanya memuat jalan yang disebut di pengumuman; coba <a href="#cek">Cek wilayah</a> dengan nama komplek atau gang Anda.`; return; }
  TEMU = L.geoJSON({type: 'FeatureCollection', features: jl}, {style: {color: '#ffd400', weight: 9, opacity: .85}, interactive: false}).addTo(map);
  const kk = [...new Set(jl.flatMap(f => f.properties.kelompok))].filter(k => D.ST[k]);
  const nm = [...new Set(jl.map(f => f.properties.nama))];
  keluarPenuh(); $('#map').scrollIntoView({behavior: halus(), block: 'center'});
  map.fitBounds(TEMU.getBounds(), {padding: [30, 30], maxZoom: 16});
  info.innerHTML = `Ditemukan: <b>${esc(nm.slice(0, 3).join(', '))}${nm.length > 3 ? ` dan ${nm.length - 3} lainnya` : ''}</b> · kelompok ${kk.map(k => `<a href="#cek" data-kode="${esc(k)}">${esc(k)}</a>`).join(', ') || '-'}${jl.some(f => f.properties.bersama) ? ' (sebagian ruas)' : ''} <button type="button" class="linkish" id="hapus-temu">hapus</button>`;
}
document.addEventListener('click', ev => {
  if (ev.target.id === 'hapus-temu') { TEMU?.remove(); TEMU = null; $('#peta-sorot').textContent = ''; }
  const a = ev.target.closest('#peta-sorot [data-kode]'); if (a) { ev.preventDefault(); const q = $('#q'); q.value = 'kode:' + a.dataset.kode; q.dispatchEvent(new Event('input')); buka('cek'); }
});
function peringkat() {
  const jam = metrik === 'hari' && JAM_PETA !== null;
  const baris = D.KEL.features.map(f => { const kk = kelPenuh(f); return {f, kk, v: Math.max(0, ...kk.map(nilai))}; })
    .filter(x => x.v > 0).sort((a, b) => b.v - a.v || a.f.properties.nama.localeCompare(b.f.properties.nama)).slice(0, jam ? 15 : 8);
  $('#peta-top-judul').textContent = jam ? `Kelurahan yang padam pukul ${jamTeks(JAM_PETA)}` : metrik === 'hari' ? `Kelurahan terdampak, ${tgl(TGL_PETA)}`
    : metrik === 'malam' ? 'Kelurahan dengan jam padam malam terbanyak' : metrik === 'total' ? 'Kelurahan dengan total jam padam terbanyak' : 'Kelurahan paling sering padam';
  $('#peta-top').innerHTML = baris.length ? baris.map(x => `<li><button type="button" class="linkish" data-kel="${esc(x.f.properties.nama)}">${esc((x.f.properties.jenis || 'Kel.') + ' ' + x.f.properties.nama)}</button>`
    + `${jam ? '' : ` <b>${fmt(x.v)} ${satuan()}</b>`} <small>kelompok ${esc(x.kk.filter(k => nilai(k) > 0).join(', '))}</small></li>`).join('') : '<li>Tidak ada kelurahan yang terdampak.</li>';
}
function grafikJamPeta() {
  const w = $('#jam-grafik'); if (metrik !== 'hari') return;
  const ks = urut(), n = []; for (let h = 0; h < 24; h += 0.5) n.push(ks.filter(kd => padamJam(kd, h)).length);
  const m = Math.max(1, ...n), kini = TGL_PETA === sekarang().iso ? sekarang().jam : null;
  w.innerHTML = `<svg viewBox="0 0 48 12" preserveAspectRatio="none" role="img" aria-label="Jumlah kelompok padam tiap setengah jam pada tanggal ini; ketuk untuk memilih jam">`
    + n.map((v, i) => `<rect x="${i + .1}" y="${12 - Math.max(v ? .6 : .15, v / m * 12)}" width=".8" height="${Math.max(v ? .6 : .15, v / m * 12)}" class="${i >= 36 ? 'malam' : ''}${JAM_PETA === i / 2 ? ' pilih' : ''}"><title>${jamTeks(i / 2)}: ${v} kelompok padam</title></rect>`).join('')
    + (kini !== null ? `<line x1="${kini * 2}" x2="${kini * 2}" y1="0" y2="12" class="kini"/>` : '') + `</svg><div class="gw-jam" aria-hidden="true"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>`;
}
function keluarPenuh() { const w = $('#map'); if (w?.classList.contains('penuh')) w.parentElement.querySelector('.peta-tbl')?.click(); }
export function sorotKelompok(kd) {
  SOROT = kd; if (!map) return; if(!map.hasLayer(kelLayer))kelLayer.addTo(map); gayaPeta();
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
  return {color: sorot ? '#ffd400' : malam ? '#e4002b' : '#111', weight: sorot ? 6 : f.properties.bersama ? 1.4 : 2, dashArray: f.properties.bersama && !sorot ? '6 5' : null, opacity: .74};
}
function gayaPeta() {
  MEMO = new Map();
  const t = tglPeta(), n = sekarang();
  if (!t.includes(TGL_PETA)) TGL_PETA = t.includes(n.iso) ? n.iso : t[t.length - 1] || '';
  const hari = metrik === 'hari';
  $('#peta-hari').hidden = !hari;
  if (hari) {
    const sel = $('#peta-tgl');
    sel.innerHTML = t.slice().reverse().map(d => `<option value="${d}">${esc(tgl(d))}${d === n.iso ? ' (hari ini)' : ''}</option>`).join(''); sel.value = TGL_PETA;
    const kena = urut().filter(kd => evHari(kd).length), kini = kena.filter(padamKini);
    if (JAM_PETA !== null) { const pj = urut().filter(kd => padamJam(kd, JAM_PETA)); $('#peta-ringkas').textContent = pj.length ? `${pj.length} kelompok padam (${pj.join(', ')})` : 'tidak ada kelompok yang terjadwal padam'; }
    else $('#peta-ringkas').textContent = kena.length ? `${kena.length} kelompok terjadwal padam${kini.length ? ` · dalam jadwal sekarang: ${kini.join(', ')}` : ''}.` : 'Tidak ada jadwal pada tanggal ini.';
  }
  if (!SOROT && !TEMU) $('#peta-sorot').textContent = '';
  waktuWilayah(hari?TGL_PETA:'',hari?JAM_PETA:null);
  $('#mode-kel').value=metrik;
  $('#ubah-hari').hidden=!hari;
  $('#periode-kel').textContent=!t.length?'Tidak ada jadwal dalam filter':hari?
    'Jadwal '+tgl(TGL_PETA)+(JAM_PETA===null?' · sehari penuh':' · '+jamTeks(JAM_PETA)+' WITA'):
    'Rekap jadwal · '+tgl(t[0])+' – '+tgl(t[t.length-1]);
  $('#arti-kel').innerHTML=hari&&JAM_PETA!==null?
    'Merah menandai jadwal pada jam pilihan. Garis putus dan warna pudar menandai cakupan sebagian. Abu-abu berarti tanpa jadwal atau belum terpetakan.':
    '<i></i> Merah tua menunjukkan nilai lebih tinggi. Batas putus-putus dengan isian pudar menandai cakupan sebagian. Abu-abu berarti nol atau belum terpetakan.';
  kelLayer.setStyle(gayaKel); jalanLayer.setStyle(gayaJalan); legenda(); peringkat(); grafikJamPeta();
  $('#peta-kini').hidden = !t.includes(n.iso); $('#peta-saya').hidden = !store.get('kel');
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
    fillOpacity: pudar ? .32 : isi ? .59 : .12,
    color: sorot || kini ? '#ffd400' : milik ? '#4da3ff' : pudar ? '#9d254a' : '#52647a', weight: sorot || kini ? 3.5 : milik ? 3 : pudar ? 1.5 : 1,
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
    ? `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}: ${evHari(kd).map(e => `${esc(jm(e.mulai))}-${esc(jm(e.selesai))}`).join(', ') || 'tidak ada jadwal tercatat'}${padamKini(kd) ? ' <b style="color:#b45309">· terjadwal padam</b>' : ''}`
    : `<b>${esc(kd)}</b> ${esc(tagULP(kd) + nama(kd))}: ${D.ST[kd]?.n || 0}×, ${fmt(D.ST[kd]?.tot || 0)} jam (${fmt(D.ST[kd]?.mal || 0)} malam)`;
  const ks = (p.sebagian || []).filter(k => D.ST[k]), daftar = a => a.map(kd => `${baris(kd)} · <a href="#cek" data-kode="${esc(kd)}">jadwal</a>`).join('<br>');
  const isi = (kk.length ? daftar(kk) : '') + (ks.length ? `${kk.length ? '<br>' : ''}<i>Sebagian wilayah, hanya di jalan yang disebut pengumuman:</i><br>${daftar(ks)}` : '') || 'Tidak ada kelompok terpetakan di sini untuk pilihan ULP ini.';
  L.popup({maxWidth: 320, autoPanPaddingTopLeft: [56, 12], autoPanPaddingBottomRight: [12, 12]}).setLatLng(ll).setContent(`<b>${esc(p.jenis || 'Kel.')} ${esc(p.nama)}</b> · Kec. ${esc(p.kecamatan)}${metrik === 'hari' ? ` · ${esc(tgl(TGL_PETA))}` : ''}<br>${isi}${ringkasDekat(ll)}<br><small>Satu kelurahan bisa dilayani beberapa kelompok; pastikan dengan nama jalan Anda.</small>`).openOn(map);
}
function legenda() {
  const m = maxNilai();
  if (metrik === 'hari' && JAM_PETA !== null) { $('#legend').innerHTML = `<span><i style="background:#e4002b"></i>padam pada jam ini (malam)</span><span><i style="background:#8f001b"></i>padam pada jam ini (siang)</span><span><i style="background:#3a3a38"></i>tanpa jadwal / belum terpetakan</span><span><i style="background:#fff;height:4px;border:1px solid #888"></i>ruas jalan yang padam</span><span><i style="background:rgba(228,0,43,.3);border:1.5px dashed #ff8a9a;height:8px"></i>pudar: hanya sebagian wilayah (jalan yang disebut)</span>` + (store.get('kel') ? `<span><i style="border:3px solid #4da3ff;height:8px"></i>wilayah saya</span>` : ''); return; }
  $('#legend').innerHTML = SKALA.map((c, i) => `<span><i style="background:${c}"></i>${fmt(m * i / SKALA.length)}-${fmt(m * (i + 1) / SKALA.length)} ${satuan()}</span>`).join('')
    + `<span><i style="background:#3a3a38"></i>${metrik === 'hari' ? 'tanpa jadwal / belum terpetakan' : 'tidak terpetakan/0'}</span><span><i style="background:rgba(228,0,43,.3);border:1.5px dashed #ff8a9a;height:8px"></i>pudar: hanya sebagian wilayah (jalan yang disebut)</span>`
    + (metrik === 'hari' ? `<span><i style="border:2px dashed #ffd400;height:8px"></i>dalam jadwal sekarang</span><span><i style="background:#e4002b;height:4px"></i>jalan, padam malam</span>`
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
  pasangLingkungan(map,[kelLayer,jalanLayer,titikLayer].filter(Boolean));
  // Pertahankan poligon saat linimasa dan data lingkungan mulai dimuat.
  $('#warna-kel').onchange=e=>e.target.checked?kelLayer.addTo(map):kelLayer.remove();
  $('#mode-kel').onchange=e=>pilihMetrik(e.target.value);
  $('#ubah-hari').onclick=()=>{
    if($('#opsi-peta').hidden)$('#atur-peta').click();
    $('#peta-tgl').focus();
    $('#peta-hari').scrollIntoView({block:'center'});
  };
  const legenda=$('#legend');
  const sinkron=()=>{
    const aktif=map.hasLayer(kelLayer);
    $('#warna-kel').checked=aktif;
    legenda.hidden=$('#arti-kel').hidden=$('#periode-kel').hidden=!aktif;
  };
  map.on('overlayadd overlayremove',sinkron);sinkron();
  pada('render', () => { map?.closePopup(); gayaPeta(); }); pada('kel', gayaPeta);
  pada('tab', t => { if (t !== 'peta'||location.hash==='#cuaca') keluarPenuh(); if (t === 'peta') setTimeout(() => map.invalidateSize(), 0); });
  document.addEventListener('click', ev => { if (ev.target.id === 'hapus-sorot') { SOROT = null; gayaPeta(); } });
}

export {fokusAlam,lihatFasilitas} from './peta-lingkungan.js';

function dasarPeta(osm,sat){
  const pilih=$('#dasar-live'),tgl=$('#hari-bumi'),info=$('#info-bumi');
  tgl.max=new Date().toISOString().slice(0,10);
  tgl.value=new Date(Date.now()-86400000).toISOString().slice(0,10);
  let dasar=osm;
  function ubah(){
    const bumi=pilih.value==='nasa';
    const sensor=$('#pilih-sensor');
    $('#sensor-bumi').hidden=$('#tanggal-bumi').hidden=$('#geser-bumi').hidden=!bumi;
    $('[data-hari-bumi="1"]').disabled=tgl.value>=tgl.max;
    if(bumi&&(!tgl.value||!tgl.checkValidity())){info.textContent='Pilih tanggal UTC yang valid.';return;}
    map.removeLayer(dasar);
    info.textContent=bumi?'Citra harian regional. Area hitam bisa berarti liputan kosong. Coba satelit atau tanggal lain jika tertutup awan. Tanggal citra terpisah dari linimasa.':pilih.value==='sat'?'Citra arsip Esri. Waktu pemotretan berbeda menurut lokasi.':'';
    dasar=bumi?L.tileLayer('https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/'+sensor.value+'_CorrectedReflectance_TrueColor/default/'+tgl.value+'/GoogleMapsCompatible_Level9/{z}/{y}/{x}.jpg',
      {maxNativeZoom:9,maxZoom:19,attribution:'NASA EOSDIS GIBS · '+sensor.selectedOptions[0].textContent}):pilih.value==='sat'?sat:osm;
    if(bumi){
      dasar.on('tileerror',()=>{if(pilih.value==='nasa')info.textContent='Sebagian citra NASA belum tersedia. Coba tanggal sebelumnya atau peta jalan.';});
      if(map.getZoom()>10)map.setZoom(9);
    }
    dasar.addTo(map);
  }
  pilih.onchange=tgl.onchange=$('#pilih-sensor').onchange=ubah;
  $('#geser-bumi').onclick=e=>{
    const n=Number(e.target.dataset.hariBumi);
    if(!n)return;
    tgl.stepUp(n);ubah();
  };
  $('#pin-live').onclick=()=>taruhPin(map.getCenter());
  map.on('contextmenu',e=>taruhPin(e.latlng));
  koordinat(new URL(location.href).searchParams.get('pin')||'');
  const tombol=$('#ukur-live'),hasil=$('#hasil-ukur'),garis=L.polyline([],{color:'#ffb329',weight:5,interactive:false});
  let ukur=false,titik=[];
  tombol.onclick=()=>{
    ukur=!ukur;titik=[];garis.setLatLngs([]);
    tombol.setAttribute('aria-pressed',ukur);tombol.textContent=ukur?'Selesai mengukur':'Ukur jarak';
    hasil.textContent=ukur?'Ketuk dua titik atau lebih. Jarak mengikuti garis yang Anda gambar.':'';
    if(ukur)garis.addTo(map);else garis.remove();
  };
  map.on('click',e=>{
    if(!ukur)return;
    map.closePopup();titik.push(e.latlng);garis.setLatLngs(titik);
    const meter=titik.reduce((s,p,i)=>s+(i?p.distanceTo(titik[i-1]):0),0);
    hasil.textContent=titik.length===1?'Titik awal dipilih. Ketuk titik berikutnya.':Math.round(meter).toLocaleString('id-ID')+' m · '+titik.length+' titik';
  });
}
let tujuan;
function taruhPin(ll){
  const lat=ll.lat.toFixed(5),lon=ll.lng.toFixed(5),xy=lat+','+lon;
  tujuan?.remove();
  tujuan=L.marker(ll,{icon:L.divIcon({className:'pin-alam tujuan',html:'＋',iconSize:[36,36]}),title:'Titik pilihan'}).addTo(map);
  tujuan.bindPopup(`<strong>Titik pilihan</strong><br>${xy}<br><a href="?pin=${xy}#peta">Tautan lokasi</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.google.com/maps/dir/?api=1&amp;destination=${xy}">Rute Google Maps</a> · <a target="_blank" rel="noopener noreferrer" href="https://www.bing.com/maps?cp=${lat}~${lon}&amp;lvl=16">Bing Maps</a>${ringkasDekat(ll)}`).openPopup();
}
function koordinat(q){
  const m=/^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q);
  if(!m||Math.abs(+m[1])>85||Math.abs(+m[2])>180)return false;
  const ll=L.latLng(+m[1],+m[2]);map.setView(ll,15,{animate:false});taruhPin(ll);return true;
}
