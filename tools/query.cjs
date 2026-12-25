#!/usr/bin/env node
/**
 * tools/query.cjs — paginated 40-line lookup tool to keep agent context light.
 *
 * Usage:
 *   node tools/query.cjs status                       Studio summary from studio.json
 *   node tools/query.cjs card <number|words...>       One card across all boards (+ cards/ note link)
 *   node tools/query.cjs board [main|backlog|recurring|later|all|<agent>]
 *   node tools/query.cjs headings <file|alias> [word] List Markdown headings with line numbers
 *   node tools/query.cjs section <file|alias> <words> Print one matching heading section
 *   node tools/query.cjs lessons [word...]            Search "## The lesson" blocks in notes/
 *   ... --page N                                      Next 40-line page
 *
 * Aliases: team, rules, where, playbook, bootstrap, roadmap, log, notes.
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const BP = require('./board-parse.js');
const { loadConfig, getEnabledAgents } = require('./studio-config.cjs');

const ROOT = path.resolve(__dirname, '..');
const MAX_LINES = 40;

function getAliases(cfg) {
  return {
    team: 'TEAM.md',
    rules: (cfg.project && cfg.project.truthDoc) || 'PROJECT-RULES.md',
    where: 'WHERE-TO-CHANGE-THINGS.md',
    playbook: 'docs/MODEL-PLAYBOOK.md',
    bootstrap: 'BOOTSTRAP.md',
    roadmap: 'ROADMAP.md',
    log: 'docs/MODEL-LOG.md',
    notes: 'NOTES.md',
  };
}

function paginate(lines, pageNo, cmdHint) {
  if (!lines.length) {
    console.log('(no matches)');
    return;
  }
  const pages = Math.max(1, Math.ceil(lines.length / MAX_LINES));
  const p = Math.min(Math.max(1, pageNo || 1), pages);
  let slice = lines.slice((p - 1) * MAX_LINES, p * MAX_LINES);
  if (pages > 1) {
    slice = slice.slice(0, MAX_LINES - 1);
    slice.push(`… page ${p} of ${pages}` + (p < pages ? ` — next: ${cmdHint} --page ${p + 1}` : ' (last)'));
  }
  console.log(slice.join('\n'));
}

function wrapText(text, width) {
  const words = String(text || '').split(/\s+/).filter(Boolean);
  const out = [];
  let line = '';
  for (const w of words) {
    if (!line) line = w;
    else if (line.length + 1 + w.length <= width) line += ' ' + w;
    else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}

function listNotesFiles() {
  const notesDir = path.join(ROOT, 'notes');
  const files = [];
  if (fs.existsSync(notesDir)) {
    const walk = (dir) => {
      for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, ent.name);
        if (ent.isDirectory()) walk(full);
        else if (ent.name.endsWith('.md') && ent.name.toLowerCase() !== 'readme.md') {
          files.push(path.relative(ROOT, full).replace(/\\/g, '/'));
        }
      }
    };
    walk(notesDir);
    files.sort().reverse();
  }
  if (fs.existsSync(path.join(ROOT, 'NOTES.md'))) files.push('NOTES.md');
  return files;
}

function findCardDetailFiles(cardId) {
  const num = String(cardId || '').replace(/[^0-9]/g, '');
  if (!num) return [];
  const padded = num.length < 3 ? num.padStart(3, '0') : num;
  const dir = path.join(ROOT, 'cards');
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .filter((f) => f.endsWith('.md') && (f.startsWith(`${num}-`) || f.startsWith(`${padded}-`)))
    .map((f) => `cards/${f}`);
}

function loadAllBoardCards() {
  const raw = {};
  for (const rel of BP.ALL_BOARD_FILES) {
    const p = path.join(ROOT, rel);
    if (fs.existsSync(p)) raw[rel] = fs.readFileSync(p, 'utf8');
  }
  return BP.parseAllBoards(raw).activeCards;
}

function cmdStatus(cfg) {
  const enabled = getEnabledAgents(cfg);
  const out = [
    `Project: ${cfg.project.name} (${cfg.project.slug})`,
    `Initialized: ${cfg.initialized ? 'yes' : 'NO — read BOOTSTRAP.md to set up'}`,
    `Mode: ${cfg.workflow.mode} · Lead agent: ${cfg.workflow.leadAgent}`,
    `Truth doc: ${cfg.project.truthDoc}`,
    `Check command: ${cfg.project.checkCommand}`,
    `Enabled agents (${enabled.length}):`,
  ];
  for (const a of enabled) {
    out.push(`  - [${a.name}] (${a.ruleFile}) · stamps: ${(a.stamps || []).join(', ')}`);
  }
  return out;
}

function cmdCard(queryArgs) {
  const q = queryArgs.join(' ').trim();
  if (!q) return ['Usage: node tools/query.cjs card <number|words...>'];
  const cards = loadAllBoardCards();
  const numMatch = q.match(/^#?(\d+)$/);
  let hits = [];
  if (numMatch) {
    const target = parseInt(numMatch[1], 10);
    hits = cards.filter((c) => c.id && parseInt(c.id.slice(1), 10) === target);
  } else {
    const needle = q.toLowerCase();
    hits = cards.filter((c) => (c.title + ' ' + c.raw).toLowerCase().includes(needle));
  }
  if (!hits.length) return [`No card matching "${q}".`];
  const out = [];
  for (const c of hits) {
    out.push(`${c.id || '(no id)'} [${c.agent}] (${c.board} · ${c.column})${c.isDone ? ' [DONE]' : ''}`);
    if (c.modelDisplay) out.push(`  Model: ${c.modelDisplay}`);
    if (c.needsModel) out.push('  Model: waiting for stamp (needs model)');
    if (c.claimedBy) out.push(`  Claimed: ${c.claimedBy}`);
    if (c.stageSummary && c.stageSummary.total) {
      out.push(`  Stages: ${c.stageSummary.done}/${c.stageSummary.total} done`);
    }
    for (const line of wrapText(c.raw, 96)) out.push('  ' + line);
    const details = findCardDetailFiles(c.id);
    if (details.length) out.push(`  Detail file(s): ${details.join(', ')}`);
    out.push('');
  }
  return out;
}

function cmdBoard(filterArg) {
  const f = String(filterArg || 'all').toLowerCase().trim();
  const cards = loadAllBoardCards().filter((c) => !c.isDone);
  let filtered = cards;
  if (f === 'main') filtered = cards.filter((c) => c.board === 'MAIN-BOARD.md');
  else if (f === 'backlog') filtered = cards.filter((c) => c.board === 'BACKLOG.md');
  else if (f === 'recurring') filtered = cards.filter((c) => c.board === 'RECURRING.md');
  else if (f === 'later') filtered = cards.filter((c) => c.board === 'LATER.md');
  else if (f !== 'all') filtered = cards.filter((c) => c.agent.toLowerCase().includes(f));

  if (!filtered.length) return [`No open cards for "${f}".`];
  return filtered.map((c) => {
    const badge = c.modelDisplay ? ` · ⚙️ ${c.modelDisplay}` : (c.needsModel ? ' · 🏷️ needs model' : '');
    const lock = c.claimedBy ? ' · 🔒' : '';
    const st = c.stageSummary && c.stageSummary.total ? ` [${c.stageSummary.done}/${c.stageSummary.total}]` : '';
    return `${c.id || '(—)'} [${c.agent}] (${c.board.replace('.md', '')}) ${c.title}${st}${badge}${lock}`;
  });
}

function resolveDoc(cfg, name) {
  const aliases = getAliases(cfg);
  const key = String(name || '').toLowerCase();
  if (key === 'notes') return { multi: listNotesFiles() };
  const rel = aliases[key] || name;
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) return { missing: rel };
  return { file: rel };
}

function cmdHeadings(cfg, target, word) {
  if (!target) return ['Usage: node tools/query.cjs headings <file|alias> [word]'];
  const res = resolveDoc(cfg, target);
  if (res.missing) return [`File not found: ${res.missing}`];
  const files = res.multi || [res.file];
  if (!files.length) return ['No note files yet in notes/.'];
  const needle = word ? word.toLowerCase() : '';
  const out = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^(#{1,4})\s+(.*)$/);
      if (!m) continue;
      if (needle && !lines[i].toLowerCase().includes(needle)) continue;
      out.push(`${rel}:${i + 1}  ${m[1]} ${m[2].trim()}`);
    }
  }
  return out;
}

function cmdSection(cfg, target, words) {
  if (!target || !words.length) return ['Usage: node tools/query.cjs section <file|alias> <words...>'];
  const res = resolveDoc(cfg, target);
  if (res.missing) return [`File not found: ${res.missing}`];
  const files = res.multi || [res.file];
  const needle = words.join(' ').toLowerCase();

  for (const rel of files) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const hm = lines[i].match(/^(#{1,4})\s+(.*)$/);
      if (!hm) continue;
      if (!hm[2].toLowerCase().includes(needle)) continue;
      const level = hm[1].length;
      const section = [`${rel} line ${i + 1}`];
      for (let j = i; j < lines.length; j++) {
        if (j > i) {
          const next = lines[j].match(/^(#{1,4})\s+/);
          if (next && next[1].length <= level) break;
        }
        section.push(lines[j]);
      }
      return section;
    }
  }
  return [`No section matching "${words.join(' ')}" in ${target}.`];
}

function cmdLessons(words) {
  const files = listNotesFiles().filter((f) => f !== 'NOTES.md');
  if (!files.length) return ['No write-ups in notes/ yet.'];
  const needle = words.join(' ').toLowerCase();
  const out = [];
  for (const rel of files) {
    const lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split(/\r?\n/);
    const title = (lines.find((l) => l.startsWith('# ')) || rel).replace(/^#\s*/, '');
    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^#{2,4}\s+(?:the\s+)?lesson\b/i);
      if (!m) continue;
      const body = [];
      for (let j = i + 1; j < lines.length; j++) {
        if (/^#{1,4}\s+/.test(lines[j])) break;
        if (lines[j].trim()) body.push(lines[j].trim());
      }
      const joined = body.join(' ');
      if (needle && !(title + ' ' + joined).toLowerCase().includes(needle)) continue;
      out.push(`${rel} — ${title}`);
      for (const w of wrapText(joined, 92)) out.push('  ' + w);
      out.push('');
    }
  }
  return out.length ? out : [`No lessons matching "${words.join(' ')}" yet.`];
}

