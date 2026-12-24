// Node-only unit test for the exact focus handler in the frontend.
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const source=fs.readFileSync(require('node:path').join(__dirname,'../aq-requested-features.js'),'utf8');
const start=source.indexOf("document.addEventListener('focusin',async e=>{");
const end=source.indexOf("\n});",start)+4;
assert(start>=0&&end>start);
let callback,writes=[];
const card={dataset:{articleId:'901'},closest(sel){return sel==='#page-articles.active'?{}:card}};
const env={document:{addEventListener(type,fn){assert.equal(type,'focusin');callback=fn}},URLSearchParams,location:{hash:'#articles'},readerSession:{user:{id:'synthetic'}},historyReady:true,historyEnabled:false,historyBusy:false,historyEpoch:1,historyWriteTail:Promise.resolve(),readerDb:{from(table){assert.equal(table,'reader_reading_history');return{upsert(row){writes.push(row);return Promise.resolve({error:null})}}}},loadReaderData:async()=>{},status:()=>{},readerText:x=>x};
vm.createContext(env);vm.runInContext(source.slice(start,end),env);
(async()=>{
 await callback({target:card});assert.equal(writes.length,0);
 env.historyEnabled=true;await callback({target:card});assert.equal(writes.length,0);
 env.location.hash='#articles?article=902';await callback({target:card});assert.equal(writes.length,0);
 env.location.hash='#articles?article=901';await callback({target:{closest:()=>card}});assert.equal(writes.length,0);
 env.historyReady=false;await callback({target:card});assert.equal(writes.length,0);
 env.historyReady=true;await callback({target:card});assert.equal(writes.length,1);assert.equal(writes[0].article_id,901);
 env.historyBusy=true;await callback({target:card});assert.equal(writes.length,1);
 env.historyBusy=false;env.historyEnabled=false;await callback({target:card});assert.equal(writes.length,1);
 console.log('PASS: consent, actual focused article route, no list/child focus or busy/withdrawn writes');
})().catch(e=>{console.error(e);process.exit(1)});
