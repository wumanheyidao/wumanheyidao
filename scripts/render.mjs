import { execSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  architecturalPlate,
  esc,
  loadPhotoDataUri,
  measureText,
  plusMark,
  renderFallbackArt,
  tickMark,
  truncateText,
  wrapText,
} from './svg-utils.mjs';
import { FONT_MONO, FONT_SANS, THEMES } from './themes.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG_PATH = join(ROOT, 'data', 'config.json');
const STATS_PATH = join(ROOT, 'data', 'stats.json');
const PHOTOS_DIR = join(ROOT, 'data', 'photos');
const ASSETS_DIR = join(ROOT, 'assets');
const README_PATH = join(ROOT, 'README.md');

const VARIANTS = [
  { key: 'light', theme: THEMES.light, narrow: false, width: 840 },
  { key: 'dark', theme: THEMES.dark, narrow: false, width: 840 },
  { key: 'narrow-light', theme: THEMES.light, narrow: true, width: 400 },
  { key: 'narrow-dark', theme: THEMES.dark, narrow: true, width: 400 },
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
  const defsBlock = defs.trim() ? `<defs>${defs}</defs>` : '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none">`,
    defsBlock,
    body,
    `</svg>`,
  ]
    .filter(Boolean)
    .join('\n');
}

function renderHeader(config, stats, variant) {
  const { theme, narrow, width } = variant;
  const height = narrow ? 286 : 332;
  const wordmark = String(config.name || config.user).toUpperCase();
  const reposCount = String(stats.publicRepos ?? (config.works?.length || 0)).padStart(2, '0');
  const starsCount = String(stats.totalStars ?? 0).padStart(2, '0');
  const contribCount = String(stats.contributions?.total ?? 0);
  const latestRepo = stats.latestPushedRepo?.name || '';
  const statusText = latestRepo ? `Latest: ${latestRepo}` : config.status?.fallback || 'Open workbench';
  const tzLabel = String(config.timezone || 'UTC').toUpperCase();

  if (!narrow) {
    const col1 = 120;
    const col2 = 470;
    const navY = 124;
    const navRuleY = 136;
    const navItems = [
      { label: 'Works', x: 120 },
      { label: 'Activity', x: 256 },
      { label: 'Gallery', x: 374 },
      { label: `Repos ${reposCount}`, x: 470 },
      { label: `Stars ${starsCount}`, x: 608 },
      { label: `Year ${contribCount}`, x: 734 },
    ];

    const navSvg = navItems
      .map(
        (item) => `
        <g>
          <text x="${item.x}" y="${navY}" font-family="${FONT_SANS}" font-size="11.5" font-weight="500" fill="${theme.textPrimary}">${esc(item.label)}</text>
          ${tickMark(item.x, navY + 6, 7, theme.ink, 1.2)}
        </g>`
      )
      .join('');

    const plate = architecturalPlate({
      width,
      height,
      theme,
      guides: [col1, col2],
      diagonal: true,
      topRule: false,
      bottomRule: true,
    });

    const zhLines = wrapText(config.taglineZh, 344, 21, 2);
    const enY = zhLines.length > 1 ? 250 : 228;
    const body = `
      ${plate}
      <text x="14" y="92" textLength="812" lengthAdjust="spacingAndGlyphs" font-family="${FONT_SANS}" font-size="96" font-weight="900" letter-spacing="-3" fill="${theme.ink}">${esc(wordmark)}</text>

      <line x1="0" y1="${navRuleY}" x2="${width}" y2="${navRuleY}" stroke="${theme.rule}" stroke-width="1" />
      ${plusMark(22, navY - 4, 11, theme.ink, 2.8)}
      ${navSvg}

      <g font-family="${FONT_SANS}" font-size="11" font-weight="500" fill="${theme.textPrimary}">
        <text x="${col1}" y="206">Hardware &amp; Code.</text>
        <text x="${col1}" y="222" fill="${theme.textSecondary}">Quiet execution.</text>
      </g>

      <g font-family="${FONT_SANS}" fill="${theme.textPrimary}">
        <text x="${col2}" y="204" font-size="21" font-weight="500" letter-spacing="-0.4">${esc(zhLines[0] || '')}</text>
        ${zhLines[1] ? `<text x="${col2}" y="230" font-size="21" font-weight="500" letter-spacing="-0.4">${esc(zhLines[1])}</text>` : ''}
        <text x="${col2}" y="${enY + 8}" font-size="13.5" font-weight="400" fill="${theme.textSecondary}">${esc(truncateText(config.taglineEn, 344, 13.5))}</text>
      </g>

      <line x1="0" y1="${height - 32}" x2="${width}" y2="${height - 32}" stroke="${theme.rule}" stroke-width="1" />
      <g font-family="${FONT_SANS}" font-size="10.5" font-weight="500" fill="${theme.textPrimary}">
        <circle cx="18" cy="${height - 16}" r="2.2" fill="${theme.ink}" />
        <text x="26" y="${height - 12.5}" text-decoration="underline">${theme.mode === 'dark' ? 'invert color · dark' : 'invert color · light'}</text>
        <text x="${col1}" y="${height - 12.5}" font-family="${FONT_MONO}" font-size="10" fill="${theme.textSecondary}">${esc(statusText)}</text>
        <text x="${width - 18}" y="${height - 12.5}" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" letter-spacing="0.8" fill="${theme.textMuted}">${esc(tzLabel)}</text>
      </g>
    `;
    return svgWrap(width, height, '', body);
  }

  // Narrow mobile header (400px)
  const navY = 92;
  const navRuleY = 104;
  const col = 16;
  const plate = architecturalPlate({
    width,
    height,
    theme,
    guides: [200],
    diagonal: true,
    topRule: false,
    bottomRule: true,
  });

  const body = `
    ${plate}
    <text x="10" y="64" textLength="380" lengthAdjust="spacingAndGlyphs" font-family="${FONT_SANS}" font-size="56" font-weight="900" letter-spacing="-2" fill="${theme.ink}">${esc(wordmark)}</text>

    <line x1="0" y1="${navRuleY}" x2="${width}" y2="${navRuleY}" stroke="${theme.rule}" stroke-width="1" />
    ${plusMark(18, navY - 4, 9, theme.ink, 2.4)}
    <g font-family="${FONT_MONO}" font-size="10" fill="${theme.textPrimary}">
      <text x="58" y="${navY}">R:${reposCount}</text>
      ${tickMark(58, navY + 6, 6, theme.ink, 1.1)}
      <text x="128" y="${navY}">S:${starsCount}</text>
      ${tickMark(128, navY + 6, 6, theme.ink, 1.1)}
      <text x="200" y="${navY}">Y:${contribCount}</text>
      ${tickMark(200, navY + 6, 6, theme.ink, 1.1)}
      <text x="${width - 14}" y="${navY}" text-anchor="end" fill="${theme.textSecondary}">@${esc(config.user)}</text>
    </g>

    <text x="${col}" y="148" font-family="${FONT_SANS}" font-size="10.5" font-weight="500" fill="${theme.textSecondary}">Hardware &amp; Code. Quiet execution.</text>
    <text x="${col}" y="182" font-family="${FONT_SANS}" font-size="18" font-weight="600" letter-spacing="-0.3" fill="${theme.textPrimary}">${esc(truncateText(config.taglineZh, width - 32, 18))}</text>
    <text x="${col}" y="206" font-family="${FONT_SANS}" font-size="12.5" font-weight="400" fill="${theme.textSecondary}">${esc(truncateText(config.taglineEn, width - 32, 12.5))}</text>

    <line x1="0" y1="${height - 32}" x2="${width}" y2="${height - 32}" stroke="${theme.rule}" stroke-width="1" />
    <circle cx="16" cy="${height - 16}" r="2" fill="${theme.ink}" />
    <text x="24" y="${height - 12.5}" font-family="${FONT_SANS}" font-size="10" fill="${theme.textPrimary}" text-decoration="underline">${theme.mode === 'dark' ? 'dark' : 'light'}</text>
    <text x="${width - 14}" y="${height - 12.5}" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textMuted}">${esc(truncateText(statusText, 240, 9.5, true))}</text>
  `;
  return svgWrap(width, height, '', body);
}

