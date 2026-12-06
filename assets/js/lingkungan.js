import {D,$,esc,store,pada,siarkan} from './inti.js';

import {buka} from './navigasi.js';
const pilih=$('#titik'), tombol=$('#segar');
const waktu=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const tanggal=new Intl.DateTimeFormat('id-ID',{timeZone:'Asia/Makassar',weekday:'short',day:'numeric',month:'short'});
const fmt=new Intl.NumberFormat('id-ID',{maximumFractionDigits:1});
const angka=(v,u='')=>Number.isFinite(v)?fmt.format(v)+u:'—';
const jam=t=>waktu.format(t*1000);
const hari=t=>tanggal.format(t*1000);
const nilai=(h,k,t)=>Array.isArray(h?.time)?h[k]?.[h.time.indexOf(t)]:undefined;
const uv=v=>!Number.isFinite(v)?'':v<3?'Rendah':v<6?'Sedang':v<8?'Tinggi':v<11?'Sangat tinggi':'Ekstrem';
const aqi=v=>!Number.isFinite(v)?'':v<=50?'Baik':v<=100?'Sedang':v<=150?'Tidak sehat bagi kelompok sensitif':v<=200?'Tidak sehat':v<=300?'Sangat tidak sehat':'Berbahaya';
const langit=v=>!Number.isFinite(v)?'Kondisi belum tersedia':v===0?'Cerah':v<3?'Cerah berawan':v===3?'Berawan':v<50?'Berkabut':v<60?'Gerimis':v>=95?'Badai petir':'Hujan';
const jenis={hidran:'Hidran',pos:'Posko',flood:'Banjir',fire:'Kebakaran',haze:'Asap',hotspot:'Titik panas'};
let data={},salinan=false,sibuk=false,terakhir=0;
const detik=()=>Math.floor(Date.now()/1000);
const lama=(s,batas)=>!s?.sukses||s.cek!==s.sukses||detik()-s.sukses>batas||salinan;
function status(s,batas){
  if(!s?.sukses)return 'Belum ada data yang berhasil diambil.';
  return (lama(s,batas)?'<span class="lama">Pembaruan tertunda · </span>':'')+'Diambil '+jam(s.sukses)+' WITA';
}
function kejadian(k,judul,batas){
  const s=data[k], now=detik(), daftar=(s?.isi||[]).filter(x=>Number.isFinite(x.lat)&&Number.isFinite(x.lon)&&Number.isFinite(x.t)&&x.t>now-86400&&x.t<=now);
  const isi=daftar.map(x=>{
    const key=new Map([['l','rendah'],['n','nominal'],['h','tinggi']]).get(x.keyakinan);
    return `<li><b>${esc(jenis[x.jenis])}</b> · ${jam(x.t)} · ${angka(x.d,' km')}${key?' · keyakinan '+key:''} · <a href="https://www.openstreetmap.org/?mlat=${Number(x.lat)}&amp;mlon=${Number(x.lon)}#map=13/${Number(x.lat)}/${Number(x.lon)}">Peta luar</a> · <a href="#peta" data-insiden="${esc([k,x.t,x.lat,x.lon].join('|'))}">Tampilkan di peta terpadu</a></li>`;
  });
  return `<section><h3>${judul}</h3><p>${status(s,batas)}</p>`+
    (isi.length?`<p>${isi.length} catatan dalam jendela 24 jam</p><ul>${isi.slice(0,5).join('')}</ul>`+
      (isi.length>5?`<details><summary>Lihat ${isi.length-5} lainnya</summary><ul>${isi.slice(5).join('')}</ul></details>`:''):
      s?.sukses?'<p>Tidak ada entri dalam rentang ini pada salinan terakhir.</p>':'')+'</section>';
}
function tampil(solo=false){
  if(solo!==true)siarkan('lingkungan');
  const lokasi=pilih.value,c=data.cuaca?.isi?.[lokasi],a=data.udara?.isi?.[lokasi];
  const kini=Math.floor(detik()/3600)*3600,t=Number($('#jam-lapis').value)||kini;
  const C=(k,x=t)=>nilai(c,k,x), A=(k,x=t)=>nilai(a,k,x);
  const suhu=C('temperature_2m'),rh=C('relative_humidity_2m'),u=C('uv_index'),q=A('us_aqi'),p=C('precipitation_probability',t+3600);
  const kd=store.get('kel');
  const jadwal=kd?D.JALL.filter(e=>e.kelompok.includes(kd)).map(e=>{
    const awal=Date.parse(e.tanggal+'T00:00:00+08:00')/1000;
    return [awal+e.a*3600,awal+e.b*3600];
  }):[];
  const pln=x=>!kd?'Belum dipilih':jadwal.some(([mulai,akhir])=>mulai<x+3600&&akhir>x)?'Ada jadwal '+esc(kd):'—';
  $('#sekilas').textContent=lokasi?`${lokasi} · ${angka(C('temperature_2m',kini),' °C')} · hujan 1 jam ke depan ${angka(C('precipitation_probability',kini+3600),'%')} · UV ${angka(C('uv_index',kini))} · US AQI ${angka(A('us_aqi',kini))}${lama(data.cuaca,5400)||lama(data.udara,9000)?' · cek usia data':''}`:'Buka prakiraan dan pantauan kejadian';
  if($('#cuaca').hidden)return;
  $('#status-alam').textContent=(salinan?'Pembaruan tidak tersedia. Periksa waktu data di bawah. ':'')+'Estimasi model untuk '+jam(t)+' WITA. Pembaruan bergantung pada sumber dan antrean publikasi.';
  const kartu=[['Terasa',angka(C('apparent_temperature'),' °C')],['Kelembapan',angka(rh,'%')],['Angin',angka(C('wind_speed_10m'),' km/j')],['Indeks UV',angka(u),uv(u)],['US AQI',angka(q),aqi(q)],['PM2.5',angka(A('pm2_5'),' µg/m³')],['PM10',angka(A('pm10'),' µg/m³')],['Karbon monoksida',angka(A('carbon_monoxide'),' µg/m³')]];
  const enam=Array.from({length:6},(_,i)=>t+i*3600);
  const ramal=enam.map(x=>C('precipitation_probability',x+3600));
  const puncak=Math.max(...ramal), awal=enam[ramal.indexOf(puncak)];
  const sorot=ramal.every(Number.isFinite) ?
    (puncak===0?'Model memberi peluang hujan 0% pada enam jam berikutnya. Kondisi masih bisa berubah.':
      'Dalam enam jam sejak waktu pilihan, peluang hujan per jam tertinggi '+angka(puncak,'%')+' mulai '+jam(awal)+' WITA.'):'';
  $('#kini').innerHTML=`<div class="langit">Prakiraan · ${esc(lokasi||'Lokasi belum tersedia')} · ${jam(t)} WITA<strong>${angka(suhu,' °C')}</strong>${langit(C('weather_code'))}<p>Peluang hujan hingga ${jam(t+3600)} · ${angka(p,'%')}</p></div>
    ${sorot?`<p class="insight">${sorot}</p>`:''}
    <div class="kpi">${kartu.map(([label,v,ket])=>`<div>${label}<b>${v}</b>${ket||''}</div>`).join('')}</div>
    <p>Cuaca · ${status(data.cuaca,5400)}<br>Udara · ${status(data.udara,9000)}</p>
    <p class="muted">Tanda — berarti data atau jadwal tidak tercatat. ${kd?'Kelompok PLN '+esc(kd)+' memakai seluruh jadwal tersimpan.':'Pilih “Jadikan wilayah saya” di Cek wilayah untuk membandingkan cuaca dengan jadwal PLN.'} <a href="#cek">Cek wilayah</a></p>`;
  // Probabilitas dan volume Open-Meteo merujuk satu jam sebelum cap waktu.
  $('#jam-alam').innerHTML=Array.from({length:24},(_,i)=>{
    const x=t+i*3600,r=C('precipitation_probability',x+3600);
    return `<tr><th scope="row">${jam(x)}</th><td>${angka(C('temperature_2m',x),' °C')}</td><td>${angka(r,'%')}<span class="hujan"><i style="width:${Number(r)||0}%"></i></span></td><td>${angka(C('precipitation',x+3600),' mm')}</td><td>${angka(C('uv_index',x))}</td><td>${angka(C('relative_humidity_2m',x),'%')}</td><td>${angka(A('us_aqi',x))}</td><td>${pln(x)}</td></tr>`;
  }).join('');
  $('#hari-alam').innerHTML=[0,1,2].map(i=>{
    const label=hari(t+i*86400),times=(c?.time||[]).filter(x=>x>=t&&hari(x)===label);
    const seri=(k,offset=0)=>times.map(x=>C(k,x+offset)).filter(Number.isFinite);
    const suhu=seri('temperature_2m'),hujan=seri('precipitation_probability',3600);
    const cukup=times.length&&suhu.length===times.length;
    return `<article><b>${label}${i?'':' · sisa hari'}</b><p>${cukup?angka(Math.min(...suhu))+'–'+angka(Math.max(...suhu),' °C'):'—'}</p>Peluang hujan tertinggi per jam ${angka(Math.max(...hujan),'%')}<br>UV tertinggi ${angka(Math.max(...seri('uv_index')))}</article>`;
  }).join('');
  $('#fasilitas-kota').textContent=data.damkar?.sukses ? data.damkar.pos.length+' posko dan '+data.damkar.hidran.length+' hidran terpetakan · buka peta' : 'Lihat fasilitas e-Damkar di peta';
  const buka=[...document.querySelectorAll('#kejadian section')].map(el=>el.querySelector('details')?.open);
  $('#kejadian').innerHTML=kejadian('laporan','Laporan warga · PetaBencana',1800)+
    [['api','Suomi NPP'],['noaa20','NOAA-20'],['noaa21','NOAA-21'],['modis','MODIS']].map(([k,n])=>
      kejadian(k,'Anomali panas · NASA FIRMS '+n,5400)).join('');
  document.querySelectorAll('#kejadian section').forEach((el,i)=>{if(buka[i]&&el.querySelector('details'))el.querySelector('details').open=true;});
}
async function muat(paksa=false){
  if(sibuk||document.hidden||(!paksa&&Date.now()-terakhir<300000))return;
  sibuk=true;tombol.disabled=true;
  try{
    const r=await fetch('data/lingkungan.json',{cache:'no-cache',signal:globalThis.AbortSignal?.timeout?.(15000)});
    if(!r.ok)throw Error();
    const baru=await r.json();
    if(!baru.cuaca||!baru.udara)throw Error();
    data=baru;salinan=r.headers.has('X-Pantau-Salinan')||!navigator.onLine;
    const nama=[...new Set([...Object.keys(data.cuaca.isi||{}),...Object.keys(data.udara.isi||{})])];
    const lama=pilih.value||store.get('titik-cuaca');
    pilih.replaceChildren(...nama.map(n=>new Option(n,n)));
    if(nama.includes(lama))pilih.value=lama;
    terakhir=Date.now();
  }catch{salinan=true;terakhir=Date.now()-240000;}
  finally{sibuk=false;tombol.disabled=false;tampil();}
}
function tutupCuaca(){
  $('#cuaca').hidden=true;
  $('#lihat-cuaca').setAttribute('aria-expanded','false');
  $('#lihat-cuaca').textContent='Rincian cuaca';
  if(location.hash==='#cuaca')history.replaceState(null,'','#peta');
}
$('#lihat-cuaca').onclick=()=>$('#cuaca').hidden?buka('cuaca'):tutupCuaca();
$('#tutup-cuaca').onclick=()=>{tutupCuaca();$('#lihat-cuaca').focus();$('#map').scrollIntoView({block:'center'});};
pada('rincian-cuaca',()=>tampil(true));
$('#jam-lapis').addEventListener('change',()=>tampil(true));
pilih.onchange=()=>{store.set('titik-cuaca',pilih.value);tampil(true);};
tombol.onclick=()=>muat(true);
pada('kel',tampil);pada('render',tampil);
pada('tab',tab=>{if(['cuaca','beranda','peta'].includes(tab))muat();});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){tampil();muat();}});
addEventListener('online',()=>muat(true));
setInterval(()=>{if(!document.hidden&&(!$('#beranda').hidden||!$('#peta').hidden)){tampil();muat();}},60000);
muat();

