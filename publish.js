'use strict';
const publication=(()=>{
  const pages=!!document.querySelector('meta[name="travel-host"]');
  const owner=pages&&location.pathname==='/admin'&&!!document.querySelector('meta[name="travel-owner"]');
  const local=!pages&&['#local','#google','#google-setup'].includes(location.hash);
  const visitor=!owner&&!local;
  const home=new URL('./',location.href).href;
  async function api(route,body){
    const options={cache:'no-store',redirect:'error'};
    if(body)Object.assign(options,{method:'PUT',headers:{
      'X-Travel-Action':'publish','Content-Type':body instanceof Blob?'image/jpeg':'application/json'
    },body:body instanceof Blob?body:JSON.stringify(body)});
    const r=await fetch('./admin/'+route,options);
    if(!r.headers.get('content-type')?.includes('application/json'))throw Error('請重新登入管理頁。');
    const data=await r.json();
    if(!r.ok)throw Error(data.error||'無法發布，請檢查登入或用量。');
    return data;
  }
  async function hash(data){
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',data)),n=>n.toString(16).padStart(2,'0')).join('');
  }
  // Always render a fresh JPEG to avoid copying GPS metadata or original bytes.
  async function jpeg(path,maxWidth){
    const img=new Image();
    img.src=URL.createObjectURL(await asset(path));
    try{
      await img.decode();
      const c=element('canvas');
      const scale=Math.min(1,maxWidth/img.naturalWidth,2048/img.naturalHeight);
      c.width=Math.max(1,Math.round(img.naturalWidth*scale));
      c.height=Math.max(1,Math.round(img.naturalHeight*scale));
      c.getContext('2d').drawImage(img,0,0,c.width,c.height);
      const blob=await new Promise(resolve=>c.toBlob(resolve,'image/jpeg',0.9));
      if(!blob)throw Error('預覽建立失敗');
      return blob;
    }finally{URL.revokeObjectURL(img.src)}
  }
  function link(){
    const input=element('input');
    input.value=home;input.readOnly=true;input.setAttribute('aria-label','公開網址');
    const copy=action('複製相簿網址',async()=>{
      try{await navigator.clipboard.writeText(home);copy.textContent='已複製'}
      catch{input.select();copy.textContent='請複製上方網址'}
    },'primary');
    const buttons=[input,copy];
    if(navigator.share)buttons.push(action('傳送給朋友',()=>navigator.share({title:'旅跡',url:home}).catch(()=>{})));
    modal('分享公開相簿',element('small','知道網址的人可以觀看已發布的場景，無需登入。'),...buttons);
  }
  async function publish(){
    if(!owner||saving)return;
    const status=element('small','正在核對首頁清單…');
    modal('發布到首頁',status);
    let previous;
    try{previous=await api('index')}
    catch(e){status.textContent=e.message;return}
    if(!panel.open||!status.isConnected)return;
    const known=new Map(previous.list.map(s=>[s.id,s]));
    const items=await Promise.all(trips.map(async t=>({
      id:await hash(new TextEncoder().encode(t.photo)),t
    })));
    if(!panel.open||!status.isConnected)return;
    const box=element('div',null,'shareList');
    const available=drive.online&&drive.saved&&!dirty&&!localFailure;
    for(const it of items){
      const label=element('label'),check=element('input');
      check.type='checkbox';
      check.checked=known.has(it.id);
      check.disabled=!available;
      label.append(check,document.createTextNode(it.t.title+' · '+it.t.date));
      box.append(label);it.check=check;
    }
    status.textContent=available?'只有勾選的場景會出現在首頁。地點、日期、心情、預覽和特寫副本會公開，原始檔留在 Drive。':'發布新場景前，請先連線私人 Google Drive 相簿並完成同步。';
    const commit=async clear=>{
      const selected=clear?[]:items.filter(it=>it.check.checked);
      const withdrawn=previous.list.filter(old=>!selected.some(s=>s.id===old.id));
      if(!confirm('首頁將顯示 '+selected.length+' 站，撤下 '+withdrawn.length+' 站。任何人都能觀看已發布內容。確定更新？'))return;
      saving=true;$('#close').disabled=true;
      modal('更新公開相簿',status);
      try{
        const list=[];
        const seen=new Set(previous.list.flatMap(s=>[s.thumb,s.photo,...s.hotspots.map(h=>h.photo)]));
        async function put(path,width){
          const blob=await jpeg(path,width);
          const key=await hash(await blob.arrayBuffer());
          if(!seen.has(key)){await api('image/'+key,blob);seen.add(key)}
          return key;
        }
        for(const {id,t} of selected){
          status.textContent='正在處理 '+(list.length+1)+' / '+selected.length+' 站…';
          const {title,place,date,mood,yaw,pitch,hfov}=t;
          const old=known.get(id);
          const thumb=old?.thumb||await put(t.thumb,400);
          const photo=old?.photo||await put(t.preview||t.photo,2048);
          const hotspots=[];
          for(const h of t.hotspots){
            hotspots.push({title:h.title,pitch:h.pitch,yaw:h.yaw,photo:await put(h.photo,1280)});
          }
          list.push({id,title,place,date,mood,yaw,pitch,hfov,thumb,photo,hotspots});
        }
        await api('index',{version:previous.version,list});
        modal('已更新公開相簿',element('small','共 '+list.length+' 站。各地快取更新可能需要幾分鐘。'),action('複製公開網址',link),action('查看首頁',()=>location.assign(home),'primary'));
      }catch(e){
        modal('未確認發布成功',element('small',e.message||'請檢查網路及登入狀態。'),action('重新核對清單',publish));
      }finally{saving=false;$('#close').disabled=false}
    };
    const buttons=available?[action('更新公開相簿',()=>commit(false),'primary')]:[action('連線私人相簿',()=>driveLogin())];
    if(previous.list.length)buttons.push(action('撤下所有公開場景',()=>commit(true)));
    modal('發布到首頁',status,box,...buttons);
  }
  async function show(){
    $('#share').hidden=false;
    $('#share').onclick=link;
    let data;
    if(pages){
      const res=await fetch('./gallery/index',{cache:'no-store'});
      if(!res.ok)throw Error();
      data=await res.json();
    }
    trips=data?.list||await (await read('./data/trips.json')).json();
    if(!trips.length){
      $('#all').hidden=true;
      $('#controls').hidden=true;
      $('footer').hidden=true;
      $('h1').textContent='尚無公開足跡';
      $('#place').hidden=true;$('time').hidden=true;
      return;
    }
    rebuild(0);
  }
  return {visitor,owner,pages,local,show,link,publish};
})();
