import {createRemoteJWKSet,jwtVerify} from 'jose';
const issuers=new Map();
function keys(issuer){
  if(!issuers.has(issuer))issuers.set(issuer,createRemoteJWKSet(new URL(issuer+'/cdn-cgi/access/certs')));
  return issuers.get(issuer);
}
// Never trust a plain email header, including on the default pages.dev host.
export async function owner(request,env,keyProvider=keys){
  const {ACCESS_TEAM,ACCESS_AUD,ADMIN_EMAIL}=env;
  const jwt=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!jwt||!ACCESS_TEAM||!ACCESS_AUD||!ADMIN_EMAIL||!/^[a-z0-9-]+$/.test(ACCESS_TEAM))return false;
  const issuer='https://'+ACCESS_TEAM+'.cloudflareaccess.com';
  try{
    const {payload}=await jwtVerify(jwt,keyProvider(issuer),{
      issuer,audience:ACCESS_AUD,algorithms:['RS256'],requiredClaims:['exp','email','sub']
    });
    return typeof payload.email==='string'&&payload.email.toLowerCase()===ADMIN_EMAIL.trim().toLowerCase();
  }catch{return false}
}
