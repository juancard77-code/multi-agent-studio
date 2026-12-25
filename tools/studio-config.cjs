#!/usr/bin/env node
/**
 * tools/studio-config.cjs — shared config loader for Multi-Agent Card Studio.
 * Zero external dependencies. Reads studio.json from the given project root.
 */
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_CONFIG = {
  schemaVersion: 1,
  initialized: false,
  templateRepoSlug: 'multi-agent-studio',
  project: {
    name: 'My Project',
    slug: 'my-project',
    summary: 'Uninitialized studio — open your AI agent and follow BOOTSTRAP.md.',
    truthDoc: 'PROJECT-RULES.md',
    checkCommand: 'node tools/board-check.cjs && node tools/tidy-check.cjs && node tools/progress-map.cjs --check',
  },
  workflow: {
    mode: 'single-folder',
    leadAgent: 'Antigravity',
    maxOpenCardChars: 400,
    maxClaimedCardChars: 450,
    recentlyCompletedLimit: 10,
  },
  agents: {
    Antigravity: {
      enabled: true,
      ruleFile: 'GEMINI.md',
      ownedPaths: ['GEMINI.md', '.gemini/', '.agents/'],
      folderSuffix: '-antigravity',
      backlogHeading: '## 🛠️ Antigravity',
      stamps: [
        'Carbon Orchestrator',
        'Carbon Orchestrator (backup: Neon Orchestrator)',
        'Carbon Orchestrator (backup: Opus)',
        'Neon Orchestrator',
        'Neon Orchestrator (backup: Carbon Orchestrator)',
        'Neon Orchestrator (backup: Sol)',
      ],
      helpers: ['Helium'],
    },
    'Main Claude': {
      enabled: false,
      ruleFile: 'CLAUDE.md',
      ownedPaths: ['CLAUDE.md', '.claude/'],
      folderSuffix: '',
      backlogHeading: '## 🧠 Main Claude',
      stamps: [
        'Opus',
        'Opus (backup: Carbon Orchestrator)',
        'Opus (backup: Sol)',
        'Fable (backup: Opus)',
      ],
      helpers: ['Sonnet', 'Haiku'],
    },
    Codex: {
      enabled: false,
      ruleFile: 'AGENTS.md',
      ownedPaths: ['AGENTS.md', '.codex/'],
      folderSuffix: '-codex',
      backlogHeading: '## 🤖 Codex',
      stamps: [
        'Astra',
        'Astra (backup: Sol)',
        'Astra (backup: Opus)',
        'Sol',
        'Sol (backup: Astra)',
        'Sol (backup: Neon Orchestrator)',
      ],
      helpers: ['Terra'],
    },
    Grok: {
      enabled: false,
      ruleFile: 'GROK.md',
      ownedPaths: ['GROK.md', '.cursor/'],
      folderSuffix: '-grok',
      backlogHeading: '## ⚡ Grok',
      stamps: [
        'Grok 4.7',
        'Grok 4.7 (backup: Neon Orchestrator)',
        'Grok 4.7 (backup: Sol)',
      ],
      helpers: [],
    },
  },
  recurringLocks: [],
};

function mergeConfig(parsed) {
  const base = JSON.parse(JSON.stringify(DEFAULT_CONFIG));
  if (!parsed || typeof parsed !== 'object') return base;
  return {
    schemaVersion: parsed.schemaVersion || base.schemaVersion,
    initialized: Boolean(parsed.initialized),
    templateRepoSlug: parsed.templateRepoSlug || base.templateRepoSlug,
    project: Object.assign({}, base.project, parsed.project || {}),
    workflow: Object.assign({}, base.workflow, parsed.workflow || {}),
    agents: parsed.agents && typeof parsed.agents === 'object' ? parsed.agents : base.agents,
    recurringLocks: Array.isArray(parsed.recurringLocks) ? parsed.recurringLocks : [],
  };
}

function loadConfig(rootDir) {
  const baseDir = rootDir ? path.resolve(rootDir) : path.resolve(__dirname, '..');
  const cfgPath = path.join(baseDir, 'studio.json');
  if (!fs.existsSync(cfgPath)) return mergeConfig(null);
  try {
    const raw = fs.readFileSync(cfgPath, 'utf8').replace(/^\uFEFF/, '');
    return mergeConfig(JSON.parse(raw));
  } catch (err) {
    throw new Error(`Invalid studio.json at ${cfgPath}: ${err.message}`);
  }
}

