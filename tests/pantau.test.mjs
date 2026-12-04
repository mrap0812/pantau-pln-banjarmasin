import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {sekarang} from '../assets/js/inti.js';

test('pergantian tanggal mengikuti WITA', () => {
  assert.deepEqual(sekarang(Date.parse('2026-12-31T16:00Z')), {iso:'2027-01-01', jam:0});
  assert.equal(sekarang(Date.parse('2026-12-31T15:59Z')).iso, '2026-12-31');
});

const scope = 'https://example.org/pantau/';
function worker(fetch) {
  const entries = new Map();
  const key = k => k.url || k;
  const cache = {match:async k => entries.get(key(k))?.clone(), put:async (k,r) => entries.set(key(k),r)};
  const self = {registration:{scope},addEventListener(){}};
  const src = readFileSync(new URL('../sw.js',import.meta.url),'utf8');
  return vm.runInNewContext(src+'\nambil',{self,fetch,caches:{open:async()=>cache},URL,Response,AbortSignal});
}
test('respons rusak dan HTTP 503 tidak menimpa jadwal terakhir', async () => {
  const replies = [Response.json({jadwal:[]}),new Response('<html>'),new Response('',{status:503})];
  const get = worker(async()=>replies.shift());
  const req = new Request(scope+'data/jadwal.json');
  assert.equal((await get(req)).headers.has('X-Pantau-Salinan'),false);
  for (let i=0;i<2;i++) {
    const r = await get(req);
    assert.equal(r.headers.get('X-Pantau-Salinan'),'1');
    assert.deepEqual(await r.json(),{jadwal:[]});
  }
});
test('tautan wilayah baru bisa dibuka offline', async () => {
  let online = true;
  const get = worker(async()=>{if (!online) throw Error(); return new Response('beranda')});
  await get({url:scope,mode:'navigate'});
  online = false;
  assert.equal(await (await get({url:scope+'?kel=A',mode:'navigate'})).text(),'beranda');
});
