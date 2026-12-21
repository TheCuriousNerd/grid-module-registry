// SPDX-License-Identifier: MIT
import { disclosures, categories, platforms, supportLevels, relationshipTypes, maturityLevels,
  maintenanceStates, validRange, https } from './metadata.mjs';

export const safeText = s => typeof s === 'string' && !/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/u.test(s);
export function prompts(read, output) {
  // Rebuild draft state up to the chosen question. Never replay Git consent.
  const answers = [];
  const rewind = Symbol('rewind');
  let cursor = 0, editing = false;
  const show = text => { if (cursor >= answers.length) output(text); };
  async function guided(build) {
    editing = true;
    try {
      for (;;) {
        cursor = 0;
        try { return await build(); }
        catch (error) { if (error !== rewind) throw error; }
      }
    } finally { editing = false; answers.length = cursor = 0; }
  }
  async function ask(label, fallback = '', allowBlank = false, valid = () => true) {
    if (!safeText(fallback)) fallback = '';
    for (;;) {
      if (cursor < answers.length) {
        const prior = answers[cursor++];
        if (prior.label !== label) throw new Error('Draft inputs changed. Restart the wizard.');
        return prior.value;
      }
      const answer = (await read((editing ? (cursor+1)+'. ' : '')+label+(fallback ? ' ['+fallback+']' : '')+' > ')).trim();
      if (editing && answer === ':answers') {
        output(answers.map((a,i)=>(i+1)+'. '+a.label+' — '+a.value).join('\n') || 'No answers yet.');
        continue;
      }
      if (editing && (answer === ':back' || answer.startsWith(':edit '))) {
        const target = answer === ':back' ? cursor : Number(answer.slice(6));
        if (!Number.isInteger(target) || target < 1 || target > cursor) {
          output('Choose an earlier question number. Type :answers to see them.');
          continue;
        }
        output('Revisiting '+answers[target-1].label+'. Review the following questions again.');
        answers.length = target-1;
        throw rewind;
      }
      if (answer === ':quit') throw new Error('Stopped at your request.');
      const value = answer || fallback;
      if ((allowBlank && !value) || (value && safeText(value) && valid(value))) {
        if (editing) { answers.push({label,value}); cursor++; }
        return value;
      }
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
    const numbers = s=>s.split(/[, ]+/).map(Number);
    const answer = await ask(label+' (numbers separated by commas)','',false,s=>
      s==='0' || numbers(s).every(i=>Number.isInteger(i) && i>0 && i<=choices.length));
    return answer==='0' ? [] : [...new Set(numbers(answer).map(i=>choices[i-1]))];
  }
  return {ask,choose,yes,select,show,guided};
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

export async function privacyQuestions(q, prior = {}, compact = false) {
  for (;;) {
    if (!compact) q.show('Choose sandboxed only if execution is actually isolated.');
    const execution = compact ? prior.execution : await q.choose('Execution',['unrestricted','sandboxed'],prior.execution);
    const selected = await q.select('What applies to this release?',disclosures.map(k=>topics[k]),'None of the above');
    const result = {execution};
    for (const key of disclosures) {
      result[key] = selected.includes(topics[key])
        ? await q.ask(topics[key],prior[key] === 'none' ? '' : prior[key],false,s=>s.length<=1000 && s.toLowerCase()!=='none')
        : 'none';
    }
    if (compact) return result; // Confirm the full declaration in the final PR preview.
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

async function relations(q,item,first = false) {
  const links = [];
  while (first || await q.yes('Add a relationship to another module?')) {
    first = false;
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
  const selected = await q.select('Which sections changed?',sections,'Keep the existing answers');
  if (selected.includes(sections[0])) await presentation(q,item,correction);
  if (selected.includes(sections[1])) item.maintenance = await q.choose('Maintenance',maintenanceStates,item.maintenance);
  if (selected.includes(sections[2])) await links(q,item,correction);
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
  if (selected.includes(sections[8])) await relations(q,item);
}

export async function licenseQuestions(q,detected) {
  const choices = ['permitted','restricted','unknown'];
  if (detected) {
    q.show('GitHub suggests '+detected.name+' for this repository. Check that it covers the module.\n'+detected.url);
    const redistribution = await q.choose('Use this license and declare redistribution, or edit',[...choices,'edit']);
    if (redistribution !== 'edit') return {...detected,redistribution};
  }
  q.show('Enter the license that applies to this module. Use unknown if redistribution is unclear.');
  return {name:await q.ask('License name'),url:await q.ask('License URL','',false,https),
    redistribution:await q.choose('Redistribution',choices,'unknown')};
}

export async function signatureQuestions(q) {
  return {algorithm:await q.ask('Algorithm'),keyId:await q.ask('Key ID'),
    url:await q.ask('Signature URL','',false,https)};
}

export async function quickListing(q,item,channel) {
  item.maintenance='active';
  item.maturity=channel;
  item.platforms='independent';
  item.compatibility={runtime:'>=0.0.42 <0.1.0',required:[],optional:[]};
  item.privacy={execution:'unrestricted'};
  if (!item.name) item.name = await q.ask('Name');
  if (!item.description) item.description = await q.ask('Description (include required service costs)');
  q.show(item.name+' '+item.version+' by '+item.publisher.name+'\n'+item.description+
    (item.releaseNotes ? '\nSuggested release notes: '+item.releaseNotes : ''));
  q.show(categories.map((category,i)=>(i+1)+'. '+category).join('\n'));
  const category = name => categories.find((v,i)=>v.toLowerCase()===name.toLowerCase() || String(i+1)===name);
  const split = value => value.split(',').map(s=>s.trim());
  const line = await q.ask('Category with optional tags (e.g. 3, drawing, sketching)','',false,value=>{
    const [name,...tags] = split(value);
    return category(name) && tags.every(t=>t && t.length<=64) && new Set(tags.map(t=>t.toLowerCase())).size===tags.length;
  });
  const [name,...tags] = split(line);
  item.category = category(name);
  item.tags = tags;
  q.show('Suggested settings · '+channel+' maturity · active · platform-independent\n'+
    'Grid '+item.compatibility.runtime+' · no dependencies · unrestricted execution\n'+
    'Use sandboxed only if execution is actually isolated.');
  const choices = ['Publisher display name','Limitations','Require core.ui','Name or description',
    'Grid range and dependencies','Platform support','Maturity','Maintenance','Execution mode',
    'Links','Relationships','Signature','Release notes'];
  const edits = await q.select('Customize this release',choices,'Keep suggested settings');
  const edit = n => edits.includes(choices[n-1]);
  if (edit(1)) item.publisher.name=await q.ask('Publisher display name',item.publisher.name);
  if (edit(2) && !edit(6)) item.limitations=await q.ask('Known limitations','',false,s=>s.length<=1000);
  if (edit(4)) {
    item.name=await q.ask('Name',item.name);
    item.description=await q.ask('Description',item.description);
  }
  if (edit(5)) item.compatibility=await dependencies(q);
  if (edit(3) && !item.compatibility.required.some(dep=>dep.id==='core.ui'))
    item.compatibility.required.push({id:'core.ui',range:'*'});
  if (edit(6)) await platformQuestions(q,item);
  if (edit(7)) item.maturity=await q.choose('Maturity',maturityLevels,item.maturity);
  if (edit(8)) item.maintenance=await q.choose('Maintenance',maintenanceStates,item.maintenance);
  if (edit(9)) item.privacy.execution=await q.choose('Execution',['unrestricted','sandboxed']);
  if (edit(10)) await links(q,item,false);
  if (edit(11)) await relations(q,item,true);
  if (edit(12)) item.signature=await signatureQuestions(q);
  if (edit(13)) {
    const notes=await q.ask('Release notes (- removes)',item.releaseNotes);
    if (notes==='-') delete item.releaseNotes;
    else item.releaseNotes=notes;
  }
  q.show('Choose all that apply. Review each unselected topic as “none” before saving.');
  item.privacy=await privacyQuestions(q,item.privacy,true);
}

export async function testChecklist(q,first = false) {
  const tests = ['Install','Startup','Basic functionality','Disable and re-enable','Remove','Upgrade'];
  const tested = await q.select('Platforms actually tested',platforms,
    first ? 'Untested (upgrade not applicable for this first release)' : 'Untested');
  const version = tested.length ? await q.ask('Grid version tested') : 'untested';
  const values = {p:'passed',f:'failed',u:'untested',n:'not applicable'};
  let marks = first ? 'uuuuun' : 'uuuuuu';
  if (tested.length) {
    q.show(tests.map((test,i)=>(i+1)+'. '+test).join(' · '));
    q.show('P passed · F failed · U untested · N not applicable. Enter six letters, e.g. PPPPPN.');
    const normalize = s=>s.toLowerCase().replace(/[ ,]/g,'');
    marks = normalize(await q.ask('Lifecycle results','',false,s=>/^[pfun]{6}$/.test(normalize(s))));
  }
  const result = ['Grid version tested: '+version,'Tested: '+(tested.join(', ') || 'none'),
    'Untested: '+(platforms.filter(x=>!tested.includes(x)).join(', ') || 'none'),
    ...tests.map((test,i)=>test+': '+values[marks[i]])];
  if (marks.includes('f')) result.push('Failure details: '+await q.ask('Describe failures'));
  return result;
}
