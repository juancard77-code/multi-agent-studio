#!/usr/bin/env node
/**
 * tools/install-into.cjs — install Multi-Agent Card Studio into an existing project folder
 * without overwriting your existing README.md or source files.
 *
 * Usage: node tools/install-into.cjs <target-dir> [--force]
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const SRC_ROOT = path.resolve(__dirname, '..');
const SKIP_TOP = new Set(['.git', 'node_modules', 'scratch', 'LICENSE', '.studio-local.json']);

function appendUniqueLines(filePath, linesToAdd) {
  const existing = fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : '';
  const eol = existing.includes('\r\n') ? '\r\n' : '\n';
  const existingSet = new Set(existing.split(/\r?\n/).map((l) => l.trim()));
  const missing = linesToAdd.filter((l) => l.trim() && !existingSet.has(l.trim()));
  if (!missing.length && fs.existsSync(filePath)) return false;
  const prefix = existing && !existing.endsWith('\n') ? eol : '';
  fs.writeFileSync(filePath, existing + prefix + missing.join(eol) + eol, 'utf8');
  return true;
}

function copyTree(srcDir, dstDir, force, stats, relBase) {
  fs.mkdirSync(dstDir, { recursive: true });
  for (const ent of fs.readdirSync(srcDir, { withFileTypes: true })) {
    const rel = relBase ? `${relBase}/${ent.name}` : ent.name;
    if (!relBase && SKIP_TOP.has(ent.name)) continue;
    const src = path.join(srcDir, ent.name);
    let dst = path.join(dstDir, ent.name);

    if (ent.isDirectory()) {
      copyTree(src, dst, force, stats, rel);
      continue;
    }

    if (rel === '.gitignore' || rel === '.gitattributes') {
      const lines = fs.readFileSync(src, 'utf8').split(/\r?\n/).filter(Boolean);
      if (appendUniqueLines(dst, lines)) stats.merged.push(rel);
      continue;
    }

    if (rel === 'README.md' && fs.existsSync(dst) && !force) {
      dst = path.join(dstDir, 'STUDIO-README.md');
      fs.copyFileSync(src, dst);
      stats.copied.push('STUDIO-README.md (kept existing README.md)');
      continue;
    }

    if (fs.existsSync(dst) && !force) {
      stats.skipped.push(rel);
      continue;
    }
    fs.copyFileSync(src, dst);
    stats.copied.push(rel);
  }
}

function main() {
  const args = process.argv.slice(2);
  const force = args.includes('--force');
  const targetArg = args.find((a) => !a.startsWith('-'));
  if (!targetArg) {
    console.error('Usage: node tools/install-into.cjs <target-dir> [--force]');
    return 1;
  }
  const targetDir = path.resolve(targetArg);
  fs.mkdirSync(targetDir, { recursive: true });
  const stats = { copied: [], merged: [], skipped: [] };
  copyTree(SRC_ROOT, targetDir, force, stats, '');

  // Enable git hook if target is already a Git repo.
  if (fs.existsSync(path.join(targetDir, '.git'))) {
    try {
      execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: targetDir, stdio: 'ignore' });
      console.log('Enabled git config core.hooksPath .githooks');
    } catch (_) {}
  }

  console.log(`Installed studio into ${targetDir}`);
  console.log(`  copied: ${stats.copied.length} file(s)`);
  if (stats.merged.length) console.log(`  merged: ${stats.merged.join(', ')}`);
  if (stats.skipped.length) console.log(`  skipped existing: ${stats.skipped.join(', ')}`);
  console.log('Next: open your AI agent in that folder and tell it to run BOOTSTRAP.md.');
  return 0;
}

process.exit(main());
