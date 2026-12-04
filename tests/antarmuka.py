"""Uji browser pada checkout sementara CI. Perubahan data hanya di memori browser."""
import hashlib
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright


class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


server = ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    for width in (360,1280):
        page = browser.new_page(viewport={'width':width,'height':850}, service_workers='block', timezone_id='America/New_York')
        page.set_default_timeout(12000)
        errors = []
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
        page.route('https://**/*',lambda r:r.abort())
        page.goto(base)
        page.wait_for_function("document.querySelector('#cakupan').textContent.includes('sesi')")
        page.select_option('#f-periode','semua')
        page.fill('#q-cepat','Sultan Adam')
        page.press('#q-cepat','Enter')
        page.wait_for_selector('#hasil-cari .kartu')
        for tab,sel in [('peta','.leaflet-container'),('statistik','#lorenz'),('lainnya','#daftar-berita li'),('lapor','#f-kel')]:
            page.goto(base+'#'+tab)
            page.wait_for_selector(sel)
        page.fill('#f-nama','Uji sinkron')
        page.select_option('#f-ulp','Lambung Mangkurat')
        assert 'Uji sinkron' in page.inner_text('#teks-lapor')
        jadwal = json.loads(Path('data/jadwal.json').read_text())
        status = json.loads(Path('data/sinkron.json').read_text())
        jumlah = sum((e.get('ulp') or 'Lambung Mangkurat')=='Lambung Mangkurat' and e['status']=='terverifikasi' for e in jadwal['jadwal'])
        assert f'{jumlah} sesi' in page.inner_text('#cakupan')
        jadwal['jadwal'].append(dict(next(e for e in jadwal['jadwal'] if 'A' in e['kelompok']),tanggal='2027-05-05',id='uji'))
        payload = json.dumps(jadwal)
        status['hash']['jadwal'] = hashlib.sha256(payload.encode()).hexdigest()
        page.route('**/data/sinkron.json',lambda r:r.fulfill(json=status))
        page.route('**/data/jadwal.json',lambda r:r.fulfill(body=payload,content_type='application/json'))
        page.click('#muat-ulang')
        page.wait_for_function(f"document.querySelector('#cakupan').textContent.includes('{jumlah+1} sesi')")
        assert page.input_value('#f-nama')=='Uji sinkron'
        assert 'Uji sinkron' in page.inner_text('#teks-lapor')
        status['hash']['jadwal']='0'*64
        page.click('#muat-ulang')
        page.wait_for_function("document.querySelector('#sumber-data').textContent.includes('tertunda')")
        assert f'{jumlah+1} sesi' in page.inner_text('#cakupan')
        assert not errors, errors
        print('Enam tab, filter, pembaruan dan penolakan versi campur lulus',width)
        page.close()
    browser.close()
server.shutdown()
