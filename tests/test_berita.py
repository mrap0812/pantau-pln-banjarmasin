import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'alat'))
import ambil_berita as rss
import jadwal_dari_berita as jb
from gabung_jadwal import gabung
from sumber_berita import penerbit

URL = 'https://wartabanjar.com/jadwal-pemadaman/'
LAIN = 'https://kalimantanpost.com/pemadaman/'


def sesi(**ubah):
    return dict(dict(ulp='Lambung Mangkurat', tanggal='2026-12-04', mulai='22:00',
                     selesai='00:00', kelompok=['A'], sumber_url=URL), **ubah)


class Berita(unittest.TestCase):
    def setUp(self):
        self.rows, self.review = [], []

    def add(self, **kw):
        return gabung(self.rows, sesi(**kw), self.review)

    def test_url(self):
        items = [dict(url=u, judul='Sama') for u in [URL,URL+'?utm_source=a#b',LAIN]]
        self.assertEqual(len(rss.gabung(items)), 2)
        self.assertFalse(penerbit('https://wartabanjar.com.example.org/a'))

    def test_duplikat(self):
        self.add()
        self.assertFalse(self.add())
        self.add(selesai='24:00', sumber_url=LAIN, kelompok=['B','A','A'])
        self.assertEqual(len(self.rows), 1)
        self.assertEqual(self.rows[0]['kelompok'], ['A','B'])
        self.assertEqual(len(self.rows[0]['bukti_berita']), 2)

    def test_lintas_hari(self):
        self.add(selesai='01:30')
        self.add(tanggal='2026-12-05', mulai='01:00', selesai='03:00', kelompok=['A','B'])
        self.assertEqual(self.rows[-1]['kelompok'], ['B'])
        self.assertEqual(len(self.review), 1)

    def test_bersebelahan(self):
        self.add()
        self.add(tanggal='2026-12-05', mulai='00:00', selesai='02:00')
        self.assertEqual(len(self.rows), 2)
        self.assertFalse(self.review)

    def test_invalid(self):
        self.assertFalse(self.add(tanggal='2026-02-30'))
        self.assertFalse(self.add(mulai='26:00'))
        self.assertEqual(len(self.review), 2)

    def test_alur_revisi(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(jb,'DATA',Path(folder)), \
             patch.object(jb,'temukan',return_value=[URL]), patch.object(jb,'artikel') as artikel:
            d = Path(folder)
            grup = [{'kode':'A','teks':'Meranti, Simpang Gusti, Perdagangan'}]
            (d/'kelompok.json').write_text(json.dumps(grup))
            p = d/'jadwal.json'
            p.write_text('{"jadwal":[]}')
            t = jb.datetime.now(jb.WITA)
            tanggal = f"{t.day} {list(jb.BULAN)[t.month-1]} {t.year}"
            artikel.return_value = f'<article>ULP LAMBUNG MANGKURAT Hari/Tanggal: {tanggal} Pukul 10.00–12.00 Wilayah: Meranti, Simpang Gusti, Perdagangan</article>', {'If-None-Match':'v1'}
            jb.main()
            awal = p.read_bytes()
            self.assertEqual(len(json.loads(awal)['jadwal']), 1)
            jb.main()
            self.assertEqual(p.read_bytes(), awal)
            self.assertEqual(artikel.call_args.args[1], {'If-None-Match':'v1'})
            awal_teks = artikel.return_value[0]
            artikel.return_value = None, {}
            jb.main()
            self.assertEqual(p.read_bytes(), awal)
            artikel.return_value = awal_teks.replace('10.00–12.00','13.00–15.00'), {}
            jb.main()
            self.assertEqual(p.read_bytes(), awal)
            self.assertIn('revisi', (d/'perlu_tinjau.json').read_text())

    def test_tanggal_angka(self):
        self.assertEqual(jb.tanggal_dari('Jumat, 04/12/2026'), '2026-12-04')

    def test_pembatalan_tidak_terbit(self):
        with tempfile.TemporaryDirectory() as folder, patch.object(jb, 'DATA', Path(folder)), \
             patch.object(jb, 'temukan', return_value=[URL]), patch.object(jb, 'artikel') as artikel:
            d = Path(folder)
            (d/'kelompok.json').write_text('[{"kode":"A","teks":"Meranti, Perdagangan"}]')
            p = d/'jadwal.json'
            p.write_text('{"jadwal":[]}')
            tanggal = jb.datetime.now(jb.WITA).strftime('%d/%m/%Y')
            artikel.return_value = f'Dibatalkan. ULP Lambung Mangkurat Tanggal: {tanggal} Pukul 10.00-12.00 Meranti, Perdagangan', {}
            jb.main()
            self.assertFalse(json.loads(p.read_text())['jadwal'])
            self.assertIn('pembatalan', (d/'perlu_tinjau.json').read_text())

    def test_narasi(self):
        grup = [{'kode':'A','teks':'Meranti, Simpang Gusti, Perdagangan'}]
        isi = 'Pukul 9.00 WITA sampai 12.30 WITA Meranti, Perdagangan, Simpang Gusti'
        self.assertFalse(jb.wilayah_tanpa_label('04 Desember 2026 - 10:10 WITA '+isi, grup, URL)[0])
        hasil, _ = jb.wilayah_tanpa_label('Jumat (4/12/2026) '+isi, grup, URL)
        self.assertEqual(hasil[0]['mulai'], '09:00')
        self.assertEqual(hasil[0]['kelompok'], ['A'])
