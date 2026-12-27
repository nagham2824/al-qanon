const {chromium}=require('playwright');const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1440,height:940}});
 const page=await ctx.newPage();const errors=[];const external=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url())});
 await page.goto(require('node:url').pathToFileURL(process.env.AQ_PREVIEW_PATH||'/mnt/data/aq-workspace-preview/AQ_Workspace_Preview.html').href, {waitUntil:'domcontentloaded'});
 await page.locator('#demoAdmin').click();await page.locator('#adminWorkspace:not(.hidden) .aq-workspace-shell').waitFor();
 await page.locator('#adminWorkspace [data-pane=list]').waitFor();await page.waitForTimeout(500);
 console.log('admin visible',await page.locator('#adminWorkspace .aq-workspace-top h2').innerText(),await page.locator('#adminArticles .article-item').count());
 await page.screenshot({path:'/mnt/data/aq-workspace-preview/admin-desktop.png'});
 for(const key of ['editor','members','conditions','reviews','alerts']){
   await page.locator('#adminWorkspace .aq-workspace-link').nth(['list','editor','members','conditions','reviews','alerts'].indexOf(key)).click();
   await page.locator('#adminWorkspace [data-pane='+key+']').waitFor();await page.screenshot({path:'/mnt/data/aq-workspace-preview/admin-'+key+'.png'});
 }
 await page.locator('#adminWorkspace .aq-workspace-link').nth(1).click();
 await page.locator('#articleTitle').fill('عنوان تجريبي');await page.locator('#articleForm .aq-rich-editor').fill('نص تجريبي\n\nدون تغيير.');await page.locator('#articleSources').fill('https://example.invalid/a\nhttps://example.invalid/b');await page.waitForTimeout(800);
 console.log('draft',await page.locator('#adminWorkspace .aq-draft-status').innerText());
 await page.locator('#adminWorkspace .aq-editor-tools').count();
 await page.locator('#adminWorkspace [data-aq-workspace-label="16"]').click();await page.locator('dialog[open]').waitFor();assert.equal(await page.locator('dialog[open] .aq-preview-copy a').count(),2);await page.locator('dialog[open] [data-aq-workspace-label="19"]').click();
 await page.reload({waitUntil:'domcontentloaded'});await page.locator('#adminWorkspace:not(.hidden) .aq-workspace-shell').waitFor();await page.waitForTimeout(500);
 await page.locator('#adminWorkspace .aq-status-tabs button').nth(1).click();await page.locator('#adminWorkspace .aq-draft-row button').click();assert.equal(await page.locator('#articleTitle').inputValue(),'عنوان تجريبي');
 await page.locator('#demoVolunteer').click();await page.locator('#volunteerWorkspace:not(.hidden) .aq-workspace-shell').waitFor();await page.waitForTimeout(400);
 await page.screenshot({path:'/mnt/data/aq-workspace-preview/volunteer-desktop.png'});
 await page.locator('#volunteerWorkspace .aq-workspace-link').nth(1).click();await page.screenshot({path:'/mnt/data/aq-workspace-preview/volunteer-editor.png'});
 await page.locator('#volunteerArticleTitle').fill('مسودة متطوع تجريبية');await page.locator('#volunteerArticleForm .aq-rich-editor').fill('نص لا يرسل تلقائيا');await page.waitForTimeout(700);assert.match(await page.locator('#volunteerWorkspace .aq-draft-status').innerText(),/حُفظت/);
 await page.locator('#volunteerArticleForm button[type=submit]').click();await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>AQDemo.log.filter(a=>a==='submit_article').length),1);
 await page.locator('#volunteerWorkspace .aq-status-tabs button').nth(4).click();await page.locator('#volunteerArticlesList button').first().click();assert.equal(await page.locator('#volunteerEditId').inputValue(),'903');await page.locator('#volunteerArticleForm .aq-rich-editor').fill('تصحيح تجريبي');await page.locator('#volunteerArticleForm button[type=submit]').click();await page.waitForTimeout(500);assert.equal(await page.evaluate(()=>AQDemo.log.filter(a=>a==='resubmit_article').length),1);
 await page.locator('#volunteerWorkspace .aq-workspace-link').nth(2).click();await page.screenshot({path:'/mnt/data/aq-workspace-preview/volunteer-profile.png'});
 for(const width of [390,768,1024]){
   await page.setViewportSize({width,height:844});for(const lang of ['ar','nl','tr','en']){
     await page.locator('#langSelect').evaluate((e,l)=>{e.value=l;e.dispatchEvent(new Event('change',{bubbles:true}))},lang);await page.waitForTimeout(80);
     const problem=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,dir:document.documentElement.dir}));console.log(width,lang,problem);assert.ok(problem.scroll<=problem.width+2);
   }
 }
 await page.setViewportSize({width:390,height:844});await page.locator('#langSelect').evaluate(e=>{e.value='ar';e.dispatchEvent(new Event('change',{bubbles:true}))});await page.locator('#volunteerWorkspace .aq-workspace-menu').click();await page.locator('#volunteerWorkspace .aq-workspace-link').nth(1).click();await page.screenshot({path:'/mnt/data/aq-workspace-preview/volunteer-mobile.png'});
 await page.locator('#demoAdmin').click();await page.locator('#adminWorkspace .aq-workspace-menu').click();await page.locator('#adminWorkspace .aq-workspace-link').first().click();await page.screenshot({path:'/mnt/data/aq-workspace-preview/admin-mobile.png'});
 console.log({errors,external});assert.equal(errors.length,0);assert.equal(external.length,0);
 await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});
