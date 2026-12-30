const lifetime=7*86400;

async function sha256Hex(value){
 const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value));
 return [...new Uint8Array(hash)].map(byte=>byte.toString(16).padStart(2,'0')).join('');
}

/**
 * The signed-in row for a request, from either session format the table holds:
 * the direct Google flow's legacy rows (id = cookie token, profile JSON,
 * expires ms, host) or the platform auth module's rows (token_hash = SHA-256
 * hex of the shipsite_session cookie token, user_email, expires_at ISO).
 */
async function findSessionRow(request,env,url){
 const sid=(request.headers.get('cookie')||'').split(/; */).find(s=>s.startsWith('shipsite_session='))?.slice(17)||'';
 if(!sid||!env.DB)return null;
 try{
  const legacy=await env.DB.prepare('SELECT id,profile,user_sub FROM shipsite_sessions WHERE id=? AND expires>? AND host=?').bind(sid,Date.now(),url.host).first();
  if(legacy){
   const profile=JSON.parse(legacy.profile);
   const email=typeof profile?.email==='string'?profile.email.trim().toLowerCase():'';
   const sub=typeof profile?.sub==='string'?profile.sub:(typeof legacy.user_sub==='string'?legacy.user_sub:'');
   return email?{id:legacy.id,kind:'legacy',profile:{email,sub,name:typeof profile.name==='string'?profile.name:'',picture:typeof profile.picture==='string'?profile.picture:''}}:null;
  }
  const row=await env.DB.prepare('SELECT id,user_email,user_sub FROM shipsite_sessions WHERE token_hash=? AND expires_at>?').bind(await sha256Hex(sid),new Date().toISOString()).first();
  if(!row||typeof row.user_email!=='string'||!row.user_email)return null;
  return {id:row.id,kind:'auth',profile:{email:row.user_email,sub:typeof row.user_sub==='string'?row.user_sub:'',name:'',picture:''}};
 }catch{return null}
}

/** The signed-in account for a request (its verified Google email), or null. */
export async function readSession(request,env,url){
 return (await findSessionRow(request,env,url))?.profile||null;
}

