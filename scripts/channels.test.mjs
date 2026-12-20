// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validate, checkRegistry, releases} from './catalog.mjs';
import {channelDraft, promotionDraft, propose, summary, verifyListing} from './submit.mjs';
import {review} from './review.mjs';

const listing = JSON.parse(readFileSync(new URL('../examples/channels.json',import.meta.url)));
const {channels:{beta},channel,channels,...stable} = listing;
const blank = {index:{format:'grid-module-registry',version:1,modules:[]},
  history:{format:'grid-module-history',version:1,releases:[]},publishers:{}};
const state = propose(blank,listing);
const validateOne = entry => validate(Buffer.from(JSON.stringify({...blank.index,modules:[entry]})));

test('all four channels fit one v1 entry and one PR certification',()=>{
  const entry = {...listing,channels:{beta,alpha:{...beta,version:'1.2.0-alpha.1'},
    nightly:{...beta,version:'1.2.0-nightly.1'}}};
  assert.equal(validateOne(entry),1);
  const body = summary(entry);
  assert.match(body,/Default channel: stable/);
  for (const name of Object.keys(entry.channels)) assert.ok(body.includes('Channel: '+name));
  assert.equal(body.match(/I confirm/g).length,1);
  assert.throws(()=>validateOne({...entry,channels:{beta:{...beta, tags:Array.from({length:12000},(_,i)=>'x'.repeat(50)+i)}}}),/512 KiB/);
});

test('nested releases require full metadata, unique versions and the same identity',()=>{
  for (const bad of [null,[],{}, {stable:beta},{custom:beta},{beta:null},{beta:{version:beta.version}},
    {beta:{...beta,channel:'alpha'}},{beta:listing},{beta:{...beta,id:'ext.other'}},
    {beta:{...beta,publisher:{id:'github:other',name:'Other'},repository:beta.repository.replace('/example/','/other/')}},
    {beta:{...beta,version:stable.version+'+build'}},{beta:{...beta,integrity:'bad'}},
    {beta:{...beta,privacy:undefined}},{beta:{...beta,repository:'https://github.com/example/demo/tree/main'}}])
    assert.throws(()=>validateOne({...listing,channels:bad}));
  assert.throws(()=>validateOne({...listing,channel:'dev'}));
  assert.throws(()=>validateOne({...listing,channel:'beta'}));
});

test('beta update archives only beta, flags sensitive changes and protects immutable history',()=>{
  const update = {...beta,version:'1.1.1',privacy:{...beta.privacy,network:'Sync'}};
  const next = propose(state,channelDraft(state,'beta',update));
  assert.deepEqual(next.history.releases,[{...beta,channel:'beta'}]);
  assert.deepEqual(releases(next.index.modules[0])[0],stable);
  const report = review(state,next);
  assert.match(report,/sketchbook@beta/);
  assert.match(report,/Closer review.*Permissions/);
  assert.doesNotMatch(report,/@stable/);
  assert.throws(()=>checkRegistry({...next,history:blank.history},state),/Archive/);
  assert.throws(()=>propose(next,listing),/Duplicate release/);
  assert.throws(()=>propose(next,{...stable,version:'1.2.0'}),/preserve/);
  assert.throws(()=>checkRegistry({...blank,history:{...blank.history,releases:[listing]}}),/channels/);
});

test('default updates, switching defaults, removal and delisting preserve distinct history',()=>{
  const next = propose(state,channelDraft(state,'stable',{...stable,version:'1.0.1',releaseNotes:'Fixed undo.'}));
  assert.deepEqual(next.history.releases,[stable]);
  assert.deepEqual(next.index.modules[0].channels.beta,beta);
  const switched = propose(state,{...beta,channel:'beta',channels:{stable}});
  assert.match(review(state,switched),/Default channel changed/);
  assert.deepEqual(switched.history.releases,[]);
  const drop = propose(state,{...stable,channel:'stable'});
  assert.deepEqual(drop.history.releases,[{...beta,channel:'beta'}]);
  const removed = propose(state,null,stable.id);
  assert.match(review(state,drop),/Channel retirement · ext.example.sketchbook@beta.*Remaining default: stable 1.0.0/s);
  assert.doesNotMatch(review(state,drop),/voluntary withdrawal/);
  assert.doesNotMatch(review(state,switched),/Channel retirement/);
  assert.doesNotMatch(review(state,removed),/Channel retirement/);
  assert.deepEqual(removed.history.releases,[stable,{...beta,channel:'beta'}]);
  assert.equal(removed.index.modules.length,0);
});

test('beta dependencies cannot impersonate a known publisher',()=>{
  const dep = beta.compatibility.optional[0];
  const other = {...stable,id:dep.id,repository:stable.repository.replace('/example/','/other/'),
    publisher:{id:'github:other',name:'Other'},compatibility:{runtime:'*',required:[],optional:[]}};
  const draft = {...listing,compatibility:other.compatibility};
  assert.throws(()=>propose(propose(blank,other),draft),/Dependency publisher mismatch/);
});

