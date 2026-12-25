import {mkdir,cp,writeFile,readFile,readdir} from 'node:fs/promises';
const out='dist/';
await mkdir(out,{recursive:true});
const assets=['vendor','icon-192.png','icon-512.png','style.css','app.js','drive.js','cloud-share.js','share.js','publish.js','sw.js','manifest.json'];
for(const name of assets)await cp(name,out+name,{recursive:true});
for(const name of await readdir('.'))if(/^album-[\da-f-]+\.bin$/.test(name))await cp(name,out+name);
const page=await readFile('index.html','utf8');
await writeFile(out+'index.html',page.replace('<head>','<head>\n<meta name="travel-host" content="pages">'));
// Only public demo derivatives enter the Pages build.
const demo=JSON.parse(await readFile('data/trips.json','utf8'));
for(const t of demo){
  for(const name of [t.thumb,t.preview,...t.hotspots.map(h=>h.photo)])await cp(name,out+name);
  t.photo=t.preview;
  delete t.preview;
}
await mkdir(out+'data',{recursive:true});
await writeFile(out+'data/trips.json',JSON.stringify(demo));
await writeFile(out+'_routes.json',JSON.stringify({version:1,include:['/admin','/admin/*','/gallery/*'],exclude:[]}));
