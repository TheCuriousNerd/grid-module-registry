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

export const channelNames = ['stable','beta','alpha','nightly'];

// Persist each superseded release independently. Stable keeps the legacy shape.
export function releases({ channels = {}, channel = 'stable', ...entry }) {
  const tagged = (name, item) => name === 'stable' ? item : {...item,channel:name};
  return [tagged(channel,entry), ...Object.entries(channels).map(([name,item]) => tagged(name,item))];
}

export const releaseKey = item => item.id + '@' + (item.channel ?? 'stable');

function validateListing(entry, label, archived = false) {
  const ensure = (ok, reason) => check(ok, label + ' — ' + reason);
  ensure(object(entry), 'expected a module');
  const {channels, channel = 'stable', ...main} = entry;
  ensure(channelNames.includes(channel), 'unknown default channel');
  ensure(archived || channel !== 'nightly', 'Nightly requires opt-in and cannot be the default');
  validateEntry(main,ensure);
  if (channels === undefined) return;
  ensure(!archived && object(channels) && Object.keys(channels).length > 0, 'expected nonempty channels on an active listing');
  const versions = new Set([main.version.split('+')[0]]);
  for (const [name,item] of Object.entries(channels)) {
    ensure(channelNames.includes(name) && name !== channel, 'unknown or repeated channel');
    validateEntry(item,(ok,reason) => ensure(ok,name + ' — ' + reason));
    ensure(item.id === main.id && item.publisher.id === main.publisher.id, 'channel must match module ID and publisher');
    const version = item.version.split('+')[0];
    ensure(!versions.has(version), 'Duplicate release ' + version);
    versions.add(version);
  }
}

// Channel order runs from most mature to least mature. Only the label may change.
export function isPromotion({channel:from = 'stable', ...source}, {channel:to = 'stable', ...target}) {
  return channelNames.indexOf(to) < channelNames.indexOf(from) && isDeepStrictEqual(source,target);
}

// Compare every field except the explicitly editable presentation fields.
// New schema fields stay locked by default. Operate on individual releases only.
function lockedFields({description, category, tags, maintenance, links = {}, ...locked}) {
  const {documentation, screenshots, support, donate, ...otherLinks} = links;
  return {...locked, links:otherLinks};
}

export function isMetadataCorrection(old, item) {
  return !isDeepStrictEqual(old,item) && isDeepStrictEqual(lockedFields(old),lockedFields(item));
}

function retainedRelease(old, item) {
  return isDeepStrictEqual(old,item) || isPromotion(old,item) || isMetadataCorrection(old,item);
}

export function superseded(previous, current) {
  const active = new Map(current.map(item => [item.id,releases(item)]));
  return previous.flatMap(releases).filter(old => !(active.get(old.id) ?? []).some(item =>
    retainedRelease(old,item)));
}

export function validate(bytes) {
  check(bytes.length <= 512 * 1024, 'Catalog exceeds 512 KiB');
  const index = parse(bytes);
  check(index?.format === 'grid-module-registry' && index.version === 1 &&
    Array.isArray(index.modules) && index.modules.length <= 200, 'Expected a v1 registry with at most 200 entries');
  check(Object.keys(index).length === 3, 'Unexpected root property');
  const ids = new Set();
  for (const [i, entry] of index.modules.entries()) {
    validateListing(entry, 'Entry ' + (i + 1));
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
    validateListing(entry, 'History ' + (i + 1), true);
  }
  const active = index.modules.flatMap(releases);
  for (const entry of [...history.releases, ...active]) {
    const { id, version, publisher } = entry;
    check(!owners.has(id) || owners.get(id) === publisher.id, 'Publisher changed for ' + id);
    owners.set(id,publisher.id);
    // Build labels do not distinguish versions in Grid's updater.
    const key = id + '@' + version.split('+')[0];
    check(!versions.has(key), 'Duplicate release ' + key);
    versions.add(key);
  }
  for (const entry of active) {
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
  for (const old of superseded(base.index.modules,index.modules)) {
    const pos = archived.findIndex(item => isDeepStrictEqual(old,item));
    check(pos >= 0, 'Archive the exact previous release of ' + old.id + ' and use a new version');
    archived.splice(pos,1);
  }
  check(archived.length === 0, 'Only superseded or removed releases can be archived');

  // An unchanged release may switch channels without rewriting its approved metadata.
  const known = new Set([...base.history.releases,...base.index.modules].map(item => item.id));
  const approved = new Map(base.index.modules.map(item => [item.id,releases(item)]));
  for (const item of active) {
    if (!known.has(item.id) || item.releaseNotes) continue;
    const retained = approved.get(item.id)?.some(old => retainedRelease(old,item));
    check(retained, 'Add releaseNotes describing what changed for ' + releaseKey(item) + ' ' + item.version);
  }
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
