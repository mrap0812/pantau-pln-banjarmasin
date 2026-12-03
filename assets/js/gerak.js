// Gerak dan interaksi kecil: hitung naik, hitung mundur, tooltip sentuh. Semua menghormati "kurangi gerakan".
export const kurangiGerak = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Angka di dalam <b data-naik> naik dari 0 ke nilainya, mis. "12,6", "29,5×", "58%".
export function hitungNaik(root) {
  root.querySelectorAll('[data-naik]').forEach(el => {
    const m = el.textContent.match(/^([\d.]*\d(?:,\d+)?)(.*)$/); if (!m || kurangiGerak()) return;
    const des = (m[1].split(',')[1] || '').length, target = parseFloat(m[1].replace(/\./g, '').replace(',', '.')), akhir = el.textContent;
    const f = v => v.toLocaleString('id-ID', {minimumFractionDigits: des, maximumFractionDigits: des}) + m[2];
    const t0 = performance.now(), dur = 700;
    const langkah = t => { const p = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - p, 3);
      el.textContent = p < 1 ? f(target * e) : akhir; if (p < 1) requestAnimationFrame(langkah); };
    el.textContent = f(0); requestAnimationFrame(langkah);
  });
}

// Hitung mundur: <span data-sampai="epoch ms" data-awal="epoch ms"> diperbarui tiap detik selama halaman terlihat.
export const waktuWita = (iso, jam) => Date.parse(iso + 'T00:00:00+08:00') + jam * 36e5;
export function sisa(ms) {
  if (ms <= 0) return 'sekarang';
  const s = Math.floor(ms / 1000), h = Math.floor(s / 86400), j = Math.floor(s % 86400 / 3600), mn = Math.floor(s % 3600 / 60), dt = s % 60, dd = n => String(n).padStart(2, '0');
  return h ? `${h} hari ${j} jam` : `${j}:${dd(mn)}:${dd(dt)}`;
}
function detak() {
  if (document.hidden) return;
  const now = Date.now();
  document.querySelectorAll('[data-sampai]').forEach(el => {
    const t = +el.dataset.sampai; el.textContent = sisa(t - now);
    const pr = el.closest('[data-awal]'); if (pr) pr.style.setProperty('--p', Math.max(0, Math.min(1, (now - +pr.dataset.awal) / (t - +pr.dataset.awal))).toFixed(4));
  });
  document.querySelectorAll('.garis-waktu [data-kini]').forEach(el => { const j = (now - +el.dataset.kini) / 36e5; el.style.left = (Math.max(0, Math.min(24, j)) / 24 * 100) + '%'; });
}
setInterval(detak, 1000);
export const detakSekarang = detak;

// Tooltip yang juga jalan di layar sentuh: elemen apa pun dengan data-tip.
let tip;
export function pasangTip(root) {
  if (root.dataset.tipSiap) return; root.dataset.tipSiap = '1';
  tip ||= Object.assign(document.createElement('div'), {className: 'tip', hidden: true});
  if (!tip.isConnected) { tip.setAttribute('aria-hidden', 'true'); document.body.appendChild(tip); }
  const tampil = ev => {
    const el = ev.target.closest('[data-tip]'); if (!el || !root.contains(el)) return;
    root.querySelectorAll('.disorot').forEach(x => x.classList.remove('disorot')); el.classList.add('disorot'); root.classList.add('ada-sorot');
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = el.getBoundingClientRect(), w = tip.offsetWidth, x = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    tip.style.left = x + 'px'; tip.style.top = Math.max(8, r.top - tip.offsetHeight - 8) + 'px';
  };
  const tutup = () => { tip.hidden = true; root.classList.remove('ada-sorot'); root.querySelectorAll('.disorot').forEach(x => x.classList.remove('disorot')); };
  root.addEventListener('pointerover', ev => { if (ev.pointerType === 'mouse') tampil(ev); });
  root.addEventListener('pointerleave', ev => { if (ev.pointerType === 'mouse') tutup(); });
  root.addEventListener('click', tampil);
  document.addEventListener('pointerdown', ev => { if (!root.contains(ev.target)) tutup(); }, {passive: true});
  addEventListener('scroll', tutup, {passive: true});
}
