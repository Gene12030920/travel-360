const ref=/^[a-f0-9]{64}$/;
const current='published:v1';
const noStore={'cache-control':'no-store','x-content-type-options':'nosniff'};
const json=(data,status=200)=>Response.json(data,{status,headers:noStore});
const error=(status,message)=>json({error:message},status);
const getIndex=kv=>kv.get(current,'json');
function validate(scene){
  if(!scene||!ref.test(scene.id)||!ref.test(scene.thumb)||!ref.test(scene.photo))throw Error();
  const {id,title,place,date,mood,pitch,yaw,hfov,thumb,photo}=scene;
  if(![title,place,date,mood].every(s=>typeof s==='string'&&s.length<=160)||
    ![pitch,yaw,hfov].every(Number.isFinite)||Math.abs(pitch)>90||hfov<1||hfov>180)throw Error();
  if(!Array.isArray(scene.hotspots)||scene.hotspots.length>100)throw Error();
  const hotspots=scene.hotspots.map(({title,pitch,yaw,photo})=>{
    if(typeof title!=='string'||title.length>160||![pitch,yaw].every(Number.isFinite)||!ref.test(photo))throw Error();
    return {title,pitch,yaw,photo};
  });
  return {id,title,place,date,mood,pitch,yaw,hfov,thumb,photo,hotspots};
}
function refs(list){
  return new Set(list.flatMap(s=>[s.photo,s.thumb,...s.hotspots.map(h=>h.photo)]));
}
async function digest(bytes){
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function adminRequest({request,env,waitUntil}){
  const url=new URL(request.url);
  const path=url.pathname;
  if(request.method==='GET'&&path==='/admin/'){
    return Response.redirect(new URL('/admin',url),302);
  }
  if(request.method==='GET'&&path==='/admin'){
    const shell=await env.ASSETS.fetch(new Request(new URL('/',url)));
    if(!shell.ok)return error(503,'網站尚未建置');
    const id=env.GOOGLE_CLIENT_ID||'';
    const html=(await shell.text()).replace('<head>','<head><meta name="travel-owner" content="verified">')
      .replace('name="travel-google-client" content=""','name="travel-google-client" content="'+(/^[\w-]+\.apps\.googleusercontent\.com$/.test(id)?id:'')+'"');
    return new Response(html,{headers:{...noStore,'Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"frame-ancestors 'none'"}});
  }
  const kv=env.ALBUM;
  if(!kv)return error(503,'尚未綁定 ALBUM');
  if(request.method==='GET'&&path==='/admin/index')return json(await getIndex(kv)||{version:null,list:[]});
  if(request.method!=='PUT'||request.headers.get('Origin')!==url.origin||
     request.headers.get('X-Travel-Action')!=='publish')return error(403,'禁止操作');
  const id=path.split('/').pop();
  if(path==='/admin/image/'+id&&ref.test(id)){
    if(request.headers.get('content-type')!=='image/jpeg'||Number(request.headers.get('content-length'))>2097152)return error(413,'限預覽圖');
    const bytes=new Uint8Array(await request.arrayBuffer());
    if(bytes.length>2097152||bytes[0]!==255||bytes[1]!==216||await digest(bytes)!==id)return error(400,'圖片格式錯誤');
    await kv.put('image:'+id,bytes);
    return json({id});
  }
  if(path!=='/admin/index')return error(404,'找不到指定項目');
  const old=await getIndex(kv);
  let next;
  try{
    const body=await request.json();
    if(body.version!==(old?.version??null))return error(409,'相簿已變更，請重新開啟發布清單。');
    if(!Array.isArray(body.list)||body.list.length>2000)throw Error();
    next=body.list.map(validate);
    if(new Set(next.map(t=>t.id)).size!==next.length)throw Error();
  }catch{return error(400,'場景格式錯誤')}
  const keep=refs(next);
  const previous=refs(old?.list||[]);
  for(const key of keep){
    if(!previous.has(key)){
      const stream=await kv.get('image:'+key,'stream');
      if(!stream)return error(409,'預覽仍在同步，請稍後再試。');
      await stream.cancel();
    }
  }
  const version=crypto.randomUUID();
  await kv.put(current,JSON.stringify({list:next,version}));
  // Removed items are no longer in the allowlist, even if cleanup is delayed.
  const removed=[...previous].filter(k=>!keep.has(k));
  if(removed.length)waitUntil((async()=>{
    for(const key of removed)await kv.delete('image:'+key);
  })());
  return json({version});
}
export async function publicRequest({request,env}){
  if(request.method!=='GET')return error(405,'唯讀');
  const path=new URL(request.url).pathname;
  const doc=env.ALBUM?await getIndex(env.ALBUM):null;
  if(path==='/gallery/index'){
    if(!doc)return json({demo:true});
    const list=doc.list.map(({id,photo,thumb,hotspots,...text})=>({...text,photo:'./gallery/'+photo,thumb:'./gallery/'+thumb,hotspots:hotspots.map(h=>({...h,photo:'./gallery/'+h.photo}))}));
    return json({list});
  }
  const key=path.slice('/gallery/'.length);
  if(!doc||!ref.test(key)||!refs(doc.list).has(key))return error(404,'此照片尚未公開');
  const data=await env.ALBUM.get('image:'+key,'stream');
  if(!data)return error(404,'找不到預覽圖');
  return new Response(data,{headers:{'content-type':'image/jpeg','cache-control':'public, max-age=300','x-content-type-options':'nosniff'}});
}
