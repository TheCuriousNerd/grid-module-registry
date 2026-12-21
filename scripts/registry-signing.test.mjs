// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { appendFileSync, copyFileSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkRegistry } from './catalog.mjs';
import { propose } from './submit.mjs';
import { publicPins, snapshot, signSnapshot, verifySnapshot } from './registry-signing.mjs';

const [major,minor] = process.versions.node.split('.').map(Number);
const options = {skip:major < 24 || (major === 24 && minor < 8) ? 'ML-DSA requires a signing-capable Node runtime' : false};
function fixture(t) {
  const folder = mkdtempSync(join(tmpdir(),'grid-sign-test-'));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  for (const name of ['index.json','history.json','publishers.json'])
    copyFileSync(new URL('../'+name,import.meta.url),join(folder,name));
  const keys = {}, pins = {};
  for (const alg of ['ed25519','ml-dsa-65']) {
    const pair = generateKeyPairSync(alg);
    keys[alg] = pair.privateKey;
    pins[alg] = pair.publicKey;
  }
  const hashes = snapshot(folder);
  const signed = signSnapshot(hashes,7,keys,pins);
  return {folder,keys,pins,hashes,signed};
}

test('registry pins match and disposable keys cannot sign as the official registry',options,t=>{
  const {keys,hashes,signed} = fixture(t);
  const official = publicPins();
  assert.throws(()=>verifySnapshot(hashes,signed,official),/Invalid signature/);
  assert.throws(()=>signSnapshot(hashes,7,keys,official),/Invalid signature/);
});

test('both signatures, fixed key identity and a current revision are mandatory',options,t=>{
  const {hashes,pins,signed} = fixture(t);
  assert.equal(verifySnapshot(hashes,JSON.parse(JSON.stringify(signed)),pins,7),7);
  for (const alg of ['ed25519','ml-dsa-65']) {
    const partial = {...signed};
    delete partial[alg];
    assert.throws(()=>verifySnapshot(hashes,partial,pins));
    const bytes = Buffer.from(signed[alg],'base64');
    bytes[0] ^= 1;
    assert.throws(()=>verifySnapshot(hashes,{...signed,[alg]:bytes.toString('base64')},pins));
  }
  for (const change of [{revision:8},{revision:0},{format:'other'},{keyId:'other'},{extra:true}])
    assert.throws(()=>verifySnapshot(hashes,{...signed,...change},pins));
  assert.throws(()=>verifySnapshot(hashes,signed,pins,8),/stale/);
});

test('detached signature covers the exact bytes of all three catalog files',options,t=>{
  const {folder,hashes,pins,signed} = fixture(t);
  for (const name of Object.keys(hashes)) {
    appendFileSync(join(folder,name),'\n');
    const changed = {...hashes,[name]:snapshot(folder)[name]};
    assert.throws(()=>verifySnapshot(changed,signed,pins),/Invalid signature/);
  }
});

test('one signature pair covers two changes and an urgent removal invalidates the old batch',options,t=>{
  const {folder,keys,pins} = fixture(t);
  const empty = {index:{format:'grid-module-registry',version:1,modules:[]},
    history:{format:'grid-module-history',version:1,releases:[]},publishers:{}};
  const example = JSON.parse(readFileSync(new URL('../examples/listing.json',import.meta.url)));
  const second = {...example,id:'ext.example.second',name:'Second'};
  const batch = propose(propose(empty,example),second);
  checkRegistry(batch,empty);
  function stage(state) {
    for (const [key,value] of Object.entries(state))
      writeFileSync(join(folder,key+'.json'),JSON.stringify(value));
    return snapshot(folder);
  }
  const original = stage(batch);
  const signed = signSnapshot(original,8,keys,pins);
  assert.equal(verifySnapshot(original,signed,pins,8),8);
  const removal = propose(batch,null,example.id);
  assert.deepEqual(removal.index.modules,[second]);
  assert.deepEqual(removal.history.releases,[example]);
  const revised = stage(removal);
  assert.throws(()=>verifySnapshot(revised,signed,pins),/Invalid signature/);
  const urgent = signSnapshot(revised,9,keys,pins);
  assert.equal(verifySnapshot(revised,urgent,pins,9),9);
  assert.throws(()=>verifySnapshot(original,signed,pins,9),/stale/);
});
