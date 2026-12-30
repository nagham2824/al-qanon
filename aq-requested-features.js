// Isolated, synthetic-only browser database for review deployments. Never used on the official domain.
(function(){
'use strict';
const host=location.hostname;
if(!(host==='localhost'||host==='127.0.0.1'||host.endsWith('.vercel.app')||host.endsWith('.workers.dev')))return;
const now=()=>new Date().toISOString();
const sampleArticles=[
 {article_id:-101,language:'ar',title:'مقال تجريبي للمعاينة',status:'published'},
 {article_id:-101,language:'nl',title:'Voorbeeldartikel voor de preview',status:'published'},
 {article_id:-101,language:'tr',title:'Önizleme örnek yazısı',status:'published'},
 {article_id:-101,language:'en',title:'Preview sample article',status:'published'}
];
// Synthetic regression fixtures: one untranslated published article and a draft.
const sampleBaseArticles=[
 {id:-101,language:'ar',title:'مقال تجريبي للمعاينة',status:'published'},
 {id:-102,language:'ar',title:'مقال أصلي تجريبي بلا ترجمة',status:'published'},
 {id:-103,language:'ar',title:'مسودة تجريبية غير منشورة',status:'pending_review'}
];
const smokeScope=new URLSearchParams(location.search).get('smoke');const previewScope=smokeScope&&/^[a-z0-9-]{1,60}$/i.test(smokeScope)?'-smoke-'+smokeScope:'';
const database=new Promise((resolve,reject)=>{
 const request=indexedDB.open('aq-qanon-synthetic-preview-v1'+previewScope,1);
 request.onupgradeneeded=()=>request.result.createObjectStore('state');
 request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
});
let chain=Promise.resolve();
function stateWork(fn){
 const operation=chain.then(async()=>{
  const db=await database;
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('state','readwrite'), store=tx.objectStore('state'), req=store.get('data');
   let result;
   req.onsuccess=()=>{try{const state=req.result||{users:[],tables:{},newsletter:[]};if(window.AQDemo&&!state.ratingPreviewSeeded){const rows=state.tables.article_reviews||=[];rows.push({id:'rating-demo-1',user_id:'synthetic-demo-1',article_id:901,body:'تقييم تجريبي للمعاينة فقط.',rating:5,status:'approved',created_at:now()},{id:'rating-demo-2',user_id:'synthetic-demo-2',article_id:901,body:'',rating:4,status:'approved',created_at:now()},{id:'rating-demo-legacy',user_id:'synthetic-demo-3',article_id:901,body:'تعليق قديم تجريبي دون نجوم.',rating:null,status:'approved',created_at:now()});state.ratingPreviewSeeded=true;}result=fn(state);store.put(state,'data')}catch(e){tx.abort();reject(e)}};
   tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Preview database error'));
  });
 });chain=operation.catch(()=>{});return operation;
}
const sid='aq-synthetic-preview-session'+previewScope;
let session=null;
try{session=JSON.parse(sessionStorage.getItem(sid)||'null')}catch{}
function setSession(s){session=s;if(s)sessionStorage.setItem(sid,JSON.stringify(s));else sessionStorage.removeItem(sid);return s}
function publicSession(u){return {user:{id:u.id,email:u.email},access_token:'synthetic-preview-only'}}
function fail(message){return {data:null,error:{message}}}
async function digest(password,salt){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bytes=await crypto.subtle.deriveBits({name:'PBKDF2',salt:new TextEncoder().encode(salt),iterations:150000,hash:'SHA-256'},key,256);
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('');
}
async function authAction(kind,args={}){
 try{
  if(kind==='getSession')return {data:{session},error:null};
  if(kind==='signOut'){setSession(null);return {error:null}}
  if(kind==='updateUser'){
   if(!session||!args.password||args.password.length<12)return fail('A signed-in preview account and 12-character password are required.');
   const salt=crypto.randomUUID(),hash=await digest(args.password,salt);
   await stateWork(s=>{const u=s.users.find(u=>u.id===session.user.id);if(!u)throw Error('Account not found');Object.assign(u,{salt,hash})});
   return {data:{user:session.user},error:null};
  }
  const email=String(args.email||'').trim().toLowerCase(),password=String(args.password||'');
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||password.length<12)return fail('Use a valid test email and at least 12 password characters.');
  if(kind==='signUp'){
   const salt=crypto.randomUUID(),hash=await digest(password,salt),id=crypto.randomUUID();
   const user=await stateWork(s=>{if(s.users.some(u=>u.email===email))throw Error('Test account already exists.');const u={id,email,salt,hash,role:'reader'};s.users.push(u);return u});
   const result=setSession(publicSession(user));return {data:{session:result,user:result.user},error:null};
  }
  const u=await stateWork(s=>s.users.find(u=>u.email===email));
  if(!u||await digest(password,u.salt)!==u.hash)return fail('Invalid test credentials.');
  const result=setSession(publicSession(u));return {data:{session:result,user:result.user},error:null};
 }catch(e){return fail(e.message)}
}
const auth=Object.fromEntries(['getSession','signOut','signUp','signInWithPassword','updateUser'].map(k=>[k,a=>authAction(k,a)]));
const allowed=new Set(['reader_profiles','reader_bookmarks','reader_reading_history','article_reviews']);
class Query{
 constructor(table){this.table=table;this.filters=[];this.op='select';this.values=null;this.maximum=Infinity;this.single=false}
 select(){return this} eq(k,v){this.filters.push(r=>String(k==='review_revision'?(r[k]??0):r[k])===String(v));return this}
 in(k,v){this.filters.push(r=>v.map(String).includes(String(r[k])));return this}
 order(k,o={}){this.sort=[k,o.ascending!==false];return this}
 limit(n){this.maximum=n;return this} range(start,end){this.offset=start;this.maximum=end+1;return this} maybeSingle(){this.single=true;return this}
 insert(v){this.op='insert';this.values=v;return this} upsert(v){this.op='upsert';this.values=v;return this}
 update(v){this.op='update';this.values=v;return this} delete(){this.op='delete';return this}
 then(resolve,reject){return this.run().then(resolve,reject)}
 async run(){try{return await stateWork(s=>{
  const uid=session?.user.id,role=window.AQDemo&&typeof isAdmin!=='undefined'&&isAdmin?'admin':s.users.find(u=>u.id===uid)?.role;
  const published=typeof publishedTranslations!=='undefined'&&Array.isArray(publishedTranslations)?publishedTranslations.filter(r=>r.status==='published'):[];
  const available=[...sampleArticles,...published];
  const baseArticles=[...sampleBaseArticles,...(typeof articles!=='undefined'&&Array.isArray(articles)?articles.filter(a=>a.status==='published').map(a=>({id:Number(a.id),title:a.title,language:a.language,status:a.status})):[])];
  if(this.table==='legal_glossary'){
   const rows=s.tables.legal_glossary??=(Array.from({length:9},(_,i)=>({id:'demo-glossary-'+(i+1),status:'published',legacy_seed:true,source_url:null,updated_at:now(),...Object.fromEntries(['ar','nl','en','tr'].flatMap(l=>[['term_'+l,({ar:'مصطلح تجريبي',nl:'Voorbeeldbegrip',en:'Sample term',tr:'Örnek terim'})[l]+' '+(i+1)],['definition_'+l,({ar:'شرح اصطناعي للمعاينة فقط.',nl:'Fictieve uitleg, alleen voor de preview.',en:'Synthetic explanation for preview only.',tr:'Yalnızca önizleme için örnek açıklama.'})[l]]]))})));
   const adminRole=role==='admin', matches=r=>this.filters.every(f=>f(r));
   if(this.op==='select'){let data=rows.filter(r=>(r.status==='published'||adminRole)&&matches(r));if(this.sort){const [k,asc]=this.sort;data.sort((a,b)=>String(a[k]).localeCompare(String(b[k]))*(asc?1:-1))}data=data.slice(this.offset||0,this.maximum);return {data:this.single?(data[0]||null):data,error:null}}
   if(!adminRole||!['insert','update'].includes(this.op))throw Error('Access denied.');
   const v=this.values,fields=['ar','nl','en','tr'].flatMap(l=>['term_'+l,'definition_'+l]);if(Object.keys(v).some(k=>!fields.includes(k)&&!['source_url','status','updated_at'].includes(k)))throw Error('Invalid field.');
   if(!['draft','pending_review','published','unpublished'].includes(v.status))throw Error('Invalid status.');
   if(v.status==='published'&&(fields.some(k=>!String(v[k]||'').trim())||!/^https:\/\/[^\s]+$/.test(v.source_url||'')))throw Error('Incomplete publication.');
   if(this.op==='insert'){const r={...v,id:crypto.randomUUID(),legacy_seed:false,updated_at:now()};rows.push(r);return {data:[r],error:null}}
   const targets=rows.filter(matches);targets.forEach(r=>Object.assign(r,v));return {data:targets,error:null};
  }
  if(this.table==='volunteer_conditions'){
   const row=s.conditions||null;
   if(this.op==='select'){const data=row&&(row.published||role==='admin')&&this.filters.every(f=>f(row))?row:null;return {data:this.single?data:(data?[data]:[]),error:null}}
   if(this.op==='upsert'&&role==='admin'){s.conditions={...s.conditions,...this.values};return {data:s.conditions,error:null}}
   throw Error('Access denied.');
  }
  if(this.table==='article_translations')return {data:available.filter(r=>this.filters.every(f=>f(r))),error:null};
  if(this.table==='articles'&&this.op==='select'){let data=baseArticles.filter(r=>this.filters.every(f=>f(r)));if(this.sort){const [k,asc]=this.sort;data.sort((a,b)=>(Number(a[k])-Number(b[k]))*(asc?1:-1))}return {data,error:null}}
  if(!allowed.has(this.table))throw Error('Unsupported preview table');
  const rows=s.tables[this.table]||=([]);
  const visible=r=>this.table==='article_reviews'?(r.status==='approved'||r.user_id===uid||role==='admin'):!!uid&&r.user_id===uid;
  const matches=r=>this.filters.every(f=>f(r));
  if(this.op==='select'){
   let data=rows.filter(r=>visible(r)&&matches(r));
   if(this.sort){const [k,asc]=this.sort;data.sort((a,b)=>String(a[k]||'').localeCompare(String(b[k]||''))*(asc?1:-1))}
   data=data.slice(this.offset||0,this.maximum);return {data:this.single?(data[0]||null):data,error:null};
  }
  if(!uid&&!(role==='admin'&&this.op==='update'))throw Error('Sign in to the synthetic preview first.');
  if(this.op==='insert'||this.op==='upsert'){
   const r={...this.values};r.user_id??=uid;
   if(r.user_id!==uid)throw Error('Access denied.');
   if(this.table==='article_reviews'){
    if(this.op!=='insert'||!Number.isInteger(r.rating)||r.rating<1||r.rating>5||String(r.body||'').trim().length>500||!baseArticles.some(a=>String(a.id)===String(r.article_id)&&a.status==='published'))throw Error('Invalid review.');
    if(rows.some(x=>x.user_id===uid&&x.article_id===r.article_id))throw Error('A review already exists for this article.');
    Object.assign(r,{id:crypto.randomUUID(),status:'pending',display_name_at_post:'Preview reader',created_at:now(),review_revision:0});
   }else r.created_at??=now();
   const keys=this.table==='reader_profiles'?['user_id']:['user_id','article_id'];
   const i=rows.findIndex(x=>keys.every(k=>x[k]===r[k]));
   if(i>=0){if(this.op!=='upsert')throw Error('Already exists.');Object.assign(rows[i],r)}else rows.push(r);
   return {data:r,error:null};
  }
  if(this.op==='delete'){for(let i=rows.length-1;i>=0;i--)if(visible(rows[i])&&matches(rows[i])&&rows[i].user_id===uid)rows.splice(i,1);return {data:null,error:null}}
  if(this.op==='update'){
   if(this.table!=='article_reviews')throw Error('Access denied.');
   const v=this.values,targets=rows.filter(matches).filter(r=>role==='admin'||r.user_id===uid);
   if(role==='admin'&&['approved','rejected'].includes(v.status)){targets.forEach(r=>Object.assign(r,v));}
   else{
    if(v.status!=='pending'||v.moderated_at!==null||!Number.isInteger(v.rating)||v.rating<1||v.rating>5||String(v.body||'').trim().length>500||Object.keys(v).some(k=>!['body','rating','status','moderated_at'].includes(k)))throw Error('Access denied.');
    targets.forEach(r=>{if(!baseArticles.some(a=>String(a.id)===String(r.article_id)&&a.status==='published'))throw Error('Not published');Object.assign(r,v,{review_revision:(r.review_revision||0)+1})});
   }
   return {data:this.single?(targets[0]||null):targets,error:null};
  }
  throw Error('Unsupported operation');
 })}catch(e){return fail(e.message)}}
}
async function newsletter(b){
 try{return await stateWork(s=>{
  const email=String(b.email||'').trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Invalid test email.');
  if(b.action==='subscribe'&&b.consent===true){if(s.newsletter.some(x=>x.email===email&&x.status==='active'))return {alreadySubscribed:true};const manageToken=crypto.randomUUID()+crypto.randomUUID();s.newsletter=s.newsletter.filter(x=>x.email!==email);s.newsletter.push({email,manageToken,consent_at:now(),status:'active'});return {manageToken}}
  if(b.action==='unsubscribe'){const row=s.newsletter.find(x=>x.email===email&&x.manageToken===b.manageToken);if(row)row.status='unsubscribed';return {ok:true}}
  throw Error('Consent is required.');
 })}catch(e){throw e}
}
// Explicit demo identities are local to this browser and never grant real project privileges.
async function demoRole(role){
 if(!['volunteer','admin'].includes(role))throw Error('Invalid demo role.');
 const u=await stateWork(s=>{let u=s.users.find(x=>x.role===role);if(!u){u={id:crypto.randomUUID(),email:role+'@example.invalid',role};s.users.push(u)}return u});
 return setSession(publicSession(u));
}
window.AQ_PREVIEW_STORE={auth,from:t=>new Query(t),rpc:async(name,args={})=>{const uid=session?.user.id;if(!uid)return fail('Access denied');if(name==='aq_my_reviews')return new Query('article_reviews').select().eq('user_id',uid).order('created_at',{ascending:false});if(name==='aq_edit_my_review'){const q=new Query('article_reviews').update({body:args.p_body,rating:args.p_rating,status:'pending',moderated_at:null}).eq('id',args.p_id).eq('user_id',uid).eq('review_revision',args.p_revision).maybeSingle();const result=await q;return {data:!!result.data,error:result.error}}return fail('Invalid RPC')},newsletter,demoRole,stateWork,getRole:()=>stateWork(s=>s.users.find(u=>u.id===session?.user.id)?.role||null)};
})();

