import {D,$,esc,amanUrl,pada} from './inti.js';
import {lingkungan,jam,detik,jenis} from './lingkungan.js';

const ikon={pln:'⚡',fire:'K',haze:'A',hotspot:'◆',flood:'B'};
const asal={laporan:'PetaBencana',api:'Suomi NPP',noaa20:'NOAA-20',noaa21:'NOAA-21',modis:'MODIS'};
let map,layer,pins=new Map(),items=[],pilihan='',timer,tertunda=new URL(location.href).searchParams.get('kejadian');
let tanggal='', jamPeta=null, sebelumnya='24';
export function waktuWilayah(hari,jam){
  const pilih=$('#rentang-live');
  if(hari===tanggal && jam===jamPeta)return;
  berhenti();
  if(!tanggal)sebelumnya=pilih.value;
  tanggal=hari;jamPeta=jam;
  pilih.querySelector('[value="peta"]').hidden=!hari;
  pilih.value=hari?'peta':sebelumnya;
  $('#waktu-live').value=100;
  gambar();
}
function lepasTanggal(){
  if(!tanggal)return;
  const pilihan=$('#rentang-live').value;
  $('#peta [data-m="total"]').click();
  if(pilihan!=='peta')$('#rentang-live').value=pilihan;
}
const rentang=()=>$('#rentang-live').value;
const taut=(url,label)=>`<a href="${esc(amanUrl(url))}" target="_blank" rel="noopener noreferrer">${label}</a>`;
function koleksi(){
  const d=lingkungan(),rows=[];
  for(const [k,n] of Object.entries(asal)){
    for(const x of d.riwayat?.[k]||d[k]?.isi||[]){
      const id=[k,x.t,x.lat,x.lon].join('|'),lap=k==='laporan';
      rows.push({id,t:x.t,pos:[x.lat,x.lon],jenis:x.jenis,judul:jenis[x.jenis]+' · '+String(x.d).replace('.',',')+' km dari pusat',asal:n,
        ket:lap?'Laporan warga, kondisi terkini belum dikonfirmasi.':'Anomali panas satelit, belum tentu kebakaran.',
        bukti:taut(lap?'https://petabencana.id/':'https://firms.modaps.eosdis.nasa.gov/map/#d:24hrs;@'+x.lon+','+x.lat+',12z','Peta sumber')});
    }
  }
  for(const e of D.J)for(const kode of e.kelompok){
    const g=D.K.find(x=>x.kode===kode);if(!g?.titik)continue;
    const awal=Date.parse(e.tanggal+'T00:00:00+08:00')/1000;
    rows.push({id:e.id+'-'+kode,t:awal+3600*e.a,akhir:awal+3600*e.b,pos:[g.titik[1],g.titik[0]],jenis:'pln',
      judul:kode+' · '+g.nama,asal:'Jadwal PLN · '+e.ulp,ket:'Estimasi '+e.mulai.replace(':','.')+'-'+e.selesai.replace(':','.')+' WITA',
      bukti:[e.poster&&taut(e.poster,'Poster'),e.sumber_url&&taut(e.sumber_url,'Berita'),`<a href="#cek" data-kode="${esc(kode)}">Cek wilayah</a>`].filter(Boolean).join(' · ')});
  }
  return rows;
}
function detail(x){
  const [a,b]=x.pos;
  return `<strong>${esc(x.judul)}</strong><br>${jam(x.t)} WITA · ${esc(x.asal)}<br>${esc(x.ket)}<br>${x.bukti}<hr>${a.toFixed(4)}, ${b.toFixed(4)} · ${taut('https://www.google.com/maps/dir/?api=1&destination='+a+','+b,'Rute Google Maps')}<br><a href="?kejadian=${encodeURIComponent(x.id)}#peta">Tautan kejadian</a>`;
}
function tandai(id,geser){
  pilihan=id;
  for(const b of document.querySelectorAll('[data-kabar]')){
    b.setAttribute('aria-pressed',b.dataset.kabar===id);
    if(geser&&b.dataset.kabar===id)$('#kabar-live').scrollTop=b.offsetTop;
  }
}
function daftar(){
  const v=items.filter(x=>!$('#area-live').checked||map.getBounds().contains(x.pos));
  $('#jumlah-live').textContent=v.length+' catatan lokasi · '+(rentang()==='depan'?'terdekat dahulu':'terbaru dahulu');
  $('#kabar-live').innerHTML=v.map(x=>`<button type="button" data-kabar="${esc(x.id)}" aria-pressed="${pilihan===x.id}"><span class="lencana ${x.jenis}">${ikon[x.jenis]}</span><span><small>${jam(x.t)} · ${esc(x.asal)}</small><b>${esc(x.judul)}</b>${esc(x.ket)}</span></button>`).join('')||'<p>Tidak ada catatan yang cocok. Perluas waktu atau area. Periksa juga lapisan aktif.</p>';
}
function berhenti(){clearInterval(timer);timer=null;$('#putar-live').textContent='▶ Putar';}
function gambar(){
  if(!map)return;
  const now=detik(),depan=rentang()==='depan',awal=tanggal?Date.parse(tanggal+'T00:00:00+08:00')/1000:now-Number(rentang())*3600;
  const batas=tanggal?awal+(jamPeta===null?86399:jamPeta*3600):depan?Infinity:awal+(now-awal)*Number($('#waktu-live').value)/100;
  $('#waktu-live').disabled=$('#putar-live').disabled=depan||!!tanggal;
  $('#baca-live').textContent=tanggal?'Mengikuti peta · '+jam(batas)+' WITA':depan?'Jadwal berikutnya':'Hingga '+jam(batas)+' WITA';
  const q=$('#cari-live').value.trim().toLowerCase(),j=$('#jenis-live').value;
  items=koleksi().filter(x=>(depan?x.jenis==='pln'&&x.t>now:x.t<=batas&&(x.akhir?x.akhir>(tanggal&&jamPeta!==null?batas:awal):x.t>=awal))&&(!j||x.jenis===j)&&
    (x.jenis==='pln'||$('#jenis-lapis [data-jenis="'+x.jenis+'"]')?.getAttribute('aria-pressed')==='true')&&
    (x.judul+' '+x.asal).toLowerCase().includes(q)).sort((a,b)=>depan?a.t-b.t:b.t-a.t);
  const terbuka=pins.get(pilihan)?.isPopupOpen();
  layer.clearLayers();pins.clear();
  const grup=new Map();
  for(const x of items){const key=x.pos.join(',');if(!grup.has(key))grup.set(key,[]);grup.get(key).push(x);}
  for(const g of grup.values()){
    const x=g[0],icon=L.divIcon({className:'pin-alam '+x.jenis,html:ikon[x.jenis]+(g.length>1?g.length:''),iconSize:[38,38]});
    const m=L.marker(x.pos,{icon,title:x.judul,alt:x.judul,zIndexOffset:850}).addTo(layer)
      .bindPopup(()=>g.slice().sort((a,b)=>Number(b.id===pilihan)-Number(a.id===pilihan)).map(detail).join('<hr>'),{maxHeight:260});
    m.on('click',()=>{if($('.arus').hidden)$('#atur-peta').click();tandai(x.id,true);m.setPopupContent(g.map(detail).join('<hr>'));});
    for(const y of g)pins.set(y.id,m);
  }
  daftar();
  if(terbuka)pins.get(pilihan)?.openPopup();
  $('#semua-pin').disabled=!items.length;
  if(tertunda)$('#jumlah-live').textContent+=' · Tautan belum ditemukan dalam data dan filter aktif.';
  const kendala=Object.keys(asal).filter(k=>{const s=lingkungan()[k];return !s?.sukses||s.sukses!==s.cek||now-s.sukses>(k==='laporan'?1800:5400);});
  const cek=Object.keys(asal).map(k=>lingkungan()[k]?.cek).filter(Boolean);
  $('#cap-live').textContent=cek.length?'Lingkungan · '+jam(Math.max(...cek))+' WITA'+(kendala.length?' · '+kendala.length+' sumber tertunda':''):'Data lingkungan belum tersedia';
}
function fokus(id){
  const m=pins.get(id);if(!m)return;
  if($('.arus').hidden)$('#atur-peta').click();
  tandai(id,false);map.invalidateSize();map.setView(m.getLatLng(),14,{animate:false});
  const g=items.filter(x=>pins.get(x.id)===m).sort((a,b)=>Number(b.id===id)-Number(a.id===id));
  m.setPopupContent(g.map(detail).join('<hr>')).openPopup();
  $('#map').scrollIntoView({block:'center'});
}
export function bukaKabar(id){
  const x=koleksi().find(x=>x.id===id);if(!x)return false;
  tertunda=null;lepasTanggal();berhenti();$('#rentang-live').value=x.t>detik()?'depan':'168';
  $('#jenis-live').value=$('#cari-live').value='';$('#waktu-live').value=100;$('#area-live').checked=false;
  $('#jenis-lapis [data-jenis="'+x.jenis+'"]')?.setAttribute('aria-pressed','true');
  gambar();fokus(id);return pins.has(id);
}
export function pasangArus(m){
  map=m;layer=L.layerGroup().addTo(map);
  const perbarui=()=>{if(!tertunda||!bukaKabar(tertunda))gambar();};
  const saatTerlihat=()=>{if(!$('#peta').hidden)perbarui();};
  pada('lingkungan',saatTerlihat);pada('render',saatTerlihat);
  pada('tab',t=>{if(t!=='peta')berhenti();else perbarui();});
  map.on('moveend',()=>{if($('#area-live').checked)daftar();});
  $('#kabar-live').onclick=e=>{const b=e.target.closest('[data-kabar]');if(b)fokus(b.dataset.kabar);};
  $('#area-live').onchange=daftar;
  document.addEventListener('visibilitychange',()=>{if(document.hidden)berhenti();});
  $('#jenis-lapis').addEventListener('click',gambar);
  for(const id of ['rentang-live','jenis-live','cari-live','waktu-live'])$('#'+id).oninput=()=>{if(id==='rentang-live')lepasTanggal();berhenti();gambar();};
  $('#semua-pin').onclick=()=>{map.fitBounds(items.map(x=>x.pos),{padding:[44,44],maxZoom:14});$('#map').scrollIntoView({block:'center'});};
  $('#putar-live').onclick=()=>{
    if(timer)return berhenti();
    const r=$('#waktu-live');if(+r.value===100)r.value=0;
    $('#putar-live').textContent='Jeda';gambar();
    timer=setInterval(()=>{r.value=Math.min(100,+r.value+2);gambar();if(+r.value===100)berhenti();},350);
  };
  $('#ke-arus').onclick=()=>{if($('.arus').hidden)$('#atur-peta').click();$('.arus').scrollIntoView({block:'start'});};
  $('#tutup-lapis').onclick=()=>{$('#atur-peta').click();$('#atur-peta').focus();};
  $('#atur-peta').onclick=()=>{
    const o=$('#opsi-peta');o.hidden=!o.hidden;$('#atur-peta').setAttribute('aria-expanded',!o.hidden);
    $('.arus').hidden=!o.hidden;map.invalidateSize();
    $('#atur-peta span').textContent=o.hidden?'Lapisan':'Linimasa';
    if(!o.hidden && matchMedia('(max-width:959px)').matches)o.scrollIntoView({block:'start'});
  };
  perbarui();
}
