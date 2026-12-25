import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPair,SignJWT} from 'jose';
import {owner} from '../server/access.js';
import {onRequest} from '../functions/admin/[[path]].js';
import {publicRequest,adminRequest} from '../server/gallery.js';
import {readFile} from 'node:fs/promises';

const origin='https://example.org';
test('Access requires valid signature, audience, expiry and owner email',async()=>{
  const env={ACCESS_TEAM:'example',ACCESS_AUD:'album',ADMIN_EMAIL:'owner@example.org'};
  const {privateKey,publicKey}=await generateKeyPair('RS256');
  const check=async(email,aud='album',exp='1h')=>{
    const token=await new SignJWT({email}).setProtectedHeader({alg:'RS256'})
      .setIssuer('https://example.cloudflareaccess.com').setAudience(aud)
      .setExpirationTime(exp).setSubject('user').sign(privateKey);
    const request=new Request(origin+'/admin',{headers:{'Cf-Access-Jwt-Assertion':token}});
    return owner(request,env,()=>publicKey);
  };
  assert.ok(await check(env.ADMIN_EMAIL));
  assert.equal(await check('guest@example.org'),false);
  assert.equal(await check(env.ADMIN_EMAIL,'other'),false);
  assert.equal(await check(env.ADMIN_EMAIL,'album',1),false);
  for(const path of ['/admin','/admin/index','/admin/image/x']){
    const request=new Request(origin+path,{headers:{'Cf-Access-Authenticated-User-Email':env.ADMIN_EMAIL}});
    assert.equal((await onRequest({request,env})).status,403);
  }
});
test('publication requires complete files and strips private fields, withdrawal blocks access',async()=>{
  const store=new Map();
  const env={ALBUM:{
    async get(k,type){let v=store.get(k);return !v?null:type==='json'?JSON.parse(v):new Response(v).body},
    async put(k,v){store.set(k,v)},async delete(k){store.delete(k)}
  }};
  const view=(path,method='GET')=>publicRequest({request:new Request(origin+'/gallery/'+path,{method}),env});
  const put=(path,data,from=origin)=>adminRequest({env,waitUntil:p=>void p,
    request:new Request(origin+'/admin/'+path,{method:'PUT',headers:{Origin:from,'X-Travel-Action':'publish',
    'Content-Type':Buffer.isBuffer(data)?'image/jpeg':'application/json'},body:Buffer.isBuffer(data)?data:JSON.stringify(data)})});
  const bytes=await readFile('photos/venice_sunrise-400.jpg');
  const key=Buffer.from(await crypto.subtle.digest('SHA-256',bytes)).toString('hex');
  const scene={id:'a'.repeat(64),thumb:key,photo:key,hotspots:[],title:'旅跡',date:'',place:'',mood:'',pitch:0,yaw:0,hfov:90,driveId:'private'};
  const body={version:null,list:[scene]};
  assert.equal((await view('index','PUT')).status,405);
  assert.equal((await put('index',body,'https://other.example')).status,403);
  assert.equal((await put('index',body)).status,409);
  assert.equal((await put('image/'+key,bytes)).status,200);
  assert.equal((await view(key)).status,404);
  const {version}=await (await put('index',body)).json();
  assert.ok(version);
  assert.equal((await put('index',body)).status,409);
  const result=await (await view('index')).json();
  assert.equal(result.list[0].photo,'./gallery/'+key);
  assert.ok(!('driveId' in result.list[0])&&!('id' in result.list[0]));
  assert.deepEqual(Buffer.from(await (await view(key)).arrayBuffer()),bytes);
  assert.equal((await put('index',{version,list:[]})).status,200);
  assert.equal((await view(key)).status,404);
  assert.deepEqual(await (await view('index')).json(),{list:[]});
});
