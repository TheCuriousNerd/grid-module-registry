// SPDX-License-Identifier: MIT
import { isDeepStrictEqual } from 'node:util';
import { createInterface } from 'node:readline';
import { lstatSync, readFileSync } from 'node:fs';
import { channelNames, checkRegistry, parse, pin, readRegistry, releases } from './catalog.mjs';
import { detectLicense, initialDraft, summary, channelDraft, promotionDraft, propose, format } from './listing.mjs';
import { quickListing, licenseQuestions, signatureQuestions, prompts, describe, testChecklist, safeText } from './questions.mjs';
import { assist, saveDraft } from './handoff.mjs';
import { review } from './review.mjs';
import { https } from './metadata.mjs';

const actions = ['new','update','correct','promote','withdraw','draft'];
const instructions = 'Your certification stays unchecked. Review the PR and check it personally on GitHub.';
const codeBlock = lines => lines.map(line=>'    '+line).join('\n');

async function sourceQuestions(q,old,lookup) {
  q.show('Paste a GitHub project, release, folder or file URL. A project alone uses HEAD and root addon.json.\n'+
    'For a separate ref and path enter guided. For a direct HTTPS client paste its URL.');
  const previous = old?.repository?.split('/tree/')[0];
  const value = await q.ask('Module source',old?.url ?? (old ? 'guided' : ''),false,v=>v==='guided'||https(v));
  const match = /^https:\/\/github\.com\/([\w-]+\/[\w.-]+)(?:\/(?:releases\/tag|tree|blob)\/([\w.-]+)(?:\/(.+))?)?\/?$/.exec(value);
  if (match || value==='guided') {
    const repo = match ? 'https://github.com/'+match[1] : await q.ask('Public GitHub URL',previous);
    const path = match ? (match[3] ?? '') : await q.ask('Path to JS or add-on folder (blank for root, / resets)',old?.path,true);
    const ref = match ? (match[2] ?? 'HEAD') : await q.ask('Tag or commit','HEAD');
    const draft = await lookup(initialDraft,repo,path==='/'?'':path,ref);
    for (const key of ['name','description','id','version'])
      if (!safeText(draft[key])) throw new Error('Invalid add-on text for '+key);
    return draft;
  }
  if (new URL(value).hostname==='github.com') throw new Error('Unrecognized GitHub URL. Use guided for a custom path and ref.');
  const url = value;
  const revision = await q.ask('Full source commit','',false,s=>/^[a-f0-9]{40}$/.test(s));
  const file = await q.ask('Local copy of the distributed JavaScript file');
  const info = lstatSync(file);
  if (!info.isFile() || info.size>1024*1024) throw new Error('Expected a regular client file up to 1 MiB.');
  const location = new URL(url);
  const publisher = location.hostname==='raw.githubusercontent.com'
    ? 'github:'+location.pathname.split('/')[1].toLowerCase() : location.origin;
  return {url,revision,integrity:pin(readFileSync(file)),publisher:{id:publisher,name:location.hostname}};
}

async function prepareRelease(q,base,current,lookup) {
  const channel = await q.choose('Release channel',current ? channelNames : channelNames.slice(0,3),
    current?.channel ?? 'stable');
  const old = current && releases(current).find(item=>(item.channel ?? 'stable')===channel);
  const prior = old ?? current;
  if (prior) q.show('Previous answers\n'+format(prior));
  const source = await sourceQuestions(q,prior,lookup);
  if (prior && (source.publisher.id!==prior.publisher.id || (source.id && source.id!==prior.id)))
    throw new Error('Source identity differs from the existing module. Check the publisher and module ID.');
  const item = structuredClone(prior ?? {});
  for (const key of ['channels','channel','url','revision','path','repository','signature','releaseNotes']) delete item[key];
  if (item.links) delete item.links.changelog;
  for (const key of ['url','revision','path','repository','integrity'])
    if (source[key]!==undefined) item[key] = source[key];
  if (!current) {
    item.id = source.id || await q.ask('External module ID, e.g. ext.example.sketchbook');
    if (base.index.modules.some(m=>m.id===item.id)) throw new Error('Already listed. Choose update.');
    item.publisher = source.publisher;
    item.name = source.name;
    item.description = source.description;
  }
  item.version = source.version || await q.ask('Exact version in the module manifest');
  const returning = base.history.releases.some(m=>m.id===item.id);
  if (current || returning) item.releaseNotes = await q.ask('What changed?',source.releaseNotes);
  else if (source.releaseNotes) item.releaseNotes = source.releaseNotes;
  if (source.links) item.links = {...item.links,...source.links};
  q.show('Pinned '+item.id+' '+item.version+' · '+item.integrity);
  if (!current) {
    item.license = await licenseQuestions(q,await lookup(detectLicense,item.repository));
    await quickListing(q,item,channel);
    return {...item,channel};
  }
  q.show('Select changed sections or 0 for a code-only update. Add a fresh signature for the new bytes if available.');
  await describe(q,item,'update');
  if (await q.yes('Add an optional publisher signature reference for these bytes?'))
    item.signature = await signatureQuestions(q);
  return channelDraft(base,channel,item);
}

