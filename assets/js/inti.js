// Inti bersama: utilitas, data, dan kanal kabar antarmodul.
export const D = {GANGGUAN: [], CFG: {}, JALL: [], J: [], KALL: [], K: [], KEL: null, JALAN: null, ST: {}, F: null};
export const SINGKAT = {'Lambung Mangkurat': 'LM', 'Ahmad Yani': 'AY'};

const $ = s => document.querySelector(s);
const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const jam = t => { const [h, m] = t.split(':').map(Number); return h + m / 60; };
const fmt = x => (Math.round(x * 10) / 10).toLocaleString('id-ID');
const HARI = ['Minggu','Senin','Selasa','Rabu','Kamis','Jumat','Sabtu'];
const tgl = d => { const x = new Date(d + 'T00:00:00'); return `${HARI[x.getDay()]}, ${x.getDate()} ${x.toLocaleString('id-ID',{month:'short'})}`; };
const jm = t => String(t).replace(':', '.');
const tglPendek = d => { const x = new Date(d + 'T00:00:00'); return `${x.getDate()}/${x.getMonth()+1}`; };
const norm = s => String(s).toLowerCase().replace(/\b(?:brigjen[d]?|brigadir jenderal)\b/g,' ').replace(/\bkayu\s*tangi\b/g,'kayutangi').replace(/\bkayutangi\s+ii\b/g,'kayutangi 2').replace(/\bkayutangi\s+i\b/g,'kayutangi 1').replace(/\bsei\b/g, 'sungai').replace(/\bkp\.?\s/g, 'komplek ').replace(/\bayani\b/g, 'a yani').replace(/\bahmad yani\b/g, 'a yani').replace(/\b(jl|jalan|gg|gang|komp|komplek|kp|perum|perumahan|sebagian|dan|sekitarnya)\b\.?/g,' ').replace(/[^a-z0-9]+/g,' ').trim();
const amanUrl = u => { try { const x = new URL(u, location.href); return ['http:', 'https:'].includes(x.protocol) ? x.href : '#'; } catch { return '#'; } };
const kecil = p => String(p || '').replace('assets/poster/', 'assets/poster/kecil/');
const store = { get(k){ try { return localStorage.getItem(k); } catch { return null; } }, set(k,v){ try { localStorage.setItem(k,v); } catch {} }, hapus(){ try { Object.keys(localStorage).filter(k => !k.startsWith('rekor-')).forEach(k => localStorage.removeItem(k)); } catch {} } };

const getJSON = u => fetch(u, {cache:'no-cache'}).then(r => { if (!r.ok) throw new Error(u); return r.json(); });

const ULPS = () => [...new Set(D.JALL.map(e => e.ulp))];
const awalBersama = () => ULPS().map(u => D.JALL.find(e => e.ulp === u).tanggal).sort().pop();
function hitung() {
  const dari = D.F.periode === 'bersama' ? awalBersama() : '';
  D.J = D.JALL.filter(e => (D.F.ulp === 'semua' || e.ulp === D.F.ulp) && e.tanggal >= dari);
  const cakupan = $('#cakupan');
  if (cakupan) cakupan.textContent = (D.F.ulp === 'semua' ? 'Semua ULP' : 'ULP '+D.F.ulp) +
    (D.J.length ? ' · '+tgl(D.J[0].tanggal)+' s.d. '+tgl(D.J.at(-1).tanggal)+' · '+D.J.length+' sesi dalam filter' : ' · Belum ada sesi');
  D.GANGGUAN = (D.semuaGangguan || []).filter(e => (D.F.ulp === 'semua' || e.ulp === D.F.ulp) && e.tanggal >= dari);
  D.K = D.KALL.filter(g => D.F.ulp === 'semua' || (g.ulp || 'Lambung Mangkurat') === D.F.ulp);
  D.ST = {}; D.K.forEach(g => D.ST[g.kode] = {n:0, tot:0, mal:0, ev:[]});
  D.J.forEach(e => e.kelompok.forEach(kd => { const s = D.ST[kd]; if (!s) return; s.n++; s.tot += e.dur; s.mal += e.mal; s.ev.push(e); }));
}

const ulpDari = kd => (D.KALL.find(g => g.kode === kd) || {}).ulp || 'Lambung Mangkurat';
const tagULP = kd => D.F.ulp === 'semua' ? `[${SINGKAT[ulpDari(kd)] || ulpDari(kd)}] ` : '';
const nama = kd => (D.KALL.find(g => g.kode === kd) || {nama: kd}).nama;
// nama untuk kalimat: "Tembus Mantuil, Kelayan B, dan KS Tubun" + ULP bila semua ULP ditampilkan
const namaKalimat = kd => { const a = nama(kd).split(' / '); const t = a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + (a.length > 2 ? ', dan ' : ' dan ') + a[a.length - 1];
  return t + (D.F.ulp === 'semua' ? ` (ULP ${ulpDari(kd)})` : ''); };
