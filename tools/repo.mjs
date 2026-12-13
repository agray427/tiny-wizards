#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const HELP = `Usage:
  npm run repo -- setup <owner/repo>   labels, Actions, Pages and branch rules for a new copy of the repo`;
const LABELS = [
  ['proposal', '6a3fc4', 'Made on the site; becomes a pull request'],
  ['translation', '2f84d6', 'Card wording in a language'],
  ['art', 'e2a93a', 'Card pictures and framing'],
  ['card', '3e9b3e', 'A new card'],
  ['print', '7446b0', 'Printing problems'],
  ['game', 'd9472e', 'The online game'],
  ['wording', 'b26a00', 'Kid wording that confused someone'],
];

const [cmd, repo] = process.argv.slice(2);
if (cmd !== 'setup' || !/^[\w.-]+\/[\w.-]+$/.test(repo || '')) {
  console.log(HELP);
  process.exit(cmd ? 1 : 0);
}
const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const owner = repo.split('/')[0];
const json = (body) => { const f = join(mkdtempSync(join(tmpdir(), 'tw-')), 'body.json'); writeFileSync(f, JSON.stringify(body)); return f; };

for (const [name, color, description] of LABELS) {
  try { gh('label', 'create', name, '--repo', repo, '--color', color, '--description', description, '--force'); console.log(`Label ${name}`); } catch (e) { console.error(`Label ${name}: ${e.stderr || e.message}`); }
}
try { gh('api', '-X', 'PUT', `repos/${repo}/actions/permissions/workflow`, '--input', json({ default_workflow_permissions: 'read', can_approve_pull_request_reviews: true })); console.log('Actions can open pull requests'); } catch (e) { console.error(`Actions: ${e.stderr || e.message}`); }
try { gh('api', '-X', 'POST', `repos/${repo}/pages`, '--input', json({ build_type: 'workflow' })); console.log('Pages builds from the Site workflow'); } catch (e) { console.error(`Pages: ${(e.stderr || e.message).trim()} (a private repo needs a paid plan for Pages)`); }
try {
  gh('api', '-X', 'POST', `repos/${repo}/rulesets`, '--input', json({
    name: 'main', target: 'branch', enforcement: 'active',
    conditions: { ref_name: { include: ['~DEFAULT_BRANCH'], exclude: [] } },
    bypass_actors: [{ actor_id: 5, actor_type: 'RepositoryRole', bypass_mode: 'always' }],
    rules: [
      { type: 'deletion' }, { type: 'non_fast_forward' },
      { type: 'pull_request', parameters: { required_approving_review_count: 1, require_code_owner_review: true, dismiss_stale_reviews_on_push: true, require_last_push_approval: false, required_review_thread_resolution: false } },
    ],
  }));
  console.log(`main needs a pull request approved by ${owner} (admins can push directly)`);
} catch (e) { console.error(`Ruleset: ${e.stderr || e.message}`); }
