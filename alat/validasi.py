"""Periksa keutuhan data sebelum tayang. Keluar dengan kode 1 bila ada galat.

Jalankan: python alat/validasi.py   (otomatis di GitHub Actions setiap push)
"""
from datetime import date
from gabung_jadwal import interval
import json
import re
import sys
from pathlib import Path

AKAR = Path(__file__).resolve().parent.parent
galat, peringatan = [], []

jadwal = json.loads((AKAR / "data/jadwal.json").read_text(encoding="utf-8"))
kelompok = json.loads((AKAR / "data/kelompok.json").read_text(encoding="utf-8"))
kode = {k["kode"] for k in kelompok}
JAM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")
TGL = re.compile(r"^\d{4}-\d{2}-\d{2}$")

if len(kode) != len(kelompok):
    galat.append("kode kelompok ganda di kelompok.json")
ids = set()
for e in jadwal["jadwal"]:
    i = e.get("id", "?")
    if i in ids:
        galat.append(f"{i}: id ganda")
    ids.add(i)
    if not isinstance(i, str) or not i.strip() or i == "?":
        galat.append("id jadwal wajib diisi")
    try:
        tanggal = e.get("tanggal", "")
        if not TGL.fullmatch(tanggal):
            raise ValueError
        date.fromisoformat(tanggal)
    except (TypeError, ValueError):
        galat.append(f"{i}: tanggal tidak valid")
    if not (JAM.match(e.get("mulai", "")) and (e.get("selesai") == "24:00" or JAM.match(e.get("selesai", "")))):
        galat.append(f"{i}: format jam harus HH:MM")
    elif e["selesai"] <= e["mulai"] and e["selesai"] != "24:00":
        peringatan.append(f"{i}: selesai <= mulai (dianggap lewat tengah malam)")
    if len(set(e.get("kelompok", []))) != len(e.get("kelompok", [])):
        galat.append(f"{i}: kelompok ganda")
    for k in e.get("kelompok", []):
        if k not in kode:
            galat.append(f"{i}: kelompok '{k}' tidak ada di kelompok.json")
    if not e.get("kelompok"):
        galat.append(f"{i}: tanpa kelompok")
    p = e.get("poster")
    if p and not p.startswith("http"):
        if not (AKAR / p).exists():
            galat.append(f"{i}: poster {p} tidak ditemukan")
        elif not (AKAR / p.replace("assets/poster/", "assets/poster/kecil/")).exists():
            peringatan.append(f"{i}: gambar kecil belum dibuat (jalankan alat/buat_gambar_kecil.py)")
# Tolak penghitungan ganda, termasuk interval yang melintasi tengah malam.
wilayah = {k["kode"]: k.get("ulp") or "Lambung Mangkurat" for k in kelompok}
per = {}
for e in jadwal["jadwal"]:
    if e.get("status") != "terverifikasi":
        continue
    try:
        a,b = interval(e)
    except (KeyError, TypeError, ValueError):
        galat.append(f"{e.get('id')}: rentang waktu tidak sah")
        continue
    for k in e.get("kelompok", []):
        if wilayah.get(k) != (e.get("ulp") or "Lambung Mangkurat"):
            galat.append(f"{e.get('id')}: ULP tidak cocok untuk {k}")
        for c,d,lain in per.setdefault(k, []):
            if max(a,c) < min(b,d):
                galat.append(f"{k}: {lain} dan {e.get('id')} tumpang-tindih")
        per[k].append((a,b,e.get('id')))

for x in peringatan:
    print("PERINGATAN:", x)
for x in galat:
    print("GALAT:", x)
print(f"{len(jadwal['jadwal'])} jadwal, {len(kelompok)} kelompok; {len(galat)} galat, {len(peringatan)} peringatan")
sys.exit(1 if galat else 0)
