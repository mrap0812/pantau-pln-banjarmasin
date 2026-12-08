/* Service worker: situs tetap bisa dibuka saat sinyal/listrik padam.
   Data (JSON) diambil dari jaringan dulu, jatuh ke cache bila offline. */
const VERSI = 'pantau-pln-v44';
// Yang dibutuhkan beranda dan cek wilayah saat offline. Peta, berita, dan gim ikut tersimpan setelah pernah dibuka.
const JS = ['main', 'lingkungan', 'peta-lingkungan', 'linimasa', 'inti', 'navigasi', 'beranda', 'cari', 'warga', 'peta', 'statistik', 'lapor', 'lainnya', 'gim-modul', 'gerak'].map(n => `assets/js/${n}.js`);
const INTI = ['./', 'index.html', 'assets/style.css', 'assets/gim.js', 'assets/ikon.svg', 'assets/vendor/font/archivo.css', 'assets/vendor/font/archivo-latin.woff2', 'config.json', 'data/jadwal.json', 'data/kelompok.json', ...JS];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSI).then(c => c.addAll(INTI)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('pantau-pln-v') && k !== VERSI).map(k => caches.delete(k)))).then(() => self.clients.claim())));

// Abaikan parameter pencarian hanya untuk dokumen aplikasi.
// Tautan ?kel= tetap dibaca oleh aplikasi tanpa menyimpan URL pribadi.
async function ambil(request) {
  const url = new URL(request.url);
  const halaman = request.mode === 'navigate' &&
    [self.registration.scope, new URL('index.html', self.registration.scope).href].includes(url.origin + url.pathname);
  const key = halaman ? self.registration.scope : request;
  const data = /\.(json|geojson)$/.test(url.pathname);
  const utama = /\/data\/(jadwal|kelompok)\.json$/.test(url.pathname);
  const cache = await caches.open(VERSI).catch(() => null);
  const tersimpan = () => cache?.match(key).catch(() => null);
  if (!data && !halaman && !url.pathname.endsWith('.html')) {
    const hit = await tersimpan();
    if (hit) return hit;
  }
  let r;
  try {
    r = await fetch(request, utama && AbortSignal.timeout ? {signal: AbortSignal.timeout(10000)} : {});
    if (!r.ok) throw Error('Respons gagal');
    if (url.pathname.endsWith('/lingkungan.json')) {
      const d = await r.clone().json();
      if (!d?.cuaca || !d?.udara) throw Error('Format lingkungan');
    }
    if (utama) {
      const isi = await r.clone().json();
      if (!Array.isArray(url.pathname.endsWith('/jadwal.json') ? isi?.jadwal : isi)) {
        throw Error('Format data tidak sesuai');
      }
    }
  } catch {
    const hit = await tersimpan();
    if (!hit) return r && !r.ok ? r : Response.error();
    if (!utama && !url.pathname.endsWith('/lingkungan.json') && !url.pathname.endsWith('/sinkron.json') && !url.pathname.endsWith('/berita.json')) return hit;
    return new Response(hit.body, {headers: {'Content-Type':'application/json','X-Pantau-Salinan':'1'}});
  }
  if (cache && r.status === 200) await cache.put(key, r.clone()).catch(() => {});
  return r;
}
self.addEventListener('fetch', e => {
  if (e.request.method === 'GET' && e.request.url.startsWith(self.registration.scope)) {
    e.respondWith(ambil(e.request));
  }
});
