#!/usr/bin/env node
/**
 * Turns docs/audit/tasks.json into handoff specs that `/execute` can run.
 *
 *   node docs/audit/make-specs.cjs generate [--force] [--no-release]
 *       Writes .agents/handoff/TASK-NNN.md for every task, creates INDEX.md
 *       (refuses to overwrite one unless --force), writes docs/audit/EXECUTION.md,
 *       then releases the first wave.
 *   node docs/audit/make-specs.cjs release [--size N]
 *       Looks at INDEX.md. Every row whose Status is `blocked`, that is not gated,
 *       and whose dependencies are all `merged`, is a candidate. It picks up to N
 *       (default 6) whose files do not overlap, cuts a branch for each from
 *       `main`, and sets their Status to `spec ready`.
 *
 * Specs and INDEX.md are git-ignored on purpose (see .agents/handoff/README.md).
 * Only this script, tasks.json and EXECUTION.md are tracked.
 * No network access, no pushes, no file outside .agents/handoff and docs/audit is written.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const REPO = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: __dirname }).toString().trim();
const HANDOFF = path.join(REPO, '.agents/handoff');
const INDEX = path.join(HANDOFF, 'INDEX.md');
const tasks = JSON.parse(fs.readFileSync(path.join(__dirname, 'tasks.json'), 'utf8'));
const byAudit = Object.fromEntries(tasks.map((t) => [t.id, t]));
const git = (...a) => execFileSync('git', a, { cwd: REPO }).toString().trim();

// ---------- stable numbering: dependencies first, then severity, category, id ----------
const SEV = ['P0', 'P1', 'P2', 'P3'];
const rank = (t) => [SEV.indexOf(t.severity), t.category, t.id];
function order() {
  const left = new Map(tasks.map((t) => [t.id, t]));
  const done = new Set();
  const out = [];
  while (left.size) {
    const ready = [...left.values()].filter((t) => t.depends_on.every((d) => done.has(d)));
    if (!ready.length) throw new Error('dependency cycle among ' + [...left.keys()].join(', '));
    ready.sort((a, b) => {
      const x = rank(a), y = rank(b);
      return x[0] - y[0] || x[1].localeCompare(y[1]) || x[2].localeCompare(y[2], undefined, { numeric: true });
    });
    const t = ready[0];
    left.delete(t.id); done.add(t.id); out.push(t);
  }
  return out;
}
const taskId = (n) => 'TASK-' + String(n).padStart(3, '0');

// ---------- parsing the audit text ----------
const PATH_TOKEN = /^(?:\.github|\.agents|\.claude|src|tests|netlify|config|docs|public)\/[\w./@-]+\.[a-z]+$|^(?:package\.json|package-lock\.json|netlify\.toml|index\.html|README\.md|firebase\.json|\.firebaserc|\.nvmrc|LICENSE|firestore\.rules|vite\.config\.js)$/;
function pathsIn(text) {
  const found = new Set();
  for (const m of text.matchAll(/`([^`]+)`/g)) {
    const tok = m[1].replace(/:\d+(?:-\d+)?$/, '');
    if (PATH_TOKEN.test(tok)) found.add(tok);
  }
  return [...found];
}
function steps(t) {
  const i = t.fix.indexOf('Steps:');
  let body = i >= 0 ? t.fix.slice(i + 6) : t.fix;
  body = body.replace(/\sAlso allowed \(named by the acceptance criteria\):.*$/, '').trim();
  const parts = body.split(/\s*(?:^|\s)\d+\)\s+/).map((s) => s.trim()).filter(Boolean);
  return parts.length ? parts : [body];
}
function toCheck(ac) {
  const m = /^`([^`]+)`(.*)$/.exec(ac);
  if (!m) return null;
  const cmd = m[1];
  const tail = m[2].trim();
  if (tail === '' || /^exits 0\b/.test(tail)) return tail.includes('`') ? null : cmd;
  if (/^(passes|reports 0 failed)\b/.test(tail)) return cmd;
  if (/^prints nothing\b/.test(tail)) return `test -z "$(${cmd} 2>/dev/null)"`;
  const n = /^prints (\d+)\b/.exec(tail);
  if (n) return `test "$(${cmd} 2>/dev/null | tr -d ' ')" = "${n[1]}"`;
  return null;
}
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').split('-').filter(Boolean).slice(0, 5).join('-').slice(0, 40).replace(/-$/, '');
const prefix = (id) => ({ SEC: 'fix', DATA: 'fix', BUG: 'fix', ERR: 'fix', INC: 'refactor', ARCH: 'refactor', PERF: 'perf', TEST: 'test', DEP: 'chore', CI: 'chore', CFG: 'chore', OBS: 'feat', UX: 'fix', DB: 'refactor', DOC: 'docs', LEGAL: 'docs' })[id.split('-')[0]] || 'chore';

function gate(t, files) {
  const r = [];
  if (/OWNER|PROTECTED DATA|Decision needed|owner approves|supplied by the owner|owner-supplied|owner supplies/.test(t.fix)) r.push('owner input or approval');
  if (t.effort === 'L') r.push('effort L: split first');
  if (/one PR per|Split into|per PR\b/i.test(t.fix)) r.push('split into several specs first');
  if (files.length > 12) r.push('more than 12 files: split first');
  if (/Content-Security-Policy/.test(t.fix)) r.push('a CSP can break the app: verify in a browser first');
  if (/public\/assets\/images\/\*/.test(t.fix)) r.push('binary assets: owner supplies them');
  if (t.acceptance_criteria.some((a) => /npm run test:rules/.test(a))) r.push('needs the Firebase emulator');
  return r;
}

