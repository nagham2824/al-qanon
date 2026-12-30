/* Direct Web Push consent. No email or account is required. */
(()=>{
'use strict';
const copy={
 ar:['التنبيهات القانونية','فعّل التنبيهات ليصلك إشعار عند نشر مقالات وتحديثات قانونية جديدة.','تفعيل التنبيهات','التنبيهات مفعّلة','إيقاف التنبيهات','لم يتم تفعيل التنبيهات. يمكنك مراجعة إعدادات الإشعارات في متصفحك.','متصفحك لا يدعم تنبيهات الموقع حالياً.','خدمة التنبيهات غير مهيأة حالياً. لم يتم تفعيلها.','تعذر إكمال العملية. حاولي مجدداً.','تحتاج التنبيهات إلى متصفح يدعم إشعارات المواقع واتصال آمن. على أجهزة آيفون، قد تحتاج إلى إضافة الموقع إلى الشاشة الرئيسية.','عنوان التنبيه','رابط المقال داخل المنصة','معاينة التنبيه','الإرسال العام غير مفعّل في المعاينة.','اختبار التنبيهات','تم إرسال التنبيه التجريبي.','اختبار تنبيهات AQ'],
 nl:['Juridische meldingen','Ontvang een melding bij nieuwe artikelen en juridische updates.','Meldingen activeren','Meldingen actief','Meldingen uitschakelen','Meldingen zijn niet geactiveerd. Controleer uw browserinstellingen.','Uw browser ondersteunt deze meldingen momenteel niet.','De meldingsdienst is nog niet ingesteld.','De bewerking is mislukt. Probeer het opnieuw.','Een veilige verbinding en een browser die websitemeldingen ondersteunt zijn vereist. Op iPhone kan toevoegen aan het beginscherm nodig zijn.','Titel van melding','Interne artikellink','Melding vooraf bekijken','Verzending is uitgeschakeld in de preview.','Testmelding sturen','Testmelding verzonden naar dit apparaat.','AQ-melding testen'],
 en:['Legal alerts','Enable alerts for new articles and legal updates.','Enable alerts','Alerts enabled','Disable alerts','Alerts were not enabled. Check your browser notification settings.','Your browser does not currently support site alerts.','The alert service is not configured. Alerts are not enabled.','The operation could not be completed. Try again.','Requires a secure connection and a browser that supports website alerts. On iPhone, adding the site to the Home Screen may be required.','Alert title','Internal article link','Preview alert','Sending is disabled in this preview.','Send test alert','Test alert sent to this device.','AQ alert test'],
 tr:['Hukuki bildirimler','Yeni makaleler ve hukuki güncellemeler için bildirimleri açın.','Bildirimleri aç','Bildirimler açık','Bildirimleri kapat','Bildirimler açılmadı. Tarayıcı ayarlarınızı kontrol edin.','Tarayıcınız şu anda site bildirimlerini desteklemiyor.','Bildirim hizmeti yapılandırılmadı.','İşlem tamamlanamadı. Tekrar deneyin.','Güvenli bağlantı ve site bildirimlerini destekleyen bir tarayıcı gerekir. iPhone’da siteyi ana ekrana eklemek gerekebilir.','Bildirim başlığı','Site içi makale bağlantısı','Bildirimi önizle','Önizlemede gönderim kapalıdır.','Test bildirimi gönder','Test bildirimi bu cihaza gönderildi.','AQ bildirim testi']
};
const requirementsCopy={ar:'متطلبات التنبيهات',nl:'Voorwaarden voor meldingen',en:'Alert requirements',tr:'Bildirim gereksinimleri'};
const pushFailureCopy={ar:'تعذّر على المتصفح تسجيل خدمة الإشعارات. افتحي الموقع في Chrome مباشرةً، وتحققي من السماح بالإشعارات ثم حاولي مجددًا.',nl:'De browser kon de pushdienst niet registreren. Open de site rechtstreeks in Chrome, controleer de meldingsmachtiging en probeer het opnieuw.',en:'Your browser could not register the push service. Open the site directly in Chrome, check notification permission, and try again.',tr:'Tarayıcı anlık bildirim hizmetini kaydedemedi. Siteyi doğrudan Chrome’da açın, bildirim iznini kontrol edin ve tekrar deneyin.'};
const lang=()=>document.getElementById('langSelect')?.value||document.documentElement.lang||'ar';
const t=()=>copy[lang()]||copy.ar;
const bell='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 20a2 2 0 0 0 4 0"/></svg>';
const key='aq-web-push-unsubscribe';
const apiBase='https://api.aq-law.nl';
const isolatedPreview=!['aq-law.nl','www.aq-law.nl'].includes(location.hostname);
const api=async(body,token)=>{
 if(isolatedPreview) throw Error('Notifications disabled outside production');
 const r=await fetch(apiBase+'/api/push',{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});
 const d=await r.json();if(!r.ok)throw Error(d.error||'Push request failed');return d;
};
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'=')),c=>c.charCodeAt(0));
let registration=null,subscription=null,enabled=false,busy=false,configuration={enabled:false,publicKey:null};
const supported=()=>isSecureContext&&'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
async function sync(){
 if(!supported())return;
 registration=await navigator.serviceWorker.getRegistration('/');
 subscription=await registration?.pushManager.getSubscription()||null;
 // A browser subscription alone is insufficient without the server-issued removal token.
 enabled=!!subscription&&!!localStorage.getItem(key);draw();
}
const cards=[];
function draw(){
 document.querySelectorAll('a[href="#newsletter"],a[href*="#newsletter"] .aq-home-cta-label').forEach(a=>{a.textContent=t()[0]});
 for(const card of cards){
  card.querySelector('h2 span').textContent=t()[0];card.querySelector('.aq-alert-lead').textContent=t()[1];
  const button=card.querySelector('button'),status=card.querySelector('[role=status]');
  button.textContent=t()[enabled?4:2];
  button.disabled=!enabled&&(!supported()||!configuration.enabled);
  card.querySelector('.aq-alert-state').textContent=enabled?t()[3]:'';
  const testButton=card.querySelector('.aq-alert-test'),showTest=enabled&&configuration.deviceTestEnabled===true;testButton.hidden=!showTest;testButton.classList.toggle('hidden',!showTest);testButton.textContent=t()[14];
  status.textContent=enabled?'':!supported()?t()[6]:!configuration.enabled?t()[7]:'';
  card.querySelector('summary').textContent=requirementsCopy[lang()]||requirementsCopy.ar;
  card.querySelector('small').textContent=t()[9];
 }
}
async function toggle(card){
 if(busy)return;busy=true;const status=card.querySelector('[role=status]');status.textContent='';
 try{
  if(!supported()){status.textContent=t()[6];return}
  if(enabled){
   const token=localStorage.getItem(key);
   if(!subscription||!token)throw Error('Missing subscription');
   await api({action:'unsubscribe',subscription:subscription.toJSON(),token});
   await subscription.unsubscribe();localStorage.removeItem(key);subscription=null;enabled=false;draw();return;
  }
  const config=configuration;
  if(!config?.enabled||!config.publicKey){status.textContent=t()[7];return}
  // Permission is requested only after the visitor explicitly presses the button.
  const permission=await Notification.requestPermission();
  if(permission!=='granted'){status.textContent=t()[5];return}
  registration=await navigator.serviceWorker.register('/aq-push-sw.js?v=aq-20261216',{updateViaCache:'none'});
  await navigator.serviceWorker.ready;
  subscription=await registration.pushManager.getSubscription()||await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decode(config.publicKey)});
  try{
   const result=await api({action:'subscribe',consent:true,language:lang(),subscription:subscription.toJSON()});
   if(!result.token)throw Error('No token');
   localStorage.setItem(key,result.token);enabled=true;draw();
  }catch(e){await subscription.unsubscribe();subscription=null;throw e}
 }catch(error){const reason=String(error?.message||'').toLowerCase();status.textContent=error?.name==='AbortError'||reason.includes('push service')||reason.includes('registration failed')?(pushFailureCopy[lang()]||pushFailureCopy.ar):t()[8]}
 finally{busy=false}
}
async function testSend(card){
 if(busy||!subscription)return;busy=true;const status=card.querySelector('[role=status]');status.textContent='';
 try{const result=await api({action:'test-send',subscription:subscription.toJSON(),token:localStorage.getItem(key),title:t()[16],path:'/articles/1.html'});status.textContent=result.delivered===1?t()[15]:t()[8]}
 catch{status.textContent=t()[8]}finally{busy=false}
}
function card(){
 const el=document.createElement('section');el.className='aq-alert-card';
 el.innerHTML='<div class="aq-students-hero aq-feature-hero"><svg aria-hidden="true" class="aq-volunteer-scene" fill="none" stroke="#e5bd73" stroke-linejoin="round" stroke-width="2.5" viewBox="0 0 390 230"><circle cx="119" cy="113" opacity=".18" r="94"/><path d="M0 204 Q95 176 187 204T390 203M0 218Q101 197 186 218T390 217" opacity=".38"/><path fill="#173b59" d="M90 146c24-13 22-31 22-57a51 51 0 0 1 102 0c0 26-2 44 22 57Z"/><path d="M142 158q21 34 42 0M163 31v10M87 71l-18-10m166 10 18-10"/><path fill="#173b59" d="M250 115h71l23 24v60h-94Z"/><path d="M321 115v24h23m-76 21h51m-51 17h51"/></svg><div class="aq-students-hero-copy"><span class="aq-students-eyebrow">AL-QANUN AQ · LEGAL ALERTS</span><div class="aq-alert-title"><h2><span></span></h2></div><p class="aq-alert-lead"></p></div><svg aria-hidden="true" class="aq-volunteer-wave" preserveaspectratio="none" viewbox="0 0 1200 100"><g><path d="M0 32C200 156 360 7 590 13S940 37 1200 17V100H0Z" fill="#d6a758"></path><path d="M0 38C200 162 360 13 590 19S940 43 1200 23V100H0Z" fill="#faf8f2"></path></g></svg></div><div class="aq-alert-actions"><button class="aq-alert-toggle" type="button"></button><button class="aq-alert-test hidden" type="button"></button><span class="aq-alert-state"></span><span role="status" aria-live="polite"></span></div><details class="aq-alert-explainer"><summary></summary><small></small></details>';
 el.querySelector('.aq-alert-toggle').addEventListener('click',()=>toggle(el));el.querySelector('.aq-alert-test').addEventListener('click',()=>testSend(el));cards.push(el);return el;
}
const page=document.getElementById('page-newsletter');
if(page){page.replaceChildren(card());page.classList.add('aq-alert-page')}