// Satu salinan dan pilihan lokasi untuk beranda, peta, dan rincian cuaca.
export const lingkungan=()=>data;
export {jam,angka,nilai,lama,status,detik,jenis};
export function pilihTitik(nama){
  if(![...pilih.options].some(o=>o.value===nama))return;
  pilih.value=nama;pilih.onchange();
}
document.addEventListener('click',async ev=>{
  const el=ev.target.closest('[data-peta-cuaca],[data-insiden],[data-prakiraan],[data-cuaca-kel],[data-fasilitas]');
  if(!el)return;
  ev.preventDefault();
  if(el.dataset.cuacaKel){
    const pos=D.KALL.find(g=>g.kode===el.dataset.cuacaKel)?.titik;
    if(pos){
      const jarak=([lat,lon])=>Math.hypot(lat-pos[1],lon-pos[0]);
      const n=Object.entries(data.titik||{}).sort((a,b)=>jarak(a[1])-jarak(b[1]))[0]?.[0];
      if(n)pilihTitik(n);
    }
    await buka('cuaca');return;
  }
  if(el.dataset.prakiraan){pilihTitik(el.dataset.prakiraan);await buka('cuaca');return;}
  tutupCuaca();
  const mod=await buka('peta');
  if(el.hasAttribute('data-fasilitas')){mod?.lihatFasilitas();return;}
  mod?.fokusAlam(el.dataset.insiden||el.dataset.petaCuaca||pilih.value);
},true);
