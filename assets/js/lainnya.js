// Lainnya: arsip pengumuman, berita, data terbuka.
import {D, $, esc, tgl, jm, amanUrl, kecil, nama, unduh, getJSON, SINGKAT, pada} from './inti.js';

function poster() {
  const ig = D.CFG.instagram_pln, wa = D.CFG.saluran_wa_pln;
  $('#sumber-link').innerHTML = 'Arsip mengikuti filter. Jadwal dari berita diekstraksi otomatis dan dapat memerlukan koreksi.'
    + (ig ? ` <a href="${esc(amanUrl(ig))}" rel="noopener noreferrer">Instagram PLN</a>` : '') + (wa ? ` · <a href="${esc(amanUrl(wa))}" rel="noopener noreferrer">Saluran WhatsApp PLN</a>` : '');
  const lb = $('#lightbox');
  $('#poster').addEventListener('click', ev => { if (ev.target.id === 'semua-poster') { poster.semua = true; posterRender(); return; } const b = ev.target.closest('[data-img]'); if (!b) return; lb.querySelector('img').src = b.dataset.img; lb.hidden = false; });
  lb.addEventListener('click', () => { lb.hidden = true; });
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') lb.hidden = true; });
}
let ARSIP = {};
function posterRender() {
  $('#portal').innerHTML = Object.entries(D.sinkron?.portal || {}).map(([host, label]) =>
    `<li><a href="${esc(amanUrl('https://' + host + '/'))}" target="_blank" rel="noopener noreferrer">${esc(label)}</a></li>`).join('');
  const semua = poster.semua, rev = D.J.slice().reverse();
  // Jadwal yang berasal dari berita dikelompokkan per artikel: satu kartu ringkas, bukan satu kotak per jam.
  const art = new Map();
  for (const e of rev) {
    const bukti = {...e.bukti_berita};
    if (e.sumber_url && !bukti[e.sumber_url]) bukti[e.sumber_url] = e.kelompok;
    for (const [url, kelompok] of Object.entries(bukti)) {
      if (!art.has(url)) art.set(url, {url, tanggal:e.tanggal, ev:[]});
      art.get(url).ev.push({...e, kelompok, ulp:e.ulp || 'Lambung Mangkurat'});
    }
  }
  const arts = [...art.values()], na = semua ? arts.length : 4;
  $('#arsip-berita').innerHTML = arts.length ? `<h3>Sumber berita per jadwal</h3><ul class="arsip">${arts.slice(0, na).map(a => `<li><div><b>${esc(tgl(a.tanggal))}</b> <a href="${esc(amanUrl(a.url))}" rel="noopener noreferrer" target="_blank">artikel sumber</a>${ARSIP[a.url]?.wayback ? ` · <a href="${esc(amanUrl(ARSIP[a.url].wayback))}" rel="noopener noreferrer" target="_blank" title="Salinan berstempel waktu di archive.org">arsip Wayback</a>` : ''}${ARSIP[a.url]?.salinan ? ` · <a href="${esc(ARSIP[a.url].salinan)}" target="_blank" title="Salinan daftar pengumuman, waktu pengambilan, dan sidik SHA-256 halaman">salinan bukti</a>` : ''}</div><ul>${a.ev.slice().sort((x, y) => x.mulai.localeCompare(y.mulai) || x.ulp.localeCompare(y.ulp)).map(e => `<li class="${e.mal ? 'm' : ''}"><span>${esc(jm(e.mulai))}-${esc(jm(e.selesai))}</span> ${esc(SINGKAT[e.ulp] || e.ulp)} · ${esc(e.kelompok.join(', '))}</li>`).join('')}</ul></li>`).join('')}</ul>` : '';
  const list = rev.filter(e => e.poster);
  { $('#poster').innerHTML = (list.length ? '<h3>Poster resmi</h3>' : '') + (semua ? list : list.slice(0, 10)).map(e => `<figure><button data-img="${esc(e.poster)}" aria-label="Perbesar pengumuman ${esc(e.tanggal)}"><img loading="lazy" decoding="async" width="300" height="467" src="${esc(kecil(e.poster))}" alt="Pengumuman PLN ${esc(tgl(e.tanggal))} ${esc(jm(e.mulai))}-${esc(jm(e.selesai))}"></button>
    <figcaption><b>${esc(tgl(e.tanggal))} · ${esc(jm(e.mulai))}-${esc(jm(e.selesai))}</b>${e.jenis === 'darurat' ? '<span style="color:var(--red)">DARURAT</span> · ' : ''}ULP ${esc(e.ulp)} · Kelompok ${esc(e.kelompok.join(', '))} · ${esc(e.alasan)}</figcaption></figure>`).join('')
    + (!semua && (list.length > 10 || arts.length > na) ? `<p><button type="button" class="ghost" id="semua-poster">Tampilkan semua (${arts.length} artikel, ${list.length} poster)</button></p>` : ''); }
}

