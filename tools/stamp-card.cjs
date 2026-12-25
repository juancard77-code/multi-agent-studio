#!/usr/bin/env node
/**
 * tools/stamp-card.cjs — writes a model stamp onto a card in MAIN-BOARD.md or BACKLOG.md.
 * Reads enabled agents, allowed stamps, and optional recurring locks from studio.json.
 *
 * Usage:
 *   node tools/stamp-card.cjs <number> "<stamp>" [--tag "<Agent>"] [--stage N]
 *                             [--watch "text"] [--restamp] [--dry-run] [--by "<who>"] [--dir <folder>]
 *   node tools/stamp-card.cjs --list          Open cards waiting for a model stamp
 *   node tools/stamp-card.cjs --list-stale    Open cards missing a stamp or using unlisted stamps
 *   node tools/stamp-card.cjs --stamps [--all] List allowed stamps per agent
 *   node tools/stamp-card.cjs --self-test     Run in-memory checks
 *   node tools/stamp-card.cjs --help
 *
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { loadConfig, getAllowedStamps, getEnabledAgents } = require('./studio-config.cjs');
const BP = require('./board-parse.js');

const GEAR = '⚙️';
const BOARDS = ['MAIN-BOARD.md', 'BACKLOG.md'];
const MARKER_RE = /\u{1F3F7}️?\s*needs model:\s*[^|·*\n]+/gu;

function getStampsMap(rootDir, includeDisabled) {
  const cfg = loadConfig(rootDir);
  return getAllowedStamps(cfg, includeDisabled);
}

function getRecurringLocks(rootDir) {
  const cfg = loadConfig(rootDir);
  const locks = Array.isArray(cfg.recurringLocks) ? cfg.recurringLocks : [];
  return locks.map((l) => ({
    id: l.id || l.label || 'lock',
    label: l.label || l.id || 'Recurring check',
    re: new RegExp(l.pattern || l.label, 'i'),
    agent: l.agent,
    stamp: l.stamp || null,
    noStamp: Boolean(l.noStamp),
  }));
}

function findCardTag(line) {
  const m = line.match(/^\s*-\s*\[[ xX]\]\s*(?:\*\*)?\[([^\]]+)\]/);
  return m ? m[1].trim() : '';
}

function findCardTitle(line) {
  const parsed = BP.parseCardLine(line, 'MAIN-BOARD.md', 'Open', 1);
  return parsed ? parsed.title : '';
}

function matchesCardNumber(line, numStr) {
  const n = String(numStr).replace(/^#/, '');
  const re = new RegExp(`^\\s*-\\s*\\[[ xX]\\]\\s*(?:\\*\\*)?(?:\\[[^\\]]+\\]\\s*)?#0*${parseInt(n, 10)}\\b`);
  return re.test(line);
}

function replaceOutsideBackticks(text, regex, replacer) {
  let count = 0;
  const tokens = text.split(/(`[^`]*`)/g);
  return {
    text: tokens.map((tok, idx) => {
      if (idx % 2 === 1) return tok;
      return tok.replace(regex, (...args) => {
        count++;
        return typeof replacer === 'function' ? replacer(...args) : replacer;
      });
    }).join(''),
    count,
  };
}

function buildStampText(stamp) {
  const clean = String(stamp || '').replace(/^⚙️?\s*/, '').trim();
  return `${GEAR} ${clean}`;
}

function findOwnerForStamp(stampsMap, stamp) {
  const target = String(stamp || '').replace(/^⚙️?\s*/, '').trim().toLowerCase();
  const owners = [];
  for (const [agent, list] of Object.entries(stampsMap)) {
    if (list.some((s) => s.trim().toLowerCase() === target)) owners.push(agent);
  }
  return owners;
}

function canonicalStamp(stampsMap, agent, stamp) {
  const target = String(stamp || '').replace(/^⚙️?\s*/, '').trim().toLowerCase();
  const list = stampsMap[agent] || [];
  return list.find((s) => s.trim().toLowerCase() === target) || null;
}

