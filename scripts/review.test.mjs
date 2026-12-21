// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {review} from './review.mjs';
import {propose} from './submit.mjs';

const sample = JSON.parse(readFileSync(new URL('../examples/listing.json',import.meta.url)));
const blank = {index:{format:'grid-module-registry',version:1,modules:[]},
  history:{format:'grid-module-history',version:1,releases:[]}, publishers:{}};
const base = propose(blank,sample);
const patch = {...sample,version:'1.0.1',releaseNotes:'Fixed undo.',integrity:'sha256-'+'f'.repeat(64),
  repository:sample.repository.replace(/[a-f0-9]{40}$/, 'a'.repeat(40))};

test('new, delisted and returning releases have distinct review paths',()=>{
  assert.match(review(blank,base),/New listing.*Full review/s);
  const removed = propose(base,null,sample.id);
  assert.match(review(base,removed),/Delisting.*publisher authorization for voluntary withdrawal/s);
  assert.match(review(removed,propose(removed,patch)),/Relisting.*Full review/s);
  assert.match(review(base,base),/No active listing changes/);
});

test('routine patch shows source and pin changes without extra flags',()=>{
  const output = review(base,propose(base,patch));
  assert.match(output,/1.0.0 → 1.0.1/);
  assert.match(output,/repository .*→/);
  assert.match(output,/integrity .*→/);
  assert.doesNotMatch(output,/Closer review/);
  assert.match(output,/Maintainer approval required/);
});

test('summarizes changed disclosures, including removed fields, as inert text',()=>{
  const next = structuredClone(patch);
  next.privacy.network = '## heading\u2028@user';
  assert.throws(()=>propose(base,next),/privacy.network/);
  next.privacy.network = '## heading @user';
  next.license.redistribution = 'restricted';
  next.compatibility.required = [];
  next.publisher.name = 'Changed';
  next.path = 'new.js';
  delete next.links;
  const output = review(base,propose(base,next));
  assert.match(output,/Closer review.*Permissions.*License.*dependencies.*Publisher.*Source location/);
  assert.match(output,/privacy.network  "none" → "## heading @user"/);
  assert.match(output,/compatibility.required .*→ \[\]/);
  assert.match(output,/links .*→ \(absent\)/);
  assert.doesNotMatch(output,/^@user/m);
});

test('trusted CLI writes the Actions summary and still rejects transfers and missing archives',t=>{
  const cwd = mkdtempSync(join(tmpdir(),'grid-review-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const approved = join(cwd,'approved');
  mkdirSync(approved);
  const report = join(cwd,'summary.md');
  function save(folder,state) {
    for (const [key,value] of Object.entries(state)) writeFileSync(join(folder,key+'.json'),JSON.stringify(value));
  }
  save(approved,base);
  function run(next) {
    save(cwd,next);
    writeFileSync(report,'');
    return spawnSync(process.execPath,[fileURLToPath(new URL('review.mjs',import.meta.url)),approved],
      {cwd,encoding:'utf8',env:{...process.env,GITHUB_STEP_SUMMARY:report}});
  }
  const next = propose(base,structuredClone(patch));
  assert.equal(run(next).status,0);
  assert.match(readFileSync(report,'utf8'),/Update/);
  const entry = next.index.modules[0];
  entry.publisher.id = 'github:another';
  entry.repository = entry.repository.replace('/example/','/another/');
  assert.match(run(next).stderr,/Publisher changed/);
  assert.match(readFileSync(report,'utf8'),/Blocked.*publisher identity/);
  assert.match(run({...propose(base,patch),history:blank.history}).stderr,/Archive the exact/);
});

test('free proprietary listings remain eligible and external service charges prompt review',()=>{
  const entry = {...sample,license:{name:'Proprietary',url:'https://example.org/terms',redistribution:'restricted'},
    privacy:{...sample.privacy,subscriptions:'Optional API bills per request.'}};
  const report = review(blank,propose(blank,entry));
  assert.match(report,/all module features are free/);
  assert.match(report,/Service disclosure: "Optional API bills per request."/);
  assert.doesNotMatch(report,/Blocked/);
  assert.doesNotMatch(review(blank,base),/Service disclosure:/);
});

test('new donation links require review of voluntary access even on corrections',()=>{
  const next = propose(base,{...sample,links:{...sample.links,donate:'https://example.org/donate'}});
  const report = review(base,next);
  assert.match(report,/donations are optional and unlock no features/);
  assert.match(report,/Publisher authorization required/);
});