export async function auth(request,env){
 const url=new URL(request.url), route=url.pathname.slice(10), query=url.searchParams;
 const ready=Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
 const headers=new Headers({'cache-control':'no-store','referrer-policy':'no-referrer','x-content-type-options':'nosniff','strict-transport-security':'max-age=31536000','x-robots-tag':'noindex, nofollow'});
 const json=(data,status=200)=>Response.json(data,{headers,status});
 const redirect=(location,status=302)=>{headers.set('Location',location);return new Response(null,{headers,status})};
 const cookie=(key,value,age)=>headers.append('Set-Cookie',`${key}=${value}; Path=/; Secure; SameSite=Lax; Max-Age=${age}${key.endsWith('_hint')?'':'; HttpOnly'}`);
 const cookies=Object.fromEntries((request.headers.get('cookie')||'').split(/; */).map(s=>s.split('=')));
 const sid=cookies.shipsite_session||'';
 const html=request.headers.get('accept')?.includes('text/html');
 const callback=`https://${url.host}/api/auth/google/callback`;
 const session=(id)=>{cookie('shipsite_session',id,id?lifetime:0);cookie('shipsite_session_hint',id?'1':'',id?lifetime:0)};
 const db=env.DB;
 if(route==='config')return json({sign_in_ready:ready});
 if(route==='logout'){
  if(request.method!=='POST'||(request.headers.has('origin')&&request.headers.get('origin')!==url.origin))return json({error:'invalid_request'},403);
  if(sid)await db.prepare('DELETE FROM shipsite_sessions WHERE id=? OR token_hash=?').bind(sid,await sha256Hex(sid)).run();
  session('');return html&&!request.headers.has('x-requested-with')?redirect('/',303):json({ok:true});
 }
 if(route==='me'){
  const found=await findSessionRow(request,env,url);
  const user=found?.profile||null;
  const paid=user&&env.DB?await db.prepare("SELECT COUNT(*) AS n FROM hb_grants WHERE (user_sub=? OR user_email=?) AND mode=? AND status='active'").bind(String(user.sub||''),String(user.email||'').trim().toLowerCase(),env.SHIPSITE_ENVIRONMENT==='production'?'live':'test').first():null;
  return user?json({signedIn:true,user,plan:Number(paid?.n??0)>0?'hd-export':'free',subscription:false}):json({signedIn:false},401);
 }
 if(route==='google/start'){
  if(!ready)return html?redirect('/?sign_in=google_auth_not_configured'):json({error:'google_auth_not_configured'},409);
  const state=crypto.randomUUID(), nonce=crypto.randomUUID();
  const path=query.get('returnTo')||'/';
  cookie('__Host-hb_flow',state+':'+nonce+':'+encodeURIComponent(/^\/(?!\/)[^\\\s]{0,800}$/.test(path)?path:'/'),600);
  return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'openid email profile',state,nonce}));
 }
 if(route==='google/callback'){
  const [state,nonce,path]=(cookies['__Host-hb_flow']||'').split(':');
  cookie('__Host-hb_flow','',0);
  const fail=()=>redirect('/?sign_in=failed');
  if(query.get('error')==='access_denied')return redirect('/?sign_in=cancelled');
  if(!ready||!state||!nonce||!path||state!==query.get('state')||!query.get('code')||query.has('error'))return fail();
  try{
   const target=new URL(decodeURIComponent(path),url.origin);
   if(target.origin!==url.origin)return fail();
   const token=await fetch('https://oauth2.googleapis.com/token',{method:'POST',redirect:'manual',body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,code:query.get('code'),redirect_uri:callback,grant_type:'authorization_code'})});
   if(!token.ok)return fail();
   // OIDC Core 3.1.3.7: only trust tokens received directly over authenticated
   // TLS from the fixed token endpoint above, never tokens supplied by a browser.
   const {id_token,access_token}=await token.json();
   if(!access_token||typeof id_token!=='string')return fail();
   const parts=id_token.split('.');
   if(parts.length!==3||!parts.every(part=>/^[A-Za-z0-9_-]+$/.test(part)))return fail();
   const decode=part=>JSON.parse(new TextDecoder().decode(Uint8Array.from(
    atob(part.replace(/-/g,'+').replace(/_/g,'/')),char=>char.charCodeAt(0))));
   const {iss,aud,azp,sub,exp,iat,nonce:returnedNonce}=decode(parts[1]);
   const now=Date.now()/1000;
   if(decode(parts[0]).alg!=='RS256'||!['https://accounts.google.com','accounts.google.com'].includes(iss)||
      aud!==env.GOOGLE_CLIENT_ID||(azp!==undefined&&azp!==aud)||returnedNonce!==nonce||
      typeof sub!=='string'||!sub||!Number.isFinite(exp)||exp<=now||!Number.isFinite(iat)||iat>now+60)return fail();
   const info=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{redirect:'manual',headers:{Authorization:`Bearer ${access_token}`}});
   if(!info.ok)return fail();
   const {sub:profileSubject,email,email_verified,name,picture}=await info.json();
   if(profileSubject!==sub||typeof email!=='string'||!email||email_verified!==true)return fail();
   const id=crypto.randomUUID();
   await db.batch([db.prepare('DELETE FROM shipsite_sessions WHERE expires<=? OR id=?').bind(Date.now(),sid),db.prepare('INSERT INTO shipsite_sessions(id,profile,expires,host,user_sub,user_email) VALUES(?,?,?,?,?,?)').bind(id,JSON.stringify({email,name,picture,sub}),Date.now()+lifetime*1000,url.host,sub,email)]);
   session(id);return redirect(target.href);
  }catch{return fail()}
 }
 return json({error:'not_found'},404);
}
