// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';

function requireField(ok, message) {
  if (!ok) throw new Error(message);
}

export function validate(bytes) {
  requireField(bytes.length <= 512 * 1024, 'Catalog exceeds 512 KiB');
  const index = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
  requireField(index?.format === 'grid-module-registry' && index.version === 1 &&
    Array.isArray(index.modules) && index.modules.length <= 200, 'Expected a v1 registry with at most 200 entries');
  const ids = new Set();
  for (const [i, entry] of index.modules.entries()) {
    const check = (ok, reason) => requireField(ok, 'Entry ' + (i + 1) + ' — ' + reason);
    check(entry && typeof entry === 'object' && !Array.isArray(entry), 'expected an object');
    const { id, name, description, version, icon, integrity, path, repository, url } = entry;
    check(typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(id) &&
      !id.startsWith('core.'), 'invalid external id');
    check(!ids.has(id), 'duplicate id ' + id);
    ids.add(id);
    check(typeof name === 'string' && name.trim() && name.length <= 128, 'invalid name');
    check(description === undefined || (typeof description === 'string' && description.length <= 1000), 'invalid description');
    check(version === undefined || (typeof version === 'string' && version.trim() && version.length <= 128), 'invalid version');
    check(icon === undefined || (typeof icon === 'string' && /^grid:[A-Za-z0-9]+$/.test(icon)), 'invalid icon token');
    check(typeof integrity === 'string' && /^sha256-[a-f0-9]{64}$/.test(integrity), 'include a lowercase SHA-256 pin');
    check((url === undefined) !== (repository === undefined), 'choose url or repository');
    const source = url ?? repository;
    check(typeof source === 'string' && source.length <= 2048 && /^https:\/\//.test(source) &&
      !/[\s\\#]/.test(source), 'expected an HTTPS address');
    const link = new URL(source);
    check(!link.username && !link.password, 'embedded credentials');
    if (repository !== undefined) {
      // Grid reads entry.path separately, ignoring any path embedded in a tree URL.
      check(/^https:\/\/github\.com\/[\w.-]+\/[\w.-]+(?:\/tree\/[\w.-]+)?\/?$/.test(repository) &&
        !/\/\.{1,2}(?:\/|$)/.test(repository), 'use a GitHub repository, optionally /tree/REF, and put the file or folder in path');
    }
    if (path !== undefined) {
      check(repository !== undefined && typeof path === 'string' && path.length <= 512 &&
        !/[\\?#%]/.test(path) && (!path || path.split('/').every(p => p && p !== '.' && p !== '..')), 'invalid repository path');
    }
  }
  return ids.size;
}

export function pin(bytes) {
  requireField(bytes.length <= 1024 * 1024, 'Client exceeds 1 MiB');
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  return 'sha256-' + createHash('sha256').update(source, 'utf8').digest('hex');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2] === '--pin') console.log(pin(readFileSync(process.argv[3])));
  else console.log('Valid catalog. Entries:', validate(readFileSync(process.argv[2] ?? 'index.json')));
}
