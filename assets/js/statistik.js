// Statistik: siapa menanggung jam malam, ketimpangan, tren, kalender, jam padam.
import {D, $, esc, fmt, jm, tglPendek, store, nama, tagULP, urut, ulpDari, ULPS, gini, pada} from './inti.js';
import {hitungNaik, pasangTip} from './gerak.js';

const URUT = {tot: s => s.tot, mal: s => s.mal, pct: s => s.tot ? s.mal / s.tot : 0, n: s => s.n};
let urutBar = URUT[store.get('urut-bar')] ? store.get('urut-bar') : 'tot';
const median = a => { const s = [...a].sort((x, y) => x - y), n = s.length; return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0; };
const persen = s => s.tot ? Math.round(s.mal / s.tot * 100) : 0;
function bars() {
  const f = URUT[urutBar], ks = urut().sort((a, b) => f(D.ST[b]) - f(D.ST[a]) || D.ST[b].tot - D.ST[a].tot);
  const saya = store.get('kel'), med = median(ks.map(k => D.ST[k].tot));
  const nilai = ks.map(k => f(D.ST[k])), tengah = median(nilai);
  const skala = urutBar === 'pct' ? 1 : Math.max(...nilai, 1);
  const satuan = x => urutBar === 'pct' ? fmt(x * 100) + '%' : fmt(x) + (urutBar === 'n' ? ' sesi' : ' jam');
  const atas = ks.filter(k => f(D.ST[k]) === nilai[0]);
  $('#baca-bar').textContent = ks.length ? 'Tertinggi ' + satuan(nilai[0]) + ' (' + atas.join(', ') +
    '). Median ' + satuan(tengah) + ' dari ' + ks.length + ' kelompok. ' +
    (urutBar === 'pct' ? 'Persentase menunjukkan bagian durasi malam dari seluruh jam tiap kelompok.' : '') : 'Belum ada kelompok untuk dibandingkan.';
  const nilaiV = s => urutBar === 'mal' ? `${fmt(s.mal)} j malam` : urutBar === 'pct' ? `${persen(s)}% malam` : urutBar === 'n' ? `${s.n}× padam` : `${s.n}× · ${fmt(s.tot)} j`;
  document.querySelectorAll('#urut-bar button').forEach(b => { b.classList.toggle('on', b.dataset.u === urutBar); b.setAttribute('aria-pressed', b.dataset.u === urutBar); });
  $('#bars').innerHTML = ks.map((kd, i) => { const s = D.ST[kd];
    const tip = `${kd} · ${nama(kd)}: ${s.n}× padam, ${fmt(s.tot)} jam (${fmt(s.mal)} jam malam, ${persen(s)}%)${s.n ? `, rata-rata ${fmt(s.tot / s.n)} jam sekali padam` : ''}`;
    return `<div class="bar ${kd === saya ? 'saya' : ''}" style="--i:${Math.min(i, 14)}" data-tip="${esc(tip)}"><span class="lbl">${esc(kd)} · ${esc(tagULP(kd) + nama(kd))}</span>
    <span class="trk"><span class="d" style="width:${(urutBar === "tot" ? s.tot - s.mal : 0) / skala * 100}%"></span><span class="n" style="width:${(urutBar === "tot" ? s.mal : f(s)) / skala * 100}%"></span><i class="med" style="left:${tengah / skala * 100}%"></i></span>
    <span class="v">${nilaiV(s)}</span></div>`; }).join('')
    + `<p class="muted">${urutBar === 'tot' ? '<span style="color:var(--red)">■</span> malam · <span style="color:var(--day)">■</span> siang/sore · ' : ''}<span class="med-leg"></span> median ${satuan(tengah)} · pilih batang untuk rincian</p>`;
  pasangTip($('#bars'));
  // wilayah saya dibanding kelompok lain
  const b = $('#saya-banding'), s = D.ST[saya];
  b.hidden = !s?.n;
  if (s?.n) {
    const malamUrut = ks.filter(k => D.ST[k].mal > s.mal).length + 1;
    b.innerHTML = `<p class="kicker">Wilayah saya: ${esc(saya)} · ${esc(nama(saya))}</p><p><b>${fmt(s.tot)} jam</b> padam dalam ${s.n} kali, <b>${persen(s)}%</b> di jam malam. `
      + `Itu <b>${med ? fmt(s.tot / med) + '×' : '-'}</b> median semua kelompok, peringkat <b>${ks.filter(k => D.ST[k].tot > s.tot).length + 1}</b> dari ${ks.length} untuk total jam dan <b>${malamUrut}</b> untuk jam malam.</p>`;
  }
}

