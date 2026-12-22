(()=>{'use strict';
const host=location.hostname.toLowerCase();
if(!(host==='localhost'||host==='127.0.0.1'||host.endsWith('.vercel.app')||host.endsWith('.workers.dev')))return;
document.documentElement.classList.add('aq-preview-only');
// Never let an isolated preview call the production volunteer-auth Edge Function.
const aqNativeFetch=window.fetch.bind(window);
window.fetch=function(input,init){
 const url=typeof input==='string'?input:(input&&input.url)||'';
 let parsed;try{parsed=new URL(url,location.href)}catch{return Promise.reject(new TypeError('Invalid request URL'))}
 if(parsed.hostname==='vmrhohvvdapvebxxiilu.supabase.co'||parsed.hostname==='api.aq-law.nl')return Promise.reject(new TypeError('Production services are blocked in this isolated preview.'));
 return aqNativeFetch(input,init);
};
const langSelect=document.getElementById('langSelect');
const lang=()=>['ar','nl','tr','en'].includes(langSelect?.value)?langSelect.value:'ar';
const copy={
ar:{closed:'التسجيل للتطوع مغلق حالياً. ستُعلن الشروط وطريقة التقديم قبل إعادة فتحه بشهر، وسيُعلن الموعد لاحقاً.',button:'التسجيل مغلق حالياً',side:'أقسام مساحة المتطوع',account:'الحساب',articles:'مقالاتي',compose:'إرسال مقال للمراجعة',saved:'حُفظت المسودة على هذا الجهاز.',restored:'استُعيدت مسودتك المحفوظة من هذا الجهاز.',clear:'حذف المسودة المحفوظة',empty:'لا توجد مسودة محفوظة.',cleared:'حُذفت المسودة المحفوظة.',profile:'الملف الشخصي'},
nl:{closed:'Aanmelden als vrijwilliger is momenteel gesloten. De voorwaarden en procedure worden een maand vóór heropening bekendgemaakt; de datum volgt later.',button:'Aanmelden is gesloten',side:'Onderdelen vrijwilligersomgeving',account:'Account',articles:'Mijn artikelen',compose:'Artikel ter beoordeling indienen',saved:'Concept op dit apparaat opgeslagen.',restored:'Opgeslagen concept op dit apparaat hersteld.',clear:'Opgeslagen concept verwijderen',empty:'Geen opgeslagen concept.',cleared:'Opgeslagen concept verwijderd.',profile:'Profiel'},
en:{closed:'Volunteer applications are currently closed. The criteria and application process will be announced one month before reopening; the date will follow later.',button:'Applications are closed',side:'Volunteer workspace sections',account:'Account',articles:'My articles',compose:'Submit an article for review',saved:'Draft saved on this device.',restored:'Saved draft restored from this device.',clear:'Delete saved draft',empty:'No saved draft.',cleared:'Saved draft deleted.',profile:'Profile'},
tr:{closed:'Gönüllü başvuruları şu anda kapalıdır. Koşullar ve başvuru süreci, yeniden açılmadan bir ay önce duyurulacak; tarih daha sonra açıklanacaktır.',button:'Başvurular kapalı',side:'Gönüllü alanı bölümleri',account:'Hesap',articles:'Makalelerim',compose:'İnceleme için makale gönder',saved:'Taslak bu cihaza kaydedildi.',restored:'Bu cihazdaki kayıtlı taslak geri yüklendi.',clear:'Kayıtlı taslağı sil',empty:'Kayıtlı taslak yok.',cleared:'Kayıtlı taslak silindi.',profile:'Profil'}
};
const copyNow=()=>copy[lang()]||copy.ar;
function applyClosedRegistration(){
 const c=copyNow();
 const cta=document.querySelector('#page-home .aq-volunteer-copy .aq-home-cta');
 const label=cta?.querySelector('.aq-home-cta-label');
 const description=document.querySelector('#page-home .aq-volunteer-copy p');
 if(label&&label.textContent!==c.button)label.textContent=c.button;if(cta){cta.href='#volunteer';cta.removeAttribute('data-page');cta.setAttribute('aria-disabled','false');}
 if(description&&description.textContent!==c.closed)description.textContent=c.closed;
 const faq=document.querySelector('#page-faq [data-aq-faq="11"]');
 if(faq&&faq.textContent!==c.closed)faq.textContent=c.closed;
}
function identity(){
 for(const area of [localStorage,sessionStorage]){
  for(const key of ['aq-volunteer-auth']){
   try{
    const value=JSON.parse(area.getItem(key)||'null');
    const id=value?.user?.id||value?.currentSession?.user?.id||value?.session?.user?.id;
    if(id&&/^[a-f0-9-]{20,}$/i.test(id))return id;
   }catch{}
  }
 }
 return '';
}
const fields=['volunteerArticleTitle','volunteerArticleCategory','volunteerArticleLang','volunteerArticleBody','volunteerArticleSource'];
function draftKey(id){return 'aq-volunteer-article-draft-v1:'+id}
function fieldValues(){return Object.fromEntries(fields.map(id=>[id,document.getElementById(id)?.value||'']))}
function hasContent(v){return !!(v.title?.trim()||v.body?.trim()||v.source?.trim())}
let draftTimer=0, restoredFor='';
function setupDraft(){
 const form=document.getElementById('volunteerArticleForm'),workspace=document.getElementById('volunteerWorkspace');
 if(!form||!workspace||form.dataset.aqDraftBound)return;
 form.dataset.aqDraftBound='true';
 const status=document.createElement('div');
 status.className='aq-volunteer-draft-status';
 status.setAttribute('aria-live','polite');
 status.id='aqVolunteerDraftStatus';
 const clear=document.createElement('button');
 clear.type='button';clear.className='aq-volunteer-draft-clear';
 clear.addEventListener('click',()=>{const id=identity();if(id)localStorage.removeItem(draftKey(id));form.reset();status.textContent=copyNow().cleared;});
 form.insertAdjacentElement('beforebegin',status);
 status.append(clear);
 const clearText=document.createElement('span');
 status.prepend(clearText);
 function restore(){
  const id=identity(); if(!id||restoredFor===id||workspace.classList.contains('hidden'))return;
  restoredFor=id;clear.textContent=copyNow().clear;
  let value=null;try{value=JSON.parse(localStorage.getItem(draftKey(id))||'null')}catch{}
  if(!value||!hasContent(value)){clearText.textContent=copyNow().empty;return}
  fields.forEach((field,index)=>{const el=document.getElementById(field);if(el&&typeof value[['title','category','language','body','source'][index]]==='string')el.value=value[['title','category','language','body','source'][index]]});
  clearText.textContent=copyNow().restored;
 }
 function save(){
  clearTimeout(draftTimer);
  draftTimer=setTimeout(()=>{const id=identity();if(!id||workspace.classList.contains('hidden'))return;
   const [title,category,language,body,source]=fields.map(field=>document.getElementById(field)?.value||'');
   const value={title,category,language,body,source,savedAt:new Date().toISOString()};
   if(!hasContent(value)){clearText.textContent=copyNow().empty;return}
   try{localStorage.setItem(draftKey(id),JSON.stringify(value));clearText.textContent=copyNow().saved;clear.textContent=copyNow().clear}catch{clearText.textContent='';}
  },450);
 }
 fields.forEach(id=>{const el=document.getElementById(id);el?.addEventListener('input',save);el?.addEventListener('change',save)});
 const observer=new MutationObserver(restore);observer.observe(workspace,{attributes:true,attributeFilter:['class']});restore();
 const submitStatus=document.getElementById('volunteerArticleStatus');
 if(submitStatus)new MutationObserver(()=>{const values=fieldValues();if(!hasContent({title:values.volunteerArticleTitle,body:values.volunteerArticleBody,source:values.volunteerArticleSource})&&submitStatus.textContent.trim()&&!submitStatus.classList.contains('error')){const id=identity();if(id)localStorage.removeItem(draftKey(id));clearText.textContent=copyNow().empty;}}).observe(submitStatus,{childList:true,subtree:true,characterData:true});
}
function setupNavigation(){
 const workspace=document.getElementById('volunteerWorkspace');if(!workspace||workspace.dataset.aqNavBound)return;
 workspace.dataset.aqNavBound='true';
 const layout=document.createElement('div');layout.className='aq-volunteer-layout';
 const nav=document.createElement('nav');nav.className='aq-volunteer-side-nav';nav.setAttribute('aria-label',copyNow().side);
 const content=document.createElement('div');content.className='aq-volunteer-main';
 const anchors=[['volunteerWelcome','account'],['volunteerArticlesHeading','articles'],['volunteerArticleForm','compose']];
 const profile=document.getElementById('aqVolunteerProfile');if(profile)anchors.push(['aqVolunteerProfile','profile']);
 anchors.forEach(([target,key])=>{if(!document.getElementById(target))return;const a=document.createElement('a');a.href='#'+target;a.textContent=copyNow()[key];a.addEventListener('click',event=>{event.preventDefault();document.getElementById(target)?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});});nav.append(a)});
 [...workspace.children].forEach(child=>content.append(child));
 layout.append(nav,content);workspace.append(layout);
}
function refresh(){
 applyClosedRegistration();
 const workspace=document.getElementById('volunteerWorkspace');
 if(workspace&&!workspace.classList.contains('hidden')){setupNavigation();setupDraft();}
}
document.addEventListener('DOMContentLoaded',refresh);
langSelect?.addEventListener('change',()=>requestAnimationFrame(refresh));
new MutationObserver(refresh).observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
refresh();
})();