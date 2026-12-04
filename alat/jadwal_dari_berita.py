"""Ekstraksi multisumber. Gunakan --kering untuk simulasi tanpa menulis data."""
import hashlib
import rekonsiliasi
from concurrent.futures import ThreadPoolExecutor
from itertools import zip_longest
from urllib.parse import urljoin, urlsplit
from sumber_berita import RADAR, LOKAL, TOPIK, unduh, halaman, kanon, lengkap, penerbit
from gabung_jadwal import gabung, tinjau
import html
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
DATA = AKAR / "data"
WITA = timezone(timedelta(hours=8))
UA = {"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Safari/537.36",
      "Accept-Language": "id-ID,id;q=0.9"}
# Halaman tag Tribun tidak selalu memuat artikel terbaru, jadi beberapa indeks dibaca sekaligus.
_T = "https://banjarmasin.tribunnews.com"
INDEKS = [_T + p for p in ("/tag/pemadaman-listrik", "/tag/jadwal-pemadaman-listrik", "/tag/pemadaman-listrik?page=2",
                           "/tag/jadwal-pemadaman-listrik?page=2", "/tag/listrik-padam", "/tag/pemadaman-bergilir",
                           "/kalsel", "/rss/kalsel")]
POLA_ARTIKEL = re.compile(r"https://banjarmasin\.tribunnews\.com/[a-z0-9/-]*?/\d+/[a-z0-9-]*(?:pemadaman|padam)[a-z0-9-]*")
RELEVAN = re.compile(r"banjarmasin|lambung-mangkurat|ahmad-yani|kalsel")
BULAN = {b: i + 1 for i, b in enumerate("januari februari maret april mei juni juli agustus september oktober november desember".split())}
ULP = {"lambung mangkurat": "Lambung Mangkurat", "ahmad yani": "Ahmad Yani", "a. yani": "Ahmad Yani", "a yani": "Ahmad Yani"}
KERING = "--kering" in sys.argv


def ambil(url):
    return halaman(url, UA)


def teks_polos(h):
    h = re.sub(r"<(script|style|noscript)[\s\S]*?</\1>", " ", h, flags=re.I)
    h = re.sub(r"<br\s*/?>|</p>|</li>|</h\d>", "\n", h, flags=re.I)
    t = html.unescape(re.sub(r"<[^>]+>", " ", h)).replace(" ", " ")
    t = t.replace("р", "p")  # huruf Kiril yang kadang terselip (mis. "Kр.Anugerah")
    return re.sub(r"[ \t]+", " ", t)


def norm(s):
    s = s.lower().replace("sotoyo", "sutoyo").replace("sei ", "sungai ").replace("ayani", "a yani").replace("ahmad yani", "a yani").replace("gubernur ", "gub ").replace("gedung ", "ged ")
    s = re.sub(r"\b([a-z]{2,})\s+(\d)\b", r"\1\2", s)  # "bjm 2" = "bjm2"
    s = re.sub(r"\b(jl|ji|jln|jalan|gg|gang|komp|komplek|kompleks|kp|perum|perumahan|dan|sekitarnya|sebagian|dsk)\b\.?", " ", s)
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def butir(teks):
    return [n for n in (norm(x) for x in re.split(r"[,;\n]| dan ", teks)) if len(n) >= 3]


def cocokkan(blok, kelompok):
    """Kembalikan kode kelompok yang butir wilayahnya sebagian besar muncul di blok, plus sisa teks."""
    nb = " " + norm(blok) + " "
    hasil = []
    for k in kelompok:
        b = butir(k["teks"])
        if not b:
            continue
        kena = sum(1 for x in b if f" {x} " in nb)
        # cocok bila sebagian besar butir kelompok disebut, atau artikel menyebut sebagian daftar
        # (minimal 4 butir) yang jelas milik kelompok itu
        if (kena / len(b) >= 0.6 and kena >= 2) or (kena >= 4 and kena / len(b) >= 0.35):
            hasil.append((kena / len(b), k["kode"], b))
    terpakai = set()
    for _, _, b in hasil:
        terpakai.update(b)
    derau = {"wilayah terdampak", "catatan", "ulp", "wilayah", "titik wilayah"}
    sisa = [x for x in butir(blok) if x not in terpakai and x not in derau and not any(x in t or t in x for t in terpakai)]
    return sorted({h[1] for h in hasil}), sisa