function saveConfig(rootDir, cfg) {
  const baseDir = rootDir ? path.resolve(rootDir) : path.resolve(__dirname, '..');
  const cfgPath = path.join(baseDir, 'studio.json');
  fs.writeFileSync(cfgPath, JSON.stringify(cfg, null, 2) + '\n', 'utf8');
  return cfgPath;
}

function getEnabledAgents(cfg) {
  const agents = (cfg && cfg.agents) || {};
  return Object.keys(agents)
    .filter((name) => agents[name] && agents[name].enabled)
    .map((name) => Object.assign({ name }, agents[name]));
}

function getAllAgents(cfg) {
  const agents = (cfg && cfg.agents) || {};
  return Object.keys(agents).map((name) => Object.assign({ name }, agents[name]));
}

function getValidTags(cfg) {
  const tags = new Set();
  for (const a of getEnabledAgents(cfg)) {
    tags.add(a.name);
  }
  tags.add('User');
  return tags;
}

function getAllowedStamps(cfg, includeDisabled) {
  const map = {};
  const list = includeDisabled ? getAllAgents(cfg) : getEnabledAgents(cfg);
  for (const a of list) {
    map[a.name] = Array.isArray(a.stamps) ? a.stamps.slice() : [];
  }
  return map;
}

function isUpstreamTemplateRemote(cfg, remoteUrl) {
  if (!remoteUrl) return false;
  const slug = (cfg && cfg.templateRepoSlug) || 'multi-agent-studio';
  const escaped = String(slug).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`[/:]${escaped}(?:\\.git)?/?$`, 'i');
  if (!re.test(String(remoteUrl).trim())) return false;
  const projSlug = (cfg && cfg.project && cfg.project.slug) || '';
  return !cfg.initialized || projSlug.toLowerCase() !== slug.toLowerCase();
}

function detectCallerAgent(cfg, topDir, env) {
  const e = env || process.env;
  const agents = (cfg && cfg.agents) || {};
  const lead = (cfg && cfg.workflow && cfg.workflow.leadAgent) || Object.keys(agents)[0] || 'Antigravity';
  const mode = (cfg && cfg.workflow && cfg.workflow.mode) || 'single-folder';

  if (e.STUDIO_AGENT && agents[e.STUDIO_AGENT]) {
    return { agent: e.STUDIO_AGENT, explicit: true, source: 'STUDIO_AGENT' };
  }

  if (topDir && mode === 'multi-folder') {
    const base = path.basename(path.resolve(topDir)).toLowerCase();
    const slug = String((cfg && cfg.project && cfg.project.slug) || '').toLowerCase();
    const suffixed = Object.keys(agents)
      .filter((name) => agents[name] && agents[name].folderSuffix)
      .sort((a, b) => agents[b].folderSuffix.length - agents[a].folderSuffix.length);
    for (const name of suffixed) {
      const suf = String(agents[name].folderSuffix).toLowerCase();
      if (base.endsWith(suf) || (slug && base === `${slug}${suf}`)) {
        return { agent: name, explicit: true, source: 'folder-suffix' };
      }
    }
    const primaryOwner = Object.keys(agents).find(
      (name) => agents[name] && agents[name].enabled && agents[name].folderSuffix === ''
    );
    if (primaryOwner && (!slug || base === slug)) {
      return { agent: primaryOwner, explicit: true, source: 'primary-folder' };
    }
  }

  if (e.CLAUDECODE && agents['Main Claude']) {
    return { agent: 'Main Claude', explicit: true, source: 'CLAUDECODE' };
  }
  if ((e.CODEX_SANDBOX || e.CODEX_THREAD_ID) && agents.Codex) {
    return { agent: 'Codex', explicit: true, source: 'CODEX_ENV' };
  }
  if (e.CURSOR_TRACE_ID && agents.Grok) {
    return { agent: 'Grok', explicit: true, source: 'CURSOR_ENV' };
  }
  if ((e.ANTIGRAVITY_CLI_ALIAS || e.GEMINI_CLI) && agents.Antigravity) {
    return { agent: 'Antigravity', explicit: true, source: 'ANTIGRAVITY_ENV' };
  }

  return { agent: lead, explicit: false, source: 'leadAgent-default' };
}

module.exports = {
  DEFAULT_CONFIG,
  loadConfig,
  saveConfig,
  getEnabledAgents,
  getAllAgents,
  getValidTags,
  getAllowedStamps,
  isUpstreamTemplateRemote,
  detectCallerAgent,
};
