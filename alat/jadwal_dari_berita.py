"""Ambil jadwal pemadaman dari artikel berita, lalu gabungkan ke data/jadwal.json.

Sumber utama: Banjarmasin Post/Tribun (artikel "Jadwal Pemadaman Listrik di Banjarmasin ..."),
yang menyalin pengumuman PLN ULP Lambung Mangkurat & ULP Ahmad Yani lengkap dengan jam dan wilayah.
Tanpa AI: blok wilayah dicocokkan ke data/kelompok.json berdasarkan kemiripan daftar nama.

Aturan anti tumpang-tindih:
  - kunci = ULP + tanggal + jam mulai + jam selesai. Jadwal dengan kunci sama tidak ditambah dua kali;
    kelompok yang belum tercatat hanya ditambahkan ke entri yang sudah ada.
  - artikel yang sudah diproses dicatat di data/berita_diproses.json dan tidak dibaca ulang
    (kecuali diperbarui dalam 6 jam terakhir, karena media sering menambah jadwal susulan).
  - blok wilayah yang tidak cocok dengan kelompok mana pun TIDAK diterbitkan; dicatat di
    data/perlu_tinjau.json untuk ditambahkan manual ke kelompok.json.

Jalankan: python alat/jadwal_dari_berita.py [--kering]   (--kering = uji tanpa menulis berkas)
"""
import html
import json
import re
import sys
import urllib.request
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
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=30) as r:
        return r.read(3_000_000).decode("utf-8", "ignore")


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
    m = re.search(r"\((\d{1,2})/(\d{1,2})/(\d{4})\)", t)  # gaya "Sabtu (28/11/2026)"
    return f"{m.group(3)}-{int(m.group(2)):02d}-{int(m.group(1)):02d}" if m else None


def urai(teks, kelompok, url):
    """Pecah teks artikel menjadi entri jadwal."""
    entri, tinjau = [], []
    tgl0 = None
    potong = [(m.start(), m.end()) for m in re.finditer(r"Hari\s*/\s*Tanggal\s*:", teks)]
    if not potong:
        # sebagian artikel tidak memakai "Hari/Tanggal"; tanggal ada di paragraf pembuka, mis. "Sabtu (28/11/2026)"
        awal0 = max(teks.find("BANJARMASINPOST.CO.ID"), 0)
        m0 = re.search(r"\((\d{1,2})/(\d{1,2})/(\d{4})\)", teks[awal0:awal0 + 800])
        if not m0:
            return entri, tinjau
        tgl0 = f"{m0.group(3)}-{int(m0.group(2)):02d}-{int(m0.group(1)):02d}"
        potong = [(awal0, awal0)]
    for n, (mulai_p, akhir_p) in enumerate(potong):
        bag = teks[akhir_p: potong[n + 1][0] if n + 1 < len(potong) else len(teks)]
        tgl = tgl0 or tanggal_dari(bag[:60])
        if not tgl:
            continue
        # format "2. PLN ULP Lambung Mangkurat / Hari/Tanggal: ..." : nama ULP ada tepat sebelum tanggal
        sebelum = re.findall(r"ULP\s+([A-Z][A-Za-z.]*(?:\s+[A-Z][a-z]+)?)", teks[max(0, mulai_p - 150): mulai_p])
        ulp_awal = ULP.get(sebelum[-1].lower().strip(" ."), "lain") if sebelum else None
        # tandai pergantian ULP dan blok waktu
        # Format yang dikenali: "Lambung Mangkurat ... Estimasi Waktu: 10.00 - 13.30" dan
        # "3. PLN ULP AHMAD YANI (BANJARMASIN) / Sesi 1 (Pukul 16.00 WITA s.d. 19.30 WITA)".
        # "Pukul" harus berhuruf besar agar kalimat biasa ("khususnya pada pukul 18.00-21.00") tidak terbaca sebagai sesi.
        pola = re.compile(r"(?P<ulp>Lambung Mangkurat|Ahmad Yani|A\.\s?Yani)(?=[\s:]*(?:Banjarmasin)?[\s:]*Estimasi)"
                          r"|ULP\s+(?P<ulp2>Lambung Mangkurat|Ahmad Yani|A\.\s?Yani)\b"
                          r"|(?:ULP|PLN|Kota|Kabupaten)\s+(?P<lain>Banjarbaru|Martapura|Gambut|Marabahan|Batulicin|Pelaihari|Rantau|Kandangan|Barabai|Amuntai|Tanjung|Kotabaru|Banjar\b)"
                          r"|(?:Estimasi Waktu\s*:?\s*(?:Pukul\s*)?|(?:Sesi\s*\d+\s*\(\s*)?(?-i:Pukul)\s*)(?P<h1>\d{1,2})[.:](?P<m1>\d{2})\s*(?:WITA)?\s*(?:s\.?\s*/?\s*d\.?|hingga|sampai|-|–)\s*(?P<h2>\d{1,2})[.:](?P<m2>\d{2})\s*(?:WITA)?\s*\)?\s*(?:(?:Titik\s+)?Wilayah\s*:)?", re.I)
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
            if len(" ".join(sisa)) > 40:
                tinjau.append({"ulp": u, "tanggal": tgl, "mulai": mulai, "selesai": selesai, "teks_tak_dikenal": ", ".join(sisa)[:600], "sumber_url": url})
    return entri, tinjau