def tanggal_dari(t):
    m = re.search(r"(\d{1,2})\s+(" + "|".join(BULAN) + r")\s+(\d{4})", t.lower())
    if m:
        return f"{m.group(3)}-{BULAN[m.group(2)]:02d}-{int(m.group(1)):02d}"
    m = re.search(r"\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b", t)  # gaya "Sabtu (28/11/2026)"
    return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else None


def urai(teks, kelompok, url):
    """Pecah teks artikel menjadi entri jadwal."""
    entri, tinjau = [], []
    tgl0 = None
    potong = [(m.start(), m.end()) for m in re.finditer(r"(?:Hari\s*/\s*)?Tanggal\s*:", teks, re.I)]
    if not potong:
        # sebagian artikel tidak memakai "Hari/Tanggal"; tanggal ada di paragraf pembuka, mis. "Sabtu (28/11/2026)"
        awal0 = max(teks.find("BANJARMASINPOST.CO.ID"), 0)
        tanggal = set(re.findall(r"\b\d{1,2}\s+(?:" + "|".join(BULAN) + r")\s+\d{4}\b|\(\d{1,2}/\d{1,2}/\d{4}\)", teks[awal0:awal0+800].lower()))
        pilihan = {tanggal_dari(t) for t in tanggal}
        if len(pilihan) != 1:
            return entri, tinjau
        tgl0 = pilihan.pop()
        potong = [(awal0, awal0)]
    for n, (mulai_p, akhir_p) in enumerate(potong):
        bag = teks[akhir_p: potong[n + 1][0] if n + 1 < len(potong) else len(teks)]
        tgl = tgl0 or tanggal_dari(bag[:60])
        if not tgl:
            continue
        # format "2. PLN ULP Lambung Mangkurat / Hari/Tanggal: ..." : nama ULP ada tepat sebelum tanggal
        sebelum = re.findall(r"ULP\s+(Lambung Mangkurat|Ahmad Yani|A\.?\s?Yani|\w+)", teks[max(0, mulai_p - 150): mulai_p], re.I)
        ulp_awal = ULP.get(sebelum[-1].lower().strip(" ."), "lain") if sebelum else None
        # tandai pergantian ULP dan blok waktu
        # Format yang dikenali: "Lambung Mangkurat ... Estimasi Waktu: 10.00 - 13.30" dan
        # "3. PLN ULP AHMAD YANI (BANJARMASIN) / Sesi 1 (Pukul 16.00 WITA s.d. 19.30 WITA)".
        # "Pukul" harus berhuruf besar agar kalimat biasa ("khususnya pada pukul 18.00-21.00") tidak terbaca sebagai sesi.
        pola = re.compile(r"(?P<ulp>Lambung Mangkurat|Ahmad Yani|A\.\s?Yani)(?=[\s:]*(?:Banjarmasin)?[\s:]*Estimasi)"
                          r"|ULP\s+(?P<ulp2>Lambung Mangkurat|Ahmad Yani|A\.\s?Yani)\b"
                          r"|(?:ULP|PLN|Kota|Kabupaten)\s+(?P<lain>Banjarbaru|Martapura|Gambut|Marabahan|Batulicin|Pelaihari|Rantau|Kandangan|Barabai|Amuntai|Tanjung|Kotabaru|Banjar\b)"
                          r"|(?:Estimasi Waktu\s*:?\s*(?:Pukul\s*)?|(?:Sesi\s*\d+\s*\(\s*)?(?:(?-i:Pukul)|Jam\s*:)\s*)(?P<h1>\d{1,2})[.:](?P<m1>\d{2})\s*(?:WITA)?\s*(?:s\.?\s*/?\s*d\.?|hingga|sampai|-|–|—)\s*(?P<h2>\d{1,2})[.:](?P<m2>\d{2})\s*(?:WITA)?\s*\)?\s*(?:(?:Titik\s+)?Wilayah\s*:)?", re.I)
        akhir_artikel = re.search(r"\bSumber\s*:|Berita Terkait|Rekomendasi untuk Anda", bag)
        if akhir_artikel:  # daftar berita terkait di bawah artikel juga memuat "Pukul ..." di judulnya
            bag = bag[:akhir_artikel.start()]
        ulp, pos, cur = ulp_awal, [], None
        for m in pola.finditer(bag):
            if m.group("lain"):  # ULP lain (Banjarbaru, Gambut, ...): lewati bloknya
                ulp = "lain"
                continue
            if m.group("ulp") or m.group("ulp2"):
                nm = m.group("ulp") or m.group("ulp2")
                ulp = ULP.get(re.sub(r"\s+", " ", nm.lower()), nm)
                continue
            pos.append((m.end(), ulp, f"{int(m.group('h1')):02d}:{m.group('m1')}", f"{int(m.group('h2')):02d}:{m.group('m2')}", m.start()))
        for i, (awal, u, mulai, selesai, _) in enumerate(pos):
            akhir = pos[i + 1][4] if i + 1 < len(pos) else len(bag)
            blok = bag[awal:akhir]
            blok = re.split(r"\d\.\s*(?:PLN\s+)?(?:Wilayah\s+)?ULP|\b(Ahmad Yani|Lambung Mangkurat)\s*$|Baca [Jj]uga|Berita [Tt]erkait|\*?Penghentian sementara|Itulah (?:sejumlah|daftar)|PLN terus|PLN menyampaikan|Sumber\s*:|Artikel ini", blok)[0]
            if not u or u == "lain":
                continue
            ks = [k for k in kelompok if (k.get("ulp") or "Lambung Mangkurat") == u]
            kode, sisa = cocokkan(blok, ks)
            if kode:
                entri.append({"ulp": u, "tanggal": tgl, "mulai": mulai, "selesai": selesai, "kelompok": kode, "sumber_url": url})
            if not kode or len(" ".join(sisa)) > 40:
                tinjau.append({"ulp": u, "tanggal": tgl, "mulai": mulai, "selesai": selesai, "teks_tak_dikenal": ", ".join(sisa)[:600], "sumber_url": url})
    return entri, tinjau


