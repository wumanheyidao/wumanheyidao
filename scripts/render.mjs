import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cardShell,
  esc,
  loadPhotoDataUri,
  measureText,
  renderFallbackArt,
  truncateText,
  wrapText,
} from './svg-utils.mjs';
import { FONT_MONO, FONT_SANS, langColor, THEMES } from './themes.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG_PATH = join(ROOT, 'data', 'config.json');
const STATS_PATH = join(ROOT, 'data', 'stats.json');
const PHOTOS_DIR = join(ROOT, 'data', 'photos');
const ASSETS_DIR = join(ROOT, 'assets');
const README_PATH = join(ROOT, 'README.md');

const VARIANTS = [
  { key: 'dark', theme: THEMES.dark, narrow: false, width: 840 },
  { key: 'light', theme: THEMES.light, narrow: false, width: 840 },
  { key: 'narrow-dark', theme: THEMES.dark, narrow: true, width: 400 },
  { key: 'narrow-light', theme: THEMES.light, narrow: true, width: 400 },
];

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parsePinFlag() {
  for (const arg of process.argv.slice(2)) {
    if (arg === '--pin') {
      try {
        return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
      } catch {
        return null;
      }
    }
    if (arg.startsWith('--pin=')) {
      const sha = arg.slice('--pin='.length).trim();
      return sha || null;
    }
  }
  return null;
}

function slugifyRepo(repo) {
  return String(repo || 'work')
    .split('/')
    .pop()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const m = String(iso).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!m) return '—';
  return `${m[1]}.${m[2]}.${m[3]}`;
}

function svgWrap(width, height, defs, body) {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none">`,
    `<defs>${defs}</defs>`,
    body,
    `</svg>`,
  ].join('\n');
}

function pill({ x, y, text, theme, accent = 'cyan', fontSize = 11, height = 22, mono = false, padX = 10 }) {
  const family = mono ? FONT_MONO : FONT_SANS;
  const w = Math.ceil(measureText(text, fontSize, mono) + padX * 2);
  const bg = accent === 'violet' ? theme.tagBgViolet : accent === 'neutral' ? theme.surfacePill : theme.tagBgCyan;
  const border =
    accent === 'violet' ? theme.tagBorderViolet : accent === 'neutral' ? theme.pillBorder : theme.tagBorderCyan;
  const fg =
    accent === 'violet' ? theme.tagTextViolet : accent === 'neutral' ? theme.textSecondary : theme.tagTextCyan;
  const el = `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${height}" rx="${height / 2}" fill="${bg}" stroke="${border}" stroke-width="1" />
      <text x="${x + w / 2}" y="${y + height / 2 + fontSize * 0.35}" text-anchor="middle" font-family="${family}" font-size="${fontSize}" font-weight="500" fill="${fg}">${esc(text)}</text>
    </g>
  `;
  return { el, width: w };
}

function renderSectionLabel(sectionCfg, variant) {
  const { theme, narrow, width, key } = variant;
  const height = narrow ? 38 : 42;
  const accentX = narrow ? 2 : 2;
  const accentGradId = `lbl-${key}-${slugifyRepo(sectionCfg.en)}`;
  const eyebrow = esc(sectionCfg.eyebrow || '');
  const zh = esc(sectionCfg.zh || '');
  const en = esc(sectionCfg.en || '');
  const titleY = narrow ? 30 : 32;

  const defs = `
    <linearGradient id="${accentGradId}" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.accentCyan}" />
      <stop offset="100%" stop-color="${theme.accentViolet}" stop-opacity="0.2" />
    </linearGradient>
  `;

  const zhWidth = measureText(sectionCfg.zh || '', narrow ? 16 : 18);
  const body = `
    <g>
      <text x="${accentX}" y="12" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="1.6" fill="${theme.accentCyan}">${eyebrow}</text>
      <text x="${accentX}" y="${titleY}" font-family="${FONT_SANS}" font-size="${narrow ? 16 : 18}" font-weight="700" fill="${theme.textPrimary}">${zh}</text>
      <text x="${accentX + zhWidth + 10}" y="${titleY - 1}" font-family="${FONT_SANS}" font-size="${narrow ? 12 : 13}" font-weight="500" fill="${theme.textMuted}">·  ${en}</text>
      <line x1="${accentX}" y1="${height - 1}" x2="${width - 2}" y2="${height - 1}" stroke="${theme.divider}" stroke-width="1" />
      <rect x="${accentX}" y="${height - 2}" width="${narrow ? 44 : 68}" height="2" rx="1" fill="url(#${accentGradId})" />
    </g>
  `;
  return svgWrap(width, height, defs, body);
}

