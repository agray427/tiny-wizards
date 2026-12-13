import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { ROOT } from './helpers.js';
import { TEMPLATES, readChange } from '../src/proposal.js';

const form = (name) => readFileSync(join(ROOT, '.github/ISSUE_TEMPLATE', name), 'utf8');
const fields = (name) => [...form(name).matchAll(/^\s+id: (\w+)$/gm)].map((m) => m[1]);

test('every kind of change has an issue form with a Change box', () => {
  for (const name of Object.values(TEMPLATES)) {
    assert.ok(fields(name).includes('change'), `${name} needs a field with id: change`);
    assert.match(form(name), /labels: \[proposal, /);
  }
});

test('a change sent from the site is read back by the robot', async () => {
  const src = readFileSync(join(ROOT, 'site/submit.js'), 'utf8').replace(/^import .*$/gm, '').replace("const LIMIT", "const REPO = 'x/y';\nconst LIMIT");
  const { issueBody } = await import(`data:text/javascript,${encodeURIComponent(src.replace(/export function sendChange[\s\S]*$/, ''))}`);
  const change = { kind: 'translation', code: 'fr', text: { 'credit.legal': '™' } };
  const body = issueBody('translation.yml', { change: JSON.stringify(change, null, 2) });
  assert.ok(body.startsWith('### Change'));
  assert.deepEqual(readChange(body), change);
});

test('the site has no syntax errors', () => {
  for (const f of readdirSync(join(ROOT, 'site')).filter((x) => x.endsWith('.js'))) execFileSync(process.execPath, ['--check', join(ROOT, 'site', f)]);
});
