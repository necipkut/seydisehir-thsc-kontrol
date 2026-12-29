'use strict';
const $=id=>document.getElementById(id);
const cfg=window.THSC_CONFIG||{};
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const gear=[['nomex','NOMEX'],['helmet','Kask'],['boots','Çizme'],['gloves','Eldiven'],['anti_flash_hood','Anti-flash başlık'],['mask','Maske']];
let token=sessionStorage.getItem('thsc_token')||'', catalog=null, ppe=[], pairs=[], dirty=false, report=null, busy=false;
const today=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Istanbul',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
$('today').textContent=new Intl.DateTimeFormat('tr-TR',{timeZone:'Europe/Istanbul',day:'numeric',month:'long',year:'numeric'}).format(new Date());
$('date').value=today;$('date').max=today;
function msg(id,content,ok=false){const el=$(id);el.textContent=content;el.classList.toggle('ok',ok)}
function setToken(v){token=v||'';if(token)sessionStorage.setItem('thsc_token',token);else sessionStorage.removeItem('thsc_token')}
function isConfigured(){return /^https:\/\/[^/]+\.supabase\.co\/?$/.test(cfg.url||'') && !String(cfg.url).includes('PROJE_ID') && typeof cfg.key==='string' && cfg.key.startsWith('sb_publishable_')&&!cfg.key.includes('BURAYA_YAZIN')}
async function rpc(name,params={}){
 if(!isConfigured())throw Error('config.js dosyasına yeni THSC projesinin URL ve Publishable key değerlerini giriniz.');
 const res=await fetch(cfg.url.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{method:'POST',headers:{apikey:cfg.key,'Content-Type':'application/json'},body:JSON.stringify(params),cache:'no-store'});
 let data;try{data=await res.json()}catch{throw Error('Sunucu yanıtı okunamadı.')}
 if(!res.ok){if(data.code==='23505')throw Error('Bu tarih, birim ve vardiya için kayıt zaten bulunuyor. Geçmiş kayıtları kontrol edin.');throw Error(data.message||'Bağlantı hatası')}
 return data;
}
function show(view){['login','change','app'].forEach(id=>$(id).hidden=id!==view);$('logout').hidden=view==='login'}
function opt(value,label,selected){return '<option value="'+esc(value)+'"'+(String(selected??'')===String(value)?' selected':'')+'>'+esc(label)+'</option>'}
function status(name,value,disabled=false,attr=''){return '<select '+attr+' '+(disabled?' disabled':'')+' class="'+(value==='Uygun'?'good':value==='Uygun Değil'?'bad':'')+'">'+opt('','Seçiniz',value)+opt('Uygun','Uygun',value)+opt('Uygun Değil','Uygun Değil',value)+'</select>'}
async function loadPeople(){
 try{let people=await rpc('thsc_people');$('loginPerson').innerHTML=opt('','Personel seçiniz','')+people.map(p=>opt(p.id,p.label,'')).join('');msg('loginMsg','')}
 catch(e){$('loginPerson').innerHTML=opt('','Personel listesi alınamadı','');msg('loginMsg',e.message)}
}
async function init(){
 if(token){
   try{let m=await rpc('thsc_me',{p_token:token});if(m.ok){if(m.must_change_pin){show('change');return}await openApp();return}}catch(e){/* yeniden giriş */}
   setToken('');
 }
 show('login');await loadPeople();
}
$('loginForm').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;busy=true;let b=e.target.querySelector('button');b.disabled=true;msg('loginMsg','Giriş kontrol ediliyor…');let pin=$('pin').value;$('pin').value='';
 try{let d=await rpc('thsc_login',{p_personnel_id:$('loginPerson').value,p_pin:pin});if(!d.ok){msg('loginMsg',d.message+(d.locked_until?'\nTekrar deneyebileceğiniz saat: '+new Date(d.locked_until).toLocaleString('tr-TR'):''));return}setToken(d.token);if(d.must_change_pin)show('change');else await openApp()}
 catch(e){msg('loginMsg',e.message)}finally{busy=false;b.disabled=false}
});
$('changeForm').addEventListener('submit',async e=>{
 e.preventDefault();if(busy)return;let p=$('newPin').value;if(p!==$('confirmPin').value){msg('changeMsg','PIN kodları aynı değil.');return}busy=true;let b=e.target.querySelector('button');b.disabled=true;
 try{const d=await rpc('thsc_change_initial_pin',{p_token:token,p_new_pin:p});if(!d.ok){msg('changeMsg',d.message);return}setToken(d.token);$('newPin').value=$('confirmPin').value='';await openApp()}
 catch(e){msg('changeMsg',e.message)}finally{busy=false;b.disabled=false}
});
$('logout').onclick=async()=>{if(dirty&&!confirm('Kaydedilmemiş kontroller silinecek. Çıkış yapılsın mı?'))return;try{if(token)await rpc('thsc_logout',{p_token:token});}catch(e){alert('Sunucu oturumu kapatılamadı. Yerel oturum siliniyor.');}setToken('');catalog=null;ppe=[];pairs=[];dirty=false;show('login');loadPeople()};
async function openApp(){
 catalog=await rpc('thsc_catalog',{p_token:token});const me=catalog.me;
 $('userline').textContent=me.name+' · '+(me.role==='admin'?'Yönetici':'Personel');
 $('adminTab').hidden=me.role!=='admin';
 $('station').innerHTML=catalog.stations.map(s=>opt(s.id,s.name,me.station_id)).join('');
 $('station').disabled=me.role!=='admin';
 $('historyStation').innerHTML=opt('','Tüm yetkili birimler','')+catalog.stations.map(s=>opt(s.id,s.name,'')).join('');
 $('resetPerson').innerHTML=opt('','Personel seçiniz','')+catalog.personnel.map(p=>opt(p.id,p.full_name,'')).join('');
 $('resetResult').hidden=true;show('app');switchPage('control');setupShift();resetForm();
}
function switchPage(page){document.querySelectorAll('.page').forEach(p=>p.hidden=p.id!==page);document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page===page))}
document.querySelectorAll('.nav button').forEach(b=>b.onclick=()=>{switchPage(b.dataset.page);if(b.dataset.page==='history')loadHistory()});
function station(){return catalog.stations.find(s=>s.id===$('station').value)}
function isKetenli(){return station()?.name==='Ketenli Müfrezesi'}
function setupShift(){let k=isKetenli();$('shiftLabel').hidden=k;$('shift').innerHTML=catalog.shifts.map(s=>opt(s.id,s.name,catalog.me.shift_id)).join('');$('shift').disabled=catalog.me.role!=='admin'}
function inStation(a){return a.station_id===$('station').value}
function stationPeople(){return catalog.personnel.filter(inStation)}
function staff(){return stationPeople().filter(p=>(p.shift_id||'')===(isKetenli()?'':$('shift').value))}
function stationEquipment(){return catalog.equipment.filter(inStation)}
function backList(){return stationEquipment().filter(x=>x.backpack_number&&!x.cylinder_number)}
function cylinderList(){return stationEquipment().filter(x=>x.cylinder_number&&!x.backpack_number)}
function backLabel(e){return e.backpack_number+(e.backpack_model?' / '+e.backpack_model:'')}
let currentStation='',currentShift='';
function resetForm(){ppe=staff().map(p=>({personnel_id:p.id,name:p.full_name,attendance:'Görevde',notes:'',...Object.fromEntries(gear.map(([k])=>[k,'']))}));pairs=[];addPair(false);$('notes').value='';$('supervisor').value='';currentStation=$('station').value;currentShift=$('shift').value;dirty=false;renderPPE();renderPairs();msg('saveMsg','')}
$('station').onchange=()=>{if(dirty&&!confirm('Birim değişince girilen kontrol bilgileri silinecek. Devam?')){$('station').value=currentStation;return}setupShift();resetForm()}
$('shift').onchange=()=>{if(dirty&&!confirm('Vardiya değişince girilen kontrol bilgileri silinecek. Devam?')){$('shift').value=currentShift;return}resetForm()}
function renderPPE(){$('ppeCount').textContent=ppe.length+' personel';$('ppeRows').innerHTML=ppe.map((p,i)=>'<article class="entry" data-ppe="'+i+'"><div class="entry-head"><strong>'+esc(p.name)+'</strong></div><label>Görev durumu<select data-k="attendance">'+opt('Görevde','Görevde',p.attendance)+opt('Görevde değil','Görevde değil',p.attendance)+'</select></label>'+(p.attendance==='Görevde'?'<div class="check-grid">'+gear.map(([k,l])=>'<label class="status">'+esc(l)+status(k,p[k],false,'data-k="'+k+'"')+'</label>').join('')+'</div>':'')+'<label>'+ (p.attendance==='Görevde değil'?'Görevde olmama açıklaması':'Açıklama (uygunsuzlukta zorunlu)')+'<input data-k="notes" value="'+esc(p.notes)+'" maxlength="500" placeholder="Açıklama"></label></article>').join('');updateProgress()}
$('ppeRows').addEventListener('input',e=>{let row=e.target.closest('[data-ppe]');if(!row||!e.target.dataset.k)return;let i=+row.dataset.ppe,k=e.target.dataset.k;ppe[i][k]=e.target.value;dirty=true;if(k==='attendance'){if(e.target.value==='Görevde değil')gear.forEach(([g])=>ppe[i][g]='');renderPPE()}else{e.target.classList.toggle('good',e.target.value==='Uygun');e.target.classList.toggle('bad',e.target.value==='Uygun Değil');updateProgress()}});
function newPair(){return {vehicle_id:'',backpack_id:'',cylinder_id:'',backpack_status:'',cylinder_status:'',bar:'',inspector_id:catalog.me.station_id===$('station').value?catalog.me.id:'',notes:''}}
function addPair(mark=true){pairs.push(newPair());if(mark)dirty=true;renderPairs()}
$('addPair').onclick=()=>addPair();
function available(items,key,i){return items.filter(e=>!pairs.some((p,j)=>j!==i&&p[key]===e.id))}
function renderPairs(){const v=catalog.vehicles.filter(inStation),s=stationPeople();$('equipmentCount').textContent=stationEquipment().length+' ekipman';$('scbaRows').innerHTML=pairs.map((p,i)=>{
 const back=available(backList(),'backpack_id',i).map(e=>opt(e.id,backLabel(e),p.backpack_id)).join('');
 const cyl=available(cylinderList(),'cylinder_id',i).map(e=>opt(e.id,e.cylinder_number,p.cylinder_id)).join('');
 return '<article class="entry" data-pair="'+i+'"><div class="entry-head"><strong>Kontrol satırı '+(i+1)+'</strong><button type="button" data-remove="'+i+'">Kaldır</button></div><label>Konum / araç<select data-k="vehicle_id">'+opt('','İstasyon / Yedek ekipman',p.vehicle_id)+v.map(e=>opt(e.id,e.plate+' – '+e.vehicle_name,p.vehicle_id)).join('')+'</select></label><div class="pair-grid"><div class="pair-left"><div class="pair-title">Sırtlık</div><label>Numara / model<select data-k="backpack_id">'+opt('','Sırtlık yok / seçiniz',p.backpack_id)+back+'</select></label>'+(p.backpack_id?'<label class="status">Sırtlık durumu'+status('',p.backpack_status,false,'data-k="backpack_status"')+'</label>':'')+'</div><div class="pair-right"><div class="pair-title">Tüp (şişe)</div><label>Numara<select data-k="cylinder_id">'+opt('','Tüp yok / seçiniz',p.cylinder_id)+cyl+'</select></label>'+(p.cylinder_id?'<label class="status">Tüp durumu'+status('',p.cylinder_status,false,'data-k="cylinder_status"')+'</label><label>Basınç (BAR)<input data-k="bar" type="number" min="0" max="99999.99" step=".01" inputmode="decimal" value="'+esc(p.bar)+'" placeholder="BAR"></label>':'')+'</div></div><label>Kontrol eden personel<select data-k="inspector_id">'+opt('','Personel seçiniz',p.inspector_id)+s.map(x=>opt(x.id,x.full_name,p.inspector_id)).join('')+'</select></label><label>Açıklama (uygunsuzlukta zorunlu)<input data-k="notes" value="'+esc(p.notes)+'" maxlength="500"></label></article>'
 }).join('');updateProgress()}
