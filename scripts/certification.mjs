// SPDX-License-Identifier: MIT
import { existsSync, realpathSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function certified(body, template) {
  const section = '## Contributor certification';
  const normalize = text => text.replace(/\r\n?/g, '\n').trim();
  const parts = normalize(template).split(section);
  if (parts.length !== 2 || !/^- \[ \] I confirm .+$/.test(parts[1].trim())) {
    throw new Error('Expected one certification in the trusted PR template');
  }
  if (typeof body !== 'string') return false;
  const lines = normalize(body).split('\n');
  const index = lines.indexOf(section);
  if (index < 0 || index !== lines.lastIndexOf(section)) return false;
  const checked = parts[1].trim().replace('[ ]', '[x]');
  return lines.slice(index + 1).join('\n').trim().replace(/^- \[X\]/, '- [x]') === checked;
}

if (process.argv[1] && existsSync(process.argv[1]) && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const event = JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, 'utf8'));
  const template = readFileSync(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8');
  if (!certified(event.pull_request?.body, template)) {
    throw new Error('Keep the original Contributor certification section last and check its box in the PR description.');
  }
  console.log('Contributor certification checked in the PR description.');
}
