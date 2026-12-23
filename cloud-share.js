'use strict';
// A static share consists of an encrypted index followed by independently
// encrypted images. Range requests let the viewer skip unselected originals.
const cloudShare=(()=>{
  const guest=location.hash.startsWith('#album=');
  const root=new URL('./',location.href);
  const historyKey='travel360:shares:'+root.pathname;
  const enc=new TextEncoder();
  const idPattern=/^[\w-]{8,160}$/;
  const keyPattern=/^[\w-]{43}$/;
  const browserPattern=/^AIza[\w-]{35}$/;
  const magic='T360V001';
  const maxIndex=4*1024*1024;
  let reader;
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  function encode(data){
    return btoa(String.fromCharCode(...data)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
  }
  function decode(text){
    return Uint8Array.from(atob(text.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0));
  }
  const aes=bytes=>crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
  const params=(iv,slot)=>({name:'AES-GCM',iv,additionalData:enc.encode(magic+':'+slot)});
  async function seal(key,bytes,slot){
    const iv=random(12);
    return new Blob([iv,await crypto.subtle.encrypt(params(iv,slot),key,bytes)]);
  }
  async function unseal(key,bytes,slot){
    return crypto.subtle.decrypt(params(bytes.slice(0,12),slot),key,bytes.slice(12));
  }
  async function build(selected,original,status){
    const bytes=random(32),key=await aes(bytes);
    const parts=[],images=[],list=[];
    let offset=0;
    async function add(blob){
      const id=String(parts.length);
      if(!/^image\/(jpeg|png|webp)$/i.test(blob.type))throw Error('請使用 JPG、PNG 或 WebP 相片。');
      const part=await seal(key,await blob.arrayBuffer(),id);
      parts.push(part);
      images.push({offset,size:part.size,type:blob.type});
      offset+=part.size;
      return id;
    }
    for(const t of selected){
      status.textContent='正在加密第 '+(list.length+1)+' / '+selected.length+' 站…';
      const {title,place,date,mood,pitch,yaw,hfov}=t;
      const thumb=await add(await asset(t.thumb));
      const previewPath=t.preview||await makePreview(await asset(t.photo));
      const preview=await add(await asset(previewPath));
      const photo=original?await add(await asset(t.photo)):preview;
      const hotspots=[];
      if(original)for(const h of t.hotspots){
        hotspots.push({title:h.title,pitch:h.pitch,yaw:h.yaw,photo:await add(await asset(h.photo))});
      }
      list.push({title,place,date,mood,pitch,yaw,hfov,thumb,preview:original?preview:null,photo,hotspots});
    }
    const index=await seal(key,enc.encode(JSON.stringify({images,list})),'index');
    if(index.size>maxIndex)throw Error('場景過多，請分批分享。');
    const header=new Uint8Array(12);
    header.set(enc.encode(magic));
    new DataView(header.buffer).setUint32(8,index.size);
    const id=crypto.randomUUID();
    const file=new File([header,index,...parts],'album-'+id+'.bin',{type:'application/octet-stream'});
    return {file,secret:encode(bytes),id,count:list.length};
  }
  function source(code){
    const [kind,id,secret,browser,resource,...other]=code.split('.');
    if(!keyPattern.test(secret)||!idPattern.test(id)||other.length)throw Error();
    let url;
    const headers={};
    if(kind==='p'&&!browser&&!resource){
      url=new URL('./album-'+id+'.bin',root);
    }else if(kind==='g'&&browserPattern.test(browser)){
      url=new URL('https://www.googleapis.com/drive/v3/files/'+id);
      url.searchParams.set('alt','media');
      url.searchParams.set('key',browser);
      if(resource){
        if(!idPattern.test(resource))throw Error();
        headers['X-Goog-Drive-Resource-Keys']=id+'/'+resource;
      }
    }else throw Error();
    let full;
    async function range(start,length,signal){
      const end=start+length-1;
      if(!full){
        const r=await fetch(url,{headers:{...headers,Range:'bytes='+start+'-'+end},cache:'no-store',credentials:'omit',signal});
        if(r.status===206){
          const data=await r.arrayBuffer();
          if(data.byteLength!==length)throw Error();
          return data;
        }
        if(r.status!==200)throw Error();
        full=await r.blob();
      }
      if(full.size<=end)throw Error();
      return full.slice(start,end+1).arrayBuffer();
    }
    async function open(){
      const key=await aes(decode(secret));
      const header=await range(0,12);
      const size=new DataView(header).getUint32(8);
      if(new TextDecoder().decode(header.slice(0,8))!==magic||size<29||size>maxIndex)throw Error();
      const base=12+size;
      const bytes=await unseal(key,await range(12,size),'index');
      const {list,images}=JSON.parse(new TextDecoder().decode(bytes));
      if(!Array.isArray(list)||!list.length||!Array.isArray(images))throw Error();
      let offset=0;
      for(const img of images){
        if(img.offset!==offset||!Number.isSafeInteger(img.size)||img.size<29||img.size>536870912||
           !/^image\/(jpeg|png|webp)$/i.test(img.type))throw Error();
        offset+=img.size;
      }
      const valid=p=>typeof p==='string'&&/^\d+$/.test(p)&&Number(p)<images.length;
      for(const t of list){
        if(![t.title,t.place,t.mood,t.date].every(x=>typeof x==='string')||
          ![t.pitch,t.yaw,t.hfov].every(Number.isFinite)||t.hfov<=0||!valid(t.photo)||!valid(t.thumb)||
          (t.preview!==null&&!valid(t.preview))||!Array.isArray(t.hotspots)||
          !t.hotspots.every(h=>valid(h.photo)&&typeof h.title==='string'&&[h.pitch,h.yaw].every(Number.isFinite)))throw Error();
      }
      async function file(id,signal){
        if(!valid(id))throw Error();
        const img=images[id];
        return new Blob([await unseal(key,await range(base+img.offset,img.size,signal),id)],{type:img.type});
      }
      return {list,file};
    }
    return open();
  }
  async function join(){
    for(const s of ['#manage','#share','#close'])$(s).hidden=true;
    $('#all').disabled=true;
    modal('旅跡 · 雲端相簿',element('small','正在開啟分享的全景…'));
    try{
      reader=await source(location.hash.slice(7));
      trips=reader.list;
      $('#all').disabled=false;
      $('#close').hidden=false;
      rebuild(0);
    }catch{
      modal('無法開啟相簿',element('small','請檢查完整連結及網路。分享檔可能尚未發布，或擁有者已停止分享。'),
        action('重新載入',()=>location.reload()),action('回到旅跡首頁',()=>location.assign(root.href+'?home')));
    }
  }
  function external(text,url){
    const a=element('a',text+' ↗');
    a.href=url;a.rel='noopener noreferrer';a.target='_blank';return a;
  }
  function entries(){
    try{return JSON.parse(localStorage.getItem(historyKey)||'[]')}catch{return []}
  }
  function remember(entry){
    try{
      const secret=e=>e.secret||e.code.split('.')[2];
      const other=entries().filter(e=>secret(e)!==secret(entry));
      localStorage.setItem(historyKey,JSON.stringify([{...entry,date:new Date().toLocaleDateString('zh-TW')},...other].slice(0,30)));
    }catch{}
  }
  function show(entry){
    const url=root.href+'#album='+entry.code;
    const input=element('input');
    input.value=url;input.readOnly=true;input.onclick=()=>input.select();
    input.setAttribute('aria-label','長期觀看連結');
    const copy=action('複製觀看連結',async()=>{
      try{await navigator.clipboard.writeText(url);copy.textContent='已複製連結'}
      catch{input.select();copy.textContent='請手動複製上方連結'}
    },'primary');
    const actions=[input,copy];
    if(navigator.share)actions.push(action('傳送連結',()=>navigator.share({url,title:'旅跡 · 雲端相簿'}).catch(()=>{})));
    const [kind,id]=entry.code.split('.');
    actions.push(external('開啟觀看頁',url),element('small','完整連結包含解密金鑰，請只傳給信任的人。關閉相簿不影響觀看。'));
    if(kind==='g'){
      actions.push(external('前往 Drive 管理分享','https://drive.google.com/file/d/'+id+'/view'),
        element('small','停止分享時，將這個檔案的一般存取權改回「受限制」。已下載的副本無法收回。'));
    }else{
      actions.push(element('small','停止分享時從 gh-pages 分支移除 album-'+id+'.bin。Git 歷史可能保留加密檔案，已下載的副本無法收回。'));
    }
    modal('長期分享 · '+entry.count+' 站',...actions);
  }
  async function verify(entry,status,button){
    button.disabled=true;
    status.textContent='正在以訪客身分驗證連結…';
    try{
      const result=await source(entry.code);
      await result.file(result.list[0].thumb);
      if(!button.isConnected||!panel.open)return;
      remember(entry);show(entry);
    }catch{
      status.textContent='尚未能以訪客身分讀取。請確認分享權限、檔名與發布進度，稍後再試。';
    }finally{button.disabled=false}
  }
  function pages(pack){
    const entry={code:'p.'+pack.id+'.'+pack.secret,count:pack.count};
    const status=element('small','上傳後請按 Commit changes。等待 Pages 發布完成，再驗證連結。請保留這個視窗。');
    const check=action('驗證並取得觀看連結',()=>verify(entry,status,check),'primary');
    const buttons=[];
    if(pack.file)buttons.push(action('下載加密檔 · '+(pack.file.size/1048576).toFixed(1)+' MB',()=>{
      remember({...entry,pending:true});download(pack.file);
    }));
    else buttons.push(element('small','請確認已上傳 album-'+pack.id+'.bin。'));
    modal('發布至 GitHub Pages',element('small','下載後原樣上傳至 gh-pages 根目錄，請勿更名。公開儲存庫會保留加密檔及其歷史。'),
      ...buttons,
      external('上傳至 travel-360 的 gh-pages 分支','https://github.com/Gene12030920/travel-360/upload/gh-pages/'),status,check);
  }
  function driveForm(pack){
    const label=element('label','僅限此網站及 Drive API 的瀏覽器金鑰');
    const api=element('input');
    api.placeholder='AIza…';api.autocomplete='off';label.append(api);
    const info=element('small','訪客免登入讀取需使用公開瀏覽器金鑰，會出現在觀看連結內。請勿使用未限制的金鑰、OAuth 密鑰或存取權杖。');
    const link=element('input');
    link.placeholder='貼上這個加密檔的 Google Drive 共用連結';
    function entry(id,resource){
      return {code:['g',id,pack.secret,api.value.trim(),resource].filter(Boolean).join('.'),count:pack.count};
    }
    function ready(){
      if(browserPattern.test(api.value.trim()))return true;
      info.textContent='請先輸入已限制網站和 Drive API 的瀏覽器金鑰。';return false;
    }
    const check=action('驗證並取得觀看連結',()=>{
      if(!ready())return;
      try{
        const url=new URL(link.value.trim());
        const id=url.pathname.match(/\/file\/d\/([\w-]+)/)?.[1]||url.searchParams.get('id');
        if(url.hostname!=='drive.google.com'||!id||!idPattern.test(id))throw Error();
        verify(entry(id,url.searchParams.get('resourcekey')),info,check);
      }catch{info.textContent='請貼上 Drive 中單一加密檔的共用連結。'}
    },'primary');
    const upload=action('登入 Google 並發布加密檔',()=>{
      if(!ready())return;
      const browser=api.value.trim();
      remember({secret:pack.secret,count:pack.count,id:pack.id,pending:true});
      driveLogin(null,async(token,status)=>{
        saving=true;$('#close').disabled=true;
        try{
          const result=await uploadDrive(pack.file,token,status);
          const endpoint='https://www.googleapis.com/drive/v3/files/'+result.id;
          const headers={Authorization:'Bearer '+token};
          const perm=await fetch(endpoint+'/permissions',{method:'POST',headers:{...headers,'Content-Type':'application/json'},
            body:JSON.stringify({type:'anyone',role:'reader',allowFileDiscovery:false})});
          if(!perm.ok)throw Error('檔案已上傳，但帳號不允許連結分享。請前往 Drive 檢查權限。');
          const meta=await fetch(endpoint+'?fields=resourceKey',{headers});
          const resource=meta.ok?(await meta.json()).resourceKey:null;
          api.value=browser;
          const item=entry(result.id,resource);
          link.value='https://drive.google.com/file/d/'+result.id+'/view'+(resource?'?resourcekey='+resource:'');
          display();
          await verify(item,info,check);
        }finally{saving=false;$('#close').disabled=false}
      });
    });
    function display(){
      const buttons=[];
      if(pack.file)buttons.push(upload,element('small','登入發布會新增加密副本，設定為「知道連結的任何人可查看」。也可手動下載並上傳，只分享此檔案，勿分享私人資料夾。'),
        action('手動下載加密檔',()=>{
          remember({secret:pack.secret,count:pack.count,id:pack.id,pending:true});download(pack.file);
        }));
      else buttons.push(element('small','請貼上 album-'+pack.id+'.bin 的共用連結。'));
      modal('Google Drive 長期分享',label,info,external('設定瀏覽器金鑰與分享權限','https://github.com/Gene12030920/travel-360#cloud-share'),
        ...buttons,link,check);
    }
    display();
  }
  function choose(){
    const box=element('div',null,'shareList');
    const checks=trips.map((t,i)=>{
      const label=element('label'),check=element('input');
      check.type='checkbox';check.checked=i===current;
      label.append(check,document.createTextNode(t.title+' · '+t.date));
      box.append(label);return check;
    });
    const label=element('label'),original=element('input');
    original.type='checkbox';
    label.append(original,document.createTextNode('包含原圖與特寫（可能含 GPS 位置）'));
    const status=element('small','預設只分享 2048px 全景預覽、縮圖及旅程文字。拿到完整連結的人都能查看、儲存及轉傳。');
    async function prepare(target){
      const selected=trips.filter((t,i)=>checks[i].checked);
      if(!selected.length){status.textContent='請先勾選至少一站。';return}
      saving=true;$('#close').disabled=true;
      const buttons=[...content.querySelectorAll('button')];
      buttons.forEach(b=>b.disabled=true);
      try{
        const pack=await build(selected,original.checked,status);
        if(target===pages&&pack.file.size>25*1024*1024)throw Error('超過 GitHub 網頁上傳的 25 MB 限制，請減少場景或選用 Drive。');
        target(pack);
      }catch(e){status.textContent=e.message||'建立失敗，請檢查網路和照片。'}
      finally{saving=false;$('#close').disabled=false;buttons.forEach(b=>b.disabled=false)}
    }
    modal('長期雲端分享',box,label,status,action('使用 Google Drive',()=>prepare(driveForm),'primary'),
      action('使用 GitHub Pages',()=>prepare(pages)),element('small','GitHub Pages 免設定 Google 金鑰，需手動上傳加密檔。'));
  }
  function menu(){
    if($('#share').classList.contains('live'))return sharing.choose();
    if(!trips.length)return;
    const options=[action('長期雲端分享',choose,'primary'),action('即時分享',sharing.choose)];
    const saved=entries();
    if(saved.length)options.push(action('雲端連結與待發布紀錄',()=>{
      const buttons=saved.map(e=>{
        const onPages=e.code?.startsWith('p.');
        const id=e.id||e.code.split('.')[1];
        const name=[e.pending?'待驗證':'已發布',onPages?'Pages':'Drive',e.count+' 站',e.date,id.slice(0,6)].join(' · ');
        return action(name,()=>{
          if(!e.pending)show(e);
          else if(onPages)pages({id,secret:e.code.split('.')[2],count:e.count});
          else driveForm(e);
        });
      });
      modal('此瀏覽器的分享紀錄',element('small','最近 30 筆紀錄保存在此裝置。請另存完整連結，清除網站資料會刪除紀錄。'),...buttons,
        action('清除本機分享紀錄',()=>{
          if(confirm('這將清除本機連結和待發布金鑰，無法復原。雲端副本仍存在，已傳出的連結仍能使用。確定清除？')){
            localStorage.removeItem(historyKey);menu();
          }
        }));
    }));
    modal('分享全景',element('small','長期分享會建立獨立副本，關閉手機後仍可觀看。即時分享需要保持相簿開啟。'),...options);
  }
  return {guest,menu,join,file:(id,signal)=>reader.file(id,signal)};
})();