// Checks that the generic conversion would make vacuous (a one-line grep misses multi-line JSX).
const OVERRIDES = {
  'UX-002': [
    'npx vitest run tests/pages/Dashboard.test.jsx',
    'node -e "const fs=require(\'fs\');const d=\'src/components/dashboard\';const fl=[\'src/pages/Dashboard.jsx\',...(fs.existsSync(d)?fs.readdirSync(d).map(x=>d+\'/\'+x):[])];process.exit(fl.some(f=>/<(div|li|span)\\b[^>]*?onClick/s.test(fs.readFileSync(f,\'utf8\')))?1:0)"',
    'npm run lint && npm run test',
  ],
};

function build() {
  const ordered = order();
  const idOf = Object.fromEntries(ordered.map((t, i) => [t.id, taskId(i + 1)]));
  return ordered.map((t) => {
    const files = pathsIn(t.fix).filter((p) => !p.includes('*'));
    const checks = [], manual = [];
    for (const a of t.acceptance_criteria) { const c = toCheck(a); if (c) checks.push(c); else manual.push(a); }
    if (OVERRIDES[t.id]) checks.splice(0, checks.length, ...OVERRIDES[t.id]);
    if (!checks.length) checks.push('npm run lint');
    const branch = `${prefix(t.id)}/${t.id.toLowerCase()}-${slug(t.title)}`;
    return { t, num: idOf[t.id], files, checks, manual, branch, gated: gate(t, files), idOf };
  });
}

function specText(s) {
  const { t, num, files, checks, manual, branch, idOf } = s;
  const deps = t.depends_on.length ? t.depends_on.map((d) => `${idOf[d]} (${d})`).join(', ') : 'none';
  const ctx = [
    `Audit task ${t.id} (${t.severity}, ${t.type}, effort ${t.effort}): ${t.title}.`,
    `Problem: ${t.problem}`,
    `Impact: ${t.impact}`,
    `Evidence and background: \`docs/audit/AUDIT_TASKS.md\`, section [${t.id}]. Depends on: ${deps}. No failing test was committed first, so the steps create the tests inside the allowlist. Commit with the format and a scope from \`AGENTS.md\`.`,
  ];
  if (manual.length) ctx.push('', 'Reviewer checks that `check.sh` cannot run (the executor reports on them in the report, the reviewer confirms them):', ...manual.map((m) => `- ${m}`));
  if (s.gated.length) ctx.push('', `Gated: ${s.gated.join('; ')}. Do not run this spec until the owner clears the gate (see \`docs/audit/EXECUTION.md\`).`);
  return `# ${num}: [${t.id}] ${t.title}

Format rules: every path and every command is 1 bullet with 1 backticked item. Keep the section names. The check script reads only this format.

## Target repo

- \`${REPO}\`

## Branch

- Name: \`${branch}\`
- Base: \`main\`

## Context

${ctx.join('\n')}

## Files you may touch

${files.map((f) => `- \`${f}\``).join('\n')}

## Steps

${steps(t).map((x, i) => `${i + 1}. ${x}`).join('\n')}

