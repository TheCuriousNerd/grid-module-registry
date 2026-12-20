// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { submission } from './wizard.mjs';
import { detectLicense } from './listing.mjs';
import { assist } from './handoff.mjs';
import { prompts, testChecklist } from './questions.mjs';
import { certified } from './certification.mjs';
import { readFileSync } from 'node:fs';

const empty = {index:{format:'grid-module-registry',version:1,modules:[]},
  history:{format:'grid-module-history',version:1,releases:[]},publishers:{}};
const repo = 'https://github.com/example/sketchbook';
const sha = 'a'.repeat(40);
const url = repo+'/releases/tag/v1.0.0';
const template = readFileSync(new URL('../.github/pull_request_template.md',import.meta.url),'utf8');

function mock(requests) {
  return async (address,options)=>{
    requests.push(address);
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    if (address.endsWith('/license?ref='+sha)) return Response.json({license:{spdx_id:'MIT'},path:'LICENSE'});
    if (address.includes('/commits/')) return Response.json({sha});
    if (address.endsWith('/releases/tags/v1.0.0'))
      return Response.json({tag_name:'v1.0.0',body:'First release.'});
    if (address.endsWith('/addon.json')) return Response.json({id:'ext.example.sketchbook',version:'1.0.0',
      name:'Sketchbook',description:'Draw sketches.',client:{entry:'dist/client.js'}});
    if (address.endsWith('/client.js')) return new Response('throw Error("Never execute")');
    throw new Error('Unexpected address');
  };
}
function session(answers) {
  const log=[], requests=[], labels=[];
  const q = prompts(async label=>{
    labels.push(label);
    assert.ok(answers.length,'Missing answer for '+label);
    return answers.shift();
  },s=>log.push(s));
  return {q,log,requests,labels,run:()=>submission(q,empty,mock(requests))};
}

test('Sketchbook takes 15 interactions through declining the branch, without skipping consent',async()=>{
  const s = session(['new','beta',url,'permitted','3, drawing, sketching','1,2,3','Example Studio',
    'Pencil and eraser only.','1,5','Selected drawings','Local until deleted.','Example author','0','yes','no']);
  const proposal = await s.run();
  await assist(s.q,proposal,()=>assert.fail('Git must not run'));
  assert.equal(s.labels.length,15);
  assert.equal(proposal.entry.license.url,repo+'/blob/'+sha+'/LICENSE');
  assert.deepEqual(proposal.entry.tags,['drawing','sketching']);
  assert.deepEqual(proposal.entry.compatibility.required,[{id:'core.ui',range:'*'}]);
  assert.equal(proposal.entry.privacy.accounts,'none');
  assert.match(proposal.body,/Selected drawings/);
  assert.match(proposal.body,/Upgrade: not applicable/);
  assert.doesNotMatch(proposal.body,/"runtime":/);
  assert.ok(!certified(proposal.body,template));
  assert.equal(s.requests.filter(q=>q.endsWith('/client.js')).length,1);
});

test('a simple tested module uses one lifecycle prompt and stays within budget',async()=>{
  const s = session(['new','stable',url,'unknown','development','0','0','publisher','1,2','0.0.42','PPPPPN','y','n']);
  const proposal=await s.run();
  await assist(s.q,proposal,()=>assert.fail('No Git consent'));
  assert.equal(s.labels.length,13);
  assert.equal(s.labels.filter(label=>label.includes('Lifecycle results')).length,1);
  assert.match(proposal.body,/Install: passed/);
  assert.match(proposal.body,/Untested: linux/);
  assert.equal(proposal.entry.license.redistribution,'unknown');
});

test('back and targeted edits rebuild dependent answers without repeating GitHub calls',async()=>{
  const s=session(['new','beta',url,'edit','Other',':back','Proprietary','https://example.org/license',
    'restricted','Audio & Music','0','0','author','0',':answers',':edit 8','Creativity','0','0','author','0','yes']);
  const result=await s.run();
  assert.equal(result.entry.category,'Creativity');
  assert.equal(result.entry.license.name,'Proprietary');
  assert.equal(s.requests.filter(q=>q.includes('/license?ref=')).length,1);
  assert.equal(s.labels.filter(label=>label.includes('Confirm free features')).length,3);
  assert.ok(s.log.some(s=>s.includes('Revisiting Category')));
});

test('blank privacy and final review fail closed, :quit cancels',async()=>{
  const s=session(['new','beta',url,'permitted','Creativity','0','','0','author','0','']);
  assert.equal(await s.run(),undefined);
  assert.equal(s.labels.filter(label=>label.includes('What applies')).length,2);
  await assert.rejects(session(['new','alpha',url,':quit']).run(),/Stopped/);
});

test('unavailable, uncertain and unsafe license suggestions fall back to manual input',async()=>{
  for (const result of [null,{license:{spdx_id:'NOASSERTION'},path:'LICENSE'},
      {license:{spdx_id:'MIT'},path:'../license'},{license:{spdx_id:'MIT\nInjected'},path:'LICENSE'}]) {
    const response=async()=>result ? Response.json(result) : new Response(null,{status:404});
    assert.equal(await detectLicense(repo+'/tree/'+sha,response),undefined);
  }
  assert.equal(await detectLicense('https://example.org',()=>assert.fail('Unexpected request')),undefined);
});

test('mixed lifecycle results ask for failure details and reject incomplete answers',async()=>{
  const s=session(['1','0.0.42','PP','p p f u u n','Cannot save']);
  const results=await testChecklist(s.q,true);
  assert.ok(results.includes('Basic functionality: failed'));
  assert.ok(results.includes('Failure details: Cannot save'));
});
