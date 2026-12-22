// AQ Web Push gateway. Client access uses a publishable key; writes are exposed only
// through token-checked SECURITY DEFINER RPCs in the isolated Supabase push schema.
const crypto=require('node:crypto');
const webpush=require('web-push');
const env=process.env;
const hash=v=>crypto.createHash('sha256').update(v).digest('hex');
const configured=()=>env.AQ_PUSH_ENABLED==='true'&&['AQ_PUSH_SUPABASE_URL','AQ_PUSH_API_KEY','AQ_PUSH_DB_TOKEN','AQ_PUSH_AUTH_SUPABASE_URL','AQ_PUSH_AUTH_API_KEY','AQ_PUSH_VAPID_PUBLIC','AQ_PUSH_VAPID_PRIVATE','AQ_PUSH_VAPID_SUBJECT','AQ_PUSH_ADMIN_ID'].every(k=>!!env[k]);
function endpointAllowed(s){
 try{
  const u=new URL(s.endpoint),h=u.hostname.toLowerCase();
  const allowed=h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.notify.windows.com');
  return u.protocol==='https:'&&!u.port&&!u.username&&!u.password&&allowed&&s.endpoint.length<2048&&
   /^[A-Za-z0-9_-]{80,100}$/.test(s.keys?.p256dh||'')&&/^[A-Za-z0-9_-]{20,30}$/.test(s.keys?.auth||'');
 }catch{return false}
}
function originAllowed(req){
 const origin=String(req.headers.origin||'');
 if(env.AQ_PUSH_ORIGIN&&origin===env.AQ_PUSH_ORIGIN)return true;
 if(env.VERCEL_ENV!=='preview'||!origin)return false;
 try{const u=new URL(origin);return u.protocol==='https:'&&u.hostname.startsWith('al-qanon-')&&u.hostname.endsWith('.vercel.app')}catch{return false}
}
function setCors(req,res){
 const origin=String(req.headers.origin||'');
 if(origin&&originAllowed(req)){
  res.setHeader('Access-Control-Allow-Origin',origin);
  res.setHeader('Access-Control-Allow-Methods','GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
  res.setHeader('Access-Control-Max-Age','600');
  res.setHeader('Vary','Origin');
 }
}
async function rpc(name,body){
 const r=await fetch(env.AQ_PUSH_SUPABASE_URL.replace(/\/$/,'')+'/rest/v1/rpc/'+name,{
  method:'POST',headers:{apikey:env.AQ_PUSH_API_KEY,Authorization:'Bearer '+env.AQ_PUSH_API_KEY,'Content-Type':'application/json'},
  body:JSON.stringify({p_token:env.AQ_PUSH_DB_TOKEN,...body})
 });
 const text=await r.text();let data=null;try{data=text?JSON.parse(text):null}catch{}
 if(!r.ok){const e=Error('Push database request failed');e.status=r.status;throw e}return data;
}
async function admin(req){
 const token=/^Bearer (.+)$/.exec(req.headers.authorization||'')?.[1];if(!token)return false;
 const r=await fetch(env.AQ_PUSH_AUTH_SUPABASE_URL.replace(/\/$/,'')+'/auth/v1/user',{headers:{apikey:env.AQ_PUSH_AUTH_API_KEY,Authorization:'Bearer '+token}});
 if(!r.ok)return false;const u=await r.json();return u.id===env.AQ_PUSH_ADMIN_ID;
}
function validAlert(b){
 const title=String(b.title||'').trim(),path=String(b.path||'').trim();
 if(!title||title.length>120||!/^\/(?:articles\/[0-9]+\.html|\?lang=(?:ar|nl|tr|en)#articles\?article=[0-9]+)$/.test(path))return null;
 return {title,path};
}
async function publicConfig(){
 if(!configured())return {enabled:false,publicKey:null,previewTestEnabled:false,deviceTestEnabled:false};
 try{const ready=await rpc('web_push_ready',{});return {enabled:ready===true,publicKey:ready===true?env.AQ_PUSH_VAPID_PUBLIC:null,previewTestEnabled:ready===true&&env.VERCEL_ENV==='preview'&&env.AQ_PUSH_PREVIEW_TEST_ENABLED==='true',deviceTestEnabled:ready===true}}
 catch{return {enabled:false,publicKey:null,previewTestEnabled:false}}
}
module.exports=async function handler(req,res){
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 setCors(req,res);
 if(req.method==='OPTIONS')return originAllowed(req)?res.status(204).end():res.status(403).json({error:'Origin rejected'});
 if(req.method==='GET'&&req.query?.action==='config')return res.status(200).json(await publicConfig());
 if(req.method!=='POST')return res.status(405).json({error:'Method not allowed'});
 if(!originAllowed(req))return res.status(403).json({error:'Origin rejected'});
 const b=req.body&&typeof req.body==='object'?req.body:{};
 if(b.action==='config')return res.status(200).json(await publicConfig());
 if(!configured())return res.status(503).json({error:'Push is not configured'});
 try{
  const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim();
  const allowed=await rpc('web_push_allow_request',{p_key:hash('push:'+ip),p_limit:30});
  if(allowed!==true)return res.status(429).json({error:'Too many requests'});
  if(b.action==='subscribe'){
   if(b.consent!==true||!endpointAllowed(b.subscription)||!['ar','nl','tr','en'].includes(b.language))return res.status(400).json({error:'Invalid subscription'});
   const token=crypto.randomBytes(32).toString('base64url'),endpoint_hash=hash(b.subscription.endpoint);
   const saved=await rpc('web_push_subscribe',{p_endpoint_hash:endpoint_hash,p_unsubscribe_hash:hash(token),p_subscription:b.subscription,p_language:b.language});
   if(saved!==true)return res.status(400).json({error:'Invalid subscription'});
   return res.status(200).json({token});
  }
  if(b.action==='unsubscribe'){
   if(!endpointAllowed(b.subscription)||typeof b.token!=='string'||b.token.length>100)return res.status(400).json({error:'Invalid subscription'});
   await rpc('web_push_unsubscribe',{p_endpoint_hash:hash(b.subscription.endpoint),p_unsubscribe_hash:hash(b.token)});
   return res.status(200).json({ok:true});
  }
  if(b.action==='test-send'){
   if(env.AQ_PUSH_ENABLED!=='true')return res.status(403).json({error:'Device test disabled'});
   if(!endpointAllowed(b.subscription)||typeof b.token!=='string'||b.token.length>100)return res.status(400).json({error:'Invalid subscription'});
   const alert=validAlert(b);if(!alert)return res.status(400).json({error:'Invalid alert'});
   const rows=await rpc('web_push_get_target',{p_endpoint_hash:hash(b.subscription.endpoint),p_unsubscribe_hash:hash(b.token)});
   const row=Array.isArray(rows)?rows[0]:null;if(!row||row.subscription?.endpoint!==b.subscription.endpoint)return res.status(404).json({error:'This device is not subscribed'});
   webpush.setVapidDetails(env.AQ_PUSH_VAPID_SUBJECT,env.AQ_PUSH_VAPID_PUBLIC,env.AQ_PUSH_VAPID_PRIVATE);
   try{await webpush.sendNotification(row.subscription,JSON.stringify(alert),{TTL:300,timeout:10000});return res.status(200).json({delivered:1,failed:0})}
   catch(e){if(e.statusCode===404||e.statusCode===410)await rpc('web_push_unsubscribe',{p_endpoint_hash:hash(b.subscription.endpoint),p_unsubscribe_hash:hash(b.token)});return res.status(502).json({error:'Push delivery failed'})}
  }
  if(!['preview','send'].includes(b.action)||!await admin(req))return res.status(403).json({error:'Administrator required'});
  const alert=validAlert(b);if(!alert)return res.status(400).json({error:'Invalid title or article path'});
  const articleId=alert.path.match(/(?:articles\/|article=)([0-9]+)/)?.[1];
  if(b.action==='preview'){
   const published=await rpc('web_push_is_published',{p_article_id:Number(articleId)});
   if(published!==true)return res.status(400).json({error:'Published article required'});
   return res.status(200).json({alert});
  }
  if(env.VERCEL_ENV!=='production'||env.AQ_PUSH_SEND_ENABLED!=='true'||b.confirm!==true)return res.status(403).json({error:'Delivery disabled'});
  const published=await rpc('web_push_is_published',{p_article_id:Number(articleId)});
  if(published!==true)return res.status(400).json({error:'Published article required'});
  const fingerprint=hash(JSON.stringify(alert));
  try{const started=await rpc('web_push_start_dispatch',{p_fingerprint:fingerprint,...alert,p_admin_id:env.AQ_PUSH_ADMIN_ID});if(started!==true)return res.status(409).json({error:'Already dispatched'})}
  catch(e){if(e.status===409)return res.status(409).json({error:'Already dispatched'});throw e}
  webpush.setVapidDetails(env.AQ_PUSH_VAPID_SUBJECT,env.AQ_PUSH_VAPID_PUBLIC,env.AQ_PUSH_VAPID_PRIVATE);
  let delivered=0,failed=0,offset=0;
  for(;;){
   const rows=await rpc('web_push_list_subscriptions',{p_offset:offset,p_limit:100});
   if(!Array.isArray(rows)||!rows.length)break;
   const expired=[];
   await Promise.all(rows.map(async row=>{
    try{if(!endpointAllowed(row.subscription))throw Error('Invalid endpoint');await webpush.sendNotification(row.subscription,JSON.stringify(alert),{TTL:3600,timeout:10000});delivered++}
    catch(e){failed++;if(e.statusCode===404||e.statusCode===410)expired.push(row)}
   }));
   await Promise.all(expired.map(row=>rpc('web_push_delete_expired',{p_id:row.id})));
   offset+=rows.length-expired.length;if(rows.length<100)break;
  }
  await rpc('web_push_finish_dispatch',{p_fingerprint:fingerprint,p_status:failed?'partial':'complete',p_delivered:delivered,p_failed:failed});
  return res.status(200).json({delivered,failed});
 }catch{return res.status(500).json({error:'Request failed'})}
};
