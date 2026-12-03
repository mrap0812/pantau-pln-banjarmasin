/**
 * Penampung "Lapor padam warga" untuk situs Pantau PLN Banjarmasin.
 * Pasang di Google Sheets: Ekstensi > Apps Script, tempel seluruh isi file ini, lalu
 * Terapkan > Penerapan baru > Aplikasi web (Jalankan sebagai: saya; Akses: siapa saja).
 * Salin URL /exec ke config.json pada kunci "laporan_warga_url".
 *
 * Yang disimpan: waktu, kode kelompok, status (padam/nyala), kode acak perangkat.
 * Tidak ada nama, nomor HP, atau lokasi yang dikirim situs.
 */
const NAMA_SHEET = 'Laporan';
const KODE_SAH = /^(?:[A-M]|Y[1-9])$/;
const BATAS_PER_JAM = 400;          // pengaman banjir kiriman
const JENDELA_JAM = 48;             // yang ditampilkan ke situs

function lembar_() {
  const ss = SpreadsheetApp.getActive();
  let sh = ss.getSheetByName(NAMA_SHEET);
  if (!sh) { sh = ss.insertSheet(NAMA_SHEET); sh.appendRow(['waktu', 'kelompok', 'status', 'perangkat']); }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const p = (e && e.parameter) || {};
  if (p.hp) return json_({ok: true});                       // isian jebakan bot
  const kode = String(p.kelompok || ''), status = String(p.status || ''), dev = String(p.perangkat || '').replace(/[^a-z0-9]/gi, '').slice(0, 12);
  if (!KODE_SAH.test(kode) || !['padam', 'nyala'].includes(status) || dev.length < 6) return json_({ok: false, galat: 'isian tidak sah'});
  const kunci = LockService.getScriptLock();
  if (!kunci.tryLock(5000)) return json_({ok: false, galat: 'sibuk'});
  try {
    const props = PropertiesService.getScriptProperties();
    const jam = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMddHH');
    const n = Number(props.getProperty('n' + jam) || 0);
    if (n >= BATAS_PER_JAM) return json_({ok: false, galat: 'batas'});
    props.setProperty('n' + jam, String(n + 1));
    // satu perangkat paling sering sekali per 10 menit untuk tiap status
    const akhir = Number(props.getProperty('d' + dev + status) || 0);
    if (Date.now() - akhir < 10 * 60e3) return json_({ok: false, galat: 'terlalu sering'});
    props.setProperty('d' + dev + status, String(Date.now()));
    lembar_().appendRow([new Date(), kode, status, dev]);
    return json_({ok: true});
  } finally { kunci.releaseLock(); }
}

function doGet() {
  const batas = Date.now() - JENDELA_JAM * 3600e3;
  const rows = lembar_().getDataRange().getValues().slice(1);
  const laporan = rows.filter(r => r[0] instanceof Date && r[0].getTime() >= batas)
    .map(r => ({w: r[0].toISOString(), k: r[1], s: r[2], d: String(r[3]).slice(0, 6)}));
  return json_({diperbarui: new Date().toISOString(), laporan});
}

/** Jalankan manual sesekali (atau pasang pemicu harian) untuk membersihkan penanda perangkat lama. */
function bersihkan() {
  const props = PropertiesService.getScriptProperties(), semua = props.getProperties(), kini = Date.now();
  Object.keys(semua).forEach(k => {
    if (k[0] === 'd' && kini - Number(semua[k]) > 86400e3) props.deleteProperty(k);
    if (k[0] === 'n' && k.slice(1) < Utilities.formatDate(new Date(kini - 86400e3), 'Asia/Makassar', 'yyyyMMddHH')) props.deleteProperty(k);
  });
}
