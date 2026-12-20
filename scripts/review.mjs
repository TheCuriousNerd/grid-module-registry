// SPDX-License-Identifier: MIT
import { appendFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual as equal } from 'node:util';
import { readRegistry, checkRegistry, releases, releaseKey, isPromotion, isMetadataCorrection } from './catalog.mjs';

const sensitive = new Map([
  ['privacy', 'Permissions and privacy'], ['license', 'License and redistribution'],
  ['compatibility', 'Runtime and dependencies'], ['publisher', 'Publisher'],
  ['signature', 'Signature'], ['platforms','Platform support'], ['relationships','Module relationships'],
  ['maturity','Maturity'], ['limitations','Limitations']
]);

// Only fixed headings and validated IDs appear outside indented code blocks.
function display(value) {
  if (value === undefined) return '(absent)';
  const text = JSON.stringify(value).replace(/[\u007f-\u009f\u2028-\u202e\u2066-\u2069]/g,
    c => '\\u' + c.charCodeAt(0).toString(16).padStart(4,'0'));
  return text.length > 300 ? text.slice(0,300) + '… [truncated, inspect diff]' : text;
}

export function review(base, next) {
  const byChannel = modules => new Map(modules.flatMap(releases).map(m => [releaseKey(m),m]));
  const before = byChannel(base.index.modules);
  const after = byChannel(next.index.modules);
  const prior = new Map(base.history.releases.map(m => [releaseKey(m),m]));
  const lines = ['## Registry review', '', 'Compare against the approved catalog. Maintainer approval required.'];
  let changed = false;
  for (const item of next.index.modules) {
    const old = base.index.modules.find(m => m.id === item.id);
    if (old && (old.channel ?? 'stable') !== (item.channel ?? 'stable')) {
      changed = true;
      lines.push('', '**Default channel changed** · ' + item.id + ' · ' +
        (old.channel ?? 'stable') + ' → ' + (item.channel ?? 'stable'));
    }
  }
  const promotions = new Map();
  const moved = new Set();
  for (const item of next.index.modules) {
    const old = base.index.modules.find(m => m.id === item.id);
    if (!old) continue;
    const candidates = releases(old);
    for (const target of releases(item)) {
      const source = candidates.find(m => isPromotion(m,target));
      if (source) {
        promotions.set(releaseKey(target),source);
        moved.add(releaseKey(source));
      }
    }
  }
  for (const id of new Set([...before.keys(), ...after.keys()])) {
    const previous = before.get(id);
    const current = after.get(id);
    if (equal(previous,current) || (!current && moved.has(id))) continue;
    changed = true;
    const old = previous ?? prior.get(id);
    const remaining = !current && next.index.modules.find(item => item.id === old.id);
    const sourceRelease = promotions.get(id);
    const correction = previous && current && isMetadataCorrection(previous,current);
    const kind = correction ? 'Metadata correction' : sourceRelease ? 'Promotion' : !current ? (remaining ? 'Channel retirement' : 'Delisting')
      : !previous ? (old ? 'Relisting' : 'New listing') : 'Update';
    lines.push('', '### ' + kind + ' · ' + id, '');
    if (!current) {
      if (remaining) lines.push('Remaining default: ' + (remaining.channel ?? 'stable') +
        ' ' + remaining.version + '. Review any saved-data risks before switching.', '');
      if (!remaining) lines.push('Verify publisher authorization for voluntary withdrawal. Check all archived channels. ' +
        'Handle security incidents separately.', '');
      lines.push('Check the removal reason and archived release.', '', '    Removed ' + old.version);
      continue;
    }
    // Payment terms require human review. A proprietary license alone says nothing about cost.
    if (!correction || old.links?.donate !== current.links?.donate) {
      lines.push('Check that all module features are free, with no trials or paid unlocks.', '');
      if (current.links?.donate) lines.push('Confirm donations are optional and unlock no features.', '');
      if (current.privacy.subscriptions.toLowerCase() !== 'none') {
        lines.push('Verify independent service costs and whether access is required. Check the description for required costs.', '',
          '    Service disclosure: ' + display(current.privacy.subscriptions), '');
      }
    }
    if (correction) lines.push('Community corrections welcome. Verify accuracy and link destinations. Release pins are unchanged.', '');
    // Human review verifies authority. A contributor checkbox cannot prove control.
    const affected = ['donate','support'].filter(key => old?.links?.[key] !== current.links?.[key]);
    if (old && old.maintenance !== current.maintenance) affected.push('maintenance');
    if (old && !equal(old.publisher,current.publisher)) affected.push('publisher');
    if (affected.length) {
      lines.push('**Publisher authorization required** — ' + affected.join(', ') +
        '. Verify the exact change with the established publisher before merging.', '');
    }
    if (current.links?.screenshots?.length && !equal(old?.links?.screenshots,current.links.screenshots))
      lines.push('Verify screenshot rights and check for private information.', '');
    if (!correction && current.releaseNotes) lines.push('    Release notes: ' + display(current.releaseNotes), '');
    if (sourceRelease) {
      lines.push('Exact release from ' + sourceRelease.channel + ' · ' + current.version + '.',
        'Recheck the pin, compatibility and disclosures. Maintainer approval required.', '',
        '    ' + current.integrity, '');
    } else if (!previous) lines.push('Full review required before listing.', '');
    if (!old) {
      lines.push('    Version ' + current.version, '    Publisher ' + display(current.publisher.id));
      continue;
    }
    const flags = [...sensitive].filter(([k]) => !equal(old[k],current[k])).map(([,label]) => label);
    const source = item => item.repository?.split('/tree/')[0] ?? item.url;
    if (source(old) !== source(current) || old.path !== current.path) flags.push('Source location');
    if (old.publisher.id !== current.publisher.id) lines.push('**Blocked — publisher identity changed.**', '');
    if (flags.length) lines.push('**Closer review required** — ' + flags.join(', '), '');
    lines.push('    Version ' + (correction ? current.version : old.version + ' → ' + current.version));
    const compare = (path, a, b) => {
      if (equal(a,b)) return;
      if (a && b && typeof a === 'object' && typeof b === 'object' && !Array.isArray(a)) {
        for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) compare(path + '.' + key,a[key],b[key]);
      } else {
        lines.push('    ' + path + '  ' + display(a) + ' → ' + display(b));
      }
    };
    for (const key of new Set([...Object.keys(old), ...Object.keys(current)])) {
      if (key !== 'version') compare(key,old[key],current[key]);
    }
  }
  if (!equal(base.publishers,next.publishers)) lines.push('', '**Review publisher designations separately.**');
  if (!changed) lines.push('', 'No active listing changes.');
  else lines.push('', 'Inspect the pinned source and test results. Unchanged declarations do not establish unchanged behavior.');
  const report = lines.join('\n') + '\n';
  if (Buffer.byteLength(report) > 950000) {
    return '## Registry review\n\n**Large change — full manual review required.** Inspect the complete catalog diff.\n';
  }
  return report;
}

if (process.argv[1] && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  if (!process.argv[2]) throw new Error('Pass the approved registry directory');
  const base = readRegistry(process.argv[2]);
  const next = readRegistry();
  const report = review(base,next);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY,report);
  else process.stdout.write(report);
  // Emit review context even when an ownership or archival check blocks the PR.
  checkRegistry(next,base);
}
