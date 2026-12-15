/* Shared header controls for the existing AL-QANON pages. */
(()=>{
'use strict';
const header=document.querySelector('header.aq-reference-header')||document.querySelector('body > header');
if(!header)return;
const mainHeader=header.classList.contains('aq-reference-header');
const container=mainHeader?header.querySelector('.wrap.nav'):header;
const copy={
 ar:['فتح قائمة التنقل','إغلاق القائمة','البحث في المقالات','التنقل','الرئيسية','القانون العام','القانون الخاص','المقالات','من نحن','الأسئلة الشائعة','التطوع','المسرد','النشرة','حساب القارئ','دخول الأعضاء'],
 nl:['Navigatie openen','Menu sluiten','Artikelen zoeken','Navigatie','Home','Algemeen recht','Privaatrecht','Artikelen','Over ons','Veelgestelde vragen','Vrijwilligers','Begrippenlijst','Nieuwsbrief','Lezersaccount','Ledenlogin'],
 tr:['Gezinmeyi aç','Menüyü kapat','Makalelerde ara','Gezinme','Ana sayfa','Genel hukuk','Özel hukuk','Makaleler','Hakkımızda','Sık sorulan sorular','Gönüllülük','Terimler','Bülten','Okur hesabı','Üye girişi'],
 en:['Open navigation','Close menu','Search articles','Navigation','Home','Public law','Private law','Articles','About','FAQ','Volunteer','Glossary','Newsletter','Reader account','Member login']
};
const pages=['home','public-law','private-law','articles','about','faq','volunteer','glossary','newsletter','reader-account','volunteer-login'];
const lang=()=>document.getElementById('langSelect')?.value||document.querySelector('select#lang,select#language')?.value||document.documentElement.lang||'ar';
const labels=()=>copy[lang()]||copy.ar;
const homeUrl=(page)=>'/?lang='+encodeURIComponent(lang())+'#'+page;
let top,nav;
if(mainHeader){
 top=container;
 nav=header.querySelector('#aqMainNav');
 for(const [page,key] of [['glossary','glossary'],['newsletter','newsletter'],['reader-account','account']]){
  if(nav.querySelector('[data-page="'+page+'"]'))continue;
  const a=document.createElement('a');a.href='#'+page;a.dataset.page=page;a.dataset.aqX=key;a.dataset.visualLabel=String(pages.indexOf(page)+4);
  a.addEventListener('click',e=>{e.preventDefault();showPage(page)});nav.append(a);
 }
 const member=header.querySelector('#aqMemberMenu');
 if(member)header.querySelector('.navside')?.append(member);
}else{
 header.classList.add('aq-standalone-header');
 top=document.createElement('div');top.className='aq-standalone-top';
 while(header.firstChild)top.append(header.firstChild);header.append(top);
 nav=document.createElement('nav');nav.className='aq-standalone-nav';header.append(nav);
 pages.slice(0,-1).forEach((page,i)=>{const a=document.createElement('a');a.href=homeUrl(page);a.dataset.visualLabel=String(i+4);nav.append(a)});
}
header.classList.add('aq-unified-header');
const icon=(kind)=>kind==='search'
 ?'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>'
 :'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';
const search=document.createElement('button');search.type='button';search.className='aq-header-icon aq-header-search';search.innerHTML=icon('search');
const menu=document.createElement('button');menu.type='button';menu.className='aq-header-icon aq-header-menu';menu.innerHTML=icon('menu');menu.setAttribute('aria-haspopup','dialog');
top.append(search,menu);
const drawer=document.createElement('dialog');drawer.className='aq-header-drawer';drawer.id='aqHeaderDrawer';
menu.setAttribute('aria-controls',drawer.id);menu.setAttribute('aria-expanded','false');
const head=document.createElement('div');head.className='aq-drawer-head';
const title=document.createElement('strong');title.id='aqDrawerTitle';
const close=document.createElement('button');close.type='button';close.className='aq-header-icon';close.textContent='×';
drawer.setAttribute('aria-labelledby',title.id);head.append(title,close);drawer.append(head);
const links=document.createElement('nav');drawer.append(links);document.body.append(drawer);
function refresh(){
 const l=labels();if(mainHeader)nav.querySelectorAll('[data-visual-label]').forEach(a=>a.textContent=l[Number(a.dataset.visualLabel)]);search.setAttribute('aria-label',l[2]);menu.setAttribute('aria-label',l[0]);close.setAttribute('aria-label',l[1]);title.textContent=l[3];
 if(!mainHeader)nav.querySelectorAll('a').forEach(a=>{a.textContent=l[Number(a.dataset.visualLabel)];a.href=homeUrl(pages[Number(a.dataset.visualLabel)-4])});
 links.replaceChildren();
 pages.forEach((page,i)=>{
  const a=document.createElement('a');a.href=mainHeader?'#'+page:homeUrl(page);a.textContent=l[i+4];
  const active=mainHeader&&document.querySelector('#page-'+page+'.active');if(active)a.setAttribute('aria-current','page');
  a.addEventListener('click',e=>{drawer.close();if(mainHeader){e.preventDefault();showPage(page);refreshCurrent()}});links.append(a);
 });
}
function refreshCurrent(){
 if(!mainHeader)return;
 const active=document.querySelector('.page.active')?.id.slice(5);
 nav.querySelectorAll('a[data-page]').forEach(a=>{if(a.dataset.page===active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')});
}
menu.addEventListener('click',()=>{refresh();drawer.showModal();menu.setAttribute('aria-expanded','true')});
close.addEventListener('click',()=>drawer.close());
drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()});
drawer.addEventListener('close',()=>{menu.setAttribute('aria-expanded','false');menu.focus({preventScroll:true})});
search.addEventListener('click',()=>{
 if(mainHeader)document.getElementById('aqFloatingSearch')?.click();
 else location.href='/?lang='+encodeURIComponent(lang())+'&search=1#articles';
});
if(mainHeader){
 const publicSearch=window.aqFloatingSearchPublished;
 if(publicSearch)window.aqFloatingSearchPublished=query=>publicSearch(query)?.map(article=>{
  const translated=typeof publishedTranslations!=='undefined'?publishedTranslations.find(r=>String(r.article_id)===article.id&&r.language===lang()&&r.status==='published'):null;
  return {...article,title:translated?.title||article.title};
 });
 const overlay=document.getElementById('aqSearchOverlay');
 const searchInput=document.getElementById('aqSearchInput');
 if(searchInput)searchInput.setAttribute('aria-labelledby','aqSearchTitle');
 document.addEventListener('keydown',e=>{
  if(e.key!=='Tab'||!overlay||overlay.hidden)return;
  const items=[...overlay.querySelectorAll('button,input,[href]')].filter(el=>el.getClientRects().length);
  if(!items.length)return;
  if(e.shiftKey&&document.activeElement===items[0]){e.preventDefault();items.at(-1).focus()}
  else if(!e.shiftKey&&document.activeElement===items.at(-1)){e.preventDefault();items[0].focus()}
 });
 for(const event of ['click','keydown'])document.addEventListener(event,e=>{
  if((event==='click'&&e.target.closest('#aqSearchClose'))||(event==='keydown'&&e.key==='Escape'&&overlay&&!overlay.hidden))queueMicrotask(()=>search.focus());
 });
 if(new URLSearchParams(location.search).get('search')==='1'){
  document.getElementById('aqFloatingSearch')?.click();
  const url=new URL(location.href);url.searchParams.delete('search');history.replaceState(history.state,'',url);
 }
}
document.getElementById('langSelect')?.addEventListener('change',()=>{refresh();refreshCurrent()});
for(const select of document.querySelectorAll('select#lang,select#language'))select.addEventListener('change',()=>requestAnimationFrame(refresh));
window.addEventListener('hashchange',()=>{refreshCurrent();if(drawer.open)drawer.close()});
refresh();refreshCurrent();
})();
