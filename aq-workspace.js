(() => {
'use strict';
const $=id=>document.getElementById(id);
const copy={
 ar:['المقالات','محرر المقالات','المتطوعون','شروط التطوع','مراجعات القرّاء','التنبيهات','مقالاتي','كتابة مقال','حسابي','القائمة','د. نور أدهم دليقان','عضوية نشطة','مقال جديد','المسودات','حفظ مسودة','حُفظت المسودة على هذا الجهاز','معاينة','هاتف','كمبيوتر','إغلاق','العنوان الفرعي','اسم الكاتب','روابط المصادر الإضافية (رابط HTTPS في كل سطر)','لا توجد مسودات','متابعة الكتابة','إجراءات','كل المقالات','قيد المراجعة','منشورة','مرفوضة','تعذّر حفظ المسودة على الجهاز','فتح محرر المقال','معاينة النص الأصلي','إعادة الإرسال','حذف المسودة','حفظ التعديلات','نشر المقال','لا توجد بيانات','إدارة اللوحة','إدارة القاموس القانوني','مسحوبة من المراجعة'],
 nl:['Artikelen','Artikeleditor','Vrijwilligers','Vrijwilligersvoorwaarden','Lezersbeoordelingen','Meldingen','Mijn artikelen','Artikel schrijven','Mijn account','Menu','Dr. Nour Adham Dlikan','Actief lid','Nieuw artikel','Concepten','Concept opslaan','Concept op dit apparaat opgeslagen','Voorbeeld','Mobiel','Computer','Sluiten','Ondertitel','Auteur','Extra bronnen (één HTTPS-link per regel)','Geen concepten','Verder schrijven','Acties','Alle artikelen','In beoordeling','Gepubliceerd','Afgewezen','Concept kon niet worden opgeslagen','Editor openen','Originele tekst bekijken','Opnieuw indienen','Concept verwijderen','Wijzigingen opslaan','Artikel publiceren','Geen gegevens','Werkruimte','Juridische begrippen beheren','Ingetrokken'],
 en:['Articles','Article editor','Volunteers','Volunteer requirements','Reader reviews','Alerts','My articles','Write an article','My account','Menu','Dr. Nour Adham Dlikan','Active membership','New article','Drafts','Save draft','Draft saved on this device','Preview','Mobile','Desktop','Close','Subtitle','Author','Additional sources (one HTTPS link per line)','No drafts','Continue writing','Actions','All articles','In review','Published','Rejected','Draft could not be saved on this device','Open editor','Preview original text','Resubmit','Delete draft','Save changes','Publish article','No data','Workspace','Manage legal glossary','Withdrawn'],
 tr:['Makaleler','Makale editörü','Gönüllüler','Gönüllülük koşulları','Okur değerlendirmeleri','Bildirimler','Makalelerim','Makale yaz','Hesabım','Menü','Dr. Nour Adham Dlikan','Aktif üyelik','Yeni makale','Taslaklar','Taslağı kaydet','Taslak bu cihazda kaydedildi','Önizleme','Telefon','Bilgisayar','Kapat','Alt başlık','Yazar','Ek kaynaklar (her satırda bir HTTPS bağlantısı)','Taslak yok','Yazmaya devam et','İşlemler','Tüm makaleler','İncelemede','Yayımlandı','Reddedildi','Taslak bu cihazda kaydedilemedi','Editörü aç','Özgün metni önizle','Yeniden gönder','Taslağı sil','Değişiklikleri kaydet','Makaleyi yayımla','Veri yok','Çalışma alanı','Hukuk sözlüğünü yönet','Geri çekildi']
};
const extra={
 ar:['تصفية','التصنيف واللغة','المصادر والروابط','عنوان المقال','الكاتب','التاريخ','الحالة','عرض التفاصيل','تحديث','تفاصيل المقال'],
 nl:['Filters','Classificatie en taal','Bronnen en links','Titel','Auteur','Datum','Status','Details bekijken','Vernieuwen','Artikeldetails'],
 en:['Filters','Classification and language','Sources and links','Article title','Author','Date','Status','View details','Refresh','Article details'],
 tr:['Filtreler','Sınıflandırma ve dil','Kaynaklar ve bağlantılar','Makale başlığı','Yazar','Tarih','Durum','Ayrıntıları göster','Yenile','Makale ayrıntıları']
};
const ex=i=>(extra[document.documentElement.lang]||extra.ar)[i];
const exLabel=(el,i)=>{el.dataset.aqExtra=i;el.textContent=ex(i);return el};
const tr=i=>(copy[document.documentElement.lang]||copy.ar)[i];
const node=(tag,cls)=>Object.assign(document.createElement(tag),cls?{className:cls}:{});
const label=(el,i)=>{el.dataset.aqWorkspaceLabel=i;el.textContent=tr(i);return el};
const button=(i,click,cls='btn secondary')=>{let b=label(node('button',cls),i);b.type='button';b.addEventListener('click',click);return b};
const spaces={};const state={admin:{key:null,timer:null,active:false},volunteer:{key:null,timer:null,active:false}};
const studioWorkflowCopy={
 ar:{brand:'AQ · مساحة الكاتب',desc:'اكتب ونسّق وراجع قبل الإرسال.',ready:'الحفظ التلقائي على هذا الجهاز',pending:'جارٍ حفظ المسودة…',saved:'حُفظت المسودة على هذا الجهاز',error:'تعذّر حفظ المسودة. أعد المحاولة قبل المغادرة.',invalid:'النص طويل جداً؛ لم تُحفظ التعديلات الأخيرة.',empty:'أضف عنواناً أو نصاً للحفظ.',required:'اكتب نص المقال قبل الإرسال.',shortcut:'Ctrl / ⌘ + S للحفظ'},
 nl:{brand:'AQ · Schrijversruimte',desc:'Schrijf, maak op en bekijk vóór indiening.',ready:'Automatisch opslaan op dit apparaat',pending:'Concept wordt opgeslagen…',saved:'Concept op dit apparaat opgeslagen',error:'Opslaan is mislukt. Probeer opnieuw vóór je vertrekt.',invalid:'De tekst is te lang; laatste wijzigingen zijn niet opgeslagen.',empty:'Voeg een titel of tekst toe om op te slaan.',required:'Schrijf de tekst voordat je het artikel indient.',shortcut:'Ctrl / ⌘ + S om op te slaan'},
 en:{brand:'AQ · Writer workspace',desc:'Write, format and review before submission.',ready:'Auto-save on this device',pending:'Saving draft…',saved:'Draft saved on this device',error:'Could not save. Try again before leaving.',invalid:'Text is too long; latest changes were not saved.',empty:'Add a title or text to save.',required:'Write the article before submitting.',shortcut:'Ctrl / ⌘ + S to save'},
 tr:{brand:'AQ · Yazar alanı',desc:'Yazın, biçimlendirin ve göndermeden önce inceleyin.',ready:'Bu cihazda otomatik kayıt',pending:'Taslak kaydediliyor…',saved:'Taslak bu cihazda kaydedildi',error:'Kaydedilemedi. Ayrılmadan önce tekrar deneyin.',invalid:'Metin çok uzun; son değişiklikler kaydedilmedi.',empty:'Kaydetmek için başlık veya metin ekleyin.',required:'Göndermeden önce makale metnini yazın.',shortcut:'Kaydetmek için Ctrl / ⌘ + S'}
};
const workflow=()=>studioWorkflowCopy[currentLang]||studioWorkflowCopy.ar;
function studioStatus(kind,at){const s=state.volunteer;if(!s.status)return;s.saveKind=kind;s.savedAt=at||null;const c=workflow();s.status.dataset.saveState=kind;const text=c[kind]+(kind==='saved'&&at?' · '+new Intl.DateTimeFormat(currentLang,{hour:'2-digit',minute:'2-digit'}).format(new Date(at)):'');if(s.status.textContent!==text)s.status.textContent=text;}

function createSpace(role,workspace,labels,identity,logout){
 workspace.classList.add('aq-workspace');
 const shell=node('div','aq-workspace-shell'),nav=node('aside','aq-workspace-nav'),content=node('div','aq-workspace-content'),links=node('nav','aq-workspace-links'),ident=node('div','aq-workspace-identity'),top=node('div','aq-workspace-top'),heading=node('h2');
 const name=node('strong'),sub=node('small');ident.append(name,sub);
 const menu=button(9,()=>{let open=nav.classList.toggle('is-open');menu.setAttribute('aria-expanded',String(open))},'aq-workspace-menu');menu.setAttribute('aria-expanded','false');
 const mobileBar=node('div','aq-workspace-mobilebar');mobileBar.append(ident,menu);nav.append(mobileBar,links);content.append(top);top.append(heading);shell.append(nav,content);workspace.prepend(shell);
 const panes={},buttons={};let current=Object.keys(labels)[0];
 function open(key){
  if(!panes[key])return;if(role==='volunteer'&&current==='editor'&&key!=='editor'&&state.volunteer.dirty&&!save('volunteer'))return;current=key;if(role==='volunteer')workspace.dataset.studioOpen=String(key==='editor');Object.entries(panes).forEach(([k,p])=>{p.hidden=k!==key;buttons[k].setAttribute('aria-current',k===key?'page':'false')});label(heading,labels[key]);nav.classList.remove('is-open');menu.setAttribute('aria-expanded','false');top.dataset.pane=key;if(key==='list')renderDrafts(role);if(role==='admin'&&key==='glossary')document.dispatchEvent(new Event('aq:glossary-open'));
 }
 for(const [key,i] of Object.entries(labels)){let p=node('section','aq-workspace-pane');p.dataset.pane=key;content.append(p);panes[key]=p;let b=button(i,()=>{if(role==='volunteer'&&key==='editor'&&current!=='editor')fresh(role);else open(key)},'aq-workspace-link');b.dataset.nav=key;links.append(b);buttons[key]=b}
 if(logout)nav.append(logout);
 const s={role,workspace,panes,open,top,heading,refresh(){const info=identity();name.textContent=info[0];sub.textContent=info[1];},get current(){return current}};
 spaces[role]=s;s.refresh();open(current);
 return s;
}
function mount(role,space,key,el){if(el&&el.parentElement!==space.panes[key])space.panes[key].append(el)}
const admin=$('adminWorkspace'),vol=$('volunteerWorkspace');
const adminPanel=$('articleForm').closest('.panel'),manager=$('adminArticleManager'),members=$('volunteerManagementPanel');
const a=createSpace('admin',admin,{list:0,editor:1,members:2,conditions:3,reviews:4,alerts:5,glossary:39},()=>[tr(10),tr(38)],$('adminLogout').parentElement);
mount('admin',a,'glossary',$('aqGlossaryAdmin'));mount('admin',a,'list',manager);mount('admin',a,'editor',adminPanel);mount('admin',a,'members',members);
const oldColumns=admin.querySelector('.two-col');if(oldColumns&&!oldColumns.children.length)oldColumns.remove();
const vForm=$('volunteerArticleForm'),vWrap=node('div','panel'),vHeading=vForm.previousElementSibling;
vWrap.append(vForm);if(vHeading?.matches('h3'))vHeading.remove();
const v=createSpace('volunteer',vol,{list:6,editor:7,profile:8},()=>[$('volunteerWelcomeName').textContent||tr(8),tr(11)],$('volunteerLogout').parentElement);
const listDescription=node('p','aq-document-description');v.panes.list.prepend(listDescription);const vArticles=vol.querySelector('.aq-volunteer-articles');$('volunteerWelcome').hidden=true;mount('volunteer',v,'list',vArticles);mount('volunteer',v,'editor',vWrap);
const expiry=$('volunteerExpiry');v.panes.profile.append(expiry);
function attachDynamic(){
 if(!admin.classList.contains('hidden')){
  mount('admin',a,'conditions',$('aqConditionsEditor'));
  mount('admin',a,'reviews',$('aqReviewQueue')?.closest('.panel'));
  mount('admin',a,'alerts',admin.querySelector('.aq-push-admin'));
 }
 // Hide review queue from unauthenticated page until it is moved under the authenticated workspace.
 const outside=$('aqReviewQueue')?.closest('.panel');if(outside&&!admin.contains(outside))outside.hidden=admin.classList.contains('hidden');
 if(outside&&admin.contains(outside))outside.hidden=false;
 mount('volunteer',v,'profile',$('aqVolunteerProfile'));
 a.refresh();v.refresh();
}
new MutationObserver(attachDynamic).observe(admin,{childList:true,attributes:true,attributeFilter:['class']});
new MutationObserver(attachDynamic).observe(vol,{childList:true,attributes:true,attributeFilter:['class']});attachDynamic();
for(const [role,s] of Object.entries(spaces)){let wasHidden=s.workspace.classList.contains('hidden');new MutationObserver(()=>{let hidden=s.workspace.classList.contains('hidden');if(hidden!==wasHidden){wasHidden=hidden;if(!hidden){s.open('list');void activateDrafts(role);}else {save(role);clearPrivateForm(role);}}s.refresh()}).observe(s.workspace,{attributes:true,attributeFilter:['class']})}
const editorFields={
 admin:['articleId','articleTitle','articleSubtitle','articleAuthor','articleCredentials','articleCategory','articleLegalArea','articleLegalBranch','articleLegalSubject','articleLang','articleBody','articleSource','articleSources','articleSeriesTitle','articleSeriesPosition','articlePublished'],
 volunteer:['volunteerEditId','volunteerArticleTitle','volunteerArticleSubtitle','volunteerArticleCredentials','volunteerArticleCategory','volunteerLegalArea','volunteerLegalBranch','volunteerLegalSubject','volunteerArticleLang','volunteerArticleBody','volunteerArticleSource','volunteerArticleSources']
};
function field(form,id,idx,tag='input',before=null){let wrap=node('div','form-row full'),l=label(node('label'),idx),c=node(tag,'field');l.htmlFor=c.id=id;if(tag==='input')c.maxLength=180;else{c.maxLength=11000;c.rows=3}wrap.append(l,c);if(before)form.insertBefore(wrap,before);else form.append(wrap);return c}
const aForm=$('articleForm');
const publishFlag=$('articlePublished');publishFlag.closest('.form-row').hidden=true;
const adminSave=aForm.querySelector('button[type=submit]');adminSave.removeAttribute('data-i18n');label(adminSave,35);
const adminPublish=button(36,()=>{if(!aForm.reportValidity())return;const was=publishFlag.checked;publishFlag.checked=true;aForm.requestSubmit(adminSave);publishFlag.checked=was},'btn aq-workspace-primary');
adminSave.parentElement.insertBefore(adminPublish,adminSave.nextSibling);

field(aForm,'articleSubtitle',20,'input',$('articleCategory').closest('.form-row'));
field(aForm,'articleAuthor',21,'input',$('articleCategory').closest('.form-row'));
field(aForm,'articleSources',22,'textarea',$('articlePublished').closest('.form-row'));
field(vForm,'volunteerArticleSubtitle',20,'input',$('volunteerArticleCategory').closest('.form-row'));
field(vForm,'volunteerArticleSources',22,'textarea',vForm.querySelector('button[type=submit]').closest('.form-row'));
let vid=node('input');vid.type='hidden';vid.id='volunteerEditId';vForm.prepend(vid);
const vLegal={};
for(const [key,id,labelText] of [['category','volunteerLegalArea','articleLegalArea'],['branch','volunteerLegalBranch','articleLegalBranch'],['subject','volunteerLegalSubject','articleLegalSubject']]){
 const original=$(labelText).closest('.form-row'),clone=original.cloneNode(true),select=clone.querySelector('select');select.id=id;clone.querySelector('label').htmlFor=id;vForm.insertBefore(clone,$('volunteerArticleBody').closest('.form-row'));vLegal[key]=select;select.addEventListener('change',()=>syncLegalOptions(vLegal,true))
}
syncLegalOptions(vLegal,true);
$('volunteerArticleCategory').addEventListener('change',()=>{const category=$('volunteerArticleCategory').value;if(category==='undocumented')vLegal.category.value='undocumented';else if(vLegal.category.value==='undocumented')vLegal.category.value='all';syncLegalOptions(vLegal,true)});
vLegal.category.addEventListener('change',()=>{if(vLegal.category.value==='undocumented')$('volunteerArticleCategory').value='undocumented'});

const prefix=role=>'aq.workspace.drafts.v1:'+location.origin+':'+role+':';
function read(role){try{return JSON.parse(localStorage.getItem(state[role].key)||'[]')}catch{return[]}}
function snapshot(role){return Object.fromEntries(editorFields[role].map(id=>[id,$(id).type==='checkbox'?$(id).checked:$(id).value]))}
function hasText(role,data){return Boolean((data[role==='admin'?'articleTitle':'volunteerArticleTitle']||'').trim()||(data[role==='admin'?'articleBody':'volunteerArticleBody']||'').trim())}
function storageWrite(role,rows){try{localStorage.setItem(state[role].key,JSON.stringify(rows));return true}catch{return false}}
function save(role,force=false){const s=state[role];if(!s.active||!s.key)return !s.dirty;if(!force&&!s.dirty)return true;
 if(role==='volunteer'&&$('volunteerArticleBody').dataset.aqInvalid==='true'){studioStatus('invalid');return false;}
 const values=snapshot(role);if(!hasText(role,values)){if(role==='volunteer'){s.dirty=false;studioStatus('empty')}return true;}
 const id=s.draftId||(s.draftId=(crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)));let rows=read(role).filter(d=>d.id!==id);const at=new Date().toISOString();rows.unshift({id,values,at});const ok=storageWrite(role,rows);if(ok)s.dirty=false;
 if(role==='volunteer')studioStatus(ok?'saved':'error',ok?at:null);else s.status.textContent=ok?tr(15)+' · '+new Date(at).toLocaleTimeString(document.documentElement.lang,{hour:'2-digit',minute:'2-digit'}):tr(30);renderDrafts(role);return ok;}

function restore(role,d){const s=state[role];if(!s.active)return;s.draftId=d.id;s.dirty=false;if(role==='admin'){const article=articles.find(a=>a.id===String(d.values.articleId));$('articleSeriesTitle').value=article?.seriesTitle||'';$('articleSeriesPosition').value=article?.seriesPosition??'';$('articleCredentials').value=article?.authorCredentials||'';}else{const article=volunteerArticles.rows.find(a=>String(a.id)===String(d.values.volunteerEditId));$('volunteerArticleCredentials').value=article?.author_credentials||'';}for(const [id,value] of Object.entries(d.values)){if(!$(id)||!editorFields[role].includes(id))continue;if($(id).type==='checkbox')$(id).checked=!!value;else $(id).value=value;if(id==='articleLegalArea'||id==='articleLegalBranch')syncLegalOptions(articleEditor,true);if(id==='volunteerLegalArea'||id==='volunteerLegalBranch')syncLegalOptions(vLegal,true)}spaces[role].open('editor');if(role==='volunteer')studioStatus('saved',d.at);else s.status.textContent=tr(15)+' · '+new Date(d.at).toLocaleString(document.documentElement.lang)}
function clearPrivateForm(role){let s=state[role];if(!s)return;clearTimeout(s.timer);s.active=false;s.key=null;s.draftId=null;s.dirty=false;s.status.textContent='';if(role==='volunteer'){s.saveKind='ready';s.savedAt=null;}(role==='admin'?aForm:vForm).reset();if(role==='admin')$('articleId').value='';else $('volunteerEditId').value='';renderDrafts(role)}
async function activateDrafts(role){const s=state[role];let client=role==='admin'?db:volunteerDb;const {data}=await client?.auth.getSession()||{};if(!data?.session?.user?.id||spaces[role].workspace.classList.contains('hidden'))return;s.key=prefix(role)+data.session.user.id;s.active=true;renderDrafts(role);const draft=read(role)[0];if(draft&&!hasText(role,snapshot(role))){restore(role,draft);spaces[role].open('list')}}
const dashboardCopy={
 ar:{draftNote:'مسودات محفوظة على هذا الجهاز فقط.',draftStatus:'مسودة محلية',description:'تابع مقالاتك من المسودة إلى النشر.',document:'مقال',view:'عرض المقال',delete:'حذف المسودة'},
 nl:{draftNote:'Concepten zijn alleen op dit apparaat opgeslagen.',draftStatus:'Lokaal concept',description:'Volg je artikelen van concept tot publicatie.',document:'Artikel',view:'Artikel bekijken',delete:'Concept verwijderen'},
 en:{draftNote:'Drafts are saved on this device only.',draftStatus:'Local draft',description:'Follow your articles from draft to publication.',document:'Article',view:'View article',delete:'Delete draft'},
 tr:{draftNote:'Taslaklar yalnızca bu cihazda saklanır.',draftStatus:'Yerel taslak',description:'Makalelerinizi taslaktan yayına kadar takip edin.',document:'Makale',view:'Makaleyi göster',delete:'Taslağı sil'}
};
const dashCopy=()=>dashboardCopy[document.documentElement.lang]||dashboardCopy.ar;
listDescription.textContent=dashCopy().description;
const docIcon=()=>{const el=node('span','aq-doc-icon');el.setAttribute('aria-hidden','true');el.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h8l4 4v14H6zM14 3v5h4M9 12h6M9 16h6"/></svg>';return el};
const actionMenu=()=>{const menu=node('details','aq-row-actions'),summary=node('summary'),body=node('div','aq-volunteer-actions');summary.textContent='⋯';summary.setAttribute('aria-label',tr(25));menu.append(summary,body);return{menu,body}};
function renderDrafts(role){
 const s=state[role];if(!s?.draftList)return;s.draftList.replaceChildren();let rows=s.active?read(role):[];
 if(role==='volunteer'){const help=node('p','aq-local-drafts-note');help.textContent=dashCopy().draftNote;s.draftList.append(help)}
 if(!rows.length){s.draftList.append(label(node('p','aq-list-empty'),23));return}
 for(let d of rows){
  if(role!=='volunteer'){let row=node('div','aq-draft-row'),title=node('div');title.textContent=(d.values.articleTitle||tr(13))+' · '+new Date(d.at).toLocaleDateString(document.documentElement.lang);row.append(title,button(24,()=>restore(role,d)));s.draftList.append(row);continue;}
  const row=node('article','aq-draft-row aq-volunteer-document'),main=node('div','aq-document-main'),title=node('h4'),meta=node('div','aq-volunteer-meta'),badge=node('span','aq-review-status'),date=node('time'),actions=node('div','aq-document-actions');
  title.dir='auto';title.textContent=d.values.volunteerArticleTitle||tr(13);badge.dataset.status='draft';badge.textContent=dashCopy().draftStatus;date.dateTime=d.at;date.textContent=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium'}).format(new Date(d.at));meta.append(badge,date);main.append(title,meta);
  const resume=button(24,()=>restore(role,d),'btn secondary small aq-document-primary');const {menu,body}=actionMenu();body.append(button(34,()=>deleteLocalDraft(role,d),'btn danger small'));actions.append(resume,menu);row.append(docIcon(),main,actions);s.draftList.append(row);
 }
}
function deleteLocalDraft(role,d){const s=state[role];if(!s.active||!s.key||!window.confirm(t('draftDeleteConfirm')))return;if(!storageWrite(role,read(role).filter(row=>row.id!==d.id))){window.alert(t('draftDeleteError'));return;}if(s.draftId===d.id){clearTimeout(s.timer);s.timer=null;s.draftId=null;s.dirty=false;vForm.reset();$('volunteerEditId').value='';syncLegalOptions(vLegal,true);studioStatus('ready');}renderDrafts(role);}
function fresh(role){if(role==='volunteer'&&!save(role))return;else if(role!=='volunteer')save(role);const s=state[role];s.draftId=null;s.dirty=false;(role==='admin'?aForm:vForm).reset();if(role==='admin'){$('articleId').value='';setEditorClassification()}else{$('volunteerEditId').value='';syncLegalOptions(vLegal,true)}s.status.textContent='';if(role==='volunteer')studioStatus('ready');spaces[role].open('editor')}
function preview(role){if(role==='volunteer'&&$('volunteerArticleBody').dataset.aqInvalid==='true'){studioStatus('invalid');vForm.querySelector('.aq-rich-editor').focus();return;}let d=node('dialog','aq-editor-preview'),bar=node('div','actions'),body=node('div','aq-preview-copy');let values=snapshot(role),p=role==='admin'?'article':'volunteerArticle';let title=node('h2');title.textContent=values[p+'Title'];let subtitle=node('p');subtitle.textContent=values[p+'Subtitle'];let by=node('p');by.textContent=role==='admin'?values.articleAuthor:$('volunteerWelcomeName').textContent;let text=node('div');text.className='aq-formatted-body';AQArticleFormat.paint(text,values[p+'Body']);body.dir=values[p+'Lang']==='ar'?'rtl':'ltr';body.lang=values[p+'Lang'];const credentials=node('p','aq-author-credentials');credentials.textContent=values[p+'Credentials']||'';body.append(title,subtitle,by);if(credentials.textContent)body.append(credentials);body.append(text);for(let link of [values[p+'Source'],...(values[p+'Sources']||'').split('\n')]){if(!link)continue;let url=safeHttpUrl(link.trim());if(url){let a=node('a');a.textContent=link;a.href=url;a.target='_blank';a.rel='noopener noreferrer';body.append(a)}}bar.append(button(17,()=>body.classList.add('mobile')),button(18,()=>body.classList.remove('mobile')),button(19,()=>d.close()));d.append(bar,body);document.body.append(d);d.addEventListener('close',()=>d.remove(),{once:true});d.showModal()}
const richEditors=[];
function installRichEditor(field,form,language){
 const studio=form.id==='volunteerArticleForm';
 const api=AQArticleFormat,toolbar=node('div','aq-rich-toolbar'),edit=node('div','aq-rich-editor'),notice=node('p','aq-rich-error');edit.contentEditable='true';edit.setAttribute('role','textbox');edit.setAttribute('aria-multiline','true');edit.setAttribute('aria-label','Article text');notice.setAttribute('role','status');
 const canvas=node('div','aq-writing-canvas'),paper=node('div','aq-writing-paper'),footer=node('div','aq-writing-counter'),count=node('span'),canvasTag=node('span');
 if(studio){toolbar.setAttribute('role','toolbar');canvas.append(toolbar,paper,footer);paper.append(edit,notice);footer.append(canvasTag,count);field.before(canvas);}else field.before(toolbar,edit,notice);field.classList.add('aq-rich-source');field.tabIndex=-1;field.setAttribute('aria-hidden','true');field.required=false;
 const descriptor=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value');let syncing=false,invalid=false,lastRange=null;
 const setDir=()=>{edit.dir=language.value==='ar'?'rtl':'ltr';edit.lang=language.value;};
 const render=()=>{api.paint(edit,descriptor.get.call(field));setDir();lastRange=null;invalid=false;delete field.dataset.aqInvalid;notice.textContent='';if(studio)updateCount();};
 Object.defineProperty(field,'value',{get(){return descriptor.get.call(this)},set(v){descriptor.set.call(this,v);if(!syncing)render();},configurable:true});
 const copy={ar:['فقرة','عنوان 2','عنوان 3','عريض','مائل','تسطير','قائمة','ترقيم','اقتباس','رابط','صورة','تراجع','إعادة','رابط HTTPS','وصف الصورة','تجاوز المقال الحد المسموح.','نص المقال'],nl:['Alinea','Kop 2','Kop 3','Vet','Cursief','Onderstrepen','Lijst','Nummering','Citaat','Link','Afbeelding','Ongedaan','Opnieuw','HTTPS-link','Afbeeldingsbeschrijving','Artikel is te lang.','Artikeltekst'],en:['Paragraph','Heading 2','Heading 3','Bold','Italic','Underline','List','Numbered list','Quote','Link','Image','Undo','Redo','HTTPS link','Image description','Article is too long.','Article text'],tr:['Paragraf','Başlık 2','Başlık 3','Kalın','İtalik','Altı çizili','Liste','Numaralı liste','Alıntı','Bağlantı','Görsel','Geri al','Yinele','HTTPS bağlantı','Görsel açıklaması','Makale çok uzun.','Makale metni']};
 const labels=()=>copy[currentLang]||copy.ar;
 const studioCopy={ar:['ابدأ كتابة مقالك هنا…','مساحة الكتابة','كلمة','أدوات التحرير','اكتب مقالك'],nl:['Begin hier met schrijven…','Schrijfruimte','woorden','Bewerkingswerkbalk','Schrijf je artikel'],en:['Start writing your article…','Writing space','words','Formatting toolbar','Write your article'],tr:['Makalenizi burada yazmaya başlayın…','Yazma alanı','kelime','Biçimlendirme araçları','Makalenizi yazın']};
 const studioLabels=()=>studioCopy[currentLang]||studioCopy.ar;
 function updateCount(){const l=studioLabels(),text=edit.innerText.trim();let n=0;if(text){try{n=[...new Intl.Segmenter(language.value,{granularity:'word'}).segment(text)].filter(x=>x.isWordLike).length}catch{n=text.split(/\s+/u).length}}const numeral=new Intl.NumberFormat(currentLang).format(n),plural=new Intl.PluralRules(currentLang).select(n);count.textContent=currentLang==='ar'?(n===1?'كلمة واحدة':n===2?'كلمتان':numeral+' '+(plural==='few'?'كلمات':'كلمة')):numeral+' '+(n===1&&currentLang==='nl'?'woord':n===1&&currentLang==='en'?'word':l[2]);}
 const remember=()=>{const sel=getSelection();if(sel?.rangeCount&&edit.contains(sel.anchorNode)&&edit.contains(sel.focusNode))lastRange=sel.getRangeAt(0).cloneRange()};
 if(studio){edit.addEventListener('keyup',remember);edit.addEventListener('pointerup',remember);document.addEventListener('selectionchange',remember);}

 const sync=()=>{try{const nodes=api.fromDom(edit);const formatted=!!edit.querySelector('h2,h3,b,strong,i,em,u,ul,ol,blockquote,a,img');const value=formatted?api.encode(nodes):edit.innerText.trim()?edit.innerText:'';if(value.length>30000)throw Error();syncing=true;descriptor.set.call(field,value);syncing=false;invalid=false;edit.removeAttribute('aria-invalid');notice.textContent='';if(studio)delete field.dataset.aqInvalid;field.dispatchEvent(new Event('input',{bubbles:true}));if(studio){updateCount();remember();}}catch{invalid=true;notice.textContent=labels()[15];if(studio){field.dataset.aqInvalid='true';state.volunteer.dirty=true;studioStatus('invalid');}}};
 edit.addEventListener('input',sync);edit.addEventListener('paste',e=>{e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));sync();});edit.addEventListener('drop',e=>e.preventDefault());
 form.addEventListener('submit',e=>{if(invalid||!field.value.trim()){e.preventDefault();e.stopImmediatePropagation();if(studio&&!invalid){notice.textContent=workflow().required;edit.setAttribute('aria-invalid','true');}edit.focus();}},true);form.addEventListener('reset',()=>queueMicrotask(render));language.addEventListener('change',setDir);
 const commands=[['formatBlock','p'],['formatBlock','h2'],['formatBlock','h3'],['bold'],['italic'],['underline'],['insertUnorderedList'],['insertOrderedList'],['formatBlock','blockquote'],['link'],['image'],['undo'],['redo']];
 const buttons=commands.map(([command,value],i)=>{const b=node('button');b.type='button';b.dataset.aqRichCommand=command+(value?'-'+value:'');b.addEventListener('mousedown',e=>e.preventDefault());b.onclick=()=>{edit.focus();if(studio&&lastRange&&edit.contains(lastRange.commonAncestorContainer)){const sel=getSelection();sel.removeAllRanges();sel.addRange(lastRange);} if(command==='link'){const href=api.url(prompt(labels()[13])||'');if(!href)return;document.execCommand('createLink',false,href)}else if(command==='image'){const src=api.url(prompt(labels()[13]+' (aq-law.nl)')||'',true);if(!src)return;const alt=prompt(labels()[14])||'';if(!alt.trim())return;const img=node('img');img.src=src;img.alt=alt;document.execCommand('insertHTML',false,img.outerHTML)}else document.execCommand(command,false,value||null);sync();};if(studio){b.classList.add('aq-tool-button');if([0,3,6,9,11].includes(i))b.classList.add('aq-tool-group-start');}toolbar.append(b);return b});
 const iconShapes=['<span class="aq-tool-type">¶</span>','<span class="aq-tool-type">H<sub>2</sub></span>','<span class="aq-tool-type">H<sub>3</sub></span>','<b>B</b>','<i>I</i>','<u>U</u>',
  '<svg viewBox="0 0 24 24"><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/><path d="M9 6h11M9 12h11M9 18h11"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M3 4h1v4M3 11c0-2 3-2 3 0 0 1-3 2-3 3h3M3 17h3l-2 2c2-1 3 2-1 2"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M5 6h6v7H5zM5 13c4 0 5-2 5-6M15 6h6v7h-6zM15 13c4 0 5-2 5-6"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M10 13l4-4M7 16l-2 2a4 4 0 0 0 6 6l4-4a4 4 0 0 0 0-6M17 8l2-2a4 4 0 0 0-6-6l-4 4a4 4 0 0 0 0 6" transform="translate(0 1) scale(.9)"/></svg>',
  '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="8" cy="9" r="1.7"/><path d="M4 17l5-5 4 4 3-3 5 5"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M9 4L4 9l5 5M4 9h10a6 6 0 0 1 0 12"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M15 4l5 5-5 5M20 9H10a6 6 0 0 0 0 12"/></svg>'];
 const helpCopy={ar:['دليل الأدوات','حدّد النص ثم اضغط أداة التنسيق. يمكنك التراجع عن التعديل أو معاينة المقال قبل إرساله.'],nl:['Hulp bij de werkbalk','Selecteer tekst en kies opmaak. Je kunt wijzigingen ongedaan maken of het artikel bekijken voordat je het indient.'],en:['Toolbar help','Select text, then choose a formatting tool. Undo changes or preview the article before submitting.'],tr:['Araç çubuğu yardımı','Metni seçin, sonra biçimlendirme aracını kullanın. Değişiklikleri geri alabilir veya göndermeden önce önizleyebilirsiniz.']};
 let help=null;if(studio){help=node('button','aq-tool-button aq-tool-help');help.type='button';help.textContent='?';help.addEventListener('click',()=>{const l=helpCopy[currentLang]||helpCopy.ar,d=node('dialog','aq-studio-help-dialog'),title=node('h3'),instructions=node('p'),grid=node('div','aq-studio-tools-guide');title.textContent=l[0];instructions.textContent=l[1];commands.forEach((_,i)=>{const item=node('div'),icon=node('span'),txt=node('span');icon.innerHTML=iconShapes[i];txt.textContent=labels()[i];item.append(icon,txt);grid.append(item)});d.append(title,instructions,grid,button(19,()=>d.close(),'btn secondary'));document.body.append(d);d.addEventListener('close',()=>{d.remove();help.focus()},{once:true});d.showModal()});toolbar.append(help);}
 function pressed(){if(!studio)return;const sel=getSelection();if(!sel?.rangeCount||!edit.contains(sel.anchorNode))return;let block='';try{block=String(document.queryCommandValue('formatBlock')).toLowerCase().replace(/[<>]/g,'');}catch{};buttons.forEach((b,i)=>{const [cmd,value]=commands[i];if(i>8)return;let on=false;try{on=cmd==='formatBlock'?block===value:document.queryCommandState(cmd)}catch{}b.setAttribute('aria-pressed',String(on));});}
 if(studio){document.addEventListener('selectionchange',pressed);edit.addEventListener('input',pressed);toolbar.addEventListener('click',()=>queueMicrotask(pressed));}
 const translate=()=>{buttons.forEach((b,i)=>{if(studio)b.innerHTML=iconShapes[i];else b.textContent=labels()[i];b.setAttribute('aria-label',labels()[i]);b.title=labels()[i];});edit.setAttribute('aria-label',labels()[16]);if(studio){const l=studioLabels();edit.dataset.placeholder=l[0];toolbar.setAttribute('aria-label',l[3]);if(help){help.setAttribute('aria-label',(helpCopy[currentLang]||helpCopy.ar)[0]);help.title=(helpCopy[currentLang]||helpCopy.ar)[0];}canvasTag.textContent=l[1];updateCount();}setDir();};richEditors.push(translate);new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});render();translate();
}
for(const [role,s] of Object.entries(spaces)){
 let f=role==='admin'?aForm:vForm,st=state[role],actions=node('div','actions form-row full');st.status=node('div','aq-draft-status');st.status.setAttribute('aria-live','polite');actions.append(button(14,()=>save(role,true)),button(16,()=>preview(role)),st.status);f.insertBefore(actions,f.querySelector('button[type=submit]').closest('.form-row'));
 if(role==='admin'){const newBtn=button(12,()=>fresh(role),'btn aq-workspace-primary');s.top.append(newBtn);}
 let draftList=node('section','panel');st.draftList=draftList;draftList.hidden=true;s.panes.list.prepend(draftList);
 let tabs=node('div','aq-status-tabs'),filter=role==='admin'?$('aqAdminArticleStatus'):$('volunteerArticlesFilter'),orig=role==='admin'?manager:vArticles;
 for(const [value,i] of [['all',26],['draft',13],['pending_review',27],['published',28],['rejected',29],['withdrawn',40]]){let b=button(i,()=>{Array.from(tabs.children).forEach(x=>x.setAttribute('aria-pressed',String(x===b)));let local=value==='draft';draftList.hidden=!local;orig.hidden=local;if(local)renderDrafts(role);else{filter.value=value;filter.dispatchEvent(new Event('change',{bubbles:true}))}},'');b.setAttribute('aria-pressed',String(value==='all'));tabs.append(b)}
 s.panes.list.prepend(tabs);if(role==='volunteer')tabs.before(listDescription);
 filter.addEventListener('change',()=>{if(!draftList.hidden)return;for(const [i,val] of ['all','draft','pending_review','published','rejected','withdrawn'].entries())tabs.children[i].setAttribute('aria-pressed',String(filter.value===val))});
 if(role==='admin') $('aqAdminArticleReset').addEventListener('click',()=>tabs.children[0].click());
 const changed=()=>{st.dirty=true;if(role==='volunteer')studioStatus($('volunteerArticleBody').dataset.aqInvalid==='true'?'invalid':'pending');clearTimeout(st.timer);st.timer=setTimeout(()=>save(role),500)};
 f.addEventListener('input',changed);f.addEventListener('change',changed);
 f.addEventListener('reset',()=>{clearTimeout(st.timer)});
 const tbody=$(role==='admin'?'articleBody':'volunteerArticleBody');
 installRichEditor(tbody,f,$(role==='admin'?'articleLang':'volunteerArticleLang'));
 if(role==='volunteer'){
  f.classList.add('aq-writing-studio');
  const intro=node('section','aq-studio-intro'),brand=node('span','aq-studio-brand'),heading=node('h3'),desc=node('p'),mark=node('span','aq-studio-mark');mark.textContent='AQ';intro.append(brand,heading,desc,mark);
  const titleRow=$('volunteerArticleTitle').closest('.form-row');f.insertBefore(intro,titleRow);
  const text={ar:['استوديو التحرير','مساحة هادئة للكتابة والتنسيق ومراجعة المقال قبل إرساله.','عنوان واضح لمقالك','عنوان فرعي (اختياري)'],nl:['Redactiestudio','Een rustige ruimte om je artikel te schrijven, op te maken en te bekijken.','Een duidelijke titel','Ondertitel (optioneel)'],en:['Editorial studio','A quiet space to write, format and review your article.','A clear article title','Subtitle (optional)'],tr:['Editör stüdyosu','Makalenizi yazmak, biçimlendirmek ve incelemek için sakin bir alan.','Makaleniz için açık bir başlık','Alt başlık (isteğe bağlı)']};
  const studioText=()=>{const c=text[currentLang]||text.ar;const w=workflow();brand.textContent=w.brand;brand.dir=currentLang==='ar'?'rtl':'ltr';heading.textContent=c[0];desc.textContent=w.desc;$('volunteerArticleTitle').placeholder=c[2];$('volunteerArticleSubtitle').placeholder=c[3];studioStatus(st.saveKind||'ready',st.savedAt);};new MutationObserver(studioText).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});studioText();
  const submit=f.querySelector('button[type=submit]');actions.classList.add('aq-studio-actions');const tools=f.querySelector('.aq-writing-counter');tools.append(st.status);st.status.classList.add('aq-studio-live-status');const shortcut=node('span','aq-studio-shortcut');tools.append(shortcut);const hint=()=>shortcut.textContent=workflow().shortcut;new MutationObserver(hint).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});hint();f.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();save('volunteer',true)}});actions.querySelector('[data-aq-workspace-label="14"]').classList.add('aq-studio-save');const previewControl=actions.querySelector('[data-aq-workspace-label="16"]');previewControl.classList.add('aq-studio-preview');actions.prepend(previewControl);const submitRow=submit.closest('.form-row');submit.classList.add('aq-studio-submit');actions.append(submit);if(submitRow&&submitRow!==actions&&!submitRow.children.length)submitRow.remove();
 }


 if(!s.workspace.classList.contains('hidden'))void activateDrafts(role)
}

