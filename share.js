'use strict';
// PeerJS only handles connection setup. Viewers can request numeric slots in
// this invitation's snapshot, never a file path, Drive ID, or local database.
const sharing=(()=>{
  const guest=location.hash.startsWith('#live=');
  addEventListener('hashchange',()=>{
    if(guest||cloudShare.guest||location.hash.startsWith('#live=')||location.hash.startsWith('#album='))location.reload();
  });
  let host,receiver,link='',selection=0;
  const viewers=new Set(),pending=new Map();
  let activeRequest=null;
  const delay=n=>new Promise(r=>setTimeout(r,n));
  async function createPeer(){
    if(!window.Peer)await new Promise((resolve,reject)=>{
      const script=element('script');
      script.onload=resolve;script.onerror=reject;
      script.src='./vendor/peerjs.js';
      document.head.append(script);
    });
    return new Peer(crypto.randomUUID(),{secure:true});
  }
  function update(){
    const label=$('#liveStatus');
    if(label)label.textContent='已分享 '+selection+' 站 · '+viewers.size+' 人連線中';
    $('#share').classList.toggle('live',!!host);
  }
  function stop(){
    const old=host;
    host=null;link='';
    for(const c of viewers)c.close();
    viewers.clear();
    old?.destroy();
    update();
    $('#manage').disabled=false;
  }
  function showRoom(){
    const status=element('strong');status.id='liveStatus';
    const input=element('input');
    input.readOnly=true;input.value=link;
    input.setAttribute('aria-label','即時分享連結');
    input.onclick=()=>input.select();
    const copy=action('複製觀看連結',async()=>{
      try{await navigator.clipboard.writeText(link);copy.textContent='已複製連結'}
      catch{input.select();copy.textContent='請手動複製上方連結'}
    },'primary');
    const buttons=[copy];
    if(navigator.share)buttons.push(action('傳送連結',()=>navigator.share({title:'旅跡 · 360° 全景相簿',url:link}).catch(()=>{})));
    modal('即時分享中',status,element('small','請保持此分頁開啟、螢幕亮著。可關閉這個視窗繼續看照片，再按分享按鈕即可停止。'),input,...buttons,
      action('停止分享',()=>{stop();panel.close();notify('已停止分享')}));
    update();
  }
  function serve(c,secret,list,files){
    let allowed=false,busy=false;
    const timeout=setTimeout(()=>{if(!allowed)c.close()},20000);
    const leave=()=>{clearTimeout(timeout);viewers.delete(c);update()};
    c.on('close',leave);c.on('error',leave);
    c.on('data',async data=>{
      if(!allowed){
        if(data!==secret||viewers.size>=5)return c.close();
        allowed=true;clearTimeout(timeout);viewers.add(c);update();
        c.send(JSON.stringify({list}));
        return;
      }
      if(busy||typeof data!=='string'||!/^\d+$/.test(data)||!files[+data])return c.close();
      busy=true;
      try{
        const photo=await asset(files[+data]);
        if(!c.open)return;
        const type=photo.type||'image/jpeg';
        c.send(JSON.stringify({bytes:photo.size,type}));
        for(let i=0;i<photo.size;i+=49152){
          while(c.open&&c.dataChannel.bufferedAmount>524288)await delay(25);
          if(!c.open)return;
          c.send(await photo.slice(i,i+49152).arrayBuffer());
        }
        c.send('done');
      }catch{if(c.open)c.send('failed')}
      finally{busy=false}
    });
  }
  async function start(selected,original){
    if(!original&&selected.some(t=>!t.preview)){
      for(const t of selected){
        if(!t.preview){
          try{t.preview=await makePreview(await asset(t.photo))}
          catch{modal('無法建立預覽',element('small','請確認已載入照片，再重新分享。'));return}
        }
      }
    }
    const files=[];
    const slot=path=>String(files.push(path)-1);
    const list=selected.map(t=>{
      const thumb=slot(t.thumb);
      const preview=t.preview?slot(t.preview):thumb;
      return {title:t.title,place:t.place,date:t.date,mood:t.mood,yaw:t.yaw,pitch:t.pitch,hfov:t.hfov,
        thumb,preview:original?preview:null,photo:original?slot(t.photo):preview,
        hotspots:original?t.hotspots.map(h=>({title:h.title,pitch:h.pitch,yaw:h.yaw,photo:slot(h.photo)})):[]};
    });
    selection=list.length;
    const secret=crypto.randomUUID();
    const status=element('small','正在連線…');
    modal('即時分享',status);
    $('#manage').disabled=true;
    let peer;
    function fail(){
      if(host!==peer)return;
      stop();
      modal('無法維持分享',element('small','連線服務暫時無法使用，請確認網路後再試。'),action('重新選擇',choose));
    }
    try{peer=host=await createPeer()}
    catch{fail();return}
    if(!panel.open||!status.isConnected){stop();return}
    const timeout=setTimeout(()=>{if(host===peer&&!link)fail()},20000);
    peer.on('open',id=>{
      if(host!==peer)return;
      clearTimeout(timeout);
      link=location.href.split('#')[0]+'#live='+id+'.'+secret;
      showRoom();
    });
    peer.on('connection',c=>serve(c,secret,list,files));
    peer.on('error',e=>{if(!['peer-unavailable','webrtc'].includes(e.type))fail()});
    peer.on('disconnected',fail);
  }
  function choose(){
    if(host){if(link)showRoom();return}
    if(!trips.length)return;
    const box=element('div',null,'shareList');
    const checks=trips.map((t,i)=>{
      const label=element('label'),check=element('input');
      check.type='checkbox';check.checked=i===current;
      label.append(check,document.createTextNode(t.title+' · '+t.date));
      box.append(label);return check;
    });
    const option=element('label'),original=element('input');
    original.type='checkbox';
    option.append(original,document.createTextNode('提供原圖與特寫（可能含 GPS 位置）'));
    const startButton=action('建立即時連結',()=>{
      const selected=trips.filter((_,i)=>checks[i].checked);
      if(!selected.length){startButton.textContent='請先選擇照片';return}
      startButton.disabled=true;
      start(selected,original.checked);
    },'primary');
    modal('即時分享全景',element('small','只有勾選的場景會送出。知道連結的人都可免登入查看、保存照片和旅程文字。預設只分享預覽，不影響你的原圖。'),
      box,option,element('small','最多 5 位訪客。透過 PeerJS 與 WebRTC 連線，雙方可能看見彼此的網路位址。關閉分頁或停止分享後，連結即失效。'),startButton);
  }
  // Request one asset at a time. Chunk frames keep each data channel bounded.
  function pump(){
    if(activeRequest||!receiver?.open||!pending.size)return;
    const [key,r]=pending.entries().next().value;
    activeRequest=r;
    receiver.send(key);
  }
  function file(path){
    if(!receiver?.open)return Promise.reject(Error('分享已結束'));
    if(pending.has(path))return pending.get(path).promise;
    const r={path,parts:[],size:0};
    r.promise=new Promise((resolve,reject)=>{r.resolve=resolve;r.reject=reject});
    pending.set(path,r);
    pump();
    return r.promise;
  }
  function receive(data){
    if(data instanceof ArrayBuffer){
      const r=activeRequest;
      if(!r||!r.bytes||(r.size+=data.byteLength)>r.bytes)throw Error();
      r.parts.push(data);return;
    }
    if(data==='done'||data==='failed'){
      const r=activeRequest;
      if(!r)throw Error();
      pending.delete(r.path);activeRequest=null;
      if(data==='done'&&r.size===r.bytes)r.resolve(new Blob(r.parts,{type:r.type}));
      else r.reject(Error('無法取得相片'));
      pump();return;
    }
    const msg=JSON.parse(data);
    if(activeRequest){
      if(activeRequest.bytes||!Number.isSafeInteger(msg.bytes)||msg.bytes<1||msg.bytes>536870912||!/^image\/(jpeg|png|webp)$/i.test(msg.type))throw Error();
      Object.assign(activeRequest,{bytes:msg.bytes,type:msg.type});return;
    }
    if(trips.length||!Array.isArray(msg.list)||!msg.list.length)throw Error();
    for(const t of msg.list){
      if(!t.photo||!t.thumb||![t.title,t.date,t.place,t.mood].every(x=>typeof x==='string')||
        ![t.pitch,t.yaw,t.hfov].every(Number.isFinite)||!Array.isArray(t.hotspots)||
        !t.hotspots.every(h=>h.photo&&typeof h.title==='string'&&[h.pitch,h.yaw].every(Number.isFinite))||
        !drive.paths(t).every(p=>typeof p==='string'&&/^\d+$/.test(p)))throw Error();
    }
    trips=msg.list;
    rebuild(0);
  }
  async function join(){
    $('#manage').hidden=true;$('#share').hidden=true;
    $('#close').hidden=true;
    modal('旅跡 · 即時全景',element('small','正在連線至分享者…'));
    let peer,ended=false;
    function end(){
      if(ended)return;
      ended=true;clearTimeout(timer);
      for(const r of pending.values())r.reject(Error('已離線'));
      pending.clear();peer?.destroy();
      $('#close').hidden=!trips.length;
      modal('分享已結束或連線中斷',element('small','請確認分享者仍開著相簿。部分網路會限制即時連線，可切換網路再試。'),
        action('重新連線',()=>location.reload()),action('回到旅跡首頁',()=>location.replace(new URL('./',location.href).href+'?home')));
    }
    const timer=setTimeout(end,30000);
    try{
      const match=/^#live=([a-f0-9-]{36})\.([a-f0-9-]{36})$/.exec(location.hash);
      if(!match)return end();
      peer=await createPeer();
      peer.on('error',end);
      peer.on('open',()=>{
        const c=receiver=peer.connect(match[1],{serialization:'raw',reliable:true});
        c.on('open',()=>c.send(match[2]));
        c.on('data',data=>{
          clearTimeout(timer);
          $('#close').hidden=false;
          try{receive(data)}catch{end()}
        });
        c.on('close',end);c.on('error',end);
      });
    }catch{end()}
  }
  addEventListener('pagehide',()=>{if(host)stop()});
  return {guest,choose,join,file};
})();