function validateBoardStampLocks(content, fileName, rootDir) {
  const locks = getRecurringLocks(rootDir);
  if (!locks.length) return [];
  const errors = [];
  const lines = String(content || '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!/^\s*-\s*\[ \]/.test(line)) continue;
    const tag = findCardTag(line);
    const title = findCardTitle(line);
    const stampObj = BP.extractModelStamp(line);
    for (const lock of locks) {
      if (!lock.re.test(title)) continue;
      if (lock.agent && tag !== lock.agent) {
        errors.push(`[Recurring lock] Line ${i + 1} (${fileName}): "${lock.label}" must be tagged [${lock.agent}], found [${tag || 'none'}].`);
      }
      if (lock.noStamp && stampObj) {
        errors.push(`[Recurring lock] Line ${i + 1} (${fileName}): "${lock.label}" must carry no stamp.`);
      } else if (!lock.noStamp && lock.stamp && (!stampObj || stampObj.display !== lock.stamp)) {
        errors.push(`[Recurring lock] Line ${i + 1} (${fileName}): "${lock.label}" must carry ⚙️ ${lock.stamp}.`);
      }
    }
  }
  return errors;
}

function validateRecurringRegistry(content, fileName, rootDir) {
  const locks = getRecurringLocks(rootDir);
  if (!locks.length) return [];
  const errors = [];
  const parsed = BP.parseRecurringMarkdown(content, fileName);
  for (const rc of parsed.cards) {
    for (const lock of locks) {
      if (!lock.re.test(rc.title)) continue;
      if (lock.agent && rc.agent !== lock.agent) {
        errors.push(`[Recurring registry lock] ${fileName}: "${lock.label}" must be [${lock.agent}].`);
      }
      if (!lock.noStamp && lock.stamp && rc.modelDisplay !== lock.stamp) {
        errors.push(`[Recurring registry lock] ${fileName}: "${lock.label}" must carry ⚙️ ${lock.stamp}.`);
      }
    }
  }
  return errors;
}

function applyStampToLine(line, opts, stampsMap) {
  const currentTag = findCardTag(line);
  const targetTag = opts.tag || currentTag;
  if (!targetTag || !stampsMap[targetTag]) {
    throw new Error(`Agent "[${targetTag || 'none'}]" is not enabled in studio.json. Run: node tools/manage-agents.cjs --list`);
  }
  const canon = canonicalStamp(stampsMap, targetTag, opts.stamp);
  if (!canon) {
    const allowed = stampsMap[targetTag].join(', ') || '(none)';
    throw new Error(`Stamp "${opts.stamp}" is not allowed for [${targetTag}]. Allowed: ${allowed}`);
  }
  const newStamp = buildStampText(canon);
  let nextLine = line;

  // Replace tag if requested
  if (opts.tag && currentTag && opts.tag !== currentTag) {
    if (opts.stage) {
      const hasOpenEarlier = /⬜\s*[1-9]/.test(line);
      if (hasOpenEarlier) {
        throw new Error('Cannot change --tag together with --stage while open stages remain.');
      }
    }
    nextLine = nextLine.replace(`[${currentTag}]`, `[${opts.tag}]`);
  }

  if (opts.stage) {
    const stageNum = parseInt(opts.stage, 10);
    // Find stage segment matching `⬜ <N>` or `🔁 <N>`
    const segRe = new RegExp(`((?:⬜|🔁)\\s*${stageNum}\\b[^·;*]*)`, 'u');
    const segMatch = nextLine.match(segRe);
    if (!segMatch) {
      throw new Error(`Open stage ${stageNum} not found on card line.`);
    }
    let seg = segMatch[1];
    if (/🏷️?\s*needs model:/iu.test(seg)) {
      seg = seg.replace(/\u{1F3F7}️?\s*needs model:\s*[^|·;*)—–]+/iu, newStamp);
    } else if (opts.restamp && /⚙️?\s*[^|·;*)—–]+/u.test(seg)) {
      seg = seg.replace(/⚙️\s*[^|·;*)—–]+/u, newStamp);
    } else {
      seg = seg.trimEnd() + ' ' + newStamp;
    }
    nextLine = nextLine.replace(segMatch[1], seg);
  } else {
    const markerRes = replaceOutsideBackticks(nextLine, MARKER_RE, () => newStamp);
    if (markerRes.count > 0) {
      nextLine = markerRes.text;
    } else if (opts.restamp) {
      const existing = BP.extractModelStamp(nextLine);
      if (!existing) {
        throw new Error('No waiting marker or existing stamp found to replace.');
      }
      const gearRe = /⚙️\s*[A-Za-z0-9][A-Za-z0-9 .+/_-]*(?:\s*\(backup:\s*[^)]+\))?(?=\s*(?:\||·|\*\*|$|—|–|🔒|👀|⏳|🏷️|🖥️))/u;
      const rep = replaceOutsideBackticks(nextLine, gearRe, () => newStamp);
      if (rep.count === 0) throw new Error('Could not locate existing stamp outside backticks.');
      nextLine = rep.text;
    } else {
      throw new Error('Card has no `🏷️ needs model:` marker. Use --restamp to replace an existing stamp.');
    }
  }

  if (opts.watch && !/👀\s*watch:/u.test(nextLine)) {
    nextLine = nextLine.trimEnd() + ` · 👀 watch: ${opts.watch}`;
  }
  return nextLine;
}

