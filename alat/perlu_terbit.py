"""Putuskan apakah perubahan data yang sudah di-stage layak dijadikan commit.

Setiap putaran sinkronisasi menulis ulang stempel waktu dan penghitung diagnostik (cek, sukses, akses, gagal,
diperiksa) walau isinya sama. Tanpa saringan ini repo mendapat commit tiap 30 menit dan riwayat git membengkak.

Aturan:
- Ada perubahan isi (jadwal, berita, cuaca, antrean, dst.) -> terbitkan sekarang.
- Hanya stempel waktu/diagnostik yang berubah -> terbitkan paling sering sekali per DETAK detik, agar keterangan
  "diperiksa ... lalu" di situs tetap segar (situs memberi peringatan bila lebih dari 2 jam).
Keluar 0 = commit, 1 = lewati.
"""
import json, os, subprocess, sys, time

DETAK = int(os.environ.get("PANTAU_DETAK", "3600"))
# kunci yang hanya stempel waktu atau penghitung per putaran, per berkas
VOLATIL = {
    "data/berita.json": {"diperbarui", "gagal"},
    "data/sinkron.json": {"diperiksa", "akses", "gagal", "hash", "berita"},
    "data/lingkungan.json": {"cek", "sukses"},
    "data/arsip.json": {"diperbarui"},
}


def git(*a):
    return subprocess.run(["git", *a], capture_output=True, text=True, check=True).stdout


def bersih(x, kunci):
    if isinstance(x, dict):
        return {k: bersih(v, kunci) for k, v in x.items() if k not in kunci}
    if isinstance(x, list):
        return [bersih(v, kunci) for v in x]
    return x


def isi_berubah(path):
    kunci = VOLATIL.get(path)
    if kunci is None:
        return True
    try:
        lama = json.loads(git("show", "HEAD:" + path))
        baru = json.loads(git("show", ":" + path))
    except (subprocess.CalledProcessError, ValueError):
        return True   # berkas baru atau bukan JSON: anggap berubah
    return bersih(lama, kunci) != bersih(baru, kunci)


def main():
    berkas = [p for p in git("diff", "--cached", "--name-only").split() if p]
    if not berkas:
        return 1
    material = [p for p in berkas if isi_berubah(p)]
    if material:
        print("Perubahan isi:", ", ".join(material))
        return 0
    terakhir = int(git("log", "-1", "--format=%ct", "--", "data/").strip() or 0)
    umur = time.time() - terakhir
    if umur >= DETAK:
        print(f"Hanya stempel waktu; detak setelah {int(umur // 60)} menit")
        return 0
    print(f"Hanya stempel waktu/diagnostik berubah ({', '.join(berkas)}); dilewati, detak berikutnya dalam {int((DETAK - umur) // 60)} menit")
    return 1


if __name__ == "__main__":
    sys.exit(main())
