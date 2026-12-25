// Assemble a deployable static-assets directory for REVIEW ONLY.
// Does not run wrangler, change main, or deploy.
import { readdir, cp, mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { versionAboutFrame } from './version-about-frame.mjs';
const output='seo-deploy-preview';
// Publish only browser-facing assets; never copy backend source, SQL, or build configs.
const skip=new Set(['.git','.github','node_modules','scripts','seo-preview-output','seo-deploy-preview','supabase','api','wrangler.jsonc','vercel.json','README.md','aq-worker.js','REQUESTED-FEATURES-REVIEW.md','WEB-PUSH-PREVIEW.md','package.json','package-lock.json']);
await rm(output,{recursive:true,force:true});
await mkdir(output,{recursive:true});
for(const entry of await readdir('.',{withFileTypes:true})){
  if(skip.has(entry.name)||entry.name.startsWith('.')) continue;
  if(entry.isFile() && (/\.(?:html|css|js|png|jpg|jpeg|webp|svg|ico|txt)$/i.test(entry.name) || ['_headers','CNAME'].includes(entry.name))) await cp(entry.name,join(output,entry.name));
}
await versionAboutFrame(output);
await mkdir(join(output,'articles'),{recursive:true});
for(const entry of await readdir('seo-preview-output/articles',{withFileTypes:true})){
  if(!entry.isFile()||!/^[0-9]+[.]html$/.test(entry.name)) throw Error('Unexpected generated article asset');
  await copyFile(join('seo-preview-output/articles',entry.name),join(output,'articles',entry.name));
}
// This release candidate must be indexable; keep the original _headers unchanged.
const headersPath=join(output,'_headers');
const originalHeaders=await readFile(headersPath,'utf8');
const indexableHeaders=originalHeaders.replace(/^\s*X-Robots-Tag:\s*noindex\s*\r?\n/gim,'');
if(indexableHeaders===originalHeaders)throw Error('Expected preview noindex header not found; inspect headers manually');
if(/X-Robots-Tag:\s*noindex/i.test(indexableHeaders))throw Error('Indexing still blocked in assembled headers');
await writeFile(headersPath,indexableHeaders);
await copyFile('seo-preview-output/sitemap.xml',join(output,'sitemap.xml'));
// Pre-render links in the existing latest-articles slot. The site's existing
// JavaScript replaces these with the normal translated interactive cards.
const escape=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const links=JSON.parse(await readFile('seo-preview-output/published-links.json','utf8'));
const cards=links.sort((a,b)=>String(b.updated).localeCompare(String(a.updated))).slice(0,4).map((a,i)=>{
  if(!/^https:\/\/aq-law\.nl\/articles\/[1-9][0-9]*\.html$/.test(a.url))throw Error('Invalid public article URL');
  return `<article class="aq-latest-card"><div class="aq-latest-card-top"><span class="aq-latest-num">${String(i+1).padStart(2,'0')}</span></div><h3 lang="${escape(a.lang)}" dir="${a.lang==='ar'?'rtl':'ltr'}">${escape(a.title)}</h3><p>${escape(a.description)}</p><div class="aq-latest-card-foot"><a href="${escape(a.url)}">قراءة المقال</a></div></article>`;
}).join('');
if(cards){
  const homePath=join(output,'index.html');
  const home=await readFile(homePath,'utf8');
  const slot=/<div aria-live="polite" class="aq-latest-four" id="aqLatestFour"><p class="aq-latest-empty">[^<]*<\/p><\/div>/;
  if(!slot.test(home))throw Error('Existing latest article slot not found');
  await writeFile(homePath,home.replace(slot,()=>'<div aria-live="polite" class="aq-latest-four" id="aqLatestFour">'+cards+'</div>'));
}

const preview=join(output,'design-preview.html');
const previewHtml=await readFile(preview,'utf8');
await writeFile(preview,previewHtml.replace(/<head>/i,'<head><meta name="robots" content="noindex,nofollow">'));
await writeFile(join(output,'.nojekyll'),'');
console.log('Static asset preview assembled in '+output+' (not deployed).');
