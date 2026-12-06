import json, tempfile, unittest
from pathlib import Path
from unittest.mock import patch
from datetime import datetime,timezone
from alat import lingkungan as l

class Lingkungan(unittest.TestCase):
    def test_radius_waktu_dan_duplikat(self):
        def fitur(lon,t):
            return dict(geometry=dict(coordinates=[lon,-3.31]),properties=dict(
                disaster_type='flood',created_at=datetime.fromtimestamp(t,timezone.utc).isoformat()))
        f=fitur(114.59,l.NOW-60)
        rows=[f,f,fitur(115.9,l.NOW),fitur(114.59,l.NOW-86401)]
        with patch.object(l,'baca',return_value=json.dumps(dict(result=dict(features=rows)))):
            self.assertEqual(len(l.laporan()),1)

    def test_sumber_gagal(self):
        with tempfile.TemporaryDirectory() as tmp, patch.object(l,'DATA',Path(tmp)/'data.json'),patch.object(l,'baca',side_effect=TimeoutError),patch.object(l,'urlopen',side_effect=TimeoutError):
            l.DATA.write_text(json.dumps(dict(api=dict(sukses=1,isi=[]))))
            l.main()
            hasil=json.loads(l.DATA.read_text())
            self.assertEqual(hasil['api']['sukses'],1)
            self.assertGreater(hasil['api']['cek'],1)
            self.assertNotIn('sukses',hasil['laporan'])

    def test_titik_panas_utc(self):
        t=datetime.fromtimestamp(l.NOW-600,timezone.utc)
        row=f'-3.31,114.59,{t:%Y-%m-%d},{t:%H%M},n\n'
        with patch.object(l,'baca',return_value='latitude,longitude,acq_date,acq_time,confidence\n'+row*2):
            self.assertEqual(len(l.api()),1)

    def test_damkar_hanya_fasilitas_publik(self):
        import io
        rows=[dict(type='unit',name='Pos A',lat=-3.31,lng=114.59,details={'Telepon':'pribadi'}),
              dict(type='unit',name='Tanpa titik',lat=None,lng=None),
              dict(type='unit',name='Jauh',lat=-4.5,lng=114.59),
              dict(type='hydrant',lat=-3.31,lng=114.58)]
        with patch.object(l,'urlopen',return_value=io.BytesIO(json.dumps(rows).encode())):
            d=l.damkar()
        self.assertEqual((d['total'],len(d['pos']),len(d['hidran'])),(3,1,1))
        self.assertNotIn('pribadi',json.dumps(d))

    def test_arsip_bergulir(self):
        x=dict(jenis='fire',lat=-3.3,lon=114.59,t=l.NOW-600)
        lama=dict(x,t=l.NOW-604801)
        d=l.riwayat({'riwayat':{'laporan':[x,lama]}},{'laporan':{'isi':[x]}})
        self.assertEqual(d['laporan'],[x])
