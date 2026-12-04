// Template surat: laporan awal SP4N, tanggapan, Ombudsman, dan surat ke Pemko.
import {D, $, fmt, esc, tgl, HARI, store, unduh, nama, ulpDari, sekarang, ULPS, awalBersama, statULP, gini, SINGKAT, pada, siarkan} from './inti.js';

function tulisLaporan() {
  const v = id => ($(id)?.value || '').trim(), kd = v('#f-kel'); if (!kd) return;
  const ulp = ulpDari(kd), U = statULP(ulp), s = U.S[kd]; if (!s || !s.n) return;
  ['#f-nama', '#f-id', '#f-alamat', '#f-kontak', '#f-jenis', '#f-dampak-lain', '#f-tipe', '#f-tiket', '#f-tgl-awal'].forEach(id => store.set(id, v(id)));
  const dampak = [...document.querySelectorAll('[name="dampak"]:checked')].map(x => x.value); store.set('dampak', dampak.join('|'));
  const g = D.KALL.find(x => x.kode === kd), ks = U.ks, n = ks.length;
  const urutTot = ks.slice().sort((a, b) => U.S[b].tot - U.S[a].tot), urutMal = ks.slice().sort((a, b) => U.S[b].mal - U.S[a].mal);
  const pTot = urutTot.indexOf(kd) + 1, pMal = urutMal.indexOf(kd) + 1, pct = Math.round(s.mal / s.tot * 100);
  const median = (a => a.length % 2 ? a[(a.length - 1) / 2] : (a[a.length / 2 - 1] + a[a.length / 2]) / 2)(ks.map(k => U.S[k].tot).sort((a, b) => a - b));
  const ringan = urutTot[urutTot.length - 1], berat = urutTot[0], terlama = s.ev.slice().sort((a, b) => b.dur - a.dur)[0];
  const perHari = {}; s.ev.forEach(e => perHari[e.tanggal] = (perHari[e.tanggal] || 0) + 1);
  const beruntun = Object.entries(perHari).filter(([, c]) => c > 1).map(([t]) => tgl(t)), darurat = s.ev.filter(e => e.jenis === 'darurat');
  const tanpaMalam = ks.filter(k => U.S[k].mal === 0 && k !== kd);
  const profil = pct >= 50 ? 'malam' : pTot <= Math.ceil(n / 3) ? 'berat' : s.tot < median ? 'ringan' : 'sedang';
  const prabayar = v('#f-jenis') === 'prabayar';
  const situs = location.origin && location.origin !== 'null' ? location.origin + location.pathname : 'situs Pantau PLN Banjarmasin';
  const pendek = k => nama(k).split(' / ').slice(0, 2).join(' / '), jm = t => t.replace(':', '.');
  const tl = d => { const x = new Date(d + 'T00:00:00'); return `${HARI[x.getDay()]}, ${x.getDate()} ${x.toLocaleString('id-ID', {month: 'long'})}`; };
  const nw = k => 'wilayah ' + daftar(nama(k).split(' / ')), daftar = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + (a.length > 2 ? ', dan ' : ' dan ') + a[a.length - 1];
  const JUDUL = profil === 'malam' && ringan && ringan !== kd
    ? `Wilayah Saya Padam ${s.n} Kali${pct === 100 ? ' dan Semuanya di Malam Hari' : `, ${pct}% di Malam Hari`}, Sementara ${pendek(ringan).replace(' / ', ' dan ')} Hanya ${fmt(U.S[ringan].tot)} Jam. Giliran Pemadaman PLN ULP ${ulp} Timpang dan Pengaduan Diabaikan`
    : `Pemadaman Bergilir PLN ULP ${ulp} Timpang, Terpusat pada Jam Malam, dan Pengaduan Pelanggan Tak Ditanggapi`;
  const P = [];  // paragraf isi
  P.push(`Saya menggunakan jadwal ULP ${ulp} yang terkumpul dari pengumuman PLN dan pemberitaan media untuk periode ${tl(U.awal)} ${U.awal.slice(0,4)} sampai ${tl(U.akhir)} ${U.akhir.slice(0,4)}. Durasi berikut merupakan estimasi berdasarkan jadwal yang tersedia.`);
  P.push(`Wilayah saya tercatat dalam jadwal pemadaman sebanyak ${s.n} kali dengan total ${fmt(s.tot)} jam, ${pct === 100 ? 'dan semuanya pada pukul 18.00-24.00' : s.mal ? `${fmt(s.mal)} jam di antaranya (${pct}%) pada pukul 18.00-24.00` : 'tidak satu pun pada pukul 18.00-24.00'}. Wilayah ini mencakup ${g.teks}. ${s.n > 1 ? 'Rinciannya adalah' : 'Pemadaman itu terjadi pada'} ${daftar(s.ev.map(e => `${tl(e.tanggal)} pukul ${jm(e.mulai)}-${jm(e.selesai)}${e.jenis === 'darurat' ? ' (padam darurat)' : ''}`))}.`);
  const tambahan = [];
  if (terlama && s.n > 1) tambahan.push(`pemadaman terlama selama ${fmt(terlama.dur)} jam (${tl(terlama.tanggal)})`);
  if (beruntun.length) tambahan.push(`pemadaman lebih dari sekali dalam sehari pada ${beruntun.join(', ')}`);
  if (darurat.length) tambahan.push(`${darurat.length} kali padam darurat di luar jadwal bergilir`);
  P.push(`Di antara ${n} kelompok wilayah ULP ${ulp}, wilayah saya berada di urutan ${pTot} untuk total jam padam${s.mal ? ` dan urutan ${pMal} untuk jam padam malam` : ''} (nilai tengah semua wilayah ${fmt(median)} jam).${tambahan.length ? ' Selain itu, wilayah saya mengalami ' + daftar(tambahan) + '.' : ''}`);
  if (profil !== 'ringan' && ringan && ringan !== kd)
    P.push(`Sebagai pembanding, ${nw(ringan)} hanya padam ${U.S[ringan].n} kali dengan total ${fmt(U.S[ringan].tot)} jam. Beban wilayah saya ${fmt(s.tot / U.S[ringan].tot)} kali lipat lebih berat.`);
  else if (berat !== kd)
    P.push(`Wilayah saya relatif lebih jarang padam, tetapi wilayah lain menanggung jauh lebih berat, ${nw(berat)} padam ${U.S[berat].n} kali dengan total ${fmt(U.S[berat].tot)} jam. Ketimpangan ini tetap merugikan sesama pelanggan.`);
  P.push(`Rekap ini mencakup ${U.JU.length} jadwal untuk ${n} kelompok wilayah. Pembagian gilirannya tidak merata, dan kriterianya tidak pernah diumumkan. ${tanpaMalam.length ? `Ada ${tanpaMalam.length} kelompok yang tidak pernah dipadamkan setelah pukul 18.00, yaitu ${tanpaMalam.map(nw).join(', serta ')}.` : 'Hampir semua kelompok pernah dipadamkan malam hari, tetapi beban jam malamnya sangat berbeda antarwilayah.'}`);
  P.push(`PLN meminta warga berhemat pukul 18.00-21.00, tetapi permukiman${s.mal ? ' seperti wilayah saya' : ''} justru dipadamkan pada jam-jam itu. Jam tersebut adalah waktu istirahat, ibadah, bersih-bersih, dan berkumpul dengan keluarga sepulang kerja, yaitu saat listrik paling dibutuhkan. Pengumuman PLN juga menyebut pemeliharaan pembangkit sebagai salah satu alasan pemadaman, padahal pemeliharaan adalah kegiatan terencana, tetapi tetap dijadwalkan di tengah defisit daya.`);
  // ketimpangan antar-ULP pada periode yang sama
  const unitAktif = [...new Set(D.J.map(e=>e.ulp))];
  const dari = awalBersama(), GX = unitAktif.map(u => { const X = statULP(u), T = {}; X.JU.filter(e => e.tanggal >= dari && e.jenis !== 'darurat').forEach(e => e.kelompok.forEach(k => T[k] = (T[k] || 0) + e.dur));
    const ks2 = X.ks.filter(k => k in T || X.S[k]); return {u, gi: gini(ks2.map(k => T[k] || 0)), X}; }).sort((a, b) => b.gi - a.gi);
  if (GX.length > 1) P.push(`Ketimpangan pembagian jam padam juga terukur dengan indeks Gini (0 berarti merata, 1 berarti seluruh beban jatuh pada satu wilayah). Nilainya ${daftar(GX.map(x => `${x.gi.toFixed(2).replace('.', ',')} untuk ULP ${x.u}`))}, dihitung pada periode yang sama (${tl(dari)} sampai ${tl(D.J[D.J.length - 1].tanggal)}). Padahal semuanya berada di bawah UP3 Banjarmasin dan menghadapi defisit pasokan yang sama.`);
  unitAktif.filter(u => u !== ulp).forEach(u => { const X = statULP(u), top = X.ks.slice().sort((a, b) => X.S[b].tot - X.S[a].tot).slice(0, 2);
    if (top.length) P.push(`Pelanggan di ULP ${u} juga terdampak, dengan ${X.JU.length} jadwal padam sejak ${tl(X.awal)}. Wilayah terberatnya adalah ${top.map(k => `${daftar(nama(k).split(' / '))} (${X.S[k].n} kali, ${fmt(X.S[k].tot)} jam)`).join(', serta ')}.`); });
  if (D.GANGGUAN.length) P.push(`Di luar jadwal, PLN juga mengumumkan ${D.GANGGUAN.length} gangguan tidak terencana tanpa estimasi waktu (${D.GANGGUAN.map(x => `${tl(x.tanggal)} di ULP ${x.ulp} karena ${x.penyebab.replace(/;/g, ',')}`).join(', ')}).`);
  const DP = dampak.concat(v('#f-dampak-lain') ? [v('#f-dampak-lain')] : []);
  if (DP.length) P.push(`Dampak yang saya alami antara lain ${daftar(DP.map(d => d.charAt(0).toLowerCase() + d.slice(1)))}.`);
  const bulan = Math.max(1, Math.round((Date.now() - new Date('2026-07-30T00:00:00+08:00')) / 2.63e9));
  P.push(`Saluran WhatsApp PLN hanya menyiarkan pengumuman satu arah, sehingga pelanggan tidak dapat bertanya atau mengadu di sana. Di Instagram resmi PLN, keluhan dan pertanyaan warga di kolom komentar umumnya tidak dijawab secara substantif, atau hanya diarahkan ke PLN Mobile atau Call Center 123. Pengaduan melalui PLN Mobile pun tidak mendapat penyelesaian yang patut.`);
  P.push(`Ombudsman RI Perwakilan Kalimantan Selatan telah mencatat masalah yang sama dan, pada pertemuan 30 Juli 2026, meminta PLN memperbaiki pengelolaan pengaduan di PLN Mobile serta memublikasikan perkembangan penanganan secara berkala. Sekitar ${bulan} bulan kemudian, pemadaman masih berulang, dan saya tidak menemukan publikasi rekap penanganan, penjelasan kriteria giliran, ataupun kompensasi dari PLN UP3 Banjarmasin. Menyiarkan jadwal padam secara rutin tetapi diam atas pertanyaan dan pengaduan pelanggan adalah sikap tidak bertanggung jawab.`);
  const T = [
    'Buka kriteria penentuan giliran pemadaman per penyulang, beserta rekap frekuensi dan durasi tiap wilayah.',
    'Umumkan daftar wilayah atau beban yang dikecualikan dari pemadaman beserta dasar hukumnya, atau jelaskan ketimpangan beban padam dan jam malam yang saya uraikan di atas.',
    'Ratakan giliran pemadaman, hentikan pemadaman beruntun pada ruas yang sama, dan jangan jadwalkan pemeliharaan pada jam beban puncak, ketika warga paling membutuhkan listrik.',
    `Umumkan realisasi Tingkat Mutu Pelayanan ULP ${ulp}, dan tegaskan apakah pemadaman bergilir dihitung dalam indikatornya.`,
    `Berikan kompensasi otomatis kepada seluruh pelanggan terdampak, berupa ${prabayar ? 'tambahan kWh token bagi pelanggan prabayar seperti saya, dan pengurangan tagihan bagi pelanggan pascabayar' : 'pengurangan tagihan bagi pelanggan pascabayar seperti saya, dan tambahan kWh token bagi pelanggan prabayar'}.`,
    'Sampaikan rencana aksi tertulis berisi penyebab, langkah perbaikan, penanggung jawab, dan tanggal target berakhirnya pemadaman bergilir. Laporkan kemajuannya setiap minggu secara terbuka.',
    'Publikasikan progres penanganan secara berkala di media sosial dan situs resmi PLN UP3 Banjarmasin, serta seluruh klarifikasi atas hal yang saya laporkan ini.',
    'Buka informasi anggaran sesuai UU 14/2008 yang mencakup biaya penanganan dan pemeliharaan, total kompensasi yang dibayarkan, denda kontraktual kepada pembangkit swasta yang gagal memasok daya, dan ke mana dana itu dialirkan.',
    'Jadikan Instagram, WhatsApp, dan PLN Mobile kanal dua arah dengan batas waktu respons yang diumumkan. Pengaduan yang ditutup tanpa penyelesaian substantif harus dibuka kembali.'
  ];
  if (DP.some(d => /rusak/i.test(d))) T.push('Jelaskan dan jalankan mekanisme ganti rugi atas kerusakan alat listrik akibat padam-nyala yang mendadak.');
  const URUT = ['Pertama', 'Kedua', 'Ketiga', 'Keempat', 'Kelima', 'Keenam', 'Ketujuh', 'Kedelapan', 'Kesembilan', 'Kesepuluh'];
  const kalimat = (t, i) => `${URUT[i]}, ${t.charAt(0).toLowerCase() + t.slice(1)}`;
  const TP = [T.slice(0, 3), T.slice(3, 6), T.slice(6)].map((g, j) => g.map((t, i) => kalimat(t, j * 3 + i)).join(' '));
  const NAMA = v('#f-nama') || '[nama]', tipe = v('#f-tipe') || 'awal', tiket = v('#f-tiket') || '[nomor tiket]';
  const tglAwal = v('#f-tgl-awal') ? tl(v('#f-tgl-awal')) + ' ' + v('#f-tgl-awal').slice(0, 4) : '[tanggal laporan awal]';
  const identitas = `Saya ${NAMA}, pelanggan ${v('#f-jenis')} PLN${v('#f-id') ? ` dengan ID pelanggan ${v('#f-id')}` : ''}, beralamat di ${v('#f-alamat') || '[alamat]'}, Banjarmasin.`;
  const fakta = `Berdasarkan jadwal ULP ${ulp} yang terkumpul untuk periode ${tl(U.awal)} ${U.awal.slice(0,4)} sampai ${tl(U.akhir)} ${U.akhir.slice(0,4)}, wilayah saya dijadwalkan padam ${s.n} kali dengan total ${fmt(s.tot)} jam, ${pct === 100 ? 'seluruhnya' : pct + '%'}${s.mal ? '' : ' tidak satu pun'} pada pukul 18.00-24.00${ringan && ringan !== kd ? `, sementara ${nw(ringan)} hanya padam ${U.S[ringan].n} kali selama ${fmt(U.S[ringan].tot)} jam` : ''}.${tanpaMalam.length ? ` Sebanyak ${tanpaMalam.length} dari ${n} kelompok wilayah tidak pernah dipadamkan setelah pukul 18.00.` : ''}${GX.length > 1 ? ` Indeks Gini jam padam (0 berarti merata, 1 berarti seluruh beban jatuh pada satu wilayah) tercatat ${daftar(GX.map(x => `${x.gi.toFixed(2).replace('.', ',')} untuk ULP ${x.u}`))}.` : ''} Kriteria pembagian ini tidak pernah diumumkan.`;
  const lampiran = `${situs}?kel=${encodeURIComponent(kd)}`;
  const tutup = `Hormat saya,\n${NAMA}${v('#f-kontak') ? '\n' + v('#f-kontak') : ''}`;
  const TEKS = {
    awal: () => `JUDUL:
${JUDUL}

ISI LAPORAN:
Kepada PT PLN (Persero) UP3 Banjarmasin c.q. ULP ${ulp}
Tembusan: Kementerian ESDM c.q. Ditjen Ketenagalistrikan; Kementerian BUMN/BPI Danantara; Gubernur Kalimantan Selatan; Wali Kota Banjarmasin; DPRD Kota Banjarmasin; Ombudsman Republik Indonesia (Pusat dan Perwakilan Kalimantan Selatan).

Saya ${NAMA}, pelanggan ${v('#f-jenis')} PLN${v('#f-id') ? ` dengan ID pelanggan ${v('#f-id')}` : ''}, beralamat di ${v('#f-alamat') || '[alamat]'}, Banjarmasin. Saya melapor atas nama pribadi dan juga menyuarakan keluhan warga terdampak lainnya, baik pelanggan prabayar maupun pascabayar. Kami membayar listrik dan pajak, sehingga layanan listrik yang andal adalah hak kami, bukan kemurahan hati PLN.

${P.join('\n\n')}

Keadaan ini saya duga bertentangan dengan asas persamaan perlakuan, tidak diskriminatif, dan keterbukaan dalam Pasal 4 UU 25/2009 tentang Pelayanan Publik, serta kewajiban penyelenggara menyediakan sarana pengaduan dan pengelola pengaduan yang kompeten dalam Pasal 36 undang-undang yang sama. Keadaan ini juga mengabaikan hak konsumen atas tenaga listrik yang berkelanjutan dan andal sebagaimana diatur Pasal 29 UU 30/2009 tentang Ketenagalistrikan, hak atas informasi yang benar, hak untuk didengar keluhannya, dan hak atas kompensasi dalam Pasal 4 UU 8/1999 tentang Perlindungan Konsumen, serta kewajiban memenuhi Tingkat Mutu Pelayanan dan memberi kompensasi menurut Permen ESDM 27/2017 jo. 18/2019 jo. 2/2025.

Atas dasar itu, saya menuntut PLN menjawab secara tertulis setiap tuntutan berikut paling lambat 14 hari kerja. ${TP[0]}

${TP[1]}

${TP[2]}

Saya juga memohon kepada Kementerian ESDM, Kementerian BUMN/BPI Danantara, dan DPRD, atas nama pribadi dan mewakili warga yang resah dengan pemadaman bergilir ini, untuk melakukan audit dan kunjungan mendadak secara langsung atas penentuan giliran, penanganan gangguan, dan penggunaan dananya, lalu mengumumkan hasilnya.

Laporan ini adalah pengaduan resmi saya kepada PLN sebagai penyelenggara layanan. Jika dalam 14 hari kerja tidak ada jawaban tertulis yang menanggapi setiap tuntutan, atau jawabannya hanya permintaan maaf dan pernyataan normatif, sikap diam itu akan saya ajukan kepada Ombudsman RI, Pusat maupun Perwakilan Kalimantan Selatan, sebagai bukti bahwa saya telah melapor langsung kepada penyelenggara tetapi tidak mendapat penyelesaian sebagaimana mestinya, sekaligus dasar dugaan maladministrasi berupa pengabaian kewajiban hukum dan penundaan berlarut.

Sebagai lampiran, saya menyertakan grafik dan peta dari ${situs}?kel=${encodeURIComponent(kd)}. Datanya bersumber dari pengumuman resmi PLN di saluran WhatsApp dan dari media lokal yang rutin memuat jadwal pemadaman di Kota Banjarmasin dan Kabupaten Banjar.

Hormat saya,
${NAMA}${v('#f-kontak') ? '\n' + v('#f-kontak') : ''}`,
    tanggapan: () => `JUDUL:
Tanggapan atas Jawaban Laporan ${tiket}: Tuntutan tentang Kriteria Giliran dan Ketimpangan Jam Malam Belum Dijawab

ISI TANGGAPAN:
Terima kasih atas tanggapannya. Namun, tanggapan tersebut belum menjawab satu pun tuntutan dalam laporan saya bernomor ${tiket} tanggal ${tglAwal}, dan tidak menjelaskan pokok aduan, yaitu mengapa beban pemadaman di ULP ${ulp} dibagi tidak merata.

${fakta}

Keterbatasan pasokan menjelaskan perlunya pemadaman, bukan ketimpangan pembagiannya. Jika pengaturan beban dilakukan secara terukur, mohon ukuran dan kriterianya dibuka. Pengalihan ke kanal PLN 123 juga tidak menyelesaikan masalah, karena tidak tertanggapinya pengaduan di kanal-kanal tersebut adalah salah satu pokok laporan saya.

Mohon laporan ini didisposisikan ke PT PLN (Persero) UP3 Banjarmasin dan ULP ${ulp} sebagai unit yang memegang data dan kewenangan penentuan giliran, lalu dijawab tertulis untuk setiap tuntutan. Tanggapan saat ini saya catat sebagai belum menyelesaikan pengaduan, dan bersama tanggapan ini akan menjadi bahan apabila pengaduan saya teruskan kepada Ombudsman RI.

Data lengkap: ${lampiran}

${tutup}`,
    ombudsman: () => `JUDUL:
Pengaduan ke PLN UP3 Banjarmasin Tidak Diselesaikan, Ketimpangan Giliran Pemadaman dan Beban Jam Malam Tidak Dijawab

ISI LAPORAN:
Kepada Ombudsman Republik Indonesia c.q. Perwakilan Kalimantan Selatan.

${identitas} Melalui laporan ini saya mengadukan dugaan maladministrasi oleh PT PLN (Persero) UP3 Banjarmasin, khususnya ULP ${ulp}, berupa pengabaian kewajiban hukum, penundaan berlarut, dan perlakuan yang tidak sama dalam pembagian giliran pemadaman listrik.

Pada ${tglAwal} saya telah menyampaikan pengaduan tertulis kepada PLN melalui SP4N-LAPOR dengan nomor tiket ${tiket}. Pengaduan itu memuat rekap jadwal dari pengumuman resmi PLN beserta tuntutan keterbukaan kriteria giliran per penyulang, rekap frekuensi dan durasi tiap wilayah, rencana aksi dengan tanggal target, realisasi Tingkat Mutu Pelayanan, dan kompensasi. Jawaban yang saya terima tidak menanggapi satu pun tuntutan tersebut.

${fakta}

Saya menduga keadaan ini bertentangan dengan asas persamaan perlakuan, tidak diskriminatif, dan keterbukaan dalam Pasal 4 UU 25/2009 tentang Pelayanan Publik serta kewajiban pengelolaan pengaduan dalam Pasal 36 undang-undang yang sama, dan mengabaikan hak konsumen menurut Pasal 29 UU 30/2009 tentang Ketenagalistrikan dan Pasal 4 UU 8/1999 tentang Perlindungan Konsumen.

Oleh karena itu, saya memohon Ombudsman RI memeriksa laporan ini dan meminta PT PLN (Persero) UP3 Banjarmasin menjawab secara tertulis setiap tuntutan dalam pengaduan saya, terutama kriteria penentuan giliran per penyulang beserta rekap tiap wilayah, rencana aksi dengan penanggung jawab dan tanggal target berakhirnya pemadaman bergilir, serta kompensasi bagi pelanggan terdampak. Saya juga memohon Ombudsman memeriksa penanganan pengaduan saya di SP4N, lalu mengumumkan hasilnya kepada publik.

Sebagai lampiran, saya menyertakan tangkapan layar jawaban PLN di SP4N, teks pengaduan awal, dan rekap grafik serta peta di ${lampiran}.

${tutup}`,
    pemko: () => `Banjarmasin, ${tl(sekarang().iso)} ${sekarang().iso.slice(0, 4)}

Perihal: Permohonan Pembahasan Kriteria Giliran Pemadaman Listrik dan Keterbukaan Jawaban PLN

Kepada Yth.
Wali Kota Banjarmasin
c.q. Bagian Hukum Sekretariat Daerah Kota Banjarmasin
di Banjarmasin

Tembusan: Ketua DPRD Kota Banjarmasin; Ombudsman Republik Indonesia Perwakilan Kalimantan Selatan.

Dengan hormat,

${identitas} Saya menyampaikan terima kasih atas langkah Pemerintah Kota Banjarmasin menyurati PLN terkait pemadaman listrik yang berulang. Namun, ada satu persoalan yang belum tersentuh, yaitu ketidakadilan pembagian giliran pemadaman antarwilayah.

${fakta}

Sehubungan dengan itu, saya memohon Bapak Wali Kota berkenan membahas hal ini dalam koordinasi dengan PLN. Pertama, meminta PLN membuka kriteria penentuan giliran dan jam pemadaman per penyulang, beserta rekap frekuensi dan durasi pemadaman tiap wilayah di Kota Banjarmasin. Kedua, meminta PLN meratakan giliran, khususnya beban jam malam, dan tidak menjadwalkan pemeliharaan pada jam beban puncak. Ketiga, meminta kompensasi bagi seluruh pelanggan terdampak. Saya juga memohon agar jawaban tertulis PLN kepada Pemerintah Kota dapat dibuka kepada publik.

Rekap jadwal, grafik, dan peta pemadaman dapat dibuka di ${lampiran}. Atas perhatian Bapak Wali Kota, saya ucapkan terima kasih.

${tutup}`
  };
  const teks = (TEKS[tipe] || TEKS.awal)();
  const cek = [];
  if (!$('#f-nama').value.trim()) cek.push('nama');
  if (!$('#f-id').validity.valid) cek.push('format ID pelanggan');
  if (['tanggapan','ombudsman'].includes(tipe) && !$('#f-tiket').value.trim()) cek.push('nomor tiket awal');
  $('#periksa-surat').textContent = (cek.length ? 'Periksa ' + cek.join(', ') + '. ' : '') +
    'Cocokkan jam dan dampak dengan pengalaman Anda. Menyalin atau mengunduh surat tidak mengirim laporan.';
  $('#teks-lapor').textContent = teks;
  const isi = teks.split(/\n(?:ISI LAPORAN|ISI TANGGAPAN):\n/)[1] || teks;
  $('#hitung-lapor').textContent = `${isi.length.toLocaleString('id-ID')} karakter isi · ${isi.split(/\s+/).filter(Boolean).length.toLocaleString('id-ID')} kata`;
  document.querySelectorAll('.perlu-tiket').forEach(x => x.hidden = !['tanggapan', 'ombudsman'].includes(tipe));
  $('#salin-judul').hidden = tipe === 'pemko';
  const tujuan = tipe === 'ombudsman' ? [D.CFG.ombudsman_url || 'https://ombudsman.go.id/pengaduan', 'Buka Ombudsman'] : tipe === 'pemko' ? ['', ''] : [D.CFG.lapor_url || 'https://www.lapor.go.id/', 'Buka lapor.go.id'];
  const tb = $('#ke-lapor'); tb.hidden = !tujuan[0]; if (tujuan[0]) { tb.href = tujuan[0]; tb.textContent = tujuan[1]; }
}

