'use strict';
const $ = s => document.querySelector(s);
const paths = {
  share:'M8 11l8-5M8 13l8 5M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  edit:'M4 16 16 4q2-2 4 0t0 4L8 20l-5 1z M14 6l4 4',
  full:'M3 9V3h6M15 3h6v6M21 15v6h-6M9 21H3v-6',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  spin:'M7 16C-2 14 0 7 12 7s14 8 1 10m3-4-4 4 4 3',
  reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  hide:'M3 3l18 18M9 6Q16 3 22 12l-3 4M6 7l-4 5q6 9 14 6M10 10a3 3 0 0 0 4 4',
  show:'M2 12Q12-2 22 12Q12 26 2 12M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',close:'M6 6l12 12M6 18 18 6',
  pin:'M12 22S4 14 4 10a8 8 0 1 1 16 0c0 4-8 12-8 12M9 10a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  camera:'M3 7h4l2-3h6l2 3h4v13H3zM8 13a4 4 0 1 0 8 0 4 4 0 1 0-8 0'
};
const icon = key => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>';
document.querySelectorAll('[data-icon]').forEach(b=>{
  b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon));
  if(b.title)b.setAttribute('aria-label',b.title);
});
function element(tag,text,cls){
  const e=document.createElement(tag);
  if(text)e.textContent=text;
  if(cls)e.className=cls;
  return e;
}
const panel=$('#panel'), content=$('#content'), rail=$('#rail'), uploads=new Map();
let trips=[],current=0,viewer,rotating=false,dirty=false,timer,loading;
async function asset(path,signal){
  if(cloudShare.guest)return cloudShare.file(path,signal);
  if(sharing.guest)return sharing.file(path);
  if(uploads.has(path))return uploads.get(path).file;
  if(drive.has(path))return drive.file(path,signal);
  const res=await fetch(path,{signal});
  if(!res.ok)throw Error('無法讀取相片');
  if(navigator.serviceWorker&&!navigator.serviceWorker.controller){
    const copy=res.clone();
    navigator.serviceWorker.ready.then(async reg=>{
      await (await caches.open('travel:'+reg.scope+'|v7')).put(path,copy);
    }).catch(()=>{});
  }
  return res.blob();
}
async function showImage(img,path){
  if(!cloudShare.guest&&!sharing.guest&&(!drive.has(path)||uploads.has(path))){img.src=source(path);return}
  try{
    const blob=await asset(path);
    if(!img.isConnected)return;
    const url=URL.createObjectURL(blob);
    img.onload=img.onerror=()=>URL.revokeObjectURL(url);
    img.src=url;
  }catch{img.alt='請重新連線'}
}
function notify(message,ms=4000){
  clearTimeout(timer);
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  timer=setTimeout(()=>$('#toast').hidden=true,ms);
}
function source(path){return uploads.get(path)?.url || path}
function initial(t){
  return {yaw:t.yaw,pitch:t.pitch,hfov:Math.min(t.hfov,115*innerWidth/innerHeight+12)};
}
function position(){
  return viewer?.isLoaded()?{yaw:viewer.getYaw(),pitch:viewer.getPitch(),hfov:viewer.getHfov()}:initial(trips[current]);
}
function rotate(on){
  rotating=on;
  $('#spin').setAttribute('aria-pressed',on);
  if(on)viewer?.startAutoRotate(-3,viewer.getPitch());
  else viewer?.stopAutoRotate();
}
function modal(title,...children){
  rotate(false);
  $('h2').textContent=title;
  content.replaceChildren(...children);
  if(!panel.open)panel.showModal();
}
$('#close').onclick=()=>panel.close();
panel.onclick=e=>{if(!saving&&!$('#close').disabled&&e.target===panel && !panel.matches(':hover')) panel.close()};
function hotspot(h){
  return {yaw:h.yaw,pitch:h.pitch,cssClass:'spot',createTooltipFunc(node){
    node.innerHTML=icon('camera');
    node.tabIndex=0;
    node.role='button';
    node.title=h.title;
    node.setAttribute('aria-label',h.title);
    node.onkeydown=e=>{if(['Enter',' '].includes(e.key))node.click()};
    node.onclick=()=>{
      const img=new Image();
      img.alt=h.title;
      showImage(img,h.photo);
      modal(h.title,img);
    };
  }};
}
function tile(t,i){
  const b=element('button',null,'tile'),img=new Image();
  img.alt='';
  showImage(img,t.thumb);
  img.style.objectPosition=(50+t.yaw/3.6)+'% center';
  b.append(img,element('span',t.title));
  b.onclick=()=>select(i);
  b.setAttribute('aria-current',i===current);
  return b;
}
function rebuild(i){
  rail.replaceChildren(...trips.map(tile));
  select(i);
}
async function select(i){
  loading?.abort();
  const {signal}=loading=new AbortController();
  panel.close();
  rotate(false);
  viewer?.destroy();
  viewer=null;
  current=(i+trips.length)%trips.length;
  const t=trips[current],view=initial(t);
  // Revoke imports removed from the edited album.
  const used=new Set(trips.flatMap(drive.paths));
  for(const [path,item] of uploads)if(!used.has(path)){
    URL.revokeObjectURL(item.url);
    uploads.delete(path);
  }
  $('#place').replaceChildren($('#place svg'),document.createTextNode(t.place));
  $('time').textContent=t.date.replaceAll('-','.');
  $('h1').textContent=t.title;
  $('#mood').textContent=t.mood;
  document.title=t.title+' · 旅跡';
  [...rail.children].forEach((b,j)=>b.setAttribute('aria-current',j===current));
  rail.children[current].scrollIntoView({inline:'center',block:'nearest'});
  const still=element('div',null,'layer ready');
  still.style.backgroundSize=360/view.hfov*100+'% auto';
  still.style.backgroundPosition=50+view.yaw/(360-view.hfov)*100+'% 50%';
  $('#stage').replaceChildren(still);
  const temporary=blob=>{
    const url=URL.createObjectURL(blob);
    signal.addEventListener('abort',()=>URL.revokeObjectURL(url),{once:true});
    return url;
  };
  if(!cloudShare.guest&&!sharing.guest&&!drive.has(t.thumb))still.style.backgroundImage='url("'+encodeURI(source(t.thumb))+'")';
  else asset(t.thumb,signal).then(blob=>{
    if(!signal.aborted)still.style.backgroundImage='url("'+temporary(blob)+'")';
  }).catch(()=>{});
  function render(blob,quality){
    return new Promise(resolve=>{
      const layer=element('div',null,'layer');
      layer.style.pointerEvents='none';
      layer.dataset.quality=quality;
      $('#stage').append(layer);
      const v=pannellum.viewer(layer,{
        type:'equirectangular',panorama:temporary(blob),autoLoad:true,showControls:false,
        ignoreGPanoXMP:true,minHfov:15,maxHfov:125,...view,hotSpots:t.hotspots.map(hotspot)
      });
      const cancel=()=>{v.destroy();layer.remove();resolve(false)};
      signal.addEventListener('abort',cancel,{once:true});
      v.on('error',()=>{signal.removeEventListener('abort',cancel);cancel()});
      v.on('load',()=>{
        signal.removeEventListener('abort',cancel);
        if(signal.aborted)return;
        const old=viewer,previous=layer.previousElementSibling;
        if(old){
          const p=position();
          v.lookAt(p.pitch,p.yaw,p.hfov,false);
        }
        viewer=v;
        layer.style.pointerEvents='';
        layer.classList.add('ready');
        if(rotating)v.startAutoRotate(-3,v.getPitch());
        if(old)setTimeout(()=>{old.destroy();previous.remove()},470);
        resolve(true);
      });
      layer.addEventListener('pointerdown',()=>rotate(false),true);
    });
  }
  if(t.preview){
    try{
      const small=await asset(t.preview,signal);
      if(!signal.aborted)await render(small,'preview');
    }catch{}
  }
  if(signal.aborted)return;
  // A returning user may be about to open Drive. Defer the demo original.
  if(!drive.active&&drive.offline&&panel.open){
    await new Promise(resolve=>panel.addEventListener('close',resolve,{once:true}));
    if(signal.aborted)return;
  }
  try{
    const original=await asset(t.photo,signal);
    if(signal.aborted)return;
    if(!await render(original,'original'))throw Error();
  }catch{
    if(!signal.aborted)notify(viewer?'已保留可環顧的預覽。原圖暫時無法載入。':'無法載入全景，請檢查網路、登入或 WebGL。');
  }
}
$('#prev').onclick=()=>select(current-1);
$('#next').onclick=()=>select(current+1);
$('#plus').onclick=()=>viewer?.setHfov(viewer.getHfov()-12);
$('#minus').onclick=()=>viewer?.setHfov(viewer.getHfov()+12);
$('#spin').onclick=()=>rotate(!rotating);
$('#reset').onclick=()=>{
  rotate(false);
  const v=initial(trips[current]);
  viewer?.lookAt(v.pitch,v.yaw,v.hfov,650);
};
$('#hide').onclick=()=>{
  const clean=document.body.classList.toggle('clean');
  $('#hide').innerHTML=icon(clean?'show':'hide');
  $('#hide').ariaLabel=$('#hide').title=clean?'顯示介面':'隱藏介面';
};
$('#full').onclick=async()=>{
  try{
    if(document.fullscreenElement)await document.exitFullscreen();
    else await document.documentElement.requestFullscreen();
  }catch{notify('此瀏覽器不支援全螢幕，請加入主畫面後開啟。')}
};
$('#all').onclick=()=>{
  const grid=element('div',null,'grid');
  grid.append(...trips.map(tile));
  modal('所有足跡',grid);
};
function action(title,handler,cls){
  const b=element('button',title,cls);
  b.type='button';
  b.onclick=handler;
  return b;
}
// Store the album index and its original files in the same IndexedDB transaction.
// Keep a local album separate from a pending Drive edit. Never persist OAuth tokens.
const device=(()=>{
  const revisions={};
  const dbName='travel360-albums:'+new URL('./',location.href).pathname;
  function open(){
    return new Promise((resolve,reject)=>{
      const r=indexedDB.open(dbName,1);
      r.onupgradeneeded=()=>{
        for(const name of ['local','pending'])r.result.createObjectStore(name);
      };
      r.onerror=()=>reject(r.error);
      r.onsuccess=()=>resolve(r.result);
    });
  }
  async function transaction(name,mode,run){
    const db=await open();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(name,mode);
        const store=tx.objectStore(name);
        let output,error;
        tx.oncomplete=()=>resolve(output);
        tx.onabort=()=>reject(error||tx.error||Error('儲存中斷'));
        const request=store.get('index');
        request.onsuccess=()=>{
          try{
            const last=request.result;
            if(mode==='readwrite'&&last?.rev!==revisions[name])
              throw Error('另一個分頁已更新相簿。請先匯出 ZIP，再重新開啟。');
            output=run(store,last);
          }catch(err){error=err;tx.abort()}
        };
      });
    }finally{db.close()}
  }
  async function readAlbum(name){
    const result=await transaction(name,'readonly',(store,last)=>{
      if(!last)return;
      const files=new Map();
      for(const path of last.paths){
        const r=store.get(path);
        r.onsuccess=()=>files.set(path,r.result);
      }
      return {last,files};
    });
    revisions[name]=result?.last.rev;
    return result;
  }
  async function write(name,index){
    const rev=crypto.randomUUID();
    const paths=[...new Set(trips.flatMap(drive.paths))].filter(p=>uploads.has(p));
    const record={list:trips,index,paths,rev,cloud:name==='pending'?drive.snapshot:null};
    await transaction(name,'readwrite',(store,last)=>{
      const keep=new Set(paths);
      for(const p of last?.paths||[])if(!keep.has(p))store.delete(p);
      for(const p of paths){
        const item=uploads.get(p);
        if(item.stored!==name||!last?.paths.includes(p))store.put(item.file,p);
      }
      store.put(record,'index');
    });
    revisions[name]=rev;
    for(const p of paths)uploads.get(p).stored=name;
  }
  async function clear(name){
    await transaction(name,'readwrite',store=>store.clear());
    delete revisions[name];
  }
  return {readAlbum,write,clear,exists:name=>!!revisions[name]};
})();
let localFailure=false;
function restoreDevice(name,data){
  const {last,files}=data;
  if([...files.values()].some(f=>!(f instanceof Blob)))throw Error('本機照片不完整');
  if(name==='pending')drive.resume(last.cloud);
  for(const item of uploads.values())URL.revokeObjectURL(item.url);
  uploads.clear();
  for(const [path,file] of files)uploads.set(path,{file,url:URL.createObjectURL(file),stored:name});
  trips=last.list;
  dirty=name==='pending';
  rebuild(last.index);
  if(dirty)notify('已開啟本機變更，請重新連線以同步至 Drive。');
}
async function storeChanges(i,autoSync=true,privateEdit=drive.saved||fresh||drive.pending){
  if(saving)return;
  saving=true;
  dirty=true;

  $('#close').disabled=true;
  modal('儲存中',element('small','正在將照片和旅程寫入此裝置…'));
  let failure;
  try{
    await device.write(privateEdit?'pending':'local',i);
    localFailure=false;
    dirty=privateEdit;
    if(navigator.storage?.persist)void navigator.storage.persist().catch(()=>{});
  }catch(err){localFailure=true;failure=err}
  finally{saving=false;$('#close').disabled=false}
  rebuild(i);
  if(failure){
    const why=failure.message?.startsWith('另一個')?failure.message:'請確認裝置空間及瀏覽器儲存權限。離開前請先匯出 ZIP。';
    modal('本機儲存失敗',element('small',why),action('重試儲存',()=>storeChanges(i,autoSync,privateEdit)),action('匯出完整網站 ZIP',exportSite));
    return;
  }
  if(autoSync&&drive.online&&privateEdit)await syncDrive();
  else if(autoSync&&drive.online)createPrivate();
  else notify(privateEdit?'已存到此裝置，尚未同步至 Drive':'已存到此裝置，下次以同一瀏覽器開啟即可查看。');
}