## Tests already written

None committed in advance. Write the tests the steps name; they are inside the allowlist.

## Acceptance checks

Each command runs in the target repo. Exit 0 means pass.

${checks.map((c) => `- \`${c}\``).join('\n')}

## Stop conditions

Stop at once, set Status to blocked, and write the report if any of these happens:

- A step needs a file that is not in the allowlist.
- A check fails after 1 fix attempt.
- A step is unclear or the code does not match the spec (line numbers in the audit can have moved: find the code by its text and say so in the report).
- The step needs an owner decision, a secret, a paid service or a production system.

## Do not

- Do not redesign, refactor, rename or improve anything beyond the steps.
- Do not edit the spec or any file outside the allowlist.
- Do not push, open a pull request, or merge.
- Do not read, print or commit a \`.env\` file, a key or a token.
- Do not change the Firestore rules, the \`users/{uid}\` root fields or the focus session schema unless a step says so.

## Report

Write \`.agents/handoff/${num}.report.md\` with these fields:

- Files changed: every path, 1 per line.
- Check results: each acceptance command and its exit code, and what you saw for each reviewer check above.
- Anything unclear: doubts, guesses, steps that did not match the code. Write "none" if there are none.
`;
}

// ---------- INDEX.md ----------
function readIndex() {
  const lines = fs.readFileSync(INDEX, 'utf8').split('\n');
  const rows = lines.map((l, i) => ({ l, i })).filter(({ l }) => /^\| TASK-\d+/.test(l)).map(({ l, i }) => {
    const c = l.split('|').slice(1, -1).map((x) => x.trim());
    return { i, id: c[0], target: c[1], status: c[2], branch: c[3], pr: c[4] };
  });
  return { lines, rows };
}
const rowText = (r) => `| ${r.id} | ${r.target} | ${r.status} | ${r.branch} | ${r.pr || ''} |`;
function writeIndex({ lines, rows }) {
  for (const r of rows) lines[r.i] = rowText(r);
  fs.writeFileSync(INDEX, lines.join('\n'));
}
const specAudit = (num) => /^# TASK-\d+[a-z]*: \[([A-Z]+-\d+)\]/m.exec(fs.readFileSync(path.join(HANDOFF, num + '.md'), 'utf8'))[1];
const specFiles = (num) => {
  const txt = fs.readFileSync(path.join(HANDOFF, num + '.md'), 'utf8');
  const sec = txt.split('\n## Files you may touch\n')[1].split('\n## ')[0];
  return [...sec.matchAll(/^- `(.*)`\s*$/gm)].map((m) => m[1]);
};

function release(size) {
  const idx = readIndex();
  const status = Object.fromEntries(idx.rows.map((r) => [r.id, r.status]));
  const numOf = {};
  for (const r of idx.rows) numOf[specAudit(r.id)] = r.id;
  const candidates = idx.rows.filter((r) => r.status === 'blocked' && !/gated:/.test(r.target) && fs.existsSync(path.join(HANDOFF, r.id + '.md')))
    .filter((r) => byAudit[specAudit(r.id)].depends_on.every((d) => status[numOf[d]] === 'merged'));
  const taken = new Set();
  for (const r of idx.rows.filter((x) => x.status === 'spec ready')) specFiles(r.id).forEach((f) => taken.add(f));
  const picked = [];
  for (const r of candidates) {
    if (picked.length >= size) break;
    const files = specFiles(r.id);
    if (files.some((f) => taken.has(f))) continue;
    files.forEach((f) => taken.add(f));
    picked.push(r);
  }
  for (const r of picked) {
    try { git('rev-parse', '--verify', '--quiet', `refs/heads/${r.branch}`); } catch { git('branch', r.branch, 'main'); }
    r.status = 'spec ready';
  }
  writeIndex(idx);
  console.log(picked.length ? `released: ${picked.map((r) => `${r.id} (${specAudit(r.id)})`).join(', ')}` : 'nothing to release (no ungated task has all its dependencies merged)');
}

