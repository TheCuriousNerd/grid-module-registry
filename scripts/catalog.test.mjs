// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { pin, validate } from './catalog.mjs';

const encode = modules => Buffer.from(JSON.stringify({ format: 'grid-module-registry', version: 1, modules }));
const entry = { id: 'ext.example', name: 'Example', integrity: pin(Buffer.from('hello')),
  repository: 'https://github.com/owner/project/tree/v1.0.0', path: 'modules/example' };

test('empty index and both source forms', () => {
  assert.equal(validate(encode([])), 0);
  assert.equal(validate(encode([entry, {id: 'ext.two', name: 'Other', integrity: entry.integrity,
    url: 'https://example.org/client.js'}])), 2);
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
  assert.equal(entry.integrity,'sha256-2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
  assert.equal(pin(Buffer.from('\ufeffhello')),entry.integrity);
  assert.notEqual(pin(Buffer.from('a\r\n')),pin(Buffer.from('a\n')));
});