(function(){
'use strict';
const X={
ar:{privateLaw:'القانون الخاص',general:'معلومات قانونية عامة',student:'الطلاب والباحثون',refugee:'اللاجئون والحماية',resident:'المقيمون',backendNotConfigured:'قاعدة بيانات المعاينة غير مربوطة بعد؛ لم يتم إرسال أو حفظ أي شيء.',side:'التنقل',home:'الرئيسية',laws:'القانون العام',articles:'المقالات',about:'من نحن',volunteer:'التطوع',faq:'الأسئلة الشائعة',glossary:'مسرد المصطلحات',newsletter:'النشرة والتحديثات',account:'حساب القارئ',openMenu:'فتح القائمة',closeMenu:'إغلاق القائمة',glossaryTitle:'مسرد المصطلحات القانونية',glossaryLead:'شرح مبسّط لمصطلحات قانونية شائعة باللغات الأربع. اختر لغة العرض وابحث عن المصطلح.',searchTerm:'ابحث عن مصطلح',newsletterTitle:'النشرة والتحديثات القانونية',newsletterLead:'اختر الاشتراك طوعاً لتصلك لاحقاً إشعارات عن المقالات الجديدة والتغييرات التشريعية ذات الصلة. لا تُرسل هذه المعاينة رسائل بريدية.',email:'البريد الإلكتروني',consent:'أوافق صراحةً على حفظ بريدي لغرض النشرة والتحديثات القانونية.',subscribe:'تسجيل موافقة الاشتراك',unsubscribe:'إلغاء الاشتراك',manageToken:'رمز إدارة الاشتراك',tokenHelp:'احتفظ بالرمز الظاهر بعد الاشتراك. تحتاجه لإلغاء الاشتراك. لا تُرسل رسائل في هذه المعاينة.',newsletterDisabled:'خدمة الاشتراك غير مفعّلة في هذه المعاينة بعد.',accountTitle:'حساب القارئ',accountLead:'أنشئ حساباً لحفظ المقالات وسجل القراءة واختيار اللغة المفضلة.',signup:'إنشاء حساب',login:'تسجيل الدخول',logout:'تسجيل الخروج',password:'كلمة المرور',displayName:'الاسم الظاهر',preferredLanguage:'اللغة المفضلة',saveProfile:'حفظ المعلومات',changePassword:'تغيير كلمة المرور',newPassword:'كلمة المرور الجديدة',saved:'مقالاتي المحفوظة',history:'سجل القراءة',signInFirst:'سجّل الدخول لاستخدام هذه الميزة.',emptySaved:'لا توجد مقالات محفوظة بعد.',emptyHistory:'سيظهر هنا ما تقرؤه من المقالات.',saveArticle:'حفظ المقال',removeBookmark:'إزالة من المحفوظات',reviewsTitle:'تقييمات القرّاء',reviewsLead:'التقييمات تظهر بعد إرسالها من حساب قارئ ومراجعتها. لا توجد تقييمات تجريبية.',article:'المقال',yourReview:'اكتب رأيك في فائدة المقال (حتى 500 حرف)',submitReview:'إرسال للمراجعة',reviewPending:'وصل تقييمك وسيظهر بعد مراجعته.',noReviews:'لا توجد تقييمات منشورة لهذا المقال بعد.',reviewFrom:'من حساب قارئ',publishedOn:'نُشر في',reviewError:'تعذر إكمال الطلب. حاول لاحقاً.',onlyReaders:'التقييم متاح للحسابات المسجلة فقط.',pendingReviews:'مراجعات بانتظار الموافقة',approve:'موافقة',reject:'رفض',volProfile:'معلومات حساب المتطوع',bio:'نبذة عنك',avatar:'الصورة الشخصية',save:'حفظ',profileSaved:'تم حفظ المعلومات.',newsletterOk:'تم تسجيل موافقتك. احفظ رمز إلغاء الاشتراك التالي؛ لا تُرسل رسائل فعلية من هذه المعاينة.',unsubOk:'إذا كان الرمز والبريد متطابقين، أُلغي الاشتراك.',consentRequired:'يجب اختيار الموافقة قبل الاشتراك.',reviewSource:'حساب قارئ مسجل'},
nl:{privateLaw:'Privaatrecht',general:'Algemene juridische informatie',student:'Studenten en onderzoekers',refugee:'Vluchtelingen en bescherming',resident:'Inwoners',backendNotConfigured:'De previewdatabase is nog niet gekoppeld; er is niets verzonden of opgeslagen.',side:'Navigatie',home:'Home',laws:'Algemeen recht',articles:'Artikelen',about:'Over ons',volunteer:'Vrijwilligers',faq:'Veelgestelde vragen',glossary:'Juridische begrippen',newsletter:'Nieuwsbrief en updates',account:'Lezersaccount',openMenu:'Menu openen',closeMenu:'Menu sluiten',glossaryTitle:'Juridische begrippenlijst',glossaryLead:'Eenvoudige uitleg van veelgebruikte juridische begrippen in vier talen.',searchTerm:'Zoek een begrip',newsletterTitle:'Nieuwsbrief en juridische updates',newsletterLead:'Schrijf u vrijwillig in voor latere meldingen over nieuwe artikelen en relevante wetswijzigingen. Deze preview verstuurt geen e-mails.',email:'E-mailadres',consent:'Ik geef uitdrukkelijk toestemming om mijn e-mailadres voor de nieuwsbrief en juridische updates op te slaan.',subscribe:'Toestemming registreren',unsubscribe:'Uitschrijven',manageToken:'Beheercode',tokenHelp:'Bewaar de code na inschrijving. U hebt deze nodig om uit te schrijven. Deze preview verstuurt geen e-mails.',newsletterDisabled:'De inschrijfdienst is nog niet actief in deze preview.',accountTitle:'Lezersaccount',accountLead:'Maak een account om artikelen op te slaan, uw leesgeschiedenis te bekijken en uw voorkeurstaal te kiezen.',signup:'Account maken',login:'Inloggen',logout:'Uitloggen',password:'Wachtwoord',displayName:'Weergavenaam',preferredLanguage:'Voorkeurstaal',saveProfile:'Gegevens opslaan',changePassword:'Wachtwoord wijzigen',newPassword:'Nieuw wachtwoord',saved:'Opgeslagen artikelen',history:'Leesgeschiedenis',signInFirst:'Log in om deze functie te gebruiken.',emptySaved:'U hebt nog geen artikelen opgeslagen.',emptyHistory:'Hier verschijnt wat u leest.',saveArticle:'Artikel opslaan',removeBookmark:'Verwijderen uit opgeslagen artikelen',reviewsTitle:'Beoordelingen van lezers',reviewsLead:'Beoordelingen worden alleen getoond na inzending met een lezersaccount en moderatie. Er zijn geen testbeoordelingen.',article:'Artikel',yourReview:'Uw beoordeling (maximaal 500 tekens)',submitReview:'Ter beoordeling verzenden',reviewPending:'Uw beoordeling is ontvangen en verschijnt na controle.',noReviews:'Er zijn nog geen gepubliceerde beoordelingen voor dit artikel.',reviewFrom:'Van een lezersaccount',publishedOn:'Gepubliceerd op',reviewError:'De aanvraag is niet gelukt. Probeer het later opnieuw.',onlyReaders:'Beoordelen kan alleen met een geregistreerd account.',pendingReviews:'Beoordelingen ter controle',approve:'Goedkeuren',reject:'Afwijzen',volProfile:'Profielgegevens vrijwilliger',bio:'Over uzelf',avatar:'Profielfoto',save:'Opslaan',profileSaved:'Gegevens opgeslagen.',newsletterOk:'Uw toestemming is geregistreerd. Bewaar de uitschrijfcode; deze preview verstuurt geen e-mails.',unsubOk:'Als e-mailadres en code overeenkomen, is de uitschrijving verwerkt.',consentRequired:'Geef eerst toestemming.',reviewSource:'Geregistreerd lezersaccount'},
en:{privateLaw:'Private law',general:'General legal information',student:'Students and researchers',refugee:'Refugees and protection',resident:'Residents',backendNotConfigured:'The preview database is not connected yet; nothing was sent or saved.',side:'Navigation',home:'Home',laws:'General law',articles:'Articles',about:'About',volunteer:'Volunteer',faq:'FAQ',glossary:'Legal glossary',newsletter:'Newsletter and updates',account:'Reader account',openMenu:'Open menu',closeMenu:'Close menu',glossaryTitle:'Legal glossary',glossaryLead:'Plain-language explanations of common legal terms in the four site languages.',searchTerm:'Search a term',newsletterTitle:'Newsletter and legal updates',newsletterLead:'Opt in to future notices about new articles and relevant legal changes. This preview does not send emails.',email:'Email address',consent:'I explicitly consent to storing my email for the newsletter and legal updates.',subscribe:'Record subscription consent',unsubscribe:'Unsubscribe',manageToken:'Subscription management token',tokenHelp:'Keep the token shown after subscribing. You need it to unsubscribe. This preview sends no emails.',newsletterDisabled:'Subscription is not active in this preview yet.',accountTitle:'Reader account',accountLead:'Create an account to save articles, review reading history, and choose a preferred language.',signup:'Create account',login:'Log in',logout:'Log out',password:'Password',displayName:'Display name',preferredLanguage:'Preferred language',saveProfile:'Save profile',changePassword:'Change password',newPassword:'New password',saved:'Saved articles',history:'Reading history',signInFirst:'Log in to use this feature.',emptySaved:'No saved articles yet.',emptyHistory:'Articles you read will appear here.',saveArticle:'Save article',removeBookmark:'Remove saved article',reviewsTitle:'Reader reviews',reviewsLead:'Reviews appear only after submission through a reader account and moderation. No test reviews are shown.',article:'Article',yourReview:'Your review (up to 500 characters)',submitReview:'Submit for review',reviewPending:'Your review was received and will appear after moderation.',noReviews:'No published reviews for this article yet.',reviewFrom:'From a reader account',publishedOn:'Published',reviewError:'The request could not be completed. Try again later.',onlyReaders:'Reviews require a registered account.',pendingReviews:'Reviews awaiting approval',approve:'Approve',reject:'Reject',volProfile:'Volunteer account details',bio:'About you',avatar:'Profile photo',save:'Save',profileSaved:'Profile saved.',newsletterOk:'Your consent was recorded. Save the unsubscribe token; this preview sends no emails.',unsubOk:'If the email and token match, your subscription was cancelled.',consentRequired:'Consent is required before subscribing.',reviewSource:'Registered reader account'},
tr:{privateLaw:'Özel hukuk',general:'Genel hukuki bilgiler',student:'Öğrenciler ve araştırmacılar',refugee:'Mülteciler ve koruma',resident:'Yerleşik kişiler',backendNotConfigured:'Önizleme veritabanı henüz bağlı değil; hiçbir şey gönderilmedi veya kaydedilmedi.',side:'Gezinme',home:'Ana sayfa',laws:'Genel hukuk',articles:'Makaleler',about:'Hakkımızda',volunteer:'Gönüllülük',faq:'Sık sorulan sorular',glossary:'Hukuk terimleri',newsletter:'Bülten ve güncellemeler',account:'Okuyucu hesabı',openMenu:'Menüyü aç',closeMenu:'Menüyü kapat',glossaryTitle:'Hukuk terimleri sözlüğü',glossaryLead:'Sık kullanılan hukuki terimlerin dört dilde sade açıklamaları.',searchTerm:'Terim ara',newsletterTitle:'Bülten ve hukuki güncellemeler',newsletterLead:'Yeni makaleler ve ilgili mevzuat değişiklikleri hakkında ileride bildirim almak için isteğe bağlı abone olun. Bu önizleme e-posta göndermez.',email:'E-posta adresi',consent:'E-posta adresimin bülten ve hukuki güncellemeler için saklanmasına açıkça izin veriyorum.',subscribe:'Abonelik iznini kaydet',unsubscribe:'Abonelikten çık',manageToken:'Abonelik yönetim kodu',tokenHelp:'Abone olduktan sonra gösterilen kodu saklayın. Abonelikten çıkmak için gerekir. Bu önizleme e-posta göndermez.',newsletterDisabled:'Abonelik hizmeti bu önizlemede henüz etkin değil.',accountTitle:'Okuyucu hesabı',accountLead:'Makaleleri kaydetmek, okuma geçmişini görmek ve tercih edilen dili seçmek için hesap oluşturun.',signup:'Hesap oluştur',login:'Giriş yap',logout:'Çıkış yap',password:'Şifre',displayName:'Görünen ad',preferredLanguage:'Tercih edilen dil',saveProfile:'Bilgileri kaydet',changePassword:'Şifreyi değiştir',newPassword:'Yeni şifre',saved:'Kaydedilen makaleler',history:'Okuma geçmişi',signInFirst:'Bu özelliği kullanmak için giriş yapın.',emptySaved:'Henüz kaydedilmiş makale yok.',emptyHistory:'Okuduğunuz makaleler burada görünür.',saveArticle:'Makaleyi kaydet',removeBookmark:'Kaydedilenlerden kaldır',reviewsTitle:'Okuyucu değerlendirmeleri',reviewsLead:'Değerlendirmeler yalnızca okuyucu hesabıyla gönderildikten ve incelendikten sonra gösterilir. Deneme değerlendirmesi yoktur.',article:'Makale',yourReview:'Değerlendirmeniz (en fazla 500 karakter)',submitReview:'İncelemeye gönder',reviewPending:'Değerlendirmeniz alındı, incelemeden sonra yayımlanır.',noReviews:'Bu makale için henüz yayımlanmış değerlendirme yok.',reviewFrom:'Okuyucu hesabından',publishedOn:'Yayımlanma tarihi',reviewError:'İşlem tamamlanamadı. Daha sonra tekrar deneyin.',onlyReaders:'Değerlendirme için kayıtlı hesap gerekir.',pendingReviews:'Onay bekleyen değerlendirmeler',approve:'Onayla',reject:'Reddet',volProfile:'Gönüllü hesap bilgileri',bio:'Hakkınızda',avatar:'Profil fotoğrafı',save:'Kaydet',profileSaved:'Bilgiler kaydedildi.',newsletterOk:'İzniniz kaydedildi. Abonelikten çıkma kodunu saklayın; bu önizleme e-posta göndermez.',unsubOk:'E-posta ve kod eşleşiyorsa abonelik iptal edildi.',consentRequired:'Abone olmadan önce izin vermelisiniz.',reviewSource:'Kayıtlı okuyucu hesabı'}
};
let publicGlossary=[], glossaryLoadState='loading', glossaryRequest=0;
window.aqGlossaryTerms=[];
const t=k=>(X[currentLang]||X.ar)[k]||(X.en[k]||k);
function updateNewsletterCopy(){}
function applyX(){updateNewsletterCopy();const navSearch=document.getElementById('aqNavSearch');if(navSearch)navSearch.textContent=({ar:'بحث',nl:'Zoeken',tr:'Ara',en:'Search'})[currentLang];const search=document.querySelector('.aq-sidebar-search');if(search)search.textContent=({ar:'البحث في المقالات',nl:'Artikelen zoeken',tr:'Makalelerde ara',en:'Search articles'})[currentLang];document.querySelectorAll('[data-aq-x]').forEach(n=>{const k=n.dataset.aqX;if(t(k))n.textContent=t(k)});document.querySelectorAll('[data-aq-placeholder]').forEach(n=>n.placeholder=t(n.dataset.aqPlaceholder));document.documentElement.dir=currentLang==='ar'?'rtl':'ltr';document.documentElement.lang=currentLang}

const main=document.getElementById('main');
if(!main)return;
const vol=document.getElementById('volunteerWorkspace');
if(vol&&!window.AQ_PREVIEW_STORE){const panel=document.createElement('section');panel.className='aq-feature-card';panel.id='aqVolunteerProfile';panel.innerHTML='<h3 data-aq-x="volProfile"></h3><form class="aq-feature-form" id="aqVolunteerProfileForm"><label for="aqVolunteerName" data-aq-x="displayName"></label><input id="aqVolunteerName" maxlength="100"/><label for="aqVolunteerBio" data-aq-x="bio"></label><textarea id="aqVolunteerBio" maxlength="1000"></textarea><label for="aqVolunteerLang" data-aq-x="preferredLanguage"></label><select id="aqVolunteerLang"><option value="ar">العربية</option><option value="nl">Nederlands</option><option value="tr">Türkçe</option><option value="en">English</option></select><label for="aqVolunteerAvatar" data-aq-x="avatar"></label><input id="aqVolunteerAvatar" type="file" accept="image/png,image/jpeg,image/webp"/><img id="aqVolunteerAvatarPreview" alt="" hidden style="max-width:120px;border-radius:50%"/><button class="aq-feature-btn" type="submit" data-aq-x="save"></button><p class="aq-feature-status" id="aqVolunteerProfileStatus" aria-live="polite"></p></form>';vol.insertAdjacentElement('afterbegin',panel)}
const glossaryInput=document.getElementById('aqGlossarySearch'),glossaryList=document.getElementById('aqGlossaryList');
const glossaryLanguages=['ar','nl','en','tr'];
const glossaryCopy={
 ar:['إدارة القاموس القانوني','مصطلح جديد','المصطلح','الشرح','رابط المصدر القانوني الرسمي (HTTPS)','الحالة','مسودة','قيد المراجعة','منشور','غير منشور','حفظ','إلغاء','تعديل','تم الحفظ.','تعذّر تحميل المصطلحات.','تعذّر الحفظ. تحققي من الصلاحيات والحقول.','أكملي المصطلح والشرح باللغات الأربع وأضيفي مصدراً رسمياً قبل النشر.','تحميل المصطلحات…','لا توجد نتائج مطابقة.','شرح تعليمي بانتظار المراجعة القانونية','المصدر القانوني الرسمي','المصدر غير مضاف بعد','بحث في المصطلحات','إعادة التحميل','كل الحالات','المصطلحات الحالية','المصطلحات المنقولة لم تخضع لمراجعة قانونية.','سيؤدي حفظ الحالة غير المنشورة إلى إخفاء المصطلح عن القرّاء.'],
 nl:['Juridische begrippen beheren','Nieuw begrip','Begrip','Uitleg','Officiële juridische bron (HTTPS)','Status','Concept','In beoordeling','Gepubliceerd','Niet gepubliceerd','Opslaan','Annuleren','Bewerken','Opgeslagen.','Begrippen konden niet worden geladen.','Opslaan mislukt. Controleer rechten en velden.','Vul het begrip en de uitleg in alle vier talen in en voeg een officiële bron toe vóór publicatie.','Begrippen laden…','Geen resultaten.','Educatieve uitleg, juridische controle vereist','Officiële juridische bron','Nog geen bron toegevoegd','Zoek begrippen','Opnieuw laden','Alle statussen','Huidige begrippen','Overgenomen begrippen zijn niet juridisch beoordeeld.','Opslaan als niet gepubliceerd verbergt het begrip voor lezers.'],
 en:['Manage legal glossary','New term','Term','Explanation','Official legal source (HTTPS)','Status','Draft','In review','Published','Unpublished','Save','Cancel','Edit','Saved.','Could not load terms.','Could not save. Check permissions and fields.','Complete the term and explanation in all four languages and add an official source before publishing.','Loading terms…','No matching terms.','Educational explanation, pending legal review','Official legal source','No source added yet','Search terms','Reload','All statuses','Current terms','Imported terms have not been legally reviewed.','Saving as unpublished hides the term from readers.'],
 tr:['Hukuk sözlüğünü yönet','Yeni terim','Terim','Açıklama','Resmî hukuki kaynak (HTTPS)','Durum','Taslak','İncelemede','Yayında','Yayımlanmamış','Kaydet','İptal','Düzenle','Kaydedildi.','Terimler yüklenemedi.','Kaydedilemedi. Yetkileri ve alanları kontrol edin.','Yayımlamadan önce dört dilde terim ve açıklamayı doldurun ve resmî kaynak ekleyin.','Terimler yükleniyor…','Sonuç bulunamadı.','Eğitsel açıklama, hukuki inceleme bekliyor','Resmî hukuki kaynak','Henüz kaynak eklenmemiş','Terimleri ara','Yenile','Tüm durumlar','Mevcut terimler','Aktarılan terimler hukuki incelemeden geçmemiştir.','Yayımlanmamış olarak kaydetmek terimi okuyuculardan gizler.']
};
const gc=i=>(glossaryCopy[currentLang]||glossaryCopy.ar)[i];
const glossaryStates=['draft','pending_review','published','unpublished'];
const glossaryFields=glossaryLanguages.flatMap(l=>['term_'+l,'definition_'+l]);
const glossaryColumns=['id',...glossaryFields,'source_url','status','legacy_seed','updated_at'].join(',');
const glossaryMatch=(row,q)=>!q||glossaryFields.some(k=>String(row[k]||'').toLocaleLowerCase().includes(q));
function glossaryNode(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
function safeGlossaryUrl(value){try{const u=new URL(value);return u.protocol==='https:'&&u.hostname&&!u.username&&!u.password?u.href:null}catch{return null}}
function drawGlossary(){
 const q=(glossaryInput.value||'').trim().toLocaleLowerCase(),lang=currentLang;
 glossaryList.replaceChildren();
 if(glossaryLoadState!=='ready'){glossaryList.append(glossaryNode('p',gc(glossaryLoadState==='loading'?17:14)));return}
 publicGlossary.filter(x=>x.status==='published'&&glossaryMatch(x,q)).forEach(x=>{
  const card=glossaryNode('article',null,'aq-feature-item');
  card.append(glossaryNode('h3',x['term_'+lang]),glossaryNode('p',x['definition_'+lang]),glossaryNode('p',glossaryLanguages.filter(l=>l!==lang).map(l=>x['term_'+l]).join(' · '),'aq-feature-meta aq-glossary-translations'),glossaryNode('p',gc(19),'aq-feature-meta aq-glossary-review'));
  const url=safeGlossaryUrl(x.source_url);if(url){const link=glossaryNode('a',gc(20),'aq-feature-meta');link.href=url;link.target='_blank';link.rel='noopener noreferrer';card.append(link)}else if(x.legacy_seed)card.append(glossaryNode('p',gc(21),'aq-feature-meta'));
  glossaryList.append(card);
 });
 if(!glossaryList.children.length)glossaryList.append(glossaryNode('p',gc(18)));
}
async function loadGlossary(){
 const request=++glossaryRequest;
 if(!featureDb){glossaryLoadState='error';drawGlossary();return}
 try{
  let data=[];for(let start=0;;start+=200){const result=await featureDb.from('legal_glossary').select(glossaryColumns).eq('status','published').order('id').range(start,start+199);if(result.error)throw result.error;data.push(...(result.data||[]));if((result.data||[]).length<200)break}
  if(request!==glossaryRequest)return;publicGlossary=data.filter(r=>r.status==='published');window.aqGlossaryTerms=publicGlossary.map(r=>Object.fromEntries(glossaryLanguages.map(l=>[l,[r['term_'+l],r['definition_'+l]]])));glossaryLoadState='ready';
 }catch(e){if(request!==glossaryRequest)return;publicGlossary=[];window.aqGlossaryTerms=[];glossaryLoadState='error'}
 drawGlossary();
}
glossaryInput.addEventListener('input',drawGlossary);
const previewStore=window.AQ_PREVIEW_STORE||null;
const featureConfig=window.AQ_FEATURE_BACKEND||((location.hostname==='aq-law.nl'||location.hostname==='www.aq-law.nl')?{url:SUPABASE_URL,key:SUPABASE_PUBLISHABLE_KEY}:null);
const featureDb=previewStore||(featureConfig&&window.supabase?window.supabase.createClient(featureConfig.url,featureConfig.key,{auth:{storageKey:'aq-reader-auth',persistSession:true,autoRefreshToken:true}}):null);
const readerDb=featureDb;
let readerSession=null,bookmarks=new Set();
function status(id,msg,error=false){const n=document.getElementById(id);if(n){n.textContent=msg||'';n.classList.toggle('error',!!error)}}
function langName(l){return ({ar:'العربية',nl:'Nederlands',tr:'Türkçe',en:'English'})[l]||l}

/* Reader workspace: reuse existing forms and original event handlers; no auth or data migration here. */
const readerCopy={
 ar:{workspace:'مساحة القارئ',menu:'القائمة',saved:'مقالاتي المحفوظة',history:'سجل القراءة',reviews:'تقييماتي',profile:'حسابي',account:'حساب القارئ',browse:'تصفح المقالات',public:'التقييمات المنشورة',write:'قيّم مقالاً',security:'كلمة المرور',unavailable:'هذه الخدمة غير متاحة حالياً. يرجى المحاولة لاحقاً.'},
 nl:{workspace:'Lezersruimte',menu:'Menu',saved:'Opgeslagen artikelen',history:'Leesgeschiedenis',reviews:'Mijn beoordelingen',profile:'Mijn account',account:'Lezersaccount',browse:'Artikelen bekijken',public:'Gepubliceerde beoordelingen',write:'Beoordeel een artikel',security:'Wachtwoord',unavailable:'Deze functie is momenteel niet beschikbaar. Probeer het later opnieuw.'},
 en:{workspace:'Reader workspace',menu:'Menu',saved:'Saved articles',history:'Reading history',reviews:'My reviews',profile:'My account',account:'Reader account',browse:'Browse articles',public:'Published reviews',write:'Review an article',security:'Password',unavailable:'This feature is currently unavailable. Please try again later.'},
 tr:{workspace:'Okuyucu alanı',menu:'Menü',saved:'Kaydedilen makaleler',history:'Okuma geçmişi',reviews:'Değerlendirmelerim',profile:'Hesabım',account:'Okuyucu hesabı',browse:'Makalelere göz at',public:'Yayımlanan değerlendirmeler',write:'Bir makaleyi değerlendir',security:'Şifre',unavailable:'Bu özellik şu anda kullanılamıyor. Lütfen daha sonra tekrar deneyin.'}
};
const reviewEditCopy={
 ar:{mine:'تقييماتي',edit:'تعديل التقييم',cancel:'إلغاء التعديل',saveEdit:'حفظ وإرسال للمراجعة',editNote:'سيعود التقييم للمراجعة، ولن يظهر التعديل قبل اعتماده.',none:'لم تقيّم أي مقال بعد.',approved:'منشور',pending:'قيد المراجعة',rejected:'مرفوض',open:'قراءة المقال',removed:'إزالة',newReview:'تقييم مقال',updated:'تم حفظ التعديل وإرساله للمراجعة.',stale:'تغيّر التقييم. افتحه مجدداً قبل الحفظ.'},
 nl:{mine:'Mijn beoordelingen',edit:'Beoordeling wijzigen',cancel:'Annuleren',saveEdit:'Opslaan en ter beoordeling verzenden',editNote:'De wijziging wordt pas na goedkeuring gepubliceerd.',none:'U hebt nog geen artikelen beoordeeld.',approved:'Gepubliceerd',pending:'In behandeling',rejected:'Afgewezen',open:'Artikel lezen',removed:'Verwijderen',newReview:'Artikel beoordelen',updated:'Wijziging opgeslagen en ter beoordeling verzonden.',stale:'De beoordeling is gewijzigd. Open deze opnieuw.'},
 en:{mine:'My reviews',edit:'Edit review',cancel:'Cancel edit',saveEdit:'Save and submit for moderation',editNote:'Your edited review will be published only after approval.',none:'You have not reviewed any articles yet.',approved:'Published',pending:'In review',rejected:'Rejected',open:'Read article',removed:'Remove',newReview:'Review an article',updated:'Your edit was saved and sent for moderation.',stale:'This review has changed. Open it again before saving.'},
 tr:{mine:'Değerlendirmelerim',edit:'Değerlendirmeyi düzenle',cancel:'İptal',saveEdit:'Kaydet ve incelemeye gönder',editNote:'Değişiklik yalnızca onaydan sonra yayımlanır.',none:'Henüz makale değerlendirmediniz.',approved:'Yayımlandı',pending:'İnceleniyor',rejected:'Reddedildi',open:'Makaleyi oku',removed:'Kaldır',newReview:'Makale değerlendir',updated:'Değişiklik kaydedildi ve incelemeye gönderildi.',stale:'Değerlendirme değişti. Tekrar açın.'}
};
const readerText=k=>(reviewEditCopy[currentLang]||reviewEditCopy.en)[k]||(readerCopy[currentLang]||readerCopy.en)[k];
function readerElement(tag,cls,key){const el=document.createElement(tag);if(cls)el.className=cls;if(key){el.dataset.aqReaderLabel=key;el.textContent=readerText(key)}return el}
function initReaderWorkspace(){
 const page=document.getElementById('page-reader-account'),card=page.querySelector(':scope > .aq-feature-card'),auth=document.getElementById('aqReaderAuth'),profile=document.getElementById('aqReaderProfile');
 const publicReviews=document.getElementById('aqPublicReviewsTitle').closest('section'),existingHeader=card.querySelector('h1'),existingLead=card.querySelector('.aq-lead');
 const saved=document.getElementById('aqSavedList'),history=document.getElementById('aqHistoryList'),review=document.getElementById('aqReviewForm'),profileForm=document.getElementById('aqReaderProfileForm'),passwordForm=document.getElementById('aqReaderPasswordForm');
 const identityRow=document.getElementById('aqReaderSignedIn').parentElement,logout=document.getElementById('aqReaderLogout');
 const guest=readerElement('div','aq-reader-guest'),guestReviews=readerElement('details','aq-reader-guest-reviews'),guestSummary=readerElement('summary','','public');guestReviews.append(guestSummary,publicReviews);card.append(guest);guest.append(auth,guestReviews);
 const shell=readerElement('div','aq-workspace-shell'),nav=readerElement('aside','aq-workspace-nav'),content=readerElement('div','aq-workspace-content'),links=readerElement('nav','aq-workspace-links'),ident=readerElement('div','aq-workspace-identity'),mobile=readerElement('div','aq-workspace-mobilebar'),name=readerElement('strong'),sub=readerElement('small','','workspace'),menu=readerElement('button','aq-workspace-menu','menu'),top=readerElement('div','aq-workspace-top'),heading=readerElement('h2'),actions=readerElement('div','actions');
 menu.type='button';menu.setAttribute('aria-expanded','false');links.id='aqReaderWorkspaceLinks';menu.setAttribute('aria-controls',links.id);
 menu.addEventListener('click',()=>menu.setAttribute('aria-expanded',String(nav.classList.toggle('is-open'))));
 ident.append(name,sub);mobile.append(ident,menu);actions.append(logout);nav.append(mobile,links,actions);top.append(heading);content.append(top);shell.append(nav,content);
 const panes={},buttons={};let current='saved',wantsReview=false,wasSignedIn=false;
 const close=()=>{nav.classList.remove('is-open');menu.setAttribute('aria-expanded','false')};
 function open(key){if(!panes[key])return;current=key;Object.keys(panes).forEach(k=>{panes[k].hidden=k!==key;buttons[k].setAttribute('aria-current',key===k?'page':'false')});heading.dataset.aqReaderLabel=key;heading.textContent=readerText(key);top.dataset.pane=key;close()}
 for(const key of ['saved','history','reviews','profile']){
  const pane=readerElement('section','aq-workspace-pane');pane.dataset.readerPane=key;pane.id='aqReaderPane-'+key;pane.setAttribute('aria-labelledby','aqReaderNav-'+key);
  const b=readerElement('button','aq-workspace-link',key);b.type='button';b.id='aqReaderNav-'+key;b.dataset.nav=key;b.setAttribute('aria-controls',pane.id);b.addEventListener('click',()=>open(key));links.append(b);content.append(pane);buttons[key]=b;panes[key]=pane;
 }
 const browse=readerElement('a','aq-reader-browse aq-feature-btn secondary','browse');browse.href='#articles';browse.dataset.page='articles';
 panes.saved.append(saved,browse);panes.history.append(history);
 const mine=readerElement('div','aq-reader-my-reviews');mine.id='aqReaderMyReviews';mine.setAttribute('aria-live','polite');
 const writeTitle=readerElement('h3','aq-reader-subheading','newReview');writeTitle.id='aqReaderWriteTitle';const reviewLead=readerElement('p','aq-reader-review-note','editNote');reviewLead.hidden=true;reviewLead.id='aqReaderEditNote';
 const cancel=readerElement('button','aq-reader-edit-cancel','cancel');cancel.type='button';cancel.id='aqReaderEditCancel';cancel.hidden=true;cancel.addEventListener('click',()=>resetReviewEdit());
 const publicDisclosure=readerElement('details','aq-reader-public-disclosure');publicDisclosure.id='aqReaderPublicDisclosure';publicDisclosure.append(readerElement('summary','','public'));
 panes.reviews.append(mine,writeTitle,reviewLead,review,publicDisclosure);review.querySelector('button[type=submit]').after(cancel);
 identityRow.classList.add('aq-reader-email');const emailLabel=readerElement('span','aq-reader-email-label');emailLabel.dataset.aqX='email';emailLabel.textContent=t('email');identityRow.prepend(emailLabel);
 const security=readerElement('h3','aq-reader-subheading','security');panes.profile.append(identityRow,profileForm,security,passwordForm);
 // Original headings are replaced by the corresponding section heading. Original forms and IDs remain.
 profile.replaceChildren(shell);profile.classList.add('aq-workspace');open('saved');
 const originalPublicHeading=document.getElementById('aqPublicReviewsTitle');originalPublicHeading.removeAttribute('data-aq-x');originalPublicHeading.dataset.aqReaderLabel='public';originalPublicHeading.textContent=readerText('public');
 function refresh(){name.textContent=document.getElementById('aqReaderName').value.trim()||readerText('account');links.setAttribute('aria-label',readerText('workspace'));document.querySelectorAll('#page-reader-account [data-aq-reader-label]').forEach(n=>n.textContent=readerText(n.dataset.aqReaderLabel))}
 function session(s){
  const active=!!s;page.classList.toggle('aq-reader-signed-in',active);guest.hidden=active;existingHeader.hidden=active;existingLead.hidden=active;
  if(active){document.getElementById('aqReaderPublicDisclosure').append(publicReviews);if(!wasSignedIn)open(wantsReview?'reviews':'saved');wantsReview=false;refresh()}
  else{guestReviews.append(publicReviews);document.getElementById('aqReaderMyReviews').replaceChildren();resetReviewEdit();open('saved');close();document.getElementById('aqReaderName').value='';document.getElementById('aqReaderSignedIn').textContent='';document.getElementById('aqReaderLang').value=currentLang;document.getElementById('aqReaderPasswordForm').reset();document.getElementById('aqReviewForm').querySelector('textarea').value='';document.getElementById('aqReviewForm').querySelectorAll('input[type=radio]').forEach(r=>r.checked=false);document.getElementById('aqReviewForm').querySelector('.aq-rating-field')?.dispatchEvent(new Event('change'));['aqReaderProfileStatus','aqReaderPasswordStatus','aqReviewStatus'].forEach(id=>status(id,''));if(wasSignedIn)wantsReview=false;refresh()}
  wasSignedIn=active;
 }
 function reviewEntry(){if(readerSession)open('reviews');else {wantsReview=true;guestReviews.open=true}}
 return {open,refresh,session,reviewEntry};
}
const readerWorkspace=initReaderWorkspace();

function articleCards(root,rows){root.replaceChildren();if(!rows.length){const p=document.createElement('p');p.textContent=t(root.id==='aqSavedList'?'emptySaved':'emptyHistory');root.append(p);return} rows.forEach(row=>{const c=document.createElement('article');c.className='aq-feature-item aq-reader-library-row';const info=document.createElement('div');const h=document.createElement('h3');h.textContent=row.title||('Article '+row.article_id);info.append(h);const meta=document.createElement('p');meta.className='aq-feature-meta';meta.textContent=row.last_read_at?new Date(row.last_read_at).toLocaleDateString(currentLang):'';info.append(meta);const a=document.createElement('a');a.href='#articles?article='+encodeURIComponent(row.article_id);a.textContent=readerText('open');a.addEventListener('click',e=>{e.preventDefault();resetArticleFilters();showPage('articles',true,String(row.article_id))});info.append(a);c.append(info);if(root.id==='aqSavedList'){const b=document.createElement('button');b.type='button';b.className='aq-feature-btn secondary aq-bookmark-btn';b.dataset.bookmarkId=String(row.article_id);b.textContent=readerText('removed');b.setAttribute('aria-label',t('removeBookmark'));c.append(b)}root.append(c)})}
async function loadReaderData(){if(!readerSession||!featureDb)return;const uid=readerSession.user.id;const [profile,bm,hist]=await Promise.all([readerDb.from('reader_profiles').select('display_name,preferred_language').eq('user_id',uid).maybeSingle(),readerDb.from('reader_bookmarks').select('article_id,created_at').eq('user_id',uid).order('created_at',{ascending:false}),readerDb.from('reader_reading_history').select('article_id,last_read_at').eq('user_id',uid).order('last_read_at',{ascending:false}).limit(30)]);if(!readerSession||readerSession.user.id!==uid)return;if(profile.data){document.getElementById('aqReaderName').value=profile.data.display_name||'';document.getElementById('aqReaderLang').value=profile.data.preferred_language||currentLang}readerWorkspace.refresh(); bookmarks=new Set((bm.data||[]).map(x=>String(x.article_id)));if(bm.error)document.getElementById('aqSavedList').textContent=readerText('unavailable');else articleCardsFromIds('aqSavedList',(bm.data||[]).map(x=>({article_id:x.article_id})));if(hist.error)document.getElementById('aqHistoryList').textContent=readerText('unavailable');else articleCardsFromIds('aqHistoryList',hist.data||[]);await loadPublicReviews();await loadMyReviews();if(isAdmin)loadReviewQueue();decorateArticles()}
async function articleCardsFromIds(rootId,rows){const root=document.getElementById(rootId),owner=readerSession?.user.id;root.replaceChildren();if(!rows.length){const p=document.createElement('p');p.textContent=t(rootId==='aqSavedList'?'emptySaved':'emptyHistory');root.append(p);return}const ids=[...new Set(rows.map(x=>Number(x.article_id)))];if(!featureDb)return;const {data}=await featureDb.from('article_translations').select('article_id,language,title').in('article_id',ids).eq('status','published');const {data:baseRows}=await featureDb.from('articles').select('id,title').in('id',ids).eq('status','published');const translatedIds=new Set((data||[]).map(r=>Number(r.article_id)));const fallback=(baseRows||[]).filter(r=>!translatedIds.has(Number(r.id))).map(r=>({article_id:r.id,title:r.title}));const preferred=(document.getElementById('aqReaderLang')?.value||currentLang);const order=new Map(rows.map((r,i)=>[Number(r.article_id),{...r,i}]));const best=new Map();[...(data||[]),...fallback].forEach(a=>{const prev=best.get(a.article_id);if(!prev||a.language===preferred)best.set(a.article_id,a)});if(!readerSession||readerSession.user.id!==owner)return;const out=[...best.values()].sort((a,b)=>(order.get(a.article_id)?.i||0)-(order.get(b.article_id)?.i||0));articleCards(root,out.map(a=>({...a,...order.get(a.article_id)})))}
function setReaderView(session){readerSession=session;document.getElementById('aqReaderAuth').hidden=!!session;document.getElementById('aqReaderProfile').hidden=!session;if(session){document.getElementById('aqReaderSignedIn').textContent=session.user.email||'';loadReaderData()}else{bookmarks.clear();document.getElementById('aqSavedList').replaceChildren();document.getElementById('aqHistoryList').replaceChildren()}readerWorkspace.session(session);decorateArticles();refreshRatingForms()}
if(readerDb)readerDb.auth.getSession().then(({data})=>setReaderView(data.session));
async function authAction(which){const form=document.getElementById('aqReaderAuthForm');if(!form.reportValidity())return;if(!readerDb){status('aqReaderAuthStatus',t('backendNotConfigured'),true);return}const email=document.getElementById('aqReaderEmail').value.trim(),password=document.getElementById('aqReaderPassword').value;status('aqReaderAuthStatus','');let r;if(which==='login')r=await readerDb.auth.signInWithPassword({email,password});else r=await readerDb.auth.signUp({email,password,options:{data:{account_type:'reader'}}});if(r.error){status('aqReaderAuthStatus',r.error.message,true);return}if(which==='signup'&&!r.data.session){status('aqReaderAuthStatus','Check your email to confirm the reader account.');return}setReaderView(r.data.session)}
document.getElementById('aqReaderLogin').addEventListener('click',()=>authAction('login'));
document.getElementById('aqReaderSignup').addEventListener('click',()=>authAction('signup'));
document.getElementById('aqReaderLogout').addEventListener('click',async()=>{await readerDb.auth.signOut();setReaderView(null)});
document.getElementById('aqReaderProfileForm').addEventListener('submit',async e=>{e.preventDefault();if(!readerSession)return;const value={user_id:readerSession.user.id,display_name:document.getElementById('aqReaderName').value.trim().slice(0,80)||null,preferred_language:document.getElementById('aqReaderLang').value};const {error}=await readerDb.from('reader_profiles').upsert(value);if(error)status('aqReaderProfileStatus',error.message,true);else{status('aqReaderProfileStatus',t('profileSaved'));await loadReaderData()}});
document.getElementById('aqReaderPasswordForm').addEventListener('submit',async e=>{e.preventDefault();const password=document.getElementById('aqReaderNewPassword').value;if(password.length<12){status('aqReaderPasswordStatus',t('reviewError'),true);return}const {error}=await readerDb.auth.updateUser({password});status('aqReaderPasswordStatus',error?error.message:t('profileSaved'),!!error);e.target.reset()});
function syncArchiveBookmark(b){const saved=bookmarks.has(String(b.dataset.bookmarkId));const label=t(saved?'removeBookmark':'saveArticle');if(b.textContent!==label)b.textContent=label;b.setAttribute('aria-label',t('saveArticle'));b.setAttribute('aria-pressed',String(saved));b.title=label;}
function decorateArticles(){document.querySelectorAll('#allArticles .article-item[data-article-id],.aq-section-library>.article-item[data-article-id]').forEach(card=>{const existing=card.querySelector('.aq-bookmark-btn');if(existing){syncArchiveBookmark(existing);return;}const id=card.dataset.articleId;const b=document.createElement('button');b.type='button';b.className='aq-feature-btn secondary aq-bookmark-btn';b.dataset.bookmarkId=id;syncArchiveBookmark(b);(card.querySelector('.aq-library-actions')||card).append(b)});watchCards()}
document.addEventListener('click',async e=>{const b=e.target.closest('.aq-bookmark-btn');if(!b)return;e.preventDefault();e.stopPropagation();if(!readerSession){status('aqReaderAuthStatus',t('signInFirst'),true);showPage('reader-account');return}const id=Number(b.dataset.bookmarkId),uid=readerSession.user.id;if(bookmarks.has(String(id))){const {error}=await readerDb.from('reader_bookmarks').delete().eq('article_id',id).eq('user_id',uid);if(!error)bookmarks.delete(String(id))}else{const {error}=await readerDb.from('reader_bookmarks').insert({article_id:id,user_id:readerSession.user.id});if(!error)bookmarks.add(String(id))}if(readerSession?.user.id!==uid)return;document.querySelectorAll('.aq-bookmark-btn').forEach(el=>{if(Number(el.dataset.bookmarkId)===id){if(el.closest('#allArticles,.aq-section-library'))syncArchiveBookmark(el);else el.textContent=t(bookmarks.has(String(id))?'removeBookmark':'saveArticle')}});loadReaderData()});
const observer=new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('.article-item[data-article-id]')||n.querySelector?.('.article-item[data-article-id]')))))decorateArticles()});observer.observe(main,{childList:true,subtree:true});
const watchedCards=new WeakMap();function watchCards(){if(!readerSession||!('IntersectionObserver'in window))return;document.querySelectorAll('#allArticles .article-item[data-article-id]').forEach(card=>{const uid=readerSession.user.id,previous=watchedCards.get(card);if(previous?.uid===uid)return;if(previous)previous.io.disconnect();clearTimeout(card._readTimer);let recorded=false;const io=new IntersectionObserver(entries=>{entries.forEach(entry=>{clearTimeout(card._readTimer);if(!recorded&&readerSession?.user.id===uid&&(!card.querySelector('.aq-library-content')||card.classList.contains('aq-library-expanded'))&&entry.isIntersecting&&entry.intersectionRect.height>=Math.min(160,entry.boundingClientRect.height*.45)){card._readTimer=setTimeout(async()=>{if(readerSession?.user.id!==uid||!card.isConnected||document.hidden||(card.querySelector('.aq-library-content')&&!card.classList.contains('aq-library-expanded')))return;recorded=true;const {error}=await readerDb.from('reader_reading_history').upsert({user_id:uid,article_id:Number(card.dataset.articleId),last_read_at:new Date().toISOString()});if(!error&&readerSession?.user.id===uid)loadReaderData()},1800)}})},{threshold:[0,.025,.05,.1,.25,.45]});watchedCards.set(card,{uid,io});io.observe(card.querySelector('.aq-library-content')||card)})}
// Reviews list canonical published articles, not translations (which are optional).
const reviewSelectors=['aqPublicReviewArticle','aqReviewArticle'].map(id=>document.getElementById(id)).filter(Boolean);
let reviewArticleIds=new Set(),reviewSelectRequest=0,reviewReadRequest=0;
function reviewOption(value,label){const option=document.createElement('option');option.value=String(value);option.textContent=label;return option}
function reviewMessage(root,key){const p=document.createElement('p');p.textContent=t(key);root.replaceChildren(p)}
async function populateArticleSelect(){
 if(!featureDb||!reviewSelectors.length)return false;
 const request=++reviewSelectRequest,language=currentLang;
 let base,translated;
 try{
  [base,translated]=await Promise.all([
   featureDb.from('articles').select('id,title,language').eq('status','published').order('id',{ascending:false}),
   featureDb.from('article_translations').select('article_id,language,title').eq('status','published').eq('language',language)
  ]);
 }catch{base={error:true};translated={error:true}}
 if(request!==reviewSelectRequest||language!==currentLang)return false;
 if(base.error){++reviewReadRequest;reviewMessage(document.getElementById('aqReviewList'),'reviewError');return false}
 const titles=new Map((translated.error?[]:(translated.data||[])).map(row=>[String(row.article_id),row.title]));
 const published=(base.data||[]).map(row=>({id:String(row.id),title:titles.get(String(row.id))||row.title}));
 reviewArticleIds=new Set(published.map(row=>row.id));
 const previous=editingReview?String(editingReview.article_id):reviewSelectors[0].value||reviewSelectors[1]?.value;
 const selected=reviewArticleIds.has(previous)?previous:published[0]?.id||'';
 for(const select of reviewSelectors){
  select.replaceChildren(reviewOption('','—'),...published.map(row=>reviewOption(row.id,row.title)));
  select.value=selected;
 }
 return true;
}