function lorenz() {
  const s = $('#lorenz'), us = ULPS().filter(u => D.F.ulp === 'semua' || u === D.F.ulp), WARNA = {'Lambung Mangkurat': 'var(--ink)', 'Ahmad Yani': '#a8a39a'};
  const kurva = us.map(u => { const t = urut().filter(k => ulpDari(k) === u && D.ST[k].ev.some(e => e.jenis !== 'darurat')).map(k => D.ST[k].tot).sort((a, b) => a - b), tot = t.reduce((a, b) => a + b, 0);
    let c = 0; return {u, n: t.length, tot, p: [[0, 0], ...t.map((v, i) => [(i + 1) / t.length, tot ? (c += v) / tot : 0])]}; }).filter(k => k.n > 1 && k.tot);
  const atas = k => { const n = Math.max(1, Math.round(k.n * 0.2)), t = k.p[k.n][1] - k.p[k.n - n][1]; return [n, Math.round(t * 100)]; };
  $('#lorenz-teks').textContent = kurva.map(k => { const [n, pr] = atas(k); return `ULP ${k.u}: ${n} kelompok terberat (${Math.round(n / k.n * 100)}%) menanggung ${pr}% jam padam.`; }).join(' ');
  if (lorenz.ro) lorenz.ro.disconnect(); pasangTip(s);
  const draw = () => { if (!s.clientWidth || !s.clientHeight) return; const W = s.clientWidth, H = s.clientHeight, p = 34, S = Math.min(W - p - 10, H - p - 10), x0 = p, y0 = 10 + S;
    const X = v => x0 + v * S, Y = v => y0 - v * S;
    s.innerHTML = `<rect x="${x0}" y="${y0 - S}" width="${S}" height="${S}" fill="none" stroke="currentColor" stroke-opacity=".25"/>`
      + `<line x1="${X(0)}" y1="${Y(0)}" x2="${X(1)}" y2="${Y(1)}" stroke="currentColor" stroke-dasharray="4 4" stroke-opacity=".6"/>`
      + `<text x="${X(.52)}" y="${Y(.56)}" font-size="12" fill="currentColor" transform="rotate(-45 ${X(.52)} ${Y(.56)})">rata</text>`
      + kurva.map(k => `<polygon points="${k.p.map(([a, b]) => `${X(a)},${Y(b)}`).join(' ')} ${X(1)},${Y(1)}" fill="${WARNA[k.u] || '#888'}" fill-opacity=".12"/>`
        + `<polyline points="${k.p.map(([a, b]) => `${X(a)},${Y(b)}`).join(' ')}" fill="none" stroke="${WARNA[k.u] || '#888'}" stroke-width="3"/>`
        + k.p.slice(1).map(([a, b], i) => `<circle cx="${X(a)}" cy="${Y(b)}" r="6" fill="${WARNA[k.u] || '#888'}" data-tip="${esc(`ULP ${k.u}: ${i + 1} dari ${k.n} kelompok paling ringan menanggung ${Math.round(b * 100)}% jam padam`)}"/>`).join('')).join('')
      + `<text x="${X(0)}" y="${y0 + 18}" font-size="12" fill="currentColor">0%</text><text x="${X(1)}" y="${y0 + 18}" font-size="12" fill="currentColor" text-anchor="end">100% kelompok</text>`
      + `<text x="${x0 - 4}" y="${Y(1) + 10}" font-size="12" fill="currentColor" text-anchor="end">100%</text><text x="${x0 - 4}" y="${Y(0)}" font-size="12" fill="currentColor" text-anchor="end">0%</text>`
      + kurva.map((k, i) => `<text x="${X(0) + 8}" y="${Y(1) + 18 + i * 16}" font-size="12" fill="${WARNA[k.u] || '#888'}" font-weight="700">■ ULP ${esc(k.u)} · Gini ${gini(urut().filter(c => ulpDari(c) === k.u && D.ST[c].ev.some(e => e.jenis !== 'darurat')).map(c => D.ST[c].tot)).toFixed(2).replace('.', ',')}</text>`).join(''); };
  lorenz.ro = new ResizeObserver(() => requestAnimationFrame(draw)); lorenz.ro.observe(s);
}

const HARI_P = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu', 'Minggu'];
const SKALA = ['#f6e7e9', '#f0b8c1', '#e97a8c', '#e4002b', '#8f001b'];
function pola() {
  const s = $('#pola'), v = HARI_P.map(() => Array(24).fill(0)), ada = HARI_P.map(() => new Set());
  const hr = t => (new Date(t + 'T12:00:00Z').getUTCDay() + 6) % 7;
  D.J.forEach(e => { const d = hr(e.tanggal); ada[d].add(e.tanggal);
    for (let t = Math.floor(e.a); t < Math.ceil(Math.min(e.b, 24)); t++) { const ov = Math.min(e.b, t + 1) - Math.max(e.a, t); if (ov > 0) v[d][t] += ov * e.kelompok.length; } });
  [...new Set(D.J.map(e => e.tanggal))].forEach(t => ada[hr(t)].add(t));
  const r = v.map((b, d) => b.map(x => ada[d].size ? x / ada[d].size : 0)), m = Math.max(0.01, ...r.flat());
  if (pola.ro) pola.ro.disconnect(); pasangTip(s);
  const draw = () => { if (!s.clientWidth || !s.clientHeight) return; const W = s.clientWidth, H = s.clientHeight, pl = W < 520 ? 34 : 62, pb = 20, cw = (W - pl) / 24, ch = (H - pb) / 7;
    s.innerHTML = r.map((b, d) => `<text x="${pl - 6}" y="${d * ch + ch / 2 + 4}" font-size="12" fill="currentColor" text-anchor="end">${W < 520 ? HARI_P[d].slice(0, 3) : HARI_P[d]}</text>`
      + b.map((x, t) => `<rect x="${pl + t * cw + .5}" y="${d * ch + .5}" width="${cw - 1}" height="${ch - 1}" fill="${x ? SKALA[Math.min(4, Math.floor(x / m * 5))] : 'var(--soft)'}" data-tip="${esc(`${HARI_P[d]} ${String(t).padStart(2, '0')}.00-${String(t + 1).padStart(2, '0')}.00: rata-rata ${fmt(x)} jam-kelompok (dari ${ada[d].size} hari ${HARI_P[d]} berdata)`)}"/>`).join('')).join('')
      + [0, 6, 12, 18].map(t => `<text x="${pl + t * cw}" y="${H - 4}" font-size="12" fill="currentColor">${String(t).padStart(2, '0')}.00</text>`).join('')
      + `<line x1="${pl + 18 * cw}" x2="${pl + 18 * cw}" y1="0" y2="${H - pb}" stroke="currentColor" stroke-width="2"/>`; };
  pola.ro = new ResizeObserver(() => requestAnimationFrame(draw)); pola.ro.observe(s);
}

