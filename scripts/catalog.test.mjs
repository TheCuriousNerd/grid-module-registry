// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { pin, validate } from './catalog.mjs';

const encode = modules => Buffer.from(JSON.stringify({ format: 'grid-module-registry', version: 1, modules }));
const entry = JSON.parse(readFileSync(new URL('../examples/listing.json', import.meta.url)));
const direct = {...entry,id:'ext.other',repository:undefined,path:undefined,revision:'a'.repeat(40),
  publisher:{id:'https://example.org',name:'Example'},url:'https://example.org/v1/client.js'};

test('empty index and both source forms', () => {
  assert.equal(validate(encode([])), 0);
  assert.equal(validate(encode([entry, direct])), 2);
});
test('reject duplicate IDs and size violations', () => {
  assert.throws(() => validate(encode([entry, entry])), /duplicate/);
  assert.throws(() => validate(encode(Array(201).fill(entry))), /200/);
  assert.throws(() => validate(Buffer.alloc(524289)), /KiB/);
  assert.throws(() => pin(Buffer.alloc(1048577)), /MiB/);
});
test('reject invalid records', () => {
  for (const fields of [{ id:'core.ui' }, { name:' ' }, { description:1 }, { integrity:null },
    { integrity: 'sha256-' + 'F'.repeat(64) }, { url:'https://example.org/b.js' },
    { path:'../main.js' }, {path:'a//b'}, {path:'a/%2e'},
    {repository:'https://github.com/me/project/blob/main/index.js'},
    {repository:'https://example.org/me/project'}, {repository:undefined},
    {repository:undefined,path:undefined,url:'https://name:pass@example.org/client.js'},
    {repository:undefined,path:undefined,url:'http://example.org/client.js'}]) {
    assert.throws(() => validate(encode([{ ...entry, ...fields }])));
  }
});
test('pin UTF-8 text as decoded by Grid, preserving line endings', () => {
  assert.equal(pin(Buffer.from('hello')),'sha256-2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
  assert.equal(pin(Buffer.from('\ufeffhello')),entry.integrity);
  assert.notEqual(pin(Buffer.from('a\r\n')),pin(Buffer.from('a\n')));
});
