const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});try{
 const page=await browser.newPage({viewport:{width:1440,height:940}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route(/^https?:/,r=>r.abort());await page.goto(pathToFileURL(process.env.AQ_PREVIEW_PATH||'/tmp/aq-library-preview.html').href,{waitUntil:'domcontentloaded'});
 await page.evaluate(async()=>{await refreshArticles();showPage('home')});
 for(const width of [1440,390]){await page.setViewportSize({width,height:844});for(const lang of ['ar','nl','en','tr']){
  await page.evaluate(l=>{const s=document.querySelector('#langSelect');s.value=l;s.dispatchEvent(new Event('change',{bubbles:true}));showPage('home');},lang);
  assert.equal(await page.locator('html').getAttribute('dir'),lang==='ar'?'rtl':'ltr');
  for(const css of ['.aq-latest-v2','.aq-about-copy','.aq-hero-copy']){assert.equal(await page.locator('#page-home '+css).first().evaluate(e=>getComputedStyle(e).direction),lang==='ar'?'rtl':'ltr',css+' '+lang+' '+width)}
  if(lang!=='ar')assert.equal(await page.title(),'Al-Qanun AQ');
  await page.evaluate(()=>showPage('articles'));const first=page.locator('#archive-article-901'),other=page.locator('#archive-article-904');
  assert.equal(await first.locator('.aq-missing-translation').count(),['ar','nl'].includes(lang)?0:1,lang);
  assert.equal(await other.locator('.aq-missing-translation').count(),lang==='ar'?0:1,lang);
  if(lang==='nl')assert.equal(await first.locator('h3').first().textContent(),'Nederlandse testtitel');
  if(lang==='en')assert.notEqual(await other.locator('h3').first().textContent(),'Private test translation');
  await first.locator('.aq-library-read-toggle').click();assert.ok(await first.locator('.aq-library-content').isVisible());
 }}assert.deepEqual(errors,[]);console.log('PASS localization: direction, name, published-only translations and unavailable labels on two viewport sizes and four languages');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
