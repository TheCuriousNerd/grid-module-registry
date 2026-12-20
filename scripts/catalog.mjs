// SPDX-License-Identifier: MIT
import { existsSync, realpathSync, readFileSync, lstatSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { object, validateEntry, validatePublishers } from './metadata.mjs';

function check(ok, message) {
  if (!ok) throw new Error(message);
}

export function parse(bytes) {
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
}

export function validate(bytes) {
  check(bytes.length <= 512 * 1024, 'Catalog exceeds 512 KiB');
  const index = parse(bytes);
  check(index?.format === 'grid-module-registry' && index.version === 1 &&
    Array.isArray(index.modules) && index.modules.length <= 200, 'Expected a v1 registry with at most 200 entries');
  check(Object.keys(index).length === 3, 'Unexpected root property');
  const ids = new Set();
  for (const [i, entry] of index.modules.entries()) {
    validateEntry(entry, (ok, reason) => check(ok, 'Entry ' + (i + 1) + ' — ' + reason));
    check(!ids.has(entry.id), 'duplicate id ' + entry.id);
    ids.add(entry.id);
  }
  return ids.size;
}

export function pin(bytes) {
  check(bytes.length <= 1024 * 1024, 'Client exceeds 1 MiB');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return 'sha256-' + createHash('sha256').update(source, 'utf8').digest('hex');
}

export function readRegistry(folder = '.') {
  const read = name => {
    const path = join(folder, name);
    check(lstatSync(path).isFile(), name + ' must be a regular file');
    return readFileSync(path);
  };
  const bytes = read('index.json');
  validate(bytes);
  return {index: parse(bytes), history: parse(read('history.json')), publishers: parse(read('publishers.json'))};
}

export function checkRegistry(state, base) {
  const { index, history, publishers } = state;
  validate(Buffer.from(JSON.stringify(index)));
  validatePublishers(publishers, check);
  check(object(history) && Object.keys(history).length === 3 && history.format === 'grid-module-history' &&
    history.version === 1 && Array.isArray(history.releases), 'Invalid history');
  const owners = new Map();
  const versions = new Set();
  for (const [i, entry] of history.releases.entries()) {
    validateEntry(entry, (ok, reason) => check(ok, 'History ' + (i + 1) + ' — ' + reason));
  }
  for (const entry of [...history.releases, ...index.modules]) {
    const { id, version, publisher } = entry;
    check(!owners.has(id) || owners.get(id) === publisher.id, 'Publisher changed for ' + id);
    owners.set(id,publisher.id);
    // Build labels do not distinguish versions in Grid's updater.
    const key = id + '@' + version.split('+')[0];
    check(!versions.has(key), 'Duplicate release ' + key);
    versions.add(key);
  }
  for (const entry of index.modules) {
    for (const dep of [...entry.compatibility.required,...entry.compatibility.optional]) {
      check(!owners.has(dep.id) || dep.publisher === owners.get(dep.id), 'Dependency publisher mismatch for ' + dep.id);
    }
  }
  if (!base) return;
  if (!isDeepStrictEqual(publishers,base.publishers)) {
    check(isDeepStrictEqual(index,base.index) && isDeepStrictEqual(history,base.history),
      'Review publisher designations separately from module submissions');
  }
  const previous = base.history.releases;
  check(isDeepStrictEqual(history.releases.slice(0, previous.length),previous), 'Release history is append-only');
  const archived = history.releases.slice(previous.length);
  for (const old of base.index.modules) {
    const current = index.modules.find(m => m.id === old.id);
    if (isDeepStrictEqual(old,current)) continue;
    const pos = archived.findIndex(item => isDeepStrictEqual(old,item));
    check(pos >= 0, 'Archive the exact previous release of ' + old.id + ' and use a new version');
    archived.splice(pos,1);
  }
  check(archived.length === 0, 'Only superseded or removed releases can be archived');
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [arg, path] = process.argv.slice(2);
  if (arg === '--pin') console.log(pin(readFileSync(path)));
  else if (arg && arg !== '--base') console.log('Valid catalog. Entries:',validate(readFileSync(arg)));
  else {
    const state = readRegistry();
    checkRegistry(state, arg ? readRegistry(resolve(path)) : undefined);
    console.log('Valid registry. Current:',state.index.modules.length,'Archived:',state.history.releases.length);
  }
}