draw();
document.getElementById('langSelect')?.addEventListener('change',()=>{cards.forEach(c=>c.querySelector('[role=status]').textContent='');draw()});
sync().catch(()=>{});
if(supported())api({action:'config'}).then(d=>{configuration=d;draw()}).catch(()=>{configuration={enabled:false,publicKey:null};draw()});
if(!page)return;
// Admin controls use the existing authenticated administrator session.
const adminCopy={
 ar:['تنبيه جديد','معاينة التنبيه','الإرسال العام غير مفعّل في المعاينة.'],
 nl:['Nieuwe melding','Voorbeeld bekijken','Verzending is uitgeschakeld in de preview.'],
 en:['New alert','Preview alert','Sending is disabled in the preview.'],
 tr:['Yeni bildirim','Bildirimi önizle','Önizlemede gönderim kapalıdır.']
};
function mount(root){
 if(!root||root.querySelector('.aq-push-admin'))return;
 const box=document.createElement('section');box.className='aq-feature-card aq-push-admin';
 box.innerHTML='<h3></h3><form><label><span></span><input name="title" maxlength="120" required></label><label><span></span><input name="path" placeholder="/articles/16.html" required></label><button type="submit"></button><div role="status"></div><p class="aq-alert-preview"></p></form>';
 const form=box.querySelector('form'),status=box.querySelector('[role=status]'),preview=box.querySelector('.aq-alert-preview');
 const refresh=()=>{const c=adminCopy[lang()]||adminCopy.ar;box.querySelector('h3').textContent=c[0];form.querySelectorAll('label span')[0].textContent=t()[10];form.querySelectorAll('label span')[1].textContent=t()[11];form.querySelector('button').textContent=c[1]};
 refresh();document.getElementById('langSelect')?.addEventListener('change',refresh);
 form.onsubmit=async e=>{
  e.preventDefault();status.textContent='';preview.textContent='';
  const body={action:'preview',title:form.elements.title.value.trim(),path:form.elements.path.value.trim()};
  const previewOnly=isolatedPreview||!!window.AQ_PREVIEW_STORE;
  if(!body.title||!/^\/(?:articles\/\d+\.html|\?lang=(?:ar|nl|tr|en)#articles\?article=\d+)$/.test(body.path)){status.textContent=t()[8];return}
  try{
   if(previewOnly){preview.textContent=body.title+' · '+body.path;status.textContent=t()[13];return}
   const {data}=await db.auth.getSession();const token=data.session?.access_token;if(!token)throw Error();
   const result=await api(body,token);preview.textContent=result.alert.title+' · '+result.alert.path;
   const send=document.createElement('button');send.type='button';send.textContent=({ar:'إرسال التنبيه',nl:'Melding verzenden',en:'Send alert',tr:'Bildirimi gönder'})[lang()];
   preview.append(document.createElement('br'),send);
   send.onclick=async()=>{if(!confirm(send.textContent+'?'))return;send.disabled=true;try{const d=await api({...body,action:'send',confirm:true},token);status.textContent=String(d.delivered)}catch{status.textContent=t()[8]}};
  }catch{status.textContent=t()[8]}
 };
 root.append(box);
}
const admin=document.getElementById('adminWorkspace');
if(admin)new MutationObserver(()=>{if(!admin.classList.contains('hidden')&&isAdmin)mount(admin)}).observe(admin,{attributes:true,attributeFilter:['class']});
if(admin&&!admin.classList.contains('hidden')&&isAdmin)mount(admin);
})();
