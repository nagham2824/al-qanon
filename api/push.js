// Web Push gateway. No database or delivery is enabled without explicit server configuration.
const crypto=require('node:crypto');
const webpush=require('web-push');
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const env=process.env;
const configured=()=>env.AQ_PUSH_ENABLED==='true'&&['AQ_PUSH_SUPABASE_URL','AQ_PUSH_SERVICE_ROLE_KEY','AQ_PUSH_VAPID_PUBLIC','AQ_PUSH_VAPID_PRIVATE','AQ_PUSH_VAPID_SUBJECT','AQ_PUSH_ORIGIN','AQ_PUSH_ADMIN_ID'].every(k=>!!env[k]);
function endpointAllowed(s){
 try{
  const u=new URL(s.endpoint),h=u.hostname.toLowerCase();
  const allowed=h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.notify.windows.com');
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&allowed&&s.endpoint.length<2048&&
   /^[A-Za-z0-9_-]{80,100}$/.test(s.keys?.p256dh||'')&&/^[A-Za-z0-9_-]{20,30}$/.test(s.keys?.auth||'');
 }catch{return false}
}
async function db(path,method='GET',body,prefer){
 const r=await fetch(env.AQ_PUSH_SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/'+path,{
  method,headers:{apikey:env.AQ_PUSH_SERVICE_ROLE_KEY,Authorization:'Bearer '+env.AQ_PUSH_SERVICE_ROLE_KEY,'Content-Type':'application/json',...(prefer?{Prefer:prefer}:{})},
  ...(body===undefined?{}:{body:JSON.stringify(body)})
 });
 const text=await r.text();let data=null;try{data=text?JSON.parse(text):null}catch{}
 if(!r.ok){const e=Error('Database request failed');e.code=data?.code;e.status=r.status;throw e}return data;
}
async function admin(req){
 const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];if(!token)return false;
 const r=await fetch(env.AQ_PUSH_SUPABASE_URL.replace(/\/$/,'')+'/auth/v1/user',{headers:{apikey:env.AQ_PUSH_SERVICE_ROLE_KEY,Authorization:'Bearer '+token}});
 if(!r.ok)return false;const u=await r.json();return u.id===env.AQ_PUSH_ADMIN_ID;
}
function validAlert(b){
 const title=String(b.title||'').trim(),path=String(b.path||'').trim();
 // Only internal article links, never external URLs or executable schemes.
 if(!title||title.length>120||!/^\/(?:articles\/[0-9]+\.html|\?lang=(?:ar|nl|tr|en)#articles\?article=[0-9]+)$/.test(path))return null;
 return {title,path};
}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 const b=req.body&&typeof req.body==='object'?req.body:{};
 if(b.action==='config')return res.status(200).json({enabled:configured(),publicKey:configured()?env.AQ_PUSH_VAPID_PUBLIC:null});
 if(!configured())return res.status(503).json({error:'Push is not configured'});
 if(req.headers.origin!==env.AQ_PUSH_ORIGIN)return res.status(403).json({error:'Origin rejected'});
 try{
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const allowed=await db('rpc/web_push_allow_request','POST',{p_key:hash('push:'+ip),p_limit:30});
  if(allowed!==true)return res.status(429).json({error:'Too many requests'});
  if(b.action==='subscribe'){
   if(b.consent!==true||!endpointAllowed(b.subscription)||!['ar','nl','tr','en'].includes(b.language))return res.status(400).json({error:'Invalid subscription'});
   const token=crypto.randomBytes(32).toString('base64url'), endpoint_hash=hash(b.subscription.endpoint);
   await db('web_push_subscriptions?on_conflict=endpoint_hash','POST',{endpoint_hash,subscription:b.subscription,unsubscribe_hash:hash(token),language:b.language,consent_at:new Date().toISOString()},'resolution=merge-duplicates,return=minimal');
   return res.status(200).json({token});
  }
  if(b.action==='unsubscribe'){
   if(!endpointAllowed(b.subscription)||typeof b.token!=='string'||b.token.length>100)return res.status(400).json({error:'Invalid subscription'});
   await db('web_push_subscriptions?endpoint_hash=eq.'+hash(b.subscription.endpoint)+'&unsubscribe_hash=eq.'+hash(b.token),'DELETE');
   return res.status(200).json({ok:true});
  }
  if(!['preview','send'].includes(b.action)||!await admin(req))return res.status(403).json({error:'Administrator required'});
  const alert=validAlert(b);if(!alert)return res.status(400).json({error:'Invalid title or article path'});
  const articleId=alert.path.match(/(?:articles\/|article=)([0-9]+)/)?.[1];
  const published=await db('articles?select=id&id=eq.'+articleId+'&status=eq.published&limit=1');
  if(!published.length)return res.status(400).json({error:'Published article required'});
  if(b.action==='preview')return res.status(200).json({alert});
  // Preview deployments can never send, even if a key is accidentally configured.
  if(env.VERCEL_ENV!=='production'||env.AQ_PUSH_SEND_ENABLED!=='true'||b.confirm!==true)return res.status(403).json({error:'Delivery disabled'});
  const fingerprint=hash(JSON.stringify(alert));
  try{await db('web_push_dispatches','POST',{fingerprint,...alert,created_by:env.AQ_PUSH_ADMIN_ID,status:'sending'},'return=minimal')}
  catch(e){if(e.code==='23505')return res.status(409).json({error:'Already dispatched'});throw e}
  webpush.setVapidDetails(env.AQ_PUSH_VAPID_SUBJECT,env.AQ_PUSH_VAPID_PUBLIC,env.AQ_PUSH_VAPID_PRIVATE);
  let delivered=0,failed=0,offset=0;
  // Bounded pages keep memory use predictable. Large audiences need a durable job worker.
  for(;;){
   const rows=await db('web_push_subscriptions?select=id,subscription&order=id&limit=100&offset='+offset);
   if(!rows.length)break;
   const expired=[];
   await Promise.all(rows.map(async row=>{
    try{if(!endpointAllowed(row.subscription))throw Error('Invalid endpoint');
     await webpush.sendNotification(row.subscription,JSON.stringify(alert),{TTL:3600,timeout:10000});delivered++;
    }catch(e){failed++;if(e.statusCode===404||e.statusCode===410)expired.push(row.id)}
   }));
   // Defer removal until after paging to avoid skipping rows.
   if(expired.length)await db('web_push_subscriptions?id=in.('+expired.join(',')+')','DELETE');
   offset+=rows.length-expired.length;if(rows.length<100)break;
  }
  await db('web_push_dispatches?fingerprint=eq.'+fingerprint,'PATCH',{status:failed?'partial':'complete',delivered,failed});
  return res.status(200).json({delivered,failed});
 }catch{return res.status(500).json({error:'Request failed'})}
};
