// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initialDraft, propose, promotionDraft, summary} from './submit.mjs';
import {review} from './review.mjs';
import {checkRegistry} from './catalog.mjs';

const entry = JSON.parse(readFileSync(new URL('../examples/listing.json',import.meta.url)));
const blank = {index:{format:'grid-module-registry',version:1,modules:[]},
  history:{format:'grid-module-history',version:1,releases:[]},publishers:{}};
const base = propose(blank,entry);
const patch = {...entry,version:'1.0.1'};
const noted = {...patch,releaseNotes:'Fixed undo when erasing a sketch.'};

test('require a short note for updates, new channels and returns, including hand-edited PRs',()=>{
  const raw = {index:{...base.index,modules:[patch]},history:{...base.history,releases:[entry]},publishers:{}};
  assert.throws(()=>checkRegistry(raw,base),/releaseNotes/);
  assert.throws(()=>propose(base,{...entry,channels:{beta:patch}}),/releaseNotes/);
  assert.throws(()=>propose(propose(base,null,entry.id),patch),/releaseNotes/);
  for (const releaseNotes of [null,[],false,' ','one\ntwo','a\u2028b','b'.repeat(1001)])
    assert.throws(()=>propose(base,{...patch,releaseNotes}),/releaseNotes/);
  assert.doesNotThrow(()=>checkRegistry(base,base));
});

test('notes survive promotion, review and archival, including a legacy promotion without notes',()=>{
  const beta = propose(base,{...entry,channels:{beta:noted}});
  const promoted = propose(beta,promotionDraft(beta,entry.id,'beta','stable'));
  assert.equal(promoted.index.modules[0].releaseNotes,noted.releaseNotes);
  assert.ok(summary(noted).includes(noted.releaseNotes));
  assert.ok(review(base,beta).includes(noted.releaseNotes));
  assert.equal(propose(promoted,null,entry.id).history.releases.at(-1).releaseNotes,noted.releaseNotes);
  const first = propose(blank,{...entry,channel:'beta'});
  assert.doesNotThrow(()=>promotionDraft(first,entry.id,'beta','stable'));
});

const repo = 'https://github.com/example/sketchbook';
const sha = 'a'.repeat(40);
function build(body,tagSha=sha) {
  return initialDraft(repo,'client.js','v1',async (url,options)=>{
    assert.equal(options.credentials,'omit');
    assert.equal(options.redirect,'error');
    if (url.endsWith('/commits/v1')) return Response.json({sha});
    if (url.endsWith('/client.js')) return new Response('hello');
    if (url.endsWith('/releases/tags/v1')) return body === null ? new Response('',{status:404}) :
      Response.json({tag_name:'v1',draft:false,body});
    if (url.endsWith('/commits/refs/tags/v1')) return Response.json({sha:tagSha});
    throw new Error('Unexpected request');
  });
}
test('GitHub suggests editable notes only for the pinned tag without executing Markdown',async()=>{
  const draft = await build('## Changes\r\n\r\nFixed undo.\nMore details.');
  assert.equal(draft.releaseNotes,'Fixed undo.');
  assert.equal(draft.links.changelog,repo+'/releases/tag/v1');
  assert.equal((await build('Wrong branch','b'.repeat(40))).links,undefined);
  for (const body of [null,'','a'.repeat(1001),'a\u202eb'])
    assert.equal((await build(body)).releaseNotes,undefined);
  assert.match(summary({...noted,releaseNotes:'- [x] @user'}),/^    Release notes: - \[x\] @user$/m);
});