function renderSectionLabel(sectionCfg, indexNum, variant) {
  const { theme, narrow, width } = variant;
  const height = narrow ? 42 : 46;
  const idx = String(indexNum).padStart(2, '0');
  const en = String(sectionCfg.en || '');
  const zh = String(sectionCfg.zh || '');
  const plate = architecturalPlate({
    width,
    height,
    theme,
    guides: narrow ? [] : [120, 500],
    diagonal: false,
    topRule: true,
    bottomRule: true,
  });

  if (!narrow) {
    const body = `
      ${plate}
      ${plusMark(18, 23, 8, theme.ink, 1.8)}
      <text x="34" y="27" font-family="${FONT_MONO}" font-size="10.5" font-weight="600" letter-spacing="1" fill="${theme.textMuted}">${idx}</text>
      <text x="120" y="27" font-family="${FONT_SANS}" font-size="13" font-weight="600" letter-spacing="0.2" fill="${theme.textPrimary}">${esc(en)}</text>
      ${tickMark(120, height - 8, 8, theme.ink, 1.4)}
      <text x="500" y="27" font-family="${FONT_SANS}" font-size="12.5" font-weight="500" fill="${theme.textSecondary}">${esc(zh)}</text>
      <text x="${width - 16}" y="27" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" letter-spacing="1.2" fill="${theme.textMuted}">${esc(sectionCfg.eyebrow || '')}</text>
    `;
    return svgWrap(width, height, '', body);
  }

  const body = `
    ${plate}
    ${plusMark(14, 21, 7, theme.ink, 1.6)}
    <text x="26" y="25" font-family="${FONT_MONO}" font-size="10" font-weight="600" fill="${theme.textMuted}">${idx}</text>
    <text x="58" y="25" font-family="${FONT_SANS}" font-size="12.5" font-weight="600" fill="${theme.textPrimary}">${esc(en)}</text>
    ${tickMark(58, height - 7, 7, theme.ink, 1.2)}
    <text x="${width - 14}" y="25" text-anchor="end" font-family="${FONT_SANS}" font-size="12" font-weight="500" fill="${theme.textSecondary}">${esc(zh)}</text>
  `;
  return svgWrap(width, height, '', body);
}

