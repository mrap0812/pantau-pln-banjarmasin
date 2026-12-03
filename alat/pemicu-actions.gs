/**
 * Pemicu cadangan untuk GitHub Actions (opsional).
 * Jadwal GitHub Actions ("schedule") sering tertunda berjam-jam pada repo kecil. Skrip ini, dijalankan di
 * Google Apps Script, memanggil workflow "Perbarui jadwal dari berita" tiap 30 menit lewat API resmi GitHub.
 *
 * Pasang:
 * 1. Buat fine-grained token di GitHub: Settings > Developer settings > Personal access tokens > Fine-grained.
 *    Repository access: hanya pantau-pln-banjarmasin. Permissions: Actions = Read and write. Selain itu biarkan kosong.
 * 2. Di Apps Script: Project Settings > Script properties > tambah GITHUB_TOKEN = token tadi.
 * 3. Jalankan fungsi pasang() sekali (izinkan aksesnya). Selesai. Untuk berhenti, jalankan copot().
 */
const REPO = 'mrap0812/pantau-pln-banjarmasin';
const WORKFLOW = ['jadwal.yml', 'berita.yml'];

function picu() {
  const token = PropertiesService.getScriptProperties().getProperty('GITHUB_TOKEN');
  if (!token) throw new Error('Script property GITHUB_TOKEN belum diisi.');
  WORKFLOW.forEach(w => {
    const r = UrlFetchApp.fetch(`https://api.github.com/repos/${REPO}/actions/workflows/${w}/dispatches`, {
      method: 'post', contentType: 'application/json', payload: JSON.stringify({ref: 'main'}), muteHttpExceptions: true,
      headers: {Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28'}
    });
    if (r.getResponseCode() !== 204) console.error(w, r.getResponseCode(), r.getContentText().slice(0, 300));
  });
}

function pasang() {
  copot();
  ScriptApp.newTrigger('picu').timeBased().everyMinutes(30).create();
  picu();
}

function copot() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'picu').forEach(t => ScriptApp.deleteTrigger(t));
}