def wilayah_tanpa_label(teks, kelompok, url):
    """Format naratif. Tanggal harus disebut dalam kalimat hari, bukan cap publikasi."""
    hari = r'(?:senin|selasa|rabu|kamis|jum[’\x27]?at|sabtu|minggu|hari ini|tanggal)'
    bulan = '|'.join(BULAN)
    tgl = rf'(?:\d{{1,2}}\s+(?:{bulan})\s+\d{{4}}|\d{{1,2}}[/-]\d{{1,2}}[/-]\d{{4}})'
    tanggal = {tanggal_dari(m) for m in re.findall(hari + r'[\s,(]*(' + tgl + ')', teks, re.I)}
    if len(tanggal) != 1:
        return [], []
    waktu = re.compile(r'\bpukul\s+(\d{1,2})[.:](\d\d)\s*(?:WITA)?\s*(?:sampai|hingga|s\.?d\.?|[-–—])\s*(\d{1,2})[.:](\d\d)', re.I)
    sesi = list(waktu.finditer(teks))
    hasil, cek = [], []
    kamus = {k['kode']: set(butir(k['teks'])) for k in kelompok}
    for i, m in enumerate(sesi):
        akhir = sesi[i+1].start() if i+1 < len(sesi) else len(teks)
        blok = re.split(r'Baca juga|Berita terkait|Rekomendasi untuk Anda|Artikel terkait', teks[m.end():akhir], flags=re.I)[0]
        isi = ' ' + norm(blok) + ' '
        awal = len(hasil)
        for k in kelompok:
            kata = kamus[k['kode']]
            cocok = {x for x in kata if ' '+x+' ' in isi}
            if len(cocok) < 3:
                continue
            lain = set().union(*(v for kode,v in kamus.items() if kode != k['kode']))
            if len(cocok - lain) < 2:
                continue
            e = dict(ulp=k.get('ulp') or 'Lambung Mangkurat', tanggal=next(iter(tanggal)),
                     mulai=f'{int(m[1]):02d}:{m[2]}', selesai=f'{int(m[3]):02d}:{m[4]}',
                     kelompok=[k['kode']], sumber_url=url)
            if len(cocok) < .6 * len(kata):
                cek.append(tinjau(e, f"Sebagian {k['kode']} ({len(cocok)}/{len(kata)} nama). Periksa cakupan: " + ', '.join(sorted(cocok))))
                continue
            hasil.append(e)
        if len(hasil) == awal:
            cek.append(tinjau(dict(tanggal=next(iter(tanggal)), mulai=f'{int(m[1]):02d}:{m[2]}',
                                   selesai=f'{int(m[3]):02d}:{m[4]}', sumber_url=url),
                              'Kelompok belum cocok atau di luar cakupan. ' + blok.strip()[:180]))
    return hasil, cek


