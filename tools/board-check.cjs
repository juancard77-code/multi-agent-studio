#!/usr/bin/env node
/**
 * tools/board-check.cjs — board invariance & drift detector.
 * Reads valid tags, line-length limits, and recurring locks from studio.json.
 *
 * Checks:
 *   1. Ticked cards (- [x]) outside Recently Completed.
 *   2. Open cards missing valid [Agent] tags.
 *   3. Duplicate card numbers or titles across columns/files.
 *   4. Malformed checkbox prefixes on tagged cards.
 *   5. Claimed (🔒) cards outside MAIN-BOARD.md In Progress.
 *   6. Open card line length limits (default 400 chars; 450 claimed).
 *   7. Finished (- [x]) items lingering in ROADMAP.md (if present).
 *   8. Optional recurring stamp locks from studio.json.
 *
 * Usage: node tools/board-check.cjs [repoRoot]
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { loadConfig, getValidTags } = require('./studio-config.cjs');
const { validateBoardStampLocks, validateRecurringRegistry } = require('./stamp-card.cjs');
const BP = require('./board-parse.js');

const repoRoot = process.argv[2] ? path.resolve(process.argv[2]) : path.resolve(__dirname, '..');
const cfg = loadConfig(repoRoot);
const validTags = new Set([...getValidTags(cfg)].map((t) => `[${t}]`));
const MAX_OPEN = (cfg.workflow && cfg.workflow.maxOpenCardChars) || 400;
const MAX_CLAIMED = (cfg.workflow && cfg.workflow.maxClaimedCardChars) || 450;

const boardPath = path.join(repoRoot, 'MAIN-BOARD.md');
if (!fs.existsSync(boardPath)) {
  console.error(`MAIN-BOARD.md not found at ${repoRoot}`);
  process.exit(1);
}

const errors = [];
const warnings = [];

const boardFiles = [boardPath];
for (const rel of ['BACKLOG.md', 'LATER.md']) {
  const p = path.join(repoRoot, rel);
  if (fs.existsSync(p)) boardFiles.push(p);
}

const boardCards = [];
for (const filePath of boardFiles) {
  const fileName = path.basename(filePath);
  const content = fs.readFileSync(filePath, 'utf8');
  errors.push(...validateBoardStampLocks(content, fileName, repoRoot));

  const lines = content.split(/\r?\n/);
  let currentCol = 'Header';
  let inFooter = false;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^%%\s*kanban:settings/.test(line)) {
      inFooter = true;
      continue;
    }
    if (inFooter) continue;
    const colMatch = line.match(/^##\s+(.*)/);
    if (colMatch) {
      currentCol = colMatch[1].trim();
      continue;
    }
    const cardMatch = line.match(/^\s*-\s*\[([ xX])\]\s*(.*)/);
    if (!cardMatch) {
      if (BP.LEGEND_COLUMN_RE.test(currentCol)) continue;
      const badHeading = line.match(/^\s*(?:[-+*]\s*)*(?:\[[^\]]*\]\s*)?(?:\*\*)?(\[[^\]]+\])\s*#\d+\b/);
      if (badHeading && validTags.has(badHeading[1])) {
        errors.push(`[Malformed checkbox] Line ${i + 1} (${fileName}): use "- [ ]" or "- [x]" before the card heading.`);
      }
      continue;
    }
    if (BP.LEGEND_COLUMN_RE.test(currentCol)) continue;

    const checked = cardMatch[1] !== ' ';
    const parsed = BP.parseCardLine(line, fileName, currentCol, i + 1);
    boardCards.push({
      file: fileName,
      lineNumber: i + 1,
      column: currentCol,
      checked,
      tag: parsed && parsed.agent !== 'Unassigned' ? `[${parsed.agent}]` : '',
      cardNumber: parsed ? parsed.id : '',
      title: parsed ? parsed.title : '',
      rawText: cardMatch[2].trim(),
      lineLength: line.length,
    });
  }
}

// Parse RECURRING.md if present
const recurringCards = [];
const recPath = path.join(repoRoot, 'RECURRING.md');
if (fs.existsSync(recPath)) {
  const recContent = fs.readFileSync(recPath, 'utf8');
  errors.push(...validateRecurringRegistry(recContent, 'RECURRING.md', repoRoot));
  const parsedRec = BP.parseRecurringMarkdown(recContent, 'RECURRING.md');
  for (const rc of parsedRec.cards) {
    recurringCards.push({
      file: 'RECURRING.md',
      column: rc.column,
      cardNumber: rc.id,
      title: rc.title,
    });
  }
}

// Checks 1, 2, 5, 6
const seenNumbers = new Map();
const seenTitles = new Map();

for (const card of boardCards) {
  const inCompleted = /Recently Completed/i.test(card.column);
  const inProgress = card.file === 'MAIN-BOARD.md' && /^(?:🚧\s+)?In Progress$/u.test(card.column);

  if (card.checked && !inCompleted) {
    errors.push(`[Ticked outside Recently Completed] Line ${card.lineNumber} (${card.file}) in '${card.column}': ${card.cardNumber || card.title}`);
  }
  if (!card.checked && inCompleted) {
    warnings.push(`[Unticked in Recently Completed] Line ${card.lineNumber} (${card.file}): ${card.cardNumber || card.title}`);
  }
  if (!card.checked && !inCompleted) {
    if (!card.tag || !validTags.has(card.tag)) {
      errors.push(`[Missing/invalid agent tag] Line ${card.lineNumber} (${card.file}): found "${card.tag || 'none'}". Allowed: ${[...validTags].join(', ')}`);
    }
    const clean = card.rawText.replace(/`[^`]*`/g, '');
    const claimed = /(?:\||·|\*\*)\s*🔒\s*[\p{L}\p{N}]/u.test(clean);
    if (claimed && !inProgress) {
      errors.push(`[Claimed outside In Progress] Line ${card.lineNumber} (${card.file}) in '${card.column}': ${card.cardNumber || card.title}`);
    }
    if (card.file === 'MAIN-BOARD.md' || card.file === 'BACKLOG.md') {
      const limit = (inProgress && claimed) ? MAX_CLAIMED : MAX_OPEN;
      if (card.lineLength > limit) {
        errors.push(`[Card over ${limit} chars] Line ${card.lineNumber} (${card.file}): ${card.cardNumber || '(no id)'} is ${card.lineLength} chars — move detail to cards/<num>-<slug>.md.`);
      }
    }
  }

  if (card.cardNumber) {
    if (seenNumbers.has(card.cardNumber)) {
      const prev = seenNumbers.get(card.cardNumber);
      errors.push(`[Duplicate card number] '${card.cardNumber}' on Line ${card.lineNumber} (${card.file}) already used on Line ${prev.lineNumber} (${prev.file})`);
    } else {
      seenNumbers.set(card.cardNumber, card);
    }
  }

  if (!card.checked && !inCompleted && card.title) {
    const key = card.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    if (key && seenTitles.has(key)) {
      const prev = seenTitles.get(key);
      errors.push(`[Duplicate card title] "${card.title}" on Line ${card.lineNumber} (${card.file}) duplicates Line ${prev.lineNumber} (${prev.file})`);
    } else if (key) {
      seenTitles.set(key, card);
    }
  }
}

// Check duplicates against RECURRING.md (allowing 1 active In Progress pair)
for (const rc of recurringCards) {
  if (!rc.cardNumber) continue;
  const existing = seenNumbers.get(rc.cardNumber);
  if (existing) {
    const inProg = existing.file === 'MAIN-BOARD.md' && !existing.checked && /^(?:🚧\s+)?In Progress$/u.test(existing.column);
    if (!inProg) {
      errors.push(`[Duplicate card number] '${rc.cardNumber}' in RECURRING.md clashes with Line ${existing.lineNumber} (${existing.file} · ${existing.column})`);
    }
  }
}

// Check 7: Finished items lingering in ROADMAP.md
const roadmapPath = path.join(repoRoot, 'ROADMAP.md');
if (fs.existsSync(roadmapPath)) {
  const rmLines = fs.readFileSync(roadmapPath, 'utf8').split(/\r?\n/);
  for (let i = 0; i < rmLines.length; i++) {
    if (/^\s*-\s*\[[xX]\]\s+/.test(rmLines[i])) {
      errors.push(`[Finished item in ROADMAP.md] Line ${i + 1}: remove completed item from ROADMAP.md — ${rmLines[i].trim()}`);
    }
  }
}

if (warnings.length) {
  for (const w of warnings) console.log('WARN  ' + w);
}
if (errors.length) {
  for (const e of errors) console.error('ERROR ' + e);
  console.error(`board-check: ${errors.length} error(s) found.`);
  process.exit(1);
}
console.log(`board-check: OK (${boardCards.length} cards checked, 0 errors).`);
process.exit(0);
