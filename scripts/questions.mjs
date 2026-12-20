// SPDX-License-Identifier: MIT
import { disclosures, categories, platforms, supportLevels, relationshipTypes, maturityLevels,
  maintenanceStates, validRange, https } from './metadata.mjs';

export const safeText = s => typeof s === 'string' && !/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/u.test(s);
export function prompts(read, show) {
  async function ask(label, fallback = '', allowBlank = false, valid = () => true) {
    if (!safeText(fallback)) fallback = '';
    for (;;) {
      const answer = (await read(label + (fallback ? ' [' + fallback + ']' : '') + ' > ')).trim();
      if (answer === ':quit') throw new Error('Stopped at your request.');
      const value = answer || fallback;
      if ((allowBlank && !value) || (value && safeText(value) && valid(value))) return value;
      show('Please enter a valid answer or type :quit.');
    }
  }
  async function choose(label, choices, fallback = '') {
    show(label + '\n' + choices.map((v,i)=>'  '+(i+1)+'. '+v).join('\n'));
    const pick = value => choices.find((v,i)=>v.toLowerCase() === value.toLowerCase() || String(i+1) === value);
    return pick(await ask(label,fallback,false,pick));
  }
  async function yes(label) {
    return /^y/i.test(await ask(label+' (y/n)','n',false,s=>/^(yes|y|no|n)$/i.test(s)));
  }
  async function select(label, choices, none) {
    show(label+'\n'+choices.map((v,i)=>'  '+(i+1)+'. '+v).join('\n')+'\n  0. '+none);
    for (;;) {
      const answer = await ask('Select numbers separated by commas');
      if (answer === '0') return [];
      const ids = answer.split(/[, ]+/).map(Number);
      if (ids.every(i=>Number.isInteger(i) && i>0 && i<=choices.length))
        return [...new Set(ids.map(i=>choices[i-1]))];
      show('Choose 0 alone or select the applicable numbers.');
    }
  }
  return {ask,choose,yes,select,show};
}

const topics = {
  data:'Files, messages, profiles or spaces read or changed',
  network:'Network services and what is sent',
  hardware:'Hardware such as microphone, camera or controllers',
  collection:'Analytics, telemetry or other collection',
  retention:'Stored data, location, retention and deletion',
  accounts:'Account or sign-in requirements',
  subscriptions:'Independent paid services, affected features and whether required',
  server:'Additional server components or setup'
};

export async function privacyQuestions(q, prior = {}) {
  for (;;) {
    q.show('Choose sandboxed only if execution is actually isolated.');
    const execution = await q.choose('Execution',['unrestricted','sandboxed'],prior.execution);
    const selected = await q.select('What applies to this release?',disclosures.map(k=>topics[k]),'None of the above');
    const result = {execution};
    for (const key of disclosures) {
      result[key] = selected.includes(topics[key])
        ? await q.ask(topics[key],prior[key] === 'none' ? '' : prior[key],false,s=>s.length<=1000 && s.toLowerCase()!=='none')
        : 'none';
    }
    q.show('Review every declaration\n'+JSON.stringify(result,null,2));
    if (await q.yes('Are all disclosures accurate, including every “none”?')) return result;
    prior = result;
  }
}

export async function platformQuestions(q,item) {
  const previous = item.platforms;
  const mode = await q.choose('Platform requirements',['independent','by platform'],
    previous ? (previous === 'independent' ? previous : 'by platform') : '');
  if (mode === 'independent') item.platforms = mode;
  else {
    item.platforms = {};
    for (const name of platforms)
      item.platforms[name] = await q.choose(name,supportLevels,previous?.[name] || 'untested');
  }
  const limited = Object.values(item.platforms).includes('limited');
  const text = await q.ask('Known limitations'+(limited ? ' (explain limited support)' : ' (optional, - clears)'),item.limitations,!limited,
    s=>s.length<=1000 && (!limited || s!=='-'));
  if (!text || text==='-') delete item.limitations;
  else item.limitations = text;
}

