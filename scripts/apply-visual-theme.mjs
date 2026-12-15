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
 html=html.replace(/(<style\b[^>]*>)([\s\S]*?)(<\/style>)/gi,(_,a,css,b)=>a+theme(css)+b);
 const prefix=relative(dirname(file),root).replaceAll('\\','/');
 const asset=(prefix?prefix+'/':'')+'aq-visual';
 html=html.replace(/<\/head>/i,'<link rel="stylesheet" href="'+asset+'.css"></head>');
 html=html.replace(/<\/body>/i,'<script src="'+asset+'.js"></script></body>');
 await writeFile(file,html);
}
