// Navigasi tab berbasis hash (#cek, #peta, ...). Tautan lama tetap jalan karena id bagian tidak berubah.
import {$, halus, siarkan} from './inti.js';

const TAB_DARI = {beranda: 'beranda', cek: 'cek', peta: 'peta', statistik: 'statistik', lapor: 'lapor',
  lainnya: 'lainnya', berita: 'lainnya', publikasi: 'lainnya', gim: 'lainnya', metode: 'lainnya'};
const MODUL = {cek: ['./warga.js'], peta: ['./peta.js'], statistik: ['./statistik.js'], lapor: ['./lapor.js'], lainnya: ['./lainnya.js', './gim-modul.js']};
const JUDUL = {cuaca:'Cuaca dan lingkungan',cek: 'Cek wilayah', peta: 'Peta', statistik: 'Statistik', lapor: 'Lapor', lainnya: 'Berita, gim, dan data'};
const BERFILTER = ['beranda', 'cek', 'peta', 'statistik', 'lapor', 'lainnya'];   // filter ULP/periode hanya berlaku di tab ini
const JUDUL_DASAR = document.title;

const cache = new Map();
let siap = false, aktif = '';
function muat(p) {
  if (!cache.has(p)) cache.set(p, import(p).then(async m => { await m.mulai?.(); return m; })
    .catch(e => { cache.delete(p); console.error(e); }));
  return cache.get(p);
}
const modulTab = tab => siap ? Promise.all((MODUL[tab] || []).map(muat)).then(a => a[0]) : Promise.resolve();

// pindah ke tab; hasilnya modul utama tab itu (mis. peta) setelah siap dipakai
export function buka(tab) {
  if (location.hash.slice(1) !== tab) location.hash = tab; else tampil();
  return modulTab(tab);
}

function letakkanFilter(tab) {
  const f = $('.filter'); if (!f) return;
  f.hidden = !BERFILTER.includes(tab);
  if (f.hidden) return;
  const sec = document.getElementById(tab);
  if (tab === 'beranda') { const g = sec.querySelector('.hero-grid'); if (f.nextElementSibling !== g) sec.insertBefore(f, g); return; }
  const slot = sec.querySelector('[data-slot-filter]'); if (slot) { if (f.parentElement !== slot) slot.appendChild(f); return; }
  const h = sec.querySelector('h1, h2'), sesudah = h.nextElementSibling?.matches('p.muted') ? h.nextElementSibling : h;
  if (sesudah.nextElementSibling !== f) sesudah.after(f);
}

function tampil(pindah = true) {
  let id;
  try { id=decodeURIComponent(location.hash.slice(1)); } catch { id='beranda'; }
  const el=id?document.getElementById(id):null;
  let tab = (Object.prototype.hasOwnProperty.call(TAB_DARI,id) && TAB_DARI[id]) || el?.closest('[data-tab]')?.dataset.tab;
  if (!tab) { if (el) return; tab = 'beranda'; }     // mis. tautan "langsung ke isi": biarkan browser yang mengurus
  if(id!=='cuaca'&&!$('#cuaca').hidden){
    $('#cuaca').hidden=true;
    $('#lihat-cuaca').setAttribute('aria-expanded','false');
    $('#lihat-cuaca').textContent='Rincian cuaca';
  }
  const ganti = tab !== aktif;
  document.querySelectorAll('main > [data-tab]').forEach(s => { s.hidden = s.dataset.tab !== tab; if (ganti && aktif && !s.hidden) { s.classList.remove('masuk'); void s.offsetWidth; s.classList.add('masuk'); } });
  document.querySelectorAll('.tab a[data-ke]').forEach(a => a.dataset.ke === tab ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
  letakkanFilter(tab);
  document.title = JUDUL[tab] ? `${JUDUL[tab]} · ${JUDUL_DASAR}` : JUDUL_DASAR;
  aktif = tab;
  modulTab(tab);
  siarkan('tab', tab);
  if(id==='cuaca'){
    $('#cuaca').hidden=false;
    $('#lihat-cuaca').setAttribute('aria-expanded','true');
    $('#lihat-cuaca').textContent='Tutup rincian';
    siarkan('rincian-cuaca');
    requestAnimationFrame(()=>{ $('#lihat-cuaca').focus({preventScroll:true}); $('.cuaca-peta').scrollIntoView(); });
  } else if (el && id !== tab) requestAnimationFrame(() => el.scrollIntoView({behavior: ganti ? 'auto' : halus()}));
  else if (ganti) scrollTo(0, 0);
  if (ganti && pindah && id!=='cuaca') {   // pembaca layar dan pengguna papan ketik mulai dari judul tab baru
    const h = document.getElementById(tab)?.querySelector('h1, h2');
    if (h) { h.tabIndex = -1; h.focus({preventScroll: true}); }
  }
}

export function mulaiNavigasi() {
  addEventListener('hashchange', () => tampil());
  tampil(false);
  // tombol kembali ke atas
  const naik = document.createElement('button'); naik.type = 'button'; naik.className = 'naik'; naik.setAttribute('aria-label', 'Kembali ke atas'); naik.textContent = '↑'; naik.hidden = true;
  naik.addEventListener('click', () => scrollTo({top: 0, behavior: halus()})); document.body.appendChild(naik);
  addEventListener('scroll', () => { naik.hidden = scrollY < innerHeight * 1.5; }, {passive: true});
  // "/" langsung ke pencarian
  addEventListener('keydown', e => {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
    e.preventDefault();
    if (aktif === 'beranda' || aktif === 'cek') { $(aktif === 'cek' ? '#q' : '#q-cepat').focus(); return; }
    if(aktif==='peta'){ $('#peta-q').focus(); return; }
    buka('cek'); setTimeout(() => $('#q').focus(), 60);   // setelah fokus judul tab baru
  });
}
// dipanggil setelah data jadwal termuat: modul tab yang sedang terbuka boleh mulai
export function siapNavigasi() { siap = true; modulTab(aktif); }

