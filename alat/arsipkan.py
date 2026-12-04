"""Arsip bukti untuk setiap artikel sumber jadwal.

Dua lapis, karena artikel berita bisa diubah atau dihapus:
1. Salinan fakta di repo ini (data/bukti/<nomor-artikel>.json): waktu pengambilan, sidik SHA-256 dari halaman
   lengkap, dan blok pengumuman PLN apa adanya (ULP, jam, daftar wilayah). Hanya fakta pengumuman yang disalin,
   bukan tulisan wartawan. Waktu commit di GitHub menjadi stempel waktunya.
2. Salinan di Wayback Machine (archive.org) yang dibuat pihak ketiga. Paling andal dengan kunci API archive.org
   (secret IA_S3_ACCESS dan IA_S3_SECRET di GitHub, gratis dari https://archive.org/account/s3.php);
   tanpa kunci dicoba secara anonim, yang sering ditolak archive.org.

Hasil dicatat di data/arsip.json. Pemakaian: python alat/arsipkan.py [--maks N]
"""
import hashlib, json, os, re, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import jadwal_dari_berita as JB  # noqa: E402  (pengambil dan pengurai yang sama dengan jadwal)

AKAR = Path(__file__).resolve().parent.parent
DATA = AKAR / "data"
WITA = timezone(timedelta(hours=8))
UA = {"User-Agent": "pantau-pln-banjarmasin/1.0 (arsip bukti warga; github.com/mrap0812/pantau-pln-banjarmasin)"}
MAKS = int(sys.argv[sys.argv.index("--maks") + 1]) if "--maks" in sys.argv else 6
KUNCI = (os.environ.get("IA_S3_ACCESS"), os.environ.get("IA_S3_SECRET"))


def minta(url, data=None, hdr=None, timeout=90):
    req = urllib.request.Request(url, data=data, headers={**UA, **(hdr or {})})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.geturl(), r.headers, r.read(400_000).decode("utf-8", "ignore")


def wayback_baru(url):
    if all(KUNCI):   # Save Page Now 2 dengan kunci: antre di archive.org, lalu tunggu hasilnya
        auth = {"Authorization": f"LOW {KUNCI[0]}:{KUNCI[1]}", "Accept": "application/json"}
        _, _, isi = minta("https://web.archive.org/save", data=urllib.parse.urlencode({"url": url}).encode(), hdr=auth)
        job = json.loads(isi).get("job_id")
        for _ in range(12):
            time.sleep(10)
            _, _, st = minta("https://web.archive.org/save/status/" + job, hdr=auth)
            st = json.loads(st)
            if st.get("status") == "success":
                return f"https://web.archive.org/web/{st['timestamp']}/{st['original_url']}"
            if st.get("status") == "error":
                raise RuntimeError(st.get("message", "galat"))
        return None
    akhir, hdr, _ = minta("https://web.archive.org/save/" + url, timeout=120)
    lok = hdr.get("Content-Location") or ""
    return "https://web.archive.org" + lok if lok.startswith("/web/") else (akhir if "/web/" in akhir else None)


def wayback_ada(url):
    _, _, isi = minta("https://archive.org/wayback/available?url=" + urllib.parse.quote(url, safe=""))
    s = json.loads(isi).get("archived_snapshots", {}).get("closest") or {}
    return s.get("url", "").replace("http://", "https://") if s.get("available") else None


def identitas(url):
    m = re.search(r"^https://banjarmasin[.]tribunnews[.]com/.*?/(\d+)/", url)
    return m.group(1) if m else hashlib.sha256(url.encode()).hexdigest()[:20]