async function dependencies(q) {
  const compatibility = {runtime:await q.ask('Supported Grid range, e.g. >=0.0.42 <0.1.0','',false,validRange),
    required:[],optional:[]};
  while (await q.yes('Add a Grid module dependency?')) {
    const kind = await q.choose('Dependency type',['required','optional']);
    const id = await q.ask('Module ID');
    const dep = {id,range:await q.ask('Version range','*',false,validRange)};
    if (!id.startsWith('core.')) dep.publisher = await q.ask('Publisher ID, e.g. github:example');
    compatibility[kind].push(dep);
  }
  return compatibility;
}

async function relations(q,item) {
  const links = [];
  while (await q.yes('Add a relationship to another module?')) {
    const type = await q.choose('Relationship',relationshipTypes);
    const link = {type,publisher:await q.ask('Other publisher ID'),id:await q.ask('Other module ID')};
    const details = await q.ask('Relationship or compatibility scope','',type!=='replacement');
    if (details) link.details = details;
    links.push(link);
  }
  if (links.length) item.relationships = links;
  else delete item.relationships;
}

async function presentation(q,item,correction) {
  if (!correction) item.name = await q.ask('Name',item.name);
  item.description = await q.ask('Description (include required service costs)',item.description);
  item.category = await q.choose('Category',categories,item.category);
  const tags = await q.ask('Tags separated by commas (optional, - clears)',item.tags?.join(', '),true);
  item.tags = tags === '-' ? [] : tags.split(',').map(t=>t.trim()).filter(Boolean);
}

async function links(q,item,correction) {
  const fields = ['documentation','screenshots','support','donate'];
  if (!correction) fields.push('website','discussion','tutorial','video','changelog');
  for (const key of await q.select('Which links do you want to edit?',fields,'Keep links unchanged')) {
    const url = await q.ask(key+' HTTPS URL'+(key==='screenshots'?'s separated by spaces':'')+' (- removes)',
      '',false,s=>s==='-' || (key==='screenshots' ? s.split(/ +/).every(https) : https(s)));
    item.links ??= {};
    if (url==='-') delete item.links[key];
    else item.links[key] = key==='screenshots' ? url.split(/ +/) : url;
  }
}

export async function describe(q,item,mode) {
  const correction = mode==='correct';
  const sections = ['Description, category and tags','Maintenance','Links'];
  if (!correction) sections.push('Maturity','Platforms and limitations','License','Runtime and dependencies',
    'Permissions, privacy or service costs','Relationships');
  const selected = mode==='new' ? sections.filter(x=>!['Links','Relationships'].includes(x)) :
    await q.select('Which sections changed?',sections,'Keep the existing answers');
  if (selected.includes(sections[0])) await presentation(q,item,correction);
  if (selected.includes(sections[1])) item.maintenance = await q.choose('Maintenance',maintenanceStates,item.maintenance);
  if (selected.includes(sections[2]) || (mode==='new' && await q.yes('Include optional links?'))) await links(q,item,correction);
  if (correction) return;
  if (selected.includes(sections[3])) item.maturity = await q.choose('Maturity',maturityLevels,item.maturity);
  if (selected.includes(sections[4])) await platformQuestions(q,item);
  if (selected.includes(sections[5])) {
    const name = await q.ask('License name',item.license?.name);
    const url = await q.ask('License URL',item.license?.url,false,https);
    const redistribution = await q.choose('Redistribution',['permitted','restricted','unknown'],item.license?.redistribution || 'unknown');
    item.license = {name,url,redistribution};
  }
  if (selected.includes(sections[6])) item.compatibility = await dependencies(q);
  if (selected.includes(sections[7])) item.privacy = await privacyQuestions(q,item.privacy);
  if (selected.includes(sections[8]) || mode==='new') await relations(q,item);
}

export async function testChecklist(q) {
  const results = ['Grid version tested: '+await q.ask('Grid version tested (or untested)')];
  const tested = await q.select('Platforms actually tested',platforms,'None tested');
  results.push('Tested: '+(tested.join(', ') || 'none'),
    'Untested: '+(platforms.filter(x=>!tested.includes(x)).join(', ') || 'none'));
  for (const test of ['Install','Startup','Basic functionality','Disable and re-enable','Remove','Upgrade'])
    results.push(test+': '+await q.choose(test,['passed','failed','untested','not applicable']));
  results.push('Known issues: '+await q.ask('Known issues or untested behavior (or none)'));
  return results;
}
