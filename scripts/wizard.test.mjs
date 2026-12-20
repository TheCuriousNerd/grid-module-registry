// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {prompts,privacyQuestions} from './questions.mjs';
import {submission} from './wizard.mjs';
import {propose} from './listing.mjs';
import {checkRegistry} from './catalog.mjs';
import {certified} from './certification.mjs';

const sample = JSON.parse(readFileSync(new URL('../examples/listing.json',import.meta.url)));
const template = readFileSync(new URL('../.github/pull_request_template.md',import.meta.url),'utf8');
const blank = {index:{format:'grid-module-registry',version:1,modules:[]},
  history:{format:'grid-module-history',version:1,releases:[]},publishers:{}};
const tested = ['yes','maintainer','Reviewed','yes','SHA-256','0.0.42','1,2','1','1','1','1','1','4','none'];
function scripted(answers,log=[]) {
  const queue = [...answers];
  return prompts(async label=>{
    log.push(label);
    assert.ok(queue.length,'Unexpected question: '+label);
    return queue.shift();
  },s=>log.push(s));
}
const remote = async url => {
  if (url.includes('/commits/')) return Response.json({sha:'b'.repeat(40)});
  if (url.endsWith('addon.json')) return Response.json({id:sample.id,name:sample.name,description:sample.description,
    version:'1.2.0',client:{entry:'client.js'}});
  if (url.endsWith('/client.js')) return new Response('throw Error("do not run")');
  throw new Error('Unexpected URL');
};

test('guided GitHub release collects only relevant disclosures and leaves the checkbox empty',async()=>{
  const log=[];
  const answers = ['new','beta','github','https://github.com/example/sketchbook','','HEAD',
    '','','','','Creativity','drawing','active','n','beta','independent','','MIT','https://example.org/license',
    'permitted','>=0.0.42','n','unrestricted','1,5','selected files','until deleted','y','n','n',...tested];
  const result = await submission(scripted(answers,log),blank,remote);
  assert.equal(result.entry.privacy.hardware,'none');
  assert.equal(result.entry.privacy.data,'selected files');
  assert.equal(result.entry.channel,'beta');
  assert.equal(result.entry.publisher.id,'github:example');
  assert.match(result.body,/Install: passed/);
  assert.match(result.body,/Untested: linux/);
  assert.ok(!certified(result.body,template));
  assert.ok(certified(result.body.replace('- [ ] I confirm','- [x] I confirm'),template));
  assert.equal(blank.index.modules.length,0);
  assert.ok(!log.some(s=>s.startsWith('Hardware such') && s.endsWith(' > ')));
});

test('blank checklist and unconfirmed answers cannot silently assert none',async()=>{
  const answers = ['unrestricted','','0','no','unrestricted','2','public API','yes'];
  assert.equal((await privacyQuestions(scripted(answers))).network,'public API');
  await assert.rejects(privacyQuestions(scripted(['unrestricted','0',':quit'])),/Stopped/);
});

test('guided update keeps declarations, refreshes pins and archives exactly the prior version',async()=>{
  const state = propose(blank,sample);
  const answers = ['update','','','','','/','HEAD','Added brushes','0','n',...tested];
  const result = await submission(scripted(answers),state,remote);
  assert.deepEqual(result.entry.privacy,sample.privacy);
  assert.notEqual(result.entry.integrity,sample.integrity);
  assert.deepEqual(result.next.history.releases,[sample]);
  assert.equal(result.entry.version,'1.2.0');
  checkRegistry(result.next,state);
});

test('draft, correction, promotion and withdrawal previews do not modify the original catalog',async()=>{
  const draft = await submission(scripted(['draft',fileURLToPath(new URL('../examples/channels.json',import.meta.url)),...tested]),blank);
  const state = draft.next;
  const correction = await submission(scripted(['correct','','stable','1','New wording','','','y','community','typo']),state);
  assert.equal(correction.entry.description,'New wording');
  assert.equal(correction.next.history.releases.length,0);
  const promoted = await submission(scripted(['promote','','beta','stable',...tested]),state);
  assert.equal(promoted.entry.version,'1.1.0');
  const removed = await submission(scripted(['withdraw','','y','publisher','withdraw']),state);
  assert.equal(removed.next.history.releases.length,2);
  assert.equal(state.history.releases.length,0);
  assert.ok(!certified(removed.body,template));
  assert.equal(await submission(scripted(['withdraw','','n']),state),undefined);
});

test('invalid platform, relationship and maturity claims fail closed',()=>{
  const support = {windows:'supported',macos:'limited',linux:'untested',mobile:'unsupported',webxr:'untested',browser:'supported'};
  const link = {type:'replacement',id:'ext.other',publisher:'github:other',details:'Reads version 1 files'};
  const valid = {...sample,platforms:support,limitations:'macOS needs keyboard',relationships:[link]};
  propose(blank,valid);
  for(const fields of [{platforms:{}},{platforms:{...support,extra:'limited'}},{limitations:undefined},
    {maturity:'gold'},{maintenance:'verified'},{relationships:[link,link]},
    {relationships:[{...link,details:undefined}]},{relationships:[{...link,id:sample.id,publisher:sample.publisher.id}]}])
    assert.throws(()=>propose(blank,{...valid,...fields}));
});
