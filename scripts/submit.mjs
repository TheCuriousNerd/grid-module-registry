// SPDX-License-Identifier: MIT
import { existsSync, realpathSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { checkRegistry, parse, readRegistry } from './catalog.mjs';
import { format, initialDraft, promotionDraft, channelDraft, propose, summary, verifyListing } from './listing.mjs';
export * from './listing.mjs';

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const [command,input,path,ref] = process.argv.slice(2);
  if (command === '--help' || command === '-h') {
    console.log('Run node scripts/submit.mjs for the guided wizard. Use :back, :answers or :edit N while drafting. Type :quit to stop.');
    console.log('Manual commands: init, channel, promote, check, verify, summary, apply, remove. See CONTRIBUTING.md.');
  } else if (!command || command === 'wizard') {
    const { wizard } = await import('./wizard.mjs');
    try { await wizard(); }
    catch (error) { console.error(error.message); process.exitCode = 1; }
  } else if (command === 'init') {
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
