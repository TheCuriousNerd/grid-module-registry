// SPDX-License-Identifier: MIT
import { existsSync, realpathSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { checkRegistry, parse, pin, readRegistry, validate, releases, superseded, channelNames } from './catalog.mjs';
import { disclosures, safePath } from './metadata.mjs';

const format = data => JSON.stringify(data,null,2) + '\n';
const maximum = 1024 * 1024;
async function download(url, limit, request) {
  const response = await request(url, { credentials:'omit', redirect:'error', signal:AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error('GitHub returned ' + response.status);
  let size = 0;
  const chunks = [];
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('GitHub response exceeds the Grid size limit');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function draft(repo, path = '', ref = 'HEAD', request = fetch) {
  if (typeof repo !== 'string') throw new Error('Provide a GitHub project URL');
  const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/?$/.exec(repo);
  if (!match || ['.', '..'].includes(match[2]) || match[2].endsWith('.git') ||
      (path && !safePath(path)) || !/^[\w.-]+$/.test(ref) || ['.','..'].includes(ref)) {
    throw new Error('Use https://github.com/owner/repo, a relative path and a simple ref or commit');
  }
  const [,owner,project] = match;
  const name = owner + '/' + project;
  const {sha} = parse(await download('https://api.github.com/repos/' + name + '/commits/' + ref, 256*1024, request));
  if (typeof sha !== 'string' || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid commit');
  const raw = file => 'https://raw.githubusercontent.com/' + name + '/' + sha + '/' +
    file.split('/').map(encodeURIComponent).join('/');
  let file = path, manifest = {};
  if (!/\.m?js$/.test(path)) {
    const folder = path ? path + '/' : '';
    manifest = parse(await download(raw(folder+'addon.json'),64*1024,request));
    const entry = manifest?.client?.entry;
    if (!safePath(entry) || !/\.m?js$/.test(entry)) throw new Error('Invalid client entry in addon.json');
    file = folder + entry;
  }
  const source = await download(raw(file),maximum,request);
  return {
    id:manifest.id ?? '', name:manifest.name ?? '', version:manifest.version ?? '',
    description:manifest.description ?? '', category:'', tags:[],
    publisher:{id:'github:'+owner.toLowerCase(),name:owner},
    license:{name:'',url:'',redistribution:'unknown'},
    repository:'https://github.com/'+name+'/tree/'+sha, ...(path ? {path}:{}),
    integrity:pin(source), compatibility:{runtime:'',required:[],optional:[]},
    privacy:{execution:'',...Object.fromEntries(disclosures.map(key => [key,'']))}
  };
}

// Import suggestions only during draft creation. Verification never needs release metadata.
export async function initialDraft(repo, path, ref, request = fetch) {
  const entry = await draft(repo,path,ref,request);
  if (!ref || ref === 'HEAD' || /^[a-f0-9]{40}$/i.test(ref)) return entry;
  const api = 'https://api.github.com/repos/' + repo.slice('https://github.com/'.length).replace(/\/$/,'');
  try {
    const release = parse(await download(api + '/releases/tags/' + ref,256*1024,request));
    if (release.tag_name !== ref || release.draft || typeof release.body !== 'string') return entry;
    // A branch can have the same name as a tag. Confirm the pinned commit.
    const tag = parse(await download(api + '/commits/refs/tags/' + ref,256*1024,request));
    if (entry.repository !== repo.replace(/\/$/,'') + '/tree/' + tag.sha) return entry;
    const note = release.body.split(/\r?\n/).map(line => line.trim())
      .find(line => line && !line.startsWith('#') && !line.startsWith('<!--'));
    if (note && note.length <= 1000 && !/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/u.test(note))
      entry.releaseNotes = note;
    entry.links = {changelog:repo.replace(/\/$/,'') + '/releases/tag/' + ref};
  } catch {
    // Missing releases, rate limits and invalid optional metadata must not block manual input.
  }
  return entry;
}

// Explicit reviewer operation. Never run network checks against submitted URLs in CI.
export async function verifySource(entry, request = fetch) {
  const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/tree\/([a-f0-9]{40})$/.exec(entry.repository);
  if (!match) throw new Error('For direct sources, use catalog.mjs --pin on the downloaded client');
  const [,owner,project,revision] = match;
  const actual = await draft('https://github.com/'+owner+'/'+project,entry.path,revision,request);
  if (actual.repository !== entry.repository || actual.integrity !== entry.integrity)
    throw new Error('Source revision or client integrity mismatch');
  if (!/\.m?js$/.test(entry.path ?? '') &&
      (actual.id !== entry.id || (actual.version && actual.version !== entry.version)))
    throw new Error('Add-on ID or version mismatch');
}

function listingReleases(entry) {
  validate(Buffer.from(format({format:'grid-module-registry',version:1,modules:[entry]})));
  return releases(entry);
}

export async function verifyListing(entry, request = fetch) {
  const items = listingReleases(entry);
  const failures = [];
  for (const item of items) {
    try { await verifySource(item,request); }
    catch (error) { failures.push((item.channel ?? 'stable') + ': ' + error.message); }
  }
  if (failures.length) throw new Error(failures.join('\n'));
}

export function summary(entry) {
  const items = listingReleases(entry);
  const template = readFileSync(new URL('../.github/pull_request_template.md',import.meta.url),'utf8');
  // Render untrusted text as indented code, never as links, mentions or task lists.
  const lines = items.flatMap((entry,i) => [
    (i === 0 ? 'Default channel: ' : 'Channel: ') + (entry.channel ?? 'stable'),
    entry.name + ' (' + entry.id + ' ' + entry.version + ')',
    entry.description,
    ...(entry.releaseNotes ? ['Release notes: ' + entry.releaseNotes] : []),
    ...(entry.links?.changelog ? ['Changelog: ' + entry.links.changelog] : []),
    entry.category + ' / ' + entry.publisher.id,
    entry.repository ?? entry.url,
    entry.path ?? entry.revision ?? 'root addon.json',
    entry.integrity,
    'License: ' + entry.license.name + ' ' + entry.license.url,
    'Redistribution: ' + entry.license.redistribution,
    'Compatibility: ' + JSON.stringify(entry.compatibility),
    ...Object.entries(entry.privacy).map(([key,value]) => key + ': ' + value)
  ]);
  return '## Proposed listing\n\n' + lines.map(line => '    ' + line).join('\n') + '\n\n' + template;
}

// Build a complete draft from the local catalog without changing sibling channels.
export function channelDraft(base, name, item) {
  if (!channelNames.includes(name)) throw new Error('Unknown release channel');
  if (listingReleases(item).length !== 1 || item.channel !== undefined)
    throw new Error('Provide one untagged release');
  const current = base.index.modules.find(m => m.id === item.id);
  if (!current) throw new Error('Submit the default listing first');
  if ((current.channel ?? 'stable') === name) {
    const {channels,channel} = current;
    return {...item, ...(channel ? {channel} : {}), ...(channels ? {channels} : {})};
  }
  const draft = {...current,channels:{...current.channels,[name]:item}};
  listingReleases(draft);
  return draft;
}

export function promotionDraft(base, id, from, to) {
  if (!channelNames.includes(to) || channelNames.indexOf(from) <= channelNames.indexOf(to))
    throw new Error('Choose a promotion toward stable: nightly → alpha → beta → stable');
  const listing = base.index.modules.find(item => item.id === id);
  if (!listing) throw new Error('Unknown listing');
  const {channel = 'stable', channels = {}, ...main} = structuredClone(listing);
  const entries = new Map([[channel,main], ...Object.entries(channels)]);
  if (!entries.has(from)) throw new Error('Source channel does not exist');
  entries.set(to,entries.get(from));
  entries.delete(from);
  const selected = channel === from ? to : channel;
  const result = {...entries.get(selected),channel:selected};
  entries.delete(selected);
  if (entries.size) result.channels = Object.fromEntries(entries);
  propose(base,result);
  return result;
}

export function propose(base, entry, removeId) {
  const next = structuredClone(base);
  const id = removeId ?? entry.id;
  const at = next.index.modules.findIndex(item => item.id === id);
  if (at !== -1) {
    const [old] = next.index.modules.splice(at,1);
    if (!removeId && (old.channels || old.channel) && !entry.channels && entry.channel === undefined)
      throw new Error('Use a complete draft or the channel command to preserve other channels');
    if (!removeId) listingReleases(entry);
    next.history.releases.push(...superseded([old],removeId ? [] : [entry]));
  } else if (removeId) throw new Error('Unknown listing');
  if (!removeId) next.index.modules.push(entry);
  checkRegistry(next,base);
  next.index.modules.sort((a,b) => a.name.localeCompare(b.name,'en') || a.id.localeCompare(b.id,'en'));
  return next;
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [command,input,path,ref] = process.argv.slice(2);
  if (command === 'init') {
    process.stdout.write(format(await initialDraft(input,path,ref)));
  } else if (command === 'promote' && input && path && ref) {
    const base = readRegistry();
    checkRegistry(base);
    process.stdout.write(format(promotionDraft(base,input,path,ref)));
  } else if (command === 'channel' && input && path) {
    const base = readRegistry();
    checkRegistry(base);
    const entry = channelDraft(base,input,parse(readFileSync(path)));
    propose(base,entry);
    process.stdout.write(format(entry));
  } else if (command === 'summary' && input) {
    process.stdout.write(summary(parse(readFileSync(input))));
  } else if (command === 'verify' && input) {
    const entry = parse(readFileSync(input));
    await verifyListing(entry);
    console.log('All pinned clients match. Review its literal manifest and behavior separately.');
  } else if (['check','apply','remove'].includes(command) && input) {
    const base = readRegistry();
    checkRegistry(base);
    const remove = command === 'remove';
    const entry = remove ? null : parse(readFileSync(input));
    const next = propose(base,entry,remove ? input : undefined);
    const index = format(next.index);
    if (Buffer.byteLength(index)>512*1024) throw new Error('Formatted catalog exceeds 512 KiB');
    if (command !== 'check') {
      if (next.history.releases.length !== base.history.releases.length)
        writeFileSync(resolve('history.json'),format(next.history));
      writeFileSync(resolve('index.json'),index);
    }
    console.log(command, remove ? input : entry.id, 'Current:',next.index.modules.length,'Archived:',next.history.releases.length);
  } else {
    throw new Error('Use init REPOSITORY [PATH] [REF], channel NAME FILE, promote ID FROM TO, check FILE, verify FILE, summary FILE, apply FILE or remove ID');
  }
}
