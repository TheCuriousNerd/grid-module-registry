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
  save('draft.json',{...sample,description:'New description'});
  assert.equal(run('apply','draft.json'),1);
  assert.deepEqual(read('index.json').modules,[sample]);
  assert.equal(read('history.json').releases.length,0);
  const update={...sample,version:'1.0.1',integrity:'sha256-'+'f'.repeat(64)};
  save('draft.json',update);
  assert.equal(run('apply','draft.json'),0);
  assert.deepEqual(read('history.json').releases,[sample]);
  assert.equal(run('remove',sample.id),0);
  assert.deepEqual(read('history.json').releases,[sample,update]);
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
