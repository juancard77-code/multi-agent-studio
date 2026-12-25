#!/usr/bin/env node
/**
 * tools/manage-agents.cjs — add, enable, disable, or scale agents & parallel folders.
 *
 * Usage:
 *   node tools/manage-agents.cjs --list
 *   node tools/manage-agents.cjs --enable "<Agent>"
 *   node tools/manage-agents.cjs --disable "<Agent>"
 *   node tools/manage-agents.cjs --add "<Name>" --rule-file "<FILE.md>" --stamp "<Stamp>" [--backup "<Backup>"] [--suffix "-slug"] [--heading "## 🔹 Name"]
 *   node tools/manage-agents.cjs --sync-boards
 *   node tools/manage-agents.cjs --set-mode single-folder|multi-folder [--lead "<Agent>"]
 *   node tools/manage-agents.cjs --spawn-folders
 *   Add --dir <folder> to target a specific repo directory.
 *
 * Plain Node, zero external packages.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { loadConfig, saveConfig, isUpstreamTemplateRemote } = require('./studio-config.cjs');
const BP = require('./board-parse.js');

function parseArgs(argv) {
  const opts = {
    dir: null, list: false, enable: '', disable: '', add: '',
    ruleFile: '', stamp: '', backup: '', suffix: '', heading: '',
    syncBoards: false, setMode: '', lead: '', spawnFolders: false, help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dir') opts.dir = argv[++i] || null;
    else if (a === '--list') opts.list = true;
    else if (a === '--enable') opts.enable = argv[++i] || '';
    else if (a === '--disable') opts.disable = argv[++i] || '';
    else if (a === '--add') opts.add = argv[++i] || '';
    else if (a === '--rule-file') opts.ruleFile = argv[++i] || '';
    else if (a === '--stamp') opts.stamp = argv[++i] || '';
    else if (a === '--backup') opts.backup = argv[++i] || '';
    else if (a === '--suffix') opts.suffix = argv[++i] || '';
    else if (a === '--heading') opts.heading = argv[++i] || '';
    else if (a === '--sync-boards') opts.syncBoards = true;
    else if (a === '--set-mode') opts.setMode = argv[++i] || '';
    else if (a === '--lead') opts.lead = argv[++i] || '';
    else if (a === '--spawn-folders') opts.spawnFolders = true;
    else if (a === '--help' || a === '-h') opts.help = true;
  }
  return opts;
}

function starterRuleContent(agentName, agentCfg, projectName) {
  const stamps = (agentCfg.stamps || []).map((s) => `- \`⚙️ ${s}\``).join('\n') || '- (set in `studio.json`)';
  return `# ${agentCfg.ruleFile} — ${agentName} Rules

> **FIRST-RUN CHECK:** Read \`studio.json\`. If \`"initialized": false\`, run \`BOOTSTRAP.md\` (using \`docs/MODEL-PLAYBOOK.md\`) before starting project work.

Your board tag is **\`[${agentName}]\`** on **${projectName || 'this project'}**. Shared rules (cards, markers, claiming, syncing, closing, and keeping context light) live once in \`TEAM.md\`. Point to \`TEAM.md\` instead of duplicating rules here.

## Startup
1. Run \`sh tools/session-start.sh\` (Windows Git Bash: \`"C:\\Program Files\\Git\\bin\\sh.exe" tools/session-start.sh\`).
2. Read the briefing. If no task was named, ask what the user wants to work on without pitching cards from the board.
3. Check \`node tools/query.cjs status\` or \`node tools/query.cjs card <number>\` before reading large files.

## Allowed Stamps (\`studio.json\`)
${stamps}

## Role & Guardrails
- Commit only your own files by explicit path (\`git add -- "path"\` then \`git commit -m "…" -- "path"\`).
- Run the project's checks before committing (\`studio.json\` \`project.checkCommand\`).
- Never edit another agent's owned rule files (\`.githooks/pre-commit\` enforces this in multi-folder mode).
`;
}

function syncBacklog(rootDir, cfg) {
  const backlogPath = path.join(rootDir, 'BACKLOG.md');
  if (!fs.existsSync(backlogPath)) return false;
  const raw = fs.readFileSync(backlogPath, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const lines = raw.split(/\r?\n/);

  // Split into sections by `## `
  const headerLines = [];
  const sections = [];
  let cur = null;
  for (const line of lines) {
    if (/^##\s+/.test(line)) {
      cur = { heading: line.trim(), lines: [] };
      sections.push(cur);
    } else if (/^%%\s*kanban:settings/.test(line)) {
      cur = { heading: '__FOOTER__', lines: [line] };
      sections.push(cur);
    } else if (!cur) {
      headerLines.push(line);
    } else {
      cur.lines.push(line);
    }
  }

  const enabled = Object.entries(cfg.agents).filter(([, v]) => v && v.enabled);
  const disabledHeadings = new Set(
    Object.values(cfg.agents)
      .filter((v) => v && !v.enabled && v.backlogHeading)
      .map((v) => v.backlogHeading.trim())
  );

  // Remove empty sections belonging to disabled agents
  const kept = [];
  for (const sec of sections) {
    if (disabledHeadings.has(sec.heading)) {
      const hasCards = sec.lines.some((l) => /^\s*-\s*\[[ xX]\]/.test(l));
      if (!hasCards) continue;
    }
    kept.push(sec);
  }

  // Ensure each enabled agent heading exists before Legend / Footer
  const existingHeadings = new Set(kept.map((s) => s.heading));
  const insertAt = kept.findIndex((s) => /^##\s+(?:📖\s*)?Legend/i.test(s.heading) || s.heading === '__FOOTER__');
  const toInsert = [];
  for (const [name, a] of enabled) {
    const h = (a.backlogHeading || `## 🔹 ${name}`).trim();
    if (!existingHeadings.has(h)) {
      toInsert.push({ heading: h, lines: [''] });
      existingHeadings.add(h);
    }
  }
  if (toInsert.length) {
    if (insertAt >= 0) kept.splice(insertAt, 0, ...toInsert);
    else kept.push(...toInsert);
  }

  const outLines = [...headerLines];
  for (const sec of kept) {
    if (sec.heading === '__FOOTER__') {
      outLines.push(...sec.lines);
    } else {
      outLines.push(sec.heading, ...sec.lines);
    }
  }
  fs.writeFileSync(backlogPath, outLines.join(eol), 'utf8');
  return true;
}

function hasOpenCardsForAgent(rootDir, agentName) {
  const hits = [];
  for (const rel of ['MAIN-BOARD.md', 'BACKLOG.md', 'LATER.md']) {
    const p = path.join(rootDir, rel);
    if (!fs.existsSync(p)) continue;
    const parsed = BP.parseBoardMarkdown(fs.readFileSync(p, 'utf8'), rel);
    for (const c of parsed.cards) {
      if (!c.isDone && c.agent === agentName) hits.push(`${c.id || '(no id)'} (${rel})`);
    }
  }
  return hits;
}

function spawnFolders(rootDir, cfg) {
  const parent = path.dirname(rootDir);
  const slug = (cfg.project && cfg.project.slug) || path.basename(rootDir);
  let remoteUrl = '';
  try {
    remoteUrl = execFileSync('git', ['config', '--get', 'remote.origin.url'], {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['pipe', 'pipe', 'pipe'],
    }).trim();
  } catch (_) {}
  const useRemote = remoteUrl && !isUpstreamTemplateRemote(cfg, remoteUrl);
  const cloneSource = useRemote ? remoteUrl : rootDir;

  cfg.workflow.mode = 'multi-folder';
  saveConfig(rootDir, cfg);

  const enabled = Object.entries(cfg.agents).filter(([, v]) => v && v.enabled);
  const results = [];
  for (const [name, a] of enabled) {
    if (!a.folderSuffix) {
      results.push(`[${name}] uses primary folder: ${rootDir}`);
      continue;
    }
    const dest = path.join(parent, `${slug}${a.folderSuffix}`);
    if (fs.existsSync(dest)) {
      results.push(`[${name}] already exists: ${dest}`);
      continue;
    }
    execFileSync('git', ['clone', cloneSource, dest], { stdio: 'inherit' });
    execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { cwd: dest, stdio: 'inherit' });
    results.push(`[${name}] created sibling clone: ${dest}`);
  }
  return results;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log('Usage: node tools/manage-agents.cjs --list | --enable "<Agent>" | --disable "<Agent>" | --add "<Name>" --rule-file "<FILE.md>" --stamp "<Stamp>" | --sync-boards | --set-mode single-folder|multi-folder [--lead "<Agent>"] | --spawn-folders');
    return 0;
  }

  const rootDir = opts.dir ? path.resolve(opts.dir) : path.resolve(__dirname, '..');
  const cfg = loadConfig(rootDir);

  if (opts.list) {
    console.log(`Mode: ${cfg.workflow.mode} · Lead: ${cfg.workflow.leadAgent}`);
    for (const [name, a] of Object.entries(cfg.agents)) {
      console.log(`  ${a.enabled ? 'ENABLED ' : 'disabled'} [${name}] rule=${a.ruleFile} suffix="${a.folderSuffix || ''}" stamps=${(a.stamps || []).join(', ')}`);
    }
    return 0;
  }

  if (opts.enable) {
    if (!cfg.agents[opts.enable]) {
      console.error(`Unknown agent "${opts.enable}". Use --add to register a custom agent.`);
      return 1;
    }
    cfg.agents[opts.enable].enabled = true;
    saveConfig(rootDir, cfg);
    const rulePath = path.join(rootDir, cfg.agents[opts.enable].ruleFile);
    if (!fs.existsSync(rulePath)) {
      fs.writeFileSync(rulePath, starterRuleContent(opts.enable, cfg.agents[opts.enable], cfg.project.name), 'utf8');
      console.log(`Created ${cfg.agents[opts.enable].ruleFile}`);
    }
    syncBacklog(rootDir, cfg);
    console.log(`Enabled [${opts.enable}] and synced BACKLOG.md.`);
    return 0;
  }

  if (opts.disable) {
    if (!cfg.agents[opts.disable]) {
      console.error(`Unknown agent "${opts.disable}".`);
      return 1;
    }
    const open = hasOpenCardsForAgent(rootDir, opts.disable);
    if (open.length) {
      console.error(`Cannot disable [${opts.disable}] — open cards remain: ${open.join(', ')}`);
      return 1;
    }
    cfg.agents[opts.disable].enabled = false;
    saveConfig(rootDir, cfg);
    syncBacklog(rootDir, cfg);
    console.log(`Disabled [${opts.disable}] and synced BACKLOG.md.`);
    return 0;
  }

  if (opts.add) {
    if (!opts.ruleFile || !opts.stamp) {
      console.error('--add requires --rule-file "<FILE.md>" and --stamp "<Stamp>".');
      return 1;
    }
    const slug = opts.add.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const stamps = [opts.stamp];
    if (opts.backup) stamps.push(`${opts.stamp} (backup: ${opts.backup})`);
    cfg.agents[opts.add] = {
      enabled: true,
      ruleFile: opts.ruleFile,
      ownedPaths: [opts.ruleFile],
      folderSuffix: opts.suffix || `-${slug}`,
      backlogHeading: opts.heading || `## 🔹 ${opts.add}`,
      stamps,
      helpers: [],
    };
    saveConfig(rootDir, cfg);
    const rulePath = path.join(rootDir, opts.ruleFile);
    if (!fs.existsSync(rulePath)) {
      fs.writeFileSync(rulePath, starterRuleContent(opts.add, cfg.agents[opts.add], cfg.project.name), 'utf8');
      console.log(`Created ${opts.ruleFile}`);
    }
    syncBacklog(rootDir, cfg);
    console.log(`Added & enabled [${opts.add}] and synced BACKLOG.md.`);
    return 0;
  }

  if (opts.syncBoards) {
    syncBacklog(rootDir, cfg);
    console.log('Synced BACKLOG.md sections with enabled agents in studio.json.');
    return 0;
  }

  if (opts.setMode) {
    if (opts.setMode !== 'single-folder' && opts.setMode !== 'multi-folder') {
      console.error('Mode must be "single-folder" or "multi-folder".');
      return 1;
    }
    cfg.workflow.mode = opts.setMode;
    if (opts.lead) {
      if (!cfg.agents[opts.lead]) {
        console.error(`Unknown lead agent "${opts.lead}".`);
        return 1;
      }
      cfg.workflow.leadAgent = opts.lead;
    }
    saveConfig(rootDir, cfg);
    console.log(`Updated workflow mode to ${cfg.workflow.mode} (lead: ${cfg.workflow.leadAgent}).`);
    return 0;
  }

  if (opts.spawnFolders) {
    const lines = spawnFolders(rootDir, cfg);
    lines.forEach((l) => console.log(l));
    return 0;
  }

  console.log('Nothing to do. Run with --help for options.');
  return 0;
}

process.exit(main());
