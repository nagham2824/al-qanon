const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url='http://127.0.0.1:8787/preview.html';
 const html=fs.readFileSync(process.env.AQ_PREVIEW_PATH||'/tmp/aq-buttons-preview.html','utf8');
 // Route in memory; no server or external requests. Dedicated reader store uses synthetic data only.
 await page.route('**/*',r=>r.request().url().startsWith(url)?r.fulfill({contentType:'text/html',body:html}):r.abort());
 await page.goto(url,{waitUntil:'domcontentloaded'});
 await page.locator('#demoReader').click();
 await page.locator('#aqReaderProfile').waitFor();
 await page.waitForFunction(async()=>{const {data}=await AQ_PREVIEW_STORE.from('reader_bookmarks').select('article_id');return (data||[]).some(a=>a.article_id===901)});
 await page.evaluate(()=>showPage('articles'));
 const card=page.locator('#archive-article-901'),save=card.locator('.aq-bookmark-btn'),read=card.locator('.aq-library-read-toggle');
 await page.waitForFunction(()=>document.querySelector('#archive-article-901 .aq-bookmark-btn')?.getAttribute('aria-pressed')==='true');
 await save.click();await page.waitForFunction(()=>document.querySelector('#archive-article-901 .aq-bookmark-btn')?.getAttribute('aria-pressed')==='false');
 assert.equal(await page.evaluate(async()=>{const {data}=await AQ_PREVIEW_STORE.from('reader_bookmarks').select('article_id');return data.some(a=>a.article_id===901)}),false);
 await save.click();await page.waitForFunction(()=>document.querySelector('#archive-article-901 .aq-bookmark-btn')?.getAttribute('aria-pressed')==='true');
 assert.equal(await page.evaluate(async()=>{const {data}=await AQ_PREVIEW_STORE.from('reader_bookmarks').select('article_id');return data.some(a=>a.article_id===901)}),true);
 await read.click();assert.equal(await card.locator('.aq-library-content').isVisible(),true);await read.click();
 for(const lang of ['ar','nl','en','tr']){
  await page.locator('#langSelect').evaluate((e,l)=>{e.value=l;e.dispatchEvent(new Event('change',{bubbles:true}));},lang);
  for(const width of [320,360,390,430,1440]){
   await page.setViewportSize({width,height:900});
   const box=await card.locator('.aq-library-actions').evaluate(el=>{const a=el.querySelector('.aq-library-read-toggle').getBoundingClientRect(),b=el.querySelector('.aq-bookmark-btn').getBoundingClientRect();return {ay:a.y+a.height/2,by:b.y+b.height/2,bw:b.width,bh:b.height,overlap:!(a.right<=b.left||b.right<=a.left)}});
   assert.ok(Math.abs(box.ay-box.by)<2,JSON.stringify({lang,width,box}));assert.equal(Math.round(box.bw),44);assert.equal(Math.round(box.bh),44);assert.equal(box.overlap,false);
  }
  assert.equal(await save.getAttribute('aria-pressed'),'true');assert.ok(await save.getAttribute('aria-label'));
 }
 await page.evaluate(()=>showPage('reader-account'));
 await page.locator('#aqSavedList a').first().waitFor({state:'attached'});
 // Link may be hidden in its account section until selected; invoke real click via DOM to exercise navigation.
 await page.locator('#aqSavedList a').first().evaluate(a=>a.click());
 await page.waitForURL(/article=901/);
 assert.equal(await card.locator('.aq-library-content').isVisible(),true);
 assert.equal(errors.length,0,errors.join('\n'));
 console.log('PASS synthetic reader save/remove, state synchronization, 44px icon, same row on 320/360/390/430/1440 across 4 languages, read and saved link.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