let saving=false,fresh=false;
function loadAlbum(list){
  for(const item of uploads.values())URL.revokeObjectURL(item.url);
  uploads.clear();
  dirty=false;
  trips=list;
  rebuild(0);
}
async function syncDrive(){
  if(saving)return;
  saving=true;
  const info=element('small','正在整理照片，請保持視窗開啟。');
  modal('同步到 Google Drive',info);
  $('#close').disabled=true;
  try{
    await drive.save(info);
    localFailure=false;
    if(device.exists('pending'))await device.clear('pending');
    dirty=false;
    panel.close();
    notify('已同步至 Google Drive');
  }catch(err){
    dirty=true;
    modal('尚未完成同步',element('small',err.message||'請檢查 Google 授權與網路。'),action('重新連線',()=>driveLogin()),action('匯出完整網站 ZIP',exportSite));
  }finally{saving=false;$('#close').disabled=false}
}
panel.oncancel=e=>{if(saving||$('#close').disabled)e.preventDefault()};
function createPrivate(){
  fresh=false;
  modal('建立私人相簿',element('small','此帳號尚無旅跡私人相簿。只會上傳你選擇的內容，這台裝置會快取已瀏覽的相片。'),
    action('從第一張私人照片開始',()=>{
      if(dirty&&!confirm('建立新相簿會取代本頁尚未儲存的變更。繼續嗎？'))return;
      fresh=true;edit(true);
    },'primary'),
    action('將目前 '+trips.length+' 站存入 Drive',syncDrive),
    action('從 ZIP 還原後再同步',openBackup));
}
$('#manage').onclick=()=>{
  fresh=false;
  const row=element('div',null,'row');
  row.append(action('編輯這一站',()=>edit(false)),action('＋ 新增足跡',()=>edit(true),'primary'));
  const items=[row];
  if(localFailure)items.push(action('尚未儲存 · 重試',()=>storeChanges(current)));
  if(!drive.active&&!localFailure)items.push(element('small',device.exists('local')?'本機相簿 · 僅保存在這個瀏覽器，尚未同步至 Drive。':'新增照片會保存在此裝置的瀏覽器。請定期備份。'));
  if(drive.active){
    items.push(element('small',drive.online?'已連線 · 編輯後自動同步。移除足跡不會刪除 Drive 中的原圖。':'本機快取 · 請重新連線以同步變更。'));
    if(drive.online)items.push(action(drive.saved||dirty?'立即同步':'建立私人相簿',drive.saved||dirty?syncDrive:createPrivate));
    items.push(action('重新連線並讀取雲端相簿',()=>driveLogin()),action('登出並清除此裝置的私人快取',async()=>{
      if(dirty&&!confirm('登出會刪除此裝置尚未同步的私人相簿變更。確定登出？'))return;
      if(device.exists('pending'))await device.clear('pending');
      cloudShare.logout();await drive.logout();dirty=false;location.reload();
    }));
  }else{
    items.push(action('連線 Google Drive 私人相簿',()=>driveLogin(),'primary'));
    if(drive.offline)items.push(action('開啟此裝置的私人快取',()=>{
      if(dirty&&!confirm('確定取代目前變更？'))return;
      try{if(drive.restore())loadAlbum(drive.list)}catch{notify('請重新連線')}
    }));
  }
  items.push(action('備份 ZIP 到 Google 雲端硬碟',prepareDrive),action('從備份開啟相簿',openBackup),action('匯出完整網站 ZIP',exportSite));
  modal('管理相簿',...items);
};
function saveFile(file,suffix=''){
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[file.type];
  if(!ext)throw Error('請選擇 JPG、PNG 或 WebP 照片。');
  const path='./photos/'+Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(16)).join('')+suffix+'.'+ext;
  uploads.set(path,{file,url:URL.createObjectURL(file)});
  return path;
}
async function prepare(file){
  const photo=saveFile(file),img=new Image();
  img.src=source(photo);
  await img.decode();
  if(img.naturalWidth!==2*img.naturalHeight)throw Error('請使用長寬比為 2:1 的完整全景照片。');
  return {photo,thumb:await derivative(img,400),preview:await derivative(img,2048)};
}
async function derivative(img,width){
  const c=element('canvas');
  c.width=width;c.height=width/2;
  c.getContext('2d').drawImage(img,0,0,width,width/2);
  return saveFile(await new Promise(r=>c.toBlob(r,'image/jpeg',width===400 ? .91 : .84)),'-'+width);
}
async function makePreview(blob){
  const img=new Image();
  img.src=URL.createObjectURL(blob);
  try{await img.decode();return await derivative(img,2048)}
  finally{URL.revokeObjectURL(img.src)}
}
function edit(add){
  const t=add?{yaw:0,pitch:0,hfov:100,hotspots:[]}:trips[current];
  const form=$('#editor').content.firstElementChild.cloneNode(true),fields=form.elements;
  modal(add?'新增足跡':'編輯這一站',form);
  for(const key of ['title','place','date','mood'])fields.namedItem(key).value=t[key]||'';
  fields.file.required=add;
  $('form small').textContent=drive.online?'先存到此裝置，再同步至 Google Drive。':'儲存在此裝置的瀏覽器。清除網站資料會移除本機照片，請定期備份。';
  $('#view').hidden=add;
  $('#remove').hidden=add||trips.length===1;
  $('#remove').onclick=async()=>{
    if(confirm('從相簿移除這一站？')){
      trips.splice(current,1);
      await storeChanges(Math.min(current,trips.length-1));
    }
  };
  const hs=[...t.hotspots];
  if(!add){
    function refresh(){
      $('#spots').replaceChildren(...hs.map((h,i)=>action('移除特寫 · '+h.title,()=>{
        hs.splice(i,1);refresh();
      })));
    }
    refresh();
    $('#spots').insertAdjacentHTML('afterend','<label>新增畫面中心特寫<input name="detail" type="file" accept="image/jpeg,image/png,image/webp"><input name="caption" placeholder="特寫名稱" maxlength="50"></label>');
  }
  form.onsubmit=async e=>{
    e.preventDefault();
    e.submitter.disabled=true;
    e.submitter.textContent='正在處理照片…';
    $('#close').disabled=true;
    $('#remove').disabled=true;
    try{
      const updated={...t,hotspots:hs};
      for(const key of ['title','place','date','mood'])updated[key]=fields.namedItem(key).value;
      if(fields.view.checked)Object.assign(updated,position());
      if(fields.file.files.length)Object.assign(updated,await prepare(fields.file.files[0]));
      if(fields.detail?.files.length){
        const {yaw,pitch}=position();
        hs.push({yaw,pitch,title:fields.caption.value||updated.title,photo:saveFile(fields.detail.files[0])});
      }
      if(add&&fresh){trips=[updated]}
      else if(add)trips.push(updated);
      else trips[current]=updated;
      await storeChanges(add?trips.length-1:current);
      fresh=false;
    }catch(err){alert(err.message)}
    finally{
      e.submitter.disabled=false;e.submitter.textContent='儲存變更';
      $('#remove')?.removeAttribute('disabled');
      $('#close').disabled=false;
    }
  };
}
async function read(path){
  const res=await fetch(path);
  if(!res.ok)throw Error(path);
  return res;
}
async function packAlbum(b){
    const assets=new Set(['index.html','style.css','app.js','drive.js','share.js','cloud-share.js','vendor/peerjs.js','vendor/peerjs.LICENSE','sw.js','manifest.json','icon-192.png','icon-512.png','vendor/pannellum.js','vendor/pannellum.css','vendor/pannellum.LICENSE','vendor/fflate.js','vendor/fflate.LICENSE'].map(p=>'./'+p));
    for(const t of trips)for(const p of drive.paths(t))assets.add(p);
    const files={'data/trips.json':fflate.strToU8(JSON.stringify(trips,null,2))};
    let i=0;
    for(const path of assets){
      b.textContent='正在打包 '+(++i)+' / '+assets.size;
      const data=path.startsWith('./photos/')?await asset(path):await read(path);
      files[path.slice(2)]=new Uint8Array(await data.arrayBuffer());
    }
    return new File([fflate.zipSync(files,{level:0})],'travel-360-'+new Date().toISOString().slice(0,19).replaceAll(':','-')+'.zip',{type:'application/zip'});
}
function download(file){
  const a=element('a');
  a.download=file.name;
  a.href=URL.createObjectURL(file);
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
async function exportSite(e){
  const b=e.currentTarget;
  b.disabled=true;
  try{
    download(await packAlbum(b));
    if(!drive.active)dirty=false;
  }catch{alert('打包失敗，請檢查網路、檔案路徑和可用記憶體。')}
  finally{b.disabled=false;b.textContent='匯出完整網站 ZIP'}
}
window.onbeforeunload=e=>{if(localFailure||saving||$('#close').disabled){e.preventDefault();e.returnValue=''}};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>notify('無法啟用離線快取'));
$('#share').onclick=cloudShare.menu;
addEventListener('hashchange',()=>{
  if(location.hash==='#google'&&!cloudShare.guest&&!sharing.guest&&!saving&&trips.length)cloudShare.login();
});
async function startup(){
  if(cloudShare.guest)return cloudShare.join();
  if(sharing.guest)return sharing.join();
  let pending,local;
  try{
    pending=await device.readAlbum('pending');
    if(pending){
      restoreDevice('pending',pending);
      if(location.hash==='#google')cloudShare.login();
      return;
    }
    local=await device.readAlbum('local');
    if(local)restoreDevice('local',local);
  }catch{
    notify('無法讀取本機相簿，請檢查瀏覽器的網站儲存權限。',9000);
  }
  if(!trips.length){
    trips=await (await read('./data/trips.json')).json();
    rebuild(0);
  }
  if(location.hash==='#google')return cloudShare.login();
  if(drive.offline){
    modal('開啟旅跡',action('連線 Google Drive 私人相簿',()=>driveLogin(),'primary'),
      action('開啟此裝置的私人快取',()=>{
        try{if(drive.restore())loadAlbum(drive.list)}catch{alert('快取無法開啟，請重新連線。')}
      }),action(local?'開啟本機相簿':'瀏覽示範相簿',()=>panel.close()));
  }
}
startup().catch(()=>notify('相簿無法開啟，請確認 data/trips.json 與網站連線。',30000));

