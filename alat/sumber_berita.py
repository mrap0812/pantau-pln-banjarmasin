"""Daftar penerbit dan identitas URL yang dipakai pengumpul serta pengurai."""
import re
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from urllib.error import HTTPError
from urllib.request import HTTPRedirectHandler, build_opener, Request

TRIBUN = 'banjarmasin.tribunnews.com'
RADAR = 'radarbanjarmasin.jawapos.com'
LOKAL = {
    'jejakrekam.com': 'Jejak Rekam',
    'wartaniaga.com': 'Warta Niaga',
    'pojokbanua.com': 'Pojok Banua',
    'prudensi.com': 'Prudensi',
    'wartabanjar.com': 'Warta Banjar',
    'kalimantanpost.com': 'Kalimantan Post',
    'poroskalimantan.com': 'Poros Kalimantan',
}
PORTAL = {**LOKAL, TRIBUN: 'Banjarmasin Post', RADAR: 'Radar Banjarmasin',
          'kalsel.antaranews.com': 'ANTARA Kalsel', 'rri.co.id': 'RRI'}
HOST = set(PORTAL)
TOPIK = re.compile(r'pemadaman|listrik[ -]padam|padam[ -]bergilir|pemeliharaan[ -]jaringan', re.I)


def kanon(url):
    try:
        u = urlsplit(url.strip())
        if u.scheme not in ('https', 'http') or not u.hostname or u.username is not None or u.port:
            return ''
        query = [(k, v) for k, v in parse_qsl(u.query, keep_blank_values=True)
                 if not k.lower().startswith('utm_') and k.lower() not in ('fbclid', 'gclid', 'oc')]
        return urlunsplit((u.scheme, u.hostname, u.path or '/', urlencode(query), ''))
    except ValueError:
        return ''


def penerbit(url):
    u = urlsplit(kanon(url))
    return u.scheme == 'https' and u.hostname.removeprefix('www.') in HOST


class Alih(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        if not penerbit(newurl):
            raise ValueError('Pengalihan di luar daftar penerbit')
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def halaman(url, headers):
    return unduh(url, headers)[0]


def unduh(url, headers):
    if not penerbit(url):
        raise ValueError('Penerbit tidak terdaftar')
    try:
        with build_opener(Alih()).open(Request(url, headers=headers), timeout=12) as r:
            syarat = {}
            for asal, tujuan in [('ETag','If-None-Match'), ('Last-Modified','If-Modified-Since')]:
                nilai = r.headers.get(asal, '')
                if nilai and len(nilai) <= 512 and nilai.isascii() and nilai.isprintable():
                    syarat[tujuan] = nilai
            return r.read(3_000_000).decode('utf-8', 'replace'), syarat
    except HTTPError as exc:
        if exc.code == 304 and ('If-None-Match' in headers or 'If-Modified-Since' in headers):
            return None, {}
        raise


def lengkap(url):
    return url + ('&' if '?' in url else '?') + 'page=all' if urlsplit(url).hostname == TRIBUN else url
