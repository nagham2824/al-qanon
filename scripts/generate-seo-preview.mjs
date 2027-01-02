// Preview-only generator. Run locally with SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY.
// Writes to seo-preview-output/ only; does not modify production files.
import { mkdir, writeFile, rm } from 'node:fs/promises';
import format from '../aq-article-format.js';
const base = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_PUBLISHABLE_KEY;
if (!base || !key || !/^https:\/\//.test(base)) throw Error('Set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY');
const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const plain = s => String(s ?? '').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
// Minimal safe inline Markdown: escape HTML first, then render **bold** and *emphasis*.
const inline = s => escape(s).replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/(?<!\*)\*([^*\n]+)\*(?!\*)/g,'<em>$1</em>');

// Render basic article Markdown safely, retaining headings and paragraphs.
// Escape all source text before inserting HTML.
const renderArticle = source => String(source ?? '').replace(/\r\n?/g,'\n').split(/\n{2,}/).map(block => {
  const lines=block.split('\n');
  return lines.map(line => {
    const heading=line.match(/^\s*(#{1,6})\s+(.+)$/);
    if (heading) {
      const level=Math.min(heading[1].length+1,6);
      return '<h'+level+'>'+inline(heading[2].trim())+'</h'+level+'>';
    }
    return line.trim() ? '<p>'+inline(line.trim())+'</p>' : '';
  }).join('\n');
}).join('\n');
const langs = new Set(['ar','nl','en','tr']);
const out = 'seo-preview-output';
await rm(out, { recursive:true, force:true });
await mkdir(out + '/articles', { recursive:true });
let rows = [], offset = 0;
while (true) {
  const url = new URL('/rest/v1/articles',base);
  url.searchParams.set('select','id,title,content,language,author_name,status,created_at,updated_at,series_title,series_position,author_credentials,subtitle,source_url,source_urls');
  url.searchParams.set('status','eq.published');
  url.searchParams.set('order','id.asc');
  url.searchParams.set('limit','500');
  url.searchParams.set('offset',String(offset));
  const response = await fetch(url,{headers:{apikey:key,Accept:'application/json'}});
  if (!response.ok) throw Error('Supabase request failed: '+response.status);
  const page = await response.json();
  if (!Array.isArray(page)) throw Error('Unexpected response');
  if (page.some(a => a.status !== 'published')) throw Error('Unexpected non-public article');
  rows.push(...page);
  if (page.length < 500) break;
  offset += page.length;
}
// Use only the same public source links already shown in the interactive article.
function publicSources(a){
  const values=[a.source_url,...(Array.isArray(a.source_urls)?a.source_urls:[])];
  const urls=new Set();
  for(const raw of values){
    if(typeof raw!=='string'||!raw.trim())continue;
    try{const u=new URL(raw.trim());if((u.protocol==='https:'||u.protocol==='http:')&&!u.username&&!u.password)urls.add(u.href);}catch{}
  }
  return [...urls];
}
const sourceHeadings={ar:'المصادر',nl:'Bronnen',en:'Sources',tr:'Kaynaklar'};
const links = [];
const seriesCopy = {
  ar:['الجزء','جميع أجزاء السلسلة','المقال السابق','المقال التالي','حقوق العامل في هولندا'],
  nl:['Deel','Alle delen','Vorig artikel','Volgend artikel','Werknemersrechten in Nederland'],
  en:['Part','All parts in this series','Previous article','Next article','Workers’ rights in the Netherlands'],
  tr:['Bölüm','Serinin tüm bölümleri','Önceki makale','Sonraki makale','Hollanda’da çalışan hakları']
};
const validPart=a=>typeof a.series_title==='string'&&a.series_title.trim()&&Number.isInteger(a.series_position)&&a.series_position>0;
const articleLink=(a,text)=>{if(!/^[1-9][0-9]*$/.test(String(a.id)))throw Error('Invalid series article ID');return '<a href="/articles/'+a.id+'.html">'+escape(text||plain(a.title))+'</a>';};
function articleSeries(a,lang){
  if(!validPart(a))return '';
  const c=seriesCopy[lang],name=a.series_title==='حقوق العامل في هولندا'?c[4]:a.series_title;
  const members=rows.filter(b=>validPart(b)&&b.status==='published'&&b.series_title===a.series_title).sort((a,b)=>a.series_position-b.series_position||Number(a.id)-Number(b.id));
  const i=members.findIndex(b=>String(b.id)===String(a.id));
  const previous=i>0?articleLink(members[i-1],c[2]+': '+plain(members[i-1].title)):'';
  const next=i+1<members.length?articleLink(members[i+1],c[3]+': '+plain(members[i+1].title)):'';
  return '<nav class="article-series" aria-label="'+escape(name)+'"><strong>'+escape(name)+' · '+escape(c[0])+' '+a.series_position+'</strong><div class="series-links">'+previous+next+'</div><details><summary>'+escape(c[1])+'</summary><ol>'+members.map(b=>'<li value="'+b.series_position+'">'+(String(b.id)===String(a.id)?'<span aria-current="page">'+escape(plain(b.title))+'</span>':articleLink(b))+'</li>').join('')+'</ol></details></nav>';
}

const urls = ['https://aq-law.nl/','https://aq-law.nl/privacy-policy.html','https://aq-law.nl/general-conditions.html','https://aq-law.nl/public-law.html'];
for (const a of rows) {
  if (!/^[1-9][0-9]*$/.test(String(a.id))) throw Error('Invalid published article ID');
  const lang = langs.has(a.language) ? a.language : 'ar';
  const dir = lang === 'ar' ? 'rtl' : 'ltr';
  const title = plain(a.title) || 'مقال قانوني';
  const body = plain(format.text(a.content));
  let formattedBody;try{formattedBody=format.decode(a.content)?format.render(a.content):renderArticle(a.content)}catch{formattedBody=renderArticle(a.content)}
  if (!body || !plain(a.title)) throw Error('Published article missing title/content: '+a.id);
  const path = '/articles/'+a.id+'.html';
  const canonical = 'https://aq-law.nl'+path;
  const iso = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toISOString() : '';
  const created = iso(a.created_at);
  const updated = iso(a.updated_at);
  const author = String(a.author_name || '').trim();
  const credentials = String(a.author_credentials || '').trim();
  const labels = {ar:['الصفحة الرئيسية','تاريخ إنشاء المقال','آخر تحديث'],nl:['Home','Aangemaakt','Laatst bijgewerkt'],en:['Home','Created','Last updated'],tr:['Ana sayfa','Oluşturulma tarihi','Son güncelleme']}[lang];
  // Ignore short labels and accidental editorial placeholders in the published subtitle.
  const subtitle=plain(a.subtitle);
  const description = (subtitle.length>=30 && !/^العنوان الرئيسي\s*:/u.test(subtitle) ? subtitle : body).slice(0,155);
  const sources = publicSources(a);
  const sourceSection = sources.length ? '<section class="article-sources"><h2>'+escape(sourceHeadings[lang])+'</h2><ul>'+sources.map(u=>'<li><a href="'+escape(u)+'" rel="noopener noreferrer" target="_blank">'+escape(u)+'</a></li>').join('')+'</ul></section>' : '';
  const date = (value,withTime=false) => value ? new Intl.DateTimeFormat(lang,{dateStyle:'long',...(withTime?{timeStyle:'short'}:{}),timeZone:'Europe/Amsterdam'}).format(new Date(value)) : '';
  const schema = {'@context':'https://schema.org','@graph':[
    {'@type':'Article','@id':canonical+'#article',headline:title,description,inLanguage:lang,mainEntityOfPage:canonical,
      ...(author ? {author:{'@type':'Person',name:author}} : {}),
      publisher:{'@type':'Organization','@id':'https://aq-law.nl/#organization',name:'AL-QANUN AQ',url:'https://aq-law.nl/',sameAs:['https://www.facebook.com/share/1DXKL6bEjz/','https://www.instagram.com/aq.law/','https://www.linkedin.com/company/al-qanun-aq/']},
      ...(sources.length?{citation:sources}:{}),
      ...(created ? {dateCreated:created} : {}),...(updated && (!created || updated>=created) ? {dateModified:updated} : {})},
    {'@type':'BreadcrumbList',itemListElement:[{'@type':'ListItem',position:1,name:labels[0],item:'https://aq-law.nl/'},{'@type':'ListItem',position:2,name:title,item:canonical}]}
  ]};
  const jsonLd = JSON.stringify(schema).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026');
  const html = `<!doctype html><html lang="${lang}" dir="${dir}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="index,follow"><title>${escape(title)} | منصة القانون AQ</title><meta name="description" content="${escape(description)}"><link rel="canonical" href="${canonical}"><meta property="og:type" content="article"><meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${canonical}"><script type="application/ld+json">${jsonLd}</script><style>
:root{--navy:#0b2033;--navy2:#102d43;--gold:#c89a50;--ivory:#f8f4e9;--ink:#193346}
*{box-sizing:border-box}article img{max-width:100%;height:auto}html{scroll-behavior:smooth}body{margin:0;background:radial-gradient(ellipse at 50% 0%,#fffaf0 0%,#f5f0e3 62%,#efe8d9 100%);color:var(--ink);font:clamp(16px,1.3vw,18px)/1.95 system-ui,Tahoma,Arial,sans-serif}
a{color:inherit}header{position:relative;background:linear-gradient(115deg,#091d2f 0%,#133750 65%,#091d2f 100%);border-bottom:2px solid var(--gold);box-shadow:0 8px 24px #0719271f}
.nav{max-width:1100px;margin:auto;min-height:82px;padding:15px clamp(20px,4vw,44px);display:flex;align-items:center;justify-content:space-between;gap:20px}
.brand{display:flex;align-items:center;gap:13px;text-decoration:none;color:var(--ivory);font-weight:700;letter-spacing:.01em}
.brand-logo{display:block;width:clamp(150px,22vw,225px);height:auto;object-fit:contain}.brandmark{display:none}
.brandname{display:flex;flex-direction:column;line-height:1.3;font-size:17px}.brandname small{font-size:10px;letter-spacing:.19em;color:#e9d7b5}
.back{font-size:13px;text-decoration:none;color:#f2d6a1;border:1px solid #d4ae716b;border-radius:30px;padding:7px 16px;white-space:nowrap}
.intro{max-width:1050px;margin:0 auto;padding:clamp(34px,6vw,75px) 22px 34px;text-align:center}
.eyebrow{font-size:11px;letter-spacing:.17em;color:#96723d;font-weight:800;margin:0 0 14px}.intro h1{font-size:clamp(30px,5vw,49px);line-height:1.5;max-width:850px;margin:0 auto;color:var(--navy);font-weight:750;text-wrap:balance}
.rule{height:2px;width:88px;background:linear-gradient(90deg,transparent,var(--gold),transparent);margin:25px auto 0}
main{max-width:1010px;margin:0 auto 75px;padding:0 clamp(14px,3vw,30px)}
article{position:relative;isolation:isolate;background:#fffdf8;border:1px solid #d9c49b;border-radius:22px;padding:clamp(26px,5vw,65px);box-shadow:0 14px 45px #172b3710,0 1px 0 #fff inset;overflow:hidden}
article:before{content:"";position:absolute;inset:10px;border:1px solid #d9bd8a55;border-radius:15px;pointer-events:none}
.author-credentials{display:block;color:#53636b;margin:4px 0;font-size:13px;overflow-wrap:anywhere}
.meta{font-size:13px;color:#876c44;margin:0 0 28px;padding-bottom:20px;border-bottom:1px solid #e8dcc6}
section{overflow-wrap:anywhere;line-height:2.1;font-size:clamp(16px,2.5vw,19px)}
section p{margin:0 0 1.45em}section h2,section h3,section h4,section h5,section h6{font-size:clamp(19px,3vw,25px);color:#9b7138;line-height:1.6;margin:1.8em 0 .65em;font-weight:750}
.article-series{background:#fffaf0;border:1px solid #d5bc8d;border-radius:12px;padding:14px 16px;margin-top:24px;overflow-wrap:anywhere;font-size:16px}.article-series summary{cursor:pointer;font-weight:650}.series-links{display:flex;flex-wrap:wrap;gap:12px;margin:12px 0}.series-links a{flex:1 1 200px}.article-series ol{padding-inline-start:1.75rem}.article-series a{text-decoration:underline;text-underline-offset:3px;color:#174b66}.article-series [aria-current=page]{font-weight:750}
footer{max-width:1010px;margin:0 auto 35px;padding:0 25px;text-align:center;color:#7b725f;font-size:12px}
@media(max-width:600px){.nav{min-height:72px;padding:13px 18px}.brand-logo{width:150px}.brandname{font-size:14px}.brandname small{font-size:9px}.back{font-size:11px;padding:6px 10px}.intro{padding:35px 18px 26px}.intro h1{font-size:clamp(27px,7vw,37px)}main{padding:0 13px;margin-bottom:38px}article{padding:30px 25px;border-radius:19px}article:before{inset:7px}section{font-size:17px;line-height:2}section h2,section h3,section h4{font-size:20px}}
</style></head><body><header><nav class="nav"><a class="brand" href="/" aria-label="Al-Qanun"><img class="brand-logo" src="/logo.png" alt="منصة القانون AL-QANUN"></a><a class="back" href="/">الصفحة الرئيسية</a></nav></header><div class="intro"><p class="eyebrow">AL-QANUN · LEGAL ARTICLES</p><h1>${escape(title)}</h1><div class="rule" aria-hidden="true"></div></div><main><article><p class="meta">${escape(author || "منصة القانون AQ")}${credentials ? `<span class="author-credentials" dir="auto">${escape(credentials)}</span>` : ""}${created ? ` · ${labels[1]}: <time datetime="${created}">${escape(date(created))}</time>` : ""}${updated && updated>=created ? ` · ${labels[2]}: <time datetime="${updated}">${escape(date(updated,true))}</time>` : ""}</p><section>${formattedBody}</section>${sourceSection}${articleSeries(a,lang)}</article></main><footer>منصة القانون AQ · معلومات قانونية للتوعية والمعرفة</footer></body></html>`;
  await writeFile(out+path,html,'utf8');
  urls.push(canonical);
  links.push({url:canonical,title,description,lang,updated:updated||created});
}
const dates = new Map(links.map(a=>[a.url,a.updated]));
const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(u=>'  <url><loc>'+escape(u)+'</loc>'+(dates.get(u)?'<lastmod>'+escape(dates.get(u))+'</lastmod>':'')+'</url>').join('\n')+'\n</urlset>\n';
await writeFile(out+'/sitemap.xml',xml,'utf8');
await writeFile(out+'/published-links.json',JSON.stringify(links),'utf8');
console.log('Preview generated:',urls.length-4,'published article pages. Nothing deployed.');
