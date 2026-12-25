import { existsSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';

export function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function charWidth(ch, fontSize, mono = false) {
  const code = ch.codePointAt(0) ?? 0;
  if (
    (code >= 0x2e80 && code <= 0x9fff) ||
    (code >= 0xac00 && code <= 0xd7af) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xff00 && code <= 0xffef) ||
    (code >= 0x3000 && code <= 0x303f)
  ) {
    return fontSize * 1.04;
  }
  if (mono) return fontSize * 0.62;
  if ('WM@%#&'.includes(ch)) return fontSize * 0.84;
  if ('mwGOQDHB'.includes(ch)) return fontSize * 0.68;
  if ('iljtfrI.,:;\'!|()[] '.includes(ch)) return fontSize * 0.34;
  if (ch >= 'A' && ch <= 'Z') return fontSize * 0.65;
  if (ch >= '0' && ch <= '9') return fontSize * 0.56;
  return fontSize * 0.55;
}

export function measureText(str, fontSize, mono = false) {
  let w = 0;
  for (const ch of String(str ?? '')) {
    w += charWidth(ch, fontSize, mono);
  }
  return w;
}

export function truncateText(str, maxWidth, fontSize, mono = false) {
  const s = String(str ?? '').trim();
  if (measureText(s, fontSize, mono) <= maxWidth) return s;
  const ell = '…';
  const ellW = measureText(ell, fontSize, mono);
  let out = '';
  let w = 0;
  for (const ch of s) {
    const cw = charWidth(ch, fontSize, mono);
    if (w + cw + ellW > maxWidth) break;
    out += ch;
    w += cw;
  }
  return `${out.trimEnd()}${ell}`;
}

export function wrapText(str, maxWidth, fontSize, maxLines = 2) {
  const text = String(str ?? '').trim().replace(/\s+/g, ' ');
  if (!text) return [];
  if (measureText(text, fontSize) <= maxWidth) return [text];

  const tokens = [];
  let buf = '';
  for (const ch of text) {
    const code = ch.codePointAt(0) ?? 0;
    const isCjk =
      (code >= 0x2e80 && code <= 0x9fff) ||
      (code >= 0x3000 && code <= 0x303f) ||
      (code >= 0xff00 && code <= 0xffef);
    if (isCjk) {
      if (buf) {
        tokens.push(buf);
        buf = '';
      }
      tokens.push(ch);
    } else if (ch === ' ') {
      if (buf) {
        tokens.push(buf);
        buf = '';
      }
      tokens.push(' ');
    } else {
      buf += ch;
    }
  }
  if (buf) tokens.push(buf);

  const lines = [];
  let line = '';
  let idx = 0;
  while (idx < tokens.length && lines.length < maxLines) {
    const tok = tokens[idx];
    if (!line && tok === ' ') {
      idx += 1;
      continue;
    }
    const candidate = line + tok;
    if (measureText(candidate, fontSize) <= maxWidth) {
      line = candidate;
      idx += 1;
    } else if (line) {
      if (lines.length === maxLines - 1) {
        const rest = (line + tokens.slice(idx).join('')).trim();
        lines.push(truncateText(rest, maxWidth, fontSize));
        return lines;
      }
      lines.push(line.trimEnd());
      line = '';
    } else {
      lines.push(truncateText(tok, maxWidth, fontSize));
      idx += 1;
    }
  }
  if (line.trim() && lines.length < maxLines) {
    lines.push(line.trimEnd());
  }
  return lines;
}

export function plusMark(x, y, size = 10, color = '#111111', strokeWidth = 2.2) {
  const r = size / 2;
  return `<g stroke="${color}" stroke-width="${strokeWidth}" stroke-linecap="square">
    <line x1="${x - r}" y1="${y}" x2="${x + r}" y2="${y}" />
    <line x1="${x}" y1="${y - r}" x2="${x}" y2="${y + r}" />
  </g>`;
}

export function tickMark(x, y, len = 6, color = '#111111', strokeWidth = 1.2) {
  return `<line x1="${x}" y1="${y}" x2="${x}" y2="${y + len}" stroke="${color}" stroke-width="${strokeWidth}" />`;
}

