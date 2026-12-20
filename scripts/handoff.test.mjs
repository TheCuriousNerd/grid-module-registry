// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {join} from 'node:path';
import {assist,githubTarget} from './handoff.mjs';
import {submission} from './wizard.mjs';
import {prompts} from './questions.mjs';
import {fileURLToPath} from 'node:url';
import {readRegistry} from './catalog.mjs';

test('push targets exclude credentials, local paths and multiple remotes',()=>{
  for (const url of ['https://github.com/user/repo.git','git@github.com:user/repo','ssh://git@github.com/user/repo.git'])
    assert.equal(githubTarget(url),'user/repo');
  for (const url of ['https://secret@github.com/a/b','-o','/tmp/repo','https://other/a/b','git@github.com:a/b\nextra'])
    assert.throws(()=>githubTarget(url));
});

test('real temporary Git branch, commit and bare push with simulated GitHub API and draft creation',async t=>{
  const root = mkdtempSync(join(tmpdir(),'registry-git-'));
  const cwd = process.cwd();
  t.after(()=>{ process.chdir(cwd); rmSync(root,{recursive:true,force:true}); });
  process.chdir(root);
  const env = {...process.env,GIT_CONFIG_GLOBAL:process.platform==='win32'?'NUL':'/dev/null',GIT_CONFIG_NOSYSTEM:'1'};
  for (const k of ['GIT_DIR','GIT_WORK_TREE','GIT_INDEX_FILE','GIT_COMMON_DIR']) delete env[k];
  const git = (...args)=>execFileSync('git',args,{env,encoding:'utf8',stdio:'pipe'}).trim();
  git('init','--bare','origin.git');
  git('init','-b','main','work');
  process.chdir('work');
  git('config','user.name','Test');
  git('config','user.email','test@example.invalid');
  git('remote','add','origin','../origin.git');
  writeFileSync('index.json',JSON.stringify({format:'grid-module-registry',version:1,modules:[]}));
  writeFileSync('history.json',JSON.stringify({format:'grid-module-history',version:1,releases:[]}));
  writeFileSync('publishers.json','{}');
  git('add','.');
  git('commit','-m','Empty fixture');
  const base = git('rev-parse','HEAD');
  const answers=['draft',fileURLToPath(new URL('../examples/listing.json',import.meta.url)),
    'y','publisher','first','y','local','0.0.42','1','1','1','1','1','1','4','none'];
  const proposal = await submission(prompts(async()=>answers.shift(),()=>{}),readRegistry());
  const calls=[];
  const execute = (bin,args,input)=>{
    if (bin==='git') {
      if (args[0]==='remote') return 'git@github.com:tester/grid-module-registry.git';
      return git(...args);
    }
    assert.equal(bin,'gh');
    if (args[0]==='api') {
      if (args.at(-1).includes('/commits/codex/')) return JSON.stringify({sha:git('rev-parse','HEAD')});
      if (args.at(-1).endsWith('/commits/main')) return JSON.stringify({sha:base});
      return JSON.stringify(args.at(-1).includes('tester/') ? {id:2,parent:{id:1},private:true} : {id:1,private:true});
    }
    assert.equal(args[0],'pr');
    assert.ok(args.includes('--draft'));
    assert.ok(args.includes('tester:'+git('branch','--show-current')));
    assert.equal(input,proposal.body);
    assert.match(input,/- \[ \] I confirm/);
    calls.push('draft');
    return 'simulated';
  };
  const q={show:()=>{},yes:async label=>{calls.push(label);return true;}};
  await assist({...q,yes:async()=>false},proposal,execute);
  assert.equal(git('status','--porcelain'),'');
  await assist(q,proposal,execute);
  assert.equal(calls.length,5);
  assert.equal(calls.at(-1),'draft');
  const branch=git('branch','--show-current');
  assert.equal(git('rev-parse','origin/'+branch),git('rev-parse','HEAD'));
  assert.equal(git('diff','--name-only','main','HEAD'),'index.json');
  await assert.rejects(assist(q,proposal,execute),/clean registry/);
  assert.equal(git('rev-parse','main'),base);
});
