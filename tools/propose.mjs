#!/usr/bin/env node
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import { appendFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readChange, applyTranslation, applyCard, proposalTitle, LANGUAGE_CODE } from '../src/proposal.js';
import { prettyJson, decksJson } from '../src/format.js';
import { languageBase } from '../src/words.js';
import { loadRules } from '../src/reword.js';
import { gameCards } from '../src/print.js';
import { readPoolCsv } from '../src/pool.js';
import { kidify, patternIndex } from '../src/kidify.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, '.proposal');
const CHANGED = ['data', 'text', 'docs', 'test/golden'];
const HELP = `Usage (run by .github/workflows/proposals.yml):
  node tools/propose.mjs apply <event.json>     apply the change in a proposal issue to the files
  node tools/propose.mjs publish <event.json>   open or update its pull request, or say what is wrong`;

const load = async (p) => JSON.parse(await readFile(join(ROOT, p), 'utf8'));
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opts });
const node = (...args) => run(process.execPath, args);
const output = (k, v) => { if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${k}=${v}\n`); };
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function apply(issue) {
  await rm(OUT, { recursive: true, force: true });
  await mkdir(join(OUT, 'before'), { recursive: true });
  for (const p of ['data', 'text']) await cp(join(ROOT, p), join(OUT, 'before', p), { recursive: true });
  const result = { issue: issue.number, ok: false, errors: [], warnings: [], lines: [], previews: null };
  let change;
  try { change = readChange(issue.body); } catch (e) { result.errors.push(e.message); return result; }
  result.kind = change.kind;
  const catalog = await load('data/cards.json');
  const decks = await load('data/decks.json');
  const snapshot = await load('data/scryfall.json');
  const book = await load('rules/phrasebook.json');
  const settings = await load('data/settings.json');

  if (change.kind === 'translation') {
    const en = await load('text/en.json');
    const rules = loadRules(book, settings, snapshot.types);
    const base = languageBase(en, Object.values(gameCards(catalog, snapshot)), rules);
    const known = typeof change.code === 'string' && LANGUAGE_CODE.test(change.code) && existsSync(join(ROOT, `text/${change.code}.json`));
    const r = applyTranslation(change, { en, base, lang: known ? await load(`text/${change.code}.json`) : null, catalog, decks, snapshot, book, author: `@${issue.user.login}` });
    if (r.errors.length) { result.errors = r.errors; return result; }
    await writeFile(join(ROOT, `text/${r.code}.json`), prettyJson(r.lang));
    if (r.names.length || r.magicNames.length) await writeFile(join(ROOT, 'data/cards.json'), prettyJson(r.catalog));
    if (r.decksChanged.length) await writeFile(join(ROOT, 'data/decks.json'), decksJson(r.decks));
    if (r.isNew) node('tools/cards.mjs', 'sync', '--slow');
    node('tools/lang.mjs', 'index');
    result.title = proposalTitle(change, { languages: await load('text/languages.json') });
    result.summary = [r.isNew && 'A new language.', r.settings.includes('reviewed') && `Checked by a native speaker (@${issue.user.login}).`, r.settings.includes('subtype_order') && 'Changes the order of creature types.', [r.sentences.length && plural(r.sentences.length, 'sentence'), r.magicNames.length && plural(r.magicNames.length, 'Magic card name'), r.names.length && plural(r.names.length, 'kid card name'), r.decksChanged.length && plural(r.decksChanged.length, 'deck name or description', 'deck names and descriptions')].filter(Boolean).join(', ')].filter(Boolean).map((x) => (x.endsWith('.') ? x : `${x}.`)).join(' ');
    result.warnings = r.warnings.map((w) => `${w.key}: ${w.message}`);
    result.previews = { lang: r.code };
  } else if (change.kind === 'card') {
    const pool = readPoolCsv(await readFile(join(ROOT, 'data/pool.csv'), 'utf8'));
    const r = applyCard(change, { catalog, pool });
    if (r.errors.length) { result.errors = r.errors; return result; }
    node('tools/cards.mjs', 'add', r.name);
    const next = await load('data/cards.json');
    if (r.printing) next[r.id].art = { source: 'scryfall', id: r.printing, focus: r.focus, zoom: r.zoom };
    if (r.kidName) next[r.id].name = { en: r.kidName };
    await writeFile(join(ROOT, 'data/cards.json'), prettyJson(next));
    if (r.printing) {
      try { node('tools/cards.mjs', 'sync'); node('tools/cards.mjs', 'check'); } catch { result.errors.push(`The art printing is not a printing of ${r.name}.`); return result; }
    }
    const after = await load('data/scryfall.json');
    const rules = loadRules(book, settings, after.types);
    const card = gameCards(next, after)[r.id];
    const k = kidify(rules, patternIndex(rules), card);
    const asked = new Map(r.lines.map((l) => [l.line.toLowerCase(), l.kid]));
    result.lines = k.unmatched.map((u) => ({ line: u.line, draft: u.draft, closest: u.suggestions[0]?.id || null, kid: asked.get(u.line.toLowerCase()) || [...asked].find(([l]) => l.includes(u.body) || u.body.includes(l))?.[1] || '' }));
    result.title = proposalTitle({ kind: 'card', name: r.name });
    result.summary = `${r.name}${r.kidName ? `, with the kid name "${r.kidName}"` : ''}.${r.note ? `\n\n> ${r.note.replace(/\n/g, '\n> ')}` : ''}`;
    result.previews = { lang: 'en', cards: [r.id] };
  } else {
    result.errors.push(`"${change.kind}" is not a kind of change this repo takes.`);
    return result;
  }
  run(process.execPath, ['--test', 'test/golden.test.js'], { env: { ...process.env, UPDATE_GOLDEN: '1' }, stdio: 'ignore' });
  result.ok = true;
  return result;
}

function prBody(result, issue, tests) {
  const out = [`Closes #${issue.number}. Proposed by @${issue.user.login}.`, '', result.summary];
  if (result.warnings.length) out.push('', '**Worth a look:**', ...result.warnings.map((w) => `- ${w}`));
  if (result.lines.length) {
    out.push('', '**Lines with no wording rule yet.** The card prints these as Magic words them until rules/phrasebook.json can read them.', '', '| Magic text | Kid wording suggested | Draft pattern | Closest rule |', '| --- | --- | --- | --- |');
    const cell = (s) => String(s || '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
    for (const l of result.lines) out.push(`| ${cell(l.line)} | ${cell(l.kid) || '-'} | \`${cell(l.draft)}\` | ${l.closest ? `\`${l.closest}\`` : '-'} |`);
  }
  if (result.previewMarkdown) out.push('', result.previewMarkdown);
  out.push('', tests.passed ? 'Tests pass.' : `**Tests fail:**\n\n\`\`\`\n${tests.failures.join('\n') || 'see the workflow run'}\n\`\`\``);
  out.push('', 'The card text this changes is in `test/golden/` under Files changed.');
  return out.join('\n');
}

async function publish(event) {
  const issue = event.issue;
  const branch = `proposal-${issue.number}`;
  const gh = (...args) => run('gh', args);
  const openPr = () => JSON.parse(gh('pr', 'list', '--head', branch, '--state', 'open', '--json', 'number,url'))[0];
  if (event.action === 'closed') {
    const pr = openPr();
    if (pr) gh('pr', 'close', String(pr.number), '--delete-branch', '--comment', `Closed with #${issue.number}.`);
    return;
  }
  const result = await load('.proposal/result.json');
  if (!result.ok) {
    await writeFile(join(OUT, 'comment.md'), ['This can\'t become a pull request yet:', '', ...result.errors.map((e) => `- ${e}`), '', 'Edit the issue to fix it and it will be checked again.'].join('\n'));
    gh('issue', 'comment', String(issue.number), '--body-file', join(OUT, 'comment.md'));
    return;
  }
  const status = existsSync(join(OUT, 'test-status')) ? (await readFile(join(OUT, 'test-status'), 'utf8')).trim() : 'failed';
  const log = existsSync(join(OUT, 'test.txt')) ? await readFile(join(OUT, 'test.txt'), 'utf8') : '';
  const tests = { passed: status === 'passed', failures: log.split('\n').filter((l) => /^not ok |Error/.test(l)).map((l) => l.replace(/^not ok \d+ - /, '')).slice(0, 20) };
  if (existsSync(join(OUT, 'previews.md'))) result.previewMarkdown = await readFile(join(OUT, 'previews.md'), 'utf8');
  await writeFile(join(OUT, 'pr.md'), prBody(result, issue, tests));
  const login = issue.user.login;
  run('git', ['config', 'user.name', 'github-actions[bot]']);
  run('git', ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com']);
  run('git', ['checkout', '-B', branch]);
  run('git', ['add', '--', ...CHANGED]);
  run('git', ['commit', '-m', `${result.title}\n\nCloses #${issue.number}\n\nCo-authored-by: ${login} <${issue.user.id}+${login}@users.noreply.github.com>`]);
  run('git', ['push', '--force', 'origin', branch]);
  const pr = openPr();
  if (pr) {
    gh('pr', 'edit', String(pr.number), '--title', result.title, '--body-file', join(OUT, 'pr.md'));
    gh('issue', 'comment', String(issue.number), '--body', `Updated ${pr.url} with the edited change.`);
  } else {
    const url = gh('pr', 'create', '--base', 'main', '--head', branch, '--title', result.title, '--body-file', join(OUT, 'pr.md')).trim();
    gh('issue', 'comment', String(issue.number), '--body', `Thanks! This is now ${url}. It will be looked at before it goes in.`);
  }
}

const [cmd, eventPath] = process.argv.slice(2);
if (!['apply', 'publish'].includes(cmd) || !eventPath) {
  console.log(HELP);
  process.exit(cmd ? 1 : 0);
}
const event = JSON.parse(await readFile(eventPath, 'utf8'));
if (cmd === 'apply') {
  const result = await apply(event.issue);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, 'result.json'), JSON.stringify(result, null, 2));
  output('ok', String(result.ok));
  console.log(result.ok ? `${result.title}: ${result.summary}` : `Not applied:\n${result.errors.map((e) => `  ${e}`).join('\n')}`);
} else {
  await publish(event);
}
