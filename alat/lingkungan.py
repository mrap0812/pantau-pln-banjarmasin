"""Snapshot publik per sumber. Waktu unduh dan waktu kejadian disimpan terpisah."""
import csv, io, json, math
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.request import Request, urlopen

DATA = Path(__file__).resolve().parents[1] / 'data/lingkungan.json'
LOKASI = [('Banjarmasin Tengah',-3.319,114.591),('Kayutangi',-3.293,114.589),
          ('Banjarmasin Selatan',-3.356,114.598),('Banjarmasin Timur',-3.326,114.625),
          ('Banjarmasin Barat',-3.320,114.565)]
CUACA = 'temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,uv_index,wind_speed_10m,weather_code'
UDARA = 'us_aqi,pm2_5,pm10,carbon_monoxide'
NOW = int(datetime.now(timezone.utc).timestamp())

def baca(url):
    with urlopen(Request(url,headers={'User-Agent':'PantauBanjarmasin/1.0'}),timeout=18) as r:
        raw=r.read(12000001)
        if len(raw)>12000000: raise ValueError('Respons terlalu besar')
        return raw.decode('utf-8-sig')

def model(host,jenis,kolom):
    lat,lon=[','.join(str(p[i]) for p in LOKASI) for i in (1,2)]
    rows=json.loads(baca(f'https://{host}/v1/{jenis}?latitude={lat}&longitude={lon}&hourly={kolom}&timeformat=unixtime&forecast_days=4'))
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

def dekat(lat,lon):
    y,x=LOKASI[0][1:]
    d=111.195*math.hypot(lat-y,(lon-x)*math.cos(math.radians(y)))
    return round(d,1) if d<=50 else None

def laporan():
    obj=json.loads(baca('https://data.petabencana.id/reports?geoformat=geojson&timeperiod=86400'))
    data=obj.get('result',obj)
    if 'objects' in data: data=data['objects']['output']
    hasil={}
    for f in data['features']:
        p=f['properties']; jenis=p.get('disaster_type')
        if jenis not in ('flood','fire','haze'): continue
        lon,lat=f['geometry']['coordinates'][:2]; d=dekat(lat,lon)
        if d is None: continue
        t=int(datetime.fromisoformat(p['created_at'].replace('Z','+00:00')).timestamp())
        if NOW-86400<t<=NOW:
            hasil[p.get('pkey') or (jenis,t,lat,lon)]=dict(jenis=jenis,t=t,d=d,lat=round(lat,3),lon=round(lon,3))
    return sorted(hasil.values(),key=lambda x:-x['t'])

def api(sensor='viirs-snpp/csv/SUOMI_VIIRS_C2'):
    root='https://firms.modaps.eosdis.nasa.gov/data/active_fire/'+sensor+'_'
    rows=csv.DictReader(io.StringIO(baca(root+'SouthEast_Asia_24h.csv')))
    if not {'latitude','longitude','acq_date','acq_time','confidence'}<=set(rows.fieldnames or []): raise ValueError('Format FIRMS')
    hasil={}
    terbaru=0
    for r in rows:
        lat,lon=float(r['latitude']),float(r['longitude']); d=dekat(lat,lon)
        t=int(datetime.strptime(r['acq_date']+r['acq_time'].zfill(4),'%Y-%m-%d%H%M').replace(tzinfo=timezone.utc).timestamp())
        terbaru=max(terbaru,t)
        if d is not None and NOW-86400<t<=NOW:
            hasil[t,lat,lon]=dict(jenis='hotspot',t=t,d=d,lat=lat,lon=lon,keyakinan=r['confidence'])
    print(sensor,'pengamatan regional terakhir',datetime.fromtimestamp(terbaru,timezone.utc))
    if terbaru < NOW-86400: raise ValueError('Berkas satelit kosong atau kedaluwarsa')
    return sorted(hasil.values(),key=lambda x:-x['t'])

def damkar():
    url='https://e-damkar.banjarmasinkota.go.id/api/map-data'
    headers={'User-Agent':'PantauBanjarmasin/1.0 (+https://mrap0812.github.io/pantau-pln-banjarmasin/)',
             'Accept':'text/html,application/json,*/*'}
    with urlopen(Request(url,headers=headers),timeout=18) as r:
        rows=json.loads(r.read(5000000))
    if not isinstance(rows,list) or not rows: raise ValueError('Data e-Damkar tidak tersedia')
    pos,hidran={},{}
    total=sum(r.get("type")=="unit" for r in rows)
    for row in rows:
        try: lat,lon=float(row['lat']),float(row['lng'])
        except (TypeError,KeyError,ValueError): continue
        d=dekat(lat,lon)
        if d is None: continue
        if row['type']=='unit':
            nama=str(row.get('name') or 'Posko terdaftar')[:90]
            pos[nama.casefold(),lat,lon]=dict(nama=nama,lat=lat,lon=lon)
            continue
        if row['type']=='hydrant':
            hidran[lat,lon]=dict(nama='Hidran',lat=lat,lon=lon)
    if not pos: raise ValueError('Format posko berubah')
    print('e-Damkar',len(pos),'posko,',len(hidran),'hidran')
    return dict(pos=list(pos.values()),hidran=list(hidran.values()),total=total)

def riwayat(old,hasil):
    # Simpan pengamatan, bukan status aktif. Pisahkan sumber yang berbeda.
    unik={}
    for k in ('laporan','api','noaa20','noaa21','modis'):
        for x in old.get('riwayat',{}).get(k,[])+old.get(k,{}).get('isi',[])+hasil.get(k,{}).get('isi',[]):
            if NOW-604800<x['t']<=NOW:
                unik.setdefault(k,{})[(x['jenis'],x['t'],x['lat'],x['lon'])]=x
    return {k:sorted(v.values(),key=lambda x:-x['t']) for k,v in unik.items()}

def main():
    old=json.loads(DATA.read_text()) if DATA.exists() else {}
    jobs=[('damkar',21600,damkar),('cuaca',1800,lambda:model('api.open-meteo.com','forecast',CUACA)),
          ('udara',3600,lambda:model('air-quality-api.open-meteo.com','air-quality',UDARA)),
          ('laporan',600,laporan),('api',1800,api),
          ('noaa20',1800,lambda:api('viirs-noaa20/csv/J1_VIIRS_C2')),
          ('noaa21',1800,lambda:api('viirs-noaa21/csv/J2_VIIRS_C2')),
          ('modis',1800,lambda:api('modis/csv/MODIS_C6_1'))]
    def ambil(job):
        k,ttl,fn=job
        prev=old.get(k,{})
        if NOW-prev.get('cek',0)<(min(ttl,900) if prev.get('cek')!=prev.get('sukses') else ttl): return k,prev
        try:
            isi=fn(); print(k,'OK',len(isi))
            return k,dict(cek=NOW,sukses=NOW,**(isi if k=='damkar' else {'isi':isi}))
        except Exception as e:
            print('::warning::',k,type(e).__name__,str(e)[:120])
            return k,dict(prev,cek=NOW)
    with ThreadPoolExecutor(4) as pool: hasil=dict(pool.map(ambil,jobs))
    hasil["riwayat"]=riwayat(old,hasil)
    hasil["titik"]={nama:[lat,lon] for nama,lat,lon in LOKASI}
    DATA.write_text(json.dumps(hasil,allow_nan=False,separators=(',',':'))+'\n')

if __name__=='__main__': main()