// Unduh grafik SVG sebagai PNG, lengkap dengan judul dan sumber, untuk dilampirkan di laporan.
function warnaVar(v) { const el = document.createElement('i'); el.style.color = `var(--${v})`; document.body.appendChild(el); const c = getComputedStyle(el).color; el.remove(); return c; }
function unduhGrafik(id, judul) {
  const svg = document.getElementById(id); if (!svg?.clientWidth) return;
  const W = svg.clientWidth, H = svg.clientHeight, ink = warnaVar('ink'), bg = warnaVar('bg');
  const k = svg.cloneNode(true); k.setAttribute('xmlns', 'http://www.w3.org/2000/svg'); k.setAttribute('width', W); k.setAttribute('height', H);
  k.querySelectorAll('[class]').forEach(x => x.removeAttribute('class')); k.querySelectorAll('title').forEach(x => x.remove());
  const isi = new XMLSerializer().serializeToString(k).replace(/var\(--([a-z-]+)\)/g, (_, v) => warnaVar(v)).replace(/currentColor/g, ink).replace(/<svg /, `<svg style="font-family:Arial,sans-serif;color:${ink}" `);
  const img = new Image();
  img.onload = () => {
    // teks dibungkus agar tetap utuh pada grafik sempit (layar HP)
    const ukur = document.createElement('canvas').getContext('2d'), lebar = W;
    const bungkus = (t, font) => { ukur.font = font; const out = []; let l = ''; t.split(' ').forEach(w => { const c = l ? l + ' ' + w : w; if (ukur.measureText(c).width > lebar && l) { out.push(l); l = w; } else l = c; }); out.push(l); return out; };
    const fJ = '700 18px Archivo, Arial, sans-serif', fK = '12px Archivo, Arial, sans-serif';
    const jl = bungkus(judul, fJ), sub = bungkus(`${D.F.ulp === 'semua' ? 'ULP Lambung Mangkurat dan Ahmad Yani' : 'ULP ' + D.F.ulp} · data pengumuman PLN ${tglPendek(D.J[0].tanggal)} s.d. ${tglPendek(D.J[D.J.length - 1].tanggal)}`, fK),
      sbr = bungkus('Sumber: Pantau PLN Banjarmasin · mrap0812.github.io/pantau-pln-banjarmasin', fK);
    const sk = 2, pad = 24, atas = 18 + jl.length * 22 + sub.length * 16 + 10, bawah = 20 + sbr.length * 16, c = document.createElement('canvas'); c.width = (W + pad * 2) * sk; c.height = (H + atas + bawah) * sk;
    const x = c.getContext('2d'); x.scale(sk, sk); x.fillStyle = bg; x.fillRect(0, 0, W + pad * 2, H + atas + bawah);
    let y = 18; x.fillStyle = ink; x.font = fJ; jl.forEach(t => { y += 22; x.fillText(t, pad, y - 6); });
    x.font = fK; sub.forEach(t => { y += 16; x.fillText(t, pad, y - 2); });
    x.drawImage(img, pad, atas);
    x.fillStyle = '#777'; sbr.forEach((t, i) => x.fillText(t, pad, atas + H + 24 + i * 16));
    c.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `pantau-pln-${id}-${D.J[D.J.length - 1].tanggal}.png`; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/png');
  };
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(isi);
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

const gambar = () => { bars(); ketimpangan(); lorenz(); tren(); kalender(); grafikJam(); pola(); };
export function mulai() {
  gambar(); pada('render', gambar); pada('kel', bars);
  $('#urut-bar').addEventListener('click', ev => { const b = ev.target.closest('[data-u]'); if (!b) return; urutBar = b.dataset.u; store.set('urut-bar', urutBar); bars(); });
  $('#statistik').addEventListener('click', ev => { const b = ev.target.closest('.unduh-grafik'); if (b) unduhGrafik(b.dataset.svg, b.dataset.judul); });
}
