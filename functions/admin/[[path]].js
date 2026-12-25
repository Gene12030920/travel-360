import {owner} from '../../server/access.js';
import {adminRequest} from '../../server/gallery.js';
export async function onRequest(context){
  if(!await owner(context.request,context.env))
    return new Response('僅限相簿管理者。請先通過 Cloudflare Access 驗證。',{status:403,headers:{'Cache-Control':'no-store'}});
  return adminRequest(context);
}