function renderWorkCard(work, index, stats, variant) {
  const { theme, narrow, width } = variant;
  const height = narrow ? 156 : 126;
  const live = stats.repos?.[work.repo] || {};
  const language = live.language || work.language || 'Code';
  const stars = live.stars ?? 0;
  const updated = formatShortDate(live.pushedAt);
  const title = work.title || live.name || work.repo.split('/').pop();
  const zhDesc = work.zh || live.description || 'Repository on GitHub';
  const enDesc = work.en || '';
  const tags = Array.isArray(work.tags) ? work.tags : [];
  const idxText = String(index + 1).padStart(2, '0');

  if (!narrow) {
    const col1 = 120;
    const col2 = 280;
    const plate = architecturalPlate({
      width,
      height,
      theme,
      guides: [col1, col2],
      diagonal: false,
      topRule: false,
      bottomRule: true,
    });

    let tagsSvg = '';
    let tx = col2 + 16;
    for (const tag of tags.slice(0, 4)) {
      const tw = Math.ceil(measureText(tag, 10, true) + 16);
      if (tx + tw > width - 64) break;
      tagsSvg += `
        <rect x="${tx}" y="86" width="${tw}" height="20" fill="${theme.tagBg}" stroke="${theme.ruleStrong}" stroke-width="1" />
        <text x="${tx + tw / 2}" y="99.5" text-anchor="middle" font-family="${FONT_MONO}" font-size="10" fill="${theme.textPrimary}">${esc(tag)}</text>
      `;
      tx += tw + 8;
    }

    const body = `
      ${plate}
      <text x="16" y="34" font-family="${FONT_MONO}" font-size="11" font-weight="600" fill="${theme.textMuted}">${idxText}</text>
      <text x="16" y="102" font-family="${FONT_MONO}" font-size="10" fill="${theme.textMuted}">${esc(updated)}</text>

      <text x="${col1 + 14}" y="42" font-family="${FONT_SANS}" font-size="19" font-weight="700" letter-spacing="-0.3" fill="${theme.textPrimary}">${esc(truncateText(title, 134, 19))}</text>
      <text x="${col1 + 14}" y="66" font-family="${FONT_MONO}" font-size="10.5" fill="${theme.textSecondary}">${esc(language)}  ·  ★ ${stars}</text>
      ${tickMark(col1 + 14, 78, 12, theme.ink, 1.2)}

      <text x="${col2 + 16}" y="38" font-family="${FONT_SANS}" font-size="13.5" font-weight="500" fill="${theme.textPrimary}">${esc(truncateText(zhDesc, width - col2 - 80, 13.5))}</text>
      ${enDesc ? `<text x="${col2 + 16}" y="60" font-family="${FONT_SANS}" font-size="12" fill="${theme.textSecondary}">${esc(truncateText(enDesc, width - col2 - 80, 12))}</text>` : ''}
      ${tagsSvg}

      <g stroke="${theme.ink}" stroke-width="1.5" fill="none">
        <path d="M ${width - 34} 40 L ${width - 20} 26 M ${width - 30} 26 L ${width - 20} 26 L ${width - 20} 36" />
      </g>
    `;
    return svgWrap(width, height, '', body);
  }

  // Narrow mobile row
  const plate = architecturalPlate({
    width,
    height,
    theme,
    guides: [],
    diagonal: false,
    topRule: false,
    bottomRule: true,
  });

  const descLines = wrapText(zhDesc, width - 32, 12.5, 2);
  let tagsSvg = '';
  let tx = 16;
  for (const tag of tags.slice(0, 4)) {
    const tw = Math.ceil(measureText(tag, 9.5, true) + 14);
    if (tx + tw > width - 16) break;
    tagsSvg += `
      <rect x="${tx}" y="120" width="${tw}" height="19" fill="none" stroke="${theme.ruleStrong}" stroke-width="1" />
      <text x="${tx + tw / 2}" y="133" text-anchor="middle" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textPrimary}">${esc(tag)}</text>
    `;
    tx += tw + 6;
  }

  const body = `
    ${plate}
    <text x="16" y="28" font-family="${FONT_MONO}" font-size="10" font-weight="600" fill="${theme.textMuted}">${idxText}  ·  ${esc(language)}  ·  ★ ${stars}  ·  ${esc(updated)}</text>
    <text x="16" y="54" font-family="${FONT_SANS}" font-size="18" font-weight="700" letter-spacing="-0.2" fill="${theme.textPrimary}">${esc(truncateText(title, width - 64, 18))}</text>
    <g stroke="${theme.ink}" stroke-width="1.4" fill="none">
      <path d="M ${width - 30} 50 L ${width - 18} 38 M ${width - 27} 38 L ${width - 18} 38 L ${width - 18} 47" />
    </g>
    <text x="16" y="78" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textSecondary}">${esc(descLines[0] || '')}</text>
    ${descLines[1] ? `<text x="16" y="96" font-family="${FONT_SANS}" font-size="12.5" fill="${theme.textSecondary}">${esc(descLines[1])}</text>` : ''}
    ${tagsSvg}
  `;
  return svgWrap(width, height, '', body);
}