function listCards(rootDir, mode) {
  const hits = [];
  const stampsMap = getStampsMap(rootDir, false);
  for (const rel of BOARDS) {
    const p = path.join(rootDir, rel);
    if (!fs.existsSync(p)) continue;
    const parsed = BP.parseBoardMarkdown(fs.readFileSync(p, 'utf8'), rel);
    for (const c of parsed.cards) {
      if (c.isDone) continue;
      if (mode === 'waiting' && (c.needsModel || c.stages.some((s) => s.needsModel))) {
        hits.push(`${c.id || '(no id)'} [${c.agent}] (${rel}) ${c.title}`);
      } else if (mode === 'stale') {
        if (c.agent === 'User') continue;
        if (!c.modelStamp && !c.needsModel) {
          hits.push(`${c.id || '(no id)'} [${c.agent}] (${rel}) MISSING STAMP — ${c.title}`);
        } else if (c.modelStamp && stampsMap[c.agent] && !canonicalStamp(stampsMap, c.agent, c.modelStamp.display)) {
          hits.push(`${c.id || '(no id)'} [${c.agent}] (${rel}) UNLISTED STAMP (${c.modelStamp.display}) — ${c.title}`);
        }
      }
    }
  }
  return hits;
}

function runSelfTest() {
  const fakeStamps = {
    Antigravity: ['Carbon Orchestrator (backup: Neon Orchestrator)', 'Neon Orchestrator (backup: Carbon Orchestrator)'],
    Codex: ['Astra (backup: Sol)', 'Sol (backup: Astra)'],
  };
  const sample = '- [ ] **[Antigravity] #001 Test task** — details · 🏷️ needs model: Antigravity';
  const out = applyStampToLine(sample, { stamp: 'Carbon Orchestrator (backup: Neon Orchestrator)' }, fakeStamps);
  assert.ok(out.includes('⚙️ Carbon Orchestrator (backup: Neon Orchestrator)'), 'should write gear stamp');
  assert.ok(!out.includes('needs model:'), 'should remove waiting marker');

  const restamped = applyStampToLine(out, { stamp: 'Neon Orchestrator (backup: Carbon Orchestrator)', restamp: true }, fakeStamps);
  assert.ok(restamped.includes('⚙️ Neon Orchestrator (backup: Carbon Orchestrator)'), 'should restamp');

  const withStage = '- [ ] **[Antigravity] #002 Staged** **Stages: ✅ 1 Done · ⬜ 2 Next (🏷️ needs model: Antigravity)**';
  const stagedOut = applyStampToLine(withStage, { stage: '2', stamp: 'Carbon Orchestrator (backup: Neon Orchestrator)' }, fakeStamps);
  assert.ok(stagedOut.includes('✅ 1 Done'), 'must preserve done stage credit');
  assert.ok(stagedOut.includes('⚙️ Carbon Orchestrator (backup: Neon Orchestrator)'), 'must stamp open stage 2');

  const withTag = applyStampToLine(sample, { tag: 'Codex', stamp: 'Astra (backup: Sol)' }, fakeStamps);
  assert.ok(withTag.startsWith('- [ ] **[Codex] #001'), 'should update tag when --tag given');
  assert.ok(withTag.includes('⚙️ Astra (backup: Sol)'), 'should stamp new agent model');

  const backtickSafe = '- [ ] **[Antigravity] #003 Docs** — mention `🏷️ needs model: Antigravity` · 🏷️ needs model: Antigravity';
  const btOut = applyStampToLine(backtickSafe, { stamp: 'Carbon Orchestrator (backup: Neon Orchestrator)' }, fakeStamps);
  assert.ok(btOut.includes('`🏷️ needs model: Antigravity`'), 'must not rewrite text inside backticks');
  assert.ok(btOut.includes('⚙️ Carbon Orchestrator (backup: Neon Orchestrator)'), 'must rewrite real marker');

  console.log('stamp-card self-test: PASS (5/5)');
  return 0;
}

