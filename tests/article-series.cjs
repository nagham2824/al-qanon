const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:940}});
 const errors=[];const requests=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))requests.push(r.url())});
 await page.route(/^https?:/,r=>r.abort());
 await page.goto(pathToFileURL(process.env.AQ_PREVIEW_PATH||'/tmp/aq-series-preview.html').href,{waitUntil:'domcontentloaded'});
 // Only mock synthetic data; assign through actual admin editor.
 await page.locator('#demoAdmin').click();
 await page.locator('#adminWorkspace:not(.hidden) .aq-workspace-shell').waitFor();
 async function edit(id,part){
  const row=page.locator('#adminArticles [data-article-id="'+id+'"]');
  await row.waitFor();await row.locator('.aq-row-actions > summary').click();await row.locator('.aq-article-action--edit').click();
  await page.locator('#articleSeriesTitle').fill('حقوق العامل في هولندا');await page.locator('#articleSeriesPosition').fill(String(part));
  await page.locator('#articleForm button[type=submit]').click();
  await page.waitForFunction(({id,part})=>AQDemo.articles().find(a=>a.id===id)?.series_position===part,{id,part});
  await page.locator('#adminWorkspace [data-nav=list]').click();
 }
 await edit(901,1);await edit(902,2);await edit(905,3);
 assert.equal(await page.evaluate(()=>AQDemo.articles().find(a=>a.id===902).status),'pending_review');
 // Try a duplicate part, which must be rejected without a write.
 const dup=page.locator('#adminArticles [data-article-id="904"]');await dup.locator('.aq-row-actions > summary').click();await dup.locator('.aq-article-action--edit').click();
 await page.locator('#articleSeriesTitle').fill('حقوق العامل في هولندا');await page.locator('#articleSeriesPosition').fill('1');await page.locator('#articleForm button[type=submit]').click();
 await page.waitForFunction(()=>document.querySelector('#articleStatus').classList.contains('error'));assert.equal(await page.evaluate(()=>AQDemo.articles().find(a=>a.id===904).series_position),undefined);
 await page.evaluate(()=>{showPage('articles');});
 const directory=page.locator('#aqSeriesDirectory');await directory.waitFor();if(!(await directory.locator('details').first().getAttribute('open')!==null))await directory.locator('summary').first().click();
 assert.equal(await directory.locator('li').count(),2);assert.equal(await directory.locator('li').nth(1).getAttribute('value'),'3');
 assert.doesNotMatch(await directory.innerText(),/مسودة مراجعة/);
 await directory.locator('li a').first().click();
 await page.waitForURL(/article=901/);
 const first=page.locator('#archive-article-901 .aq-article-series');await first.waitFor();
 assert.equal(await first.locator('.aq-series-controls a').count(),1);await first.locator('.aq-series-controls a').click();
 await page.waitForURL(/article=905/);
 assert.equal(await page.locator('#archive-article-905 .aq-series-controls a').count(),1);
 assert.equal(await page.locator('#archive-article-904 .aq-article-series').count(),0);
 await page.setViewportSize({width:390,height:844});
 for(const lang of ['ar','nl','en','tr']){
  await page.locator('#langSelect').evaluate((e,l)=>{e.value=l;e.dispatchEvent(new Event('change',{bubbles:true}));},lang);
  await page.locator('#aqSeriesDirectory').waitFor();
  assert.equal(await page.locator('#aqSeriesDirectory li').count(),2);
  assert.ok(await page.locator('#aqSeriesDirectory').evaluate(el=>el.scrollWidth<=el.clientWidth+1),lang);
 }
 assert.equal(errors.length,0,errors.join('\n'));assert.ok(requests.every(x=>x.startsWith('https://images.unsplash.com/')),requests.join('\n'));
 console.log('PASS isolated browser: real admin assignment, no publication of pending article, duplicate protection, series directory, previous/next, 4 languages, phone and desktop.');
 } finally {await browser.close();}
})().catch(err=>{console.error(err);process.exit(1)});
