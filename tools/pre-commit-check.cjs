#!/usr/bin/env node
/**
 * tools/pre-commit-check.cjs — invoked by .githooks/pre-commit.
 * Enforces:
 *   1. Rule-file ownership lock (active when initialized & multi-folder or explicit non-lead agent).
 *   2. Frozen NOTES.md protection (when notes/frozen-volume.txt exists).
 *   3. Staged board tidy check (tools/tidy-check.cjs --staged).
 *
 * Skips rule-file lock when studio.json is uninitialized or staged in this commit
 * (so BOOTSTRAP.md and manage-agents.cjs setup commits always succeed cleanly).
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { loadConfig, detectCallerAgent } = require('./studio-config.cjs');

function git(cwd, args) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
  });
}

function tryGit(cwd, args) {
  try { return git(cwd, args); } catch (_) { return null; }
}

function matchesOwnedPath(filePath, owned) {
  const f = filePath.replace(/\\/g, '/');
  const o = owned.replace(/\\/g, '/');
  if (o.endsWith('/')) return f.startsWith(o);
  return f === o;
}

function isHeadUninitialized(topDir) {
  const headJson = tryGit(topDir, ['show', 'HEAD:studio.json']);
  if (!headJson) return true;
  try {
    return !JSON.parse(headJson.replace(/^\uFEFF/, '')).initialized;
  } catch (_) {
    return true;
  }
}

function main() {
  const topDir = (tryGit(process.cwd(), ['rev-parse', '--show-toplevel']) || '').trim();
  if (!topDir) return 0;

  const stagedOut = (tryGit(topDir, ['diff', '--cached', '--name-only']) || '').trim();
  if (!stagedOut) return 0;
  const staged = stagedOut.split(/\r?\n/).filter(Boolean);

  // Run optional commit signing helper silently
  const signScript = path.join(topDir, 'tools', 'sign-commits.sh');
  if (fs.existsSync(signScript)) {
    spawnSync('sh', [signScript], { cwd: topDir, stdio: 'ignore' });
  }

  const cfg = loadConfig(topDir);
  const caller = detectCallerAgent(cfg, topDir, process.env);
  const skipRuleLock = !cfg.initialized || isHeadUninitialized(topDir) || staged.includes('studio.json');

  // 1. Rule-file lock
  if (!skipRuleLock && (cfg.workflow.mode === 'multi-folder' || (caller.explicit && caller.agent !== cfg.workflow.leadAgent))) {
    const refused = [];
    for (const f of staged) {
      if (f === 'TEAM.md' && caller.agent !== cfg.workflow.leadAgent) {
        refused.push(`  TEAM.md -> shared studio rules belong to lead agent [${cfg.workflow.leadAgent}].`);
      }
      for (const [agentName, info] of Object.entries(cfg.agents || {})) {
        if (!info || agentName === caller.agent) continue;
        for (const owned of info.ownedPaths || []) {
          if (matchesOwnedPath(f, owned)) {
            refused.push(`  ${f} -> belongs to [${agentName}].`);
          }
        }
      }
    }
    if (refused.length) {
      console.error([
        '',
        `COMMIT REFUSED — rule-file lock (caller: [${caller.agent}] via ${caller.source}).`,
        ...refused,
        '',
        'What to do instead:',
        '  1. git restore --staged -- <file>',
        '  2. git restore -- <file>',
        '  3. File a card on BACKLOG.md tagged to the owning agent.',
        '',
        'Only if the user explicitly approved overriding in chat:',
        '  git commit --no-verify',
        '',
      ].join('\n'));
      return 1;
    }
  }

  // 2. Frozen NOTES.md protection
  const frozenFile = path.join(topDir, 'notes', 'frozen-volume.txt');
  if (staged.includes('NOTES.md') && fs.existsSync(frozenFile)) {
    const expected = fs.readFileSync(frozenFile, 'utf8').split(/\r?\n/)[0].trim();
    const actual = (tryGit(topDir, ['rev-parse', ':NOTES.md']) || '').trim();
    if (expected && actual && actual !== expected) {
      console.error([
        '',
        'COMMIT REFUSED — NOTES.md is frozen.',
        'Write new entries as individual files under notes/<YYYY-MM>/<date>-<card>-<slug>.md',
        '(see notes/README.md).',
        '',
      ].join('\n'));
      return 1;
    }
  }

  // 3. Staged board tidy check
  const watched = new Set(['MAIN-BOARD.md', 'BACKLOG.md', 'LATER.md', 'RECURRING.md', 'CLAUDE.md']);
  const tidyTargets = staged.filter((f) => watched.has(f));
  const tidyScript = path.join(topDir, 'tools', 'tidy-check.cjs');
  if (tidyTargets.length && fs.existsSync(tidyScript)) {
    const res = spawnSync(process.execPath, [tidyScript, '--staged', ...tidyTargets], {
      cwd: topDir,
      encoding: 'utf8',
    });
    if (res.status !== 0) {
      console.error('\nCOMMIT REFUSED — board tidy check failed on staged file(s):');
      if (res.stdout) console.error(res.stdout.trimEnd());
      if (res.stderr) console.error(res.stderr.trimEnd());
      console.error('\nFix the items above and commit again (see TEAM.md).\n');
      return 1;
    }
  }

  return 0;
}

process.exit(main());
