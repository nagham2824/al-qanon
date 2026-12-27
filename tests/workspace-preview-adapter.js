(()=>{
'use strict';
const adminId='04a0788a-6043-4383-875e-8edd68c9adf3',volId='00000000-0000-4000-8000-000000000022';
const now=()=>new Date().toISOString();
const fixtures=[
 {id:901,title:'مقدمة في القانون العام',subtitle:'مقال تجريبي للمعاينة',content:'هذا نص تجريبي فقط.\n\n• فقرة أولى\n• فقرة ثانية',category:'public-law',language:'ar',author_name:'كاتب تجريبي',status:'published',created_at:now(),updated_at:now(),legal_area:'public-law',legal_branch:'constitutional',legal_subject:'fundamental',source_url:'https://example.invalid/source',source_urls:[],volunteer_id:'v1'},
 {id:902,title:'إجراءات قانونية — مسودة مراجعة',content:'نص تجريبي قيد المراجعة.',category:'refugee',language:'ar',author_name:'متطوع تجريبي',status:'pending_review',created_at:now(),updated_at:now(),source_urls:[],volunteer_id:'v1'},
 {id:903,title:'حقوق المقيمين',content:'نص تجريبي يحتاج إلى إضافة المصادر.',category:'resident',language:'ar',author_name:'متطوع تجريبي',status:'rejected',rejection_reason:'يرجى إضافة مصدر رسمي.',created_at:now(),updated_at:now(),source_urls:[],volunteer_id:'v1'}
];
fixtures.push({...fixtures[0],id:904,title:'Other volunteer published fixture',volunteer_id:'v2'},{...fixtures[0],id:905,title:'Second published fixture',volunteer_id:'v1'});
fixtures[0].created_at='2026-12-01T10:00:00Z';fixtures[0].updated_at='2026-12-02T10:00:00Z';
let removalRequests=[];
const translationFixtures=[{article_id:901,language:'nl',title:'Nederlandse testtitel',content:'Nederlandse testinhoud',status:'published'},{article_id:904,language:'en',title:'Private test translation',content:'Unpublished text',status:'draft'}];
let articles=fixtures.map(x=>({...x})),members=[{id:'v1',display_name:'متطوع تجريبي',status:'active',member_code_hint:'TEST',activated_at:now()}];
let conditions={id:'current',draft_translations:{ar:'شروط تجريبية غير منشورة.'},translations:{},published:false};let reviews=[{id:1,article_id:901,body:'تقييم تجريبي للمراجعة.',status:'pending',created_at:now()}];
let profile={display_name:'متطوع تجريبي',bio:'نبذة تجريبية.',preferred_language:'ar'};
let next=910;
function session(role){return {user:{id:role==='admin'?adminId:volId,email:'preview@example.invalid',app_metadata:{}},access_token:'preview-'+role,refresh_token:'preview-'+role}}
const log=[];
function createClient(url,key,opts={}){
 let role=opts.auth?.storageKey==='aq-volunteer-auth'?'volunteer':opts.auth?.storageKey==='aq-reader-auth'?'reader':'admin',s=null;
 try { const saved=sessionStorage.getItem('aq-demo-'+role);if(saved)s=session(role); }catch{}
 const events=[];
 function set(x){s=x;try{x?sessionStorage.setItem('aq-demo-'+role,'1'):sessionStorage.removeItem('aq-demo-'+role)}catch{};events.forEach(f=>f(x?'SIGNED_IN':'SIGNED_OUT',x));}
 const auth={getSession:async()=>({data:{session:s},error:null}),getUser:async()=>({data:{user:s?.user||null},error:null}),onAuthStateChange:f=>{events.push(f);return{data:{subscription:{unsubscribe(){}}}}},signInWithPassword:async ({email,password})=>{if(role!=='admin'||email!=='preview@example.invalid'||password!=='PreviewOnly!123')return{error:{message:'Synthetic preview credentials only'}};set(session(role));return{data:{user:s.user,session:s},error:null}},setSession:async ({access_token})=>{if(access_token!=='preview-'+role)return {error:{message:'Invalid demo token'}};set(session(role));return{data:{session:s,user:s.user},error:null}},signOut:async()=>{set(null);return{error:null}},refreshSession:async()=>({data:{session:s},error:null}),resetPasswordForEmail:async()=>({error:{message:'Disabled in isolated preview'}})};
 class Query{
  constructor(table){this.table=table;this.filters=[];this.op='select';this.payload=null;this.one=false;this.limitN=Infinity}
  select(){return this} eq(k,v){this.filters.push(r=>String(r[k])===String(v));return this} in(k,vs){this.filters.push(r=>vs.includes(r[k]));return this} order(){return this} range(a,b){this.offset=a;this.limitN=b-a+1;return this} limit(n){this.limitN=n;return this} maybeSingle(){this.one=true;return this} single(){this.one=true;return this}
  insert(p){this.op='insert';this.payload=p;return this} update(p){this.op='update';this.payload=p;return this} upsert(p){this.op='upsert';this.payload=p;return this} delete(){this.op='delete';return this}
  then(ok,err){return Promise.resolve().then(()=>this.run()).then(ok,err)}
  run(){if(this.table==='article_removal_requests'&&(!s||role!=='admin'||this.op!=='select'))return{data:null,error:{message:'Access denied'}};let rows=this.table==='article_removal_requests'?removalRequests:this.table==='articles'?articles:this.table==='article_translations'?translationFixtures:this.table==='volunteer_conditions'?[conditions]:this.table==='article_reviews'?reviews:[];let found=rows.filter(r=>this.filters.every(f=>f(r)));
   if(this.op!=='select'){if(role!=='admin'&&!(role==='reader'&&this.table==='article_reviews'))return {data:null,error:{message:'Preview access denied'}};if(this.table==='articles'&&!s)return{data:null,error:{message:'No session'}};if(this.table==='articles'&&this.op==='insert'){found=[...(Array.isArray(this.payload)?this.payload:[this.payload])].map(p=>({...p,id:next++,created_at:now()}));articles.push(...found)}else if(this.table==='articles'&&this.op==='update')found.forEach(r=>Object.assign(r,this.payload));else if(this.table==='articles'&&this.op==='delete')articles=articles.filter(r=>!found.includes(r));else if(this.table==='volunteer_conditions')conditions={...conditions,...this.payload};else if(this.table==='article_reviews')found.forEach(r=>Object.assign(r,this.payload))}
   if(this.table==='articles'&&!s)found=found.filter(r=>r.status==='published');
   return{data:this.one?(found[0]||null):found.slice(this.offset||0,(this.offset||0)+this.limitN),error:null}}
 }
 return {auth,from:t=>new Query(t),storage:{from:()=>({createSignedUrl:async()=>({data:null,error:null}),upload:async()=>({error:{message:'File upload disabled in offline preview'}})})}};
}
window.supabase={createClient};
window.fetch=async (url,options={})=>{
 let u=String(url);if(!u.includes('/functions/v1/volunteer-auth'))return new Response(JSON.stringify({error:'External requests blocked in isolated preview'}),{status:403});
 let body=JSON.parse(options.body||'{}'),action=body.action,token=options.headers?.Authorization||'';log.push(action);
 let send=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
 if(action==='login'){if(body.code!=='AQ-DEMO234567'||body.password!=='PreviewOnly!123')return send({error:'Synthetic demo credentials only'},401);return send({session:session('volunteer'),expiresAt:new Date(Date.now()+86400000).toISOString(),displayName:'متطوع تجريبي',mustChangePassword:false})}
 if(token==='Bearer preview-admin'){if(action==='resolve_article_removal'){let r=removalRequests.find(x=>x.article_id===body.article_id&&x.status==='pending');if(!r||typeof body.approve!=='boolean')return send({error:'Unavailable'},409);if(body.approve){articles=articles.filter(a=>a.id!==r.article_id);removalRequests=removalRequests.filter(x=>x!==r)}else r.status='declined';return send({success:true})}if(action==='list_volunteers')return send({volunteers:members});if(action==='create_volunteer'){members.push({id:'v'+next++,display_name:body.displayName,status:'invited',member_code_hint:'DEMO'});return send({memberCode:'AQ-DEMO000000'})}if(action==='set_volunteer_status'){let m=members.find(x=>x.id===body.volunteerId);if(m)m.status=body.status;return send({success:true})}}
 if(token!=='Bearer preview-volunteer')return send({error:'Preview access denied'},401);
 if(action==='get_profile'||action==='update_profile'){const l=body.profileLanguage;if(!['ar','nl','en','tr'].includes(l))return send({error:'Invalid language'},400);if(action==='update_profile'){profile['name_'+l]=body.displayName;profile['bio_'+l]=body.bio;profile.preferred_language=body.preferredLanguage;}return send({profile:{profile_language:l,display_name:profile['name_'+l]??(l==='ar'?profile.display_name:''),bio:profile['bio_'+l]??(l==='ar'?profile.bio:''),preferred_language:profile.preferred_language}})}
 if(action==='list_articles')return send({articles:articles.filter(x=>x.volunteer_id==='v1'&&(body.status==='all'||x.status===body.status)).map(x=>({...x,removal_request:removalRequests.find(r=>r.article_id===x.id)?.status||null})),hasMore:false});
 if(action==='withdraw_article'||action==='request_article_removal'){let a=articles.find(x=>x.id===body.article_id&&x.volunteer_id==='v1'&&x.status===(action==='withdraw_article'?'pending_review':'published'));if(!a)return send({error:'Unavailable'},409);if(action==='withdraw_article')a.status='withdrawn';else if(!removalRequests.some(r=>r.article_id===a.id))removalRequests.push({article_id:a.id,status:'pending',requested_at:now()});return send({success:true})}
 if(action==='submit_article'){let a={...body,id:next++,author_name:'متطوع تجريبي',volunteer_id:'v1',status:'pending_review',created_at:now(),updated_at:now()};articles.push(a);return send({article:a},201)}
 if(action==='resubmit_article'){let a=articles.find(x=>x.id===Number(body.article_id)&&x.volunteer_id==='v1'&&['rejected','withdrawn'].includes(x.status));if(!a)return send({error:'Article unavailable'},409);Object.assign(a,body,{status:'pending_review'});return send({article:a})}
 return send({error:'Operation disabled in isolated preview'},403)
};
window.AQDemo={log,articles:()=>articles,removalRequests:()=>removalRequests};
})();
