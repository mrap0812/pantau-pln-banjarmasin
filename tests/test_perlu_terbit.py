import json, os, subprocess, sys, tempfile, unittest
from pathlib import Path

SKRIP = Path(__file__).resolve().parents[1] / "alat" / "perlu_terbit.py"


class PerluTerbit(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.mkdtemp()
        self.run_git("init", "-q")
        self.run_git("config", "user.email", "u@x"); self.run_git("config", "user.name", "u")
        os.makedirs(f"{self.d}/data")
        self.tulis("data/lingkungan.json", {"cuaca": {"cek": 1, "sukses": 1, "isi": [1, 2]}})
        self.tulis("data/sinkron.json", {"diperiksa": "a", "akses": {"x": {"gagal": 0}}, "selisih": []})
        self.run_git("add", "."); self.run_git("commit", "-qm", "awal")

    def run_git(self, *a):
        subprocess.run(["git", *a], cwd=self.d, check=True, capture_output=True)

    def tulis(self, p, isi):
        Path(self.d, p).write_text(json.dumps(isi))

    def putusan(self, detak="3600"):
        self.run_git("add", "data")
        return subprocess.run([sys.executable, SKRIP], cwd=self.d, env={**os.environ, "PANTAU_DETAK": detak}, capture_output=True).returncode

    def test_stempel_saja_dilewati(self):
        self.tulis("data/lingkungan.json", {"cuaca": {"cek": 2, "sukses": 2, "isi": [1, 2]}})
        self.tulis("data/sinkron.json", {"diperiksa": "b", "akses": {"x": {"gagal": 3}}, "selisih": []})
        self.assertEqual(self.putusan(), 1)

    def test_stempel_saja_tetap_berdetak(self):
        self.tulis("data/lingkungan.json", {"cuaca": {"cek": 2, "sukses": 2, "isi": [1, 2]}})
        self.assertEqual(self.putusan(detak="0"), 0)

    def test_isi_berubah_diterbitkan(self):
        self.tulis("data/lingkungan.json", {"cuaca": {"cek": 2, "sukses": 2, "isi": [1, 3]}})
        self.assertEqual(self.putusan(), 0)

    def test_selisih_baru_diterbitkan(self):
        self.tulis("data/sinkron.json", {"diperiksa": "b", "akses": {}, "selisih": [{"k": "B"}]})
        self.assertEqual(self.putusan(), 0)


if __name__ == "__main__":
    unittest.main()