def indeks(url):
    try:
        h = ambil(url)
        links = re.findall(r"""href\s*=\s*["']([^"']+)""", h, re.I)
        urls = [kanon(urljoin(url, html.unescape(x))) for x in links]
        if url.startswith(_T):
            urls.extend(POLA_ARTIKEL.findall(h))
            cocok = {u.split('?')[0] for u in urls if u.startswith(_T + '/') and RELEVAN.search(u[len(_T):])
                     and TOPIK.search(u) and re.search(r'/\d{5,}/', u)}
            return sorted(cocok, key=lambda u: -int(re.search(r'/(\d{5,})/', u).group(1)))
        return list(dict.fromkeys(u for u in urls if penerbit(u) and TOPIK.search(u.split('?')[0]) and not re.search(r'pemadaman-(api|karhutla|kebakaran)', u)
                                  and not re.search(r'/(tag|category|author|search|page)/', u)))[:12]
    except Exception as exc:
        print('Indeks gagal:', url, type(exc).__name__)
        return []


def temukan():
    if sys.argv[-1].startswith('http'):
        return [kanon(sys.argv[-1])]
    berita = DATA / 'berita.json'
    items = json.loads(berita.read_text(encoding='utf-8'))['berita'] if berita.exists() else []
    tambahan = DATA / 'sumber_tambahan.json'
    manual = json.loads(tambahan.read_text(encoding='utf8')) if tambahan.exists() else []
    feeds = [kanon(b['url']) for b in items if penerbit(b['url']) and TOPIK.search(b['judul'])]
    with ThreadPoolExecutor(max_workers=3) as pool:
        lokal = [f'https://{h}/{q}' for h in LOKAL for q in ('', '?s=pemadaman+listrik')]
        daftar = list(pool.map(indeks, INDEKS + [f"https://{RADAR}/"] + lokal))
    # Bergiliran antarindeks agar satu media tidak memenuhi seluruh kuota.
    kandidat = [kanon(u) for u in manual if penerbit(u)]
    kandidat.extend(u for baris in zip_longest(feeds, *daftar) for u in baris if u)
    return list(dict.fromkeys(kandidat))


def isi_artikel(h):
    bagian = re.search(r'<article\b[^>]*>(.*?)</article>', h, re.I | re.S)
    isi = bagian.group(1) if bagian else h
    # Jangan sisipkan judul berita lain di tengah sesi yang bersambung ke halaman berikut.
    return re.split(r'Berita Sebelumnya|Berita Selanjutnya', isi, maxsplit=1, flags=re.I)[0]


