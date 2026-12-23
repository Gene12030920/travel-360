'use strict';
const $ = s => document.querySelector(s);
const paths = {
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
// A first visit can start downloading the panorama before a worker controls the page.
async function firstVisitPhoto(path,signal){
  const response=await fetch(path,{signal});
  if(!response.ok)throw Error(path);
  const copy=response.clone();
  navigator.serviceWorker.ready.then(async registration=>{
    const cache=await caches.open('travel:'+registration.scope+'|v2');
    await cache.put(path,copy);
  }).catch(()=>{});
  return URL.createObjectURL(await response.blob());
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
panel.onclick=e=>{if(e.target===panel && !panel.matches(':hover')) panel.close()};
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
      img.src=source(h.photo);
      modal(h.title,img);
    };
  }};
}
function tile(t,i){
  const b=element('button',null,'tile'),img=new Image();
  img.alt='';
  img.src=source(t.thumb);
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
  const used=new Set(trips.flatMap(x=>[x.photo,x.thumb,...x.hotspots.map(h=>h.photo)]));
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
  // Display the small image while the viewer fetches only the selected original.
  const preview=element('div',null,'layer ready'),layer=element('div',null,'layer');
  preview.style.backgroundImage='url("'+encodeURI(source(t.thumb))+'")';
  preview.style.backgroundSize=360/view.hfov*100+'% auto';
  preview.style.backgroundPosition=50+view.yaw/(360-view.hfov)*100+'% 50%';
  $('#stage').replaceChildren(preview,layer);
  let panorama=source(t.photo);
  let temporary=false;
  if(navigator.serviceWorker&&!navigator.serviceWorker.controller&&!uploads.has(t.photo)){
    try{
      panorama=await firstVisitPhoto(t.photo,signal);
      temporary=true;
      signal.addEventListener('abort',()=>URL.revokeObjectURL(panorama));
    }catch{
      if(signal.aborted)return;
      notify('無法下載原圖，請檢查連線。');
      return;
    }
  }
  if(signal.aborted){
    if(temporary)URL.revokeObjectURL(panorama);
    return;
  }
  const v=viewer=pannellum.viewer(layer,{
    type:'equirectangular',panorama,autoLoad:true,showControls:false,
    ignoreGPanoXMP:true,minHfov:15,maxHfov:125,...view,hotSpots:t.hotspots.map(hotspot)
  });
  v.on('load',()=>{
    if(temporary)URL.revokeObjectURL(panorama);
    if(v===viewer)layer.classList.add('ready');
  });
  v.on('error',()=>{
    if(v!==viewer)return;
    preview.style.backgroundImage='url("'+encodeURI(source(t.photo))+'"),'+preview.style.backgroundImage;
    notify('無法開啟全景，顯示平面預覽。請檢查網路或 WebGL 支援。',6500);
  });
  layer.addEventListener('pointerdown',()=>rotate(false),true);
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
$('#manage').onclick=()=>{
  const row=element('div',null,'row');
  row.append(action('編輯這一站',()=>edit(false)),action('＋ 新增足跡',()=>edit(true),'primary'));
  modal('管理相簿',row,element('small','先拖曳全景到喜歡的視角，就能在編輯時設定開場畫面，或在畫面中心加入特寫。變更僅保留到本頁關閉。'),action('儲存到 Google 雲端硬碟',prepareDrive,'primary'),action('從備份開啟相簿',openBackup),action('匯出完整網站 ZIP',exportSite));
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
  const c=element('canvas');
  c.width=400;
  c.height=200;
  c.getContext('2d').drawImage(img,0,0,400,200);
  const thumb=saveFile(await new Promise(r=>c.toBlob(r,'image/jpeg',.91)),'-400');
  return {photo,thumb};
}
function edit(add){
  const t=add?{yaw:0,pitch:0,hfov:100,hotspots:[]}:trips[current];
  const form=$('#editor').content.firstElementChild.cloneNode(true),fields=form.elements;
  modal(add?'新增足跡':'編輯這一站',form);
  for(const key of ['title','place','date','mood'])fields.namedItem(key).value=t[key]||'';
  fields.file.required=add;
  $('#view').hidden=add;
  $('#remove').hidden=add||trips.length===1;
  $('#remove').onclick=()=>{
    if(confirm('從相簿移除這一站？')){
      trips.splice(current,1);
      dirty=true;
      rebuild(Math.min(current,trips.length-1));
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
    try{
      const updated={...t,hotspots:hs};
      for(const key of ['title','place','date','mood'])updated[key]=fields.namedItem(key).value;
      if(fields.view.checked)Object.assign(updated,position());
      if(fields.file.files.length)Object.assign(updated,await prepare(fields.file.files[0]));
      if(fields.detail?.files.length){
        const {yaw,pitch}=position();
        hs.push({yaw,pitch,title:fields.caption.value||updated.title,photo:saveFile(fields.detail.files[0])});
      }
      if(add)trips.push(updated);
      else trips[current]=updated;
      dirty=true;
      rebuild(add?trips.length-1:current);
      notify('已暫存，請到管理相簿儲存到雲端或匯出 ZIP');
    }catch(err){alert(err.message)}
    finally{e.submitter.disabled=false}
  };
}
async function read(path){
  const res=await fetch(path);
  if(!res.ok)throw Error(path);
  return res;
}
async function packAlbum(b){
    const assets=new Set(['index.html','style.css','app.js','sw.js','manifest.json','icon-192.png','icon-512.png','vendor/pannellum.js','vendor/pannellum.css','vendor/pannellum.LICENSE','vendor/fflate.js','vendor/fflate.LICENSE'].map(p=>'./'+p));
    for(const t of trips)for(const p of [t.photo,t.thumb,...t.hotspots.map(h=>h.photo)])assets.add(p);
    const files={'data/trips.json':fflate.strToU8(JSON.stringify(trips,null,2))};
    let i=0;
    for(const path of assets){
      b.textContent='正在打包 '+(++i)+' / '+assets.size;
      const data=uploads.get(path)?.file||await read(path);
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
    dirty=false;
  }catch{alert('打包失敗，請檢查網路、檔案路徑和可用記憶體。')}
  finally{b.disabled=false;b.textContent='匯出完整網站 ZIP'}
}
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>notify('無法啟用離線快取'));
read('./data/trips.json').then(r=>r.json()).then(data=>{
  trips=data;
  rebuild(0);
}).catch(()=>notify('相簿無法開啟，請確認 data/trips.json 與網站連線。',30000));

// Drive backups are snapshots. No private file or credential is sent to GitHub.
async function prepareDrive(e){
  const b=e.currentTarget;
  b.disabled=true;
  let file;
  try{file=await packAlbum(b)}
  catch{alert('備份打包失敗，請檢查網路和裝置可用記憶體。');return}
  finally{b.disabled=false;b.textContent='儲存到 Google 雲端硬碟'}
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
function driveLogin(file){
  const input=element('input');
  input.placeholder='…apps.googleusercontent.com';
  input.value=localStorage.getItem(clientKey)||'';
  const label=element('label','Google OAuth 網頁用戶端 ID');
  label.append(input);
  const info=element('small','在 Google Cloud 啟用 Drive API，將 '+location.origin+' 加入已授權的 JavaScript 來源。只填公開用戶端 ID，不要填密鑰。此功能只要求 drive.file 權限，每次會在「我的雲端硬碟」新增一份 ZIP。');
  const start=action('登入 Google 並儲存',()=>{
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
            const saved=await uploadDrive(file,result.access_token,info);
            if(!start.isConnected||!panel.open)return;
            dirty=false;
            const link=element('a','在 Google 雲端硬碟查看備份 ↗');
            link.href='https://drive.google.com/file/d/'+encodeURIComponent(saved.id)+'/view';
            link.target='_blank';
            link.rel='noopener noreferrer';
            modal('已儲存到 Google 雲端硬碟',element('small',file.name),link);
          }catch{fail()}
        }
      }).requestAccessToken({prompt:'select_account'});
    }catch{fail()}
  },'primary');
  modal('Google 直接上傳',label,info,start);
  if(!window.google?.accounts?.oauth2){
    start.disabled=true;
    const script=element('script');
    script.src='https://accounts.google.com/gsi/client';
    script.onload=()=>start.disabled=false;
    script.onerror=()=>info.textContent='無法載入 Google 登入服務，請檢查網路。';
    document.head.append(script);
  }
}
async function uploadDrive(file,token,info){
  const auth={Authorization:'Bearer '+token};
  const init=await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,size',{
    method:'POST',headers:{...auth,'Content-Type':'application/json','X-Upload-Content-Type':file.type,'X-Upload-Content-Length':String(file.size)},
    body:JSON.stringify({name:file.name,mimeType:file.type})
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
  const info=element('small','請從 Google 雲端硬碟或本機選擇旅跡 ZIP。如果看不到 Drive，請先下載備份。開啟後只會替換目前分頁的相簿。');
  modal('從備份開啟相簿',info,input);
  input.onchange=async()=>{
    if(!input.files.length||dirty&&!confirm('開啟備份將取代尚未儲存的變更，確定繼續？'))return;
    input.disabled=true;
    try{
      const album=await decodeAlbum(input.files[0]);
      if(!panel.open||!input.isConnected)return;
      for(const item of uploads.values())URL.revokeObjectURL(item.url);
      uploads.clear();
      for(const [path,file] of album.images)uploads.set(path,{file,url:URL.createObjectURL(file)});
      trips=album.list;
      dirty=false;
      rebuild(0);
      notify('已開啟備份，共 '+trips.length+' 站');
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
    for(const h of t.hotspots){
      if(typeof h.title!=='string'||![h.yaw,h.pitch].every(Number.isFinite))throw Error();
      add(h.photo);
    }
  }
  return {images,list};
}