export function architecturalPlate({
  width,
  height,
  theme,
  guides = [],
  diagonal = false,
  topRule = true,
  bottomRule = true,
  outerBorder = false,
}) {
  const guideLines = guides
    .map(
      (gx) =>
        `<line x1="${gx}" y1="0" x2="${gx}" y2="${height}" stroke="${theme.rule}" stroke-width="1" />`
    )
    .join('\n');

  const diagLine = diagonal
    ? `<line x1="0" y1="0" x2="${width}" y2="${height}" stroke="${theme.diagonal}" stroke-width="1" />`
    : '';

  const top = topRule
    ? `<line x1="0" y1="0.5" x2="${width}" y2="0.5" stroke="${theme.rule}" stroke-width="1" />`
    : '';
  const bot = bottomRule
    ? `<line x1="0" y1="${height - 0.5}" x2="${width}" y2="${height - 0.5}" stroke="${theme.rule}" stroke-width="1" />`
    : '';
  const box = outerBorder
    ? `<rect x="0.5" y="0.5" width="${width - 1}" height="${height - 1}" fill="none" stroke="${theme.rule}" stroke-width="1" />`
    : '';

  return `
    <rect x="0" y="0" width="${width}" height="${height}" fill="${theme.bg}" />
    ${diagLine}
    ${guideLines}
    ${top}
    ${bot}
    ${box}
  `;
}

const MIME_BY_EXT = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function loadPhotoDataUri(filePath) {
  if (!existsSync(filePath)) return null;
  const ext = extname(filePath).toLowerCase();
  const mime = MIME_BY_EXT[ext];
  if (!mime) return null;
  try {
    const buf = readFileSync(filePath);
    if (!buf.length) return null;
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }
}

