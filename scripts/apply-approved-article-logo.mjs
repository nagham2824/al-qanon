// Copy the exact approved logo embedded in the homepage into generated article pages.
// Preview only: never edits index.html or deploys.
import {readFile,readdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const home=await readFile('index.html','utf8');
const match=home.match(/<img\s+alt="شعار القانون AQ"\s+src="(data:image\/png;base64,[A-Za-z0-9+/=]+|\/aq-static-[a-f0-9]{16}\.png)"/);
if(!match)throw Error('Approved homepage logo not found; refusing to substitute a different logo');
let logo=match[1];
if(logo.startsWith('/')){
 const bytes=await readFile(logo.slice(1));
 const digest=createHash('sha256').update(bytes).digest('hex').slice(0,16);
 if(logo!==`/aq-static-${digest}.png`||!bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw Error('Approved homepage logo asset hash or format mismatch');
 logo='data:image/png;base64,'+bytes.toString('base64');
}
const files=(await readdir('seo-preview-output/articles')).filter(n=>/^[1-9][0-9]*\.html$/.test(n));

for(const file of files){
 const path='seo-preview-output/articles/'+file;
 let html=await readFile(path,'utf8');
 const old=/<img class="brand-logo" src="\/logo\.png" alt="منصة القانون AL-QANON">/;
 if(!old.test(html))throw Error('Expected article logo reference not found: '+file);
 html=html.replace(old,'<img class="brand-logo" src="'+logo+'" alt="شعار القانون AQ">');
 await writeFile(path,html);
}
console.log('Copied exact approved homepage logo into '+files.length+' article pages (preview only).');