function parseArgs(argv) {
  const opts = {
    pos: [], tag: '', stage: '', watch: '', restamp: false, dryRun: false,
    by: '', dir: null, list: false, listStale: false, stamps: false, all: false,
    selfTest: false, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--tag') opts.tag = argv[++i] || '';
    else if (a === '--stage') opts.stage = argv[++i] || '';
    else if (a === '--watch') opts.watch = argv[++i] || '';
    else if (a === '--restamp') opts.restamp = true;
    else if (a === '--dry-run') opts.dryRun = true;
    else if (a === '--by') opts.by = argv[++i] || '';
    else if (a === '--dir') opts.dir = argv[++i] || null;
    else if (a === '--list') opts.list = true;
    else if (a === '--list-stale') opts.listStale = true;
    else if (a === '--stamps') opts.stamps = true;
    else if (a === '--all') opts.all = true;
    else if (a === '--self-test') opts.selfTest = true;
    else if (a === '--help' || a === '-h') opts.help = true;
    else opts.pos.push(a);
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node tools/stamp-card.cjs <number> "<stamp>" [--tag "<Agent>"] [--stage N] [--watch "text"] [--restamp] [--dry-run] [--dir <folder>]');
    console.log('       node tools/stamp-card.cjs --list | --list-stale | --stamps [--all] | --self-test');
    return 0;
  }
  if (opts.selfTest) return runSelfTest();

  const rootDir = opts.dir ? path.resolve(opts.dir) : path.resolve(__dirname, '..');
  if (opts.stamps) {
    const map = getStampsMap(rootDir, opts.all);
    for (const [agent, list] of Object.entries(map)) {
      console.log(`[${agent}]`);
      for (const s of list) console.log(`  - ${s}`);
    }
    return 0;
  }
  if (opts.list) {
    const hits = listCards(rootDir, 'waiting');
    if (!hits.length) console.log('No open cards waiting for a model stamp.');
    else hits.forEach((h) => console.log(h));
    return 0;
  }
  if (opts.listStale) {
    const hits = listCards(rootDir, 'stale');
    if (!hits.length) console.log('No stale or unstamped open cards.');
    else hits.forEach((h) => console.log(h));
    return 0;
  }

  if (opts.pos.length < 2) {
    console.error('Error: expected <number> "<stamp>". Run with --help for usage.');
    return 1;
  }
  const [cardNum, stampArg] = opts.pos;
  const stampsMap = getStampsMap(rootDir, false);
  const matches = [];

  for (const rel of BOARDS) {
    const full = path.join(rootDir, rel);
    if (!fs.existsSync(full)) continue;
    const raw = fs.readFileSync(full, 'utf8');
    const eol = raw.includes('\r\n') ? '\r\n' : '\n';
    const lines = raw.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      if (matchesCardNumber(lines[i], cardNum)) {
        matches.push({ rel, full, eol, lines, idx: i });
      }
    }
  }
  if (matches.length !== 1) {
    console.error(`Error: expected exactly 1 card matching #${cardNum}, found ${matches.length}.`);
    return 1;
  }

  const m = matches[0];
  const before = m.lines[m.idx];
  const after = applyStampToLine(before, {
    stamp: stampArg,
    tag: opts.tag,
    stage: opts.stage,
    watch: opts.watch,
    restamp: opts.restamp,
  }, stampsMap);

  if (opts.dryRun) {
    console.log(`BEFORE (${m.rel}:${m.idx + 1}): ${before}`);
    console.log(`AFTER  (${m.rel}:${m.idx + 1}): ${after}`);
    return 0;
  }

  m.lines[m.idx] = after;
  fs.writeFileSync(m.full, m.lines.join(m.eol), 'utf8');
  console.log(`Stamped #${cardNum} in ${m.rel}:${m.idx + 1}`);
  console.log(`  ${after}`);
  return 0;
}

if (require.main === module) {
  try {
    process.exitCode = main();
  } catch (err) {
    console.error('Error: ' + err.message);
    process.exitCode = 1;
  }
}

module.exports = {
  getStampsMap,
  validateBoardStampLocks,
  validateRecurringRegistry,
  applyStampToLine,
  findOwnerForStamp,
  getEnabledAgents,
};