function collapseFields(form,ids,idx,before){
 const group=node('details','aq-editor-group form-row full'),summary=exLabel(node('summary'),idx),inside=node('div','aq-editor-fields');
 group.append(summary,inside);form.insertBefore(group,before);
 ids.forEach(id=>{const el=$(id);if(el)inside.append(el.closest('.form-row'))});
 group.addEventListener('invalid',()=>{group.open=true},true);
 return group;
}
for(const [f,pre,legal] of [[aForm,'article',['articleLegalArea','articleLegalBranch','articleLegalSubject']],[vForm,'volunteerArticle',['volunteerLegalArea','volunteerLegalBranch','volunteerLegalSubject']]]){
 const body=$(pre+'Body').closest('.form-row');
 if(f===vForm){
  const title=$(pre+'Title').closest('.form-row'),subtitle=$(pre+'Subtitle').closest('.form-row'),language=$(pre+'Lang').closest('.form-row');
  title.after(subtitle);language.classList.add('aq-studio-language');body.before(language);
  const meta=collapseFields(f,[pre+'Category',...legal,pre+'Credentials'],1,body.nextSibling);
  const metaSummary=meta.querySelector('summary');delete metaSummary.dataset.aqExtra;const metaLabels={ar:'التصنيف وبيانات الكاتب',nl:'Classificatie en auteursgegevens',en:'Classification and author details',tr:'Sınıflandırma ve yazar bilgileri'};const updateMeta=()=>metaSummary.textContent=metaLabels[currentLang]||metaLabels.ar;new MutationObserver(updateMeta).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});updateMeta();
  collapseFields(f,[pre+'Source',pre+'Sources'],2,meta.nextSibling);
 }else{
  collapseFields(f,[pre+'Category',...legal,pre+'Lang'],1,body);
  collapseFields(f,[pre+'Source',pre+'Sources'],2,body.nextSibling);
 }
}
const adminFilter=$('aqAdminFilterGroup'),searchRow=$('aqAdminArticleSearch').closest('.form-row'),filterStatus=$('aqAdminArticleStatus').closest('.form-row');
filterStatus.hidden=true;
const filterDetails=node('details','aq-advanced-filters'),filterSummary=exLabel(node('summary'),0),filterInside=node('div','aq-advanced-fields');
filterDetails.append(filterSummary,filterInside);adminFilter.append(filterDetails);
for(const id of ['aqAdminLegalArea','aqAdminLegalBranch','aqAdminLegalSubject','aqAdminArticleReset'])filterInside.append($(id).closest('.form-row'));
searchRow.classList.add('aq-quick-search');
$('volunteerArticlesFilter').closest('.form-row').hidden=true;
$('refreshVolunteerArticles').classList.add('aq-refresh');
const adminList=$('adminArticles'),volList=$('volunteerArticlesList');
const listHead=node('div','aq-editorial-table-head');for(const i of [3,4,5,6])listHead.append(exLabel(node('span'),i));listHead.append(node('span'));
adminList.before(listHead);
function decorateAdmin(){
 for(const row of adminList.querySelectorAll(':scope > .article-item:not(.aq-editorial-row)')){
  const article=articles.find(a=>String(a.id)===row.dataset.articleId);if(!article)continue;
  const title=row.querySelector('h3'),meta=row.querySelector('.article-meta'),menu=row.querySelector('.aq-row-actions');if(!title||!menu)continue;
  const main=node('div','aq-row-title'),author=node('span','aq-row-author'),date=node('span','aq-row-date'),status=node('span','aq-row-status'),small=node('small','aq-row-category');
  small.textContent=[articleCategoryName(article.category),article.language?.toUpperCase()].filter(Boolean).join(' · ');
  main.append(title,small);author.textContent=article.author_name||'—';if(article.authorCredentials){const c=node('small','aq-author-credentials');c.textContent=article.authorCredentials;c.dir='auto';author.append(c);}date.textContent=articleDate(article.updatedAt,true)||'—';date.title=articleDateLabel[document.documentElement.lang]+': '+date.textContent;
  status.textContent=t(article.status);status.dataset.status=article.status;
  const detail=node('details','aq-row-inspect'),summary=exLabel(node('summary'),7),body=node('div','aq-row-inspect-body');
  detail.append(summary,body);
  for(const child of [...row.children])if(child!==meta&&child!==menu)body.append(child);
  meta.hidden=true;menu.querySelector('summary').setAttribute('aria-label',tr(25));menu.querySelector('summary').textContent='⋯';
  menu.querySelector('.actions').prepend(detail);
  row.prepend(main,author,date,status,menu);row.classList.add('aq-editorial-row');
 }
 listHead.hidden=!adminList.querySelector('.aq-editorial-row');
}
vol.addEventListener('toggle',event=>{const target=event.target;if(target.matches?.('.aq-row-actions[open]'))for(const d of vol.querySelectorAll('.aq-row-actions[open]'))if(d!==target)d.open=false;},true);
function decorateVolunteer(){
 for(const [i,row] of [...volList.querySelectorAll(':scope > .article-item')].entries()){
  if(row.classList.contains('aq-editorial-row'))continue;
  const article=volunteerArticles.rows[i],title=row.querySelector('h4'),badge=row.querySelector('.aq-review-status');if(!title||!badge)continue;
  const main=node('div','aq-document-main'),line=node('div','aq-volunteer-meta'),actions=node('div','aq-document-actions'),{menu,body}=actionMenu();
  line.append(badge);
  if(article?.updated_at||article?.created_at){const d=node('time');d.dateTime=article.updated_at||article.created_at;d.textContent=new Intl.DateTimeFormat(document.documentElement.lang,{dateStyle:'medium'}).format(new Date(d.dateTime));d.title=articleDateLabel[document.documentElement.lang]+': '+d.textContent;line.append(d)}
  main.append(title,line);
  const edit=row.querySelector(':scope > [data-aq-volunteer-edit]');if(edit){edit.classList.add('aq-document-primary');actions.append(edit)}
  const detail=row.querySelector(':scope > details');if(detail&&!edit){const view=node('button','btn secondary small aq-document-primary');view.type='button';view.textContent=dashCopy().view;view.onclick=()=>{const dialog=node('dialog','aq-editor-preview aq-document-preview'),bar=node('div','actions'),reading=node('div','aq-preview-copy'),head=node('h2');head.textContent=title.textContent;head.dir='auto';const source=detail.querySelector('.aq-review-content');if(source)reading.append(head,source.cloneNode(true));else reading.append(head);reading.dir=article?.language==='ar'?'rtl':'ltr';bar.append(button(19,()=>dialog.close(),'btn secondary'));dialog.setAttribute('aria-label',dashCopy().view);dialog.append(bar,reading);document.body.append(dialog);dialog.addEventListener('close',()=>{dialog.remove();view.focus()},{once:true});dialog.showModal()};actions.append(view)}
  for(const child of [...row.children])if(!child.matches('.aq-review-reason'))body.append(child);
  actions.append(menu);row.prepend(docIcon(),main,actions);row.classList.add('aq-editorial-row','aq-volunteer-document');
 }
}
new MutationObserver(decorateAdmin).observe(adminList,{childList:true});
new MutationObserver(decorateVolunteer).observe(volList,{childList:true});
decorateAdmin();decorateVolunteer();

