// SPDX-License-Identifier: MIT
export const categories = [
  'Productivity', 'Development', 'Creativity', 'Games & Entertainment',
  'Communication & Social', 'Audio & Music', 'Networking', 'Hardware & Integrations',
  'Utilities', 'Customization', 'Experimental', 'Other'
];
export const maturityLevels = ['experimental','alpha','beta','stable'];
export const maintenanceStates = ['active','maintenance-only','seeking-maintainers','archived','unavailable'];
export const platforms = ['windows','macos','linux','browser','mobile','webxr'];
export const supportLevels = ['supported','limited','untested','unsupported'];
export const relationshipTypes = ['fork','alternative','successor','replacement','extension'];
export const disclosures = [
  'data', 'network', 'hardware', 'collection', 'retention', 'accounts',
  'subscriptions', 'server'
];
const bundled = new Set(['ext.ai-dev', 'ext.player-stats', 'ext.hello-grid']);
const validID = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value);
const plain = (s, max = 128) => typeof s === 'string' && s.length > 0 && s.length <= max &&
  s === s.trim() && !/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069]/u.test(s);
export const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
function fields(value, allowed, name, check) {
  check(object(value), name + ' must be an object');
  for (const key of Object.keys(value)) check(allowed.includes(key), 'unknown ' + name + ' field ' + key);
}