function generate(force, skipRelease) {
  const built = build();
  if (fs.existsSync(INDEX) && !force) throw new Error('INDEX.md exists; pass --force to rebuild it');
  const rows = [];
  const mapping = [];
  for (const s of built) {
    if (!s.files.length) { mapping.push({ s, note: 'no files: owner action, no spec' }); continue; }
    fs.writeFileSync(path.join(HANDOFF, s.num + '.md'), specText(s));
    const gated = s.gated.length ? ` · gated: ${s.gated.join(', ')}` : '';
    const deps = s.t.depends_on.length ? ` · after ${s.t.depends_on.map((d) => s.idOf[d]).join(', ')}` : '';
    rows.push(`| ${s.num} | BitHab · ${s.t.id}${deps}${gated} | blocked | ${s.branch} | |`);
    mapping.push({ s, note: s.gated.length ? 'gated: ' + s.gated.join('; ') : 'auto' });
  }
  fs.writeFileSync(INDEX, ['| Task | Target | Status | Branch | PR |', '|---|---|---|---|---|', ...rows, ''].join('\n'));
  const ownerOnly = mapping.filter((m) => m.note.startsWith('no files')).map((m) => `- ${m.s.t.id}: ${m.s.t.title}`).join('\n');
  const table = ['| Spec | Audit task | Sev | Effort | Files | Manual checks | Release |', '|---|---|---|---|---|---|---|',
    ...mapping.filter((m) => !m.note.startsWith('no files')).map((m) => `| ${m.s.num} | ${m.s.t.id} | ${m.s.t.severity} | ${m.s.t.effort} | ${m.s.files.length} | ${m.s.manual.length} | ${m.note} |`)].join('\n');
  fs.writeFileSync(path.join(__dirname, 'EXECUTION.md'), `# Running the audit tasks with \`/execute\`

Each task in \`tasks.json\` has a handoff spec \`.agents/handoff/TASK-NNN.md\` and a row in \`.agents/handoff/INDEX.md\`. Specs, reports and INDEX are git-ignored by the handoff kit, so they exist only on the machine that ran \`node docs/audit/make-specs.cjs generate\`. Run that command on another machine to get the same specs (numbering is deterministic).

## How it works

1. \`/execute\` runs every row whose Status is \`spec ready\`, in table order, after \`queue-check.sh\` confirms that the branches exist, the base is the same and no two specs share a file.
2. After the executor sets a task to \`in review\`, run \`/review-handoff\`. It reviews, opens the pull request and merges with a merge commit, and sets the Status to \`merged\`.
3. Run \`node docs/audit/make-specs.cjs release\`. It finds the tasks whose dependencies are all \`merged\`, picks a batch whose files do not overlap, cuts their branches from the current \`main\` and sets them to \`spec ready\`. Then run \`/execute\` again.
4. Rows with \`gated:\` in the Target column are never released automatically. Clear the gate (see below), remove the \`gated: ...\` text from the Target column, and run \`release\`.

All other rows start as \`blocked\`. Here that means "waiting for a dependency or a gate", not that an executor failed.

## Gates

- **Owner input or approval:** the spec needs facts only the owner has (legal details, license, key restrictions, product decisions) or touches protected data (document structure, notes and logs storage).
- **Split first:** the audit says the work is bigger than one spec (effort L, more than 12 files, or one pull request per file). Cut it into specs of about 5 files or 8 steps with \`/handoff\`, then add rows for them.
- **Needs the Firebase emulator:** the check cannot run without \`firebase-tools\` and Java.

## Differences from a spec written by \`/handoff\`

- No failing test is committed first. The steps create the tests, and they are inside the allowlist. The reviewer must read them.
- Acceptance criteria that \`check.sh\` cannot express as an exit code (visual checks, owner confirmations, "shows at least") are listed in the spec's Context as reviewer checks.
- File allowlists come from the audit text. If a step needs another file, the executor stops and the spec needs a fix spec.

The numbering has a gap where an owner action sits (its number is skipped on purpose, so numbers stay stable).

## Also gated

- **A CSP can break the app:** verify the headers in a browser before running the spec.
- **Binary assets:** the owner supplies the files.

## Not a spec

${ownerOnly || '- none'}

## Index

${table}
`);
  console.log(`wrote ${rows.length} specs and INDEX.md`);
  if (!skipRelease) release(6);
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'generate') generate(rest.includes('--force'), rest.includes('--no-release'));
else if (cmd === 'release') release(rest.includes('--size') ? Number(rest[rest.indexOf('--size') + 1]) : 6);
else { console.error('usage: node docs/audit/make-specs.cjs generate [--force] [--no-release] | release [--size N]'); process.exit(2); }
