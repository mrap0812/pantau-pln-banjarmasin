#!/usr/bin/env bash
# Khusus checkout sementara Actions. Selalu bangun ulang dari main terbaru setelah benturan.
set -euo pipefail
mode=${1:-jadwal}
asal=$PWD
git config user.name pantau-bot
git config user.email pantau-bot@users.noreply.github.com
for n in 1 2 3 4; do
  cd "$asal"
  git fetch --no-tags origin main
  kerja=$(mktemp -d)
  git worktree add --detach "$kerja" FETCH_HEAD
  cd "$kerja"
  if [[ $mode == arsip ]]; then
    python alat/arsipkan.py
    git add data/arsip.json data/bukti
  else
    if [[ -f alat/lingkungan.py ]] && python alat/lingkungan.py; then git add data/lingkungan.json; fi
    python alat/ambil_berita.py
    python alat/jadwal_dari_berita.py
    python alat/rekonsiliasi.py --siklus
    git add data/{berita,jadwal,berita_diproses,perlu_tinjau,sinkron}.json
  fi
  python alat/validasi.py
  if ! git diff --cached --quiet && python alat/perlu_terbit.py; then
    git commit -m "data: sinkronisasi $mode"
    if ! git push origin HEAD:main; then
      echo "::warning::Publikasi gagal pada percobaan $n. Membaca ulang main."
      sleep $((n*3))
      continue
    fi
  fi
  echo "versi=$(git rev-parse HEAD)" >> "$GITHUB_OUTPUT"
  exit 0
done
echo "::error::Empat percobaan publikasi gagal. Data produksi tidak ditimpa."
exit 1