function gangguanRender() {
  $('#gangguan').innerHTML = D.GANGGUAN.map(g => `<article><b>${esc(tgl(g.tanggal))} · ULP ${esc(g.ulp)} · ${esc(g.jenis)}</b>
    <p>Penyebab menurut PLN: ${esc(g.penyebab)}. Wilayah: ${esc(g.wilayah)}.</p><p class="muted">${esc(g.catatan)} Sumber: ${esc(g.sumber)}${g.poster ? ` · <a href="${esc(amanUrl(g.poster))}">tangkapan layar</a>` : ''}</p></article>`).join('');
}

let batas = innerWidth < 700 ? 10 : 25;
function berita(br) {
  gangguanRender();
  const info = $('#berita-info'), ol = $('#daftar-berita'), q = $('#qb'), lagi = $('#berita-lagi');
  if (!br || !br.berita?.length) { info.textContent = 'Berita belum tersedia. Coba tombol Perbarui atau buka direktori portal.'; return; }
  const rel = iso => { if (!iso) return ''; const m = (Date.now() - new Date(iso)) / 6e4;
    return m < 60 ? `${Math.max(1, Math.round(m))} menit lalu` : m < 1440 ? `${Math.round(m / 60)} jam lalu` : new Date(iso).toLocaleDateString('id-ID', {day: 'numeric', month: 'short', year: 'numeric'}); };
  info.textContent = `${br.berita.length} berita dari Google News, ANTARA, RRI, dan media lokal · diperbarui otomatis ${rel(br.diperbarui)}. Judul dan isi milik media masing-masing.`;

  const jenis = $('#jenis-berita');
  const tampil = () => {
    const kata = q.value.toLowerCase().trim().split(/\s+/);
    const list = br.berita.filter(b => {
      const teks = (b.judul + ' ' + b.sumber).toLowerCase();
      return kata.every(k => teks.includes(k)) && (!jenis.value ||
        (jenis.value === 'cocok' ? D.sinkron?.artikel?.[b.url] === 'Sesi cocok' :
          /jadwal|pemadaman bergilir|giliran padam/i.test(b.judul)));
    });
    // judul yang sama dari beberapa media digabung jadi satu baris
    const sama = new Map(), unik = [];
    for (const b of list) { const k = b.judul.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
      if (sama.has(k)) { const u = sama.get(k); if (!u.lain.includes(b.sumber) && b.sumber !== u.sumber) u.lain.push(b.sumber); continue; }
      const u = {...b, lain: []}; sama.set(k, u); unik.push(u); }
    $('#jumlah-berita').textContent = unik.length + ' berita' + (unik.length < list.length ? ` (${list.length - unik.length} judul kembar digabung)` : '') + (list.length < br.berita.length ? ' sesuai saringan' : '');
    ol.innerHTML = unik.slice(0, batas).map(b => `<li><time datetime="${esc(b.terbit || '')}">${esc(rel(b.terbit))}</time><div>${/jadwal pemadaman|jadwal padam|pemadaman bergilir/i.test(b.judul) ? '<span class="tag">jadwal</span>' : ''}<a href="${esc(amanUrl(b.url))}" rel="noopener noreferrer" target="_blank">${esc(b.judul)}</a><small>${esc(b.sumber)}${b.lain.length ? ' · juga di ' + esc(b.lain.join(', ')) : ''}</small>${D.sinkron?.artikel?.[b.url] ? '<strong class="status-artikel">'+esc(D.sinkron.artikel[b.url])+'</strong>' : ''}</div></li>`).join('') || '<li><span></span><span class="muted">Tidak ada yang cocok.</span></li>';
    lagi.hidden = unik.length <= batas; };
  jenis.onchange = q.oninput = () => { batas = 25; tampil(); }; lagi.onclick = () => { batas += 25; tampil(); }; tampil();
}

export async function mulai() {
  poster(); posterRender(); pada('render', () => { posterRender(); gangguanRender(); });
  getJSON('data/arsip.json').then(a => { ARSIP = a.arsip || {}; posterRender(); }).catch(() => {});
  $('#csv').addEventListener('click', () => unduh('jadwal-pemadaman-up3-banjarmasin.csv',
    'ulp,tanggal,mulai,selesai,durasi_jam,jam_malam,kelompok,nama_kelompok,alasan\n' + D.J.flatMap(e => e.kelompok.map(kd =>
      [`"${e.ulp}"`, e.tanggal, e.mulai, e.selesai, e.dur, e.mal, kd, `"${nama(kd)}"`, `"${e.alasan}"`].join(','))).join('\n'), 'text/csv'));
  berita(D.berita);
  pada('sumber', () => berita(D.berita));
}

