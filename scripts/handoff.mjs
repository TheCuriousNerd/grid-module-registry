// SPDX-License-Identifier: MIT
import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { readRegistry, checkRegistry } from './catalog.mjs';
import { format } from './listing.mjs';

const registry = 'TheCuriousNerd/grid-module-registry';
function run(bin,args,body) {
  try {
    return execFileSync(bin,args,{input:body,encoding:'utf8',stdio:['pipe','pipe','pipe'],
      maxBuffer:8*1024*1024, env:{...process.env,GH_PROMPT_DISABLED:'1',GIT_TERMINAL_PROMPT:'0'}}).trim();
  } catch {
    throw new Error(bin+' '+args[0]+' failed. Inspect your checkout, remote and authentication. The saved draft is available for manual submission.');
  }
}

export function saveDraft(entry,body) {
  const dir = mkdtempSync(join(tmpdir(),'grid-submission-'));
  if (entry) writeFileSync(join(dir,'listing.json'),format(entry),{mode:0o600,flag:'wx'});
  writeFileSync(join(dir,'submission.md'),body,{mode:0o600,flag:'wx'});
  return dir;
}

export function githubTarget(remote) {
  const match = /^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([\w-]+)\/([\w.-]+)$/.exec(remote);
  if (!match || ['.', '..',''].includes(match[2].replace(/\.git$/,''))) throw new Error('Use one GitHub push destination on origin without embedded credentials.');
  return match[1]+'/'+match[2].replace(/\.git$/,'');
}

// Keep Git operations behind independent consent. Never submit private signing files or the PR body as a commit.
export async function assist(q,{base,next,title,body},execute=run) {
  if (!await q.yes('Create a local branch and apply these catalog changes?')) return;
  const git = (...args) => execute('git',args);
  const api = path => JSON.parse(execute('gh',['api','--hostname','github.com','repos/'+path]));
  const clean = () => {
    if (git('rev-parse','--show-prefix') || git('status','--porcelain') || !isDeepStrictEqual(readRegistry(),base))
      throw new Error('Start from a clean registry root matching the reviewed catalog.');
  };
  clean();
  checkRegistry(next,base);
  const original = git('rev-parse','HEAD');
  const branch = 'codex/registry-'+randomUUID().slice(0,12);
  const files = ['index','history'].filter(key=>!isDeepStrictEqual(next[key],base[key]));
  if (!files.length) throw new Error('No changes to submit.');
  const paths = files.map(key=>key+'.json');
  git('switch','-c',branch);
  clean();
  const expected = files.map(key=>format(next[key]));
  for (const [i,file] of paths.entries()) writeFileSync(file,expected[i]);
  q.show('Local branch '+branch+'\n'+git('diff','--no-ext-diff','--no-textconv','--',...paths));
  if (!await q.yes('Commit only '+paths.join(' and ')+' on '+branch+'?')) return;
  if (git('rev-parse','HEAD')!==original || git('branch','--show-current')!==branch ||
      git('diff','--cached','--name-only') || paths.some((f,i)=>readFileSync(f,'utf8')!==expected[i]))
    throw new Error('Checkout changed during review. Stopped before commit.');
  git('commit','--only','-m',title,'--',...paths);
  const head = git('rev-parse','HEAD');
  const remote = git('remote','get-url','--push','--all','origin');
  const target = githubTarget(remote);
  q.show('Push destination: github.com/'+target+' · '+branch+'\nDraft PR target: '+registry+' → main');
  if (!await q.yes('Check the GitHub destination and push this commit?')) return;
  const upstream = api(registry);
  const repo = api(target);
  if (!Number.isSafeInteger(upstream.id) || !Number.isSafeInteger(repo.id) ||
      typeof upstream.private !== 'boolean' || repo.private!==upstream.private ||
      (repo.id!==upstream.id && repo.parent?.id!==upstream.id))
    throw new Error('Origin must be the registry or its direct fork with matching visibility.');
  if (api(registry+'/commits/main').sha!==original || git('rev-parse',head+'^')!==original ||
      git('remote','get-url','--push','--all','origin')!==remote ||
      git('diff','--name-only',original,head).split('\n').sort().join()!==[...paths].sort().join() ||
      paths.some((file,i)=>git('show',head+':'+file)!==expected[i].trim()))
    throw new Error('Branch must contain only this change above current upstream main. Refresh before submitting.');
  git('push','--no-follow-tags','origin',head+':refs/heads/'+branch);
  if (!await q.yes('Open the previewed draft PR on '+registry+'? You must certify it yourself.')) return;
  if (api(target+'/commits/'+branch).sha !== head)
    throw new Error('Remote branch changed before PR creation.');
  const source = repo.id===upstream.id ? branch : target.split('/')[0]+':'+branch;
  q.show(execute('gh',['pr','create','--repo','github.com/'+registry,'--base','main','--head',source,
    '--draft','--title',title,'--body-file','-'],body));
}
