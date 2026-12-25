#!/usr/bin/env node
/**
 * tools/progress-map.cjs — reads PROGRESS-MAP.md lanes + live boards.
 * Read-only; never writes files.
 *
 * Usage:
 *   node tools/progress-map.cjs            Full view
 *   node tools/progress-map.cjs --brief    Compact summary (<= 12 lines)
 *   node tools/progress-map.cjs --check    Exit 1 if any open card lacks a lane or violates rules
 *
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const BP = require('./board-parse.js');

const ROOT = path.resolve(__dirname, '..');
const MAP_FILE = path.join(ROOT, 'PROGRESS-MAP.md');
const args = process.argv.slice(2);
const MODE = args.includes('--check') ? 'check' : (args.includes('--brief') ? 'brief' : 'full');

const num = (s) => parseInt(String(s || '').replace(/[^0-9]/g, ''), 10);
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
const laneShort = (name) => {
  const i = name.indexOf(' — ');
  return i >= 0 ? name.slice(0, i) : name;
};

function build() {
  if (!fs.existsSync(MAP_FILE)) return null;
  const raw = {};
  for (const f of BP.ALL_BOARD_FILES) {
    const p = path.join(ROOT, f);
    if (fs.existsSync(p)) raw[f] = fs.readFileSync(p, 'utf8');
  }
  const { activeCards } = BP.parseAllBoards(raw);
  const cards = new Map();
  for (const c of activeCards) {
    const n = num(c.id);
    if (!Number.isFinite(n)) continue;
    const prev = cards.get(n);
    if (!prev || (prev.isDone && !c.isDone)) cards.set(n, c);
  }

  const lanes = BP.parseLanes(fs.readFileSync(MAP_FILE, 'utf8'));
  const isOpen = (c) => c && !c.isDone;
  const parked = (c) => c.board === 'LATER.md';

  const explicit = new Map();
  const warnings = [];
  lanes.forEach((l, i) => {
    const seen = new Set();
    for (const n of [...l.order, ...l.cards, ...l.waiting]) {
      if (seen.has(n)) continue;
      seen.add(n);
      if (explicit.has(n) && explicit.get(n) !== i) {
        warnings.push(`#${String(n).padStart(3, '0')} is listed in two lanes (${laneShort(lanes[explicit.get(n)].name)} and ${laneShort(l.name)})`);
      } else if (!explicit.has(n)) {
        explicit.set(n, i);
      }
    }
  });

  const laneOf = BP.laneFinder(lanes);
  const members = lanes.map(() => []);
  const notPlaced = [];
  for (const [n, c] of [...cards].sort((a, b) => a[0] - b[0])) {
    if (!isOpen(c)) continue;
    const li = laneOf(c);
    if (li >= 0) members[li].push(c);
    else if (c.board === 'MAIN-BOARD.md' || c.board === 'BACKLOG.md') notPlaced.push(n);
  }

  const waiting = [];
  lanes.forEach((l) => l.waiting.forEach((n) => waiting.push(n)));

  lanes.forEach((l) => {
    if (l.epic && !fs.existsSync(path.join(ROOT, l.epic))) {
      warnings.push(`${laneShort(l.name)} links missing epic file: ${l.epic}`);
    }
    if (!l.oneAtATime || !l.order.length) return;
    const claimed = l.order.filter((n) => isOpen(cards.get(n)) && cards.get(n).claimedBy);
    if (claimed.length >= 2) {
      warnings.push(`${laneShort(l.name)} runs one at a time, but ${claimed.map((n) => '#' + String(n).padStart(3, '0')).join(' and ')} are both claimed`);
    }
  });

  return { lanes, members, cards, notPlaced, waiting, warnings, parked };
}

function fmtNum(n) {
  return '#' + String(n).padStart(3, '0');
}

function main() {
  const L = build();
  if (!L) {
    console.log('progress map: PROGRESS-MAP.md not found');
    return 0;
  }

  if (MODE === 'check') {
    const errs = [];
    if (L.notPlaced.length) {
      errs.push(`Not in a lane yet (add to PROGRESS-MAP.md): ${L.notPlaced.map(fmtNum).join(' ')}`);
    }
    for (const w of L.warnings) errs.push('WARNING: ' + w);
    if (L.waiting.length) {
      console.log(`waiting for placement: ${L.waiting.map(fmtNum).join(' ')}`);
    }
    if (errs.length) {
      console.log(errs.join('\n'));
      return 1;
    }
    console.log('progress map: every open card has a lane.');
    return 0;
  }

  const lines = [];
  L.lanes.forEach((l, i) => {
    const mem = L.members[i];
    const byNum = new Map(mem.map((c) => [num(c.id), c]));
    if (l.order.length) {
      const open = l.order.filter((n) => byNum.has(n));
      const now = open.filter((n) => byNum.get(n).claimedBy);
      const next = open.filter((n) => !byNum.get(n).claimedBy);
      const inOrder = new Set(l.order);
      const also = mem.filter((c) => !inOrder.has(num(c.id))).map((c) => c.id);
      if (MODE === 'brief') {
        let s = `${laneShort(l.name)}${l.oneAtATime ? ' (one at a time)' : ''}:`;
        if (now.length) s += ` now ${now.map((n) => fmtNum(n) + ' 🔒').join(' ')}`;
        if (next.length) s += `${now.length ? ' ·' : ''} next ${next.slice(0, 3).map(fmtNum).join(', ')}${next.length > 3 ? ' …' : ''}`;
        if (!now.length && !next.length) s += ' nothing open';
        if (also.length) s += ` · also ${also.join(', ')}`;
        lines.push(s);
      } else {
        lines.push(`${l.name}${l.oneAtATime ? ' · one at a time' : ''}`);
        if (l.runsOn) lines.push(`   runs on: ${cut(l.runsOn, 100)}`);
        if (now.length) now.forEach((n) => lines.push(`   now:  ${fmtNum(n)} ${cut(byNum.get(n).title, 60)} · 🔒 ${byNum.get(n).claimedBy}`));
        if (next.length) lines.push(`   next: ${next.map(fmtNum).join(' → ')}`);
        if (!now.length && !next.length) lines.push('   nothing open in the order');
        if (also.length) lines.push(`   also: ${also.join(', ')}`);
      }
    } else {
      const open = mem.filter((c) => !L.parked(c));
      const cl = open.filter((c) => c.claimedBy);
      if (MODE === 'brief') {
        lines.push(`${laneShort(l.name)}: ${open.length} open, ${cl.length} claimed`);
      } else {
        lines.push(`${l.name}: ${open.length} open, ${cl.length} claimed${open.length ? ' · ' + open.slice(0, 6).map((c) => c.id).join(' ') : ''}`);
      }
    }
  });

  if (MODE === 'brief') {
    console.log(lines.slice(0, 11).join('\n'));
    if (L.notPlaced.length) console.log(`Not in a lane: ${L.notPlaced.map(fmtNum).join(' ')}`);
  } else {
    console.log(lines.join('\n'));
    if (L.notPlaced.length) console.log(`\nNot in a lane: ${L.notPlaced.map(fmtNum).join(' ')}`);
    for (const w of L.warnings) console.log('WARNING: ' + w);
  }
  return 0;
}

process.exit(main());