async function correction(q,current) {
  const next = structuredClone(current);
  const name = await q.choose('Channel to correct',releases(next).map(e=>e.channel??'stable'),next.channel??'stable');
  const item = (next.channel??'stable')===name ? next : next.channels[name];
  q.show(format(item));
  await describe(q,item,'correct');
  return next;
}

export async function submission(q,base,request = fetch) {
  checkRegistry(base);
  q.show('Grid Zero · Module registry\n:back returns one question · :answers lists previous responses · :edit N revisits question N · :quit stops');
  // Replay only parsed, size-bounded results during navigation.
  const cache = new Map();
  async function lookup(fn,...args) {
    const key = JSON.stringify([fn.name,...args]);
    if (!cache.has(key)) cache.set(key,await fn(...args,request));
    return structuredClone(cache.get(key));
  }
  return q.guided(()=>collect(q,base,lookup));
}

async function collect(q,base,lookup) {
  const action = await q.choose('Action',actions);
  let current, entry;
  if (!['new','draft'].includes(action)) {
    if (!base.index.modules.length) throw new Error('The catalog is empty. Start with a new listing.');
    const ids = base.index.modules.map(m=>m.id);
    q.show(ids.join('  '));
    const id = await q.ask('Module ID',ids.length===1 ? ids[0] : '',false,s=>ids.includes(s));
    current = base.index.modules.find(m=>m.id===id);
  }
  if (action==='draft') {
    entry = parse(readFileSync(await q.ask('Path to completed JSON draft')));
  } else if (action==='promote') {
    const from = await q.choose('Promote from',releases(current).map(e=>e.channel??'stable'));
    const choices = channelNames.slice(0,channelNames.indexOf(from));
    if (!choices.length) throw new Error('Stable is already the final channel.');
    entry = promotionDraft(base,current.id,from,await q.choose('Promote to',choices));
  } else if (action==='correct') entry = await correction(q,current);
  else if (action!=='withdraw') entry = await prepareRelease(q,base,current,lookup);

  const removed = action==='withdraw' ? current.id : undefined;
  const next = propose(base,entry,removed);
  if (Buffer.byteLength(format(next.index))>512*1024) throw new Error('Formatted catalog exceeds 512 KiB');
  if (isDeepStrictEqual(next,base)) throw new Error('No listing changes.');
  if (action!=='new') q.show(review(base,next));
  q.show('Keep private information out of the PR. Include any known issues, risks or confirmation links.');
  const role = await q.ask('Your role and any review notes');
  const title = ({new:'List',correct:'Correct',promote:'Promote',withdraw:'Withdraw',update:'Update',draft:'Submit'})[action]+
    ' '+(removed ?? entry.id);
  const template = readFileSync(new URL('../.github/pull_request_template.md',import.meta.url),'utf8');
  const certification = template.slice(template.indexOf('## Contributor certification'));
  const sections = [entry ? '**Contributor notes**' : '## '+title,codeBlock([role])];
  const testing = !['withdraw','correct'].includes(action);
  if (testing) {
    const first = action==='new' && !base.history.releases.some(m=>m.id===entry.id);
    const tests = await testChecklist(q,first);
    const previousVersions = new Set(current ? releases(current).map(item=>item.version) : []);
    const submitted = releases(entry).find(item=>!previousVersions.has(item.version));
    const verification = action==='new' || action==='update' ?
      (submitted?.repository ? 'SHA-256 calculated from the pinned GitHub client.' : 'SHA-256 calculated from a local copy. Compare it with the hosted file.') :
      await q.ask('How did you check the source and integrity pin?');
    sections.push('**Access and verification**',codeBlock(['All module features are free.',verification]),
      '**Testing**',codeBlock(tests));
  }
  sections.push(certification);
  const context = sections.join('\n\n');
  const body = entry ? summary(entry,context,title) : context;
  q.show('Draft pull request\n'+body+'\n'+instructions);
  if (entry) q.show('Type :answers to find an answer to edit. Review all defaults and privacy declarations.');
  const confirmation = testing ? 'Confirm free features, disclosed costs and accurate answers (including every “none”)?' :
    'Confirm this proposal is accurate?';
  if (!await q.yes(confirmation)) return;
  return {base,next,title,body,entry};
}

export async function wizard() {
  const terminal = createInterface({input:process.stdin,output:process.stdout,crlfDelay:Infinity});
  const lines = terminal[Symbol.asyncIterator]();
  const q = prompts(async label=>{
    process.stdout.write(label);
    const answer = await lines.next();
    if (answer.done) throw new Error('Input ended. Stopped without further changes.');
    return answer.value;
  },text=>console.log(text));
  try {
    const proposal = await submission(q,readRegistry());
    if (!proposal) return;
    const dir = saveDraft(proposal.entry,proposal.body);
    q.show('Local draft files: '+dir);
    await assist(q,proposal);
  } finally { terminal.close(); }
}
