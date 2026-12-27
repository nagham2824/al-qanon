from pathlib import Path
import re,sys
base=Path(__file__).resolve().parents[1]
src=(base/'index.html').read_text()
adapter=(base/'tests/workspace-preview-adapter.js').read_text()
src=re.sub(r'<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>',lambda _: '<script>'+adapter+'</script>',src,count=1)
for name in ['aq-article-format.js','aq-requested-features.js','aq-requested-navigation.js','aq-alerts.js','aq-workspace.js']:
 src=re.sub(r'<script src="'+re.escape(name)+r'(?:\?[^"]*)?"></script>',lambda _:'<script>'+ (base/name).read_text()+'</script>',src)
for name in ['aq-requested-features.css','aq-workspace.css']:
 src=re.sub(r'<link[^>]*href="'+re.escape(name)+r'(?:\?[^"]*)?"[^>]*>',lambda _:'<style>'+(base/name).read_text()+'</style>',src)
# Remove any leftover remote script/link or service-worker fetch from the local offline prototype.
src=re.sub(r'<script[^>]+src="[^"]+"[^>]*>\s*</script>','',src)
src=re.sub(r'<link[^>]+href="https?://[^"]+"[^>]*>','',src)
src=src.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; img-src data: blob:; font-src data:; connect-src \'none\'; form-action \'none\'; base-uri \'none\'">',1)
# Explicit entry points into real forms. Only synthetic credentials are accepted by the adapter.
bar='''<div id="demoBanner" style="position:fixed;inset:auto 8px 8px;z-index:2147483640;padding:5px 8px;background:#142e40;color:#fff;border:1px solid #c9923e;border-radius:10px;display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;font:11px system-ui"><span>معاينة معزولة — بيانات تجريبية فقط</span><button id="demoAdmin" type="button">الإدارة</button><button id="demoVolunteer" type="button">المتطوع</button><button id="demoReader" type="button">القارئ</button><button id="demoHide" type="button">×</button></div><script>
document.getElementById('demoAdmin').onclick=()=>{showPage('admin');if(!isAdmin){document.getElementById('adminEmail').value='preview@example.invalid';document.getElementById('adminPassword').value='PreviewOnly!123';document.getElementById('adminLoginForm').requestSubmit()}};
document.getElementById('demoVolunteer').onclick=()=>{showPage('volunteer-login');if(!volunteerExpiresAt){document.getElementById('volunteerCode').value='AQ-DEMO234567';document.getElementById('volunteerPassword').value='PreviewOnly!123';document.getElementById('volunteerLoginForm').requestSubmit()}};
document.getElementById('demoReader').onclick=async()=>{if(!window.AQDemo||!window.AQ_PREVIEW_STORE)return;showPage('reader-account');if(!document.getElementById('aqReaderProfile').hidden)return;document.getElementById('aqReaderEmail').value='demo-reader-'+Date.now()+'@example.invalid';document.getElementById('aqReaderPassword').value='SyntheticOnly!123456';document.getElementById('aqReaderSignup').click();for(let i=0;i<80&&document.getElementById('aqReaderProfile').hidden;i++)await new Promise(r=>setTimeout(r,100));const {data:{session}}=await AQ_PREVIEW_STORE.auth.getSession();if(!session)return;await AQ_PREVIEW_STORE.from('reader_bookmarks').insert({article_id:901,user_id:session.user.id});await AQ_PREVIEW_STORE.from('reader_reading_history').upsert({article_id:901,user_id:session.user.id,last_read_at:new Date().toISOString()});await AQ_PREVIEW_STORE.stateWork(s=>{const rows=s.tables.article_reviews||=[];if(!rows.some(r=>r.user_id===session.user.id&&r.article_id===901))rows.push({id:crypto.randomUUID(),user_id:session.user.id,article_id:901,body:'تقييم تجريبي — مقال واضح ومفيد.',rating:4,status:'approved',created_at:new Date().toISOString(),review_revision:0})});document.getElementById('aqReaderName').value='قارئ تجريبي';document.getElementById('aqReaderProfileForm').requestSubmit()};
if(new URLSearchParams(location.search).get('reader-demo')==='1')document.getElementById('demoReader').click();
document.getElementById('demoHide').onclick=()=>document.getElementById('demoBanner').style.display='none';
</script>'''
src=src.replace('</body>',bar+'</body>')
Path(sys.argv[1]).write_text(src)
