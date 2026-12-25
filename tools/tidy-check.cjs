#!/usr/bin/env node
/**
 * tools/tidy-check.cjs — checks boards for leftovers, footer leaks, invalid tags,
 * duplicate card IDs, Recently Completed overflow, and CLAUDE.md 30 KB limit.
 *
 * Usage: node tools/tidy-check.cjs [--staged] [file..]
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadConfig, getValidTags } = require('./studio-config.cjs');

function findRoot() {
  try {
    return execFileSync('git', ['rev-parse', '--show-toplevel'], {
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch (_) {
    return path.resolve(__dirname, '..');
  }
}

const ROOT = findRoot();
const cfg = loadConfig(ROOT);
const VALID_TAGS = getValidTags(cfg);
const RC_LIMIT = (cfg.workflow && cfg.workflow.recentlyCompletedLimit) || 10;

function show(rel, staged) {
  if (staged) {
    try {
      return execFileSync('git', ['show', ':' + rel], {
        cwd: ROOT,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        stdio: ['pipe', 'pipe', 'pipe'],
      }).replace(/\r/g, '');
    } catch (_) {
      return '';
    }
  }
  const p = path.join(ROOT, rel);
  if (!fs.existsSync(p)) return '';
  return fs.readFileSync(p, 'utf8').replace(/\r/g, '');
}

function headSize(rel) {
  try {
    const s = execFileSync('git', ['show', 'HEAD:' + rel], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
      stdio: ['pipe', 'pipe', 'pipe'],
    }).replace(/\r/g, '');
    return Buffer.byteLength(s, 'utf8');
  } catch (_) {
    return 0;
  }
}

function checkSize(rel, limit, staged) {
  const txt = show(rel, staged);
  if (!txt) return [];
  const now = Buffer.byteLength(txt, 'utf8');
  if (now <= limit) return [];
  if (staged) {
    const was = headSize(rel);
    if (was > 0 && now < was) return [];
  }
  return [`    ${rel} is ${now} bytes — limit is ${limit}; move finished prose to notes/ or docs/`];
}

function main() {
  const argv = process.argv.slice(2);
  let staged = false;
  if (argv[0] === '--staged') { staged = true; argv.shift(); }
  const files = argv.length ? argv : ['MAIN-BOARD.md', 'BACKLOG.md', 'LATER.md', 'CLAUDE.md'];
  const boards = ['MAIN-BOARD.md', 'BACKLOG.md', 'LATER.md'];

  const numMap = new Map();
  const addNum = (num, entry) => {
    if (!numMap.has(num)) numMap.set(num, []);
    numMap.get(num).push(entry);
  };

  for (const b of boards) {
    const txt = show(b, staged);
    let col = '';
    for (const line of txt.split('\n')) {
      if (/^## /.test(line)) { col = line.slice(3).trim(); continue; }
      if (!/^[ \t]*- \[[ xX]\]/.test(line)) continue;
      const m = line.match(/#[0-9]+/);
      if (m) addNum(m[0], { file: b, col, checked: /^[ \t]*- \[[xX]\]/.test(line) });
    }
  }

  // Include active RECURRING.md rows (allowing 1 pair with MAIN-BOARD In Progress)
  const recTxt = show('RECURRING.md', staged);
  if (recTxt) {
    let inActive = false;
    for (const line of recTxt.split('\n')) {
      const t = line.trim();
      if (/^##\s+/.test(t)) {
        inActive = /Active/i.test(t) && !/Future|Inactive/i.test(t);
        continue;
      }
      if (!inActive || !t.startsWith('|')) continue;
      const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      if (cells.length < 5 || /^[-:\s]+$/.test(cells[0]) || /^Series$/i.test(cells[0].replace(/\*\*/g, '').trim())) continue;
      const m = cells[4].match(/#[0-9]+/);
      if (m) addNum(m[0], { file: 'RECURRING.md', col: 'Active', checked: false });
    }
  }

  const dups = [];
  for (const [num, arr] of numMap) {
    if (arr.length <= 1) continue;
    if (arr.length === 2) {
      const rec = arr.find((e) => e.file === 'RECURRING.md');
      const main = arr.find((e) => e.file === 'MAIN-BOARD.md' && !e.checked && /^(?:🚧\s+)?In Progress$/u.test(e.col));
      if (rec && main) continue;
    }
    dups.push({ num, files: arr.map((e) => e.file) });
  }

  const out = [];
  for (const f of files) {
    if (boards.includes(f)) {
      const txt = show(f, staged);
      let footer = false;
      let done = false;
      let skip = false;
      let rcCount = 0;

      for (const line of txt.split('\n')) {
        if (/^%% kanban:settings/.test(line)) { footer = true; continue; }
        if (/^- \[/.test(line) && footer) {
          out.push(`    card below board footer (${f}): ${line.slice(6, 76)}`);
          continue;
        }
        if (/^## /.test(line)) {
          done = /Recently Completed/i.test(line);
          skip = /Recently Completed|Legend|How this board works/i.test(line);
          continue;
        }
        if (/^- \[[xX]\]/.test(line) && !done) {
          out.push(`    ticked outside Recently Completed (${f}): ${line.slice(6, 76)}`);
        }
        if (/^- \[ \]/.test(line) && !skip) {
          const rest = line.slice(6);
          const tagMatch = rest.match(/^(?:\*\*)?\[([^\]]+)\]/);
          if (!tagMatch || !VALID_TAGS.has(tagMatch[1].trim())) {
            out.push(`    card missing valid agent tag (${f}): ${rest.slice(0, 70)}`);
          }
        }
        if (/^- \[/.test(line) && done) rcCount++;
      }

      if (f === 'MAIN-BOARD.md' && rcCount > RC_LIMIT) {
        out.push(`    Recently Completed holds ${rcCount} cards (${f}) — limit is ${RC_LIMIT}; move oldest to archive/COMPLETED-CARDS.md`);
      }
      for (const d of dups) {
        if (d.files.includes(f)) {
          out.push(`    duplicate card number ${d.num} (${d.files.join(', ')})`);
        }
      }
    } else if (f === 'CLAUDE.md') {
      out.push(...checkSize('CLAUDE.md', 30000, staged));
    }
  }

  if (!out.length) process.exit(0);
  console.log(out.join('\n'));
  process.exit(1);
}

main();
