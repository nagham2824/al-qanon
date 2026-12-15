/* Add a side navigation without replacing the site's visual identity. */
(()=>{
'use strict';
const labels={
ar:['القائمة','إغلاق القائمة','الرئيسية','القانون العام','القانون الخاص','المقالات','مسرد المصطلحات','التنبيهات القانونية','حساب القارئ','تطوع معنا','من نحن','الأسئلة الشائعة','دخول الأعضاء','سياسة الخصوصية','الشروط العامة'],
nl:['Menu','Menu sluiten','Home','Publiekrecht','Privaatrecht','Artikelen','Begrippenlijst','Juridische meldingen','Lezersaccount','Vrijwilligers','Over ons','Veelgestelde vragen','Ledenlogin','Privacybeleid','Algemene voorwaarden'],
tr:['Menü','Menüyü kapat','Ana sayfa','Kamu hukuku','Özel hukuk','Makaleler','Terimler sözlüğü','Hukuki bildirimler','Okur hesabı','Gönüllü ol','Hakkımızda','Sık sorulan sorular','Üye girişi','Gizlilik politikası','Genel şartlar'],
en:['Menu','Close menu','Home','Public law','Private law','Articles','Legal glossary','Legal alerts','Reader account','Volunteer','About us','FAQ','Member login','Privacy policy','General conditions']
};
const routes=['home','public-law','private-law','articles','glossary','newsletter','reader-account','volunteer','about','faq','volunteer-login','/privacy-policy.html','/general-conditions.html'];
const main=!!document.getElementById('page-home');
const header=document.querySelector('header.aq-reference-header')||document.querySelector('body > header');
if(!header)return;
const lang=()=>document.getElementById('langSelect')?.value||document.getElementById('language')?.value||document.getElementById('lang')?.value||new URLSearchParams(location.search).get('lang')||document.documentElement.lang||'ar';
const words=()=>labels[lang()]||labels.ar;
const button=document.createElement('button');button.type='button';button.className='aq-request-menu';button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','aqRequestDrawer');button.setAttribute('aria-expanded','false');
button.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>';
const drawer=document.createElement('dialog');drawer.id='aqRequestDrawer';drawer.className='aq-request-drawer';drawer.setAttribute('aria-labelledby','aqRequestDrawerTitle');
drawer.innerHTML='<div class="aq-request-drawer-head"><strong id="aqRequestDrawerTitle"></strong><button type="button" class="aq-request-close">×</button></div><nav></nav>';
document.body.append(drawer);
if(main){const old=header.querySelector('#aqMobileToggle');if(!old)return;header.querySelector('.wrap.nav').append(button);header.classList.add('aq-request-nav-active')}
else {
 header.classList.add('aq-request-legal-header');
 header.append(button);
}
const mobile=matchMedia('(max-width:900px)');
const placeMenu=()=>{
 if(mobile.matches){document.body.append(button);button.classList.add('aq-request-floating');button.classList.toggle('aq-request-legal-floating',!main)}
 else{(main?header.querySelector('.wrap.nav'):header).append(button);button.classList.remove('aq-request-floating','aq-request-legal-floating')}
};
mobile.addEventListener('change',placeMenu);placeMenu();
if(!main){
 const footer=document.querySelector('footer'),brand=footer?.querySelector('.policy-footer-brand'),logo=header.querySelector('.brand-wrap img,.terms-brand img');
 if(footer&&brand&&logo){
  footer.classList.add('aq-legal-footer');
  const img=logo.cloneNode(true);img.removeAttribute('id');img.alt='Al-Qanun AQ';img.className='aq-footer-logo';
  brand.querySelector('strong')?.remove();brand.prepend(img);
 }
}
function refresh(){
 document.body.dataset.aqDirection=lang()==='ar'?'rtl':'ltr';
 const footerHome=document.querySelector('.aq-legal-footer .policy-footer-home');if(footerHome)footerHome.href='/?lang='+lang();
 const w=words();button.setAttribute('aria-label',w[0]);drawer.dir=lang()==='ar'?'rtl':'ltr';drawer.querySelector('strong').textContent=w[0];drawer.querySelector('button').setAttribute('aria-label',w[1]);
 const nav=drawer.querySelector('nav');nav.replaceChildren();
 routes.forEach((route,i)=>{
  const a=document.createElement('a');a.textContent=w[i+2];if(route==='volunteer-login')a.classList.add('aq-request-member-link');
  a.href=route.startsWith('/')?route+'?lang='+lang():'/?lang='+lang()+'#'+route;
  const active=main?document.querySelector('.page.active')?.id==='page-'+route:location.pathname===route;
  if(active)a.setAttribute('aria-current','page');
  a.addEventListener('click',e=>{
   drawer.close();
   if(main&&!route.startsWith('/')&&typeof showPage==='function'&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){e.preventDefault();showPage(route);refresh()}
  });nav.append(a);
 });
}
button.addEventListener('click',()=>{refresh();drawer.showModal();button.setAttribute('aria-expanded','true')});
drawer.querySelector('button').addEventListener('click',()=>drawer.close());
drawer.addEventListener('click',e=>{if(e.target===drawer)drawer.close()});
drawer.addEventListener('close',()=>{button.setAttribute('aria-expanded','false');button.focus({preventScroll:true})});
['langSelect','language','lang'].forEach(id=>document.getElementById(id)?.addEventListener('change',refresh));window.addEventListener('hashchange',refresh);refresh();
})();
