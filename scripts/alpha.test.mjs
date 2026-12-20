// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkRegistry, validate, pin } from './catalog.mjs';
import { draft, propose, verifySource, summary } from './submit.mjs';

const example = JSON.parse(readFileSync(new URL('../examples/listing.json', import.meta.url)));
const blank = () => ({
  index:{format:'grid-module-registry',version:1,modules:[]},
  history:{format:'grid-module-history',version:1,releases:[]},publishers:{}
});
const entry = fields => ({...structuredClone(example), ...fields});
const accept = item => validate(Buffer.from(JSON.stringify({...blank().index,modules:[item]})));
const base = propose(blank(),entry());
const updated = propose(base,entry({version:'1.1.0',releaseNotes:'Added a brush.',integrity:pin(Buffer.from('changed'))}));

test('require identity, exact pins, license, compatibility and privacy', () => {
  for (const key of Object.keys(example).filter(k => !['tags','links','path'].includes(k))) {
    const item = entry();
    delete item[key];
    assert.throws(() => accept(item),key);
  }
  for (const key of Object.keys(example.privacy)) {
    const item = entry();
    delete item.privacy[key];
    assert.throws(() => accept(item),key);
  }
});
test('reject malformed metadata, self-assigned badges and bundled IDs',()=>{
  for(const change of [{id:'ext.ai-dev'},{id:'ext.hello-grid'},{id:'ext.player-stats'},
    {category:'ads'},{tags:['tag','TAG']},{tags:['']},{version:'1.0.0-02'},{description:'  '},
    {repository:'https://github.com/example/test/tree/main'},
    {publisher:{...example.publisher,id:'github:other'}},
    {publisher:{...example.publisher,level:'official'}},
    {license:{...example.license,redistribution:true}},
    {privacy:{...example.privacy,execution:'unknown'}},
    {links:{website:'javascript:alert(1)'}},{signature:{url:'https://example.org'}},
    {url:'https://example.org/?token=x',repository:undefined,path:undefined},
    {integrity:'sha256-'+'a'.repeat(63)}]) assert.throws(()=>accept(entry(change)));
});
test('support proprietary licenses, optional links and detached signature references',()=>{
  assert.equal(accept(entry({license:{name:'Proprietary',url:'https://example.org/terms',redistribution:'restricted'},
    links:{screenshots:['https://example.org/screen.png']},
    signature:{algorithm:'Ed25519',keyId:'developer-key',url:'https://example.org/client.sig'}})),1);
});
test('validate dependencies and version ranges',()=>{
  const dep = example.compatibility.optional[0];
  for(const patch of [{runtime:'latest'},{runtime:'1.0.0 ||'},{required:[dep]},
    {optional:[{...dep,id:example.id}]},{optional:[{...dep,range:'^'}]},
    {required:[{id:'ext.other',range:'*'}]}])
    assert.throws(()=>accept(entry({compatibility:{...example.compatibility,...patch}})));
  const other = entry({id:dep.id,compatibility:{runtime:'*',required:[],optional:[]},
    publisher:{id:'github:other',name:'Other'},repository:example.repository.replace('/example/','/other/')});
  assert.throws(()=>propose(base,other),/publisher mismatch/);
});
test('retain exact earlier releases on update and removal without changing the input',()=>{
  assert.deepEqual(updated.history.releases,[example]);
  assert.equal(updated.index.modules.length,1);
  assert.equal(base.history.releases.length,0);
  const removed = propose(updated,null,example.id);
  assert.equal(removed.history.releases.length,2);
  assert.equal(removed.index.modules.length,0);
  assert.throws(()=>propose(removed,entry()),/Duplicate release/);
  assert.throws(()=>propose(base,entry({version:'1.0.0+repack'})),/Duplicate release/);
  assert.throws(()=>propose(base,entry({version:'1.1.0',publisher:{id:'github:other',name:'Other'},
    repository:example.repository.replace('/example/','/other/')})),/Publisher changed/);
});
test('base comparison rejects missing, fabricated and rewritten history',()=>{
  assert.throws(()=>checkRegistry(blank(),base),/Archive/);
  assert.throws(()=>checkRegistry(updated,blank()),/Only superseded/);
  const edited=structuredClone(updated);
  edited.history.releases[0].name='Changed';
  assert.throws(()=>checkRegistry(edited,updated),/append-only/);
});
test('publisher designations require a separate review record',()=>{
  const state=blank();
  state.publishers['github:example']={level:'verified',evidence:'https://example.org/review'};
  checkRegistry(state);
  delete state.publishers['github:example'].evidence;
  assert.throws(()=>checkRegistry(state));
});
test('generate a pinned draft anonymously without evaluating module code',async()=>{
  const sha='1'.repeat(40), code='throw Error("never execute");';
  const urls=[];
  const request=async(url,options)=>{
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    urls.push(url);
    if(url.endsWith('/HEAD'))return Response.json({sha});
    if(url.endsWith('/addon.json'))return Response.json({id:'ext.sketch',version:'2.0.0',client:{entry:'index.js'}});
    return new Response(code);
  };
  const result=await draft('https://github.com/Example/demo','pkg','HEAD',request);
  assert.equal(result.integrity,pin(Buffer.from(code)));
  assert.equal(result.id,'ext.sketch');
  assert.equal(result.repository,'https://github.com/Example/demo/tree/'+sha);
  assert.equal(urls[2],'https://raw.githubusercontent.com/Example/demo/'+sha+'/pkg/index.js');
  assert.throws(()=>accept(result));
});
test('generator rejects unsafe paths, hosts and oversized content',async()=>{
  const repo='https://github.com/example/repo';
  const request=async url=>url.endsWith('HEAD') ? Response.json({sha:'1'.repeat(40)}) :
    url.endsWith('addon.json') ? Response.json({client:{entry:'../module.js'}}) : new Response(Buffer.alloc(1048577));
  await assert.rejects(draft('https://other.example/x/y','','HEAD',request),/github.com/);
  await assert.rejects(draft(repo,'','HEAD',request),/Invalid client/);
  await assert.rejects(draft(repo,'index.js','HEAD',request),/size limit/);
});
test('require separate publisher review and reject silent trust promotions',()=>{
  const records = {'github:example':{level:'official',evidence:'https://example.org/review'}};
  assert.throws(()=>checkRegistry({...updated,publishers:records},base),/separately/);
  checkRegistry({...base,publishers:records},base);
});

test('review compares downloaded source and manifest against listing',async()=>{
  const sha=example.repository.split('/').pop();
  const request=async url=>url.includes('api.github.com') ? Response.json({sha}) :
    url.endsWith('addon.json') ? Response.json({id:example.id,version:example.version,client:{entry:'client.js'}}) :
    new Response('hello');
  const listing = entry({path:'pkg',integrity:pin(Buffer.from('hello'))});
  await verifySource(listing,request);
  await assert.rejects(verifySource({...listing,version:'2.0.0'},request),/version mismatch/);
  await assert.rejects(verifySource({...listing,integrity:'bad'},request),/integrity mismatch/);
  await assert.rejects(verifySource({...listing,repository:'https://example.org'},request),/direct sources/);
});

test('summary uses the current template and leaves personal certification unchecked',()=>{
  const body=summary(entry({description:'## Example heading'}));
  assert.match(body,/^    ## Example heading$/m);
  assert.match(body,/^- \[ \] I confirm/m);
  assert.ok(!body.includes('[x] I confirm'));
});
