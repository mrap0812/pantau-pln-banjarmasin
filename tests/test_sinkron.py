import sys
import unittest
from datetime import date
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'alat'))
import jadwal_dari_berita as jb
from rekonsiliasi import cocok

URL = 'https://wartabanjar.com/jadwal/'
ULP = 'Lambung Mangkurat'
HARI = date(2026,12,4)


class Sinkron(unittest.TestCase):
    def test_hari_dan_kelompok(self):
        sesi = dict(tanggal=str(HARI), mulai='21:00', selesai='24:00', kelompok=['A'],
                    status='terverifikasi', sumber_url=URL)
        fakta = [[ULP,str(HARI),'21:00','00:00',k] for k in ['A','B']]
        berita = [dict(url=URL, judul='Jadwal pemadaman 4 Desember 2026')]
        r = cocok([sesi], {URL:dict(fakta=fakta)}, berita,HARI,[])
        self.assertEqual([x['kelompok'] for x in r['selisih']], ['B'])
        self.assertEqual(r['artikel'][URL], 'Perlu ditinjau')
        self.assertEqual(len(r['celah']),9)

    def test_judul_bukan_bukti(self):
        b = [dict(url=URL, judul='Jadwal listrik 1 Desember 2026')]
        self.assertEqual(cocok([],{},b,HARI,[])['artikel'][URL], 'Tanggal belum ada di jadwal')

    def test_halaman_lanjutan(self):
        h = '<article>awal</article><a href="'+URL+'2/">2</a><a href="https://example.org/3/">3</a>'
        with patch.object(jb,'unduh',return_value=(h,{})), patch.object(jb,'halaman',return_value='<article>akhir</article>') as get:
            isi,_ = jb.artikel(URL,{})
            self.assertIn('akhir',isi)
            get.assert_called_once_with(URL+'2/',jb.UA)

    def test_query_tanpa_garis_miring(self):
        dasar = URL.rstrip('/')
        h = '<article>awal Berita Sebelumnya</article><a href="'+dasar+'?page=2">2</a>'
        with patch.object(jb,'unduh',return_value=(h,{})), patch.object(jb,'halaman',return_value='<article>lanjutan</article>') as get:
            isi,_ = jb.artikel(URL,{})
            self.assertIn('lanjutan',isi)
            self.assertNotIn('Berita Sebelumnya',isi)
            get.assert_called_once_with(dasar+'?page=2',jb.UA)

    def test_sebagian_tidak_menambah_statistik(self):
        grup = [{'kode':'A','teks':'Meranti, Perdagangan, Simpang Gusti, Mawar, Melati, Anggrek'}]
        teks = 'Selasa (1/12/2026) Pukul 16.00 sampai 19.30 Meranti, Perdagangan, Simpang Gusti'
        sesi, antre = jb.wilayah_tanpa_label(teks, grup, URL)
        self.assertFalse(sesi)
        r = cocok([],{},[],HARI,antre)
        self.assertEqual(r['sebagian'][0]['kelompok'],'A')
