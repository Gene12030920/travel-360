'use strict';
// Only immutable image IDs are cached. The OAuth token lives in this tab.
const drive=(()=>{
  const key='travel360:'+new URL('./',location.href).href;
  const cacheKey=key+'images';
  const api='https://www.googleapis.com/drive/v3/files';
  const marker={travel360:'album-v1'};
  let token='',state=null,session=0;
  const idOK=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id);
  const paths=t=>[t.photo,t.thumb,t.preview,...t.hotspots.map(h=>h.photo)].filter(Boolean);
  async function request(url,options={},bearer=token){
    const r=await fetch(url,{...options,cache:'no-store',headers:{...options.headers,Authorization:'Bearer '+bearer}});
    if(!r.ok)throw Error(r.status===401?'登入已過期，請重新連線。':'Drive 讀寫失敗（'+r.status+'），請檢查權限、容量或網路。');
    return r.json();
  }
  function remember(){
    try{localStorage.setItem(key,JSON.stringify(state))}catch{}
  }
  function validate(s){
    if(!s.doc||!idOK(s.doc.id)||!idOK(s.folder)||!Array.isArray(s.list)||!s.list.length)throw Error('雲端相簿格式錯誤');
    for(const t of s.list){
      if(!Array.isArray(t.hotspots)||![t.title,t.date,t.place,t.mood].every(v=>typeof v==='string')||
        ![t.pitch,t.yaw,t.hfov].every(Number.isFinite)||!t.photo||!t.thumb||
        !t.hotspots.every(h=>h.photo&&typeof h.title==='string'&&[h.pitch,h.yaw].every(Number.isFinite))||
        !paths(t).every(p=>/^\.\/photos\/[\w.-]+\.(jpg|jpeg|png|webp)$/i.test(p)&&idOK(s.ids[p])))throw Error('雲端場景資料不完整');
    }
    return s;
  }
  async function latest(auth){
    const q="trashed = false and appProperties has { key='travel360' and value='album-v1' }";
    const r=await request(api+'?q='+encodeURIComponent(q)+'&fields=files(id,version,parents)&orderBy=modifiedTime%20desc&pageSize=1',{},auth);
    return r.files[0];
  }
  async function connect(auth){
    const doc=await latest(auth);
    let next={ids:{},folder:null,doc:null};
    if(doc){
      const data=await request(api+'/'+doc.id+'?alt=media',{},auth);
      next=validate({list:data.list,ids:data.ids,doc,folder:doc.parents?.[0]});
    }
    if(state&&dirty&&state.doc&&state.doc.id!==doc?.id)throw Error('請用原來的 Google 帳號重新連線。');
    if(dirty&&!doc&&state?.pending){token=auth;return 'retry'}
    if(dirty&&doc&&state?.doc?.id===doc.id&&state.doc.version===doc.version){
      token=auth;
      return 'retry';
    }
    if(doc&&dirty&&!confirm('載入雲端版本會取代本頁尚未同步的變更。繼續嗎？'))return 'cancel';
    if(!doc&&state?.doc)throw Error('此帳號沒有原相簿，請先離開目前的私人相簿。');
    state=next;
    session++;
    token=auth;
    if(doc)remember();
    return doc?'open':'new';
  }
  function restore(){
    token='';
    const raw=localStorage.getItem(key);
    if(!raw)return false;
    state=validate(JSON.parse(raw));
    session++;
    return true;
  }
  async function logout(){
    session++;
    state=null;
    token='';
    localStorage.removeItem(key);
    if(window.caches)await caches.delete(cacheKey).catch(()=>{});
  }
  function mediaURL(id){return api+'/'+id+'?alt=media'}
  async function cacheFile(id,blob,n){
    try{
      const cache=await caches.open(cacheKey);
      if(n===session)await cache.put(mediaURL(id),new Response(blob));
    }catch{}
  }
  async function file(path,signal){
    const id=state?.ids[path],n=session;
    if(!idOK(id))throw Error('沒有這張照片');
    const url=mediaURL(id);
    let hit;
    try{hit=await (await caches.open(cacheKey)).match(url)}catch{}
    if(hit)return hit.blob();
    if(!token||session!==n)throw Error('請重新連線 Google Drive');
    const r=await fetch(url,{signal,cache:'no-store',headers:{Authorization:'Bearer '+token}});
    if(!r.ok)throw Error('照片載入失敗，請重新連線');
    const blob=await r.blob();
    if(!/^image\/(jpeg|webp|png)/i.test(blob.type))throw Error('無效的圖片');
    void cacheFile(id,blob,n);
    return blob;
  }
  async function save(info){
    if(!token)throw Error('請連線 Google Drive');
    const s=state;
    if(!s.folder){
      const folder=await request(api,{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name:'旅跡 360° 私人相簿',mimeType:'application/vnd.google-apps.folder'})});
      s.folder=folder.id;
    }
    const ids={};
    for(const t of trips){
      if(!t.preview)t.preview=await makePreview(await asset(t.photo));
      for(const p of paths(t)){
        if(!s.ids[p]){
          const blob=await asset(p);
          const result=await uploadDrive(new File([blob],p.slice(9),{type:blob.type}),token,info,s.folder);
          s.ids[p]=result.id;
          void cacheFile(result.id,blob,session);
        }
        ids[p]=s.ids[p];
      }
    }
    // Commit the index after all originals and derivatives have arrived.
    const remote=await latest(token);
    if(remote?.id!==s.doc?.id||remote?.version!==s.doc?.version)
      throw Error('另一台裝置已更新相簿。請先匯出本頁 ZIP，再重新載入雲端相簿。');
    const json=JSON.stringify({list:trips,ids});
    const base='https://www.googleapis.com/upload/drive/v3/files';
    let doc;
    if(remote){
      doc=await request(base+'/'+remote.id+'?uploadType=media&fields=id,version',{
        method:'PATCH',headers:{'Content-Type':'application/json'},body:json});
    }else{
      const boundary='album'+crypto.randomUUID();
      const meta={name:'trips.json',mimeType:'application/json',parents:[s.folder],appProperties:marker};
      const part='--'+boundary+'\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n';
      doc=await request(base+'?uploadType=multipart&fields=id,version',{
        method:'POST',headers:{'Content-Type':'multipart/related; boundary='+boundary},
        body:part+JSON.stringify(meta)+'\r\n'+part+json+'\r\n--'+boundary+'--\r\n'});
    }
    state={doc,ids,list:structuredClone(trips),folder:s.folder};
    remember();
  }
  return {paths,connect,file,restore,save,logout,
    get snapshot(){return state?.doc?structuredClone(state):null},
    resume(snapshot){
      token='';
      state=snapshot?validate(snapshot):{ids:{},folder:null,doc:null,pending:true};
      session++;
    },
    get pending(){return !!state?.pending},
    get list(){return structuredClone(state?.list)},get active(){return !!state},
    get online(){return !!token},get saved(){return !!state?.doc},
    get offline(){try{return !!localStorage.getItem(key)}catch{return false}},has:p=>!!state?.ids[p]};
})();
