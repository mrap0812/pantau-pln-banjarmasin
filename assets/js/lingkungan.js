import {D,$,esc,store,pada,siarkan} from './inti.js';
import {buka} from './navigasi.js';

// Prakiraan cuaca bersifat opsional: data baru diambil setelah pengguna menyalakannya.
const pilih=$('#titik'), tombol=$('#segar');
const waktu=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const tanggal=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',weekday:'short',day:'numeric',month:'short'});
const fmt=new Intl.NumberFormat('id-ID',{maximumFractionDigits:1});
const angka=(v,u='')=>Number.isFinite(v)?fmt.format(v)+u:'—';
const jam=t=>waktu.format(t*1000);
const hari=t=>tanggal.format(t*1000);
const nilai=(h,k,t)=>Array.isArray(h?.time)?h[k]?.[h.time.indexOf(t)]:undefined;
const uv=v=>!Number.isFinite(v)?'':v<3?'Rendah':v<6?'Sedang':v<8?'Tinggi':v<11?'Sangat tinggi':'Ekstrem';
const langit=v=>!Number.isFinite(v)?'Kondisi belum tersedia':v===0?'Cerah':v<3?'Cerah berawan':v===3?'Berawan':v<50?'Berkabut':v<60?'Gerimis':v>=95?'Badai petir':'Hujan';
let data={},salinan=false,sibuk=false,terakhir=0,aktif=false;
const detik=()=>Math.floor(Date.now()/1000);
const lama=(s,batas)=>!s?.sukses||s.cek!==s.sukses||detik()-s.sukses>batas||salinan;
function status(s,batas){
  if(!s?.sukses)return 'Belum ada data yang berhasil diambil.';
  return (lama(s,batas)?'<span class="lama">Pembaruan tertunda · </span>':'')+'Diambil '+jam(s.sukses)+' WITA';
}
function tampil(solo=false){
  if(solo!==true)siarkan('lingkungan');
  if($('#cuaca').hidden)return;
  const lokasi=pilih.value,c=data.cuaca?.isi?.[lokasi];
  const kini=Math.floor(detik()/3600)*3600,t=Number($('#jam-lapis').value)||kini;
  const C=(k,x=t)=>nilai(c,k,x);
  const suhu=C('temperature_2m'),rh=C('relative_humidity_2m'),u=C('uv_index'),p=C('precipitation_probability',t+3600);
  const kd=store.get('kel');
  const jadwal=kd?D.JALL.filter(e=>e.kelompok.includes(kd)).map(e=>{
    const awal=Date.parse(e.tanggal+'T00:00:00+08:00')/1000;
    return [awal+e.a*3600,awal+e.b*3600];
  }):[];
  const pln=x=>!kd?'Belum dipilih':jadwal.some(([mulai,akhir])=>mulai<x+3600&&akhir>x)?'Ada jadwal '+esc(kd):'—';
  $('#status-alam').textContent=(salinan?'Pembaruan tidak tersedia. Periksa waktu data di bawah. ':'')+'Estimasi model untuk '+jam(t)+' WITA.';
  const kartu=[['Terasa',angka(C('apparent_temperature'),' °C')],['Kelembapan',angka(rh,'%')],['Angin',angka(C('wind_speed_10m'),' km/j')],['Indeks UV',angka(u),uv(u)]];
  const enam=Array.from({length:6},(_,i)=>t+i*3600);
  const ramal=enam.map(x=>C('precipitation_probability',x+3600));
  const puncak=Math.max(...ramal), awal=enam[ramal.indexOf(puncak)];
  const sorot=ramal.every(Number.isFinite) ?
    (puncak===0?'Model memberi peluang hujan 0% pada enam jam berikutnya. Kondisi masih bisa berubah.':
      'Dalam enam jam sejak waktu pilihan, peluang hujan per jam tertinggi '+angka(puncak,'%')+' mulai '+jam(awal)+' WITA.'):'';
  $('#kini').innerHTML=`<div class="langit">Prakiraan · ${esc(lokasi||'Lokasi belum tersedia')} · ${jam(t)} WITA<strong>${angka(suhu,' °C')}</strong>${langit(C('weather_code'))}<p>Peluang hujan hingga ${jam(t+3600)} · ${angka(p,'%')}</p></div>
    ${sorot?`<p class="insight">${sorot}</p>`:''}
    <div class="kpi">${kartu.map(([label,v,ket])=>`<div>${label}<b>${v}</b>${ket||''}</div>`).join('')}</div>
    <p>Cuaca · ${status(data.cuaca,5400)}</p>
    <p class="muted">Tanda — berarti data atau jadwal tidak tercatat. ${kd?'Kolom PLN memakai jadwal kelompok '+esc(kd)+'.':'Pilih "Jadikan wilayah saya" di Cek wilayah untuk membandingkan cuaca dengan jadwal PLN.'}</p>`;
  // Probabilitas dan volume Open-Meteo merujuk satu jam sebelum cap waktu.
  $('#jam-alam').innerHTML=Array.from({length:24},(_,i)=>{
    const x=t+i*3600,r=C('precipitation_probability',x+3600);
    return `<tr><th scope="row">${jam(x)}</th><td>${angka(C('temperature_2m',x),' °C')}</td><td>${angka(r,'%')}<span class="hujan"><i style="width:${Number(r)||0}%"></i></span></td><td>${angka(C('precipitation',x+3600),' mm')}</td><td>${angka(C('uv_index',x))}</td><td>${angka(C('relative_humidity_2m',x),'%')}</td><td>${pln(x)}</td></tr>`;
  }).join('');
  $('#hari-alam').innerHTML=[0,1,2].map(i=>{
    const label=hari(t+i*86400),times=(c?.time||[]).filter(x=>x>=t&&hari(x)===label);
    const seri=(k,offset=0)=>times.map(x=>C(k,x+offset)).filter(Number.isFinite);
    const suhu=seri('temperature_2m'),hujan=seri('precipitation_probability',3600);
    const cukup=times.length&&suhu.length===times.length;
    return `<article><b>${label}${i?'':' · sisa hari'}</b><p>${cukup?angka(Math.min(...suhu))+' s.d. '+angka(Math.max(...suhu),' °C'):'—'}</p>Peluang hujan tertinggi per jam ${angka(Math.max(...hujan),'%')}<br>UV tertinggi ${angka(Math.max(...seri('uv_index')))}</article>`;
  }).join('');
}
async function muat(paksa=false){
  if(!aktif||sibuk||document.hidden||(!paksa&&Date.now()-terakhir<300000))return;
  sibuk=true;tombol.disabled=true;
  try{
    const r=await fetch('data/lingkungan.json',{cache:'no-cache',signal:globalThis.AbortSignal?.timeout?.(15000)});
    if(!r.ok)throw Error();
    const baru=await r.json();
    if(!baru.cuaca)throw Error();
    data=baru;salinan=r.headers.has('X-Pantau-Salinan')||!navigator.onLine;
    const nama=Object.keys(data.cuaca.isi||{});
    const lama=pilih.value||store.get('titik-cuaca');
    pilih.replaceChildren(...nama.map(n=>new Option(n,n)));
    if(nama.includes(lama))pilih.value=lama;
    terakhir=Date.now();
  }catch{salinan=true;terakhir=Date.now()-240000;}
  finally{sibuk=false;tombol.disabled=false;tampil();}
}
// Dipanggil saat lapisan cuaca dinyalakan atau rincian dibuka.
export function aktifkan(){if(aktif)return;aktif=true;muat(true);}
function tutupCuaca(){
  $('#cuaca').hidden=true;
  $('#lihat-cuaca').setAttribute('aria-expanded','false');
  $('#lihat-cuaca').textContent='Rincian cuaca';
  if(location.hash==='#cuaca')history.replaceState(null,'','#peta');
}
$('#lihat-cuaca').onclick=()=>$('#cuaca').hidden?buka('cuaca'):tutupCuaca();
$('#tutup-cuaca').onclick=()=>{tutupCuaca();$('#lihat-cuaca').focus();$('#map').scrollIntoView({block:'center'});};
pada('rincian-cuaca',()=>{aktifkan();tampil(true);});
$('#jam-lapis').addEventListener('change',()=>tampil(true));
pilih.onchange=()=>{store.set('titik-cuaca',pilih.value);tampil(true);};
tombol.onclick=()=>muat(true);
pada('kel',tampil);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)muat();});
addEventListener('online',()=>muat(true));
setInterval(()=>{if(!document.hidden&&!$('#peta').hidden)muat();},60000);
if(location.hash==='#cuaca')aktifkan();

export const lingkungan=()=>data;
export {jam,angka,nilai,lama,status,detik};
export function pilihTitik(nama){
  if(![...pilih.options].some(o=>o.value===nama))return;
  pilih.value=nama;pilih.onchange();
}
document.addEventListener('click',async ev=>{
  const el=ev.target.closest('[data-peta-cuaca],[data-prakiraan]');
  if(!el)return;
  ev.preventDefault();
  if(el.dataset.prakiraan){pilihTitik(el.dataset.prakiraan);await buka('cuaca');return;}
  tutupCuaca();
  const mod=await buka('peta');
  mod?.fokusAlam(el.dataset.petaCuaca||pilih.value);
},true);
