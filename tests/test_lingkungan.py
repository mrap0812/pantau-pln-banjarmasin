import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from alat import lingkungan as l

def jam(n=3):
    t=[l.NOW-l.NOW%3600+i*3600 for i in range(n)]
    return dict(time=t,**{k:[1.0]*n for k in l.CUACA.split(',')})

class Lingkungan(unittest.TestCase):
    def jalankan(self,awal,**kw):
        with tempfile.TemporaryDirectory() as tmp, patch.object(l,'DATA',Path(tmp)/'data.json'), patch.object(l,'baca',**kw):
            if awal is not None: l.DATA.write_text(json.dumps(awal))
            l.main()
            return json.loads(l.DATA.read_text())

    def test_hanya_cuaca_dan_titik_kecamatan(self):
        rows=[dict(hourly=jam()) for _ in l.LOKASI]
        d=self.jalankan(None,return_value=json.dumps(rows))
        self.assertEqual(set(d),{'cuaca','titik'})
        self.assertEqual(d['cuaca']['sukses'],l.NOW)
        self.assertIn('Banjarmasin Utara',d['titik'])
        self.assertNotIn('Kayutangi',json.dumps(d))

    def test_sumber_gagal_simpan_salinan_lama(self):
        lama=dict(cuaca=dict(cek=1,sukses=1,isi={'x':1}),udara=dict(cek=1),damkar=dict(cek=1))
        d=self.jalankan(lama,side_effect=TimeoutError)
        self.assertEqual(d['cuaca']['sukses'],1)
        self.assertGreater(d['cuaca']['cek'],1)
        self.assertEqual(set(d),{'cuaca','titik'})

    def test_model_kedaluwarsa_ditolak(self):
        h=jam();h['time']=[t-86400*3 for t in h['time']]
        with patch.object(l,'baca',return_value=json.dumps([dict(hourly=h)]*len(l.LOKASI))):
            with self.assertRaises(ValueError): l.model()

    def test_belum_waktunya_tidak_mengambil(self):
        lama=dict(cuaca=dict(cek=l.NOW-60,sukses=l.NOW-60,isi={}))
        d=self.jalankan(lama,side_effect=AssertionError('tidak boleh dipanggil'))
        self.assertEqual(d['cuaca']['cek'],l.NOW-60)

if __name__=='__main__': unittest.main()
