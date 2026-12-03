// Gim satir dan lencana (mesin gim di assets/gim.js dimuat saat tab dibuka).
import {D, $, esc, fmt, tgl, store, nama, tagULP, urut, muatSkrip, pada, halus} from './inti.js';

function lencana() {
  const ks = urut().filter(k => D.ST[k].ev.some(e => e.jenis !== 'darurat')); if (!ks.length) return;
  const by = f => ks.slice().sort((a, b) => f(b) - f(a))[0];
  const malam = by(k => D.ST[k].mal), sering = by(k => D.ST[k].n), aman = by(k => -D.ST[k].tot), siang = by(k => D.ST[k].tot - D.ST[k].mal);
  const kantorLibur = ks.filter(k => D.ST[k].ev.length && D.ST[k].ev.every(e => [0, 6].includes(new Date(e.tanggal + 'T00:00').getDay())));
  const L = [
    ['Piala Lilin Emas', malam, `${fmt(D.ST[malam].mal)} jam gelap di jam makan malam. Selamat, keluarga Anda kini mahir makan sambil meraba.`],
    ['Pelanggan Setia Gelap', sering, `${D.ST[sering].n} kali padam. Loyalitas yang tidak pernah Anda minta.`],
    ['Penghargaan Zona Nyaman', aman, `Hanya ${fmt(D.ST[aman].tot)} jam. Entah beruntung, entah prioritas; kriterianya belum diumumkan PLN.`],
    ['Juara Siang Bolong', siang, `${fmt(D.ST[siang].tot - D.ST[siang].mal)} jam padam saat jam kerja. Kipas angin kantor ikut libur.`],
    ...kantorLibur.map(k => ['Padam Saat Kantor Libur', k, `Semua ${D.ST[k].n} jadwal padamnya jatuh di Sabtu/Minggu. Hari kerja aman tenteram.`])
  ];
  $('#lencana').innerHTML = L.map(([j, k, t]) => `<div><b>${esc(j)}</b><span>${esc(k)} · ${esc(tagULP(k) + nama(k))}</span><p>${esc(t)}</p></div>`).join('');
}

function isiPilihanGim() {
  const sel = $('#g-kel'), simpan = store.get('kel') || sel.value;
  const ks = D.KALL.map(g => g.kode).filter(kd => D.JALL.some(e => e.kelompok.includes(kd)));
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
    const kd = $('#g-kel').value, evs = D.JALL.filter(e => e.kelompok.includes(kd));
    if (!evs.length) return;
    store.set('kel', kd); hasil.hidden = true;
    G.mulai(evs); $('#g-kanvas').scrollIntoView({block: 'center', behavior: halus()});
  });
  tulisRekor();
}

export async function mulai() {
  await muatSkrip('assets/gim.js');
  gim(); isiPilihanGim(); lencana();
  pada('render', () => { isiPilihanGim(); lencana(); }); pada('kel', isiPilihanGim);
}
