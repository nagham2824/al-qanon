const {chromium}=require('playwright'),assert=require('node:assert/strict'),{pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 const errors=[],requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await page.route(/^https?:/,r=>r.abort());
 await page.goto(pathToFileURL(process.env.AQ_PREVIEW_PATH||'/tmp/aq-library-preview.html').href,{waitUntil:'domcontentloaded'});
 // Mock-only, no production network. Confirm directory, filtering, and article access.
 await page.evaluate(async()=>{for(const [id,n] of [[901,1],[902,2],[905,3]]){let a=AQDemo.articles().find(a=>a.id===id);a.series_title='حقوق العامل في هولندا';a.series_position=n;}await refreshArticles();showPage('articles');});
 const directory=page.locator('#aqSeriesDirectory'),cards=page.locator('#allArticles > .article-item');
 await directory.waitFor();assert.equal(await directory.locator('li').count(),2);assert.equal(await cards.count(),3);
 assert.equal(await page.locator('#allArticles .aq-library-content:visible').count(),0);
 assert.equal(await page.locator('#allArticles .aq-article-reviews:visible').count(),0);
 assert.equal(await page.locator('#allArticles .aq-bookmark-btn:visible').count(),3);
 const first=page.locator('#archive-article-901'),read=first.locator('.aq-library-read-toggle');
 await read.click();assert.equal(await read.getAttribute('aria-expanded'),'true');assert.equal(await first.locator('.aq-library-content').isVisible(),true);assert.equal(await first.locator('.aq-article-reviews').isVisible(),true);
 assert.match(await first.locator('.aq-library-content').innerText(),/هذا نص تجريبي/);
 await read.click();assert.equal(await read.getAttribute('aria-expanded'),'false');assert.equal(await first.locator('.aq-library-content').isVisible(),false);
 await directory.locator('li a').first().click();await page.waitForURL(/article=901/);
 assert.equal(await first.locator('.aq-library-content').isVisible(),true);
 await first.locator('.aq-series-controls a').click();await page.waitForURL(/article=905/);
 assert.equal(await page.locator('#archive-article-905 .aq-library-content').isVisible(),true);
 await page.locator('#allArticlesSearch').fill('Other volunteer published fixture');
 await page.waitForFunction(()=>document.querySelectorAll('#allArticles>.article-item').length===1);
 assert.equal(await page.locator('#archive-article-904').count(),1);
 await page.locator('#aqArchiveReset').click();assert.equal(await cards.count(),3);
 await page.setViewportSize({width:390,height:844});
 for(const lang of ['ar','nl','en','tr']){
  await page.locator('#langSelect').evaluate((e,l)=>{e.value=l;e.dispatchEvent(new Event('change',{bubbles:true}));},lang);
  assert.ok(await page.locator('#allArticles').evaluate(e=>e.scrollWidth<=e.clientWidth+1),lang);
  assert.ok(await directory.evaluate(e=>e.scrollWidth<=e.clientWidth+1),lang);
  assert.equal(await cards.count(),3);
 }
 assert.equal(errors.length,0,errors.join('\n'));assert.ok(requests.every(x=>x.startsWith('https://images.unsplash.com/')),requests.join('\n'));
 console.log('PASS library: compact cards, read/collapse, ratings, bookmarks, series and deep links, search, reset, four languages, desktop and mobile.');
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exit(1)});