function main() {
  const rawArgs = process.argv.slice(2);
  let pageNo = 1;
  const args = [];
  for (let i = 0; i < rawArgs.length; i++) {
    if (rawArgs[i] === '--page') pageNo = parseInt(rawArgs[++i] || '1', 10) || 1;
    else args.push(rawArgs[i]);
  }
  const cmd = (args[0] || '').toLowerCase();
  const rest = args.slice(1);
  const cfg = loadConfig(ROOT);

  if (!cmd || cmd === 'help' || cmd === '--help' || cmd === '-h') {
    console.log([
      'node tools/query.cjs status                        Studio summary from studio.json',
      'node tools/query.cjs card <number|words...>        Inspect one card across all boards',
      'node tools/query.cjs board [main|backlog|recurring|later|all|<agent>]',
      'node tools/query.cjs headings <file|alias> [word]  List headings (aliases: team, rules, where, playbook, bootstrap, roadmap, log, notes)',
      'node tools/query.cjs section <file|alias> <words>  Print one matching heading section',
      'node tools/query.cjs lessons [word...]             Search lesson blocks in notes/',
      'Add --page N to continue long outputs.',
    ].join('\n'));
    return 0;
  }

  let out = [];
  if (cmd === 'status') out = cmdStatus(cfg);
  else if (cmd === 'card') out = cmdCard(rest);
  else if (cmd === 'board') out = cmdBoard(rest[0]);
  else if (cmd === 'headings') out = cmdHeadings(cfg, rest[0], rest.slice(1).join(' '));
  else if (cmd === 'section') out = cmdSection(cfg, rest[0], rest.slice(1));
  else if (cmd === 'lessons') out = cmdLessons(rest);
  else {
    console.error(`Unknown query command: ${cmd}. Run bare for help.`);
    return 1;
  }
  paginate(out, pageNo, `node tools/query.cjs ${args.join(' ')}`);
  return 0;
}

process.exit(main());