export function renderFallbackArt(kind, x, y, w, h, theme) {
  const bg = theme.plateBg;
  const ink = theme.plateInk;
  const mid = theme.plateMid;
  const soft = theme.plateSoft;
  const line = theme.plateLine;
  const grid = theme.plateGrid;

  if (kind === 'aurora') {
    // Concrete Light & Shadow Architectural Study
    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}" />
        <polygon points="${x + w * 0.56},${y} ${x + w},${y} ${x + w},${y + h * 0.88} ${x + w * 0.24},${y + h}" fill="${soft}" />
        <polygon points="${x + w * 0.56},${y} ${x + w * 0.72},${y} ${x + w * 0.42},${y + h} ${x + w * 0.24},${y + h}" fill="${mid}" fill-opacity="0.28" />
        <rect x="${x + w * 0.14}" y="${y + h * 0.24}" width="${w * 0.22}" height="${h * 0.76}" fill="${ink}" />
        <rect x="${x + w * 0.36}" y="${y + h * 0.52}" width="${w * 0.16}" height="${h * 0.48}" fill="${mid}" />
        <line x1="${x}" y1="${y + h * 0.24}" x2="${x + w}" y2="${y + h * 0.24}" stroke="${line}" stroke-opacity="0.22" stroke-width="1" />
        <line x1="${x + w * 0.56}" y1="${y}" x2="${x + w * 0.24}" y2="${y + h}" stroke="${line}" stroke-opacity="0.35" stroke-width="1" />
        <line x1="${x + w * 0.72}" y1="${y}" x2="${x + w * 0.72}" y2="${y + h}" stroke="${line}" stroke-opacity="0.16" stroke-width="1" />
        ${plusMark(x + w * 0.72, y + h * 0.24, 9, line, 1.4)}
      </g>
    `;
  }

  if (kind === 'pcb') {
    // Precision Architectural Plan / Orthogonal Grid Study
    const cx = x + w * 0.5;
    const cy = y + h * 0.5;
    const r = Math.min(w, h) * 0.28;
    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}" />
        <g stroke="${grid}" stroke-width="1">
          <line x1="${x + w * 0.2}" y1="${y}" x2="${x + w * 0.2}" y2="${y + h}" />
          <line x1="${x + w * 0.5}" y1="${y}" x2="${x + w * 0.5}" y2="${y + h}" />
          <line x1="${x + w * 0.8}" y1="${y}" x2="${x + w * 0.8}" y2="${y + h}" />
          <line x1="${x}" y1="${y + h * 0.25}" x2="${x + w}" y2="${y + h * 0.25}" />
          <line x1="${x}" y1="${y + h * 0.5}" x2="${x + w}" y2="${y + h * 0.5}" />
          <line x1="${x}" y1="${y + h * 0.75}" x2="${x + w}" y2="${y + h * 0.75}" />
        </g>
        <rect x="${cx - r * 1.15}" y="${cy - r * 1.15}" width="${r * 2.3}" height="${r * 2.3}" fill="none" stroke="${line}" stroke-width="1.4" />
        <rect x="${cx - r * 0.55}" y="${cy - r * 0.55}" width="${r * 1.1}" height="${r * 1.1}" fill="${ink}" />
        <line x1="${x}" y1="${cy - r * 0.55}" x2="${cx - r * 0.55}" y2="${cy - r * 0.55}" stroke="${line}" stroke-width="1" />
        <line x1="${cx + r * 0.55}" y1="${cy + r * 0.55}" x2="${x + w}" y2="${cy + r * 0.55}" stroke="${line}" stroke-width="1" />
        <circle cx="${cx + r * 1.15}" cy="${cy - r * 1.15}" r="3" fill="${ink}" />
        <circle cx="${cx - r * 1.15}" cy="${cy + r * 1.15}" r="3" fill="${bg}" stroke="${ink}" stroke-width="1.4" />
      </g>
    `;
  }

  if (kind === 'blueprint') {
    // Isometric Concrete Monolith
    const cx = x + w * 0.5;
    const cy = y + h * 0.52;
    const s = Math.min(w, h) * 0.31;
    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}" />
        <line x1="${x}" y1="${y + h}" x2="${x + w}" y2="${y}" stroke="${grid}" stroke-width="1" />
        <line x1="${cx}" y1="${y}" x2="${cx}" y2="${y + h}" stroke="${grid}" stroke-width="1" />
        <polygon points="${cx},${cy - s * 1.05} ${cx + s * 0.96},${cy - s * 0.5} ${cx},${cy + s * 0.05} ${cx - s * 0.96},${cy - s * 0.5}" fill="${theme.bg}" stroke="${line}" stroke-width="1.2" />
        <polygon points="${cx - s * 0.96},${cy - s * 0.5} ${cx},${cy + s * 0.05} ${cx},${cy + s * 1.02} ${cx - s * 0.96},${cy + s * 0.47}" fill="${soft}" stroke="${line}" stroke-width="1.2" />
        <polygon points="${cx + s * 0.96},${cy - s * 0.5} ${cx},${cy + s * 0.05} ${cx},${cy + s * 1.02} ${cx + s * 0.96},${cy + s * 0.47}" fill="${ink}" stroke="${line}" stroke-width="1.2" />
        <line x1="${cx}" y1="${cy - s * 1.05}" x2="${cx}" y2="${cy - s * 0.3}" stroke="${line}" stroke-dasharray="2 3" stroke-opacity="0.45" stroke-width="1" />
      </g>
    `;
  }

  // skyline -> Minimal Architectural Horizon & Facade Plane
  const horizon = y + h * 0.62;
  return `
    <g>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${bg}" />
      <rect x="${x}" y="${horizon}" width="${w}" height="${y + h - horizon}" fill="${soft}" />
      <line x1="${x}" y1="${horizon}" x2="${x + w}" y2="${horizon}" stroke="${ink}" stroke-width="1.4" />
      <g fill="${ink}">
        <rect x="${x + w * 0.12}" y="${horizon - h * 0.36}" width="${w * 0.11}" height="${h * 0.36}" />
        <rect x="${x + w * 0.28}" y="${horizon - h * 0.18}" width="${w * 0.26}" height="${h * 0.18}" />
        <rect x="${x + w * 0.64}" y="${horizon - h * 0.44}" width="${w * 0.18}" height="${h * 0.44}" />
      </g>
      <g fill="${mid}" fill-opacity="0.4">
        <rect x="${x + w * 0.12}" y="${horizon}" width="${w * 0.11}" height="${h * 0.16}" />
        <rect x="${x + w * 0.64}" y="${horizon}" width="${w * 0.18}" height="${h * 0.22}" />
      </g>
      <line x1="${x + w * 0.54}" y1="${y}" x2="${x + w * 0.54}" y2="${y + h}" stroke="${line}" stroke-opacity="0.22" stroke-width="1" />
      <circle cx="${x + w * 0.54}" cy="${horizon - h * 0.34}" r="${Math.min(w, h) * 0.08}" fill="none" stroke="${ink}" stroke-width="1.2" />
    </g>
  `;
}
