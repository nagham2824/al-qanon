// Apply the approved palette to review output without altering source content or artwork.
import {readdir,readFile,writeFile} from 'node:fs/promises';
import {join,relative,dirname} from 'node:path';
const root='seo-deploy-preview';
async function files(dir){
 const out=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const path=join(dir,entry.name);
  if(entry.isDirectory())out.push(...await files(path));
  else if(entry.name.endsWith('.html')&&!['design-preview.html'].includes(entry.name)&&!entry.name.startsWith('google'))out.push(path);
 }
 return out;
}
function neutralize(hex){
 const h=hex.slice(1);if(![3,6].includes(h.length))return hex;
 const full=h.length===3?[...h].map(c=>c+c).join(''):h;
 const [r,g,b]=[0,2,4].map(i=>parseInt(full.slice(i,i+2),16));
 // Pale warm surfaces only. Dark navy, gold accents and artwork remain unchanged.
 if(r>=g&&g>=b&&r>=218&&g>=205&&b>=175&&r-b>=9&&r-b<=65)
  return r>=249?'#FFFFFF':'#F2F5F8';
 return hex;
}
function theme(css){
 return css.replace(/(background(?:-color)?\s*:\s*)([^;{}]+)/gi,(all,prop,value)=>{
  if(/url\(/i.test(value))return all;
  return prop+value.replace(/#[\da-f]{3,8}\b/gi,neutralize);
 });
}
for(const file of await files(root)){
 let html=await readFile(file,'utf8');
 if(file.endsWith('index.html')){
  // Read-only published snapshot is used only if the preview cannot reach the live public API.
  html=html.replace('  async function refreshArticles(){',`  async function loadPublishedPreviewSnapshot(){
    if(isAdmin||!['localhost','127.0.0.1'].includes(location.hostname)&&!location.hostname.endsWith('.vercel.app'))return false;
    try{
      const response=await fetch('/published-preview.json');if(!response.ok)return false;
      const rows=await response.json();if(!Array.isArray(rows))return false;
      articles=rows.filter(r=>r.status==='published').map(articleFromRow);
      articleLoadState='ready';renderArticles();
      const root=document.querySelector('#page-home .aq-latest-heading');
      if(root&&!root.querySelector('[data-snapshot]')){const note=document.createElement('small');note.dataset.snapshot='true';note.textContent=({ar:'نسخة المقالات وقت بناء المعاينة',nl:'Artikelen bij het bouwen van de preview',en:'Articles at preview build time',tr:'Önizleme oluşturulduğundaki makaleler'})[currentLang];root.append(note)}
      return true;
    }catch{return false}
  }
  async function refreshArticles(){`);
  html=html.replace("if(!db){articleLoadState='error';renderArticles();setStatus('adminSessionStatus'", "if(!db){if(await loadPublishedPreviewSnapshot())return;articleLoadState='error';renderArticles();setStatus('adminSessionStatus'");
  html=html.replace("if(error){console.error('Supabase articles error:');", "if(error){console.error('Supabase articles error:');");
  html=html.replace("if(error){console.error('Supabase articles error:',error);articleLoadState='error';", "if(error){if(await loadPublishedPreviewSnapshot())return;console.error('Supabase articles error:',error);articleLoadState='error';");
  html=html.replace('src="aq-law-hero.jpg"','src="aq-approved-architecture.webp"')
    .replace('alt="ميزان العدالة وطاحونة هوائية بجانب قناة هولندية"','alt=""');
 }
 html=html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,(_,a,css,b)=>a+theme(css)+b);
 const prefix=relative(dirname(file),root).replaceAll('\\','/');
 const asset=(prefix?prefix+'/':'')+'aq-visual';
 html=html.replace(/<\/head>/i,'<link rel="stylesheet" href="'+asset+'.css"></head>');
 html=html.replace(/<\/body>/i,'<script src="'+asset+'.js"></script><script src="'+(prefix?prefix+'/':'')+'aq-alerts.js"></script></body>');
 await writeFile(file,html);
}
