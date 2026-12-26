import {onRequest as admin} from '../functions/admin/[[path]].js';
import {publicRequest} from './gallery.js';
export default {
  async fetch(request,env,ctx){
    const path=new URL(request.url).pathname;
    const context={request,env,waitUntil:task=>ctx.waitUntil(task)};
    if(path==='/admin'||path.startsWith('/admin/'))return admin(context);
    if(path.startsWith('/gallery/'))return publicRequest(context);
    return env.ASSETS.fetch(request);
  }
};