const urut = () => D.K.map(g => g.kode).filter(kd => D.ST[kd] && D.ST[kd].n);

// Banjarmasin selalu UTC+8. Gunakan komponen UTC agar zona perangkat tidak berpengaruh.
const sekarang = (ms = Date.now()) => {
  const d = new Date(ms + 8 * 36e5);
  return {iso: d.toISOString().slice(0, 10), jam: d.getUTCHours() + d.getUTCMinutes() / 60};
};

function statULP(u) {
  const JU = D.J.filter(e => e.ulp === u), S = {};
  D.KALL.filter(g => (g.ulp || 'Lambung Mangkurat') === u).forEach(g => S[g.kode] = {n: 0, tot: 0, mal: 0, ev: []});
  JU.forEach(e => e.kelompok.forEach(k => { const x = S[k]; if (x) { x.n++; x.tot += e.dur; x.mal += e.mal; x.ev.push(e); } }));
  const ks = Object.keys(S).filter(k => S[k].n && S[k].ev.some(e => e.jenis !== 'darurat'));
  return {JU, S, ks, awal: JU[0]?.tanggal, akhir: JU[JU.length - 1]?.tanggal};
}

function unduh(fn, isi, tipe) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([isi], {type: tipe + ';charset=utf-8'})); a.download = fn;
  document.body.appendChild(a); a.click(); a.remove();
}

function gini(xs) { const v = xs.slice().sort((a, b) => a - b), n = v.length, S = v.reduce((a, b) => a + b, 0); if (n < 2 || !S) return 0;
  return v.reduce((a, x, i) => a + (2 * (i + 1) - n - 1) * x, 0) / (n * S); }

function diDalam(pt, geom) {
  const cincin = r => { let ada = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > pt[1]) !== (yj > pt[1]) && pt[0] < (xj - xi) * (pt[1] - yi) / (yj - yi) + xi) ada = !ada; } return ada; };
  const poli = p => cincin(p[0]) && !p.slice(1).some(cincin);
  return geom.type === 'Polygon' ? poli(geom.coordinates) : geom.coordinates.some(poli);
}

const daftarKata = a => a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + (a.length > 2 ? ', dan ' : ' dan ') + a[a.length - 1];

D.F = {ulp: store.get('ulp') || 'semua', periode: store.get('periode') || 'bersama'};

// kanal kabar: modul mendaftar ke 'render' (filter berubah) atau 'kel' (wilayah saya berubah)
const PENDENGAR = {};
export const pada = (nama, fn) => (PENDENGAR[nama] ||= []).push(fn);
export const siarkan = (nama, ...arg) => (PENDENGAR[nama] || []).forEach(fn => { try { fn(...arg); } catch (e) { console.error(e); } });
export const render = () => siarkan('render');

export const halus = () => matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

// muat berkas skrip/gaya pihak luar hanya saat dibutuhkan
const SKRIP = new Map();
export function muatSkrip(src, attr = {}) {
  if (!SKRIP.has(src)) SKRIP.set(src, new Promise((ok, gagal) => {
    const s = document.createElement('script'); s.src = src; Object.assign(s, attr); s.onload = ok; s.onerror = () => { SKRIP.delete(src); gagal(new Error(src)); }; document.head.appendChild(s);
  }));
  return SKRIP.get(src);
}
export function muatGaya(href, attr = {}) {
  if (document.querySelector(`link[href="${href}"]`)) return;
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; Object.assign(l, attr); document.head.appendChild(l);
}
let geoKel, geoJalan;
export const muatKel = () => geoKel ||= getJSON('data/geo/kelurahan.geojson').then(x => (D.KEL = x)).catch(() => { geoKel = null; return null; });
export const muatJalan = () => geoJalan ||= getJSON('data/geo/jalan.geojson').then(x => (D.JALAN = x)).catch(() => { geoJalan = null; return null; });

export {$, esc, jam, fmt, HARI, tgl, jm, tglPendek, norm, amanUrl, kecil, store, getJSON, ULPS, awalBersama, hitung, ulpDari, tagULP, nama, namaKalimat, urut, sekarang, statULP, unduh, gini, diDalam, daftarKata};