function groupDaysIntoWeeks(days) {
  if (!days.length) return [];
  const firstDate = new Date(`${days[0].date}T00:00:00Z`);
  const leadPad = firstDate.getUTCDay();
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
  const { theme, narrow, width } = variant;
  const height = narrow ? 236 : 244;
  const padX = narrow ? 16 : 24;
  const c = stats.contributions || { total: 0, activeDays: 0, bestStreak: 0, currentStreak: 0, days: [] };
  const allWeeks = groupDaysIntoWeeks(c.days || []);
  const maxWeeks = narrow ? 26 : 53;
  const weeks = allWeeks.slice(-maxWeeks);
  const yearCfg = config.year || {};

  const kpis = [
    { label: yearCfg.totalLabel || 'TOTAL', value: String(c.total ?? 0) },
    { label: yearCfg.activeDaysLabel || 'ACTIVE DAYS', value: String(c.activeDays ?? 0) },
    { label: yearCfg.bestStreakLabel || 'BEST STREAK', value: `${c.bestStreak ?? 0}D` },
    { label: yearCfg.currentStreakLabel || 'CURRENT', value: `${c.currentStreak ?? 0}D` },
  ];

  const colW = width / 4;
  const kpiGuides = [colW, colW * 2, colW * 3];
  const plate = architecturalPlate({
    width,
    height,
    theme,
    guides: [],
    diagonal: false,
    topRule: false,
    bottomRule: true,
  });

  const kpiBottomY = narrow ? 66 : 70;
  const kpiSvg = kpis
    .map((k, i) => {
      const kx = i * colW + (narrow ? 12 : 20);
      return `
        <g>
          ${i > 0 ? `<line x1="${i * colW}" y1="0" x2="${i * colW}" y2="${kpiBottomY}" stroke="${theme.rule}" stroke-width="1" />` : ''}
          <text x="${kx}" y="${narrow ? 22 : 24}" font-family="${FONT_MONO}" font-size="${narrow ? 8.5 : 9.5}" font-weight="600" letter-spacing="0.8" fill="${theme.textMuted}">${esc(k.label)}</text>
          <text x="${kx}" y="${narrow ? 50 : 53}" font-family="${FONT_SANS}" font-size="${narrow ? 21 : 25}" font-weight="700" letter-spacing="-0.5" fill="${theme.textPrimary}">${esc(k.value)}</text>
          ${tickMark(kx, kpiBottomY - 6, 6, theme.ink, 1.3)}
        </g>`;
    })
    .join('');

  // Heatmap geometry
  const dayLabelW = narrow ? 0 : 28;
  const gridLeft = padX + dayLabelW;
  const gridRight = width - padX;
  const availW = gridRight - gridLeft;
  const numCols = Math.max(1, weeks.length);
  const gap = narrow ? 2.5 : 3.0;
  const cell = Math.min(narrow ? 11.4 : 11.8, (availW - gap * (numCols - 1)) / numCols);
  const step = cell + gap;
  const gridTop = narrow ? 100 : 108;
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
    for (const a of [
      { row: 1, label: 'Mon' },
      { row: 3, label: 'Wed' },
      { row: 5, label: 'Fri' },
    ]) {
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
      cellsSvg += `<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}" fill="${theme.heatLevels[lvl]}" stroke="${theme.heatStrokes[lvl]}" stroke-width="0.6"><title>${esc(d.date)}: ${d.count}</title></rect>`;
    }
  }

  const legendY = gridTop + gridH + (narrow ? 14 : 16);
  const swatchSize = 9;
  const swatchGap = 3;
  const legendTotalW = 5 * swatchSize + 4 * swatchGap;
  const legendX = gridRight - legendTotalW - 34;
  let legendSvg = `<text x="${legendX - 8}" y="${legendY + 7.5}" text-anchor="end" font-family="${FONT_MONO}" font-size="9" fill="${theme.textMuted}">${esc(yearCfg.less || 'Less')}</text>`;
  for (let i = 0; i < 5; i += 1) {
    legendSvg += `<rect x="${legendX + i * (swatchSize + swatchGap)}" y="${legendY}" width="${swatchSize}" height="${swatchSize}" fill="${theme.heatLevels[i]}" stroke="${theme.heatStrokes[i]}" stroke-width="0.6" />`;
  }
  legendSvg += `<text x="${legendX + legendTotalW + 8}" y="${legendY + 7.5}" font-family="${FONT_MONO}" font-size="9" fill="${theme.textMuted}">${esc(yearCfg.more || 'More')}</text>`;

  const updatedText = `Updated ${stats.updatedAt || '—'} · ${config.timezone || 'UTC'}`;

  const body = `
    ${plate}
    ${kpiSvg}
    <line x1="0" y1="${kpiBottomY}" x2="${width}" y2="${kpiBottomY}" stroke="${theme.rule}" stroke-width="1" />
    ${monthLabels}
    ${dayAxis}
    ${cellsSvg}
    <text x="${padX}" y="${legendY + 7.5}" font-family="${FONT_MONO}" font-size="9" fill="${theme.textMuted}">${esc(truncateText(updatedText, narrow ? 200 : 420, 9, true))}</text>
    ${legendSvg}
  `;
  return svgWrap(width, height, '', body);
}

