"""Gabungkan per kelompok dan interval WITA. Jangan menimpa koreksi secara diam-diam."""
from datetime import date
import re


def interval(e):
    hari = date.fromisoformat(e['tanggal']).toordinal() * 1440

    def menit(t):
        if not re.fullmatch(r'(?:[01]\d|2[0-3]):[0-5]\d', t):
            raise ValueError(t)
        return int(t[:2]) * 60 + int(t[3:])

    a = menit(e['mulai'])
    b = 1440 if e['selesai'] == '24:00' else menit(e['selesai'])
    if a == b:
        raise ValueError('Durasi ambigu')
    return hari + a, hari + b + (1440 if b < a else 0)


def tinjau(e, alasan):
    return {k: e.get(k, '') for k in ('ulp','tanggal','mulai','selesai','sumber_url')} | {
        'teks_tak_dikenal': alasan[:600]}


def gabung(rows, e, konflik):
    try:
        a, b = interval(e)
    except ValueError:
        konflik.append(tinjau(e, 'Tanggal atau jam tidak valid'))
        return False
    sama = None
    boleh = set(e['kelompok'])
    for j in rows:
        if (j.get('ulp') or 'Lambung Mangkurat') != e['ulp']:
            continue
        c, d = interval(j)
        if (a,b) == (c,d) and j.get('jenis') == 'terjadwal' and j.get('status') == 'terverifikasi':
            sama = j
        elif a < d and c < b:
            bentrok = boleh.intersection(j['kelompok'])
            if bentrok:
                konflik.append(tinjau(e, f"Periksa {j['id']} vs {e['mulai']}-{e['selesai']} untuk {sorted(bentrok)}"))
                boleh -= bentrok
    if not boleh:
        return False
    baru = sama is None
    if baru:
        ident = ('ay-' if e['ulp'] == 'Ahmad Yani' else '') + e['tanggal'] + '-' + e['mulai'].replace(':','')
        while any(j['id'] == ident for j in rows):
            ident += 'b'
        sama = dict(e, id=ident, kelompok=[], jenis='terjadwal', alasan='Lihat pengumuman sumber',
                    status='terverifikasi', sumber='Berita (hasil ekstraksi jadwal)')
        rows.append(sama)
    tambahan = sorted(boleh.difference(sama['kelompok']))
    sama['kelompok'].extend(tambahan)
    bukti = sama.setdefault('bukti_berita', {})
    url = e['sumber_url']
    lama = bukti.get(url, [])
    bukti[url] = sorted(set(lama) | boleh)
    return bool(baru or tambahan or lama != bukti[url])
