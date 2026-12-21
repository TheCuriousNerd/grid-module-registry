// SPDX-License-Identifier: MIT
import { readFileSync } from 'node:fs';
import { checkRegistry, parse, pin, validate, releases, superseded, channelNames } from './catalog.mjs';
import { disclosures, safePath } from './metadata.mjs';

export const format = data => JSON.stringify(data,null,2) + '\n';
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
    description:manifest.description ?? '', maturity:'', maintenance:'', platforms:'', category:'', tags:[],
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

// A repository license is a suggestion. A subdirectory can use different terms.
export async function detectLicense(repository, request = fetch) {
  const match = /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/tree\/([a-f0-9]{40})$/.exec(repository);
  if (!match || ['.','..'].includes(match[2])) return;
  const [,owner,project,sha] = match;
  try {
    const url = 'https://api.github.com/repos/'+owner+'/'+project+'/license?ref='+sha;
    const result = parse(await download(url,256*1024,request));
    const name = result.license?.spdx_id;
    if (typeof name !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9.+-]{0,100}$/.test(name) ||
        ['NOASSERTION','NONE'].includes(name) || !safePath(result.path)) return;
    return {name,url:repository.replace('/tree/','/blob/')+'/'+result.path.split('/').map(encodeURIComponent).join('/')};
  } catch {
    // A missing license or rate limit still permits manual entry.
  }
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

export function summary(entry, template = readFileSync(new URL('../.github/pull_request_template.md',import.meta.url),'utf8'), title = 'Proposed listing') {
  // Render submitted values as indented text, never as Markdown links or tasks.
  const block = lines => lines.map(line => '    '+line).join('\n');
  const sections = listingReleases(entry).map((item,i) => {
    const {compatibility,privacy,publisher,license} = item;
    const describe = obj => Object.entries(obj).map(([key,value])=>key+' '+value).join(', ');
    const dependencies = kind => compatibility[kind].map(dep =>
      dep.id+' '+dep.range+(dep.publisher ? ' ('+dep.publisher+')' : '')).join(', ') || 'none';
    const used = disclosures.filter(key => privacy[key].toLowerCase()!=='none');
    const unused = disclosures.filter(key => !used.includes(key));
    return [
      '### '+(i === 0 ? 'Default channel: ' : 'Channel: ')+(item.channel ?? 'stable'),
      block([
        item.name+' '+item.version+' · '+item.id,
        item.description,
        publisher.name+' ('+publisher.id+') · '+item.category+' · '+item.maturity+' · '+item.maintenance,
        ...(item.tags?.length ? ['Tags: '+item.tags.join(', ')] : []),
        ...(item.releaseNotes ? ['Release notes: '+item.releaseNotes] : []),
        ...(item.links?.changelog ? ['Changelog: '+item.links.changelog] : [])
      ]),
      '**Compatibility**',
      block(['Grid '+compatibility.runtime,
        'Platforms: '+(typeof item.platforms==='string' ? item.platforms : describe(item.platforms)),
        ...(item.limitations ? ['Limitations: '+item.limitations] : []),
        'Required: '+dependencies('required'),'Optional: '+dependencies('optional'),
        ...(item.relationships ?? []).map(link=>link.type+' · '+link.publisher+' / '+link.id+' '+(link.details ?? ''))]),
      '**Access and data**',
      block(['Execution: '+privacy.execution,...used.map(key=>key+': '+privacy[key]),
        ...(unused.length ? ['None: '+unused.join(', ')] : [])]),
      '**Source and license**',
      block([item.repository ?? item.url,item.path ?? item.revision ?? 'root addon.json',
        item.integrity,license.name+' · Redistribution: '+license.redistribution,license.url,
        ...(item.signature ? ['Publisher signature: '+item.signature.algorithm+' · '+item.signature.keyId,item.signature.url] : []),
        ...Object.entries(item.links ?? {}).filter(([key])=>key!=='changelog')
          .flatMap(([key,value])=>[value].flat().map(url=>key+': '+url))])
    ].join('\n\n');
  });
  return '## '+title+'\n\n'+sections.join('\n\n')+'\n\n'+template;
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
