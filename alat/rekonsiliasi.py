"""Bandingkan berita dan fakta per kelompok dengan data yang benar-benar akan tayang."""
import hashlib
import json
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import urlsplit

from sumber_berita import PORTAL, kanon
from gabung_jadwal import interval

DATA = Path(__file__).resolve().parents[1] / 'data'
WITA = timezone(timedelta(hours=8))
BULAN = 'januari februari maret april mei juni juli agustus september oktober november desember'.split()
FILES = ['jadwal', 'kelompok', 'berita']
LABEL = re.compile(r'jadwal.*(?:pemadaman|padam|listrik|pemeliharaan)|pemadaman.*(?:jadwal|hari ini|besok)', re.I)


def baca(n, default=None):
    p = DATA / (n + '.json')
    return json.loads(p.read_text(encoding='utf8')) if p.exists() else default


def tanggal(judul):
    m = re.search(r'\b(\d{1,2})\s+(' + '|'.join(BULAN) + r')\s+(20\d\d)\b', judul.lower())
    if m:
        try:
            return date(int(m[3]), BULAN.index(m[2])+1, int(m[1])).isoformat()
        except ValueError:
            pass
    return ''


def cocok(rows, proses, berita, hari, antre):
    indeks, bukti, per_hari = set(), set(), {}
    for e in rows:
        if e.get('status') != 'terverifikasi':
            continue
        u = e.get('ulp') or 'Lambung Mangkurat'
        per_hari.setdefault(e['tanggal'], set()).add(u)
        for k in e['kelompok']:
            indeks.add((u, *interval(e), k))
        bukti.update(kanon(x) for x in [e.get('sumber_url'), *e.get('bukti_berita', {})] if x)
    tahan = {kanon(b.get('sumber_url') or '') for b in antre}
    selisih, status = [], {}
    for url, cat in proses.items():
        if not isinstance(cat, dict):
            continue
        kurang = False
        for u, t, a, b, k in cat.get('fakta', []):
            try:
                ada = (u, *interval(dict(tanggal=t, mulai=a, selesai=b)), k) in indeks
            except ValueError:
                ada = False
            if not ada:
                kurang = True
                selisih.append(dict(tanggal=t, ulp=u, kelompok=k, jam=a+'–'+b, url=url))
        if cat.get('tahan') or kanon(url) in tahan or kurang:
            status[kanon(url)] = 'Perlu ditinjau'
        elif cat.get('fakta'):
            status[kanon(url)] = 'Sesi cocok' if kanon(url) in bukti else 'Waktu dan kelompok cocok, sumber belum tertaut'
        else:
            status[kanon(url)] = 'Belum terbaca'
    artikel = {}
    for b in berita:
        if not LABEL.search(b['judul']):
            continue
        url = kanon(b['url'])
        t = tanggal(b['judul'])
        label = status.get(url, 'Sumber tercatat' if url in bukti else 'Belum tertaut')
        if t and t not in per_hari:
            label = 'Tanggal belum ada di jadwal'
        elif t and label == 'Belum tertaut':
            label = 'Tanggal ada, rincian belum dicocokkan'
        artikel[b['url']] = label
    ulp = sorted(set().union(*per_hari.values()))
    celah = []
    for i in range(10):
        t = (hari - timedelta(days=i)).isoformat()
        kosong = sorted(set(ulp) - per_hari.get(t,set()))
        if kosong:
            celah.append(dict(tanggal=t, ulp=kosong))
    sebagian = []
    for b in antre:
        m = re.match(r'Sebagian ([A-Z]+\d*) \(', b.get('teks_tak_dikenal',''))
        if not m:
            continue
        sebagian.append(dict(kelompok=m[1], tanggal=b['tanggal'], jam=b['mulai']+'–'+b['selesai'],
                             rincian=b['teks_tak_dikenal'], url=b['sumber_url']))
    return dict(portal=PORTAL, artikel=artikel, selisih=selisih, celah=celah, antre=len(antre),
                sebagian=sorted(sebagian,key=lambda x:x['tanggal'],reverse=True))


def simpan(akses=None):
    now = datetime.now(WITA)
    lama = baca('sinkron', {})
    j, b = baca('jadwal'), baca('berita', {})
    hasil = cocok(j['jadwal'], baca('berita_diproses', {}), b.get('berita', []),
                  now.date(), baca('perlu_tinjau', {}).get('blok', []))
    hasil.update(gagal=b.get('gagal', []), akses=akses if akses is not None else lama.get('akses', {}),
                 jadwal=j.get('diperbarui'), berita=b.get('diperbarui'),
                 hash={n:hashlib.sha256((DATA/(n+'.json')).read_bytes()).hexdigest() for n in FILES})
    # Batasi commit penanda waktu menjadi satu per jam bila isi tidak berubah.
    cap = lama.pop('diperiksa', None)
    if akses is not None and (not cap or hasil != lama or now-datetime.fromisoformat(cap) >= timedelta(hours=1)):
        cap = now.isoformat(timespec='seconds')
    hasil['diperiksa'] = cap
    (DATA/'sinkron.json').write_text(json.dumps(hasil, ensure_ascii=False, sort_keys=True, indent=1)+'\n', encoding='utf8')
    print('Rekonsiliasi:', len(hasil['selisih']), 'fakta belum cocok,', hasil['antre'], 'blok menunggu tinjauan')
    return hasil


if __name__ == '__main__':
    import sys
    akses = json.loads((DATA.parent / "akses-siklus.json").read_text()) if "--siklus" in sys.argv else None
    simpan(akses)
