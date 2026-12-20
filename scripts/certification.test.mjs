// SPDX-License-Identifier: MIT
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { certified } from './certification.mjs';

const template = readFileSync(new URL('../.github/pull_request_template.md', import.meta.url), 'utf8');
const checked = template.replace('- [ ] I confirm', '- [x] I confirm');

test('accept the template checkbox with either case and GitHub line endings', () => {
  assert.ok(certified(checked, template));
  assert.ok(certified(checked.replace('[x]', '[X]').replaceAll('\n', '\r\n'), template));
});

test('reject missing, unrelated, modified and duplicate declarations', () => {
  for (const body of [null, '', template, '- [x] unrelated\n' + template,
    checked.replace('I confirm', 'I dispute'), checked + checked, checked + '\nAdditional terms']) {
    assert.equal(certified(body, template), false);
  }
  assert.throws(() => certified(checked, 'no checkbox'));
});