function renderHeader(config, stats, variant) {
  const { theme, narrow, width, key } = variant;
  const height = narrow ? 202 : 162;
  const padX = narrow ? 20 : 32;
  const id = `hdr-${key}`;

  const { defs, back } = cardShell({
    id,
    width,
    height,
    radius: narrow ? 16 : 20,
    theme,
    glowA: 'cyan',
    glowB: 'violet',
    glowAPos: { cx: '18%', cy: '8%', r: '58%' },
    glowBPos: { cx: '88%', cy: '88%', r: '56%' },
    showGrid: true,
  });

  const extraDefs = `
    <linearGradient id="${id}-name-grad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.textPrimary}" />
      <stop offset="62%" stop-color="${theme.accentCyan}" />
      <stop offset="100%" stop-color="${theme.accentViolet}" />
    </linearGradient>
    <filter id="${id}-dot-glow" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="2.5" result="b" />
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  `;

  const latestRepo = stats.latestPushedRepo?.name || '';
  const statusText = latestRepo ? `Working on ${latestRepo}` : config.status?.fallback || 'Building cool stuff';
  const reposCount = String(stats.publicRepos ?? (config.works?.length || 0));
  const starsCount = String(stats.totalStars ?? 0);
  const contribCount = String(stats.contributions?.total ?? 0);

  if (!narrow) {
    const statusLabel = truncateText(statusText, 240, 11, true);
    const statusW = Math.ceil(measureText(statusLabel, 11, true) + 38);
    const statusX = width - padX - statusW;
    const statusY = 26;

    const kpiW = 86;
    const kpiH = 54;
    const kpiGap = 10;
    const kpis = [
      { label: 'REPOS', value: reposCount },
      { label: 'STARS', value: starsCount },
      { label: 'YEAR', value: contribCount },
    ];
    const kpiStartX = width - padX - (kpiW * kpis.length + kpiGap * (kpis.length - 1));
    const kpiY = 82;

    const kpiSvg = kpis
      .map((k, i) => {
        const kx = kpiStartX + i * (kpiW + kpiGap);
        return `
          <g>
            <rect x="${kx}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="12" fill="${theme.kpiBg}" stroke="${theme.kpiBorder}" stroke-width="1" />
            <text x="${kx + kpiW / 2}" y="${kpiY + 25}" text-anchor="middle" font-family="${FONT_MONO}" font-size="18" font-weight="700" fill="${i === 2 ? theme.accentCyan : theme.textPrimary}">${esc(k.value)}</text>
            <text x="${kx + kpiW / 2}" y="${kpiY + 42}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" letter-spacing="1.2" fill="${theme.textMuted}">${esc(k.label)}</text>
          </g>
        `;
      })
      .join('');

    const body = `
      ${back}
      <g>
        <text x="${padX}" y="38" font-family="${FONT_MONO}" font-size="11" font-weight="600" letter-spacing="1.5" fill="${theme.accentCyan}">@${esc(config.user)}  ·  DIGITAL WORKBENCH</text>
        <text x="${padX}" y="82" font-family="${FONT_SANS}" font-size="34" font-weight="800" letter-spacing="-0.6" fill="url(#${id}-name-grad)">${esc(config.name || config.user)}</text>
        <text x="${padX}" y="112" font-family="${FONT_SANS}" font-size="14" font-weight="500" fill="${theme.textPrimary}">${esc(truncateText(config.taglineZh, 430, 14))}</text>
        <text x="${padX}" y="133" font-family="${FONT_SANS}" font-size="12" font-weight="400" fill="${theme.textSecondary}">${esc(truncateText(config.taglineEn, 430, 12))}</text>

        <g>
          <rect x="${statusX}" y="${statusY}" width="${statusW}" height="28" rx="14" fill="${theme.surfacePill}" stroke="${theme.pillBorder}" stroke-width="1" />
          <circle cx="${statusX + 14}" cy="${statusY + 14}" r="3.6" fill="${theme.liveDot}" filter="url(#${id}-dot-glow)" />
          <text x="${statusX + 25}" y="${statusY + 18}" font-family="${FONT_MONO}" font-size="11" font-weight="500" fill="${theme.textPrimary}">${esc(statusLabel)}</text>
        </g>

        ${kpiSvg}
      </g>
    `;
    return svgWrap(width, height, defs + extraDefs, body);
  }

  // Narrow mobile header
  const statusLabel = truncateText(statusText, width - padX * 2 - 42, 10.5, true);
  const statusW = Math.min(width - padX * 2, Math.ceil(measureText(statusLabel, 10.5, true) + 36));
  const kpis = [
    { label: 'REPOS', value: reposCount },
    { label: 'STARS', value: starsCount },
    { label: 'CONTRIB', value: contribCount },
  ];
  const kpiGap = 8;
  const kpiW = (width - padX * 2 - kpiGap * 2) / 3;
  const kpiY = 136;

  const kpiSvg = kpis
    .map((k, i) => {
      const kx = padX + i * (kpiW + kpiGap);
      return `
        <g>
          <rect x="${kx}" y="${kpiY}" width="${kpiW}" height="48" rx="10" fill="${theme.kpiBg}" stroke="${theme.kpiBorder}" stroke-width="1" />
          <text x="${kx + kpiW / 2}" y="${kpiY + 23}" text-anchor="middle" font-family="${FONT_MONO}" font-size="16" font-weight="700" fill="${i === 2 ? theme.accentCyan : theme.textPrimary}">${esc(k.value)}</text>
          <text x="${kx + kpiW / 2}" y="${kpiY + 38}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" font-weight="600" letter-spacing="1" fill="${theme.textMuted}">${esc(k.label)}</text>
        </g>
      `;
    })
    .join('');

  const body = `
    ${back}
    <g>
      <text x="${padX}" y="30" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="1.4" fill="${theme.accentCyan}">@${esc(config.user)}</text>
      <text x="${padX}" y="62" font-family="${FONT_SANS}" font-size="26" font-weight="800" letter-spacing="-0.4" fill="url(#${id}-name-grad)">${esc(config.name || config.user)}</text>
      <text x="${padX}" y="86" font-family="${FONT_SANS}" font-size="13" font-weight="500" fill="${theme.textPrimary}">${esc(truncateText(config.taglineZh, width - padX * 2, 13))}</text>

      <g>
        <rect x="${padX}" y="99" width="${statusW}" height="24" rx="12" fill="${theme.surfacePill}" stroke="${theme.pillBorder}" stroke-width="1" />
        <circle cx="${padX + 12}" cy="111" r="3.2" fill="${theme.liveDot}" filter="url(#${id}-dot-glow)" />
        <text x="${padX + 22}" y="115" font-family="${FONT_MONO}" font-size="10.5" font-weight="500" fill="${theme.textPrimary}">${esc(statusLabel)}</text>
      </g>

      ${kpiSvg}
    </g>
  `;
  return svgWrap(width, height, defs + extraDefs, body);
}

