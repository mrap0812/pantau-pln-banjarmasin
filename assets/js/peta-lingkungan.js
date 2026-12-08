import {$,esc,pada} from './inti.js';
import {lingkungan,jam,angka,nilai,lama,detik,aktifkan} from './lingkungan.js';

// Lapisan cuaca opsional di atas peta PLN. Mati secara bawaan.
const satuan={temperature_2m:'°',relative_humidity_2m:'%',precipitation_probability:'%',uv_index:''};
let map,lapis,penanda=new Map(),sidik='';
const metrik=()=>$('#metrik-alam').value;
const waktu=()=>Number($('#jam-lapis').value)||Math.floor(detik()/3600)*3600;
const titik=()=>Object.entries(lingkungan().titik||{}).filter(([,p])=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)&&Math.abs(p[0])<=90&&Math.abs(p[1])<=180);
function baca(n,k){
  return angka(nilai(lingkungan().cuaca?.isi?.[n],k,waktu()+(k==='precipitation_probability'?3600:0)),satuan[k]);
}
function rincian(n){
  return `<b>${esc(n)}</b> · ${jam(waktu())} WITA<br>${baca(n,'temperature_2m')}C · lembap ${baca(n,'relative_humidity_2m')} · hujan 1 jam ${baca(n,'precipitation_probability')} · UV ${baca(n,'uv_index')}<br><small>Titik acuan model, bukan batas wilayah.</small><br><a href="#cuaca" data-prakiraan="${esc(n)}">Prakiraan lengkap</a>`;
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
function isiJam(){
  const now=Math.floor(detik()/3600)*3600,sel=$('#jam-lapis');
  if(Number(sel.options[0]?.value)===now)return;
  const lama=Number(sel.value),ikuti=sel.selectedIndex<=0;
  sel.replaceChildren(...Array.from({length:24},(_,i)=>new Option(jam(now+i*3600)+(i?'':' · kini'),now+i*3600)));
  if(!ikuti&&lama>=now)sel.value=String(lama);
}
// Saat cuaca mati, cukup pemilih lapisan yang tampil agar peta tetap fokus pada jadwal PLN.
function aturKontrol(){
  const on=!!metrik()||!$('#cuaca').hidden||!!lingkungan().cuaca;
  $('#jam-lapis').closest('label').hidden=$('#lihat-cuaca').hidden=!on;
  $('#samakan-jam').hidden=!metrik();
}
function gambar(paksa=false){
  if(!map)return;
  const d=lingkungan(),k=metrik();
  isiJam();
  aturKontrol();
  const hash=JSON.stringify([waktu(),k,d.cuaca?.cek,lama(d.cuaca,5400)]);
  if(!paksa&&hash===sidik)return;
  sidik=hash;
  const terbuka=[...penanda].find(([,m])=>m.isPopupOpen())?.[0];
  lapis.clearLayers();penanda.clear();
  const kategori=$('#metrik-alam').selectedOptions[0].textContent;
  const isi=k?titik().map(([n,pos])=>[n,pos,baca(n,k)]).filter(x=>x[2]!=='—'):[];
  // nilai identik di semua titik (satu sel model) cukup ditampilkan sekali agar peta tidak penuh label kembar
  const seragam=isi.length>1&&new Set(isi.map(x=>x[2])).size===1;
  isi.forEach(([n,pos,v],i)=>{
    // penanda kembar tetap dibuat (popup dari panel cuaca tetap bisa dibuka), hanya tidak digambar
    marker(n,pos,'model'+(seragam&&i?' kembar':''),v,n+' · '+kategori+' · '+v+' · '+jam(waktu())+' WITA',rincian(n));
  });
  $('#ket-model').textContent=!k?'Lapisan cuaca mati. Pilih ukuran untuk menampilkan prakiraan Open-Meteo.':
    !d.cuaca?'Memuat prakiraan…':!isi.length?'Prakiraan belum tersedia untuk jam ini.':
    isi.length+' titik acuan kecamatan'+(seragam?' (nilainya sama, ditampilkan satu)':'')+(lama(d.cuaca,5400)?' · data tertunda':'')+' · Prakiraan terpisah dari jadwal PLN.';
  if(terbuka)penanda.get(terbuka)?.openPopup();
  aturLabel();
}
export function fokusAlam(id){
  if(!map)return;
  aktifkan();
  if(!metrik())$('#metrik-alam').value='temperature_2m';
  map.invalidateSize();gambar(true);
  const m=penanda.get(id);
  if(!m){$('#ket-model').textContent='Penanda belum tersedia. Coba lagi setelah prakiraan termuat.';return;}
  map.setView(m.getLatLng(),13,{animate:false});m.openPopup();
  $('#map').scrollIntoView({block:'center'});
}
export function pasangLingkungan(m,pln){
  map=m;lapis=L.layerGroup().addTo(map);
  map.on('layeradd layerremove moveend resize',aturLabel);
  $('#metrik-alam').onchange=$('#jam-lapis').onchange=()=>{$('#info-jam').textContent='';if(metrik())aktifkan();gambar(true);};
  $('#lapis-pln').onchange=e=>{const on=e.target.checked;for(const l of pln)on?l.addTo(map):l.remove();};
  map.on('overlayadd overlayremove',()=>{const n=pln.filter(l=>map.hasLayer(l)).length;$('#lapis-pln').checked=n>0;$('#lapis-pln').indeterminate=n>0&&n<pln.length;});
  pada('lingkungan',()=>{if(!$('#peta').hidden)gambar();});
  pada('tab',t=>{if(t==='peta')gambar();});pada('rincian-cuaca',aturKontrol);
  gambar(true);
}
