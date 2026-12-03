@echo off
rem Perbarui jadwal pemadaman dari berita Banjarmasin Post/Tribun, lalu terbitkan ke GitHub Pages.
rem Sejak 3 Des 2026 pekerjaan ini juga berjalan di GitHub Actions (jadwal.yml); dari laptop hanya cadangan dan boleh dimatikan.
cd /d "%~dp0"
git pull --rebase --autostash -q origin main || exit /b 1
python alat\jadwal_dari_berita.py || exit /b 1
python alat\validasi.py || exit /b 1
git add data\jadwal.json data\berita_diproses.json data\perlu_tinjau.json
git diff --cached --quiet || (git commit -q -m "data: jadwal dari berita" && git push -q origin main)