def main():
    kelompok = json.loads((DATA / "kelompok.json").read_text(encoding="utf-8"))
    jadwal = json.loads((DATA / "jadwal.json").read_text(encoding="utf-8"))
    pdiproses = DATA / "berita_diproses.json"
    diproses = json.loads(pdiproses.read_text(encoding="utf-8")) if pdiproses.exists() else {}
    sekarang = datetime.now(WITA)

    urls = []
    for i in INDEKS:
        try:
            h = ambil(i)
            ketemu = [u for u in POLA_ARTIKEL.findall(h) if RELEVAN.search(u.rsplit("/", 1)[-1])]
            print(f"indeks {i.replace(_T, '')}: {len(h)} byte, {len(set(ketemu))} artikel cocok")
            urls += ketemu
        except Exception as e:
            print("indeks gagal:", i, type(e).__name__, e)
    # urutkan dari artikel terbaru (nomor artikel Tribun naik seiring waktu)
    urls = sorted(set(u.split("?")[0] for u in urls), key=lambda u: -int(re.search(r"/(\d+)/", u).group(1)))
    if len(sys.argv) > 1 and sys.argv[-1].startswith("http"):
        urls = [sys.argv[-1]]

    baru, tambah, semua_tinjau = 0, 0, []
    for url in urls[:25]:
        catat = diproses.get(url)
        if catat and not KERING and (sekarang - datetime.fromisoformat(catat)).total_seconds() > 6 * 3600:
            continue
        try:
            teks = teks_polos(ambil(url + "?page=all"))
        except Exception as e:
            print("artikel gagal:", url, type(e).__name__)
            continue
        entri, tinjau = urai(teks, kelompok, url)
        semua_tinjau += tinjau
        if KERING:
            for e in entri:
                print("  ", e["ulp"][:2], e["tanggal"], e["mulai"], e["selesai"], ",".join(e["kelompok"]))
            for t in tinjau:
                print("   TINJAU", t["ulp"][:2], t["tanggal"], t["mulai"], t["teks_tak_dikenal"][:120])
        batas = (sekarang - timedelta(days=10)).strftime("%Y-%m-%d")
        for e in entri:
            if e["tanggal"] < batas:
                continue
            # Artikel kadang mengulang satu wilayah di dua sesi yang bertumpuk (mis. 20.00-23.30 dan 21.00-23.30).
            # Kelompok yang sudah tercatat padam pada rentang yang bertumpuk di hari itu tidak dicatat lagi,
            # agar jam padamnya tidak terhitung ganda.
            e["kelompok"] = [k for k in e["kelompok"] if not any(
                k in j["kelompok"] and j["tanggal"] == e["tanggal"] and not (j["mulai"] == e["mulai"] and j["selesai"] == e["selesai"])
                and j["mulai"] < (e["selesai"] if e["selesai"] != "00:00" else "24:00") and e["mulai"] < (j["selesai"] if j["selesai"] != "00:00" else "24:00")
                for j in jadwal["jadwal"])]
            if not e["kelompok"]:
                continue
            ada = next((j for j in jadwal["jadwal"] if j.get("ulp", "Lambung Mangkurat") == e["ulp"] and j["tanggal"] == e["tanggal"]
                        and j["mulai"] == e["mulai"] and j["selesai"] == e["selesai"]), None)
            if ada:
                lebih = [k for k in e["kelompok"] if k not in ada["kelompok"]]
                if lebih:
                    ada["kelompok"] += lebih
                    tambah += 1
                continue
            idb = ("ay-" if e["ulp"] == "Ahmad Yani" else "") + f"{e['tanggal']}-{e['mulai'].replace(':', '')}"
            while any(j["id"] == idb for j in jadwal["jadwal"]):
                idb += "b"
            jadwal["jadwal"].append({"id": idb, "ulp": e["ulp"], "jenis": "terjadwal", "tanggal": e["tanggal"], "mulai": e["mulai"],
                                     "selesai": e["selesai"], "kelompok": e["kelompok"], "alasan": "pemeliharaan dan gangguan pembangkit",
                                     "status": "terverifikasi", "sumber": "Berita (salinan pengumuman PLN)", "sumber_url": e["sumber_url"]})
            baru += 1
        diproses.setdefault(url, sekarang.isoformat(timespec="minutes"))  # simpan waktu pertama dibaca saja
        print(f"{url.rsplit('/', 1)[-1][:70]}: {len(entri)} jadwal terbaca, {len(tinjau)} blok perlu ditinjau")

    print(f"Jadwal baru: {baru}; entri yang ditambah kelompoknya: {tambah}; blok perlu ditinjau: {len(semua_tinjau)}")
    if KERING:
        return
    if baru or tambah:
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
    kunci = lambda b: (b.get("sumber_url"), b.get("tanggal"), b.get("mulai"), b.get("teks_tak_dikenal"))
    ada = {kunci(b) for b in lama}
    gabung = (lama + [b for b in semua_tinjau if kunci(b) not in ada])[-100:]
    if gabung != lama:
        ptinjau.write_text(json.dumps({"diperbarui": sekarang.isoformat(timespec="minutes"), "blok": gabung},
                                      ensure_ascii=False, indent=1), encoding="utf-8")


def tulis_jika_beda(path, isi):
    if not path.exists() or path.read_text(encoding="utf-8") != isi:
        path.write_text(isi, encoding="utf-8")


if __name__ == "__main__":
    main()