const ratingLabels={
 ar:['تقييمك من 5 نجوم','تعليق اختياري (حتى 500 حرف)','تقييمات القرّاء','تسجيل الدخول للتقييم','تقييمات','تقييم بالنجوم','لم يُقيّم بالنجوم بعد','اختر عدد النجوم','سبق أن قيّمت هذا المقال.','يظهر تقييمك بعد مراجعته.','عرض المزيد'],
 nl:['Uw beoordeling uit 5 sterren','Optionele reactie (max. 500 tekens)','Lezersbeoordelingen','Log in om te beoordelen','beoordelingen','met sterren','Nog geen sterrenbeoordelingen','Kies het aantal sterren','U hebt dit artikel al beoordeeld.','Uw beoordeling verschijnt na moderatie.','Meer bekijken'],
 en:['Your rating out of 5 stars','Optional comment (up to 500 characters)','Reader reviews','Sign in to rate','reviews','with stars','No star ratings yet','Choose a star rating','You have already reviewed this article.','Your review appears after moderation.','Show more'],
 tr:['5 yıldız üzerinden puanınız','İsteğe bağlı yorum (en fazla 500 karakter)','Okuyucu değerlendirmeleri','Değerlendirmek için giriş yapın','değerlendirme','yıldızlı','Henüz yıldızlı değerlendirme yok','Yıldız sayısını seçin','Bu makaleyi zaten değerlendirdiniz.','Değerlendirmeniz onaylandıktan sonra görünür.','Daha fazla göster']
};
const rt=i=>(ratingLabels[currentLang]||ratingLabels.en)[i];
function rn(tag,cls,txt){const el=document.createElement(tag);if(cls)el.className=cls;if(txt!==undefined)el.textContent=txt;return el}
function stars(value){const el=rn('span','aq-rating-stars','★★★★★');el.setAttribute('role','img');el.setAttribute('aria-label',value===0?rt(6):value+' / 5');el.style.setProperty('--aq-rating-fill',(value/5*100)+'%');return el}
let ratingSeq=0;
function starField(){
 const group=rn('fieldset','aq-rating-field'),legend=rn('legend','',rt(0)),row=rn('div','aq-rating-choices');group.append(legend,row);
 const name='aqStars'+(++ratingSeq);
 for(let i=1;i<=5;i++){const label=rn('label','aq-rating-choice'),input=document.createElement('input');input.type='radio';input.name=name;input.value=String(i);input.required=true;input.setAttribute('aria-label',i+' / 5');const glyph=rn('span','','☆');glyph.setAttribute('aria-hidden','true');label.append(input,glyph);row.append(label)}
 group.addEventListener('change',()=>{const v=Number(group.querySelector(':checked')?.value||0);row.querySelectorAll('label').forEach((label,i)=>{label.querySelector('span').textContent=i<v?'★':'☆'})});return group;
}
const approvedCache=new Map();
async function approvedReviews(id){
 if(!featureDb)return {error:true};
 if(approvedCache.has(id))return approvedCache.get(id);
 const job=(async()=>{try{let all=[];for(let offset=0;;offset+=500){const r=await featureDb.from('article_reviews').select('id,rating,body,created_at').eq('article_id',Number(id)).eq('status','approved').order('id',{ascending:false}).range(offset,offset+499);if(r.error)return {error:true};all.push(...(r.data||[]));if((r.data||[]).length<500)break}return {data:all}}catch{return {error:true}}})();
 approvedCache.set(id,job);job.then(r=>{if(r.error)approvedCache.delete(id)});return job;
}
function renderRatedReviews(root,result){
 root.replaceChildren();if(result.error){reviewMessage(root,'reviewError');return}
 const rows=result.data||[],rated=rows.filter(r=>Number.isInteger(r.rating)&&r.rating>=1&&r.rating<=5),summary=rn('div','aq-rating-summary');
 if(rated.length){const mean=rated.reduce((n,r)=>n+r.rating,0)/rated.length;summary.append(stars(mean),rn('strong','aq-rating-average',mean.toFixed(1)+' / 5'))}else {summary.append(stars(0),rn('span','aq-rating-muted',rt(6)))}
 summary.append(rn('span','aq-rating-count',rows.length+' '+rt(4)+' · '+rated.length+' '+rt(5)));root.append(summary);
 if(!rows.length){root.append(rn('p','aq-rating-muted',t('noReviews')));return}
 const list=rn('div','aq-rating-list');root.append(list);
 const add=(r,parent)=>{const c=rn('article','aq-rating-review');if(r.rating!=null)c.append(stars(r.rating));if(r.body)c.append(rn('p','',r.body));c.append(rn('p','aq-rating-muted',t('reviewSource')+' · '+t('publishedOn')+' '+new Date(r.created_at).toLocaleDateString(currentLang)));parent.append(c)};
 rows.slice(0,5).forEach(r=>add(r,list));
 if(rows.length>5){const more=rn('details','aq-rating-more');more.append(rn('summary','',rt(10)+' ('+(rows.length-5)+')'));rows.slice(5).forEach(r=>add(r,more));root.append(more)}
}
async function loadPublicReviews(){
 const id=String(reviewSelectors[0]?.value||''),root=document.getElementById('aqReviewList');if(!root)return;
 const request=++reviewReadRequest;root.replaceChildren();if(!reviewArticleIds.has(id)||!featureDb)return;
 approvedCache.delete(id);const result=await approvedReviews(id);if(request===reviewReadRequest&&reviewSelectors[0]?.value===id)renderRatedReviews(root,result);
}
async function submitRatedReview(form,id,input,message){
 if(!readerSession||!readerDb){message.textContent=t('onlyReaders');return}
 const rating=Number(form.querySelector('.aq-rating-field input:checked')?.value),body=input.value.trim();
 if(!Number.isInteger(rating)||rating<1||rating>5||body.length>500){message.textContent=rt(7);return}
 const button=form.querySelector('button[type="submit"]');button.disabled=true;message.textContent='';
 try{const {error}=await readerDb.from('article_reviews').insert({user_id:readerSession.user.id,article_id:Number(id),body,rating});
 if(error){message.textContent=error.code==='23505'||/already exists/i.test(error.message||'')?rt(8):t('reviewError');return}
 input.value='';form.querySelectorAll('.aq-rating-field input').forEach(r=>r.checked=false);form.querySelector('.aq-rating-field').dispatchEvent(new Event('change'));message.textContent=rt(9);await loadMyReviews();
 }catch{message.textContent=t('reviewError')}finally{button.disabled=false}
}
const accountForm=document.getElementById('aqReviewForm'),accountBody=document.getElementById('aqReviewBody');
let editingReview=null,myReviewRequest=0;
function resetReviewEdit(){
 editingReview=null;const form=document.getElementById('aqReviewForm');if(!form)return;
 const body=document.getElementById('aqReviewBody');body.value='';form.querySelectorAll('.aq-rating-field input').forEach(r=>r.checked=false);form.querySelector('.aq-rating-field')?.dispatchEvent(new Event('change'));
 document.getElementById('aqReaderEditNote').hidden=true;document.getElementById('aqReaderEditCancel').hidden=true;reviewSelectors.forEach(s=>s.disabled=false);
 form.querySelector('button[type=submit]').textContent=t('submitReview');const label=document.getElementById('aqReaderWriteTitle');label.dataset.aqReaderLabel='newReview';label.textContent=readerText('newReview');status('aqReviewStatus','');
}
function beginReviewEdit(row){
 if(!reviewArticleIds.has(String(row.article_id)))return;
 editingReview={...row};reviewSelectors.forEach(s=>{s.value=String(row.article_id);s.disabled=true});
 accountBody.value=row.body||'';accountForm.querySelectorAll('.aq-rating-field input').forEach(r=>r.checked=Number(r.value)===row.rating);accountForm.querySelector('.aq-rating-field').dispatchEvent(new Event('change'));
 document.getElementById('aqReaderEditNote').hidden=false;document.getElementById('aqReaderEditCancel').hidden=false;
 accountForm.querySelector('button[type=submit]').textContent=readerText('saveEdit');const label=document.getElementById('aqReaderWriteTitle');label.dataset.aqReaderLabel='edit';label.textContent=readerText('edit');status('aqReviewStatus','');accountForm.scrollIntoView({block:'center',behavior:'smooth'});accountBody.focus({preventScroll:true});loadPublicReviews();
}
async function loadMyReviews(){
 const root=document.getElementById('aqReaderMyReviews'),uid=readerSession?.user.id,req=++myReviewRequest;
 if(!uid||!readerDb){root.replaceChildren();return}
 const {data,error}=await readerDb.rpc('aq_my_reviews');
 if(req!==myReviewRequest||readerSession?.user.id!==uid)return;
 root.replaceChildren();
 if(error){root.append(rn('p','aq-rating-muted',t('reviewError')));return}
 if(!data?.length){root.append(rn('p','aq-reader-empty',readerText('none')));return}
 const titles=new Map(Array.from(reviewSelectors[0].options).map(o=>[o.value,o.textContent]));
 for(const row of data){
  const card=rn('article','aq-reader-review-row'),head=rn('div','aq-reader-review-head'),title=rn('h3','',titles.get(String(row.article_id))||('Article '+row.article_id)),badge=rn('span','aq-reader-review-state',readerText(row.status)||row.status);badge.dataset.state=row.status;
  head.append(title,badge);card.append(head);
  if(row.rating!=null)card.append(stars(row.rating));if(row.body)card.append(rn('p','aq-reader-review-body',row.body));
  const actions=rn('div','aq-reader-review-actions'),date=rn('span','aq-rating-muted',new Date(row.created_at).toLocaleDateString(currentLang));actions.append(date);
  if(reviewArticleIds.has(String(row.article_id))){const edit=rn('button','aq-reader-edit-btn',readerText('edit'));edit.type='button';edit.addEventListener('click',()=>beginReviewEdit(row));actions.append(edit)}
  card.append(actions);root.append(card)
 }
}
async function saveReviewEdit(){
 const row=editingReview,uid=readerSession?.user.id;if(!row||!uid)return;
 const rating=Number(accountForm.querySelector('.aq-rating-field input:checked')?.value),body=accountBody.value.trim(),button=accountForm.querySelector('button[type=submit]');
 if(!Number.isInteger(rating)||rating<1||rating>5||body.length>500){status('aqReviewStatus',rt(7),true);return}
 button.disabled=true;document.getElementById('aqReaderEditCancel').disabled=true;
 try{
  const {data,error}=await readerDb.rpc('aq_edit_my_review',{p_id:row.id,p_body:body,p_rating:rating,p_revision:row.review_revision??0});
  if(readerSession?.user.id!==uid||editingReview!==row)return;
  if(error){status('aqReviewStatus',t('reviewError'),true);return}
  if(!data){status('aqReviewStatus',readerText('stale'),true);await loadMyReviews();return}
  resetReviewEdit();status('aqReviewStatus',readerText('updated'));await loadMyReviews();refreshArticleRatings();await loadPublicReviews();if(isAdmin)loadReviewQueue();
 }catch{status('aqReviewStatus',t('reviewError'),true)}finally{button.disabled=false;document.getElementById('aqReaderEditCancel').disabled=false}
}
accountBody.required=false;const accountLabel=accountBody.previousElementSibling;accountLabel.removeAttribute('data-aq-x');accountLabel.textContent=rt(1);accountLabel.before(starField());
function buildArticleForm(panel,id){
 const area=panel.querySelector('.aq-rating-actions');area.replaceChildren();
 if(!readerSession){const link=rn('a','aq-feature-btn secondary',rt(3));link.href='#reader-account';link.addEventListener('click',()=>{readerWorkspace.reviewEntry();setTimeout(async()=>{await populateArticleSelect();if(reviewArticleIds.has(id)){reviewSelectors.forEach(s=>s.value=id);loadPublicReviews()}},0)});area.append(link);return}
 const form=rn('form','aq-rating-form'),field=starField(),label=rn('label','aq-rating-comment-label',rt(1)),input=document.createElement('textarea'),button=rn('button','aq-feature-btn',t('submitReview')),message=rn('p','aq-feature-status');
 input.maxLength=500;input.rows=3;input.id='aq-rating-comment-'+(++ratingSeq);label.htmlFor=input.id;button.type='submit';message.setAttribute('aria-live','polite');form.append(field,label,input,button,message);form.addEventListener('submit',e=>{e.preventDefault();submitRatedReview(form,id,input,message)});area.append(form);
}
function refreshRatingForms(){document.querySelectorAll('.aq-article-reviews').forEach(panel=>buildArticleForm(panel,panel.dataset.ratingArticle))}
function refreshArticleRatings(){approvedCache.clear();document.querySelectorAll('.aq-article-reviews').forEach(async panel=>{const result=await approvedReviews(panel.dataset.ratingArticle);if(panel.isConnected)renderRatedReviews(panel.querySelector('.aq-rating-content'),result)})}
function decorateArticleRatings(){
 document.querySelectorAll('.article-item[data-article-id]').forEach(card=>{
  if(card.parentElement?.id!=='allArticles'||card.querySelector('.aq-article-reviews'))return;
  const id=card.dataset.articleId,panel=rn('section','aq-article-reviews');panel.dataset.ratingArticle=id;panel.append(rn('h4','aq-rating-title',rt(2)),rn('div','aq-rating-content'),rn('div','aq-rating-actions'));card.append(panel);buildArticleForm(panel,id);
  approvedReviews(id).then(result=>{if(panel.isConnected)renderRatedReviews(panel.querySelector('.aq-rating-content'),result)});
 });
}
function refreshRatingLanguage(){
 accountLabel.textContent=rt(1);accountForm.querySelector('.aq-rating-field legend').textContent=rt(0);accountForm.querySelector('button[type=submit]').textContent=editingReview?readerText('saveEdit'):t('submitReview');
 document.querySelectorAll('.aq-article-reviews').forEach(panel=>{panel.querySelector('.aq-rating-title').textContent=rt(2);const legend=panel.querySelector('legend'),label=panel.querySelector('.aq-rating-comment-label'),link=panel.querySelector('.aq-rating-actions a'),button=panel.querySelector('.aq-rating-actions button');if(legend)legend.textContent=rt(0);if(label)label.textContent=rt(1);if(link)link.textContent=rt(3);if(button)button.textContent=t('submitReview')});refreshArticleRatings();
}
const ratingObserver=new MutationObserver(records=>{if(records.some(r=>[...r.addedNodes].some(n=>n.nodeType===1&&(n.matches?.('.article-item[data-article-id]')||n.querySelector?.('.article-item[data-article-id]')))))decorateArticleRatings()});
ratingObserver.observe(main,{childList:true,subtree:true});decorateArticleRatings();
window.addEventListener('focus',refreshArticleRatings);
async function refreshReaderReviews(){if(await populateArticleSelect()){await loadPublicReviews();await loadMyReviews()}}
for(const select of reviewSelectors)select.addEventListener('change',()=>{
 for(const other of reviewSelectors)other.value=select.value;
 loadPublicReviews();
});
const readerPage=document.getElementById('page-reader-account');
if(readerPage){
 const active=()=>readerPage.classList.contains('active')&&!document.hidden;
 new MutationObserver(()=>{if(active())refreshReaderReviews()}).observe(readerPage,{attributes:true,attributeFilter:['class']});
 window.addEventListener('focus',()=>{if(active())refreshReaderReviews()});
 document.addEventListener('visibilitychange',()=>{if(active())refreshReaderReviews()});
 setInterval(()=>{if(active())refreshReaderReviews()},30000);
}
refreshReaderReviews();
accountForm.addEventListener('submit',e=>{e.preventDefault();if(editingReview){saveReviewEdit();return}const id=document.getElementById('aqReviewArticle').value;if(reviewArticleIds.has(id))submitRatedReview(accountForm,id,accountBody,document.getElementById('aqReviewStatus'));});
async function loadReviewQueue(){const reviewAdminDb=previewStore||db;if(!isAdmin||!reviewAdminDb)return;const root=document.getElementById('aqReviewQueue');if(!root)return;const {data,error}=await reviewAdminDb.from('article_reviews').select('id,article_id,body,rating,created_at,review_revision').eq('status','pending').order('created_at');root.replaceChildren();if(error)return;(data||[]).forEach(r=>{const c=document.createElement('article');c.className='aq-feature-item';if(r.rating!=null)c.append(stars(r.rating));const p=document.createElement('p');p.textContent=r.body;c.append(p);const m=document.createElement('p');m.className='aq-feature-meta';m.textContent='Article '+r.article_id+' · '+new Date(r.created_at).toLocaleDateString(currentLang);c.append(m);for(const [state,label] of [['approved',t('approve')],['rejected',t('reject')]]){const b=document.createElement('button');b.type='button';b.className='aq-feature-btn secondary';b.textContent=label;b.addEventListener('click',async()=>{await reviewAdminDb.from('article_reviews').update({status:state,moderated_at:new Date().toISOString()}).eq('id',r.id).eq('status','pending').eq('review_revision',r.review_revision??0);loadReviewQueue();refreshArticleRatings();loadPublicReviews()});c.append(b)}root.append(c)})}
const admin=document.getElementById('page-admin');if(admin){const q=document.createElement('section');q.className='panel';q.innerHTML='<h2 data-aq-x="pendingReviews"></h2><div class="aq-feature-list" id="aqReviewQueue"></div>';admin.append(q)}
const profile=document.getElementById('aqVolunteerProfileForm');
const profileLanguageNames={ar:['العربية','الهولندية','الإنجليزية','التركية'],nl:['Arabisch','Nederlands','Engels','Turks'],en:['Arabic','Dutch','English','Turkish'],tr:['Arapça','Felemenkçe','İngilizce','Türkçe']};
const profileHints={ar:['الاسم بالعربية','نبذة بالعربية','لا توجد نسخة محفوظة بهذه اللغة.'],nl:['Naam in het Nederlands','Biografie in het Nederlands','Er is nog geen versie in deze taal.'],en:['Name in English','Biography in English','No version has been saved in this language yet.'],tr:['Türkçe ad','Türkçe biyografi','Bu dilde henüz kayıtlı sürüm yok.']};
const profileUiCopy={
 ar:{photo:'صورتك الشخصية',photoHint:'PNG أو JPG أو WebP · 2 ميغابايت كحد أقصى',choose:'اختيار صورة',noPhoto:'لم تختر صورة جديدة',details:'الملف الشخصي',detailsHint:'احفظ اسمك ونبذتك بشكل مستقل لكل لغة.',version:'لغة بيانات الملف',settings:'التفضيلات',settingsHint:'تُطبّق اللغة المفضلة على الحساب، وليست لغة الملف الذي تعدّله.',save:'حفظ التعديلات',saved:'تم حفظ التعديلات',loading:'جارٍ تحميل الملف…',saving:'جارٍ حفظ التعديلات…',retry:'إعادة المحاولة',intro:'أدر بياناتك وتفضيلات حسابك.',avatarAlt:'الصورة الشخصية'},
 nl:{photo:'Profielfoto',photoHint:'PNG, JPG of WebP · maximaal 2 MB',choose:'Foto kiezen',noPhoto:'Geen nieuwe foto gekozen',details:'Persoonlijk profiel',detailsHint:'Bewaar je naam en biografie per taal.',version:'Taal van profielgegevens',settings:'Voorkeuren',settingsHint:'De voorkeurstaal geldt voor je account, niet voor de profielversie die je bewerkt.',save:'Wijzigingen opslaan',saved:'Wijzigingen opgeslagen',loading:'Profiel laden…',saving:'Wijzigingen opslaan…',retry:'Opnieuw proberen',intro:'Beheer je gegevens en voorkeuren.',avatarAlt:'Profielfoto'},
 en:{photo:'Profile photo',photoHint:'PNG, JPG or WebP · max 2 MB',choose:'Choose photo',noPhoto:'No new photo selected',details:'Personal profile',detailsHint:'Save your name and bio separately for each language.',version:'Profile language',settings:'Preferences',settingsHint:'Your preferred language applies to your account, not the profile version you are editing.',save:'Save changes',saved:'Changes saved',loading:'Loading profile…',saving:'Saving changes…',retry:'Try again',intro:'Manage your details and account preferences.',avatarAlt:'Profile photo'},
 tr:{photo:'Profil fotoğrafı',photoHint:'PNG, JPG veya WebP · en fazla 2 MB',choose:'Fotoğraf seç',noPhoto:'Yeni fotoğraf seçilmedi',details:'Kişisel profil',detailsHint:'Adınızı ve biyografinizi her dil için ayrı kaydedin.',version:'Profil bilgileri dili',settings:'Tercihler',settingsHint:'Tercih edilen dil hesabınıza uygulanır; düzenlediğiniz profil sürümüne değil.',save:'Değişiklikleri kaydet',saved:'Değişiklikler kaydedildi',loading:'Profil yükleniyor…',saving:'Değişiklikler kaydediliyor…',retry:'Yeniden dene',intro:'Bilgilerinizi ve hesap tercihlerinizi yönetin.',avatarAlt:'Profil fotoğrafı'}
};
const profileLocales=['ar','nl','en','tr'];
const profileUi=()=>profileUiCopy[currentLang]||profileUiCopy.ar;
let profileFormLanguage=null,profileRequest=0,profileReady=false,profileSaving=false,profileInterfaceLang=currentLang,profilePreferredDraft=null;
const profileDrafts=new Map();
const profileName=()=>document.getElementById('aqVolunteerName'),profileBio=()=>document.getElementById('aqVolunteerBio'),profileLang=()=>document.getElementById('aqVolunteerLang');
const profileEl=(tag,cls,key)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(key){n.dataset.aqProfileCopy=key;n.textContent=profileUi()[key]}return n};
let profileTabs,profileRetry,profileFileName,profileFileInput,profilePhotoPreview,profileAvatarPlaceholder;
function profileFileLabel(){if(profileFileName)profileFileName.textContent=profileFileInput.files?.[0]?.name||profileUi().noPhoto;}
function profilePhotoState(){if(profileAvatarPlaceholder)profileAvatarPlaceholder.hidden=!profilePhotoPreview.hidden;}
function decorateProfile(){
 if(!profile||profile.classList.contains('aq-profile-settings'))return;
 profile.classList.add('aq-profile-settings');
 const nameLabel=profile.querySelector('label[for=aqVolunteerName]'),bioLabel=profile.querySelector('label[for=aqVolunteerBio]'),langLabel=profile.querySelector('label[for=aqVolunteerLang]');
 const originalAvatarLabel=profile.querySelector('label[for=aqVolunteerAvatar]'),save=profile.querySelector('button[type=submit]'),result=document.getElementById('aqVolunteerProfileStatus');
 profileFileInput=document.getElementById('aqVolunteerAvatar');profilePhotoPreview=document.getElementById('aqVolunteerAvatarPreview');
 const photo=profileEl('section','aq-profile-box aq-profile-photo'),photoBody=profileEl('div','aq-profile-photo-content'),avatar=profileEl('div','aq-profile-avatar');
 profileAvatarPlaceholder=profileEl('span','aq-profile-avatar-placeholder');profileAvatarPlaceholder.setAttribute('aria-hidden','true');profileAvatarPlaceholder.innerHTML='<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="24" cy="17" r="8"/><path d="M9 39c0-7 6.7-12 15-12s15 5 15 12"/></svg>';
 avatar.append(profileAvatarPlaceholder,profilePhotoPreview);const photoTitle=profileEl('h3','','photo'),photoHint=profileEl('p','aq-profile-hint','photoHint'),picker=profileEl('div','aq-profile-picker');originalAvatarLabel.removeAttribute('data-aq-x');originalAvatarLabel.dataset.aqProfileCopy='choose';originalAvatarLabel.textContent=profileUi().choose;originalAvatarLabel.classList.add('aq-profile-file-label');profileFileInput.classList.add('aq-profile-file-input');profileFileName=profileEl('span','aq-profile-filename','noPhoto');profileFileName.removeAttribute('data-aq-profile-copy');picker.append(profileFileInput,originalAvatarLabel,profileFileName);photoBody.append(photoTitle,photoHint,picker);photo.append(avatar,photoBody);profileFileInput.addEventListener('change',profileFileLabel);new MutationObserver(profilePhotoState).observe(profilePhotoPreview,{attributes:true,attributeFilter:['hidden']});
 const details=profileEl('section','aq-profile-box aq-profile-details'),fields=profileEl('div','aq-profile-fields');details.append(profileEl('h3','','details'),profileEl('p','aq-profile-hint','detailsHint'));
 const langCaption=profileEl('p','aq-profile-caption','version');langCaption.id='aqProfileVersionCaption';profileTabs=profileEl('div','aq-profile-language-tabs');profileTabs.setAttribute('role','group');profileTabs.setAttribute('aria-labelledby',langCaption.id);
 for(const l of profileLocales){const button=profileEl('button','aq-profile-language-tab');button.type='button';button.dataset.profileLanguage=l;button.addEventListener('click',()=>{if(l!==profileFormLanguage&&!profileSaving)loadVolunteerProfile(l)});profileTabs.append(button)}
 const fieldA=profileEl('div','aq-profile-field'),fieldB=profileEl('div','aq-profile-field');fieldA.append(nameLabel,profileName());fieldB.append(bioLabel,profileBio());fields.append(fieldA,fieldB);details.append(langCaption,profileTabs,fields);
 const prefs=profileEl('section','aq-profile-box aq-profile-prefs'),prefField=profileEl('div','aq-profile-field');prefField.append(langLabel,profileLang());prefs.append(profileEl('h3','','settings'),profileEl('p','aq-profile-hint','settingsHint'),prefField);
 const controls=profileEl('div','aq-profile-savebar');save.removeAttribute('data-aq-x');save.dataset.aqProfileCopy='save';save.textContent=profileUi().save;profileRetry=profileEl('button','aq-profile-retry','retry');profileRetry.type='button';profileRetry.hidden=true;profileRetry.addEventListener('click',()=>loadVolunteerProfile(profileFormLanguage||currentLang));controls.append(result,profileRetry,save);profile.replaceChildren(photo,details,prefs,controls);
 const intro=profileEl('p','aq-profile-intro','intro');profile.before(intro);profileLocaleUi(currentLang);profilePhotoState();
}
function profileLocaleUi(language){if(!profile)return;const hints=profileHints[language];for(const [el,hint] of [[profileName(),hints[0]],[profileBio(),hints[1]]]){el.placeholder=hint;el.dir=language==='ar'?'rtl':'ltr';el.lang=language;}
 for(const option of profileLang().options){option.textContent=profileLanguageNames[currentLang][profileLocales.indexOf(option.value)]}
 for(const el of document.querySelectorAll('[data-aq-profile-copy]'))el.textContent=profileUi()[el.dataset.aqProfileCopy];
 if(profileTabs)for(const button of profileTabs.children){const l=button.dataset.profileLanguage;button.textContent=profileLanguageNames[currentLang][profileLocales.indexOf(l)];button.setAttribute('aria-pressed',String(l===language))}
 if(profilePhotoPreview)profilePhotoPreview.alt=profileUi().avatarAlt;profileFileLabel();
}
function setProfileReady(ready){profileReady=ready;for(const e of profile.elements)e.disabled=!ready;if(profileTabs)for(const button of profileTabs.children)button.disabled=profileSaving;if(profileRetry)profileRetry.disabled=false;}
function profileStatus(msg,error=false){status('aqVolunteerProfileStatus',msg,error);if(profileRetry)profileRetry.hidden=!error;}
async function volunteerToken(){if(!featureDb)return null;const {data,error}=await volunteerDb.auth.getSession();if(error||!data.session||!volunteerExpiresAt||Date.now()>=volunteerExpiresAt)return null;return data.session}
async function loadVolunteerProfile(language=currentLang){
 if(!profile||!featureDb||profileSaving||!profileLocales.includes(language))return;const workspace=document.getElementById('volunteerWorkspace');if(workspace.classList.contains('hidden'))return;
 const request=++profileRequest,prev=profileFormLanguage;
 if(prev&&profileReady)profileDrafts.set(prev,{name:profileName().value,bio:profileBio().value});
 if(profileReady)profilePreferredDraft=profileLang().value;const preferred=profilePreferredDraft;
 profileFormLanguage=language;profileLocaleUi(language);setProfileReady(false);profileName().value='';profileBio().value='';profileStatus(profileUi().loading);
 const session=await volunteerToken();if(!session||request!==profileRequest)return;
 try{const p=await volunteerRequest('get_profile',{profileLanguage:language},session.access_token);if(request!==profileRequest||workspace.classList.contains('hidden'))return;
  if(p.profile.profile_language!==language)throw Error('Profile localization service not ready.');
  const draft=profileDrafts.get(language);profileName().value=draft?.name??p.profile.display_name??'';profileBio().value=draft?.bio??p.profile.bio??'';profileLang().value=preferred??p.profile.preferred_language??'ar';setProfileReady(true);
  profileStatus(profileName().value||profileBio().value?'':profileHints[currentLang][2]);
  if(p.profile.avatar_path){const {data}=await volunteerDb.storage.from('aq-volunteer-avatars').createSignedUrl(p.profile.avatar_path,900);if(data?.signedUrl&&request===profileRequest){profilePhotoPreview.src=data.signedUrl;profilePhotoPreview.hidden=false}}
 }catch{if(request===profileRequest)profileStatus(t('reviewError'),true)}
}
if(profile){decorateProfile();profile.addEventListener('submit',async e=>{
 e.preventDefault();if(!profileReady||!featureDb||profileSaving)return;const language=profileFormLanguage,request=profileRequest;
 const payload={profileLanguage:language,displayName:profileName().value.trim(),bio:profileBio().value.trim(),preferredLanguage:profileLang().value};const file=profileFileInput.files[0];let avatarPath=undefined;
 profileSaving=true;setProfileReady(false);profileStatus(profileUi().saving);
 try{
 const session=await volunteerToken();if(!session||request!==profileRequest)throw Error(t('reviewError'));
 if(file){if(file.size>2*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type))throw Error(t('reviewError'));const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';avatarPath=session.user.id+'/avatar.'+ext;const {error}=await volunteerDb.storage.from('aq-volunteer-avatars').upload(avatarPath,file,{upsert:true,contentType:file.type});if(error)throw error}
 if(avatarPath)payload.avatarPath=avatarPath;const result=await volunteerRequest('update_profile',payload,session.access_token);if(result.profile.profile_language!==language)throw Error('Profile localization service not ready.');profileDrafts.delete(language);if(request!==profileRequest)return;
 profilePreferredDraft=payload.preferredLanguage;profileStatus(profileUi().saved);if(avatarPath){profileFileInput.value='';profileFileLabel();const {data}=await volunteerDb.storage.from('aq-volunteer-avatars').createSignedUrl(avatarPath,900);if(data?.signedUrl&&request===profileRequest){profilePhotoPreview.src=data.signedUrl;profilePhotoPreview.hidden=false}}
 }catch(err){if(request===profileRequest)profileStatus(err.message||t('reviewError'),true)}finally{profileSaving=false;if(request===profileRequest){setProfileReady(true);if(profileRetry)profileRetry.hidden=true}}
 });const vp=document.getElementById('volunteerWorkspace');if(vp)new MutationObserver(()=>{if(!vp.classList.contains('hidden'))loadVolunteerProfile();else{profileRequest++;profileDrafts.clear();profileFormLanguage=null;profilePreferredDraft=null;profileSaving=false;setProfileReady(false);profile.reset();profileFileLabel();profilePhotoPreview.removeAttribute('src');profilePhotoPreview.hidden=true;profileStatus('')}}).observe(vp,{attributes:true,attributeFilter:['class']});profileLocaleUi(currentLang);}

