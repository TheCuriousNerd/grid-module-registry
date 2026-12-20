// SPDX-License-Identifier: MIT
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, symlinkSync, readFileSync, writeFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('CLI check, add, failed edit, upgrade and removal', t => {
  const cwd = mkdtempSync(join(tmpdir(),'grid-catalog-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const read = name => JSON.parse(readFileSync(join(cwd,name)));
  const save = (name, data) => writeFileSync(join(cwd,name),JSON.stringify(data));
  const run = (...args) => spawnSync(process.execPath,
    [fileURLToPath(new URL('submit.mjs', import.meta.url)),...args], {cwd,encoding:'utf8'}).status;
  save('index.json',{format:'grid-module-registry',version:1,modules:[]});
  save('history.json',{format:'grid-module-history',version:1,releases:[]});
  save('publishers.json',{});
  const sample = JSON.parse(readFileSync(new URL('../examples/listing.json',import.meta.url)));
  save('draft.json',sample);
  assert.equal(run('check','draft.json'),0);
  assert.equal(read('index.json').modules.length,0);
  assert.equal(run('apply','draft.json'),0);
  const corrected = {...sample,description:'New description'};
  save('draft.json',corrected);
  assert.equal(run('check','draft.json'),0);
  assert.equal(run('apply','draft.json'),0);
  save('draft.json',{...corrected,path:'changed.js'});
  assert.equal(run('apply','draft.json'),1);
  assert.deepEqual(read('index.json').modules,[corrected]);
  assert.equal(read('history.json').releases.length,0);
  const update={...sample,version:'1.0.1',releaseNotes:'Fixed undo.',integrity:'sha256-'+'f'.repeat(64)};
  save('draft.json',update);
  assert.equal(run('apply','draft.json'),0);
  assert.deepEqual(read('history.json').releases,[corrected]);
  assert.equal(run('remove',sample.id),0);
  assert.deepEqual(read('history.json').releases,[corrected,update]);
  assert.deepEqual(read('index.json').modules,[]);
});

test('a symlinked CLI still rejects an invalid catalog', {skip:process.platform==='win32'}, t => {
  const dir = mkdtempSync(join(tmpdir(),'catalog-link-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const link = join(dir,'check.mjs');
  symlinkSync(fileURLToPath(new URL('catalog.mjs', import.meta.url)),link);
  writeFileSync(join(dir,'invalid.json'),'{}');
  const result = spawnSync(process.execPath,[link,'invalid.json'],{cwd:dir,encoding:'utf8'});
  assert.equal(result.status,1);
  assert.match(result.stderr,/Expected a v1 registry/);
});

test('channel command prepares a merged draft without writing the catalog', t => {
  const cwd = mkdtempSync(join(tmpdir(),'grid-channels-'));
  t.after(()=>rmSync(cwd,{recursive:true,force:true}));
  const fixture = JSON.parse(readFileSync(new URL('../examples/channels.json',import.meta.url)));
  const {channels,...main} = fixture;
  const save = (name,value) => writeFileSync(join(cwd,name),JSON.stringify(value));
  const index = {format:'grid-module-registry',version:1,modules:[main]};
  save('index.json',index);
  save('history.json',{format:'grid-module-history',version:1,releases:[]});
  save('publishers.json',{});
  save('beta.json',channels.beta);
  const run = (...args) => spawnSync(process.execPath,
    [fileURLToPath(new URL('submit.mjs',import.meta.url)),...args],{cwd,encoding:'utf8'});
  const result = run('channel','beta','beta.json');
  assert.equal(result.status,0,result.stderr);
  assert.deepEqual(JSON.parse(result.stdout),fixture);
  assert.deepEqual(JSON.parse(readFileSync(join(cwd,'index.json'))),index);
  save('draft.json',fixture);
  assert.equal(run('apply','draft.json').status,0);
  assert.equal(run('channel','custom','beta.json').status,1);
  const promotion = run('promote',main.id,'beta','stable');
  assert.equal(promotion.status,0,promotion.stderr);
  assert.deepEqual(JSON.parse(promotion.stdout),{...channels.beta,channel:'stable'});
  assert.deepEqual(JSON.parse(readFileSync(join(cwd,'index.json'))).modules,[fixture]);
  assert.deepEqual(JSON.parse(readFileSync(join(cwd,'history.json'))).releases,[]);
});
