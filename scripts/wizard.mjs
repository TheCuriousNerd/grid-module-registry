// SPDX-License-Identifier: MIT
import { isDeepStrictEqual } from 'node:util';
import { createInterface } from 'node:readline';
import { lstatSync, readFileSync } from 'node:fs';
import { channelNames, checkRegistry, parse, pin, readRegistry, releases } from './catalog.mjs';
import { initialDraft, summary, channelDraft, promotionDraft, propose, format } from './listing.mjs';
import { prompts, describe, testChecklist, safeText } from './questions.mjs';
import { assist, saveDraft } from './handoff.mjs';
import { review } from './review.mjs';
import { https } from './metadata.mjs';

const actions = ['new','update','correct','promote','withdraw','draft'];
const instructions = 'Your certification stays unchecked. Review the PR and check it personally on GitHub.';
const codeBlock = lines => lines.map(line=>'    '+line).join('\n');

async function sourceQuestions(q,old,request) {
  const source = await q.choose('Source',['GitHub','direct HTTPS'],old ? (old.repository?'GitHub':'direct HTTPS') : '');
  if (source==='GitHub') {
    const repo = await q.ask('Public GitHub URL',old?.repository?.split('/tree/')[0]);
    const path = await q.ask('Path to JS or add-on folder (blank for root, / resets)',old?.path,true);
    const ref = await q.ask('Tag or commit','HEAD');
    const draft = await initialDraft(repo,path==='/'?'':path,ref,request);
    for (const key of ['name','description','id','version'])
      if (!safeText(draft[key])) throw new Error('Invalid add-on text for '+key);
    return draft;
  }
  const url = await q.ask('Public HTTPS client URL',old?.url,false,https);
  const revision = await q.ask('Full source commit','',false,s=>/^[a-f0-9]{40}$/.test(s));
  const file = await q.ask('Local copy of the distributed JavaScript file');
  const info = lstatSync(file);
  if (!info.isFile() || info.size>1024*1024) throw new Error('Expected a regular client file up to 1 MiB.');
  const location = new URL(url);
  const publisher = location.hostname==='raw.githubusercontent.com'
    ? 'github:'+location.pathname.split('/')[1].toLowerCase() : location.origin;
  return {url,revision,integrity:pin(readFileSync(file)),publisher:{id:publisher,name:location.hostname}};
}

async function prepareRelease(q,base,current,request) {
  const channel = await q.choose('Release channel',current ? channelNames : channelNames.slice(0,3),
    current?.channel ?? 'stable');
  const old = current && releases(current).find(item=>(item.channel ?? 'stable')===channel);
  const prior = old ?? current;
  if (prior) q.show('Previous answers\n'+format(prior));
  const source = await sourceQuestions(q,prior,request);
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
    item.publisher = {id:source.publisher.id,name:await q.ask('Publisher name',source.publisher.name)};
    item.name = source.name;
    item.description = source.description;
  }
  item.version = source.version || await q.ask('Exact version in the module manifest');
  if (current || base.history.releases.some(m=>m.id===item.id) || source.releaseNotes)
    item.releaseNotes = await q.ask('What changed? Review suggested notes before accepting.',source.releaseNotes);
  if (source.links) item.links = {...item.links,...source.links};
  q.show('Pinned '+item.id+' '+item.version+' · '+item.integrity);
  if (prior) q.show('Review all previous answers. Select changed sections or 0 for a code-only update.');
  await describe(q,item,prior?'update':'new');
  if (await q.yes('Add an optional publisher signature reference for these bytes?'))
    item.signature = {algorithm:await q.ask('Algorithm'),keyId:await q.ask('Key ID'),
      url:await q.ask('Signature URL','',false,https)};
  if (!current) return {...item,channel};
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
  q.show('Grid Zero · Module registry\nUse :quit to stop. Drafts remain local until you explicitly push.');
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
  else if (action!=='withdraw') entry = await prepareRelease(q,base,current,request);

  const removed = action==='withdraw' ? current.id : undefined;
  const next = propose(base,entry,removed);
  if (Buffer.byteLength(format(next.index))>512*1024) throw new Error('Formatted catalog exceeds 512 KiB');
  const report = review(base,next);
  if (isDeepStrictEqual(next,base)) throw new Error('No listing changes.');
  q.show(report);
  if (entry) q.show('Full proposed listing\n'+format(entry));
  if (!await q.yes('Is the entire proposal accurate, including all unchanged disclosures?')) return;
  q.show('Keep secrets, private contact details and local paths out of this PR.');
  const role = await q.ask('Publisher relationship or public evidence for this request');
  const reason = await q.ask('PR summary, migration risks or withdrawal request');
  const details = [reason,'Publisher relationship: '+role];
  if (action!=='withdraw' && action!=='correct') {
    if (!await q.yes('Are all module features free, with any external charges disclosed?')) return;
    details.push('All module features are free.','Verification: '+await q.ask('How did you check the source and integrity pin?'));
    details.push(...await testChecklist(q));
  }
  const title = 'Registry '+action+' · '+(removed ?? entry.id);
  const template = readFileSync(new URL('../.github/pull_request_template.md',import.meta.url),'utf8');
  const certification = template.slice(template.indexOf('## Contributor certification'));
  const context = '## '+title+'\n\n'+codeBlock(details)+'\n\n'+certification;
  const body = entry ? summary(entry,context) : context;
  q.show('Draft pull request\n'+body+'\n'+instructions);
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
