// Run: node --test scripts/test-seo-preview.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawn } from 'node:child_process';
test('SEO generator emits only published articles and escaped crawlable HTML', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'aq-seo-'));
  const fixture = join(dir, 'mock-fetch.mjs');
  const { writeFile } = await import('node:fs/promises');
  await writeFile(fixture, `globalThis.fetch = async (url) => {
    const u = new URL(url);
    if (u.searchParams.get('status') !== 'eq.published') throw Error('Missing published filter');
    return {ok:true,json:async()=>[{
      id:'16',
      title:'اختبار <script>alert(1)</script>',content:'نص **قانوني** تجريبي',language:'ar',author_name:'مؤلف',author_credentials:'دراسة قانون <img src=x onerror=alert(1)>',status:'published',created_at:'2026-12-01T10:00:00Z',updated_at:'2026-12-02T10:00:00Z',series_title:'حقوق العامل في هولندا',series_position:2,subtitle:'ملخص قانوني منشور يوضح موضوع المقال بطريقة مبسطة',source_url:'https://example.org/law?a=1&b=2',source_urls:['https://example.org/law?a=1&b=2','https://example.org/official','javascript:alert(1)','/private','https://user:pass@example.org/']
    },{id:15,title:'First',content:'Synthetic',subtitle:'العنوان الرئيسي: placeholder that should not be used',language:'ar',status:'published',series_title:'حقوق العامل في هولندا',series_position:1},{id:17,title:'Third',content:'Synthetic',language:'ar',status:'published',series_title:'حقوق العامل في هولندا',series_position:3},{id:18,title:'Other series',content:'Synthetic',language:'ar',status:'published',series_title:'Other',series_position:1}]};
  };`);
  const script = new URL('./generate-seo-preview.mjs', import.meta.url).pathname;
  try {
    const child = spawn(process.execPath, ['--import', fixture, script], {
      cwd:dir, env:{...process.env,SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'test-key'}
    });
    let stderr='';
    child.stderr.on('data', d => stderr+=d);
    const exit = await new Promise(resolve => child.on('close',resolve));
    assert.equal(exit,0,stderr);
    const html = await readFile(join(dir,'seo-preview-output/articles/16.html'),'utf8');
    const sitemap = await readFile(join(dir,'seo-preview-output/sitemap.xml'),'utf8');
    assert.match(html,/نص <strong>قانوني<\/strong> تجريبي/);
    assert.ok(html.includes('اختبار alert(1)'));
    assert.doesNotMatch(html,/<script>alert/);
    assert.match(html,/<meta name="robots" content="index,follow">/);
    assert.match(sitemap,/16.html/);
    assert.match(html,/author-credentials[^>]*>دراسة قانون &lt;img src=x onerror=alert\(1\)&gt;<\/span>/);
    assert.doesNotMatch(html,/<img src=x onerror=/);
    assert.match(html,/المقال السابق: First/);
    assert.match(html,/المقال التالي: Third/);
    assert.match(html,/aria-current="page"/);
    assert.doesNotMatch(html,/Other series/);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([^]*?)<\/script>/)[1]);
    assert.equal(schema['@graph'][0].headline,'اختبار alert(1)');
    assert.equal(schema['@graph'][0].dateCreated,'2026-12-01T10:00:00.000Z');
    assert.equal(schema['@graph'][1]['@type'],'BreadcrumbList');
    assert.equal(schema['@graph'][0].description,'ملخص قانوني منشور يوضح موضوع المقال بطريقة مبسطة');
    assert.deepEqual(schema['@graph'][0].citation,['https://example.org/law?a=1&b=2','https://example.org/official']);
    assert.ok(schema['@graph'][0].publisher.sameAs.includes('https://www.linkedin.com/company/al-qanun-aq/'));
    assert.match(html,/<h2>المصادر<\/h2>/);
    assert.match(html,/href="https:\/\/example\.org\/law\?a=1&amp;b=2"/);
    assert.match(html,/href="https:\/\/example\.org\/official"/);
    assert.doesNotMatch(html,/href="javascript:|href="\/private"|https:\/\/user:pass@/);
    assert.equal(schema['@graph'][0].dateModified,'2026-12-02T10:00:00.000Z');
    assert.match(html,/آخر تحديث: <time datetime="2026-12-02T10:00:00.000Z">/);
    assert.match(sitemap,/<lastmod>2026-12-02T10:00:00.000Z<\/lastmod>/);
    assert.match(html,/<time datetime="2026-12-01T10:00:00.000Z">/);
    const other=await readFile(join(dir,'seo-preview-output/articles/15.html'),'utf8');
    assert.match(other,/<meta name="description" content="Synthetic">/);
  } finally { await rm(dir,{recursive:true,force:true}); }
});


test('approved About iframe uses content-addressed asset without removing stable link',async()=>{
 const {versionAboutFrame}=await import('./version-about-frame.mjs');
 const {writeFile}=await import('node:fs/promises');
 const dir=await mkdtemp(join(tmpdir(),'aq-about-version-'));
 const index='const f=document.querySelector("iframe");f.src="/aq-approved-about.html";';
 try {
  await writeFile(join(dir,'index.html'),index);
  await writeFile(join(dir,'aq-approved-about.html'),'old approved content');
  const old=await versionAboutFrame(dir);
  assert.match(old,/^aq-approved-about-[a-f0-9]{16}\.html$/);
  assert.equal(await readFile(join(dir,old),'utf8'),'old approved content');
  assert.ok((await readFile(join(dir,'index.html'),'utf8')).includes('f.src="/'+old+'"'));
  await writeFile(join(dir,'index.html'),index);
  await writeFile(join(dir,'aq-approved-about.html'),'new approved content');
  const next=await versionAboutFrame(dir);
  assert.notEqual(old,next);
  assert.equal(await readFile(join(dir,next),'utf8'),'new approved content');
  assert.equal(await readFile(join(dir,'aq-approved-about.html'),'utf8'),'new approved content');
  assert.ok((await readFile(join(dir,'index.html'),'utf8')).includes('f.src="/'+next+'"'));
 } finally {await rm(dir,{recursive:true,force:true});}
});
