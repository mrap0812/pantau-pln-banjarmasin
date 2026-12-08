"""Prakiraan cuaca Open-Meteo untuk lima kecamatan. Waktu unduh disimpan terpisah dari isi model."""
import json, math
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

DATA = Path(__file__).resolve().parents[1] / 'data/lingkungan.json'
# Titik acuan model per kecamatan, bukan batas wilayah.
LOKASI = [('Banjarmasin Tengah',-3.319,114.591),('Banjarmasin Utara',-3.293,114.589),
          ('Banjarmasin Selatan',-3.356,114.598),('Banjarmasin Timur',-3.326,114.625),
          ('Banjarmasin Barat',-3.320,114.565)]
CUACA = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,uv_index,wind_speed_10m,weather_code'
TTL = 1800
NOW = int(datetime.now(timezone.utc).timestamp())

def baca(url):
    with urlopen(Request(url,headers={'User-Agent':'PantauBanjarmasin/1.0'}),timeout=18) as r:
        raw=r.read(12000001)
        if len(raw)>12000000: raise ValueError('Respons terlalu besar')
        return raw.decode('utf-8-sig')

def model(kolom=CUACA):
    lat,lon=[','.join(str(p[i]) for p in LOKASI) for i in (1,2)]
    rows=json.loads(baca(f'https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&hourly={kolom}&timeformat=unixtime&forecast_days=4'))
    if isinstance(rows,dict): rows=[rows]
    if len(rows)!=len(LOKASI): raise ValueError('Lokasi tidak lengkap')
    out={}
    for (nama,*_),r in zip(LOKASI,rows):
        h=r['hourly']
        if not any(NOW-3600<t<=NOW for t in h['time']): raise ValueError('Model kedaluwarsa')
        for k in kolom.split(','):
            if len(h[k])!=len(h['time']) or any(x is not None and not math.isfinite(x) for x in h[k]): raise ValueError(k)
        out[nama]=h
    return out

def main():
    try: old=json.loads(DATA.read_text())
    except (OSError,ValueError): old={}
    prev=old.get('cuaca',{})
    jeda=min(TTL,900) if prev.get('cek')!=prev.get('sukses') else TTL
    cuaca=prev
    if NOW-prev.get('cek',0)>=jeda:
        try:
            isi=model(); print('cuaca OK',len(isi))
            cuaca=dict(cek=NOW,sukses=NOW,isi=isi)
        except Exception as e:
            print('::warning:: cuaca',type(e).__name__,str(e)[:120])
            cuaca=dict(prev,cek=NOW)
    hasil=dict(cuaca=cuaca,titik={nama:[lat,lon] for nama,lat,lon in LOKASI})
    DATA.write_text(json.dumps(hasil,allow_nan=False,separators=(',',':'))+'\n')

if __name__=='__main__': main()
