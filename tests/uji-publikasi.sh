#!/usr/bin/env bash
# Simulasikan penulis kedua yang mengubah berkas yang sama sebelum push pertama.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GITHUB_OUTPUT="$tmp/out" SAINGAN="$tmp/saingan" TANDA="$tmp/tanda"
git init -q --bare -b main "$tmp/remote"
git clone -q "$tmp/remote" "$tmp/penerbit"
cd "$tmp/penerbit"
git config user.name uji
git config user.email uji@example.org
mkdir alat data
for f in berita jadwal berita_diproses perlu_tinjau sinkron; do echo awal > "data/$f.json"; done
touch alat/{validasi,rekonsiliasi,jadwal_dari_berita}.py
cp "$root/alat/perlu_terbit.py" alat/
echo 'open("data/jadwal.json","a").write("otomatis\\n")' > alat/ambil_berita.py
git add .
git commit -qm awal
git push -q origin main
git clone -q "$tmp/remote" "$SAINGAN"
cat >.git/hooks/pre-push <<'HOOK'
#!/usr/bin/env bash
if [[ ! -f $TANDA ]]; then
  touch "$TANDA"
  unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_PREFIX GIT_COMMON_DIR
  cd "$SAINGAN"
  echo manual >> data/jadwal.json
  git -c user.name=uji -c user.email=uji@example.org commit -qam manual
  git push -q origin main
fi
HOOK
chmod +x .git/hooks/pre-push
bash "$root/alat/terbit.sh"
git fetch -q origin main
test -f "$TANDA"
git show FETCH_HEAD:data/jadwal.json | grep -q manual
git show FETCH_HEAD:data/jadwal.json | grep -q otomatis
grep -q '^versi=' "$GITHUB_OUTPUT"
