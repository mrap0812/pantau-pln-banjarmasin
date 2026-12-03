// Statistik: siapa menanggung jam malam, ketimpangan, tren, kalender, jam padam.
import {D, $, esc, fmt, jm, tglPendek, store, nama, tagULP, urut, ulpDari, ULPS, gini, pada} from './inti.js';
import {hitungNaik, pasangTip} from './gerak.js';

function bars() {
  const ks = urut().sort((a, b) => D.ST[b].tot - D.ST[a].tot), m = Math.max(...ks.map(k => D.ST[k].tot)), saya = store.get('kel');
  $('#bars').innerHTML = ks.map((kd, i) => { const s = D.ST[kd];
    return `<div class="bar ${kd === saya ? 'saya' : ''}" style="--i:${Math.min(i, 14)}"><span class="lbl">${esc(kd)} · ${esc(tagULP(kd) + nama(kd))}</span>
    <span class="trk"><span class="d" style="width:${(s.tot - s.mal) / m * 100}%"></span><span class="n" style="width:${s.mal / m * 100}%"></span></span>
    <span class="v">${s.n}× · ${fmt(s.tot)} j</span></div>`; }).join('')
    + `<p class="muted"><span style="color:var(--red)">■</span> malam (18.00-24.00) · <span style="color:var(--day)">■</span> siang/sore</p>`;
}

function kalender() {
  const hari = [...new Set(D.J.map(e => e.tanggal))], ks = urut();
  const sel = (kd, d) => { const ev = D.ST[kd].ev.filter(e => e.tanggal === d); if (!ev.length) return '<td></td>';
    const dur = ev.reduce((s, e) => s + e.dur, 0), mal = ev.some(e => e.mal), dar = ev.some(e => e.jenis === 'darurat');
    return `<td class="${mal ? 'n' : 'd'}" data-tip="${esc(kd + ' · ' + tglPendek(d) + ': ' + ev.map(e => jm(e.mulai) + '-' + jm(e.selesai) + (e.jenis === 'darurat' ? ' (darurat)' : '')).join(', '))}">${fmt(dur)}${dar ? '*' : ''}</td>`; };
  $('#kalender').innerHTML = `<thead><tr><th class="row">Kelompok</th>${hari.map(d => `<th>${tglPendek(d)}</th>`).join('')}</tr></thead><tbody>`
    + ks.map(kd => `<tr><th class="row">${esc(kd)} · ${esc(tagULP(kd) + nama(kd).split(' / ')[0])}</th>${hari.map(d => sel(kd, d)).join('')}</tr>`).join('') + '</tbody>';
  const w = $('#kalender').parentElement; requestAnimationFrame(() => { w.scrollLeft = w.scrollWidth; });
  pasangTip($('#kalender'));
}

function grafikJam() {
  const s = $('#jam'), h = Array(24).fill(0); if (grafikJam.ro) grafikJam.ro.disconnect(); let baru = true; pasangTip(s);
  D.J.forEach(e => { for (let t = Math.floor(e.a); t < Math.ceil(e.b); t++) { const ov = Math.min(e.b, t + 1) - Math.max(e.a, t); if (ov > 0) h[t % 24] += ov * e.kelompok.length; } });
  const draw = () => { if (!s.clientWidth || !s.clientHeight) return; const W = s.clientWidth, H = s.clientHeight, pl = 32, pb = 26, m = Math.max(...h), bw = (W - pl) / 24;
    s.innerHTML = h.map((v, i) => { const bh = (H - pb - 8) * v / m;
      return `<rect x="${pl + i * bw + 1}" y="${H - pb - bh}" width="${bw - 2}" height="${bh}" fill="${i >= 18 ? '#e4002b' : 'var(--day)'}" class="${baru ? 'tumbuh' : ''}" style="--i:${i}" data-tip="${String(i).padStart(2, '0')}.00-${String(i + 1).padStart(2, '0')}.00: ${fmt(v)} jam-kelompok"><title>${i}.00: ${fmt(v)} jam-kelompok</title></rect>`
        + (i % (W < 520 ? 6 : 3) === 0 ? `<text x="${pl + i * bw}" y="${H - 8}" font-size="12" fill="currentColor">${String(i).padStart(2, '0')}.00</text>` : ''); }).join('')
      + `<text x="0" y="14" font-size="12" fill="currentColor">${fmt(m)}</text><line x1="${pl}" x2="${W}" y1="${H - pb}" y2="${H - pb}" stroke="currentColor"/>`; baru = false; };
  const ro = grafikJam.ro = new ResizeObserver(() => requestAnimationFrame(draw)); ro.observe(s);
}