const conditionsCopy={
 ar:['شروط التطوع المنشورة','إدارة شروط التطوع','حفظ مسودة','نشر الشروط','تم الحفظ.','أكمل اللغات الأربع قبل النشر.'],
 nl:['Gepubliceerde vrijwilligersvoorwaarden','Vrijwilligersvoorwaarden beheren','Concept opslaan','Voorwaarden publiceren','Opgeslagen.','Vul alle vier talen in voor publicatie.'],
 tr:['Yayımlanan gönüllülük koşulları','Gönüllülük koşullarını yönet','Taslağı kaydet','Koşulları yayımla','Kaydedildi.','Yayımlamadan önce dört dili doldurun.'],
 en:['Published volunteer requirements','Manage volunteer requirements','Save draft','Publish requirements','Saved.','Complete all four languages before publishing.']
};
const cc=()=>conditionsCopy[currentLang]||conditionsCopy.ar;
const volunteerPage=document.getElementById('page-volunteer');
const publishedConditions=document.createElement('section');publishedConditions.className='aq-published-conditions';publishedConditions.hidden=true;
volunteerPage?.append(publishedConditions);
async function loadConditions(){
 if(!featureDb)return;
 const {data,error}=await featureDb.from('volunteer_conditions').select('*').eq('id','current').maybeSingle();
 if(error||!data?.published){publishedConditions.hidden=true;return}
 publishedConditions.replaceChildren();const h=document.createElement('h2');h.textContent=cc()[0];
 const p=document.createElement('p');p.textContent=data.translations?.[currentLang]||'';publishedConditions.append(h,p);publishedConditions.hidden=!p.textContent;
}
function conditionsEditor(parent){
 if(!parent||parent.querySelector('#aqConditionsEditor'))return;
 const section=document.createElement('section');section.id='aqConditionsEditor';section.className='panel';
 const h=document.createElement('h2');h.textContent=cc()[1];section.append(h);
 const form=document.createElement('form');form.className='aq-feature-form';const fields={};let existing={published:false,translations:{}};
 for(const [code,name] of [['ar','العربية'],['nl','Nederlands'],['tr','Türkçe'],['en','English']]){
  const label=document.createElement('label');label.textContent=name;label.htmlFor='aqConditions-'+code;
  const input=document.createElement('textarea');input.id=label.htmlFor;input.maxLength=10000;input.dir=code==='ar'?'rtl':'ltr';fields[code]=input;form.append(label,input);
 }
 const message=document.createElement('p');message.setAttribute('role','status');
 for(const [published,label] of [[false,cc()[2]],[true,cc()[3]]]){
  const button=document.createElement('button');button.type='button';button.className='aq-feature-btn';button.textContent=label;
  button.addEventListener('click',async()=>{
   const translations=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value.trim()]));
   if(published&&Object.values(translations).some(v=>!v)){message.textContent=cc()[5];return}
   const values={id:'current',draft_translations:translations,translations:published?translations:(existing.translations||{}),published:published||!!existing.published,updated_at:new Date().toISOString()};
   const {error}=await featureDb.from('volunteer_conditions').upsert(values);
   if(!error)existing=values;
   message.textContent=error? t('reviewError'):cc()[4];if(!error)loadConditions();
  });form.append(button);
 }
 form.append(message);section.append(form);parent.append(section);
 featureDb.from('volunteer_conditions').select('*').eq('id','current').maybeSingle().then(({data})=>{
  if(data){existing=data;for(const [k,v] of Object.entries(fields))v.value=data.draft_translations?.[k]||data.translations?.[k]||'';}
 });
}
function initGlossaryAdmin(parent){
 if(!parent)return null;
 const panel=glossaryNode('section',null,'aq-glossary-admin');panel.id='aqGlossaryAdmin';
 const list=glossaryNode('div',null,'aq-glossary-list'),form=glossaryNode('form',null,'aq-feature-form aq-glossary-form'),toolbar=glossaryNode('div',null,'aq-glossary-toolbar');
 const label=(n,i)=>{n.dataset.glossaryLabel=i;n.textContent=gc(i);return n};
 const btn=(i,action,cls='aq-feature-btn secondary')=>{const b=label(glossaryNode('button',null,cls),i);b.type='button';b.addEventListener('click',action);return b};
 const note=label(glossaryNode('p',null,'aq-feature-meta'),26),message=glossaryNode('p',null,'aq-feature-status');message.setAttribute('role','status');
 let records=[],editing=null,busy=false,epoch=0,loaded=false,messageKey=null;
 const say=i=>{messageKey=i;message.textContent=i==null?'':gc(i)};
 const search=glossaryNode('input');search.type='search';search.id='aqGlossaryAdminSearch';search.placeholder=gc(22);search.setAttribute('aria-label',gc(22));
 const filter=glossaryNode('select');filter.id='aqGlossaryAdminFilter';filter.setAttribute('aria-label',gc(5));
 function options(select,all){const old=select.value;select.replaceChildren();if(all){const n=glossaryNode('option',gc(24));n.value='';select.append(n)}glossaryStates.forEach((v,i)=>{const n=glossaryNode('option',gc(6+i));n.value=v;select.append(n)});if([...select.options].some(o=>o.value===old))select.value=old}
 options(filter,true);
 toolbar.append(search,filter,btn(1,()=>edit(null),'aq-feature-btn'),btn(23,()=>load()));panel.append(note,toolbar,message,list,form);
 const fields={};const field=(key,i,kind,container,lang)=>{const wrap=glossaryNode('div',null,'aq-glossary-field'),l=label(glossaryNode('label'),i),n=glossaryNode(kind);n.id='aqGlossary-'+key;l.htmlFor=n.id;if(lang){n.lang=lang;n.dir=lang==='ar'?'rtl':'ltr'}if(kind==='textarea'){n.rows=4;n.maxLength=12000}else if(kind==='input'){n.maxLength=key==='source_url'?2000:200}fields[key]=n;wrap.append(l,n);container.append(wrap);return n};
 const grid=glossaryNode('div',null,'aq-glossary-languages');
 for(const lang of glossaryLanguages){const box=glossaryNode('fieldset'),legend=glossaryNode('legend',langName(lang));box.append(legend);field('term_'+lang,2,'input',box,lang);field('definition_'+lang,3,'textarea',box,lang);grid.append(box)}
 form.append(grid);const source=field('source_url',4,'input',form);source.type='url';source.dir='ltr';const state=field('status',5,'select',form);options(state,false);
 const hint=label(glossaryNode('p',null,'aq-feature-meta'),27);form.append(hint);
 const controls=glossaryNode('div',null,'aq-glossary-toolbar'),save=label(glossaryNode('button',null,'aq-feature-btn'),10);save.type='submit';controls.append(save,btn(11,()=>{form.hidden=true;editing=null;say(null)}));form.append(controls);form.hidden=true;parent.append(panel);
 function active(){return typeof isAdmin!=='undefined'&&isAdmin&&!parent.classList.contains('hidden')}
 function adminDb(){return previewStore||db}
 function edit(row){if(!active()||busy)return;editing=row;for(const [k,n] of Object.entries(fields))n.value=row?.[k]??(k==='status'?'draft':'');form.hidden=false;say(null);fields.term_ar.focus()}
 function render(){list.replaceChildren();if(!loaded)return;const q=search.value.trim().toLocaleLowerCase();const found=records.filter(r=>(!filter.value||r.status===filter.value)&&glossaryMatch(r,q));if(!found.length){list.append(glossaryNode('p',gc(18)));return}for(const row of found){const item=glossaryNode('article',null,'aq-glossary-row'),copy=glossaryNode('div');copy.append(glossaryNode('strong',row['term_'+currentLang]||row.term_ar||row.term_en||gc(6)),glossaryNode('small',gc(6+glossaryStates.indexOf(row.status))+(row.legacy_seed?' · '+gc(19):''),'aq-feature-meta'));item.append(copy,btn(12,()=>edit(row)));list.append(item)}}
 async function load(){if(!active()||!adminDb())return;const token=++epoch;say(17);try{const rows=[];for(let start=0;;start+=200){const res=await adminDb().from('legal_glossary').select(glossaryColumns).order('id').range(start,start+199);if(res.error)throw res.error;rows.push(...(res.data||[]));if((res.data||[]).length<200)break}if(token!==epoch||!active())return;records=rows;loaded=true;render();say(null)}catch(e){if(token!==epoch||!active())return;records=[];loaded=false;render();say(14)}}
 form.addEventListener('submit',async e=>{e.preventDefault();if(!active()||busy||!adminDb())return;
  const values=Object.fromEntries(glossaryFields.map(k=>[k,fields[k].value]));values.status=state.value;values.source_url=source.value.trim()||null;
  if((values.source_url&&!safeGlossaryUrl(values.source_url))||(values.status==='published'&&(glossaryFields.some(k=>!values[k].trim())||!values.source_url))){say(16);return}
  busy=true;save.disabled=true;const was=editing,token=epoch;
  try{const base=adminDb().from('legal_glossary');const result=was?await base.update({...values,updated_at:new Date().toISOString()}).eq('id',was.id).eq('updated_at',was.updated_at).select('id'):await base.insert(values).select('id');
   if(result.error||!result.data?.length)throw result.error||Error('Stale record');
   if(token!==epoch||!active())return;form.hidden=true;editing=null;await load();if(active())say(13);await loadGlossary();
  }catch(err){if(active())say(15)}finally{busy=false;save.disabled=false}
 });
 search.addEventListener('input',render);filter.addEventListener('change',render);
 function translate(){panel.querySelectorAll('[data-glossary-label]').forEach(n=>n.textContent=gc(+n.dataset.glossaryLabel));search.placeholder=gc(22);search.setAttribute('aria-label',gc(22));filter.setAttribute('aria-label',gc(5));options(filter,true);options(state,false);say(messageKey);render()}
 document.addEventListener('aq:glossary-open',load);new MutationObserver(()=>{if(!active()){++epoch;records=[];loaded=false;editing=null;form.reset();form.hidden=true;render();say(null)}}).observe(parent,{attributes:true,attributeFilter:['class']});
 return {translate};
}
const adminWorkspace=document.getElementById('adminWorkspace');
const glossaryAdmin=initGlossaryAdmin(adminWorkspace);
if(adminWorkspace)new MutationObserver(()=>{if(isAdmin&&!adminWorkspace.classList.contains('hidden')&&featureDb)conditionsEditor(adminWorkspace)}).observe(adminWorkspace,{attributes:true,attributeFilter:['class']});
if(isAdmin&&featureDb)conditionsEditor(adminWorkspace);
loadConditions();
const previousExtraTranslations=window.aqApplyExtraTranslations;
window.aqApplyExtraTranslations=(lang)=>{previousExtraTranslations?.(lang);applyX();if(profile){if(profileInterfaceLang!==currentLang){profileInterfaceLang=currentLang;profileLocaleUi(profileFormLanguage||currentLang);if(!profileSaving)loadVolunteerProfile(currentLang)}else profileLocaleUi(profileFormLanguage||currentLang);}drawGlossary();glossaryAdmin?.translate();loadConditions();refreshReaderReviews();refreshRatingLanguage();readerWorkspace.refresh();if(readerSession)loadReaderData()};
applyX();drawGlossary();loadGlossary();
window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#glossary'))loadGlossary()});
window.addEventListener('focus',()=>{if(location.hash.startsWith('#glossary'))loadGlossary()});
// Refresh open public glossary without changing any other page or enabling realtime globally.
setInterval(()=>{if(!document.hidden&&location.hash.startsWith('#glossary'))loadGlossary()},30000);

if(admin){new MutationObserver(()=>{if(isAdmin)loadReviewQueue()}).observe(document.getElementById('adminWorkspace'),{attributes:true,attributeFilter:['class']});if(isAdmin)loadReviewQueue()}
})();