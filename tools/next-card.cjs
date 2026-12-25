#!/usr/bin/env node
/**
 * tools/next-card.cjs — atomic card number allocator (#001, #002, ...).
 *
 * Usage:
 *   node tools/next-card.cjs                         Read-only: prints next available #NNN
 *   node tools/next-card.cjs --claim "Title" --by "Agent" [--local]
 *                                                    Reserves next #NNN in tools/card-ledger.json
 *                                                    (commits & pushes ledger to origin/main when
 *                                                    a writable non-template origin remote exists;
 *                                                    otherwise updates the ledger locally)
 *   node tools/next-card.cjs --check                 Checks for duplicate card numbers
 *   node tools/next-card.cjs --dir <folder>          Target folder (defaults to repo root)
 *
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { loadConfig, isUpstreamTemplateRemote } = require('./studio-config.cjs');

const LEDGER_REL = 'tools/card-ledger.json';
const SCAN_FILES = ['MAIN-BOARD.md', 'BACKLOG.md', 'RECURRING.md', 'LATER.md', 'docs/MODEL-LOG.md'];
const CARD_RE = /(?<![\w&])#(\d{3,4})(?!\w)/g;
const MAX_RETRIES = 3;

const pad = (n) => String(n).padStart(3, '0');

function parseArgs(argv) {
  const opts = { claim: null, by: '', local: false, check: false, dir: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--claim') opts.claim = argv[++i] || '';
    else if (a === '--by') opts.by = argv[++i] || '';
    else if (a === '--local') opts.local = true;
    else if (a === '--check') opts.check = true;
    else if (a === '--dir') opts.dir = argv[++i] || null;
    else if (a === '--help' || a === '-h') opts.help = true;
  }
  return opts;
}

function git(cwd, args, extraEnv) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['pipe', 'pipe', 'pipe'],
    env: extraEnv ? Object.assign({}, process.env, extraEnv) : process.env,
  });
}

function tryGit(cwd, args, extraEnv) {
  try { return git(cwd, args, extraEnv); } catch (_) { return null; }
}

function maxInText(text) {
  let max = 0;
  for (const m of String(text || '').matchAll(CARD_RE)) {
    const v = parseInt(m[1], 10);
    if (Number.isFinite(v) && v > max) max = v;
  }
  return max;
}

function localMax(repoRoot) {
  let max = 0;
  for (const rel of SCAN_FILES) {
    const p = path.join(repoRoot, rel);
    if (fs.existsSync(p)) {
      max = Math.max(max, maxInText(fs.readFileSync(p, 'utf8')));
    }
  }
  const ledger = readLedgerFile(repoRoot);
  if (ledger && Number.isFinite(ledger.last)) max = Math.max(max, ledger.last);
  return max;
}

function readLedgerFile(repoRoot) {
  const p = path.join(repoRoot, LEDGER_REL);
  if (!fs.existsSync(p)) return { last: 0, claims: [] };
  try {
    const parsed = JSON.parse(fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
    return {
      last: Number.isFinite(parsed.last) ? parsed.last : 0,
      claims: Array.isArray(parsed.claims) ? parsed.claims : [],
    };
  } catch (_) {
    return { last: 0, claims: [] };
  }
}

function writeLedgerFile(repoRoot, ledger) {
  const p = path.join(repoRoot, LEDGER_REL);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(ledger, null, 2) + '\n', 'utf8');
}

function hasWritableRemote(repoRoot, cfg) {
  const remoteUrl = (tryGit(repoRoot, ['config', '--get', 'remote.origin.url']) || '').trim();
  if (!remoteUrl) return { writable: false, reason: 'no origin remote configured' };
  if (isUpstreamTemplateRemote(cfg, remoteUrl)) {
    return { writable: false, reason: 'origin points to the starter template repo' };
  }
  return { writable: true, url: remoteUrl };
}

function findLedgerDuplicates(ledger) {
  const seen = new Map();
  const dups = [];
  for (const entry of ledger.claims || []) {
    const n = entry && entry.number;
    if (!Number.isFinite(n)) continue;
    if (seen.has(n)) dups.push(n);
    else seen.set(n, entry);
  }
  return dups;
}

function runCheck(repoRoot) {
  let exitCode = 0;
  const ledger = readLedgerFile(repoRoot);
  const ledgerDups = findLedgerDuplicates(ledger);
  if (ledgerDups.length) {
    console.log('Duplicate numbers in tools/card-ledger.json: ' + ledgerDups.map((n) => '#' + pad(n)).join(', '));
    exitCode = 1;
  }
  const boardCheck = path.join(__dirname, 'board-check.cjs');
  if (fs.existsSync(boardCheck)) {
    const r = spawnSync(process.execPath, [boardCheck, repoRoot], { encoding: 'utf8' });
    const dupLines = (r.stdout + '\n' + r.stderr)
      .split(/\r?\n/)
      .filter((l) => /Duplicate card number/i.test(l));
    if (dupLines.length) {
      for (const l of dupLines) console.log(l);
      exitCode = 1;
    }
  }
  if (exitCode === 0) {
    console.log('card-ledger: no duplicate card numbers found.');
  }
  return exitCode;
}

function claimRemote(repoRoot, remote, title, by) {
  const remoteName = process.env.NEXT_CARD_REMOTE || 'origin';
  const branch = process.env.NEXT_CARD_BRANCH || 'main';
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const fetched = tryGit(repoRoot, ['fetch', '--quiet', remoteName, branch]);
    if (fetched === null) {
      return { ok: false, reason: 'could not fetch from ' + remoteName };
    }
    const baseRef = tryGit(repoRoot, ['rev-parse', '--verify', `refs/remotes/${remoteName}/${branch}`]);
    if (!baseRef) {
      return { ok: false, reason: `remote branch ${remoteName}/${branch} does not exist yet` };
    }
    const remoteJson = tryGit(repoRoot, ['show', `${remoteName}/${branch}:${LEDGER_REL}`]);
    let ledger = { last: 0, claims: [] };
    if (remoteJson) {
      try {
        const parsed = JSON.parse(remoteJson);
        ledger = {
          last: Number.isFinite(parsed.last) ? parsed.last : 0,
          claims: Array.isArray(parsed.claims) ? parsed.claims : [],
        };
      } catch (_) {}
    }
    const nextNum = Math.max(ledger.last, localMax(repoRoot)) + 1;
    const entry = {
      number: nextNum,
      title: String(title || '').trim() || 'Untitled card',
      by: String(by || 'unknown').trim(),
      at: new Date().toISOString(),
    };
    ledger.last = nextNum;
    ledger.claims.push(entry);
    const body = JSON.stringify(ledger, null, 2) + '\n';

    const tmpIndex = path.join(os.tmpdir(), `mas-ledger-${process.pid}-${attempt}.idx`);
    try {
      const env = { GIT_INDEX_FILE: tmpIndex };
      git(repoRoot, ['read-tree', `${remoteName}/${branch}`], env);
      const blob = execFileSync('git', ['hash-object', '-w', '--stdin'], {
        cwd: repoRoot,
        input: body,
        encoding: 'utf8',
      }).trim();
      git(repoRoot, ['update-index', '--add', '--cacheinfo', `100644,${blob},${LEDGER_REL}`], env);
      const tree = git(repoRoot, ['write-tree'], env).trim();
      const parent = baseRef.trim();
      const commit = git(repoRoot, ['commit-tree', tree, '-p', parent, '-m', `Reserve card #${pad(nextNum)}: ${entry.title}`], env).trim();
      const pushRes = spawnSync('git', ['push', remoteName, `${commit}:refs/heads/${branch}`], {
        cwd: repoRoot,
        encoding: 'utf8',
      });
      if (pushRes.status === 0) {
        writeLedgerFile(repoRoot, ledger);
        return { ok: true, number: nextNum, mode: 'remote' };
      }
      if (attempt === MAX_RETRIES) {
        return { ok: false, reason: (pushRes.stderr || pushRes.stdout || 'push rejected').trim() };
      }
    } finally {
      try { if (fs.existsSync(tmpIndex)) fs.unlinkSync(tmpIndex); } catch (_) {}
    }
  }
  return { ok: false, reason: 'max retries exceeded' };
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node tools/next-card.cjs [--claim "Title" --by "Agent" [--local] | --check] [--dir <folder>]');
    return 0;
  }
  const repoRoot = opts.dir ? path.resolve(opts.dir) : path.resolve(__dirname, '..');
  if (opts.check) return runCheck(repoRoot);

  const cfg = loadConfig(repoRoot);
  if (opts.claim === null) {
    const next = localMax(repoRoot) + 1;
    console.log('#' + pad(next));
    return 0;
  }

  const by = opts.by || (cfg.workflow && cfg.workflow.leadAgent) || 'User';
  if (!opts.local) {
    const remote = hasWritableRemote(repoRoot, cfg);
    if (remote.writable) {
      const res = claimRemote(repoRoot, remote, opts.claim, by);
      if (res.ok) {
        console.log(`#${pad(res.number)} (claimed remotely in ${LEDGER_REL})`);
        return 0;
      }
      console.error(`Note: remote claim unavailable (${res.reason}); falling back to local ledger.`);
    }
  }

  const ledger = readLedgerFile(repoRoot);
  const nextNum = Math.max(ledger.last, localMax(repoRoot)) + 1;
  ledger.last = nextNum;
  ledger.claims.push({
    number: nextNum,
    title: String(opts.claim || '').trim() || 'Untitled card',
    by: String(by).trim(),
    at: new Date().toISOString(),
  });
  writeLedgerFile(repoRoot, ledger);
  console.log(`#${pad(nextNum)} (claimed locally in ${LEDGER_REL})`);
  return 0;
}

if (require.main === module) {
  process.exitCode = main();
}

module.exports = { localMax, readLedgerFile, pad };
