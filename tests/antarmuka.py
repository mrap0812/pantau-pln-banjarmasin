"""Uji browser pada checkout sementara CI. Perubahan data hanya di memori browser."""
import hashlib
import json
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect


class Handler(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass


def penanda_model(page):
    """Lima titik model; bila nilainya identik, peta cukup menampilkan satu penanda dan menyebutkannya."""
    page.wait_for_function("document.querySelectorAll('#map .pin-alam.model').length > 0")
    n = page.locator('#map .pin-alam.model').count()
    if n == 1:
        expect(page.locator('#ket-model')).to_contain_text('ditampilkan satu')
    else:
        assert n == 5, n


server = ThreadingHTTPServer(('127.0.0.1',0),Handler)
threading.Thread(target=server.serve_forever,daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}/'
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    for width in (360,1280):
        page = browser.new_page(viewport={'width':width,'height':850}, service_workers='block', timezone_id='America/New_York')
        page.set_default_timeout(12000)
        errors = []
        page.on('pageerror',lambda e:(print('Browser:',e),errors.append(str(e))))
        page.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
        page.route('https://**/*',lambda r:r.abort())
        import time
        env=json.loads(Path('data/lingkungan.json').read_text())
        # Waktu model tetap tersedia meski salinan sumber sudah kedaluwarsa.
        jam=int(time.time())//3600*3600
        for sumber,k in [('cuaca','temperature_2m'),('udara','us_aqi')]:
            env[sumber]['isi']={n:dict(time=[jam+i*3600 for i in range(26)],**{k:list(range(26))}) for n in env['titik']}
        env.setdefault('riwayat',{})['laporan']=[dict(jenis='flood',t=int(time.time())-600,lat=-3.31,lon=114.59,d=1)]
        page.route('**/data/lingkungan.json',lambda r:r.fulfill(json=env))
        def foto(tab):
            page.evaluate('document.fonts.ready.then(() => window.scrollTo(0,0))')
            page.screenshot(path=f'pratinjau/{tab}-{width}.png',animations='disabled')
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (tab,width)
        page.goto(base)
        expect(page.locator('#cakupan')).to_contain_text('sesi')
        foto('beranda')
        page.goto(base+'#cuaca')
        page.wait_for_selector('#jam-alam tr')
        expect(page.locator('#jam-alam tr')).to_have_count(24)
        expect(page.locator('#hari-alam article')).to_have_count(3)
        expect(page.locator('#kejadian section')).to_have_count(5)
        expect(page.locator('[data-ke="cuaca"]')).to_have_count(0)
        expect(page.locator('[data-ke="peta"]')).to_have_attribute('aria-current','page')
        expect(page.locator('#peta #cuaca')).to_be_visible()
        page.select_option('#jam-lapis',index=1)
        expect(page.locator('.langit strong')).to_have_text('1 °C')
        page.select_option('#jam-lapis',index=0)
        page.locator('.cuaca-peta').evaluate('e=>e.scrollIntoView()')
        page.screenshot(path=f'pratinjau/cuaca-{width}.png',animations='disabled')
        page.click('#tutup-cuaca')
        expect(page.locator('#cuaca')).to_be_hidden()
        page.click('#lihat-cuaca')
        if page.locator('#titik option').count()>1:
            page.select_option('#titik',label='Kayutangi')
            expect(page.locator('.langit')).to_contain_text('Kayutangi')
        page.goto(base+'#beranda')
        page.select_option('#f-periode','semua')
        page.fill('#q-cepat','Pondok Metro')
        page.press('#q-cepat','Enter')
        page.wait_for_selector('#hasil-cari .kartu')
        foto('cek')
        sesi = page.locator('#hasil-cari li').filter(has=page.locator('a[href$="2026-12-04-1700.webp"]'))
        expect(sesi).to_have_count(1)
        expect(sesi.locator('a[href*="/1386405/"]')).to_have_count(1)
        page.fill('#q','Kayu Tangi I')
        expect(sesi).to_have_count(1)
        for tab,sel in [('peta','.leaflet-container'),('statistik','#lorenz'),('lainnya','#daftar-berita li'),('lapor','#f-kel')]:
            page.goto(base+'#'+tab)
            page.wait_for_selector(sel)
            foto(tab)
            if tab == 'peta':
                assert page.locator('#map').bounding_box()['y'] < 130
                page.wait_for_selector('#jenis-lapis button',state='attached')
                penanda_model(page)
                page.select_option('#metrik-alam','')
                expect(page.locator('#map .model')).to_have_count(0)
                page.select_option('#metrik-alam','temperature_2m')
                wilayah=page.locator('#warna-kel')
                expect(wilayah).to_be_checked()
                expect(page.locator('#legend')).to_be_visible()
                expect(page.locator('.leaflet-control-layers-selector').first).to_be_checked()
                page.select_option('#mode-kel','hari')
                page.click('#ubah-hari')
                page.select_option('#peta-tgl','2026-12-04')
                page.click('#tutup-lapis')
                expect(page.locator('#rentang-live')).to_have_value('peta')
                expect(page.locator('#kabar-live')).to_contain_text('4 Des')
                expect(page.locator('#kabar-live')).not_to_contain_text('5 Des')
                foto('tanggal')
                page.select_option('#rentang-live','24')
                expect(page.locator('#mode-kel')).to_have_value('total')
                wilayah.uncheck()
                expect(page.locator('#legend')).to_be_hidden()
                page.select_option('#mode-kel','n')
                expect(wilayah).to_be_checked()
                expect(page.locator('#legend')).to_contain_text('kali')
                page.select_option('#jenis-live','flood')
                page.locator('[data-kabar]').first.click()
                expect(page.locator('.leaflet-popup-content')).to_contain_text('PetaBencana')
                page.fill('#peta-q','-3.31,114.59')
                page.press('#peta-q','Enter')
                expect(page.locator('.leaflet-popup-content')).to_have_count(1)
                expect(page.locator('.leaflet-popup-content')).to_contain_text('Tautan lokasi')
                page.select_option('#rentang-live','168')
                page.select_option('#jenis-live','pln')
                page.click('#putar-live')
                page.click('#putar-live')
                page.select_option('#dasar-live','nasa')
                expect(page.locator('#hari-bumi')).to_be_visible()
                expect(page.locator('#pilih-sensor')).to_have_value('VIIRS_NOAA21')
                page.select_option('#pilih-sensor','VIIRS_NOAA20')
                hari=page.input_value('#hari-bumi')
                page.click('[data-hari-bumi="-1"]')
                assert page.input_value('#hari-bumi') < hari
                page.select_option('#dasar-live','jalan')
                page.click('#ukur-live')
                expect(page.locator('#hasil-ukur')).to_contain_text('Ketuk')
                page.click('#ukur-live')
                page.click('#atur-peta')
                foto('lapisan')
                page.click('#luas')
                page.select_option('#metrik-alam','temperature_2m')
                penanda_model(page)
                page.select_option('#metrik-alam','us_aqi')
                page.select_option('#jam-lapis',index=1)
                page.click('[data-jenis="flood"]')
                expect(page.locator('[data-jenis="flood"]')).to_have_attribute('aria-pressed','false')
                page.click('[data-jenis="pos"]')
                if page.inner_text('[data-jenis="pos"]').split()[-1] not in ('0','—'):
                    page.wait_for_selector('.pin-alam.pos')
                page.click('[data-jenis="pos"]')
                page.click('#samakan-jam')
                expect(page.locator('#info-jam')).not_to_be_empty()
                page.uncheck('#lapis-pln')
                page.check('#lapis-pln')
                page.goto(base+'#cuaca')
                page.click('[data-peta-cuaca]')
                expect(page.locator('.leaflet-popup-content')).to_contain_text('Kayutangi')
                page.click('.leaflet-popup-content [data-prakiraan]')
                expect(page.locator('#titik')).to_have_value('Kayutangi')
            if tab == 'statistik':
                for mode in ['n','mal','pct','tot']:
                    page.click('#urut-bar [data-u="'+mode+'"]')
                    expect(page.locator('#baca-bar')).to_contain_text('Median')
                    if mode == 'n':
                        assert page.locator('#bars .n').first.evaluate('e => parseFloat(e.style.width)') == 100
            if tab == "lainnya":
                page.select_option('#jenis-berita','jadwal')
                expect(page.locator('#jumlah-berita')).to_contain_text('berita')
                page.select_option('#jenis-berita','')
                expect(page.locator('#portal a[href*="radarbanjarmasin"]')).to_have_count(1)
        page.click('#pratinjau')
        expect(page.locator('#periksa-surat')).to_contain_text('Cocokkan')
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
        page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
        expect(page.locator('#cakupan')).to_contain_text(f'{jumlah+1} sesi')
        assert page.input_value('#f-nama')=='Uji sinkron'
        assert 'Uji sinkron' in page.inner_text('#teks-lapor')
        status['hash']['jadwal']='0'*64
        page.click('#muat-ulang')
        expect(page.locator('#sumber-data')).to_contain_text('tertunda')
        assert f'{jumlah+1} sesi' in page.inner_text('#cakupan')
        assert not errors, errors
        print('Enam tab dan panel cuaca, filter, pembaruan dan penolakan versi campur lulus',width)
        page.close()
    browser.close()
server.shutdown()