function renderWorkCard(work, index, stats, variant) {
  const { theme, narrow, width, key } = variant;
  const height = narrow ? 168 : 154;
  const padX = narrow ? 20 : 28;
  const slug = slugifyRepo(work.repo);
  const id = `work-${slug}-${key}`;
  const isViolet = work.accent === 'violet';
  const accentMain = isViolet ? theme.accentViolet : theme.accentCyan;

  const { defs, back } = cardShell({
    id,
    width,
    height,
    radius: narrow ? 14 : 16,
    theme,
    glowA: isViolet ? 'violet' : 'cyan',
    glowB: isViolet ? 'cyan' : 'violet',
    glowAPos: { cx: '8%', cy: '14%', r: '50%' },
    glowBPos: { cx: '94%', cy: '86%', r: '46%' },
    showGrid: true,
  });

  const live = stats.repos?.[work.repo] || {};
  const language = live.language || work.language || '';
  const lColor = langColor(language, accentMain);
  const stars = live.stars ?? 0;
  const forks = live.forks ?? 0;
  const updated = formatShortDate(live.pushedAt);
  const title = work.title || live.name || work.repo.split('/').pop();
  const zhDesc = work.zh || live.description || 'Repository on GitHub';
  const enDesc = work.en || '';
  const tags = Array.isArray(work.tags) ? work.tags : [];
  const idxText = String(index + 1).padStart(2, '0');

  let tagsSvg = '';
  let tx = padX;
  const tagY = narrow ? 128 : 114;
  for (const tag of tags.slice(0, 4)) {
    const p = pill({
      x: tx,
      y: tagY,
      text: tag,
      theme,
      accent: isViolet ? 'violet' : 'cyan',
      fontSize: narrow ? 10.5 : 11,
      height: 22,
      padX: 10,
    });
    if (tx + p.width > width - padX - (narrow ? 0 : 210)) break;
    tagsSvg += p.el;
    tx += p.width + 8;
  }

  // Right-side arrow icon in a subtle circle
  const arrowCx = width - padX - 15;
  const arrowCy = narrow ? 34 : 38;
  const arrowSvg = `
    <g>
      <circle cx="${arrowCx}" cy="${arrowCy}" r="14" fill="${theme.surfacePill}" stroke="${theme.pillBorder}" stroke-width="1" />
      <path d="M ${arrowCx - 4} ${arrowCy + 4} L ${arrowCx + 4} ${arrowCy - 4} M ${arrowCx - 1} ${arrowCy - 4} L ${arrowCx + 4} ${arrowCy - 4} L ${arrowCx + 4} ${arrowCy + 1}" stroke="${accentMain}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" fill="none" />
    </g>
  `;

  if (!narrow) {
    const descLines = wrapText(zhDesc, width - padX * 2 - 210, 13, 1);
    const enLine = enDesc ? truncateText(enDesc, width - padX * 2 - 210, 11.5) : '';
    const metaRightX = width - padX;
    const body = `
      ${back}
      <g>
        <rect x="${padX}" y="22" width="3" height="32" rx="1.5" fill="${accentMain}" />
        <text x="${padX + 14}" y="35" font-family="${FONT_MONO}" font-size="10" font-weight="600" letter-spacing="1.4" fill="${accentMain}">${esc(idxText)}  ·  ${esc(work.repo)}</text>
        <text x="${padX + 14}" y="56" font-family="${FONT_SANS}" font-size="20" font-weight="750" letter-spacing="-0.3" fill="${theme.textPrimary}">${esc(title)}</text>

        <text x="${padX}" y="80" font-family="${FONT_SANS}" font-size="13" font-weight="500" fill="${theme.textPrimary}">${esc(descLines[0] || '')}</text>
        ${enLine ? `<text x="${padX}" y="99" font-family="${FONT_SANS}" font-size="11.5" font-weight="400" fill="${theme.textMuted}">${esc(enLine)}</text>` : ''}

        ${tagsSvg}
        ${arrowSvg}

        <g font-family="${FONT_MONO}" font-size="11.5" fill="${theme.textSecondary}">
          <text x="${metaRightX}" y="129" text-anchor="end">
            <tspan fill="${lColor}">●</tspan><tspan> ${esc(language || 'Code')}</tspan>
            <tspan fill="${theme.textMuted}">   ·   </tspan>
            <tspan fill="${theme.starColor}">★</tspan><tspan> ${stars}</tspan>
            <tspan fill="${theme.textMuted}">   ·   </tspan>
            <tspan fill="${theme.textMuted}">upd ${esc(updated)}</tspan>
          </text>
        </g>
        ${
          enLine
            ? `<text x="${metaRightX}" y="102" text-anchor="end" font-family="${FONT_MONO}" font-size="10.5" fill="${theme.textMuted}">forks ${forks}</text>`
            : ''
        }
      </g>
    `;
    return svgWrap(width, height, defs, body);
  }

  // Narrow mobile card
  const descLines = wrapText(zhDesc, width - padX * 2, 12.5, 2);
  const body = `
    ${back}
    <g>
      <rect x="${padX}" y="18" width="3" height="28" rx="1.5" fill="${accentMain}" />
      <text x="${padX + 12}" y="29" font-family="${FONT_MONO}" font-size="9.5" font-weight="600" letter-spacing="1.2" fill="${accentMain}">${esc(idxText)} · REPOSITORY</text>
      <text x="${padX + 12}" y="49" font-family="${FONT_SANS}" font-size="18" font-weight="750" fill="${theme.textPrimary}">${esc(truncateText(title, width - padX * 2 - 52, 18))}</text>
      ${arrowSvg}

      <text x="${padX}" y="73" font-family="${FONT_SANS}" font-size="12.5" font-weight="400" fill="${theme.textSecondary}">${esc(descLines[0] || '')}</text>
      ${descLines[1] ? `<text x="${padX}" y="91" font-family="${FONT_SANS}" font-size="12.5" font-weight="400" fill="${theme.textSecondary}">${esc(descLines[1])}</text>` : ''}

      <text x="${padX}" y="114" font-family="${FONT_MONO}" font-size="11" fill="${theme.textSecondary}">
        <tspan fill="${lColor}">●</tspan><tspan> ${esc(language || 'Code')}</tspan>
        <tspan fill="${theme.textMuted}">  ·  </tspan>
        <tspan fill="${theme.starColor}">★</tspan><tspan> ${stars}</tspan>
        <tspan fill="${theme.textMuted}">  ·  </tspan>
        <tspan fill="${theme.textMuted}">${esc(updated)}</tspan>
      </text>

      ${tagsSvg}
    </g>
  `;
  return svgWrap(width, height, defs, body);
}

