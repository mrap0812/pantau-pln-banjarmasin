// Lapor padam warga: kiriman ke Apps Script milik pengelola (config.json: laporan_warga_url).
import {D, $, esc, store, nama, pada} from './inti.js';

let WARGA = [];
function warga() {
  const url = D.CFG.laporan_warga_url;
  if (!url || !/^https:\/\/script\.google\.com\//.test(url)) return;   // fitur mati bila belum dipasang
  $('#warga').hidden = false;
  const sel = $('#w-kel');
  const pilihan = () => {
    const lama = sel.value || store.get('kel');
    sel.innerHTML = D.K.filter(g => D.J.some(e => e.kelompok.includes(g.kode))).map(g => `<option value="${esc(g.kode)}">${esc(g.kode)} · ${esc(nama(g.kode))}</option>`).join('');
    if ([...sel.options].some(o=>o.value===lama)) sel.value = lama;
    wargaRingkas();
  };
  pilihan();
  pada('render', pilihan);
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
  WARGA.filter(x => D.ST[x.k] && Date.parse(x.w) >= batas && /^(?:[A-M]|Y[1-9])$/.test(x.k)).sort((a, b) => a.w.localeCompare(b.w)).forEach(x => {
    const p = per[x.k] ||= {padam: new Set(), nyala: new Set(), akhir: x.w, akhirS: x.s};
    p[x.s === 'nyala' ? 'nyala' : 'padam'].add(x.d); p.akhir = x.w; p.akhirS = x.s;
  });
  const terjadwal = (kd, iso) => D.J.some(e => {
    const jam = (Date.parse(iso) - Date.parse(e.tanggal+'T00:00:00+08:00')) / 36e5;
    return e.kelompok.includes(kd) && jam >= e.a - 0.5 && jam <= e.b + 0.5;
  });
  const baris = Object.entries(per).filter(([, p]) => p.padam.size).sort((a, b) => b[1].padam.size - a[1].padam.size).map(([kd, p]) => {
    const jam = new Date(p.akhir).toLocaleTimeString('id-ID', {hour: '2-digit', minute: '2-digit', timeZone:'Asia/Makassar'}).replace(':', '.');
    const luar = !terjadwal(kd, p.akhir);
    return `<li><div><b>${esc(kd)}</b> · ${esc(nama(kd))}</div><span>${p.padam.size} perangkat melapor padam${p.nyala.size ? `, ${p.nyala.size} melapor sudah menyala` : ''} · terakhir ${esc(jam)}</span>${luar ? '<em class="luar">di luar jadwal</em>' : '<em>sesuai jadwal</em>'}</li>`;
  });
  $('#w-ringkas').innerHTML = baris.length ? `<h3>Laporan warga 6 jam terakhir</h3><ul class="w-list">${baris.join('')}</ul><p class="muted">Laporan warga belum diverifikasi. "Di luar jadwal" berarti tidak ada jadwal PLN yang tercatat untuk kelompok itu pada jam tersebut.</p>` : '<p class="muted">Belum ada laporan warga dalam 6 jam terakhir.</p>';
}

export function mulai() { warga(); pada('kel', kd => { const s = $('#w-kel'); if (kd && s && [...s.options].some(o => o.value === kd)) s.value = kd; }); }