export function https(value) {
  if (!plain(value, 2048) || !/^https:\/\/[^/]/.test(value) || /[\s\\#]/.test(value)) return false;
  try {
    const u = new URL(value);
    return !u.username && !u.password && !u.search && !u.pathname.split('/').some(p =>
      /[\x00-\x1f\\/]/.test(decodeURIComponent(p)));
  } catch { return false; }
}

export function safePath(path) {
  return plain(path, 512) && !/[\\?#%]/.test(path) &&
    path.split('/').every(part => part && part !== '.' && part !== '..');
}

export function validRange(range) {
  if (!plain(range)) return false;
  const version = /^v?\d+(?:\.(?:\d+|x|\*)){0,2}$/;
  return range === '*' || range === 'x' || range.split('||').every(group => {
    const tokens = group.trim().split(/\s+/);
    if (tokens.length === 3 && tokens[1] === '-') return version.test(tokens[0]) && version.test(tokens[2]);
    return tokens.every(token => version.test(token.replace(/^(?:>=|<=|[~^<>=])/, '')));
  });
}

function validVersion(version) {
  if (!plain(version)) return false;
  const match = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-([\w.-]+))?(?:\+([\w.-]+))?$/.exec(version);
  if (!match) return false;
  return match.slice(4).every((list,i) => !list || list.split('.').every(part =>
    /^[a-zA-Z0-9-]+$/.test(part) && (i !== 0 || !/^0\d+$/.test(part))));
}

function validPublisher(id) {
  return plain(id) && (/^github:[a-z0-9][a-z0-9-]*$/.test(id) ||
    (https(id) && new URL(id).origin === id));
}

export function validatePublishers(records, check) {
  check(object(records), 'expected publisher records');
  for (const [id, record] of Object.entries(records)) {
    check(validPublisher(id), 'invalid publisher ID');
    fields(record, ['level','evidence'], 'publisher review', check);
    check(['verified','official'].includes(record.level) && https(record.evidence), 'invalid publisher review');
  }
}

export function validateEntry(entry, check) {
  fields(entry, ['id','name','version','description','category','tags','icon','publisher','license',
    'repository','path','url','revision','integrity','compatibility','privacy','links','signature','releaseNotes',
    'maturity','maintenance','platforms','limitations','relationships'], 'entry', check);
  const {id,name,version,description,category,tags = [],icon,publisher,license,repository,path,
    url,revision,integrity,compatibility,privacy,links,signature} = entry;
  check(validID(id) && !id.startsWith('core.') && !bundled.has(id), 'invalid or bundled module ID');
  check(plain(name) && plain(description,1000), 'provide a name and description');
  if (entry.releaseNotes !== undefined)
    check(plain(entry.releaseNotes,1000) && !/[\u0080-\u009f\u2028\u2029]/u.test(entry.releaseNotes),
      'releaseNotes must be a short plain-text line (1–1,000 characters)');
  check(validVersion(version), 'expected a three-part module version');
  check(icon === undefined || (plain(icon) && /^grid:[a-z][A-Za-z0-9]*$/.test(icon)), 'invalid icon');
  check(maturityLevels.includes(entry.maturity), 'choose a maturity level');
  check(maintenanceStates.includes(entry.maintenance), 'choose a maintenance status');
  if (entry.limitations !== undefined) check(plain(entry.limitations,1000),'invalid limitations');
  if (entry.platforms !== 'independent') {
    fields(entry.platforms,platforms,'platforms',check);
    for (const name of platforms) {
      check(supportLevels.includes(entry.platforms[name]),'declare support for '+name);
      if (entry.platforms[name] === 'limited') check(entry.limitations,'explain limited platform support');
    }
  }
  if (entry.relationships !== undefined) {
    check(Array.isArray(entry.relationships),'expected a list of relationships');
    const seen = new Set();
    for (const link of entry.relationships) {
      fields(link,['type','publisher','id','details'],'relationship',check);
      check(relationshipTypes.includes(link.type) && validPublisher(link.publisher) && validID(link.id),
        'invalid relationship type or identity');
      check(link.id !== id || link.publisher !== publisher?.id,'cannot link a module to itself');
      const key = JSON.stringify([link.type,link.publisher,link.id]);
      check(!seen.has(key),'duplicate relationship');
      seen.add(key);
      if (link.type === 'replacement' || link.details !== undefined)
        check(plain(link.details,1000),'describe the relationship and compatibility scope');
    }
  }
  check(categories.includes(category), 'unknown category');
  check(Array.isArray(tags) && tags.every(t => plain(t,64)) &&
    new Set(tags.map(t => t.toLowerCase())).size === tags.length, 'expected unique tags');
  fields(publisher,['id','name'],'publisher',check);
  check(validPublisher(publisher.id) && plain(publisher.name), 'invalid publisher identity');
  fields(license,['name','url','redistribution'],'license',check);
  check(plain(license.name,256) && https(license.url) &&
    ['permitted','restricted','unknown'].includes(license.redistribution), 'invalid license disclosure');
  check(typeof integrity === 'string' && /^sha256-[a-f0-9]{64}$/.test(integrity), 'invalid integrity pin');

  check((url === undefined) !== (repository === undefined), 'choose url or repository');
  if (repository !== undefined) {
    const match = https(repository) && /^https:\/\/github\.com\/([\w-]+)\/([\w.-]+)\/tree\/([a-f0-9]{40})$/.exec(repository);
    check(match && !['.', '..'].includes(match[2]) && !match[2].endsWith('.git') && !repository.includes('?'), 'pin the repository to a full GitHub commit');
    check(publisher.id === 'github:' + match[1].toLowerCase(), 'publisher must match the repository owner');
    check(revision === undefined && (path === undefined || safePath(path)), 'invalid repository path or redundant revision');
  } else {
    check(https(url) && !url.includes('?') && !url.includes('@') && path === undefined, 'invalid direct HTTPS source');
    check(typeof revision === 'string' && /^[a-f0-9]{40}$/.test(revision), 'include the source commit for direct files');
    const source = new URL(url);
    if (source.hostname === 'raw.githubusercontent.com') {
      const [,owner,repo,sha,...parts] = source.pathname.split('/');
      check(owner && repo && parts.length && sha === revision && publisher.id === 'github:' + owner.toLowerCase(),
        'raw GitHub URLs must match the publisher and source revision');
    } else {
      check(source.hostname !== 'github.com' && publisher.id === source.origin, 'use the direct hosting origin as publisher ID');
    }
  }
  fields(compatibility,['runtime','required','optional'],'compatibility',check);
  check(validRange(compatibility.runtime), 'invalid runtime range');
  const seen = new Set([id]);
  for (const kind of ['required','optional']) {
    const deps = compatibility[kind];
    check(Array.isArray(deps), 'expected ' + kind + ' dependency list');
    for (const dep of deps) {
      fields(dep,['id','publisher','range'],'dependency',check);
      check(validID(dep.id) && !seen.has(dep.id) && validRange(dep.range), 'invalid, duplicate or self dependency');
      check(dep.id.startsWith('core.') ? dep.publisher === undefined : validPublisher(dep.publisher),
        'name the publisher for external dependencies only');
      seen.add(dep.id);
    }
  }
  fields(privacy,['execution',...disclosures],'privacy',check);
  check(['sandboxed','unrestricted'].includes(privacy.execution), 'declare the execution environment');
  for (const field of disclosures) check(plain(privacy[field],1000), 'describe privacy.' + field + ' or enter none');
  if (links !== undefined) {
    fields(links,['website','documentation','tutorial','changelog','discussion','support','donate','video','screenshots'],'links',check);
    for (const [key,value] of Object.entries(links)) {
      check(key === 'screenshots' ? Array.isArray(value) && value.every(https) : https(value), 'invalid link ' + key);
    }
  }
  if (signature !== undefined) {
    fields(signature,['algorithm','keyId','url'],'signature',check);
    check(plain(signature.algorithm) && plain(signature.keyId) && https(signature.url), 'invalid signature metadata');
  }
}