function ketimpangan() {
  const per = ULPS().filter(u => D.F.ulp === 'semua' || u === D.F.ulp).map(u => {
    const ks = urut().filter(k => ulpDari(k) === u && D.ST[k].ev.some(e => e.jenis !== 'darurat'));
    const tot = ks.map(k => D.ST[k].tot), mal = ks.reduce((a, k) => a + D.ST[k].mal, 0), t = tot.reduce((a, b) => a + b, 0);
    const tanpa = ks.filter(k => D.ST[k].mal === 0).length;
    return [`ULP ${u}`, gini(tot).toFixed(2).replace('.', ','), `Gini jam padam · ${ks.length} kelompok · ${t ? Math.round(mal / t * 100) : 0}% malam · ${tanpa} kelompok tak pernah padam malam`];
  });
  $('#ketimpangan').innerHTML = per.map(([a, b, c]) => `<div><span>${esc(a)}</span><b data-naik>${esc(b)}</b><span>${esc(c)}</span></div>`).join('');
  hitungNaik($('#ketimpangan'));
}
function tren() {
  const s = $('#tren'), hari = [...new Set(D.J.map(e => e.tanggal))].sort(), us = ULPS().filter(u => D.F.ulp === 'semua' || u === D.F.ulp);
  const WARNA = {'Lambung Mangkurat': 'var(--ink)', 'Ahmad Yani': '#a8a39a'};
  const d = hari.map(h => us.map(u => D.J.filter(e => e.tanggal === h && e.ulp === u).reduce((a, e) => a + e.dur * e.kelompok.length, 0)));
  $('#tren-leg').innerHTML = us.map(u => `<span><i style="background:${WARNA[u] || '#888'}"></i>ULP ${esc(u)}</span>`).join('');
  if (tren.ro) tren.ro.disconnect(); let baru = true; pasangTip(s);
  const draw = () => { if (!s.clientWidth || !s.clientHeight) return; const W = s.clientWidth, H = s.clientHeight, pl = 34, pb = 26, m = Math.max(1, ...d.map(r => r.reduce((a, b) => a + b, 0))), bw = (W - pl) / Math.max(1, hari.length);
    s.innerHTML = d.map((r, i) => { let y = H - pb; return r.map((v, j) => { const bh = (H - pb - 10) * v / m; y -= bh;
        return `<rect x="${pl + i * bw + 2}" y="${y}" width="${Math.max(1, bw - 4)}" height="${bh}" fill="${WARNA[us[j]] || '#888'}" class="${baru ? 'tumbuh' : ''}" style="--i:${Math.min(i, 30)}" data-tip="${esc(tglPendek(hari[i]) + ' · ULP ' + us[j] + ': ' + fmt(v) + ' jam-kelompok')}"><title>${tglPendek(hari[i])} · ULP ${us[j]}: ${fmt(v)} jam-kelompok</title></rect>`; }).join('')
      + (i % Math.ceil(hari.length / (W < 520 ? 6 : 14)) === 0 ? `<text x="${pl + i * bw + 40 > W ? W : pl + i * bw + 2}" text-anchor="${pl + i * bw + 40 > W ? 'end' : 'start'}" y="${H - 8}" font-size="12" fill="currentColor">${tglPendek(hari[i])}</text>` : ''); }).join('')
      + `<text x="0" y="14" font-size="12" fill="currentColor">${fmt(m)}</text><line x1="${pl}" x2="${W}" y1="${H - pb}" y2="${H - pb}" stroke="currentColor"/>`; baru = false; };
  tren.ro = new ResizeObserver(() => requestAnimationFrame(draw)); tren.ro.observe(s);
}

const gambar = () => { bars(); ketimpangan(); tren(); kalender(); grafikJam(); };
export function mulai() { gambar(); pada('render', gambar); pada('kel', bars); }