def salinan_fakta(url, kelompok):
    """Simpan blok pengumuman (fakta) dan sidik halaman; kembalikan path relatif berkas bukti."""
    h = JB.ambil(JB.lengkap(url))
    teks = JB.teks_polos(h)
    a = max(teks.find("BANJARMASINPOST.CO.ID"), 0)
    z = re.search(r"\bSumber\s*:|Berita Terkait", teks[a:])
    badan = teks[a: a + z.start()] if z else teks[a:]
    # hanya bagian daftar: dari judul ULP/sesi pertama sampai kalimat penutup
    m = re.search(r"\d\.\s*(?:PLN\s+)?ULP|Hari\s*/\s*Tanggal|Sesi\s*\d|Estimasi Waktu", badan)
    akhir = re.search(r"Itulah (?:sejumlah|daftar)|Penghentian sementara ini|PLN menyatakan|PLN menyampaikan|PLN juga mengajak|\(Banjarmasinpost", badan)
    daftar = badan[m.start(): akhir.start() if akhir and m and akhir.start() > m.start() else None] if m else ""
    daftar = re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t]+\n", "\n", daftar)).strip()
    daftar = "\n".join(x for x in daftar.split("\n") if not x.strip().startswith("Baca juga"))
    entri, _ = JB.urai(teks, kelompok, url)
    if not daftar.strip() and not entri:
        raise ValueError("Tidak ada rincian untuk diarsipkan")
    nomor = identitas(url)
    bukti = {"url": url, "diambil": datetime.now(WITA).isoformat(timespec="seconds"), "sha256_halaman": hashlib.sha256(h.encode()).hexdigest(),
             "pengumuman": daftar[:20000], "terbaca": [{k: e[k] for k in ("ulp", "tanggal", "mulai", "selesai", "kelompok")} for e in entri]}
    p = DATA / "bukti" / f"{nomor}.json"
    p.parent.mkdir(exist_ok=True)
    p.write_text(json.dumps(bukti, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    return f"data/bukti/{nomor}.json"


def main():
    jadwal = json.loads((DATA / "jadwal.json").read_text(encoding="utf-8"))
    kelompok = json.loads((DATA / "kelompok.json").read_text(encoding="utf-8"))
    p = DATA / "arsip.json"
    arsip = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"arsip": {}}
    A = arsip["arsip"]
    urls = sorted({u for e in jadwal["jadwal"] for u in [e.get("sumber_url"), *e.get("bukti_berita", {})] if u and JB.penerbit(u)}, reverse=True)
    ubah = 0
    # 1. salinan fakta untuk semua yang belum punya (murah, dari situs sumber langsung)
    for u in urls:
        if A.get(u, {}).get("salinan"):
            try:
                lama = json.loads((DATA / "bukti" / (identitas(u) + ".json")).read_text(encoding="utf8"))
                if lama.get("pengumuman", "").strip() or lama.get("terbaca"):
                    continue
            except (OSError, ValueError):
                pass
            del A[u]["salinan"]
            ubah += 1
        try:
            A.setdefault(u, {})["salinan"] = salinan_fakta(u, kelompok)
            ubah += 1
            print("salinan fakta:", A[u]["salinan"])
        except Exception as ex:
            print("salinan gagal:", u, type(ex).__name__, str(ex)[:100])
    # 2. Wayback Machine, dibatasi per jalan agar sopan
    coba = [u for u in urls if not A.get(u, {}).get("wayback")][:MAKS if all(KUNCI) else 2]
    for u in coba:
        w = None
        try:
            w = wayback_baru(u)
        except Exception as ex:
            print("wayback simpan gagal:", u.rsplit("/", 1)[-1][:60], type(ex).__name__, str(ex)[:80])
        if not w:
            try:
                w = wayback_ada(u)
            except Exception as ex:
                print("wayback cek gagal:", type(ex).__name__)
        if w:
            A.setdefault(u, {}).update(wayback=w, waktu_wayback=datetime.now(WITA).isoformat(timespec="minutes"))
            ubah += 1
            print("wayback:", w)
        time.sleep(5)
    if ubah:
        arsip["diperbarui"] = datetime.now(WITA).isoformat(timespec="minutes")
        arsip["arsip"] = dict(sorted(A.items()))
        p.write_text(json.dumps(arsip, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Diperbarui: {ubah}; belum ada di Wayback: {sum(1 for u in urls if not A.get(u, {}).get('wayback'))} dari {len(urls)}")


if __name__ == "__main__":
    main()