window.AQWorkspace={
 open:(role,key)=>spaces[role]?.open(key),
 beginEdit(role,id){save(role);const s=state[role];s.draftId=null;s.dirty=false;if(role==='volunteer')studioStatus('ready');spaces[role].open('editor')},
 submitted(role){const s=state[role];clearTimeout(s.timer);if(s.key&&s.draftId)storageWrite(role,read(role).filter(d=>d.id!==s.draftId));s.draftId=null;s.dirty=false;s.status.textContent='';if(role==='volunteer')studioStatus('ready');renderDrafts(role);spaces[role].open('list');spaces[role].panes.list.querySelector('.aq-status-tabs button')?.click()},
 sourceValues(id){return $(id).value.split('\n').map(x=>x.trim()).filter(Boolean)},
 editVolunteer(article){if(!['rejected','withdrawn'].includes(article.status))return;this.beginEdit('volunteer',article.id);$('volunteerEditId').value=article.id;$('volunteerArticleTitle').value=article.title;$('volunteerArticleSubtitle').value=article.subtitle||'';$('volunteerArticleCredentials').value=article.author_credentials||'';$('volunteerArticleBody').value=article.content;$('volunteerArticleLang').value=article.language;$('volunteerArticleCategory').value=article.category||'general';$('volunteerArticleSource').value=article.source_url||'';$('volunteerArticleSources').value=(article.source_urls||[]).join('\n');vLegal.category.value=article.legal_area||'all';syncLegalOptions(vLegal,true);vLegal.branch.value=article.legal_branch||'all';syncLegalOptions(vLegal,true);vLegal.subject.value=article.legal_subject||'all';syncLegalOptions(vLegal,true)},
 tr
};
function updateLang(){document.querySelectorAll('[data-aq-extra]').forEach(x=>x.textContent=ex(+x.dataset.aqExtra));document.querySelectorAll('[data-aq-workspace-label]').forEach(x=>x.textContent=tr(+x.dataset.aqWorkspaceLabel));a.refresh();v.refresh();listDescription.textContent=dashCopy().description;syncLegalOptions(vLegal,true);renderDrafts('admin');renderDrafts('volunteer')}
new MutationObserver(updateLang).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
$('volunteerLogout').addEventListener('click',event=>{const s=state.volunteer;if(s.dirty&&!save('volunteer')){const confirmText={ar:'لم تُحفظ التعديلات الأخيرة. هل تريد تسجيل الخروج دون حفظها؟',nl:'De laatste wijzigingen zijn niet opgeslagen. Toch uitloggen?',en:'The latest changes were not saved. Log out anyway?',tr:'Son değişiklikler kaydedilmedi. Yine de çıkış yapılsın mı?'};if(!window.confirm(confirmText[currentLang]||confirmText.ar)){event.preventDefault();event.stopImmediatePropagation();}}},true);
window.addEventListener('beforeunload',event=>{const s=state.volunteer;if(s.active&&s.dirty&&!save('volunteer')){event.preventDefault();event.returnValue='';}});
window.addEventListener('pagehide',()=>{for(const r of Object.keys(spaces))if(state[r]?.timer){clearTimeout(state[r].timer);save(r)}});
})();