// Drive backups are snapshots. No private file or credential is sent to GitHub.
async function prepareDrive(e){
  const b=e.currentTarget;
  b.disabled=true;
  let file;
  try{file=await packAlbum(b)}
  catch{alert('備份打包失敗，請檢查網路和裝置可用記憶體。');return}
  finally{b.disabled=false;b.textContent='備份 ZIP 到 Google 雲端硬碟'}
  if(!panel.open||!b.isConnected)return;
  const info=element('small','備份含原圖、特寫與旅程資料，共 '+(file.size/1048576).toFixed(1)+' MB。請在分享或儲存視窗選擇 Google 雲端硬碟，並確認上傳完成。');
  const choices=[info];
  function option(label,save){
    choices.push(action(label,async()=>{
      try{
        await save();
        info.textContent='請在 Google 雲端硬碟確認已存入 '+file.name;
      }catch(err){if(err.name!=='AbortError')info.textContent='此裝置無法使用這個方式，請改用下載後上傳。'}
    }));
  }
  if(navigator.canShare?.({files:[file]}))option('分享檔案至 Drive',()=>navigator.share({files:[file]}));
  if(window.showSaveFilePicker)option('另存到電腦的 Drive 同步資料夾',async()=>{
    const handle=await showSaveFilePicker({suggestedName:file.name});
    const writer=await handle.createWritable();
    await writer.write(file);
    await writer.close();
  });
  option('下載 ZIP 後自行上傳',()=>download(file));
  const link=element('a','開啟 Google 雲端硬碟 ↗');
  link.href='https://drive.google.com/drive/my-drive';
  link.target='_blank';
  link.rel='noopener noreferrer';
  choices.push(link,action('直接上傳至 Drive（Google 授權）',()=>driveLogin(file)));
  modal('儲存到 Google 雲端硬碟',...choices);
}
const clientKey='travel360:'+location.pathname+':client';
function driveLogin(file,publish){
  const input=element('input');
  input.placeholder='…apps.googleusercontent.com';
  input.value=localStorage.getItem(clientKey)||'';
  const label=element('label','Google OAuth 網頁用戶端 ID');
  label.append(input);
  const info=element('small','在 Google Cloud 啟用 Drive API，將 '+location.origin+' 加入已授權的 JavaScript 來源。只填公開用戶端 ID，不要填密鑰。此功能只要求 drive.file 權限，登入後會在這台裝置快取私人相簿。');
  const help=element('a','查看 Google 登入設定步驟 ↗');
  help.href='https://github.com/Gene12030920/travel-360#google-drive';
  help.target='_blank';
  help.rel='noopener noreferrer';
  if(publish)info.textContent='只會上傳選取的加密副本，授予知道連結的任何人讀取權限。不會公開私人資料夾。';
  const start=action(publish?'登入並發布分享檔':file?'登入 Google 並儲存 ZIP':'登入 Google 並開啟相簿',()=>{
    const id=input.value.trim();
    if(!/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)){
      info.textContent='請填寫有效的 Google OAuth 網頁用戶端 ID。';return;
    }
    localStorage.setItem(clientKey,id);
    start.disabled=true;
    function fail(){
      start.disabled=false;
      info.textContent='未確認備份成功。請檢查 Google 授權、網路、雲端容量與是否已有同名檔案。';
    }
    try{
      google.accounts.oauth2.initTokenClient({
        client_id:id,scope:'https://www.googleapis.com/auth/drive.file',
        include_granted_scopes:false,error_callback:fail,
        callback:async result=>{
          if(!result.access_token||!panel.open||!start.isConnected)return fail();
          try{
            if(publish){await publish(result.access_token,info);return}
            if(!file){
              saving=true;
              $('#close').disabled=true;
              info.textContent='正在讀取 Google Drive…';
              let mode;
              try{mode=await drive.connect(result.access_token)}
              finally{saving=false;$('#close').disabled=false}
              if(mode==='open'){
                if(device.exists('pending'))await device.clear('pending');
                loadAlbum(drive.list);
              }
              if(mode==='new')createPrivate();
              if(mode==='retry')await syncDrive();
              if(mode==='cancel')panel.close();
              return;
            }
            const saved=await uploadDrive(file,result.access_token,info);
            if(!start.isConnected||!panel.open)return;
            if(!drive.active)dirty=false;
            const link=element('a','在 Google 雲端硬碟查看備份 ↗');
            link.href='https://drive.google.com/file/d/'+encodeURIComponent(saved.id)+'/view';
            link.target='_blank';
            link.rel='noopener noreferrer';
            modal('已儲存到 Google 雲端硬碟',element('small',file.name),link);
          }catch(err){fail();if(!file)info.textContent=err.message}
        }
      }).requestAccessToken({prompt:'select_account'});
    }catch{fail()}
  },'primary');
  modal(publish?'發布雲端副本':file?'Google 直接上傳':'連線私人相簿',label,info,help,start);
  if(!window.google?.accounts?.oauth2){
    start.disabled=true;
    const script=element('script');
    script.src='https://accounts.google.com/gsi/client';
    script.onload=()=>start.disabled=false;
    script.onerror=()=>info.textContent='無法載入 Google 登入服務，請檢查網路。';
    document.head.append(script);
  }
}
async function uploadDrive(file,token,info,folder){
  const auth={Authorization:'Bearer '+token};
  const init=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size',{
    method:'POST',headers:{...auth,'Content-Type':'application/json','X-Upload-Content-Type':file.type,'X-Upload-Content-Length':String(file.size)},
    body:JSON.stringify({name:file.name,mimeType:file.type,parents:folder?[folder]:undefined})
  });
  const session=init.headers.get('Location');
  if(!init.ok||!session||new URL(session).origin!=='https://www.googleapis.com')throw Error();
  for(let offset=0;offset<file.size;){
    info.textContent='正在上傳 '+Math.floor(100*offset/file.size)+'%，請保持視窗開啟。';
    const end=Math.min(offset+8*1024*1024,file.size);
    const res=await fetch(session,{method:'PUT',headers:{...auth,'Content-Type':file.type,
      'Content-Range':'bytes '+offset+'-'+(end-1)+'/'+file.size},body:file.slice(offset,end)});
    if(res.ok){
      const result=await res.json();
      if(!result.id||Number(result.size)!==file.size)throw Error();
      return result;
    }
    const range=/^bytes=0-(\d+)$/.exec(res.headers.get('Range'));
    if(res.status!==308||!range||Number(range[1])+1!==end)throw Error();
    offset=end;
  }
  throw Error();
}
function openBackup(){
  const input=element('input');
  input.type='file';
  input.accept='.zip,application/zip';
  const info=element('small','請從 Google 雲端硬碟或本機選擇旅跡 ZIP。如果看不到 Drive，請先下載備份。開啟後會儲存在此裝置，取代目前相簿。');
  modal('從備份開啟相簿',info,input);
  input.onchange=async()=>{
    if(!input.files.length||(!drive.saved&&device.exists('local')&&!confirm('備份會取代目前本機相簿，確定繼續？'))||drive.saved&&!confirm("還原會替換本頁相簿。下一次同步將更新雲端版本，繼續嗎？")||dirty&&!confirm('開啟備份將取代尚未儲存的變更，確定繼續？'))return;
    input.disabled=true;
    try{
      const album=await decodeAlbum(input.files[0]);
      if(!panel.open||!input.isConnected)return;
      for(const item of uploads.values())URL.revokeObjectURL(item.url);
      uploads.clear();
      for(const [path,file] of album.images)uploads.set(path,{file,url:URL.createObjectURL(file)});
      trips=album.list;
      // A restored path may have different bytes from an existing cloud image.
      if(drive.active){
        const renamed=new Map();
        function unique(p){
          if(!renamed.has(p))renamed.set(p,saveFile(album.images.get(p)));
          return renamed.get(p);
        }
        for(const t of trips){
          t.photo=unique(t.photo);t.thumb=unique(t.thumb);
          if(t.preview)t.preview=unique(t.preview);
          for(const h of t.hotspots)h.photo=unique(h.photo);
        }
      }
      await storeChanges(0,false);
    }catch{info.textContent='備份格式不符或相片不完整，請選擇旅跡匯出的 ZIP。'}
    finally{input.disabled=false}
  };
}
// Only read the stored photos and data. Never execute code supplied by a ZIP.
async function decodeAlbum(file){
  const files=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:entry=>
    entry.compression===0&&entry.size===entry.originalSize&&
    (entry.name==='data/trips.json'||/^photos\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(entry.name))});
  const list=JSON.parse(fflate.strFromU8(files['data/trips.json']));
  const images=new Map();
  function add(path){
    if(typeof path!=='string'||!/^\.\/photos\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(path))throw Error();
    if(images.has(path))return;
    const data=files[path.slice(2)];
    if(!data?.length)throw Error();
    const ext=path.split('.').pop().toLowerCase();
    images.set(path,new Blob([data],{type:'image/'+(ext==='jpg'?'jpeg':ext)}));
  }
  if(!Array.isArray(list)||!list.length)throw Error();
  for(const t of list){
    if(![t.place,t.mood,t.date,t.title].every(x=>typeof x==='string')||
      ![t.yaw,t.pitch,t.hfov].every(Number.isFinite)||t.hfov<=0||!Array.isArray(t.hotspots))throw Error();
    add(t.photo);
    add(t.thumb);
    if(t.preview)add(t.preview);
    for(const h of t.hotspots){
      if(typeof h.title!=='string'||![h.yaw,h.pitch].every(Number.isFinite))throw Error();
      add(h.photo);
    }
  }
  return {images,list};
}
