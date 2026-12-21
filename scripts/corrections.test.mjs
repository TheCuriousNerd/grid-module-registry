// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {checkRegistry} from './catalog.mjs';
import {propose} from './submit.mjs';
import {review} from './review.mjs';

const listing = JSON.parse(readFileSync(new URL('../examples/channels.json',import.meta.url)));
const blank = {index:{format:'grid-module-registry',version:1,modules:[]},
  history:{format:'grid-module-history',version:1,releases:[]},publishers:{}};
const base = propose(blank,listing);
const {beta} = listing.channels;

test('all allowed fields can change on an active channel without changing siblings or history',()=>{
  const corrected = {...beta,description:'Sketch together.',category:'Other',tags:['art'],
    links:{documentation:'https://example.org/docs',support:'https://example.org/support',
      donate:'https://example.org/donate',screenshots:['https://example.org/preview.png']}};
  const next = propose(base,{...listing,channels:{beta:corrected}});
  assert.deepEqual(next.history,base.history);
  const report = review(base,next);
  assert.match(report,/Metadata correction · ext.example.sketchbook@beta/);
  assert.match(report,/links.documentation/);
  assert.doesNotMatch(report,/@stable|Release notes:/);
  const reverted = propose(next,listing);
  assert.deepEqual(reverted,base);
});

test('a presentation edit cannot conceal same-version changes in a PR or local draft',()=>{
  for (const patch of [
    {name:'Other'}, {path:'new.js'}, {repository:listing.repository},
    {integrity:listing.integrity}, {privacy:{...beta.privacy,network:'Cloud sync'}},
    {compatibility:{...beta.compatibility,optional:[]}}, {license:{...beta.license,redistribution:'unknown'}},
    {publisher:{...beta.publisher,name:'Another'}}, {releaseNotes:'New notes'},
    {links:{changelog:'https://example.org/changes'}},
    {signature:{algorithm:'Ed25519',keyId:'another',url:'https://example.org/new.sig'}}
  ]) {
    const changed = {...listing,channels:{beta:{...beta,description:'Typo fix',...patch}}};
    assert.throws(()=>propose(base,changed),/Duplicate release/);
    assert.throws(()=>checkRegistry({...base,index:{...base.index,modules:[changed]}},base),/Archive/);
  }
  assert.throws(()=>propose(base,{...listing,links:{support:'http://example.org'}}),/invalid link/);
});

test('archived descriptions remain immutable and promotions preserve the original text',()=>{
  const removed = propose(base,null,listing.id);
  const changed = structuredClone(removed);
  changed.history.releases[0].description = 'Edited after archival';
  assert.throws(()=>checkRegistry(changed,removed),/append-only/);
  assert.throws(()=>propose(base,{...beta,channel:'stable',description:'Changed in promotion'}),/Duplicate release/);
});

test('ordinary corrections need review and new screenshots prompt a rights check',()=>{
  const corrected = {...listing,description:'Sketch together.',links:{
    documentation:'https://example.org/docs',screenshots:['https://example.org/drawing.png']}};
  const report = review(base,propose(base,corrected));
  assert.match(report,/Community corrections/);
  assert.match(report,/screenshot rights/);
  assert.doesNotMatch(report,/Publisher authorization required/);
});

test('review identifies sensitive destinations added, replaced or removed in any channel',()=>{
  for (const key of ['donate','support']) {
    const change = url => ({...listing,channels:{beta:{...beta,links:{[key]:url}}}});
    const added = propose(base,change('https://example.org/contact'));
    const replaced = propose(added,change('https://example.org/other'));
    for (const [old,next] of [[base,added],[added,replaced],[replaced,base]]) {
      const report = review(old,next);
      assert.match(report,/Metadata correction .*@beta/);
      assert.ok(report.includes('Publisher authorization required** — '+key));
    }
    const typo = propose(added,{...added.index.modules[0],description:'Fixed typo.'});
    assert.doesNotMatch(review(added,typo),/Publisher authorization required/);
  }
});
