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
const database=new Promise((resolve,reject)=>{
 const request=indexedDB.open('aq-qanon-synthetic-preview-v1',1);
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
   req.onsuccess=()=>{try{const state=req.result||{users:[],tables:{},newsletter:[]};result=fn(state);store.put(state,'data')}catch(e){tx.abort();reject(e)}};
   tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error||Error('Preview database error'));
  });
 });chain=operation.catch(()=>{});return operation;
}
const sid='aq-synthetic-preview-session';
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
 select(){return this} eq(k,v){this.filters.push(r=>String(r[k])===String(v));return this}
 in(k,v){this.filters.push(r=>v.map(String).includes(String(r[k])));return this}
 order(k,o={}){this.sort=[k,o.ascending!==false];return this}
 limit(n){this.maximum=n;return this} maybeSingle(){this.single=true;return this}
 insert(v){this.op='insert';this.values=v;return this} upsert(v){this.op='upsert';this.values=v;return this}
 update(v){this.op='update';this.values=v;return this} delete(){this.op='delete';return this}
 then(resolve,reject){return this.run().then(resolve,reject)}
 async run(){try{return await stateWork(s=>{
  const uid=session?.user.id,role=s.users.find(u=>u.id===uid)?.role;
  const published=typeof publishedTranslations!=='undefined'&&Array.isArray(publishedTranslations)?publishedTranslations.filter(r=>r.status==='published'):[];
  const available=[...sampleArticles,...published];
  if(this.table==='volunteer_conditions'){
   const row=s.conditions||null;
   if(this.op==='select'){const data=row&&(row.published||role==='admin')&&this.filters.every(f=>f(row))?row:null;return {data:this.single?data:(data?[data]:[]),error:null}}
   if(this.op==='upsert'&&role==='admin'){s.conditions={...s.conditions,...this.values};return {data:s.conditions,error:null}}
   throw Error('Access denied.');
  }
  if(this.table==='article_translations')return {data:available.filter(r=>this.filters.every(f=>f(r))),error:null};
  if(!allowed.has(this.table))throw Error('Unsupported preview table');
  const rows=s.tables[this.table]||=([]);
  const visible=r=>this.table==='article_reviews'?(r.status==='approved'||r.user_id===uid||role==='admin'):!!uid&&r.user_id===uid;
  const matches=r=>this.filters.every(f=>f(r));
  if(this.op==='select'){
   let data=rows.filter(r=>visible(r)&&matches(r));
   if(this.sort){const [k,asc]=this.sort;data.sort((a,b)=>String(a[k]||'').localeCompare(String(b[k]||''))*(asc?1:-1))}
   data=data.slice(0,this.maximum);return {data:this.single?(data[0]||null):data,error:null};
  }
  if(!uid)throw Error('Sign in to the synthetic preview first.');
  if(this.op==='insert'||this.op==='upsert'){
   const r={...this.values};r.user_id??=uid;
   if(r.user_id!==uid)throw Error('Access denied.');
   if(this.table==='article_reviews'){
    if(this.op!=='insert'||String(r.body||'').trim().length<5||r.body.length>500||!available.some(a=>a.article_id===r.article_id))throw Error('Invalid review.');
    if(rows.some(x=>x.user_id===uid&&x.article_id===r.article_id))throw Error('A review already exists for this article.');
    Object.assign(r,{id:crypto.randomUUID(),status:'pending',display_name_at_post:'Preview reader',created_at:now()});
   }else r.created_at??=now();
   const keys=this.table==='reader_profiles'?['user_id']:['user_id','article_id'];
   const i=rows.findIndex(x=>keys.every(k=>x[k]===r[k]));
   if(i>=0){if(this.op!=='upsert')throw Error('Already exists.');Object.assign(rows[i],r)}else rows.push(r);
   return {data:r,error:null};
  }
  if(this.op==='delete'){for(let i=rows.length-1;i>=0;i--)if(visible(rows[i])&&matches(rows[i])&&rows[i].user_id===uid)rows.splice(i,1);return {data:null,error:null}}
  if(this.op==='update'){
   if(this.table!=='article_reviews'||role!=='admin'||!['approved','rejected'].includes(this.values.status))throw Error('Access denied.');
   rows.filter(matches).forEach(r=>Object.assign(r,this.values));return {data:null,error:null};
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
window.AQ_PREVIEW_STORE={auth,from:t=>new Query(t),newsletter,demoRole,stateWork,getRole:()=>stateWork(s=>s.users.find(u=>u.id===session?.user.id)?.role||null)};
})();

(function(){
'use strict';
const X={
ar:{privateLaw:'القانون الخاص',general:'معلومات قانونية عامة',student:'الطلاب والباحثون',refugee:'اللاجئون والحماية',resident:'المقيمون',backendNotConfigured:'قاعدة بيانات المعاينة غير مربوطة بعد؛ لم يتم إرسال أو حفظ أي شيء.',side:'التنقل',home:'الرئيسية',laws:'القانون العام',articles:'المقالات',about:'من نحن',volunteer:'التطوع',faq:'الأسئلة الشائعة',glossary:'مسرد المصطلحات',newsletter:'النشرة والتحديثات',account:'حساب القارئ',openMenu:'فتح القائمة',closeMenu:'إغلاق القائمة',glossaryTitle:'مسرد المصطلحات القانونية',glossaryLead:'شرح مبسّط لمصطلحات قانونية شائعة باللغات الأربع. اختر لغة العرض وابحث عن المصطلح.',searchTerm:'ابحث عن مصطلح',newsletterTitle:'النشرة والتحديثات القانونية',newsletterLead:'اختر الاشتراك طوعاً لتصلك لاحقاً إشعارات عن المقالات الجديدة والتغييرات التشريعية ذات الصلة. لا تُرسل هذه المعاينة رسائل بريدية.',email:'البريد الإلكتروني',consent:'أوافق صراحةً على حفظ بريدي لغرض النشرة والتحديثات القانونية.',subscribe:'تسجيل موافقة الاشتراك',unsubscribe:'إلغاء الاشتراك',manageToken:'رمز إدارة الاشتراك',tokenHelp:'احتفظ بالرمز الظاهر بعد الاشتراك. تحتاجه لإلغاء الاشتراك. لا تُرسل رسائل في هذه المعاينة.',newsletterDisabled:'خدمة الاشتراك غير مفعّلة في هذه المعاينة بعد.',accountTitle:'حساب القارئ',accountLead:'أنشئ حساباً لحفظ المقالات وسجل القراءة واختيار اللغة المفضلة.',signup:'إنشاء حساب',login:'تسجيل الدخول',logout:'تسجيل الخروج',password:'كلمة المرور',displayName:'الاسم الظاهر',preferredLanguage:'اللغة المفضلة',saveProfile:'حفظ المعلومات',changePassword:'تغيير كلمة المرور',newPassword:'كلمة المرور الجديدة',saved:'مقالاتي المحفوظة',history:'سجل القراءة',signInFirst:'سجّل الدخول لاستخدام هذه الميزة.',emptySaved:'لا توجد مقالات محفوظة بعد.',emptyHistory:'سيظهر هنا ما تقرؤه من المقالات.',saveArticle:'حفظ المقال',removeBookmark:'إزالة من المحفوظات',reviewsTitle:'تقييمات القرّاء',reviewsLead:'التقييمات تظهر بعد إرسالها من حساب قارئ ومراجعتها. لا توجد تقييمات تجريبية.',article:'المقال',yourReview:'اكتب رأيك في فائدة المقال (حتى 500 حرف)',submitReview:'إرسال للمراجعة',reviewPending:'وصل تقييمك وسيظهر بعد مراجعته.',noReviews:'لا توجد تقييمات منشورة لهذا المقال بعد.',reviewFrom:'من حساب قارئ',publishedOn:'نُشر في',reviewError:'تعذر إكمال الطلب. حاول لاحقاً.',onlyReaders:'التقييم متاح للحسابات المسجلة فقط.',pendingReviews:'مراجعات بانتظار الموافقة',approve:'موافقة',reject:'رفض',volProfile:'معلومات حساب المتطوع',bio:'نبذة عنك',avatar:'الصورة الشخصية',save:'حفظ',profileSaved:'تم حفظ المعلومات.',newsletterOk:'تم تسجيل موافقتك. احفظ رمز إلغاء الاشتراك التالي؛ لا تُرسل رسائل فعلية من هذه المعاينة.',unsubOk:'إذا كان الرمز والبريد متطابقين، أُلغي الاشتراك.',consentRequired:'يجب اختيار الموافقة قبل الاشتراك.',reviewSource:'حساب قارئ مسجل'},
nl:{privateLaw:'Privaatrecht',general:'Algemene juridische informatie',student:'Studenten en onderzoekers',refugee:'Vluchtelingen en bescherming',resident:'Inwoners',backendNotConfigured:'De previewdatabase is nog niet gekoppeld; er is niets verzonden of opgeslagen.',side:'Navigatie',home:'Home',laws:'Algemeen recht',articles:'Artikelen',about:'Over ons',volunteer:'Vrijwilligers',faq:'Veelgestelde vragen',glossary:'Juridische begrippen',newsletter:'Nieuwsbrief en updates',account:'Lezersaccount',openMenu:'Menu openen',closeMenu:'Menu sluiten',glossaryTitle:'Juridische begrippenlijst',glossaryLead:'Eenvoudige uitleg van veelgebruikte juridische begrippen in vier talen.',searchTerm:'Zoek een begrip',newsletterTitle:'Nieuwsbrief en juridische updates',newsletterLead:'Schrijf u vrijwillig in voor latere meldingen over nieuwe artikelen en relevante wetswijzigingen. Deze preview verstuurt geen e-mails.',email:'E-mailadres',consent:'Ik geef uitdrukkelijk toestemming om mijn e-mailadres voor de nieuwsbrief en juridische updates op te slaan.',subscribe:'Toestemming registreren',unsubscribe:'Uitschrijven',manageToken:'Beheercode',tokenHelp:'Bewaar de code na inschrijving. U hebt deze nodig om uit te schrijven. Deze preview verstuurt geen e-mails.',newsletterDisabled:'De inschrijfdienst is nog niet actief in deze preview.',accountTitle:'Lezersaccount',accountLead:'Maak een account om artikelen op te slaan, uw leesgeschiedenis te bekijken en uw voorkeurstaal te kiezen.',signup:'Account maken',login:'Inloggen',logout:'Uitloggen',password:'Wachtwoord',displayName:'Weergavenaam',preferredLanguage:'Voorkeurstaal',saveProfile:'Gegevens opslaan',changePassword:'Wachtwoord wijzigen',newPassword:'Nieuw wachtwoord',saved:'Opgeslagen artikelen',history:'Leesgeschiedenis',signInFirst:'Log in om deze functie te gebruiken.',emptySaved:'U hebt nog geen artikelen opgeslagen.',emptyHistory:'Hier verschijnt wat u leest.',saveArticle:'Artikel opslaan',removeBookmark:'Verwijderen uit opgeslagen artikelen',reviewsTitle:'Beoordelingen van lezers',reviewsLead:'Beoordelingen worden alleen getoond na inzending met een lezersaccount en moderatie. Er zijn geen testbeoordelingen.',article:'Artikel',yourReview:'Uw beoordeling (maximaal 500 tekens)',submitReview:'Ter beoordeling verzenden',reviewPending:'Uw beoordeling is ontvangen en verschijnt na controle.',noReviews:'Er zijn nog geen gepubliceerde beoordelingen voor dit artikel.',reviewFrom:'Van een lezersaccount',publishedOn:'Gepubliceerd op',reviewError:'De aanvraag is niet gelukt. Probeer het later opnieuw.',onlyReaders:'Beoordelen kan alleen met een geregistreerd account.',pendingReviews:'Beoordelingen ter controle',approve:'Goedkeuren',reject:'Afwijzen',volProfile:'Profielgegevens vrijwilliger',bio:'Over uzelf',avatar:'Profielfoto',save:'Opslaan',profileSaved:'Gegevens opgeslagen.',newsletterOk:'Uw toestemming is geregistreerd. Bewaar de uitschrijfcode; deze preview verstuurt geen e-mails.',unsubOk:'Als e-mailadres en code overeenkomen, is de uitschrijving verwerkt.',consentRequired:'Geef eerst toestemming.',reviewSource:'Geregistreerd lezersaccount'},
en:{privateLaw:'Private law',general:'General legal information',student:'Students and researchers',refugee:'Refugees and protection',resident:'Residents',backendNotConfigured:'The preview database is not connected yet; nothing was sent or saved.',side:'Navigation',home:'Home',laws:'General law',articles:'Articles',about:'About',volunteer:'Volunteer',faq:'FAQ',glossary:'Legal glossary',newsletter:'Newsletter and updates',account:'Reader account',openMenu:'Open menu',closeMenu:'Close menu',glossaryTitle:'Legal glossary',glossaryLead:'Plain-language explanations of common legal terms in the four site languages.',searchTerm:'Search a term',newsletterTitle:'Newsletter and legal updates',newsletterLead:'Opt in to future notices about new articles and relevant legal changes. This preview does not send emails.',email:'Email address',consent:'I explicitly consent to storing my email for the newsletter and legal updates.',subscribe:'Record subscription consent',unsubscribe:'Unsubscribe',manageToken:'Subscription management token',tokenHelp:'Keep the token shown after subscribing. You need it to unsubscribe. This preview sends no emails.',newsletterDisabled:'Subscription is not active in this preview yet.',accountTitle:'Reader account',accountLead:'Create an account to save articles, review reading history, and choose a preferred language.',signup:'Create account',login:'Log in',logout:'Log out',password:'Password',displayName:'Display name',preferredLanguage:'Preferred language',saveProfile:'Save profile',changePassword:'Change password',newPassword:'New password',saved:'Saved articles',history:'Reading history',signInFirst:'Log in to use this feature.',emptySaved:'No saved articles yet.',emptyHistory:'Articles you read will appear here.',saveArticle:'Save article',removeBookmark:'Remove saved article',reviewsTitle:'Reader reviews',reviewsLead:'Reviews appear only after submission through a reader account and moderation. No test reviews are shown.',article:'Article',yourReview:'Your review (up to 500 characters)',submitReview:'Submit for review',reviewPending:'Your review was received and will appear after moderation.',noReviews:'No published reviews for this article yet.',reviewFrom:'From a reader account',publishedOn:'Published',reviewError:'The request could not be completed. Try again later.',onlyReaders:'Reviews require a registered account.',pendingReviews:'Reviews awaiting approval',approve:'Approve',reject:'Reject',volProfile:'Volunteer account details',bio:'About you',avatar:'Profile photo',save:'Save',profileSaved:'Profile saved.',newsletterOk:'Your consent was recorded. Save the unsubscribe token; this preview sends no emails.',unsubOk:'If the email and token match, your subscription was cancelled.',consentRequired:'Consent is required before subscribing.',reviewSource:'Registered reader account'},
tr:{privateLaw:'Özel hukuk',general:'Genel hukuki bilgiler',student:'Öğrenciler ve araştırmacılar',refugee:'Mülteciler ve koruma',resident:'Yerleşik kişiler',backendNotConfigured:'Önizleme veritabanı henüz bağlı değil; hiçbir şey gönderilmedi veya kaydedilmedi.',side:'Gezinme',home:'Ana sayfa',laws:'Genel hukuk',articles:'Makaleler',about:'Hakkımızda',volunteer:'Gönüllülük',faq:'Sık sorulan sorular',glossary:'Hukuk terimleri',newsletter:'Bülten ve güncellemeler',account:'Okuyucu hesabı',openMenu:'Menüyü aç',closeMenu:'Menüyü kapat',glossaryTitle:'Hukuk terimleri sözlüğü',glossaryLead:'Sık kullanılan hukuki terimlerin dört dilde sade açıklamaları.',searchTerm:'Terim ara',newsletterTitle:'Bülten ve hukuki güncellemeler',newsletterLead:'Yeni makaleler ve ilgili mevzuat değişiklikleri hakkında ileride bildirim almak için isteğe bağlı abone olun. Bu önizleme e-posta göndermez.',email:'E-posta adresi',consent:'E-posta adresimin bülten ve hukuki güncellemeler için saklanmasına açıkça izin veriyorum.',subscribe:'Abonelik iznini kaydet',unsubscribe:'Abonelikten çık',manageToken:'Abonelik yönetim kodu',tokenHelp:'Abone olduktan sonra gösterilen kodu saklayın. Abonelikten çıkmak için gerekir. Bu önizleme e-posta göndermez.',newsletterDisabled:'Abonelik hizmeti bu önizlemede henüz etkin değil.',accountTitle:'Okuyucu hesabı',accountLead:'Makaleleri kaydetmek, okuma geçmişini görmek ve tercih edilen dili seçmek için hesap oluşturun.',signup:'Hesap oluştur',login:'Giriş yap',logout:'Çıkış yap',password:'Şifre',displayName:'Görünen ad',preferredLanguage:'Tercih edilen dil',saveProfile:'Bilgileri kaydet',changePassword:'Şifreyi değiştir',newPassword:'Yeni şifre',saved:'Kaydedilen makaleler',history:'Okuma geçmişi',signInFirst:'Bu özelliği kullanmak için giriş yapın.',emptySaved:'Henüz kaydedilmiş makale yok.',emptyHistory:'Okuduğunuz makaleler burada görünür.',saveArticle:'Makaleyi kaydet',removeBookmark:'Kaydedilenlerden kaldır',reviewsTitle:'Okuyucu değerlendirmeleri',reviewsLead:'Değerlendirmeler yalnızca okuyucu hesabıyla gönderildikten ve incelendikten sonra gösterilir. Deneme değerlendirmesi yoktur.',article:'Makale',yourReview:'Değerlendirmeniz (en fazla 500 karakter)',submitReview:'İncelemeye gönder',reviewPending:'Değerlendirmeniz alındı, incelemeden sonra yayımlanır.',noReviews:'Bu makale için henüz yayımlanmış değerlendirme yok.',reviewFrom:'Okuyucu hesabından',publishedOn:'Yayımlanma tarihi',reviewError:'İşlem tamamlanamadı. Daha sonra tekrar deneyin.',onlyReaders:'Değerlendirme için kayıtlı hesap gerekir.',pendingReviews:'Onay bekleyen değerlendirmeler',approve:'Onayla',reject:'Reddet',volProfile:'Gönüllü hesap bilgileri',bio:'Hakkınızda',avatar:'Profil fotoğrafı',save:'Kaydet',profileSaved:'Bilgiler kaydedildi.',newsletterOk:'İzniniz kaydedildi. Abonelikten çıkma kodunu saklayın; bu önizleme e-posta göndermez.',unsubOk:'E-posta ve kod eşleşiyorsa abonelik iptal edildi.',consentRequired:'Abone olmadan önce izin vermelisiniz.',reviewSource:'Kayıtlı okuyucu hesabı'}
};
const G=[
{ar:['استئناف','طلب مراجعة قرار أمام جهة قضائية أعلى.'],nl:['Hoger beroep','Een verzoek aan een hogere rechter om een uitspraak opnieuw te beoordelen.'],tr:['İstinaf','Bir mahkeme kararının üst mahkeme tarafından yeniden incelenmesini isteme.'],en:['Appeal','A request for a higher court to review a decision.']},
{ar:['اعتراض','اعتراض رسمي على قرار أو مطالبة، وفق الإجراء والمهلة المحددين.'],nl:['Bezwaar','Een formele reactie op een besluit of claim, binnen de toepasselijke termijn.'],tr:['İtiraz','Bir karara veya talebe, belirlenen usul ve süre içinde resmî karşı çıkma.'],en:['Objection','A formal challenge to a decision or claim, within the applicable process and time limit.']},
{ar:['تصريح الإقامة','وثيقة تسمح لشخص بالإقامة في بلد وفق شروط محددة.'],nl:['Verblijfsvergunning','Een document waarmee iemand onder bepaalde voorwaarden in een land mag verblijven.'],tr:['Oturma izni','Bir kişinin belirli şartlarla ülkede kalmasına izin veren belge.'],en:['Residence permit','A document allowing someone to live in a country under specific conditions.']},
{ar:['المساعدة القانونية','دعم قانوني، وقد يشمل محامياً، وفق الشروط المعمول بها.'],nl:['Rechtsbijstand','Juridische hulp, soms van een advocaat, volgens de geldende voorwaarden.'],tr:['Hukuki yardım','Geçerli şartlara göre avukat desteğini de içerebilen hukuki destek.'],en:['Legal aid','Legal support, sometimes including a lawyer, subject to applicable conditions.']},
{ar:['المحكمة','جهة مستقلة تنظر في النزاعات وتصدر قرارات قضائية.'],nl:['Rechtbank','Een onafhankelijke instantie die geschillen behandelt en rechterlijke uitspraken doet.'],tr:['Mahkeme','Uyuşmazlıkları inceleyen ve yargı kararı veren bağımsız kurum.'],en:['Court','An independent body that hears disputes and issues judicial decisions.']},
{ar:['العقد','اتفاق ينشئ حقوقاً والتزامات بين طرفين أو أكثر.'],nl:['Overeenkomst','Een afspraak die rechten en verplichtingen tussen partijen vastlegt.'],tr:['Sözleşme','Taraflar arasında hak ve yükümlülükler oluşturan anlaşma.'],en:['Contract','An agreement that creates rights and duties between parties.']},
{ar:['المسؤولية القانونية','واجب تحمّل آثار فعل أو امتناع وفق القانون.'],nl:['Aansprakelijkheid','De juridische verplichting om gevolgen van handelen of nalaten te dragen.'],tr:['Hukuki sorumluluk','Bir eylem veya ihmalin sonuçlarını hukuka göre üstlenme yükümlülüğü.'],en:['Liability','The legal duty to bear the consequences of an act or omission.']},
{ar:['المهلة القانونية','الفترة المحددة قانوناً لاتخاذ إجراء أو تقديم طلب.'],nl:['Wettelijke termijn','De wettelijk bepaalde periode om een stap te zetten of aanvraag in te dienen.'],tr:['Yasal süre','Bir işlem yapmak veya başvuru sunmak için kanunda belirlenen süre.'],en:['Legal time limit','The period set by law to take a step or submit an application.']},
{ar:['البيانات الشخصية','معلومات تتعلق بشخص معروف أو يمكن التعرف عليه.'],nl:['Persoonsgegevens','Informatie over een geïdentificeerde of identificeerbare persoon.'],tr:['Kişisel veriler','Kimliği belirli veya belirlenebilir bir kişi hakkındaki bilgiler.'],en:['Personal data','Information relating to an identified or identifiable person.']}
];
window.aqGlossaryTerms=G;
const t=k=>(X[currentLang]||X.ar)[k]||(X.en[k]||k);
const newsletterCopy={
 ar:['اشترك في النشرة','بالضغط على «اشترك في النشرة» أوافق على حفظ بريدي لتلقي تحديثات المقالات والتغييرات القانونية ذات الصلة. لا ترسل المعاينة رسائل فعلية.','النشرة غير مفعّلة للإرسال حالياً.'],
 nl:['Abonneer op de nieuwsbrief','Door op ‘Abonneer op de nieuwsbrief’ te klikken geef ik toestemming om mijn e-mailadres op te slaan voor artikel- en juridische updates. Deze preview verstuurt geen e-mails.','Verzending is momenteel niet geactiveerd.'],
 tr:['Bültene abone ol','Bültene abone ol düğmesine basarak e-posta adresimin makale ve hukuk güncellemeleri için saklanmasına izin veriyorum. Önizleme e-posta göndermez.','Gönderim şu anda etkin değil.'],
 en:['Subscribe to newsletter','By selecting Subscribe to newsletter, I consent to storing my email for article and relevant legal updates. This preview sends no emails.','Email delivery is currently inactive.']
};
const newsForm=document.getElementById('aqNewsletterForm');
if(newsForm){
 const consent=document.getElementById('aqNewsConsent');
 if(consent){const note=document.createElement('p');note.id='aqNewsConsentNote';note.className='aq-newsletter-note';consent.closest('label').replaceWith(note)}
 const button=newsForm.querySelector('button[type=submit]');if(button){button.removeAttribute('data-aq-x');button.id='aqNewsSubscribe'}
}
function updateNewsletterCopy(){
 const copy=newsletterCopy[currentLang]||newsletterCopy.ar;
 const button=document.getElementById('aqNewsSubscribe'),note=document.getElementById('aqNewsConsentNote');
 if(button)button.textContent=copy[0];if(note)note.textContent=copy[1]+' '+copy[2];
}
function applyX(){updateNewsletterCopy();const navSearch=document.getElementById('aqNavSearch');if(navSearch)navSearch.textContent=({ar:'بحث',nl:'Zoeken',tr:'Ara',en:'Search'})[currentLang];const search=document.querySelector('.aq-sidebar-search');if(search)search.textContent=({ar:'البحث في المقالات',nl:'Artikelen zoeken',tr:'Makalelerde ara',en:'Search articles'})[currentLang];document.querySelectorAll('[data-aq-x]').forEach(n=>{const k=n.dataset.aqX;if(t(k))n.textContent=t(k)});document.querySelectorAll('[data-aq-placeholder]').forEach(n=>n.placeholder=t(n.dataset.aqPlaceholder));document.documentElement.dir=currentLang==='ar'?'rtl':'ltr';document.documentElement.lang=currentLang}

const main=document.getElementById('main');
if(!main)return;
const vol=document.getElementById('volunteerWorkspace');
if(vol&&!window.AQ_PREVIEW_STORE){const panel=document.createElement('section');panel.className='aq-feature-card';panel.id='aqVolunteerProfile';panel.innerHTML='<h3 data-aq-x="volProfile"></h3><form class="aq-feature-form" id="aqVolunteerProfileForm"><label for="aqVolunteerName" data-aq-x="displayName"></label><input id="aqVolunteerName" maxlength="100"/><label for="aqVolunteerBio" data-aq-x="bio"></label><textarea id="aqVolunteerBio" maxlength="1000"></textarea><label for="aqVolunteerLang" data-aq-x="preferredLanguage"></label><select id="aqVolunteerLang"><option value="ar">العربية</option><option value="nl">Nederlands</option><option value="tr">Türkçe</option><option value="en">English</option></select><label for="aqVolunteerAvatar" data-aq-x="avatar"></label><input id="aqVolunteerAvatar" type="file" accept="image/png,image/jpeg,image/webp"/><img id="aqVolunteerAvatarPreview" alt="" hidden style="max-width:120px;border-radius:50%"/><button class="aq-feature-btn" type="submit" data-aq-x="save"></button><p class="aq-feature-status" id="aqVolunteerProfileStatus" aria-live="polite"></p></form>';vol.insertAdjacentElement('afterbegin',panel)}
const glossaryInput=document.getElementById('aqGlossarySearch'),glossaryList=document.getElementById('aqGlossaryList');
function drawGlossary(){const q=(glossaryInput.value||'').trim().toLocaleLowerCase();glossaryList.replaceChildren();const lang=currentLang;G.filter(x=>!q||x[lang][0].toLocaleLowerCase().includes(q)||Object.values(x).some(y=>y[0].toLocaleLowerCase().includes(q))).forEach(x=>{const card=document.createElement('article');card.className='aq-feature-item';const h=document.createElement('h3');h.textContent=x[lang][0];card.append(h);const p=document.createElement('p');p.textContent=x[lang][1];card.append(p);const other=document.createElement('p');other.className='aq-feature-meta';other.textContent=Object.keys(x).filter(k=>k!==lang).map(k=>x[k][0]).join(' · ');card.append(other);const review=document.createElement('p');review.className='aq-feature-meta';review.textContent=({ar:'شرح تعليمي بانتظار المراجعة القانونية',nl:'Educatieve uitleg, juridische controle vereist',tr:'Eğitsel açıklama, hukuki inceleme bekliyor',en:'Educational explanation, pending legal review'})[lang];card.append(review);glossaryList.append(card)});if(!glossaryList.children.length){const p=document.createElement('p');p.textContent=({ar:'لا توجد نتائج مطابقة.',nl:'Geen resultaten.',tr:'Sonuç bulunamadı.',en:'No matching terms.'})[lang];glossaryList.append(p)}}
glossaryInput.addEventListener('input',drawGlossary);
const previewStore=window.AQ_PREVIEW_STORE||null;
const featureConfig=window.AQ_FEATURE_BACKEND||((location.hostname==='aq-law.nl'||location.hostname==='www.aq-law.nl')?{url:SUPABASE_URL,key:SUPABASE_PUBLISHABLE_KEY}:null);
const featureDb=previewStore||(featureConfig&&window.supabase?window.supabase.createClient(featureConfig.url,featureConfig.key,{auth:{storageKey:'aq-reader-auth',persistSession:true,autoRefreshToken:true}}):null);
const readerDb=featureDb;
let readerSession=null,bookmarks=new Set();
function status(id,msg,error=false){const n=document.getElementById(id);if(n){n.textContent=msg||'';n.classList.toggle('error',!!error)}}
function langName(l){return ({ar:'العربية',nl:'Nederlands',tr:'Türkçe',en:'English'})[l]||l}
function articleCards(root,rows){root.replaceChildren();if(!rows.length){const p=document.createElement('p');p.textContent=t(root.id==='aqSavedList'?'emptySaved':'emptyHistory');root.append(p);return} rows.forEach(row=>{const c=document.createElement('article');c.className='aq-feature-item';const h=document.createElement('h3');h.textContent=row.title||('Article '+row.article_id);c.append(h);const meta=document.createElement('p');meta.className='aq-feature-meta';meta.textContent=row.last_read_at?new Date(row.last_read_at).toLocaleDateString(currentLang):'';c.append(meta);const a=document.createElement('a');a.href='#articles?article='+encodeURIComponent(row.article_id);a.dataset.page='articles';a.textContent=t('articles');c.append(a);root.append(c)})}
async function loadReaderData(){if(!readerSession||!featureDb)return;const uid=readerSession.user.id;const [profile,bm,hist,rev]=await Promise.all([readerDb.from('reader_profiles').select('display_name,preferred_language').eq('user_id',uid).maybeSingle(),readerDb.from('reader_bookmarks').select('article_id,created_at').eq('user_id',uid).order('created_at',{ascending:false}),readerDb.from('reader_reading_history').select('article_id,last_read_at').eq('user_id',uid).order('last_read_at',{ascending:false}).limit(30),readerDb.from('article_reviews').select('id,article_id,body,status,created_at').eq('user_id',uid).order('created_at',{ascending:false})]);if(profile.data){document.getElementById('aqReaderName').value=profile.data.display_name||'';document.getElementById('aqReaderLang').value=profile.data.preferred_language||currentLang} bookmarks=new Set((bm.data||[]).map(x=>String(x.article_id)));articleCardsFromIds('aqSavedList',(bm.data||[]).map(x=>({article_id:x.article_id})));articleCardsFromIds('aqHistoryList',hist.data||[]);await loadPublicReviews();if(isAdmin)loadReviewQueue();decorateArticles()}
async function articleCardsFromIds(rootId,rows){const root=document.getElementById(rootId);root.replaceChildren();if(!rows.length){const p=document.createElement('p');p.textContent=t(rootId==='aqSavedList'?'emptySaved':'emptyHistory');root.append(p);return}const ids=[...new Set(rows.map(x=>Number(x.article_id)))];if(!featureDb)return;const {data}=await featureDb.from('article_translations').select('article_id,language,title').in('article_id',ids).eq('status','published');const preferred=(document.getElementById('aqReaderLang')?.value||currentLang);const order=new Map(rows.map((r,i)=>[Number(r.article_id),{...r,i}]));const best=new Map();(data||[]).forEach(a=>{const prev=best.get(a.article_id);if(!prev||a.language===preferred)best.set(a.article_id,a)});const out=[...best.values()].sort((a,b)=>(order.get(a.article_id)?.i||0)-(order.get(b.article_id)?.i||0));articleCards(root,out.map(a=>({...a,...order.get(a.article_id)})))}
function setReaderView(session){readerSession=session;document.getElementById('aqReaderAuth').hidden=!!session;document.getElementById('aqReaderProfile').hidden=!session;if(session){document.getElementById('aqReaderSignedIn').textContent=session.user.email||'';loadReaderData()}else{bookmarks.clear();document.getElementById('aqSavedList').replaceChildren();document.getElementById('aqHistoryList').replaceChildren()}decorateArticles()}
if(readerDb)readerDb.auth.getSession().then(({data})=>setReaderView(data.session));
async function authAction(which){const form=document.getElementById('aqReaderAuthForm');if(!form.reportValidity())return;if(!readerDb){status('aqReaderAuthStatus',t('backendNotConfigured'),true);return}const email=document.getElementById('aqReaderEmail').value.trim(),password=document.getElementById('aqReaderPassword').value;status('aqReaderAuthStatus','');let r;if(which==='login')r=await readerDb.auth.signInWithPassword({email,password});else r=await readerDb.auth.signUp({email,password,options:{data:{account_type:'reader'}}});if(r.error){status('aqReaderAuthStatus',r.error.message,true);return}if(which==='signup'&&!r.data.session){status('aqReaderAuthStatus','Check your email to confirm the reader account.');return}setReaderView(r.data.session)}
document.getElementById('aqReaderLogin').addEventListener('click',()=>authAction('login'));
document.getElementById('aqReaderSignup').addEventListener('click',()=>authAction('signup'));
document.getElementById('aqReaderLogout').addEventListener('click',async()=>{await readerDb.auth.signOut();setReaderView(null)});
document.getElementById('aqReaderProfileForm').addEventListener('submit',async e=>{e.preventDefault();if(!readerSession)return;const value={user_id:readerSession.user.id,display_name:document.getElementById('aqReaderName').value.trim().slice(0,80)||null,preferred_language:document.getElementById('aqReaderLang').value};const {error}=await readerDb.from('reader_profiles').upsert(value);if(error)status('aqReaderProfileStatus',error.message,true);else{status('aqReaderProfileStatus',t('profileSaved'));await loadReaderData()}});
document.getElementById('aqReaderPasswordForm').addEventListener('submit',async e=>{e.preventDefault();const password=document.getElementById('aqReaderNewPassword').value;if(password.length<12){status('aqReaderPasswordStatus',t('reviewError'),true);return}const {error}=await readerDb.auth.updateUser({password});status('aqReaderPasswordStatus',error?error.message:t('profileSaved'),!!error);e.target.reset()});
function decorateArticles(){document.querySelectorAll('#allArticles .article-item[data-article-id]').forEach(card=>{if(card.querySelector('.aq-bookmark-btn'))return;const id=card.dataset.articleId;const b=document.createElement('button');b.type='button';b.className='aq-feature-btn secondary aq-bookmark-btn';b.dataset.bookmarkId=id;b.textContent=t(bookmarks.has(id)?'removeBookmark':'saveArticle');card.append(b)});watchCards()}
document.addEventListener('click',async e=>{const b=e.target.closest('.aq-bookmark-btn');if(!b)return;e.preventDefault();e.stopPropagation();if(!readerSession){status('aqReaderAuthStatus',t('signInFirst'),true);showPage('reader-account');return}const id=Number(b.dataset.bookmarkId);if(bookmarks.has(String(id))){const {error}=await readerDb.from('reader_bookmarks').delete().eq('article_id',id);if(!error)bookmarks.delete(String(id))}else{const {error}=await readerDb.from('reader_bookmarks').insert({article_id:id});if(!error)bookmarks.add(String(id))}b.textContent=t(bookmarks.has(String(id))?'removeBookmark':'saveArticle');loadReaderData()});
const observer=new MutationObserver(()=>{decorateArticles();watchCards()});const archive=document.getElementById('allArticles');if(archive)observer.observe(archive,{childList:true,subtree:true});
const seen=new WeakSet();function watchCards(){if(!readerSession||!('IntersectionObserver'in window))return;document.querySelectorAll('#allArticles .article-item[data-article-id]').forEach(card=>{if(seen.has(card))return;seen.add(card);const io=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(entry.isIntersecting&&!card.dataset.readRecorded){clearTimeout(card._readTimer);card._readTimer=setTimeout(()=>{if(readerSession){card.dataset.readRecorded='1';readerDb.from('reader_reading_history').upsert({user_id:readerSession.user.id,article_id:Number(card.dataset.articleId),last_read_at:new Date().toISOString()}).then(()=>loadReaderData())}},1800)}else clearTimeout(card._readTimer)})},{threshold:.45});io.observe(card)})}
async function populateArticleSelect(){if(!featureDb)return;const sels=[document.getElementById('aqReviewArticle'),document.getElementById('aqPublicReviewArticle')].filter(Boolean);if(!sels.length)return;const {data}=await featureDb.from('article_translations').select('article_id,language,title').eq('status','published').order('title');sels.forEach(sel=>{sel.replaceChildren();const opt=document.createElement('option');opt.value='';opt.textContent='—';sel.append(opt)});const best=new Map();(data||[]).forEach(a=>{if(a.language===currentLang||!best.has(a.article_id))best.set(a.article_id,a)});best.forEach(a=>sels.forEach(sel=>{const o=document.createElement('option');o.value=a.article_id;o.textContent=a.title;sel.append(o)}));const publicSelect=document.getElementById('aqPublicReviewArticle');if(publicSelect&&best.size)publicSelect.selectedIndex=1}
async function loadPublicReviews(){const id=Number(document.getElementById('aqPublicReviewArticle')?.value||document.getElementById('aqReviewArticle')?.value);const root=document.getElementById('aqReviewList');if(!root)return;root.replaceChildren();if(!id||!featureDb)return;const {data,error}=await featureDb.from('article_reviews').select('display_name_at_post,body,created_at').eq('article_id',id).eq('status','approved').order('created_at',{ascending:false}).limit(30);if(error)return; if(!data?.length){const p=document.createElement('p');p.textContent=t('noReviews');root.append(p);return}data.forEach(r=>{const c=document.createElement('article');c.className='aq-feature-item';const p=document.createElement('p');p.textContent=r.body;c.append(p);const m=document.createElement('p');m.className='aq-feature-meta';m.innerHTML='<span class="aq-review-source"></span> · <time></time>';m.querySelector('.aq-review-source').textContent=t('reviewSource');m.querySelector('time').dateTime=r.created_at;m.querySelector('time').textContent=t('publishedOn')+' '+new Date(r.created_at).toLocaleDateString(currentLang);c.append(m);root.append(c)})}
document.getElementById('aqReviewArticle').addEventListener('change',loadPublicReviews);document.getElementById('aqPublicReviewArticle').addEventListener('change',loadPublicReviews);populateArticleSelect().then(loadPublicReviews);
document.getElementById('aqReviewForm').addEventListener('submit',async e=>{e.preventDefault();if(!readerSession){status('aqReviewStatus',t('onlyReaders'),true);return}const body=document.getElementById('aqReviewBody').value.trim();if(body.length<5||body.length>500){status('aqReviewStatus',t('reviewError'),true);return}const {error}=await readerDb.from('article_reviews').insert({user_id:readerSession.user.id,article_id:Number(document.getElementById('aqReviewArticle').value),body});if(error)status('aqReviewStatus',error.message,true);else{status('aqReviewStatus',t('reviewPending'));e.target.reset();loadPublicReviews()}});
async function loadReviewQueue(){if(!isAdmin||!featureDb)return;const root=document.getElementById('aqReviewQueue');if(!root)return;const {data,error}=await featureDb.from('article_reviews').select('id,article_id,body,created_at').eq('status','pending').order('created_at');root.replaceChildren();if(error)return;(data||[]).forEach(r=>{const c=document.createElement('article');c.className='aq-feature-item';const p=document.createElement('p');p.textContent=r.body;c.append(p);const m=document.createElement('p');m.className='aq-feature-meta';m.textContent='Article '+r.article_id+' · '+new Date(r.created_at).toLocaleDateString(currentLang);c.append(m);for(const [state,label] of [['approved',t('approve')],['rejected',t('reject')]]){const b=document.createElement('button');b.type='button';b.className='aq-feature-btn secondary';b.textContent=label;b.addEventListener('click',async()=>{await featureDb.from('article_reviews').update({status:state,moderated_at:new Date().toISOString()}).eq('id',r.id);loadReviewQueue()});c.append(b)}root.append(c)})}
const admin=document.getElementById('page-admin');if(admin){const q=document.createElement('section');q.className='panel';q.innerHTML='<h2 data-aq-x="pendingReviews"></h2><div class="aq-feature-list" id="aqReviewQueue"></div>';admin.append(q)}
document.getElementById('aqNewsletterForm').addEventListener('submit',async e=>{e.preventDefault();if(!featureDb){status('aqNewsStatus',t('backendNotConfigured'),true);return}try{const payload={action:'subscribe',email:document.getElementById('aqNewsEmail').value.trim(),consent:true};
let d;if(previewStore)d=await previewStore.newsletter(payload);else{const r=await fetch(featureConfig.url+'/functions/v1/newsletter-consent',{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify(payload)});d=await r.json();if(!r.ok)throw Error(d.error||t('reviewError'));}if(d.alreadySubscribed){status('aqNewsStatus',({ar:'هذا البريد مشترك بالفعل.',nl:'Dit e-mailadres is al aangemeld.',tr:'Bu e-posta zaten abone.',en:'This email is already subscribed.'})[currentLang]);return}document.getElementById('aqNewsToken').value=d.manageToken;document.getElementById('aqNewsTokenRow').hidden=false;document.getElementById('aqUnsubEmail').value=document.getElementById('aqNewsEmail').value;status('aqNewsStatus',t('newsletterOk'))}catch(err){status('aqNewsStatus',err.message||t('reviewError'),true)}});
document.getElementById('aqUnsubscribeForm').addEventListener('submit',async e=>{e.preventDefault();try{if(!featureDb){status('aqUnsubStatus',t('backendNotConfigured'),true);return}const payload={action:'unsubscribe',email:document.getElementById('aqUnsubEmail').value.trim(),manageToken:document.getElementById('aqUnsubToken').value};
if(previewStore)await previewStore.newsletter(payload);else{const r=await fetch(featureConfig.url+'/functions/v1/newsletter-consent',{method:'POST',headers:{'Content-Type':'application/json','apikey':SUPABASE_PUBLISHABLE_KEY},body:JSON.stringify(payload)});const d=await r.json();if(!r.ok)throw Error(d.error||t('reviewError'));}status('aqUnsubStatus',t('unsubOk'))}catch(err){status('aqUnsubStatus',err.message||t('reviewError'),true)}});
const profile=document.getElementById('aqVolunteerProfileForm');
async function volunteerToken(){if(!featureDb)return null;const {data,error}=await volunteerDb.auth.getSession();if(error||!data.session||!volunteerExpiresAt||Date.now()>=volunteerExpiresAt)return null;return data.session}
async function loadVolunteerProfile(){if(!featureDb){status('aqVolunteerProfileStatus',t('backendNotConfigured'),true);return}const session=await volunteerToken();if(!session)return;try{const p=await volunteerRequest('get_profile',{},session.access_token);document.getElementById('aqVolunteerName').value=p.profile.display_name||'';document.getElementById('aqVolunteerBio').value=p.profile.bio||'';document.getElementById('aqVolunteerLang').value=p.profile.preferred_language||currentLang;if(p.profile.avatar_path){const {data}=await volunteerDb.storage.from('aq-volunteer-avatars').createSignedUrl(p.profile.avatar_path,900);if(data?.signedUrl){const img=document.getElementById('aqVolunteerAvatarPreview');img.src=data.signedUrl;img.hidden=false}}}catch{}}
if(profile){document.querySelectorAll('[data-aq-x]').forEach(()=>{});profile.addEventListener('submit',async e=>{e.preventDefault();if(!featureDb){status('aqVolunteerProfileStatus',t('backendNotConfigured'),true);return}const session=await volunteerToken();if(!session)return;const file=document.getElementById('aqVolunteerAvatar').files[0];let avatarPath=undefined;if(file){if(file.size>2*1024*1024||!['image/png','image/jpeg','image/webp'].includes(file.type)){status('aqVolunteerProfileStatus',t('reviewError'),true);return}const ext=file.type==='image/png'?'png':file.type==='image/webp'?'webp':'jpg';avatarPath=session.user.id+'/avatar.'+ext;const {error}=await volunteerDb.storage.from('aq-volunteer-avatars').upload(avatarPath,file,{upsert:true,contentType:file.type});if(error){status('aqVolunteerProfileStatus',error.message,true);return}}const payload={displayName:document.getElementById('aqVolunteerName').value.trim(),bio:document.getElementById('aqVolunteerBio').value.trim(),preferredLanguage:document.getElementById('aqVolunteerLang').value};if(avatarPath)payload.avatarPath=avatarPath;try{await volunteerRequest('update_profile',payload,session.access_token);status('aqVolunteerProfileStatus',t('profileSaved'));if(avatarPath){const {data}=await volunteerDb.storage.from('aq-volunteer-avatars').createSignedUrl(avatarPath,900);if(data?.signedUrl){const img=document.getElementById('aqVolunteerAvatarPreview');img.src=data.signedUrl;img.hidden=false}}}catch(err){status('aqVolunteerProfileStatus',err.message||t('reviewError'),true)}});const vp=document.getElementById('volunteerWorkspace');if(vp)new MutationObserver(()=>{if(!vp.classList.contains('hidden'))loadVolunteerProfile()}).observe(vp,{attributes:true,attributeFilter:['class']})}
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
const adminWorkspace=document.getElementById('adminWorkspace');
if(adminWorkspace)new MutationObserver(()=>{if(isAdmin&&!adminWorkspace.classList.contains('hidden')&&featureDb)conditionsEditor(adminWorkspace)}).observe(adminWorkspace,{attributes:true,attributeFilter:['class']});
if(isAdmin&&featureDb)conditionsEditor(adminWorkspace);
loadConditions();
window.aqApplyExtraTranslations=()=>{applyX();drawGlossary();loadConditions();populateArticleSelect().then(loadPublicReviews)};
applyX();drawGlossary();

if(previewStore){
 const words={
 ar:['معاينة تجريبية معزولة','استخدم بيانات وهمية فقط. الحسابات محفوظة في هذا المتصفح وحده، ولا تُرسل رسائل.','مقال تجريبي','قراءة المثال','حفظ المثال','إدارة تجريبية','تطوع تجريبي','بدء جلسة متطوع تجريبية','حفظ ملف المتطوع','الاسم','نبذة','الصورة','اللغة','تم الحفظ محلياً.','بدء مراجعة تجريبية','إنهاء الجلسة'],
 nl:['Geïsoleerde testpreview','Gebruik alleen fictieve gegevens. Accounts blijven in deze browser. Er worden geen e-mails verstuurd.','Voorbeeldartikel','Voorbeeld lezen','Voorbeeld opslaan','Testbeheer','Vrijwilligersvoorbeeld','Start testsessie vrijwilliger','Vrijwilligersprofiel opslaan','Naam','Over mij','Foto','Taal','Lokaal opgeslagen.','Start testmoderatie','Sessie beëindigen'],
 tr:['Yalıtılmış test önizlemesi','Yalnızca test verisi kullanın. Hesaplar bu tarayıcıda kalır. E-posta gönderilmez.','Örnek yazı','Örneği oku','Örneği kaydet','Test yönetimi','Gönüllü örneği','Test gönüllü oturumu başlat','Gönüllü profilini kaydet','Ad','Hakkımda','Fotoğraf','Dil','Yerel olarak kaydedildi.','Test incelemesini başlat','Oturumu kapat'],
 en:['Isolated test preview','Use synthetic data only. Accounts stay in this browser. No emails are sent.','Sample article','Read sample','Save sample','Test moderation','Volunteer example','Start test volunteer session','Save volunteer profile','Name','About','Photo','Language','Saved locally.','Start test moderation','End session']};
 const w=()=>words[currentLang]||words.ar;
 const banner=document.createElement('p');banner.className='aq-preview-notice';banner.dataset.previewNotice='';document.querySelector('footer')?.prepend(banner);
 const formNotices=[];
 for(const id of ['page-reader-account','page-newsletter']){
  const card=document.querySelector('#'+id+' .aq-feature-card');if(!card)continue;
  const notice=document.createElement('p');notice.className='aq-preview-form-notice';card.prepend(notice);formNotices.push(notice);
 }
 const box=document.createElement('section');box.className='aq-feature-card aq-preview-tools';box.id='aqPreviewTools';
 const authPanel=document.getElementById('aqReaderAuth');
 const profilePanel=document.getElementById('aqReaderProfile');
 const publicReviews=document.getElementById('aqPublicReviewsTitle').closest('section');
 authPanel.after(box);profilePanel.after(publicReviews);
 document.querySelectorAll('#aqReviewList').forEach((el,i)=>{if(i>0)el.remove()});
 function button(label,fn){const b=document.createElement('button');b.type='button';b.className='aq-feature-btn secondary';b.textContent=label;b.onclick=fn;return b}
 const volunteer=document.createElement('section');volunteer.id='aqPreviewVolunteer';volunteer.className='aq-feature-card aq-preview-tools';
 document.getElementById('page-volunteer-login').prepend(volunteer);
 document.body.classList.add('aq-synthetic-preview');
 const moderation=document.createElement('section');moderation.id='aqPreviewModeration';moderation.className='aq-feature-card aq-preview-tools';box.after(moderation);
 const demoConditions=document.createElement('section');demoConditions.className='aq-feature-card aq-preview-tools';demoConditions.hidden=true;moderation.after(demoConditions);
 function refresh(){
  banner.textContent=w()[0]+' · '+w()[1];formNotices.forEach(n=>n.textContent=w()[1]);box.replaceChildren();volunteer.replaceChildren();
  const heading=document.createElement('h2');heading.textContent=w()[2];box.append(heading);
  const passage=document.createElement('p');passage.hidden=true;passage.textContent=({ar:'هذا نص اصطناعي لاختبار سجل القراءة وحفظ المقالات.',nl:'Dit is fictieve tekst om leesgeschiedenis en opgeslagen artikelen te testen.',tr:'Bu, okuma geçmişini ve kaydetmeyi test eden yapay bir metindir.',en:'This synthetic text tests reading history and bookmarks.'})[currentLang];box.append(passage);
  box.append(button(w()[3],async()=>{passage.hidden=false;if(readerSession)await readerDb.from('reader_reading_history').upsert({user_id:readerSession.user.id,article_id:-101,last_read_at:new Date().toISOString()});await loadReaderData()}));
  box.append(button(w()[4],async()=>{if(!readerSession){status('aqReaderAuthStatus',t('signInFirst'),true);return}const result=await readerDb.from('reader_bookmarks').insert({article_id:-101});status('aqReaderAuthStatus',result.error?result.error.message:t('profileSaved'),!!result.error);await loadReaderData()}));
  box.append(button(w()[14],async()=>{await previewStore.demoRole('admin');moderation.hidden=false;demoConditions.hidden=false;await renderModeration()}));
  const h=document.createElement('h2');h.textContent=w()[6];volunteer.append(h,button(w()[7],async()=>{await previewStore.demoRole('volunteer');await renderVolunteer()}));
 }
 async function renderModeration(){
  moderation.replaceChildren();const h=document.createElement('h2');h.textContent=w()[5];moderation.append(h);
  const {data}=await previewStore.from('article_reviews').select().eq('status','pending');
  for(const r of data||[]){const p=document.createElement('p');p.textContent=r.body;moderation.append(p);for(const [state,key] of [['approved','approve'],['rejected','reject']])moderation.append(button(t(key),async()=>{await previewStore.from('article_reviews').update({status:state}).eq('id',r.id);await renderModeration();await loadPublicReviews()}))}
  conditionsEditor(demoConditions);moderation.append(button(w()[15],async()=>{await previewStore.auth.signOut();setReaderView(null);moderation.hidden=true;demoConditions.hidden=true}));
 }
 async function renderVolunteer(){
  const data=await previewStore.stateWork(s=>s.volProfile||{});const form=document.createElement('form');form.className='aq-feature-form';
  for(const [key,label,type] of [['name',w()[9],'text'],['bio',w()[10],'text'],['photo',w()[11],'file'],['lang',w()[12],'select']]){
   const l=document.createElement('label');l.textContent=label;const el=document.createElement(type==='select'?'select':'input');el.name=key;el.id='aqDemoVol'+key;l.htmlFor=el.id;if(type!=='select')el.type=type;else for(const code of ['ar','nl','tr','en']){const o=document.createElement('option');o.value=code;o.textContent=langName(code);el.append(o)}
   if(type==='file')el.accept='image/png,image/jpeg,image/webp';else el.value=data[key]||'';form.append(l,el)
  }
  if(data.photo){const img=document.createElement('img');img.src=data.photo;img.alt=w()[11];img.width=90;form.append(img)}
  const save=document.createElement('button');save.type='submit';save.className='aq-feature-btn';save.textContent=w()[8];const msg=document.createElement('p');msg.setAttribute('role','status');form.append(save,msg);
  form.onsubmit=async e=>{e.preventDefault();if(await previewStore.getRole()!=='volunteer')return;const f=form.elements.photo.files[0];if(f&&(f.size>2097152||!['image/png','image/jpeg','image/webp'].includes(f.type))){msg.textContent=t('reviewError');return}let photo=data.photo;if(f)photo=await new Promise(r=>{const reader=new FileReader();reader.onload=()=>r(reader.result);reader.readAsDataURL(f)});await previewStore.stateWork(s=>{s.volProfile={name:form.elements.name.value,bio:form.elements.bio.value,lang:form.elements.lang.value,photo}});msg.textContent=w()[13]};
  const passwordForm=document.createElement('form');passwordForm.className='aq-feature-form';
  const pl=document.createElement('label');pl.textContent=t('newPassword');pl.htmlFor='aqDemoVolPassword';
  const pw=document.createElement('input');pw.id='aqDemoVolPassword';pw.type='password';pw.minLength=12;pw.required=true;pw.autocomplete='new-password';
  const change=document.createElement('button');change.type='submit';change.className='aq-feature-btn secondary';change.textContent=t('changePassword');
  const ps=document.createElement('p');ps.setAttribute('role','status');passwordForm.append(pl,pw,change,ps);
  passwordForm.onsubmit=async e=>{e.preventDefault();const result=await previewStore.auth.updateUser({password:pw.value});ps.textContent=result.error?result.error.message:t('profileSaved');passwordForm.reset()};
  volunteer.append(form,passwordForm,button(w()[15],async()=>{await previewStore.auth.signOut();setReaderView(null);refresh()}))
 }
 moderation.hidden=true;refresh();
 document.addEventListener('submit',e=>{if(['adminLoginForm','volunteerLoginForm','volunteerClaimForm','volunteerPasswordChangeForm'].includes(e.target.id)){e.preventDefault();e.stopImmediatePropagation()}},true);
 const original=window.aqApplyExtraTranslations;window.aqApplyExtraTranslations=()=>{original();refresh()};
}

if(admin){new MutationObserver(()=>{if(isAdmin)loadReviewQueue()}).observe(document.getElementById('adminWorkspace'),{attributes:true,attributeFilter:['class']});if(isAdmin)loadReviewQueue()}
})();