function renderPhotosCard(config, variant) {
  const { theme, narrow, width, key } = variant;
  const photos = (config.photos || []).slice(0, 4);
  const pad = narrow ? 12 : 16;
  const gap = narrow ? 10 : 14;
  const capH = narrow ? 28 : 30;
  const id = `photos-${key}`;
  const innerW = width - pad * 2;

  let tiles = [];
  let height = 380;

  if (!narrow) {
    const imgH = 148;
    const rowH = imgH + capH;
    const wideW = Math.round((innerW - gap) * 0.62);
    const smallW = innerW - gap - wideW;
    height = pad * 2 + rowH * 2 + gap;
    tiles = [
      { x: pad, y: pad, w: wideW, imgH, h: rowH },
      { x: pad + wideW + gap, y: pad, w: smallW, imgH, h: rowH },
      { x: pad, y: pad + rowH + gap, w: smallW, imgH, h: rowH },
      { x: pad + smallW + gap, y: pad + rowH + gap, w: wideW, imgH, h: rowH },
    ];
  } else {
    const imgH = 114;
    const rowH = imgH + capH;
    const colW = (innerW - gap) / 2;
    height = pad * 2 + rowH * 2 + gap;
    tiles = [
      { x: pad, y: pad, w: colW, imgH, h: rowH },
      { x: pad + colW + gap, y: pad, w: colW, imgH, h: rowH },
      { x: pad, y: pad + rowH + gap, w: colW, imgH, h: rowH },
      { x: pad + colW + gap, y: pad + rowH + gap, w: colW, imgH, h: rowH },
    ];
  }

  const plate = architecturalPlate({
    width,
    height,
    theme,
    guides: [],
    diagonal: false,
    topRule: false,
    bottomRule: true,
  });

  const fallbackOrder = ['aurora', 'pcb', 'blueprint', 'skyline'];
  let tileDefs = '';
  let tilesSvg = '';

  for (let i = 0; i < tiles.length; i += 1) {
    const box = tiles[i];
    const item = photos[i] || {
      title: `Study 0${i + 1}`,
      subtitle: 'Archive',
      tag: 'PLATE',
      fallbackArt: fallbackOrder[i % 4],
    };
    const clipId = `${id}-tile-${i}`;
    tileDefs += `<clipPath id="${clipId}"><rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.imgH}" /></clipPath>`;

    const photoPath = item.file ? join(PHOTOS_DIR, item.file) : '';
    const dataUri = photoPath ? loadPhotoDataUri(photoPath) : null;
    const artSvg = dataUri
      ? `<image href="${dataUri}" x="${box.x}" y="${box.y}" width="${box.w}" height="${box.imgH}" preserveAspectRatio="xMidYMid slice" />`
      : renderFallbackArt(item.fallbackArt || fallbackOrder[i % 4], box.x, box.y, box.w, box.imgH, theme);

    const idxStr = String(i + 1).padStart(2, '0');
    const tagStr = String(item.tag || 'PLATE').toUpperCase();
    const titleStr = truncateText(item.title || '', box.w - (narrow ? 40 : 96), narrow ? 10 : 11.5);
    const capY = box.y + box.imgH;

    tilesSvg += `
      <g>
        <g clip-path="url(#${clipId})">
          ${artSvg}
        </g>
        <rect x="${box.x}" y="${box.y}" width="${box.w}" height="${box.imgH}" fill="none" stroke="${theme.rule}" stroke-width="1" />
        <line x1="${box.x}" y1="${capY + capH - 0.5}" x2="${box.x + box.w}" y2="${capY + capH - 0.5}" stroke="${theme.rule}" stroke-width="1" />
        <text x="${box.x}" y="${capY + (narrow ? 18 : 19)}" font-family="${FONT_MONO}" font-size="${narrow ? 9 : 10}" fill="${theme.textMuted}">${idxStr}</text>
        <text x="${box.x + (narrow ? 18 : 22)}" y="${capY + (narrow ? 18 : 19)}" font-family="${FONT_SANS}" font-size="${narrow ? 10 : 11.5}" font-weight="500" fill="${theme.textPrimary}">${esc(titleStr)}</text>
        ${!narrow ? `<text x="${box.x + box.w}" y="${capY + 19}" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" letter-spacing="0.8" fill="${theme.textMuted}">${esc(tagStr)}</text>` : ''}
      </g>
    `;
  }

  return svgWrap(width, height, tileDefs, `${plate}${tilesSvg}`);
}

function renderFooter(config, variant) {
  const { theme, narrow, width } = variant;
  const height = narrow ? 68 : 62;
  const quote = config.footer?.quote || 'Stay curious, keep building.';
  const year = new Date().getFullYear();
  const plate = architecturalPlate({
    width,
    height,
    theme,
    guides: narrow ? [] : [500],
    diagonal: false,
    topRule: false,
    bottomRule: true,
  });

  if (!narrow) {
    const body = `
      ${plate}
      <circle cx="18" cy="31" r="2.2" fill="${theme.ink}" />
      <text x="28" y="35" font-family="${FONT_SANS}" font-size="12.5" font-weight="500" fill="${theme.textPrimary}">${esc(quote)}</text>
      ${plusMark(516, 31, 8, theme.ink, 1.8)}
      <text x="530" y="34.5" font-family="${FONT_MONO}" font-size="10" fill="${theme.textSecondary}">${esc(config.user)}  ·  © ${year}</text>
      <text x="${width - 16}" y="34.5" text-anchor="end" font-family="${FONT_MONO}" font-size="9.5" letter-spacing="0.8" fill="${theme.textMuted}">AUTO-UPDATED</text>
    `;
    return svgWrap(width, height, '', body);
  }

  const body = `
    ${plate}
    <circle cx="16" cy="25" r="2" fill="${theme.ink}" />
    <text x="24" y="29" font-family="${FONT_SANS}" font-size="12" font-weight="500" fill="${theme.textPrimary}">${esc(truncateText(quote, width - 40, 12))}</text>
    ${plusMark(16, 48, 7, theme.ink, 1.6)}
    <text x="26" y="51.5" font-family="${FONT_MONO}" font-size="9.5" fill="${theme.textMuted}">${esc(config.user)} · © ${year} · AUTO-UPDATED</text>
  `;
  return svgWrap(width, height, '', body);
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

    writeAsset(`label-works-${variant.key}.svg`, renderSectionLabel(config.labels.works, 1, variant));
    (config.works || []).forEach((w, idx) => {
      const slug = slugifyRepo(w.repo);
      if (variant.key === 'light') workSlugs.push({ slug, repo: w.repo, title: w.title || slug });
      writeAsset(`work-${slug}-${variant.key}.svg`, renderWorkCard(w, idx, stats, variant));
    });

    writeAsset(`label-year-${variant.key}.svg`, renderSectionLabel(config.labels.year, 2, variant));
    writeAsset(`year-${variant.key}.svg`, renderYearCard(config, stats, variant));

    writeAsset(`label-photos-${variant.key}.svg`, renderSectionLabel(config.labels.photos, 3, variant));
    writeAsset(`photos-${variant.key}.svg`, renderPhotosCard(config, variant));

    if (config.showFooter !== false) {
      writeAsset(`footer-${variant.key}.svg`, renderFooter(config, variant));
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
