const test=require('node:test');
const assert=require('node:assert/strict');
const handler=require('../api/push.js');
function response(){return {code:0,body:null,setHeader(){},status(n){this.code=n;return this},json(b){this.body=b;return this}}}
test('configuration does not disclose private keys',async()=>{
 const r=response();await handler({method:'POST',headers:{},body:{action:'config'}},r);
 assert.equal(r.code,200);assert.equal(r.body.enabled,false);assert.equal(r.body.publicKey,null);
});
test('unconfigured service rejects subscriptions and delivery',async()=>{
 for(const action of ['subscribe','send','preview']){
  const r=response();await handler({method:'POST',headers:{},body:{action}},r);assert.equal(r.code,503);
 }
});
test('non-POST requests are rejected',async()=>{
 const r=response();await handler({method:'GET',headers:{}},r);assert.equal(r.code,405);
});
