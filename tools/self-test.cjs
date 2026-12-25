#!/usr/bin/env node
/**
 * tools/self-test.cjs — end-to-end verification suite for Multi-Agent Card Studio.
 *
 * Checks:
 *   1. Zero-leak audit (no private project names, usernames, or game artifacts).
 *   2. Strict LF line endings on shell scripts and Git hooks.
 *   3. Template repository board/tidy/lane/ledger/stamp/query checks.
 *   4. Simulated first-run bootstrap & multi-agent lifecycle in os.tmpdir().
 *   5. Non-destructive install-into.cjs check in os.tmpdir().
 *
 * Plain Node, zero external packages. Cleans up all temporary directories.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

const LEAK_PATTERNS = [
  ['WW3', '-Strategy'].join(''),
  ['Operation', ' Dawn'].join(''),
  ['juancard', '77'].join(''),
  ['Eleven', 'Labs'].join(''),
  ['.dawn', 'save'].join(''),
  ['.ww3', '-computer'].join(''),
];

const LF_FILES = [
  '.githooks/pre-commit',
  'tools/session-start.sh',
  'tools/sign-commits.sh',
  '.gitattributes',
  'GET-LATEST.command',
];

function findSh() {
  if (process.platform === 'win32') {
    const gitSh = 'C:\\Program Files\\Git\\bin\\sh.exe';
    if (fs.existsSync(gitSh)) return gitSh;
  }
  return 'sh';
}

function walkFiles(dir, skipDirs) {
  const out = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkFiles(full, skipDirs));
    else out.push(full);
  }
  return out;
}

function copyRepo(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules' || ent.name === 'scratch') continue;
    const s = path.join(src, ent.name);
    const d = path.join(dst, ent.name);
    if (ent.isDirectory()) copyRepo(s, d);
    else fs.copyFileSync(s, d);
  }
}

function runNode(cwd, scriptRel, args) {
  return spawnSync(process.execPath, [path.join(cwd, scriptRel), ...(args || [])], {
    cwd,
    encoding: 'utf8',
  });
}

function runGit(cwd, args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] });
}

function testZeroLeaks() {
  const files = walkFiles(ROOT, new Set(['.git', 'node_modules', 'scratch']));
  const hits = [];
  for (const f of files) {
    const rel = path.relative(ROOT, f).replace(/\\/g, '/');
    const content = fs.readFileSync(f, 'utf8');
    for (const pat of LEAK_PATTERNS) {
      if (content.toLowerCase().includes(pat.toLowerCase())) {
        hits.push(`${rel} contains forbidden token "${pat}"`);
      }
    }
  }
  assert.strictEqual(hits.length, 0, 'Leak audit failed:\n' + hits.join('\n'));
  console.log(`PASS 1/5 zero-leak audit (${files.length} files scanned)`);
}

function testLfLineEndings() {
  for (const rel of LF_FILES) {
    const full = path.join(ROOT, rel);
    assert.ok(fs.existsSync(full), `Missing expected file: ${rel}`);
    const raw = fs.readFileSync(full);
    assert.ok(!raw.includes(0x0d), `${rel} contains CR (\\r) byte — must be LF only`);
  }
  console.log(`PASS 2/5 LF line-ending audit (${LF_FILES.length} files)`);
}

function testTemplateChecks() {
  for (const [script, args] of [
    ['tools/board-check.cjs', []],
    ['tools/tidy-check.cjs', []],
    ['tools/progress-map.cjs', ['--check']],
    ['tools/stamp-card.cjs', ['--self-test']],
    ['tools/next-card.cjs', ['--check']],
    ['tools/query.cjs', ['status']],
  ]) {
    const r = runNode(ROOT, script, args);
    assert.strictEqual(r.status, 0, `${script} ${args.join(' ')} failed:\n${r.stdout}\n${r.stderr}`);
  }
  console.log('PASS 3/5 template repository checks (6/6)');
}

function testBootstrapAndHooks() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mas-bootstrap-'));
  try {
    copyRepo(ROOT, tmp);
    runGit(tmp, ['init', '-b', 'main']);
    runGit(tmp, ['config', 'user.name', 'Test User']);
    runGit(tmp, ['config', 'user.email', 'test@example.com']);
    runGit(tmp, ['add', '--', '.']);
    runGit(tmp, ['commit', '-m', 'Initial copy']);
    runGit(tmp, ['remote', 'add', 'origin', 'https://github.com/example/multi-agent-studio.git']);

    const sh = findSh();
    const start1 = spawnSync(sh, ['tools/session-start.sh'], { cwd: tmp, encoding: 'utf8' });
    assert.strictEqual(start1.status, 0, `session-start failed:\n${start1.stdout}\n${start1.stderr}`);
    assert.ok(start1.stdout.includes('STUDIO NOT INITIALIZED YET'), 'should warn uninitialized');
    assert.ok(start1.stdout.includes('starter template'), 'should detect upstream template remote');

    // Simulate BOOTSTRAP.md initialization
    const cfgPath = path.join(tmp, 'studio.json');
    const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
    cfg.initialized = true;
    cfg.project.name = 'Orbital Sim';
    cfg.project.slug = 'orbital-sim';
    cfg.project.summary = 'Test astrophysics simulation';
    fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');

    const ids = [];
    for (const title of ['Derive equations', 'Build integrator', 'Plot orbits', 'Verify conservation']) {
      const claim = runNode(tmp, 'tools/next-card.cjs', ['--claim', title, '--by', 'Antigravity']);
      assert.strictEqual(claim.status, 0, `next-card failed: ${claim.stderr}`);
      const m = claim.stdout.match(/#\d+/);
      assert.ok(m, `Expected card id in output: ${claim.stdout}`);
      ids.push(m[0]);
    }
    assert.deepStrictEqual(ids, ['#001', '#002', '#003', '#004'], `Unexpected ids: ${ids.join(', ')}`);

    fs.writeFileSync(path.join(tmp, 'MAIN-BOARD.md'), [
      '# Main Board — Active Work',
      '',
      '## 🎯 Up Next (Top Priorities)',
      '',
      '- [ ] **[Antigravity] #001 Derive equations** — Verify units and boundary conditions · ⚙️ Carbon Orchestrator (backup: Neon Orchestrator)',
      '- [ ] **[Antigravity] #002 Build integrator** — Implement RK4 time-stepper · ⚙️ Carbon Orchestrator (backup: Neon Orchestrator)',
      '',
      '## 🚧 In Progress',
      '',
      '## 🐛 Bugs',
      '',
      '## ✅ Recently Completed',
      '',
      '%% kanban:settings',
      '```json',
      '{"kanban-plugin":"board"}',
      '```',
      '%%',
      '',
    ].join('\n'), 'utf8');

    fs.writeFileSync(path.join(tmp, 'BACKLOG.md'), [
      '# Backlog — Queued Cards',
      '',
      '## 🛠️ Antigravity',
      '',
      '- [ ] **[Antigravity] #003 Plot orbits** — Render trajectory charts · 🏷️ needs model: Antigravity',
      '- [ ] **[Antigravity] #004 Verify conservation** — Assert energy drift below threshold · 🏷️ needs model: Antigravity',
      '',
      '## 📖 Legend',
      '',
      '%% kanban:settings',
      '```json',
      '{"kanban-plugin":"board"}',
      '```',
      '%%',
      '',
    ].join('\n'), 'utf8');

    const st3 = runNode(tmp, 'tools/stamp-card.cjs', ['3', 'Neon Orchestrator (backup: Carbon Orchestrator)']);
    assert.strictEqual(st3.status, 0, `stamp #003 failed: ${st3.stderr}`);
    const st4 = runNode(tmp, 'tools/stamp-card.cjs', ['4', 'Carbon Orchestrator (backup: Neon Orchestrator)']);
    assert.strictEqual(st4.status, 0, `stamp #004 failed: ${st4.stderr}`);

    fs.writeFileSync(path.join(tmp, 'PROGRESS-MAP.md'), [
      '# Progress Map',
      '',
      '## The lanes',
      '',
      '### 🏗️ Core Solver',
      '- **One at a time:** yes',
      '- **Order:** #001 → #002',
      '',
      '### 🔍 Plots & Verification',
      '- **One at a time:** no',
      '- **Cards:** #003, #004',
      '',
    ].join('\n'), 'utf8');

    // Enable Codex and ensure BACKLOG.md gains Codex section and Astra stamp works
    const en = runNode(tmp, 'tools/manage-agents.cjs', ['--enable', 'Codex']);
    assert.strictEqual(en.status, 0, `enable Codex failed: ${en.stderr}`);
    const blAfterEnable = fs.readFileSync(path.join(tmp, 'BACKLOG.md'), 'utf8');
    assert.ok(blAfterEnable.includes('## 🤖 Codex'), 'BACKLOG.md should gain Codex heading');
    const stCodex = runNode(tmp, 'tools/stamp-card.cjs', ['4', 'Astra (backup: Sol)', '--tag', 'Codex', '--restamp']);
    assert.strictEqual(stCodex.status, 0, `Codex restamp failed: ${stCodex.stderr}`);

    for (const [script, args] of [
      ['tools/board-check.cjs', []],
      ['tools/tidy-check.cjs', []],
      ['tools/progress-map.cjs', ['--check']],
      ['tools/query.cjs', ['card', '1']],
    ]) {
      const r = runNode(tmp, script, args);
      assert.strictEqual(r.status, 0, `post-bootstrap ${script} failed:\n${r.stdout}\n${r.stderr}`);
    }

    // Verify pre-commit hook refuses untagged card on BACKLOG.md
    const validBacklog = fs.readFileSync(path.join(tmp, 'BACKLOG.md'), 'utf8');
    const brokenBacklog = validBacklog.replace(
      '## 🛠️ Antigravity\n',
      '## 🛠️ Antigravity\n\n- [ ] #099 Broken untagged card\n'
    );
    fs.writeFileSync(path.join(tmp, 'BACKLOG.md'), brokenBacklog, 'utf8');
    runGit(tmp, ['add', '--', 'BACKLOG.md']);
    const badCommit = spawnSync('git', ['commit', '-m', 'Should fail', '--', 'BACKLOG.md'], { cwd: tmp, encoding: 'utf8' });
    assert.notStrictEqual(badCommit.status, 0, 'pre-commit hook MUST refuse untagged card');
    runGit(tmp, ['restore', '--staged', '--', 'BACKLOG.md']);
    fs.writeFileSync(path.join(tmp, 'BACKLOG.md'), validBacklog, 'utf8');

    // Now valid commit must pass
    const commitFiles = ['studio.json', 'MAIN-BOARD.md', 'BACKLOG.md', 'PROGRESS-MAP.md', 'tools/card-ledger.json'];
    runGit(tmp, ['add', '--', ...commitFiles]);
    const okCommit = spawnSync('git', ['commit', '-m', 'Initialize orbital-sim studio', '--', ...commitFiles], { cwd: tmp, encoding: 'utf8' });
    assert.strictEqual(okCommit.status, 0, `valid commit failed:\n${okCommit.stdout}\n${okCommit.stderr}`);

    console.log('PASS 4/5 bootstrap lifecycle, agent enable & pre-commit hook test');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function testInstallInto() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mas-install-'));
  try {
    fs.writeFileSync(path.join(tmp, 'README.md'), '# Existing User Project\n', 'utf8');
    fs.mkdirSync(path.join(tmp, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tmp, 'src', 'app.py'), 'print("hello")\n', 'utf8');
    runGit(tmp, ['init', '-b', 'main']);

    const r = runNode(ROOT, 'tools/install-into.cjs', [tmp]);
    assert.strictEqual(r.status, 0, `install-into failed:\n${r.stdout}\n${r.stderr}`);

    assert.strictEqual(fs.readFileSync(path.join(tmp, 'README.md'), 'utf8'), '# Existing User Project\n', 'must preserve existing README.md');
    assert.strictEqual(fs.readFileSync(path.join(tmp, 'src', 'app.py'), 'utf8'), 'print("hello")\n', 'must preserve existing source files');
    assert.ok(fs.existsSync(path.join(tmp, 'STUDIO-README.md')), 'should write STUDIO-README.md');
    assert.strictEqual(runGit(tmp, ['config', '--get', 'core.hooksPath']).trim(), '.githooks', 'should enable hooksPath');

    const bc = runNode(tmp, 'tools/board-check.cjs', []);
    assert.strictEqual(bc.status, 0, `installed board-check failed:\n${bc.stdout}\n${bc.stderr}`);
    console.log('PASS 5/5 non-destructive install-into.cjs test');
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function main() {
  testZeroLeaks();
  testLfLineEndings();
  testTemplateChecks();
  testBootstrapAndHooks();
  testInstallInto();
  console.log('\nALL SELF-TESTS PASSED');
}

main();