function groupDaysIntoWeeks(days) {
  if (!days.length) return [];
  const firstDate = new Date(`${days[0].date}T00:00:00Z`);
  const leadPad = firstDate.getUTCDay(); // 0 = Sun
  const padded = [];
  for (let i = 0; i < leadPad; i += 1) padded.push(null);
  for (const d of days) padded.push(d);
  while (padded.length % 7 !== 0) padded.push(null);

  const weeks = [];
  for (let i = 0; i < padded.length; i += 7) {
    weeks.push(padded.slice(i, i + 7));
  }
  return weeks;
}

function renderYearCard(config, stats, variant) {
  const { theme, narrow, width, key } = variant;
  const height = narrow ? 236 : 244;
  const padX = narrow ? 18 : 28;
  const id = `year-${key}`;

  const { defs, back } = cardShell({
    id,
    width,
    height,
    radius: narrow ? 16 : 20,
    theme,
    glowA: 'cyan',
    glowB: 'violet',
    glowAPos: { cx: '20%', cy: '10%', r: '55%' },
    glowBPos: { cx: '84%', cy: '90%', r: '50%' },
    showGrid: true,
  });

  const extraDefs = `
    <filter id="${id}-cell-glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="2.0" result="b" />
      <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
  `;

  const c = stats.contributions || { total: 0, activeDays: 0, bestStreak: 0, currentStreak: 0, days: [] };
  const allWeeks = groupDaysIntoWeeks(c.days || []);
  const maxWeeks = narrow ? 26 : 53;
  const weeks = allWeeks.slice(-maxWeeks);

  const yearCfg = config.year || {};
  const kpis = [
    { label: yearCfg.totalLabel || 'TOTAL', value: String(c.total ?? 0), accent: true },
    { label: yearCfg.activeDaysLabel || 'ACTIVE DAYS', value: `${c.activeDays ?? 0}` },
    { label: yearCfg.bestStreakLabel || 'BEST STREAK', value: `${c.bestStreak ?? 0}d` },
    { label: yearCfg.currentStreakLabel || 'CURRENT', value: `${c.currentStreak ?? 0}d` },
  ];

  // Heatmap geometry
  const dayLabelW = narrow ? 0 : 28;
  const gridLeft = padX + dayLabelW;
  const gridRight = width - padX;
  const availW = gridRight - gridLeft;
  const numCols = Math.max(1, weeks.length);
  const gap = narrow ? 2.6 : 3.0;
  const cell = Math.min(narrow ? 11.2 : 12.0, (availW - gap * (numCols - 1)) / numCols);
  const step = cell + gap;
  const gridTop = narrow ? 104 : 114;
  const gridH = 7 * cell + 6 * gap;

  let monthLabels = '';
  let lastMonth = -1;
  let lastLabelX = -100;
  for (let col = 0; col < weeks.length; col += 1) {
    const firstValid = weeks[col].find(Boolean);
    if (!firstValid) continue;
    const m = Number(firstValid.date.slice(5, 7)) - 1;
    const mx = gridLeft + col * step;
    if (m !== lastMonth && mx - lastLabelX >= (narrow ? 34 : 38)) {
      monthLabels += `<text x="${mx}" y="${gridTop - 8}" font-family="${FONT_MONO}" font-size="${narrow ? 9 : 10}" fill="${theme.textMuted}">${MONTHS_SHORT[m]}</text>`;
      lastLabelX = mx;
      lastMonth = m;
    }
  }

  let dayAxis = '';
  if (!narrow) {
    const axis = [
      { row: 1, label: 'Mon' },
      { row: 3, label: 'Wed' },
      { row: 5, label: 'Fri' },
    ];
    for (const a of axis) {
      dayAxis += `<text x="${padX}" y="${gridTop + a.row * step + cell * 0.78}" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textMuted}">${a.label}</text>`;
    }
  }

  let cellsSvg = '';
  for (let col = 0; col < weeks.length; col += 1) {
    for (let row = 0; row < 7; row += 1) {
      const d = weeks[col][row];
      if (!d) continue;
      const lvl = Math.min(4, Math.max(0, d.level || 0));
      const cx = gridLeft + col * step;
      const cy = gridTop + row * step;
      const fill = theme.heatLevels[lvl];
      const stroke = theme.heatStrokes[lvl];
      const glowAttr = lvl >= 3 && theme.mode === 'dark' ? ` filter="url(#${id}-cell-glow)"` : '';
      cellsSvg += `<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" rx="2.6" fill="${fill}" stroke="${stroke}" stroke-width="0.75"${glowAttr}><title>${esc(d.date)}: ${d.count}</title></rect>`;
    }
  }

  // Legend
  const legendY = gridTop + gridH + (narrow ? 16 : 18);
  const swatchSize = 9.5;
  const swatchGap = 3;
  const legendTotalW = 5 * swatchSize + 4 * swatchGap;
  const legendX = gridRight - legendTotalW - 34;
  let legendSvg = `<text x="${legendX - 8}" y="${legendY + 8}" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textMuted}">${esc(yearCfg.less || 'Less')}</text>`;
  for (let i = 0; i < 5; i += 1) {
    legendSvg += `<rect x="${legendX + i * (swatchSize + swatchGap)}" y="${legendY}" width="${swatchSize}" height="${swatchSize}" rx="2.2" fill="${theme.heatLevels[i]}" stroke="${theme.heatStrokes[i]}" stroke-width="0.7" />`;
  }
  legendSvg += `<text x="${legendX + legendTotalW + 8}" y="${legendY + 8}" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textMuted}">${esc(yearCfg.more || 'More')}</text>`;

  // KPIs row
  const kpiGap = narrow ? 8 : 12;
  const kpiW = narrow ? (width - padX * 2 - kpiGap * 3) / 4 : 112;
  const kpiH = narrow ? 42 : 48;
  const kpiY = narrow ? 46 : 24;
  const kpiStartX = narrow ? padX : width - padX - (kpiW * 4 + kpiGap * 3);

  const kpiSvg = kpis
    .map((k, i) => {
      const kx = kpiStartX + i * (kpiW + kpiGap);
      return `
        <g>
          <rect x="${kx}" y="${kpiY}" width="${kpiW}" height="${kpiH}" rx="10" fill="${theme.kpiBg}" stroke="${theme.kpiBorder}" stroke-width="1" />
          <text x="${kx + kpiW / 2}" y="${kpiY + (narrow ? 20 : 23)}" text-anchor="middle" font-family="${FONT_MONO}" font-size="${narrow ? 13.5 : 16}" font-weight="700" fill="${k.accent ? theme.accentCyan : theme.textPrimary}">${esc(k.value)}</text>
          <text x="${kx + kpiW / 2}" y="${kpiY + (narrow ? 34 : 38)}" text-anchor="middle" font-family="${FONT_MONO}" font-size="${narrow ? 7.8 : 9}" font-weight="600" letter-spacing="${narrow ? 0.4 : 0.9}" fill="${theme.textMuted}">${esc(k.label)}</text>
        </g>
      `;
    })
    .join('');

  const updatedText = `Updated ${stats.updatedAt || '—'} · ${config.timezone || 'UTC'}`;

  const body = `
    ${back}
    <g>
      ${
        narrow
          ? `<text x="${padX}" y="30" font-family="${FONT_SANS}" font-size="14" font-weight="700" fill="${theme.textPrimary}">${esc(yearCfg.title || 'Contribution Activity')}</text>
             <text x="${width - padX}" y="30" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textMuted}">LAST 26W</text>`
          : `<text x="${padX}" y="44" font-family="${FONT_SANS}" font-size="17" font-weight="750" fill="${theme.textPrimary}">${esc(yearCfg.title || 'Contribution Activity')}</text>
             <text x="${padX}" y="64" font-family="${FONT_SANS}" font-size="11.5" fill="${theme.textSecondary}">${esc(yearCfg.subtitle || 'Daily commits, PRs & issues synced automatically')}</text>`
      }

      ${kpiSvg}
      ${monthLabels}
      ${dayAxis}
      ${cellsSvg}

      <text x="${padX}" y="${legendY + 8}" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textMuted}">${esc(truncateText(updatedText, narrow ? 205 : 420, 9.5))}</text>
      ${legendSvg}
    </g>
  `;
  return svgWrap(width, height, defs + extraDefs, body);
}

function renderPhotosCard(config, variant) {
  const { theme, narrow, width, key } = variant;
  const photos = (config.photos || []).slice(0, 4);
  const pad = narrow ? 14 : 18;
  const gap = narrow ? 10 : 12;
  const id = `photos-${key}`;

  // Bento layout:
  // Desktop (840px): Row 1 [wide 510, small 282], Row 2 [small 282, wide 510]
  // Narrow  (400px): 2x2 grid
  const innerW = width - pad * 2;
  let tiles = [];
  let height = 394;

  if (!narrow) {
    const rowH = 172;
    const wideW = Math.round((innerW - gap) * 0.635);
    const smallW = innerW - gap - wideW;
    height = pad * 2 + rowH * 2 + gap;
    tiles = [
      { x: pad, y: pad, w: wideW, h: rowH },
      { x: pad + wideW + gap, y: pad, w: smallW, h: rowH },
      { x: pad, y: pad + rowH + gap, w: smallW, h: rowH },
      { x: pad + smallW + gap, y: pad + rowH + gap, w: wideW, h: rowH },
    ];
  } else {
    const rowH = 128;
    const colW = (innerW - gap) / 2;
    height = pad * 2 + rowH * 2 + gap;
    tiles = [
      { x: pad, y: pad, w: colW, h: rowH },
      { x: pad + colW + gap, y: pad, w: colW, h: rowH },
      { x: pad, y: pad + rowH + gap, w: colW, h: rowH },
      { x: pad + colW + gap, y: pad + rowH + gap, w: colW, h: rowH },
    ];
  }

  const { defs, back } = cardShell({
    id,
    width,
    height,
    radius: narrow ? 16 : 20,
    theme,
    glowA: 'violet',
    glowB: 'cyan',
    glowAPos: { cx: '12%', cy: '10%', r: '48%' },
    glowBPos: { cx: '88%', cy: '90%', r: '48%' },
    showGrid: false,
  });

  let tileDefs = '';
  let tilesSvg = '';

  const fallbackOrder = ['aurora', 'pcb', 'blueprint', 'skyline'];

  for (let i = 0; i < tiles.length; i += 1) {
    const box = tiles[i];
    const item = photos[i] || {
      title: `Frame 0${i + 1}`,
      subtitle: 'Gallery',
      tag: 'VISUAL',
      fallbackArt: fallbackOrder[i % fallbackOrder.length],
    };
    const clipId = `${id}-tile-${i}`;
    tileDefs += `<clipPath id="${clipId}"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="12" /></clipPath>`;

    const photoPath = item.file ? join(PHOTOS_DIR, item.file) : '';
    const dataUri = photoPath ? loadPhotoDataUri(photoPath) : null;

    const artSvg = dataUri
      ? `<image href="${dataUri}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" preserveAspectRatio="xMidYMid slice" />`
      : renderFallbackArt(item.fallbackArt || fallbackOrder[i % 4], box.x, box.y, box.w, box.h, theme, clipId);

    const tagText = String(item.tag || 'GALLERY').toUpperCase();
    const tagW = Math.ceil(measureText(tagText, 9, true) + 16);

    // Glass caption pill bottom-left
    const capH = narrow ? 34 : 38;
    const capY = box.y + box.h - capH - 8;
    const capX = box.x + 8;
    const capMaxW = box.w - 16;
    const titleStr = truncateText(item.title || '', capMaxW - 22, narrow ? 10.5 : 12);
    const subStr = truncateText(item.subtitle || '', capMaxW - 22, narrow ? 9 : 10, true);
    const capW = Math.min(
      capMaxW,
      Math.max(measureText(titleStr, narrow ? 10.5 : 12), measureText(subStr, narrow ? 9 : 10, true)) + 24
    );

    tilesSvg += `
      <g>
        <g clip-path="url(#${clipId})">
          ${artSvg}
          <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" fill="black" fill-opacity="0.06" />
          <g>
            <rect x="${box.x + 8}" y="${box.y + 8}" width="${tagW}" height="18" rx="9" fill="${theme.captionBg}" stroke="${theme.captionBorder}" stroke-width="0.8" />
            <text x="${box.x + 8 + tagW / 2}" y="${box.y + 20}" text-anchor="middle" font-family="${FONT_MONO}" font-size="9" font-weight="600" letter-spacing="0.8" fill="${theme.captionText}">${esc(tagText)}</text>
          </g>
          <g>
            <rect x="${capX}" y="${capY}" width="${capW}" height="${capH}" rx="9" fill="${theme.captionBg}" stroke="${theme.captionBorder}" stroke-width="0.8" />
            <text x="${capX + 10}" y="${capY + (narrow ? 14 : 16)}" font-family="${FONT_SANS}" font-size="${narrow ? 10.5 : 12}" font-weight="650" fill="${theme.captionText}">${esc(titleStr)}</text>
            <text x="${capX + 10}" y="${capY + (narrow ? 27 : 30)}" font-family="${FONT_MONO}" font-size="${narrow ? 8.8 : 9.8}" fill="${theme.captionSub}">${esc(subStr)}</text>
          </g>
        </g>
        <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.h}" rx="12" fill="none" stroke="${theme.border}" stroke-width="1" />
      </g>
    `;
  }

  return svgWrap(width, height, defs + tileDefs, `${back}${tilesSvg}`);
}

function renderFooter(config, stats, variant) {
  const { theme, narrow, width, key } = variant;
  const height = narrow ? 72 : 66;
  const padX = narrow ? 20 : 28;
  const id = `ftr-${key}`;

  const { defs, back } = cardShell({
    id,
    width,
    height,
    radius: narrow ? 14 : 16,
    theme,
    glowA: 'violet',
    glowB: 'cyan',
    glowAPos: { cx: '12%', cy: '50%', r: '45%' },
    glowBPos: { cx: '88%', cy: '50%', r: '45%' },
    showGrid: false,
  });

  const quote = config.footer?.quote || 'Stay curious, keep building.';
  const caption = config.footer?.caption || 'AUTO-UPDATED VIA GITHUB ACTIONS';
  const year = new Date().getFullYear();

  if (!narrow) {
    const body = `
      ${back}
      <g>
        <text x="${padX}" y="38" font-family="${FONT_SANS}" font-size="13.5" font-weight="600" fill="${theme.textPrimary}">“${esc(quote)}”</text>
        <text x="${width - padX}" y="37" text-anchor="end" font-family="${FONT_MONO}" font-size="10" font-weight="500" letter-spacing="1.1" fill="${theme.textMuted}">${esc(caption)}  ·  © ${year} ${esc(config.user)}</text>
      </g>
    `;
    return svgWrap(width, height, defs, body);
  }

  const body = `
    ${back}
    <g>
      <text x="${width / 2}" y="30" text-anchor="middle" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="${theme.textPrimary}">“${esc(truncateText(quote, width - 36, 12.5))}”</text>
      <text x="${width / 2}" y="50" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.2" letter-spacing="0.9" fill="${theme.textMuted}">${esc(caption)} · © ${year}</text>
    </g>
  `;
  return svgWrap(width, height, defs, body);
}

function pictureTag(name, alt, baseUrl) {
  const src = (variant) => `${baseUrl}${name}-${variant}.svg`;
  return [
    `<picture>`,
    `<source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="${src('narrow-dark')}">`,
    `<source media="(max-width: 600px)" srcset="${src('narrow-light')}">`,
    `<source media="(prefers-color-scheme: dark)" srcset="${src('dark')}">`,
    `<img src="${src('light')}" alt="${esc(alt)}" width="100%">`,
    `</picture>`,
  ].join('');
}

function writeAsset(filename, content) {
  writeFileSync(join(ASSETS_DIR, filename), `${content}\n`, 'utf8');
}

function main() {
  const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
  const stats = existsSync(STATS_PATH)
    ? JSON.parse(readFileSync(STATS_PATH, 'utf8'))
    : {
        updatedAt: '—',
        publicRepos: (config.works || []).length,
        totalStars: 0,
        latestPushedRepo: null,
        repos: {},
        contributions: { total: 0, activeDays: 0, bestStreak: 0, currentStreak: 0, days: [] },
      };

  mkdirSync(ASSETS_DIR, { recursive: true });

  const workSlugs = [];
  for (const variant of VARIANTS) {
    if (config.showHeader !== false) {
      writeAsset(`header-${variant.key}.svg`, renderHeader(config, stats, variant));
    }

    writeAsset(`label-works-${variant.key}.svg`, renderSectionLabel(config.labels.works, variant));
    (config.works || []).forEach((w, idx) => {
      const slug = slugifyRepo(w.repo);
      if (variant.key === 'dark') workSlugs.push({ slug, repo: w.repo, title: w.title || slug });
      writeAsset(`work-${slug}-${variant.key}.svg`, renderWorkCard(w, idx, stats, variant));
    });

    writeAsset(`label-year-${variant.key}.svg`, renderSectionLabel(config.labels.year, variant));
    writeAsset(`year-${variant.key}.svg`, renderYearCard(config, stats, variant));

    writeAsset(`label-photos-${variant.key}.svg`, renderSectionLabel(config.labels.photos, variant));
    writeAsset(`photos-${variant.key}.svg`, renderPhotosCard(config, variant));

    if (config.showFooter !== false) {
      writeAsset(`footer-${variant.key}.svg`, renderFooter(config, stats, variant));
    }
  }

  const pinSha = parsePinFlag();
  const baseUrl = pinSha
    ? `https://raw.githubusercontent.com/${config.user}/${config.user}/${pinSha}/assets/`
    : 'assets/';

  const blocks = [
    `<!-- Generated by scripts/render.mjs from data/config.json. Edit data/config.json, not this file. -->`,
  ];

  if (config.showHeader !== false) {
    blocks.push(`<p>\n  ${pictureTag('header', `${config.name} — ${config.taglineEn}`, baseUrl)}\n</p>`);
  }

  const worksLines = [
    `  ${pictureTag('label-works', '精选项目 · Featured Works', baseUrl)}`,
    ...workSlugs.map(
      (w) => `  <a href="https://github.com/${w.repo}">${pictureTag(`work-${w.slug}`, w.title, baseUrl)}</a>`
    ),
  ];
  blocks.push(`<p>\n${worksLines.join('\n')}\n</p>`);

  blocks.push(
    `<p>\n  ${pictureTag('label-year', '这一年 · Past Year', baseUrl)}\n  ${pictureTag('year', `${stats.contributions?.total ?? 0} contributions in the past year`, baseUrl)}\n</p>`
  );

  blocks.push(
    `<p>\n  ${pictureTag('label-photos', '光影与作品墙 · Gallery', baseUrl)}\n  ${pictureTag('photos', 'Visual Archive Gallery', baseUrl)}\n</p>`
  );

  if (config.showFooter !== false) {
    blocks.push(`<p>\n  ${pictureTag('footer', config.footer?.quote || config.user, baseUrl)}\n</p>`);
  }

  writeFileSync(README_PATH, `${blocks.join('\n\n')}\n`, 'utf8');
  console.log(
    `Rendered ${VARIANTS.length} variants into assets/ and updated README.md (base=${pinSha ? `pinned@${pinSha.slice(0, 7)}` : 'relative'}).`
  );
}

main();
