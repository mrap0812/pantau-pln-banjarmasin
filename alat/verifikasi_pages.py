"""Pastikan salinan yang disajikan Pages sama dengan main, termasuk setelah push bersamaan."""
import hashlib
import json
import os
import subprocess
import time
from urllib.request import Request, urlopen


def git(*args):
    return subprocess.check_output(['git', *args])


def cek():
    git('fetch','--quiet','origin','main')
    sha = git('rev-parse','FETCH_HEAD').decode().strip()
    root = 'https://mrap0812.github.io/pantau-pln-banjarmasin/'
    def publik(path):
        with urlopen(Request(root+path+'?versi='+sha, headers={'Cache-Control':'no-cache'}), timeout=15) as r:
            return r.read()
    def lokal(path):
        return git('show',sha+':'+path)
    modul = git('ls-tree','-r','--name-only',sha,'assets/js').decode().splitlines()
    for path in ['data/sinkron.json','data/lingkungan.json','index.html','assets/style.css','sw.js',*modul]:
        if publik(path) != lokal(path):
            raise ValueError(path+' belum sesuai')
    for nama, sidik in json.loads(lokal('data/sinkron.json'))['hash'].items():
        path = 'data/'+nama+'.json'
        if hashlib.sha256(publik(path)).hexdigest() != sidik or hashlib.sha256(lokal(path)).hexdigest() != sidik:
            raise ValueError(path+' belum sesuai')
    print('Pages cocok dengan main', sha)


if __name__ == '__main__':
    for i in range(12):
        try:
            cek()
            break
        except Exception as exc:
            print('Menunggu Pages', i+1, exc, flush=True)
            if i == 2 and os.getenv('GH_TOKEN'):
                subprocess.run(['gh','api','--method','POST','repos/{owner}/{repo}/pages/builds'], check=False)
            if i == 11:
                raise
            time.sleep(25)
