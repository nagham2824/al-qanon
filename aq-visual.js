/* Shared navigation and search for the AL-QANON review build. */
(()=>{
'use strict';
const words={
 ar:['فتح القائمة','إغلاق القائمة','القائمة','الرئيسية','القانون العام','القانون الخاص','المقالات القانونية','مسرد المصطلحات','التنبيهات القانونية','حساب القارئ','تطوع معنا','من نحن','الأسئلة الشائعة','دخول الأعضاء','سياسة الخصوصية','الشروط العامة','سياسة الكوكيز','البحث في المنصة','ابحث عن مقال أو مصطلح قانوني','اكتب كلمة البحث','نتائج البحث','لم نعثر على نتائج مطابقة. جرّب كلمة أخرى.','مقال','مصطلح','إغلاق البحث'],
 nl:['Menu openen','Menu sluiten','Menu','Home','Publiekrecht','Privaatrecht','Juridische artikelen','Begrippenlijst','Juridische meldingen','Lezersaccount','Vrijwilligerswerk','Over ons','Veelgestelde vragen','Ledenlogin','Privacybeleid','Algemene voorwaarden','Cookiebeleid','Zoeken op het platform','Zoek een artikel of juridisch begrip','Typ een zoekwoord','Zoekresultaten','Geen passende resultaten. Probeer een ander woord.','Artikel','Begrip','Zoeken sluiten'],
 en:['Open menu','Close menu','Menu','Home','Public law','Private law','Legal articles','Legal glossary','Legal alerts','Reader account','Volunteer','About us','FAQ','Member login','Privacy policy','General conditions','Cookie policy','Search the platform','Search for an article or legal term','Type a search term','Search results','No matching results. Try another word.','Article','Term','Close search'],
 tr:['Menüyü aç','Menüyü kapat','Menü','Ana sayfa','Kamu hukuku','Özel hukuk','Hukuki makaleler','Terimler sözlüğü','Hukuki bildirimler','Okur hesabı','Gönüllü ol','Hakkımızda','Sık sorulan sorular','Üye girişi','Gizlilik politikası','Genel şartlar','Çerez politikası','Platformda ara','Makale veya hukuki terim arayın','Arama kelimesini yazın','Arama sonuçları','Eşleşen sonuç bulunamadı. Başka bir kelime deneyin.','Makale','Terim','Aramayı kapat']
};
const main=!!document.querySelector('#page-home');
if(!main&&/\/(?:privacy-policy|general-conditions|cookies)\.html$/.test(location.pathname))document.body.classList.add('aq-legal-page');
const language=()=>document.getElementById('langSelect')?.value||document.documentElement.lang||'ar';
const w=()=>words[language()]||words.ar;
const svg=kind=>kind==='menu'?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>':'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>';
const routes=['home','public-law','private-law','articles','glossary','newsletter','reader-account','volunteer','about','faq','volunteer-login','/privacy-policy.html','/general-conditions.html','/cookies.html'];
const indices=[3,4,5,6,7,8,9,10,11,12,13,14,15,16];
const header=document.querySelector('header.aq-reference-header')||document.querySelector('body > header');
if(!header)return;
header.classList.add('aq-unified-header');
let top=main?header.querySelector('.wrap.nav'):header;
if(main){
 header.querySelector('.navside')?.append(header.querySelector('#aqMemberMenu')||document.createElement('span'));
}else{
 header.querySelectorAll('.policy-header-actions,.terms-header-actions,.aq-standalone-nav').forEach(e=>e.remove());
}
const menu=document.createElement('button');menu.type='button';menu.className='aq-design-menu';menu.innerHTML=svg('menu');menu.setAttribute('aria-haspopup','dialog');menu.setAttribute('aria-controls','aqDesignDrawer');menu.setAttribute('aria-expanded','false');
if(main){
 const languageControl=document.createElement('details');languageControl.className='aq-design-language';
 languageControl.innerHTML='<summary aria-label="Language"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" width="21" height="21" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c5 5 5 13 0 18-5-5-5-13 0-18Z"/></svg></summary><div></div>';
 const names={ar:'العربية',nl:'Nederlands',tr:'Türkçe',en:'English'};
 for(const [code,name] of Object.entries(names)){
  const b=document.createElement('button');b.type='button';b.textContent=name;b.lang=code;
  b.addEventListener('click',()=>{const select=document.getElementById('langSelect');select.value=code;select.dispatchEvent(new Event('change',{bubbles:true}));languageControl.open=false});
  languageControl.querySelector('div').append(b);
 }
 top.append(languageControl,menu);
}else{
 const home=document.createElement('a');home.className='aq-legal-home';home.href='/?lang='+language()+'#home';home.textContent=w()[3];top.append(home,menu);
 header.querySelectorAll('select').forEach(e=>e.remove());
}
const drawer=document.createElement('dialog');drawer.id='aqDesignDrawer';drawer.className='aq-design-drawer';drawer.setAttribute('aria-labelledby','aqDesignDrawerTitle');
drawer.innerHTML='<div class="aq-design-drawer-head"><strong id="aqDesignDrawerTitle"></strong><button type="button" class="aq-design-close">×</button></div><nav></nav>';
document.body.append(drawer);
const close=drawer.querySelector('button');
function url(route){return route.startsWith('/')?route+'?lang='+language():'/?lang='+language()+'#'+route}
function refresh(){
 menu.setAttribute('aria-label',w()[0]);close.setAttribute('aria-label',w()[1]);drawer.querySelector('strong').textContent=w()[2];
 if(!main){const h=header.querySelector('.aq-legal-home');if(h){h.textContent=w()[3];h.href=url('home')}}
 const nav=drawer.querySelector('nav');nav.replaceChildren();
 routes.forEach((route,i)=>{
  const a=document.createElement('a');a.textContent=w()[indices[i]];a.href=url(route);
  const active=main?(document.querySelector('.page.active')?.id==='page-'+route):location.pathname===route;
  if(active)a.setAttribute('aria-current','page');
  a.addEventListener('click',e=>{drawer.close();if(main&&!route.startsWith('/')){e.preventDefault();showPage(route);refresh()}});nav.append(a);
 });
}
menu.addEventListener('click',()=>{refresh();drawer.showModal();menu.setAttribute('aria-expanded','true')});
close.addEventListener('click',()=>drawer.close());
drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()});
drawer.addEventListener('close',()=>{menu.setAttribute('aria-expanded','false');menu.focus({preventScroll:true})});
const old=document.getElementById('aqFloatingSearch');if(old)old.style.setProperty('display','none','important');
const oldOverlay=document.getElementById('aqSearchOverlay');if(oldOverlay)oldOverlay.style.setProperty('display','none','important');
const search=document.createElement('button');search.type='button';search.className='aq-design-search';search.innerHTML=svg('search');document.body.append(search);
const dialog=document.createElement('dialog');dialog.className='aq-design-search-dialog';dialog.setAttribute('aria-labelledby','aqDesignSearchTitle');
dialog.innerHTML='<div class="aq-search-heading"><h2 id="aqDesignSearchTitle"></h2><button type="button" class="aq-design-close">×</button></div><p></p><label for="aqDesignSearchInput"></label><input id="aqDesignSearchInput" type="search" autocomplete="off"><h3></h3><div class="aq-design-results" aria-live="polite"></div>';
document.body.append(dialog);
const input=dialog.querySelector('input'),results=dialog.querySelector('.aq-design-results'),xc=dialog.querySelector('button');
function normalized(s){return String(s||'').normalize('NFKD').replace(/\p{M}/gu,'').toLocaleLowerCase().trim()}
function render(){
 results.replaceChildren();const q=normalized(input.value);
 if(!q)return;
 const items=[];
 for(const a of window.aqFloatingSearchPublished?.(input.value)||[])items.push({type:22,title:(typeof publishedTranslations!=='undefined'&&publishedTranslations.find(r=>String(r.article_id)===a.id&&r.language===language()&&r.status==='published')?.title)||a.title,route:'articles?article='+encodeURIComponent(a.id)});
 for(const term of window.aqGlossaryTerms||[]){
  if(Object.values(term).some(v=>normalized(v.join(' ')).includes(q)))items.push({type:23,title:term[language()]?.[0]||term.ar[0],route:'glossary',query:term[language()]?.[0]});
 }
 if(!items.length){const p=document.createElement('p');p.textContent=w()[21];results.append(p);return}
 for(const item of items.slice(0,40)){
  const a=document.createElement('a');a.href=url(item.route);a.textContent=w()[item.type]+' · '+item.title;
  a.addEventListener('click',e=>{dialog.close();if(main){e.preventDefault();location.hash='#'+item.route;showPage(item.route.split('?')[0],false,item.route.startsWith('articles?')?new URLSearchParams(item.route.split('?')[1]).get('article'):null);if(item.query){const f=document.getElementById('aqGlossarySearch');if(f){f.value=item.query;f.dispatchEvent(new Event('input'))}}}});results.append(a);
 }
}
function refreshSearch(){
 search.setAttribute('aria-label',w()[17]);search.title=w()[17];dialog.querySelector('h2').textContent=w()[17];
 dialog.querySelector('p').textContent=w()[18];dialog.querySelector('label').textContent=w()[19];input.placeholder=w()[19];
 dialog.querySelector('h3').textContent=w()[20];xc.setAttribute('aria-label',w()[24]);dialog.dir=language()==='ar'?'rtl':'ltr';
}
search.addEventListener('click',()=>{
 if(!main){location.href='/?lang='+language()+'&openSearch=1';return}
 refreshSearch();input.value='';results.replaceChildren();dialog.showModal();input.focus();
});
dialog.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();dialog.close()}});
drawer.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();drawer.close()}});
xc.addEventListener('click',()=>dialog.close());dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
dialog.addEventListener('close',()=>search.focus({preventScroll:true}));input.addEventListener('input',render);
document.getElementById('langSelect')?.addEventListener('change',()=>{refresh();refreshSearch();render()});
window.addEventListener('hashchange',()=>{refresh();if(drawer.open)drawer.close()});
refresh();refreshSearch();
if(main&&new URLSearchParams(location.search).has('openSearch')){search.click();const u=new URL(location.href);u.searchParams.delete('openSearch');history.replaceState(null,'',u)}
})();