def artikel(url, syarat):
    try:
        h, headers = unduh(lengkap(url), {**UA, **syarat})
        if h == '' and lengkap(url) != url:
            h, headers = unduh(url, UA)
        if not h or url.startswith(_T + '/'):
            return h, headers
        # Ikuti hanya halaman bernomor yang tertaut pada artikel yang sama.
        dasar = url.split('?')[0].rstrip('/') + '/'
        bagian = [isi_artikel(h)]
        links = set()
        kini = url
        for nomor in range(2, 9):
            links.update(urljoin(kini, html.unescape(x)).split('#')[0]
                     for x in re.findall(r"""href\s*=\s*["']([^"']+)""", h, re.I))
            opsi = [dasar+str(nomor)+'/', dasar+str(nomor),
                    dasar.rstrip('/')+'?page='+str(nomor), dasar+'?page='+str(nomor)]
            lanjut = next((u for u in opsi
                           if u in links), None)
            if not lanjut:
                break
            kini = lanjut
            h = halaman(lanjut, UA)
            if not h:
                raise ValueError('Halaman lanjutan kosong')
            bagian.append(isi_artikel(h))
        return '<article>' + '<br>'.join(bagian) + '</article>', headers if len(bagian)==1 else {}
    except Exception as exc:
        print('Artikel gagal:', url, type(exc).__name__)
        return None


def fakta(entri):
    return sorted({(e['ulp'], e['tanggal'], e['mulai'], e['selesai'], k)
                   for e in entri for k in e['kelompok']})