function lapor() {
  $('#pratinjau').onclick = ev => { ev.preventDefault(); $('#teks-lapor').focus(); $('#periksa-surat').scrollIntoView(); };
  ['#f-nama', '#f-id', '#f-alamat', '#f-kontak', '#f-jenis', '#f-dampak-lain', '#f-tipe', '#f-tiket', '#f-tgl-awal'].forEach(id => { const x = store.get(id); if (x) $(id).value = x; });
  const dp = (store.get('dampak') || '').split('|'); document.querySelectorAll('[name="dampak"]').forEach(x => x.checked = dp.includes(x.value));
  $('#form-lapor').addEventListener('input', tulisLaporan); $('#form-lapor').addEventListener('submit', e => e.preventDefault());
  const salin = async (teks, apa) => { try { await navigator.clipboard.writeText(teks); $('#status-salin').textContent = `${apa} tersalin.`; } catch { $('#status-salin').textContent = 'Gagal menyalin; blok teks lalu salin manual.'; } };
  const bagian = () => { const t = $('#teks-lapor').textContent, m = /^JUDUL:\n(.*)\n\n(?:ISI LAPORAN|ISI TANGGAPAN):\n([\s\S]*)$/.exec(t); return m ? {judul: m[1], isi: m[2]} : {judul: '', isi: t}; };
  $('#salin').addEventListener('click', () => salin(bagian().isi, 'Isi'));
  $('#salin-judul').addEventListener('click', () => salin(bagian().judul, 'Judul'));
  $('#salin-semua').addEventListener('click', () => salin($('#teks-lapor').textContent, 'Semua teks'));
  $('#cetak').addEventListener('click', () => { document.body.classList.add('cetak-laporan'); window.print(); setTimeout(() => document.body.classList.remove('cetak-laporan'), 500); });
  $('#hapus-data').addEventListener('click', () => { store.hapus(); ['#f-nama', '#f-id', '#f-alamat', '#f-kontak', '#f-dampak-lain', '#f-tiket', '#f-tgl-awal'].forEach(id => $(id).value = ''); document.querySelectorAll('[name="dampak"]').forEach(x => x.checked = false); tulisLaporan(); siarkan('kel', ''); $('#status-salin').textContent = 'Data Anda di perangkat ini sudah dihapus.'; });
  $('#unduh').addEventListener('click', () => unduh('laporan-sp4n-lapor.txt', $('#teks-lapor').textContent, 'text/plain'));
}
function isiPilihanLapor() {
  const sel = $('#f-kel'), k = sel.value || store.get('kel');
  const ks = D.K.map(g => g.kode).filter(kd => D.J.some(e => e.kelompok.includes(kd)));
  sel.innerHTML = ks.map(kd => `<option value="${esc(kd)}">${esc(kd)} · [${esc(SINGKAT[ulpDari(kd)] || '')}] ${esc(nama(kd))}</option>`).join('');
  if (!ks.length) { $('#teks-lapor').textContent = ''; $('#hitung-lapor').textContent = 'Tidak ada sesi dalam filter.'; return; }
  if (k && ks.includes(k)) sel.value = k;
  else if (k) $('#status-salin').textContent = 'Wilayah sebelumnya di luar filter. Periksa kembali pilihan wilayah sebelum menyalin.';
  tulisLaporan();
}

export function mulai() {
  lapor(); isiPilihanLapor();
  pada('render', isiPilihanLapor);
  pada('kel', kd => { if (kd && D.K.some(g=>g.kode===kd) && $('#f-kel').value !== kd) { $('#f-kel').value = kd; tulisLaporan(); } });
}

