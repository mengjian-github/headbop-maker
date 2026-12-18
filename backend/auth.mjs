const lifetime=7*86400;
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
  if(sid)await db.prepare('DELETE FROM shipsite_sessions WHERE id=?').bind(sid).run();
  session('');return html&&!request.headers.has('x-requested-with')?redirect('/',303):json({ok:true});
 }
 if(route==='me'){
  const row=sid&&await db.prepare('SELECT profile FROM shipsite_sessions WHERE id=? AND expires>? AND host=?').bind(sid,Date.now(),url.host).first();
  return row?json({signedIn:true,user:JSON.parse(row.profile),plan:'free',subscription:false}):json({signedIn:false},401);
 }
 if(route==='google/start'){
  if(!ready)return html?redirect('/?sign_in=google_auth_not_configured'):json({error:'google_auth_not_configured'},409);
  const state=crypto.randomUUID();
  const path=query.get('returnTo')||'/';
  cookie('__Host-hb_flow',state+':'+encodeURIComponent(/^\/(?!\/)[^\\\s]{0,800}$/.test(path)?path:'/'),600);
  return redirect('https://accounts.google.com/o/oauth2/v2/auth?'+new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:callback,response_type:'code',scope:'openid email profile',state}));
 }
 if(route==='google/callback'){
  const [state,path]=(cookies['__Host-hb_flow']||'').split(':');
  cookie('__Host-hb_flow','',0);
  const fail=()=>redirect('/?sign_in=failed');
  if(query.get('error')==='access_denied')return redirect('/?sign_in=cancelled');
  if(!ready||!state||state!==query.get('state')||!query.get('code')||query.has('error'))return fail();
  try{
   const target=new URL(decodeURIComponent(path),url.origin);
   if(target.origin!==url.origin)return fail();
   const token=await fetch('https://oauth2.googleapis.com/token',{method:'POST',body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,code:query.get('code'),redirect_uri:callback,grant_type:'authorization_code'})});
   if(!token.ok)return fail();
   const {access_token}=await token.json();
   if(!access_token)return fail();
   const info=await fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:`Bearer ${access_token}`}});
   if(!info.ok)return fail();
   const {email,email_verified,name,picture}=await info.json();
   if(!email||email_verified!==true)return fail();
   const id=crypto.randomUUID();
   await db.batch([db.prepare('DELETE FROM shipsite_sessions WHERE expires<=? OR id=?').bind(Date.now(),sid),db.prepare('INSERT INTO shipsite_sessions(id,profile,expires,host) VALUES(?,?,?,?)').bind(id,JSON.stringify({email,name,picture}),Date.now()+lifetime*1000,url.host)]);
   session(id);return redirect(target.href);
  }catch{return fail()}
 }
 return json({error:'not_found'},404);
}