def main():
    kelompok = json.loads((DATA / 'kelompok.json').read_text(encoding='utf-8'))
    jadwal = json.loads((DATA / 'jadwal.json').read_text(encoding='utf-8'))
    pdiproses = DATA / 'berita_diproses.json'
    diproses = json.loads(pdiproses.read_text(encoding='utf-8')) if pdiproses.exists() else {}
    sekarang = datetime.now(WITA)
    urls = temukan()
    def umur(u):
        cat = diproses.get(u)
        if not cat:
            return -1
        awal = cat if isinstance(cat, str) else cat['awal']
        return (sekarang - datetime.fromisoformat(awal)).total_seconds() / 3600

    if not sys.argv[-1].startswith('http'):
        urls = list(dict.fromkeys(urls + [u for u in diproses if penerbit(u) and 0 <= umur(u) <= 72]))
    # Hindari unduhan arsip lama dari halaman pencarian bulanan penerbit.
    def mutakhir(u):
        m = re.search(r'/(20\d\d)/(0[1-9]|1[0-2])/', u)
        return not m or '-'.join(m.groups()) >= (sekarang - timedelta(days=10)).strftime('%Y-%m')

    urls = [u for u in urls if mutakhir(u) or sys.argv[-1].startswith('http')]
    # Cek ulang artikel baru selama 72 jam. Sisakan ruang bagi artikel yang belum dibaca.
    baru = [u for u in urls if u not in diproses]
    # Artikel lama yang gagal terus tidak boleh menghalangi kandidat berikutnya.
    if len(baru) > 13:
        ekor = baru[7:]
        i = int(sekarang.timestamp() // 300) % len(ekor)
        baru = baru[:7] + ekor[i:] + ekor[:i]
    ulang = [u for u in urls if 0 <= umur(u) <= 72]
    if ulang:
        offset = int(sekarang.timestamp() // 300) % len(ulang)
        ulang = (ulang[offset:] + ulang[:offset])[:6]
    if '--wajib-sumber' in sys.argv:
        ulang = [u for u in urls if u in diproses][:6]
    target = urls[:25] if KERING or sys.argv[-1].startswith('http') else (baru[:13] + ulang + baru[13:])[:25]
    akses = {}
    if not sys.argv[-1].startswith('http'):
        # Setelah aturan berubah, dahulukan pembacaan ulang URL tambahan yang masih baru.
        tambahan = DATA / 'sumber_tambahan.json'
        prioritas = json.loads(tambahan.read_text(encoding='utf8')) if tambahan.exists() else []
        target = list(dict.fromkeys([u for u in prioritas if u in urls and umur(u) <= 72][:4] + target))[:25]
    awal_sesi = len(jadwal['jadwal'])
    def jumlah_bukti():
        return sum(len(e.get('bukti_berita', {})) for e in jadwal['jadwal'])
    awal_bukti = jumlah_bukti()
    berubah, semua_tinjau, sukses = False, [], 0
    aturan = b''.join((AKAR/'alat'/n).read_bytes() for n in ('jadwal_dari_berita.py','gabung_jadwal.py','sumber_berita.py'))
    versi = hashlib.sha256(aturan + json.dumps(kelompok, sort_keys=True).encode()).hexdigest()
    with ThreadPoolExecutor(max_workers=3) as pool:
        def syarat(url):
            cat = diproses.get(url)
            if KERING or not isinstance(cat, dict) or cat.get('versi') != versi:
                return {}
            return {k:v for k,v in cat.get('http', {}).items()
                    if k in ('If-None-Match', 'If-Modified-Since')}

        for url, hasil in zip(target, pool.map(artikel, target, map(syarat, target))):
            host = url.split('/')[2]
            catatan = akses.setdefault(host, {'dibaca':0, 'gagal':0})
            if hasil is None:
                catatan['gagal'] += 1
                continue
            teks, http = hasil
            catatan['gagal' if teks == '' else 'dibaca'] += 1
            if teks is None:
                sukses += 1
                print('Tidak berubah (304):', url.split('/')[2])
                continue
            if not teks:
                print('Respons kosong:', url.split('/')[2])
                continue
            sukses += 1
            cat = diproses.get(url, {})
            if isinstance(cat, str):
                cat = {'awal':cat}
            print('Artikel terbaca:', url.split('/')[2])
            isi = re.search(r'<article\b[^>]*>(.*?)</article>', teks, re.I | re.S)
            teks = teks_polos(isi.group(1) if isi and not url.startswith(_T + '/') else teks)
            sidik = hashlib.sha256((versi + teks).encode()).hexdigest()
            if not KERING and cat.get('sha') == sidik:
                cat.update(http=http, versi=versi)
                continue
            entri, tinjauan = urai(teks, kelompok, url)
            naratif = False
            if not url.startswith(_T + '/') and not re.search(r'(?i)\btanggal\s*:', teks):
                alternatif, cek = wilayah_tanpa_label(teks, kelompok, url)
                tinjauan.extend(cek)
                if alternatif:
                    entri = alternatif
                    naratif = True
            print('Hasil', url, fakta(entri))
            if '--wajib-sumber' in sys.argv:
                print('Rentang terbaca', re.findall(r'(?i)pukul\s+(\d{1,2}[.:]\d{2})',teks)[:24],
                      'perlu dicek', [(x['mulai'],x['teks_tak_dikenal'][:45]) for x in tinjauan])

            semua_tinjau.extend(tinjauan)
            kini = fakta(entri)
            hilang = {tuple(x) for x in cat.get('fakta', [])} - set(kini)
            revisi = bool(hilang or cat.get('tahan') or re.search(
                r'\b(dibatalkan|pembatalan|diralat|ralat|dijadwal ulang|ditunda)\b', teks, re.I))
            if revisi:
                semua_tinjau.append(tinjau({'sumber_url':url}, 'Periksa revisi/pembatalan sebelum menerbitkan. Fakta lama yang hilang: ' + str(sorted(hilang))))
            # Pada media tambahan, tanggal publikasi saja tidak cukup sebagai tanggal padam.
            eksplisit = naratif or url.startswith(_T + '/') or re.search(r'(?i)\btanggal\s*:', teks)
            if not entri and not tinjauan and ('jadwal' in url or re.search(r'(?i)\bpukul\s+\d{1,2}[.:]\d{2}', teks)):
                semua_tinjau.append(tinjau({'sumber_url':url}, 'Format atau wilayah belum dikenali'))
            for e in entri:
                if KERING:
                    print(e)
                if e['tanggal'] < (sekarang - timedelta(days=10)).date().isoformat():
                    continue
                if not eksplisit:
                    semua_tinjau.append(tinjau(e, 'Konfirmasi tanggal pemadaman ' + str(e['kelompok'])))
                    continue
                if revisi or e['tanggal'] > (sekarang + timedelta(days=31)).date().isoformat():
                    semua_tinjau.append(tinjau(e, 'Periksa tanggal/revisi ' + str(e['kelompok'])))
                    continue
                berubah |= gabung(jadwal['jadwal'], e, semua_tinjau)
            diproses.pop(url, None)
            diproses[url] = dict(awal=cat.get('awal', sekarang.isoformat(timespec='minutes')),
                                  sha=sidik, fakta=kini, tahan=revisi, http=http, versi=versi)
    if '--wajib-sumber' in sys.argv and not sukses:
        raise SystemExit('Tidak ada artikel yang berhasil dibaca pada simulasi ini')
    if not urls:
        print('::warning::Tidak ada kandidat artikel dari seluruh indeks')
    if target and not sukses:
        print('::warning::Semua pengambilan artikel gagal')
    print('Sesi baru:', len(jadwal['jadwal']) - awal_sesi, 'tautan bukti per sesi bertambah:', jumlah_bukti() - awal_bukti)
    print(f'Kandidat {len(urls)}, berhasil dibaca {sukses}/{len(target)}, perlu tinjau {len(semua_tinjau)}')
    if KERING:
        print(semua_tinjau)
        return
    if DATA == rekonsiliasi.DATA:
        (DATA.parent / 'akses-siklus.json').write_text(json.dumps(akses), encoding='utf8')
    if berubah:
        jadwal["jadwal"].sort(key=lambda e: (e["tanggal"], e["mulai"], e.get("ulp", "")))
        jadwal["diperbarui"] = sekarang.isoformat(timespec="seconds")
        hdr = {k: v for k, v in jadwal.items() if k not in ("jadwal", "gangguan")}
        baris = lambda xs: ",\n    ".join(json.dumps(x, ensure_ascii=False) for x in xs)
        (DATA / "jadwal.json").write_text(json.dumps(hdr, ensure_ascii=False, indent=2)[:-2] + ',\n  "jadwal": [\n    ' + baris(jadwal["jadwal"])
                                          + '\n  ],\n  "gangguan": [\n    ' + baris(jadwal.get("gangguan", [])) + "\n  ]\n}\n", encoding="utf-8")
    # Tulis hanya bila isinya berubah, agar tidak ada commit kosong tiap jam.
    tulis_jika_beda(pdiproses, json.dumps(dict(list(diproses.items())[-200:]), ensure_ascii=False, indent=1))
    ptinjau = DATA / "perlu_tinjau.json"
    lama = json.loads(ptinjau.read_text(encoding="utf-8")).get("blok", []) if ptinjau.exists() else []
    kunci = lambda b: tuple(b.get(k) for k in ("sumber_url","ulp","tanggal","mulai","selesai","teks_tak_dikenal"))
    antre = list({kunci(b): b for b in lama + semua_tinjau}.values())
    if antre != lama:
        ptinjau.write_text(json.dumps({"diperbarui": sekarang.isoformat(timespec="minutes"), "blok": antre},
                                      ensure_ascii=False, indent=1), encoding="utf-8")


def tulis_jika_beda(path, isi):
    if not path.exists() or path.read_text(encoding="utf-8") != isi:
        path.write_text(isi, encoding="utf-8")


if __name__ == "__main__":
    main()
