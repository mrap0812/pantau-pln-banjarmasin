"""Arsipkan setiap artikel sumber jadwal ke Wayback Machine (archive.org) sebagai bukti berstempel waktu.

Artikel berita bisa diubah atau dihapus; salinan di archive.org dibuat dan disimpan pihak ketiga, lengkap dengan
tanggal pengambilan. Hasilnya dicatat di data/arsip.json: {url_sumber: {"wayback": url_arsip, "waktu": iso}}.

Pemakaian: python alat/arsipkan.py [--maks N]
"""
import json, sys, time, urllib.parse, urllib.request
from datetime import datetime, timedelta, timezone
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"
WITA = timezone(timedelta(hours=8))
UA = {"User-Agent": "pantau-pln-banjarmasin/1.0 (arsip bukti warga; github.com/mrap0812/pantau-pln-banjarmasin)"}
MAKS = int(sys.argv[sys.argv.index("--maks") + 1]) if "--maks" in sys.argv else 6   # sopan terhadap batas archive.org


def minta(url, timeout=90):
    req = urllib.request.Request(url, headers=UA)
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return r.geturl(), r.headers, r.read(400_000).decode("utf-8", "ignore")


def simpan_baru(url):
    """Minta archive.org mengambil salinan baru; kembalikan URL salinan bila berhasil."""
    akhir, hdr, _ = minta("https://web.archive.org/save/" + url, timeout=120)
    lok = hdr.get("Content-Location") or ""
    if lok.startswith("/web/"):
        return "https://web.archive.org" + lok
    return akhir if "/web/" in akhir and "/save/" not in akhir else None


def salinan_ada(url):
    _, _, isi = minta("https://archive.org/wayback/available?url=" + urllib.parse.quote(url, safe=""))
    s = json.loads(isi).get("archived_snapshots", {}).get("closest") or {}
    return s.get("url", "").replace("http://", "https://") if s.get("available") else None


def main():
    jadwal = json.loads((DATA / "jadwal.json").read_text(encoding="utf-8"))
    p = DATA / "arsip.json"
    arsip = json.loads(p.read_text(encoding="utf-8")) if p.exists() else {"arsip": {}}
    urls = []
    for e in jadwal["jadwal"]:
        u = e.get("sumber_url")
        if u and u not in urls and u not in arsip["arsip"]:
            urls.append(u)
    urls.sort(key=lambda u: u, reverse=True)
    baru = 0
    for u in urls[:MAKS]:
        try:
            w, cara = simpan_baru(u), "baru"
        except Exception as ex:
            print("simpan gagal:", u, type(ex).__name__, str(ex)[:120])
            w, cara = None, ""
        if not w:
            try:
                w, cara = salinan_ada(u), "sudah ada"
            except Exception as ex:
                print("cek salinan gagal:", u, type(ex).__name__)
        if w:
            arsip["arsip"][u] = {"wayback": w, "waktu": datetime.now(WITA).isoformat(timespec="minutes")}
            baru += 1
            print(f"arsip ({cara}):", w)
        time.sleep(8)
    if baru:
        arsip["diperbarui"] = datetime.now(WITA).isoformat(timespec="minutes")
        arsip["arsip"] = dict(sorted(arsip["arsip"].items()))
        p.write_text(json.dumps(arsip, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"Diarsipkan: {baru}; antre: {max(0, len(urls) - MAKS)}")


if __name__ == "__main__":
    main()