test('online verification checks every GitHub channel and reports a bad nested pin',async()=>{
  const request = async url => url.includes('api.github.com') ? Response.json({sha:url.split('/').pop()}) :
    new Response(url.includes('b'.repeat(40)) ? 'beta' : 'hello');
  await verifyListing(listing,request);
  await assert.rejects(verifyListing({...listing,channels:{beta:{...beta,integrity:stable.integrity}}},request),/beta: .*integrity/);
});

test('a nonstable default is preserved and mixed sources report all verification gaps',async()=>{
  const initial = propose(blank,{...beta,channel:'beta'});
  const next = channelDraft(initial,'beta',{...beta,version:'1.1.1'});
  assert.equal(next.channel,'beta');
  assert.equal(propose(initial,next).history.releases[0].channel,'beta');
  const direct = {...stable,revision:'a'.repeat(40),url:'https://raw.githubusercontent.com/example/sketchbook/'+ 'a'.repeat(40)+'/client.js'};
  delete direct.repository;
  delete direct.path;
  const request = async url => url.includes('api.github.com') ? Response.json({sha:url.split('/').pop()}) : new Response('changed');
  await assert.rejects(verifyListing({...direct,channels:{beta}},request),/stable: .*direct sources.*\nbeta: .*integrity/);
});

test('publisher defaults allow early releases but Nightly stays opt-in, including after removal',()=>{
  for (const channel of ['stable','alpha','beta']) {
    assert.equal(validateOne({...stable,channel}),1);
  }
  const nightly = {...beta,version:'1.1.0-nightly.1'};
  assert.throws(()=>validateOne({...nightly,channel:'nightly'}),/opt-in/);
  assert.throws(()=>validateOne({...nightly,channel:'nightly',channels:{stable}}),/opt-in/);
  const active = propose(blank,{...stable,channels:{nightly}});
  const removed = propose(active,{...stable,channel:'stable'});
  assert.deepEqual(removed.history.releases,[{...nightly,channel:'nightly'}]);
  checkRegistry(removed,active);
});

test('promotion keeps signed release metadata and archives only the displaced destination',()=>{
  const signed = {...beta,signature:{algorithm:'Ed25519',keyId:'example',url:'https://example.org/client.sig'}};
  const base = propose(blank,{...listing,channels:{beta:signed}});
  const draft = promotionDraft(base,stable.id,'beta','stable');
  assert.deepEqual(draft,{...signed,channel:'stable'});
  const next = propose(base,draft);
  assert.deepEqual(next.history.releases,[stable]);
  assert.deepEqual(base.index.modules[0].channels.beta,signed);
  const report = review(base,next);
  assert.match(report,/Promotion.*Exact release from beta/s);
  assert.doesNotMatch(report,/Channel retirement/);
  assert.throws(()=>checkRegistry({...next,history:blank.history},base),/Archive/);
  for (const patch of [{signature:undefined},{integrity:stable.integrity},{repository:stable.repository},
    {privacy:{...beta.privacy,network:'Sync'}},{compatibility:{...beta.compatibility,runtime:'*'}},
    {version:beta.version+'+label'}]) {
    const changed = JSON.parse(JSON.stringify({...draft,...patch}));
    assert.throws(()=>propose(base,changed),/Duplicate release/);
    assert.throws(()=>checkRegistry({...next,index:{...next.index,modules:[changed]}},base),/Archive/);
  }
});

test('promotion preserves unrelated streams and can promote a single default',()=>{
  const nightly = {...beta,version:'1.2.0-nightly.1'};
  const base = propose(blank,{...listing,channels:{beta,nightly}});
  const draft = promotionDraft(base,stable.id,'nightly','alpha');
  assert.deepEqual(draft,{...listing,channels:{beta,alpha:nightly}});
  assert.deepEqual(propose(base,draft).history.releases,[]);
  const only = propose(blank,{...beta,channel:'beta'});
  const promoted = promotionDraft(only,stable.id,'beta','stable');
  assert.deepEqual(promoted,{...beta,channel:'stable'});
  assert.match(review(only,propose(only,promoted)),/Default channel changed/);
  for (const pair of [['beta','beta'],['stable','beta'],['alpha','beta'],['beta','unknown'],['bad','stable']])
    assert.throws(()=>promotionDraft(state,stable.id,...pair));
  assert.throws(()=>promotionDraft(state,'ext.absent','beta','stable'));
});

test('channel selection and promotion preserve both numeric and prerelease versions',()=>{
  for (const version of ['1.1.0','1.1.0-beta.1']) {
    const release = {...beta,version};
    const initial = propose(blank,{...release,channel:'alpha'});
    const candidate = propose(initial,promotionDraft(initial,release.id,'alpha','beta'));
    const promoted = promotionDraft(candidate,release.id,'beta','stable');
    assert.deepEqual(promoted,{...release,channel:'stable'});
    assert.deepEqual(propose(candidate,promoted).history.releases,[]);
  }
});
