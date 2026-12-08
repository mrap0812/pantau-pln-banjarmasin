import {pasangArus,bukaKabar} from './linimasa.js';
import {$,esc,pada} from './inti.js';
import {lingkungan,jam,angka,nilai,lama,status,detik,jenis} from './lingkungan.js';

const sumber={laporan:'PetaBencana',api:'Suomi NPP',noaa20:'NOAA-20',noaa21:'NOAA-21',modis:'MODIS'};
const simbol={pos:'P',hidran:'H',flood:'B',fire:'K',haze:'A',hotspot:'◆'};
const satuan={temperature_2m:'°',relative_humidity_2m:'%',precipitation_probability:'%',uv_index:'',us_aqi:'',pm2_5:''};
let posLayer,map,lapis,penanda=new Map(),aktif=[],sidik='';
const metrik=()=>$('#metrik-alam').value;
const waktu=()=>Number($('#jam-lapis').value)||Math.floor(detik()/3600)*3600;
const titik=()=>Object.entries(lingkungan().titik||{}).filter(([,p])=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180);
function baca(n,k){
  const udara=['us_aqi','pm2_5'].includes(k),s=lingkungan()[udara?'udara':'cuaca'];
  return angka(nilai(s?.isi?.[n],k,waktu()+(k==='precipitation_probability'?3600:0)),satuan[k]);
}
function rincian(n){
  return `<b>${esc(n)}</b> · ${jam(waktu())} WITA<br>${baca(n,'temperature_2m')}C · lembap ${baca(n,'relative_humidity_2m')} · hujan 1 jam ${baca(n,'precipitation_probability')}<br>UV ${baca(n,'uv_index')} · US AQI ${baca(n,'us_aqi')} · PM2.5 ${baca(n,'pm2_5')} µg/m³<br><a href="#cuaca" data-prakiraan="${esc(n)}">Prakiraan lengkap</a>`;
}
export function ringkasDekat(ll){
  const t=titik().map(([n,pos])=>[n,ll.distanceTo(pos)]).sort((a,b)=>a[1]-b[1])[0];
  return t?`<hr>Prakiraan terdekat · ${angka(t[1]/1000,' km')}<br>${rincian(t[0])}`:'';
}
function marker(id,pos,kelas,label,judul,isi){
  const icon=L.divIcon({className:'pin-alam '+kelas,html:esc(label),iconSize:[54,34],iconAnchor:[27,48],popupAnchor:[0,-46]});
  const m=L.marker(pos,{icon,title:judul,alt:judul,riseOnHover:true,zIndexOffset:650}).bindPopup(isi).addTo(lapis);
  m.getElement()?.setAttribute('aria-label',judul);
  penanda.set(id,m);
}
// Geser label saja. Garis tetap menunjuk koordinat model yang sebenarnya.
let bingkai=0;
function aturLabel(){
  if(bingkai||!penanda.size)return;
  bingkai=requestAnimationFrame(()=>{
    bingkai=0;
    const wadah=map.getContainer(),b=wadah.getBoundingClientRect();
    if(!b.width)return;
    const ruang=[...wadah.querySelectorAll('.pin-alam:not(.model),.leaflet-control')].map(e=>e.getBoundingClientRect());
    for(const m of penanda.values()){
      const el=m.getElement();if(!el)continue;
      const p=map.latLngToContainerPoint(m.getLatLng());
      let terbaik,minimum=Infinity;
      for(const [dx,dy] of [[0,-31],[-38,-28],[38,-28],[0,31],[-42,24],[42,24],[-58,0],[58,0],[0,-62],[0,62],[38,70],[-38,70],[42,-70],[-42,-70],[74,24],[-74,24],[0,92]]){
        const x=b.left+p.x+dx,y=b.top+p.y+dy;
        const kotak={left:x-29,right:x+29,top:y-20,bottom:y+20};
        const tabrak=ruang.filter(r=>r.left<kotak.right&&r.right>kotak.left&&r.top<kotak.bottom&&r.bottom>kotak.top).length;
        const tepi=x<b.left+28||x>b.right-28||y<b.top+18||y>b.bottom-18||y<b.top+68&&x<b.left+570;
        const skor=tabrak*300+Number(tepi)*150+Math.hypot(dx,dy);
        if(skor<minimum){minimum=skor;terbaik={dx,dy,kotak};}
      }
      const {dx,dy,kotak}=terbaik;ruang.push(kotak);
      el.style.marginLeft=(dx-27)+'px';el.style.marginTop=(dy-17)+'px';
      el.style.setProperty('--panjang',Math.hypot(dx,dy)+'px');
      el.style.setProperty('--arah',Math.atan2(-dy,-dx)+'rad');
    }
  });
}
function baris(){
  const now=detik();
  return Object.entries(sumber).flatMap(([k,n])=>(lingkungan()[k]?.isi||[])
    .filter(x=>x.t>now-86400&&x.t<=now)
    .map(x=>({...x,k,n,id:[k,x.t,x.lat,x.lon].join('|')}))).sort((a,b)=>b.t-a.t);
}
function gambar(paksa=false){
  if(!map)return;
  const d=lingkungan(),now=Math.floor(detik()/3600)*3600,sel=$('#jam-lapis');
  if(Number(sel.options[0]?.value)!==now){
    const lama=Number(sel.value),ikuti=sel.selectedIndex<=0;
    sel.replaceChildren(...Array.from({length:24},(_,i)=>new Option(jam(now+i*3600)+(i?'':' · kini'),now+i*3600)));
    if(!ikuti&&lama>=now)sel.value=String(lama);
  }
  const semua=baris(),k=metrik(),hash=JSON.stringify([now,waktu(),k,semua.map(x=>x.id),Object.values(d).map(x=>x.cek),lama(d.cuaca,5400),lama(d.udara,9000),navigator.onLine]);
  if(!paksa&&hash===sidik)return;
  sidik=hash;
  const terbuka=[...penanda].find(([,m])=>m.isPopupOpen())?.[0];
  lapis.clearLayers();penanda.clear();
  const udara=['us_aqi','pm2_5'].includes(k), sumberModel=udara?d.udara:d.cuaca;
  const kategori=$('#metrik-alam').selectedOptions[0].textContent;
  let tersedia=0;
  const nilai=k?titik().map(([n,pos])=>[n,pos,baca(n,k)]).filter(x=>x[2]!=='—'):[];
  // nilai identik di semua titik (satu sel model) cukup ditampilkan sekali agar peta tidak penuh label kembar
  const seragam=nilai.length>1&&new Set(nilai.map(x=>x[2])).size===1;
  nilai.forEach(([n,pos,v],i)=>{
    tersedia++;
    // penanda kembar tetap dibuat (popup dari panel cuaca tetap bisa dibuka), hanya tidak digambar
    marker(n,pos,'model'+(seragam&&i?' kembar':''),v,n+' · '+kategori+' · '+v+' · '+jam(waktu())+' WITA',rincian(n));
  });
  $('#ket-model').textContent=!k?'Penanda prakiraan disembunyikan.':!tersedia?'Prakiraan belum tersedia untuk jam ini.':
    'Hijau · '+tersedia+' titik model Open-Meteo'+(seragam?' (nilainya sama, ditampilkan satu)':'')+(lama(sumberModel,udara?9000:5400)?' · data tertunda':'')+' · Waktu prakiraan terpisah dari jadwal PLN.';

  for(const b of document.querySelectorAll('#jenis-lapis button')){
    const j=b.dataset.jenis;
    b.textContent=simbol[j]+' '+jenis[j]+' · '+semua.filter(x=>x.jenis===j).length;
  }
  posko();
  $('#status-damkar').innerHTML='Fasilitas e-Damkar · '+status(d.damkar,43200)+(d.damkar?.sukses ? `<br>${d.damkar.pos.length} dari ${d.damkar.total} posko dan ${d.damkar.hidran.length} hidran terpetakan. Hanya koordinat yang dapat dibaca dalam radius 50 km.` : '');
  aktif=semua.filter(x=>$('#jenis-lapis [data-jenis="'+x.jenis+'"]')?.getAttribute('aria-pressed')==='true');
  if(terbuka)penanda.get(terbuka)?.openPopup();
  $('#cakup-insiden').disabled=!aktif.length;
  const gagal=Object.keys(sumber).filter(k=>lama(d[k],k==='laporan'?1800:5400)).length;
  $('#info-lapis').textContent='WITA · Penanda hijau menunjukkan prakiraan model. Kejadian mencakup 24 jam terakhir dalam radius 50 km, terpisah dari periode PLN. '+(gagal?gagal+' sumber kejadian tertunda atau belum tersedia. ':'')+'Angka nol tidak menjamin aman.';
  $('#daftar-insiden').innerHTML='<ul>'+aktif.map(x=>`<li><a href="#peta" data-insiden="${esc(x.id)}">${esc(jenis[x.jenis])} · ${esc(x.n)} · ${jam(x.t)} · ${angka(x.d)} km</a></li>`).join('')+'</ul>'+
    Object.entries(sumber).map(([k,n])=>`<p>${n} · ${status(d[k],k==='laporan'?1800:5400)}</p>`).join('');
  pusat();aturLabel();
}
function pusat(){
  const d=lingkungan();
  $('#dekat-peta').innerHTML='Titik acuan terdekat dari tengah peta'+ringkasDekat(map.getCenter())+
    `<p>Cuaca · ${status(d.cuaca,5400)}<br>Udara · ${status(d.udara,9000)}</p>`;
}
export function fokusAlam(id){
  if(!map)return;
  if(!titik().some(([n])=>n===id)&&bukaKabar(id))return;
  const x=baris().find(x=>x.id===id);
  if(x)$('#jenis-lapis [data-jenis="'+x.jenis+'"]').setAttribute('aria-pressed','true');
  else if(!metrik())$('#metrik-alam').value='temperature_2m';
  map.invalidateSize();gambar(true);
  const m=penanda.get(id);
  if(!m)$('#ket-model').textContent='Penanda belum tersedia atau sudah di luar rentang waktu.';
  if(m){map.setView(m.getLatLng(),x?14:13,{animate:false});m.openPopup();}
  $('#map').scrollIntoView({block:'center'});
}
export function pasangLingkungan(m,pln){
  map=m;map.on('layeradd layerremove moveend resize',aturLabel);posLayer=L.layerGroup().addTo(map);map.on('zoomend',posko);lapis=L.layerGroup().addTo(map);
  $('#jenis-lapis').innerHTML=Object.keys(simbol).map(k=>`<button type="button" class="ghost ${k}" data-jenis="${k}" aria-pressed="${!['pos','hidran'].includes(k)}">${jenis[k]}</button>`).join('');
  $('#jenis-lapis').onclick=e=>{const b=e.target.closest('button');if(b){b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');gambar(true);}};
  $('#metrik-alam').onchange=$('#jam-lapis').onchange=()=>{$('#info-jam').textContent='';gambar(true);};
  $('#lapis-pln').onchange=e=>{const on=e.target.checked;for(const l of pln)on?l.addTo(map):l.remove();};
  map.on('overlayadd overlayremove',()=>{const n=pln.filter(l=>map.hasLayer(l)).length;$('#lapis-pln').checked=n>0;$('#lapis-pln').indeterminate=n>0&&n<pln.length;});
  $('#cakup-insiden').onclick=()=>{if(aktif.length)map.fitBounds(aktif.map(x=>[x.lat,x.lon]),{padding:[40,40],maxZoom:13});};
  map.on('moveend',pusat);pada('lingkungan',()=>{if(!$('#peta').hidden)gambar();});pada('tab',t=>{if(t==='peta'){gambar();aturLabel();}});gambar(true);pasangArus(map);
}

// Gabungkan penanda posko yang berdekatan pada skala kota.
function posko(){
  posLayer.clearLayers();
  for(const k of ['pos','hidran'])fasilitas(k);
}
function fasilitas(k){
  const b=$('#jenis-lapis [data-jenis="'+k+'"]'),s=lingkungan().damkar;
  if(!b)return;
  const list=s?.[k]||[],nama=k==='pos'?'Posko':'Hidran';
  b.textContent=nama+' · '+(s?.sukses?list.length:'—');
  if(b.getAttribute('aria-pressed')!=='true')return;
  const grup=new Map(),z=map.getZoom();
  for(const p of list){
    const q=map.project([p.lat,p.lon],z),id=Math.floor(q.x/55)+'/'+Math.floor(q.y/55);
    if(!grup.has(id))grup.set(id,[]);
    grup.get(id).push(p);
  }
  for(const g of grup.values()){
    const bounds=L.latLngBounds(g.map(p=>[p.lat,p.lon])),banyak=g.length>1;
    const judul=banyak?g.length+' '+nama+' e-Damkar':g[0].nama;
    const icon=L.divIcon({className:'pin-alam '+k,html:banyak?simbol[k]+g.length:simbol[k],iconSize:[34,34]});
    const m=L.marker(bounds.getCenter(),{icon,title:judul,alt:judul}).addTo(posLayer);
    m.getElement()?.setAttribute('aria-label',judul);
    if(banyak&&z<17)m.on('click',()=>map.fitBounds(bounds,{maxZoom:Math.min(18,z+2),padding:[32,32]}));
    else m.bindPopup('<b>'+nama+' terdaftar</b><br>'+g.map(p=>esc(p.nama)).join('<br>')+
      '<hr>Ketersediaan saat ini belum dikonfirmasi.<br><a href="https://e-damkar.banjarmasinkota.go.id/" target="_blank" rel="noopener noreferrer">Sumber e-Damkar Kota</a>');
  }
}

export function lihatFasilitas(){
  for(const k of ['pos','hidran'])$('#jenis-lapis [data-jenis="'+k+'"]').setAttribute('aria-pressed','true');
  if($('#opsi-peta').hidden)$('#atur-peta').click();
  map.invalidateSize();gambar(true);
  const d=lingkungan().damkar;
  const semua=[...(d?.pos||[]),...(d?.hidran||[])];
  if(semua.length)map.fitBounds(semua.map(p=>[p.lat,p.lon]),{padding:[24,24]});
  $('#map').scrollIntoView({block:'center'});
}
