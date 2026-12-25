// tools/board-parse.js
// Universal UMD parser for MAIN-BOARD.md, BACKLOG.md, RECURRING.md, LATER.md,
// and PROGRESS-MAP.md. Works in both Node.js (require) and browsers (<script>).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.BoardParse = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BOARD_FILES = ['MAIN-BOARD.md', 'BACKLOG.md', 'RECURRING.md', 'LATER.md'];
  const ALL_BOARD_FILES = ['MAIN-BOARD.md', 'BACKLOG.md', 'RECURRING.md', 'LATER.md'];
  const LEGEND_COLUMN_RE = /^(?:📖\s*)?(Legend|How this board works|How a review works)/i;

  function stripBackticks(str) {
    return String(str || '').replace(/`[^`]*`/g, '');
  }

  function stripFormatting(str) {
    return String(str || '')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function formatId(numStr) {
    const clean = String(numStr || '').replace(/[^0-9]/g, '');
    if (!clean) return '';
    return '#' + (clean.length < 3 ? clean.padStart(3, '0') : clean);
  }

  function localMarkers(clean) {
    if (!/🖥️|\bRun locally\b|\bPC only\b|\bMac only\b/i.test(clean)) return [];
    const out = ['local'];
    if (/\bMac only\b/i.test(clean)) out.push('local-mac');
    else if (/\bPC only\b/i.test(clean)) out.push('local-pc');
    return out;
  }

  function extractAllModelStamps(text) {
    const clean = stripBackticks(text);
    const re = /(No\s+)?(?:⚙️|⚙)\s*([A-Za-z0-9][A-Za-z0-9 .+/_-]*?)(?:\s*\(backup:\s*([^)]+)\))?(?=\s*(?:\||·|\*\*|$|—|–|🔒|👀|⏳|🏷️|🖥️))/gu;
    const stamps = [];
    let m;
    while ((m = re.exec(clean)) !== null) {
      if (m[1]) continue;
      const primary = m[2].replace(/\s+/g, ' ').trim();
      const backup = m[3] ? m[3].replace(/\s+/g, ' ').trim() : '';
      if (!primary) continue;
      const display = backup ? `${primary} (backup: ${backup})` : primary;
      stamps.push({
        primary,
        backup,
        display,
        index: m.index,
        length: m[0].length,
      });
    }
    return stamps;
  }

  function extractModelStamp(text) {
    const list = extractAllModelStamps(text);
    return list.length ? list[0] : null;
  }

  function splitAtDepthZero(str, delimRe) {
    const parts = [];
    let cur = '';
    let depth = 0;
    let inTick = false;
    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (ch === '`') {
        inTick = !inTick;
        cur += ch;
        continue;
      }
      if (!inTick) {
        if (ch === '(') depth++;
        else if (ch === ')' && depth > 0) depth--;
        else if (depth === 0 && delimRe.test(ch)) {
          if (cur.trim()) parts.push(cur.trim());
          cur = '';
          continue;
        }
      }
      cur += ch;
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
  }

  const STAGE_LIST_REOPEN_RE = /^\*\*\s*·\s*(?:✅|⬜|🔁|✖️?|❌)\s*[1-9]/u;
  function findStageListContinuation(raw, pos) {
    let j = pos + 2;
    while (j < raw.length && /\s/.test(raw[j])) j++;
    let note = '';
    if (raw[j] === '(') {
      let depth = 0;
      let inTick = false;
      let close = -1;
      for (let k = j; k < raw.length; k++) {
        const ch = raw[k];
        if (ch === '`') { inTick = !inTick; continue; }
        if (inTick) continue;
        if (ch === '(') depth++;
        else if (ch === ')') {
          depth--;
          if (depth === 0) { close = k; break; }
        }
      }
      if (close === -1) return null;
      note = raw.slice(j + 1, close).trim();
      j = close + 1;
      while (j < raw.length && /\s/.test(raw[j])) j++;
    }
    if (!STAGE_LIST_REOPEN_RE.test(raw.slice(j, j + 12))) return null;
    return { note, reopen: j + 2 };
  }

  function extractStages(raw) {
    let idx = -1;
    let tick = false;
    for (let i = 0; i < raw.length; i++) {
      if (raw[i] === '`') { tick = !tick; continue; }
      if (!tick && raw.startsWith('**Stages:', i)) { idx = i; break; }
    }
    if (idx === -1) return { stages: [], summary: { total: 0, done: 0, open: 0, blocked: 0 }, end: -1 };
    let depth = 0;
    let inTick = false;
    let end = -1;
    let inner = '';
    let segStart = idx + 9;
    for (let i = idx + 9; i < raw.length - 1; i++) {
      const ch = raw[i];
      if (ch === '`') { inTick = !inTick; continue; }
      if (inTick) continue;
      if (ch === '(') depth++;
      else if (ch === ')' && depth > 0) depth--;
      else if (depth === 0 && ch === '*' && raw[i + 1] === '*') {
        inner += raw.slice(segStart, i);
        const cont = findStageListContinuation(raw, i);
        if (cont) {
          if (cont.note) inner += ` (${cont.note})`;
          inner += ' · ';
          segStart = cont.reopen;
          i = cont.reopen - 1;
          continue;
        }
        end = i + 2;
        break;
      }
    }
    if (end === -1) return { stages: [], summary: { total: 0, done: 0, open: 0, blocked: 0 }, end: -1 };

    const chunks = splitAtDepthZero(inner, /·|;/);
    const stages = [];
    for (const chunk of chunks) {
      const m = chunk.match(/^(✅|⬜|🔁|✖️?|❌)\s*(\d+)\s*(.*)$/u);
      if (!m) continue;
      const icon = m[1];
      const num = parseInt(m[2], 10);
      const rest = m[3].trim();
      const status = icon === '✅' ? 'done' : (icon === '🔁' ? 'retry' : (/^✖|^❌/.test(icon) ? 'dropped' : 'open'));
      const stamp = extractModelStamp(rest);
      const needsModel = /🏷️?\s*needs model:/iu.test(stripBackticks(rest));
      stages.push({ num, status, icon, label: rest, stamp, needsModel });
    }
    const done = stages.filter((s) => s.status === 'done').length;
    const open = stages.filter((s) => s.status === 'open' || s.status === 'retry').length;
    const blocked = stages.filter((s) => /⛔/.test(s.label)).length;
    return { stages, summary: { total: stages.length, done, open, blocked }, end };
  }

  function extractClaim(raw) {
    const clean = stripBackticks(raw);
    const m = clean.match(/(?:\||·|\*\*)\s*🔒\s*([^|·*\n]+)/u) || clean.match(/🔒\s*([^|·*\n]+)/u);
    if (!m) return '';
    return m[1].trim();
  }

  function parseCardLine(rawLine, fileName, column, lineNumber) {
    const m = rawLine.match(/^\s*-\s*\[([ xX])\]\s*(.*)$/);
    if (!m) return null;
    const isDone = m[1] !== ' ';
    const raw = m[2].trim();

    let agent = 'Unassigned';
    let id = '';
    let title = raw;
    let rest = '';

    // Support: **[Agent] #001 Title ...** or [Agent] #001 Title ...
    const boldHead = raw.match(/^\*\*(?:\[([^\]]+)\]\s*)?(?:#(\d+)\s*)?([^*]+?)\*\*\s*(?:—|--|-|·|\|)?\s*(.*)$/);
    const plainHead = raw.match(/^(?:\[([^\]]+)\]\s*)?(?:#(\d+)\s*)?(.*)$/);

    if (boldHead) {
      if (boldHead[1]) agent = boldHead[1].trim();
      if (boldHead[2]) id = formatId(boldHead[2]);
      title = boldHead[3].trim();
      rest = boldHead[4] || '';
    } else if (plainHead) {
      if (plainHead[1]) agent = plainHead[1].trim();
      if (plainHead[2]) id = formatId(plainHead[2]);
      title = plainHead[3].trim();
      rest = '';
    }

    // If #NNN was inside title or raw when missed
    if (!id) {
      const idMatch = title.match(/^#(\d+)\b\s*(.*)$/);
      if (idMatch) {
        id = formatId(idMatch[1]);
        title = idMatch[2].trim();
      }
    }

    const claimedBy = extractClaim(raw);
    const cleanTitle = stripFormatting(title.split(' | 🔒')[0]);
    const cleanFull = stripBackticks(raw);
    const stamp = extractModelStamp(raw);
    const needsModel = /🏷️?\s*needs model:/iu.test(cleanFull);
    const hasDecision = /🗣️/.test(cleanFull);
    const hasReview = /⏳\s*review:/i.test(cleanFull);
    const blockedMatch = cleanFull.match(/⛔\s*after:\s*([^|·*]+)/i);
    const watchMatch = cleanFull.match(/👀\s*watch:\s*([^|·*]+)/i);
    const local = localMarkers(cleanFull);
    const { stages, summary: stageSummary } = extractStages(raw);

    let preview = stripFormatting(rest)
      .replace(/🔒\s*[^|·]+/gu, '')
      .replace(/⚙️\s*[^|·]+/gu, '')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      board: fileName,
      column,
      lineNumber,
      lineLength: rawLine.length,
      isDone,
      agent,
      id,
      title: cleanTitle,
      preview,
      raw,
      claimedBy,
      modelStamp: stamp,
      modelDisplay: stamp ? stamp.display : '',
      needsModel,
      hasDecision,
      hasReview,
      blockedBy: blockedMatch ? blockedMatch[1].trim() : '',
      watch: watchMatch ? watchMatch[1].trim() : '',
      local,
      stages,
      stageSummary,
    };
  }

  function parseRecurringMarkdown(text, fileName) {
    const cards = [];
    const lines = String(text || '').split(/\r?\n/);
    let inActive = false;
    let column = 'Active Studio Cadence';
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (/^##\s+/.test(t)) {
        inActive = /Active/i.test(t) && !/Future|Inactive/i.test(t);
        column = t.replace(/^##\s+/, '').trim();
        continue;
      }
      if (!inActive || !t.startsWith('|')) continue;
      const cells = t.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
      if (cells.length < 5) continue;
      if (/^[-:\s]+$/.test(cells[0]) || /^Series$/i.test(stripFormatting(cells[0]))) continue;
      const title = stripFormatting(cells[0]);
      const cadence = stripFormatting(cells[1]);
      const ownerCell = cells[2];
      const nextCell = cells[4];
      const agentMatch = ownerCell.match(/\[([^\]]+)\]/);
      const idMatch = nextCell.match(/#(\d+)/);
      if (!idMatch) continue;
      const stamp = extractModelStamp(ownerCell);
      cards.push({
        board: fileName || 'RECURRING.md',
        column,
        lineNumber: i + 1,
        lineLength: lines[i].length,
        isDone: false,
        isRecurring: true,
        agent: agentMatch ? agentMatch[1].trim() : 'Unassigned',
        id: formatId(idMatch[1]),
        title,
        preview: `${cadence} · ${stripFormatting(nextCell)}`,
        raw: t,
        claimedBy: '',
        modelStamp: stamp,
        modelDisplay: stamp ? stamp.display : '',
        needsModel: /🏷️?\s*needs model:/iu.test(stripBackticks(ownerCell)),
        hasDecision: false,
        hasReview: false,
        blockedBy: '',
        watch: '',
        local: localMarkers(stripBackticks(ownerCell)),
        stages: [],
        stageSummary: { total: 0, done: 0, open: 0, blocked: 0 },
      });
    }
    return { cards, columns: cards.length ? [column] : [] };
  }

  function parseBoardMarkdown(text, fileName) {
    if (String(fileName || '').toLowerCase() === 'recurring.md') {
      return parseRecurringMarkdown(text, fileName);
    }
    const lines = String(text || '').split(/\r?\n/);
    const cards = [];
    const columns = [];
    let currentCol = 'Header';
    let inFooter = false;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^%%\s*kanban:settings/.test(line)) {
        inFooter = true;
        continue;
      }
      if (inFooter) continue;
      const colMatch = line.match(/^##\s+(.*)$/);
      if (colMatch) {
        currentCol = colMatch[1].trim();
        if (!LEGEND_COLUMN_RE.test(currentCol) && !columns.includes(currentCol)) {
          columns.push(currentCol);
        }
        continue;
      }
      if (LEGEND_COLUMN_RE.test(currentCol)) continue;
      if (/^\s*-\s*\[[ xX]\]/.test(line)) {
        const card = parseCardLine(line, fileName || 'MAIN-BOARD.md', currentCol, i + 1);
        if (card) cards.push(card);
      }
    }
    return { cards, columns };
  }

  function parseAllBoards(rawMap) {
    const activeCards = [];
    const byBoard = {};
    for (const fileName of Object.keys(rawMap || {})) {
      const parsed = parseBoardMarkdown(rawMap[fileName], fileName);
      byBoard[fileName] = parsed;
      for (const c of parsed.cards) activeCards.push(c);
    }
    return { activeCards, byBoard };
  }

  function parseCardNums(str) {
    return (String(str || '').match(/#\d+/g) || []).map((s) => parseInt(s.slice(1), 10)).filter(Number.isFinite);
  }

  function parseLanes(text) {
    const lines = String(text || '').split(/\r?\n/);
    const lanes = [];
    let cur = null;
    for (const line of lines) {
      const h = line.match(/^###\s+(.*)$/);
      if (h) {
        cur = {
          name: h[1].trim(),
          epic: '',
          runsOn: '',
          oneAtATime: false,
          order: [],
          cards: [],
          waiting: [],
          matches: [],
          columns: [],
        };
        lanes.push(cur);
        continue;
      }
      if (!cur) continue;
      const kv = line.match(/^\s*-\s*\*\*([^*:]+):\*\*\s*(.*)$/);
      if (!kv) continue;
      const key = kv[1].trim().toLowerCase();
      const val = kv[2].trim();
      if (key === 'epic') {
        const link = val.match(/\(([^)]+)\)/);
        cur.epic = link ? link[1] : val;
      } else if (key === 'runs on') {
        cur.runsOn = val;
      } else if (key === 'one at a time') {
        cur.oneAtATime = /^yes\b/i.test(val);
      } else if (key === 'order') {
        cur.order = parseCardNums(val);
      } else if (key === 'cards') {
        cur.cards = parseCardNums(val);
      } else if (key === 'waiting for a place') {
        cur.waiting = parseCardNums(val);
      } else if (key === 'match') {
        const quoted = val.match(/`([^`]+)`/g);
        if (quoted) cur.matches.push(...quoted.map((q) => q.slice(1, -1)));
        else if (val) cur.matches.push(val);
      } else if (key === 'column') {
        const quoted = val.match(/`([^`]+)`/g);
        if (quoted) cur.columns.push(...quoted.map((q) => q.slice(1, -1)));
        else if (val) cur.columns.push(val);
      }
    }
    return lanes;
  }

  function laneFinder(lanes) {
    const byNum = new Map();
    lanes.forEach((l, i) => {
      for (const n of [...l.order, ...l.cards, ...l.waiting]) {
        if (!byNum.has(n)) byNum.set(n, i);
      }
    });
    return function findLane(card) {
      if (!card) return -1;
      const n = parseInt(String(card.id || '').replace(/[^0-9]/g, ''), 10);
      if (Number.isFinite(n) && byNum.has(n)) return byNum.get(n);
      for (let i = 0; i < lanes.length; i++) {
        for (const col of lanes[i].columns) {
          if (card.column && card.column.toLowerCase().includes(col.toLowerCase())) return i;
        }
        for (const pat of lanes[i].matches) {
          if (card.title && card.title.toLowerCase().includes(pat.toLowerCase())) return i;
        }
      }
      return -1;
    };
  }

  return {
    BOARD_FILES,
    ALL_BOARD_FILES,
    LEGEND_COLUMN_RE,
    stripBackticks,
    stripFormatting,
    formatId,
    localMarkers,
    extractAllModelStamps,
    extractModelStamp,
    extractStages,
    parseCardLine,
    parseRecurringMarkdown,
    parseBoardMarkdown,
    parseAllBoards,
    parseLanes,
    laneFinder,
  };
});