$('scbaRows').addEventListener('input',e=>{let row=e.target.closest('[data-pair]');if(!row||!e.target.dataset.k)return;let i=+row.dataset.pair,k=e.target.dataset.k;pairs[i][k]=e.target.value;dirty=true;if(k==='backpack_id'){pairs[i].backpack_status='';renderPairs()}else if(k==='cylinder_id'){pairs[i].cylinder_status='';pairs[i].bar='';renderPairs()}else{e.target.classList.toggle('good',e.target.value==='Uygun');e.target.classList.toggle('bad',e.target.value==='Uygun Değil');updateProgress()}});
$('scbaRows').addEventListener('click',e=>{if(e.target.dataset.remove!==undefined){pairs.splice(+e.target.dataset.remove,1);dirty=true;renderPairs()}});
['date','notes','supervisor'].forEach(id=>$(id).addEventListener('input',()=>dirty=true));
function ppeReady(p){return p.attendance==='Görevde değil'?!!p.notes.trim():gear.every(([k])=>p[k]&& (p[k]!=='Uygun Değil'||p.notes.trim()))}
function pairReady(p){const note=p.notes.trim();return (p.backpack_id||p.cylinder_id)&&p.inspector_id&&(!p.backpack_id||(p.backpack_status&&(p.backpack_status!=='Uygun Değil'||note)))&&(!p.cylinder_id||(p.cylinder_status&&(p.cylinder_status!=='Uygun Değil'?p.bar!==''&&Number.isFinite(+p.bar)&&+p.bar>=0&&+p.bar<=99999.99:note&&(p.bar===''||(Number.isFinite(+p.bar)&&+p.bar>=0&&+p.bar<=99999.99)))))}
function updateProgress(){if(!catalog)return;let checked=ppe.filter(ppeReady).length,done=pairs.filter(pairReady).reduce((n,p)=>n+Number(!!p.backpack_id)+Number(!!p.cylinder_id),0),n=ppe.length+stationEquipment().length; $('progressText').textContent='KKD: '+checked+'/'+ppe.length+' personel · THSC: '+done+'/'+stationEquipment().length+' ekipman';$('progressBar').style.width=(n?(checked+done)/n*100:0)+'%'}
$('save').onclick=async()=>{
 if(busy)return;const filled=pairs.filter(p=>p.backpack_id||p.cylinder_id);if(!ppe.length||!ppe.every(ppeReady)){msg('saveMsg','Tüm personelin KKD durumlarını tamamlayınız.');return}if(!filled.every(pairReady)||filled.reduce((n,p)=>n+Number(!!p.backpack_id)+Number(!!p.cylinder_id),0)!==stationEquipment().length){msg('saveMsg','Tüm sırtlık ve tüpleri kontrol ediniz. Uygunsuzlukta açıklama ve uygun tüpte BAR zorunludur.');return}if(!$('date').value||$('date').value>today){msg('saveMsg','Geçerli bir kontrol tarihi seçiniz.');return}if(!confirm('Günlük kontrol kaydedilsin mi? Kaydedilen rapor bu sürümde değiştirilemez.'))return;
 busy=true;$('save').disabled=true;msg('saveMsg','Kaydediliyor…');try{let r=await rpc('thsc_save_daily',{p_token:token,p_station_id:$('station').value,p_shift_id:isKetenli()?null:$('shift').value,p_date:$('date').value,p_ppe:ppe,p_scba:filled,p_notes:$('notes').value,p_supervisor:$('supervisor').value});dirty=false;resetForm();msg('saveMsg','Kontrol kaydedildi.',true);try{await showReport(r.id)}catch(e){msg('saveMsg','Kayıt başarıyla oluşturuldu. Rapor açılmadı; geçmiş kayıtlardan açabilirsiniz. '+e.message,true)}}catch(e){msg('saveMsg',e.message)}finally{busy=false;$('save').disabled=false}
};
$('loadHistory').onclick=loadHistory;
async function loadHistory(){msg('historyMsg','Yükleniyor…');try{let rows=await rpc('thsc_history',{p_token:token,p_station_id:$('historyStation').value||null,p_date:$('historyDate').value||null});$('historyList').innerHTML=rows.map(x=>'<article class="entry history-card"><div><strong>'+esc(formatDate(x.inspection_date))+' · '+esc(x.shift_name_snapshot)+'</strong><p>'+esc(x.station_name_snapshot)+'</p><p>Kaydeden: '+esc(x.inspector_name)+'</p></div><button class="primary" data-report="'+esc(x.id)+'">A4 formu</button></article>').join('');msg('historyMsg',rows.length?rows.length+' kayıt listelendi (en fazla 100)':'Kayıt bulunamadı.',true)}catch(e){msg('historyMsg',e.message)}}
$('historyList').addEventListener('click',async e=>{if(!e.target.dataset.report)return;try{await showReport(e.target.dataset.report)}catch(e){msg('historyMsg',e.message)}});
$('resetPin').onclick=async()=>{let id=$('resetPerson').value;if(!id){msg('adminMsg','Personel seçiniz.');return}if(!confirm('Seçilen personelin PIN kodu sıfırlansın ve tüm oturumları kapatılsın mı?'))return;$('resetResult').hidden=true;$('resetPin').disabled=true;try{let d=await rpc('thsc_reset_pin',{p_token:token,p_personnel_id:id});$('resetResult').textContent=d.temporary_pin;$('resetResult').hidden=false;msg('adminMsg','Geçici PIN oluşturuldu. Yalnızca ilgili personele güvenli şekilde iletin.',true);if(id===catalog.me.id)msg('adminMsg','Kendi PIN kodunuz sıfırlandı. Bu PIN ile yeniden giriş yapın.',true)}catch(e){msg('adminMsg',e.message)}finally{$('resetPin').disabled=false}};
function formatDate(s){return s?String(s).split('-').reverse().join('.'):'—'}
function marks(status){return '<td>'+ (status==='Uygun'?'✓':'')+'</td><td>'+(status==='Uygun Değil'?'✗':'')+'</td>'}
function reportHTML(r){
 const h=r.header;let map=new Map();for(const x of r.scba){let id=x.pairing_id||x.id;let p=map.get(id)||{plate:x.vehicle_plate_snapshot,inspector:x.inspector_name_snapshot,notes:x.notes};if(x.backpack_number_snapshot)Object.assign(p,{back:x.backpack_number_snapshot+(x.backpack_model_snapshot?' / '+x.backpack_model_snapshot:''),bs:x.backpack_status});if(x.cylinder_number_snapshot)Object.assign(p,{cyl:x.cylinder_number_snapshot,cs:x.cylinder_status,bar:x.pressure_bar});map.set(id,p)}
 let pairs=[...map.values()].sort((a,b)=>(a.plate||'').localeCompare(b.plate||'','tr')|| String(a.back||a.cyl).localeCompare(String(b.back||b.cyl),'tr',{numeric:true}));
 const loc=esc(h.station_name_snapshot),date=esc(formatDate(h.inspection_date));const notes=[];
 r.ppe.forEach(x=>{if(x.notes)notes.push(x.personnel_name_snapshot+': '+x.notes)});pairs.forEach(x=>{if(x.notes)notes.push([x.plate,x.back,x.cyl].filter(Boolean).join(' / ')+': '+x.notes)});if(h.notes)notes.push(h.notes);
 return '<article class="report-paper"><h1>SEYDİŞEHİR İTFAİYESİ<br>GÜNLÜK KONTROL FORMU</h1><div class="report-meta">'+date+' &nbsp; | &nbsp; '+loc+' &nbsp; | &nbsp; '+esc(h.shift_name_snapshot)+'</div><h2>KİŞİSEL KORUYUCU DONANIM KONTROLÜ</h2><p>'+date+' tarihinde, '+loc+' görevli müdahale personelinin koruyucu kıyafet ve kişisel koruyucu ekipmanları fiziki durum, kullanılabilirlik ve hizmete uygunluk yönünden kontrol edilmiştir.</p><table><colgroup><col style="width:4%"><col style="width:23%">'+gear.map(()=>'<col style="width:4.5%"><col style="width:4.5%">').join('')+'<col style="width:19%"></colgroup><thead><tr><th rowspan="2">Sıra</th><th rowspan="2">İsim Soyisim</th>'+gear.map(([k,l])=>'<th colspan="2">'+esc(l.toLocaleUpperCase('tr-TR'))+'</th>').join('')+'<th rowspan="2">Personel İmza</th></tr><tr>'+gear.map(()=>'<th>U</th><th>UD</th>').join('')+'</tr></thead><tbody>'+r.ppe.map((x,i)=>'<tr><td>'+(i+1)+'</td><td class="left">'+esc(x.personnel_name_snapshot)+(x.attendance_status==='Görevde değil'?' (Görevde değil)':'')+'</td>'+gear.map(([k])=>marks(x[k])).join('')+'<td class="sign"></td></tr>').join('')+'</tbody></table><p>U: Uygun &nbsp; UD: Uygun değil &nbsp; Boş: uygulanmadı.</p><h2>TEMİZ HAVA SOLUNUM CİHAZI (THSC) KONTROLÜ</h2><p>'+date+' tarihinde, '+loc+' kullanımında bulunan temiz hava solunum cihazı sırtlıkları ve hava tüpleri fiziki durum, kullanılabilirlik ve hizmete uygunluk yönünden kontrol edilmiştir.</p><table><colgroup><col style="width:4%"><col style="width:15%"><col style="width:15%"><col style="width:17%"><col style="width:7%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:5%"><col style="width:7%"><col style="width:15%"></colgroup><thead><tr><th rowspan="2">Sıra</th><th rowspan="2">Araç / Konum</th><th rowspan="2">Kontrol eden personel</th><th rowspan="2">Sırtlık no / model</th><th rowspan="2">Tüp no</th><th colspan="2">Sırtlık</th><th colspan="2">Tüp</th><th rowspan="2">BAR</th><th rowspan="2">Kontrol eden imza</th></tr><tr><th>U</th><th>UD</th><th>U</th><th>UD</th></tr></thead><tbody>'+pairs.map((p,i)=>'<tr><td>'+(i+1)+'</td><td>'+esc(p.plate)+'</td><td class="left">'+esc(p.inspector)+'</td><td>'+esc(p.back)+'</td><td>'+esc(p.cyl)+'</td>'+marks(p.bs)+marks(p.cs)+'<td>'+esc(p.bar??'')+'</td><td class="sign"></td></tr>').join('')+'</tbody></table><div class="report-note"><b>Açıklama:</b> '+esc(notes.join('\n')||'—')+'</div><p>Kaydeden: '+esc(h.inspector_name)+'</p><div class="signatures"><div><b>'+(h.shift_name_snapshot==='Müfreze'?'MÜFREZE PERSONELİ':'VARDİYA AMİRİ / SORUMLUSU')+'</b><div style="height:16mm"></div>'+esc(h.supervisor_name||'Ad Soyad / İmza')+'</div><div><b>GRUP AMİRİ</b><div style="height:16mm"></div>'+esc(h.group_name_snapshot||'Ad Soyad / İmza')+'<br>İlçe Grup Amiri</div></div></article>';
}
async function showReport(id){report=await rpc('thsc_report',{p_token:token,p_report_id:id});const html=reportHTML(report);$('reportPreview').innerHTML=html;$('printArea').innerHTML=html;$('reportDialog').showModal()}
$('closeReport').onclick=()=>{$('reportDialog').close();$('printArea').innerHTML=''};
$('printReport').onclick=()=>window.print();
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
init();
