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
  if (mono) return fontSize * 0.63;
  if ('WM@%#&'.includes(ch)) return fontSize * 0.82;
  if ('mwGOQDHB'.includes(ch)) return fontSize * 0.68;
  if ('iljtfrI.,:;\'!|()[] '.includes(ch)) return fontSize * 0.34;
  if (ch >= 'A' && ch <= 'Z') return fontSize * 0.64;
  if (ch >= '0' && ch <= '9') return fontSize * 0.56;
  return fontSize * 0.56;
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

  // Tokenize into words + CJK single characters so both English and Chinese wrap gracefully.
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

export function cardShell({
  id,
  width,
  height,
  radius = 16,
  theme,
  glowA = 'cyan',
  glowB = 'violet',
  glowAPos = { cx: '14%', cy: '0%', r: '56%' },
  glowBPos = { cx: '88%', cy: '100%', r: '52%' },
  showGrid = true,
}) {
  const inset = 0.75;
  const rw = width - inset * 2;
  const rh = height - inset * 2;
  const colorA = glowA === 'violet' ? theme.accentGlowViolet : theme.accentGlowCyan;
  const opA =
    glowA === 'violet' ? theme.accentGlowVioletOpacity : theme.accentGlowCyanOpacity;
  const colorB = glowB === 'cyan' ? theme.accentGlowCyan : theme.accentGlowViolet;
  const opB =
    glowB === 'cyan' ? theme.accentGlowCyanOpacity : theme.accentGlowVioletOpacity;

  const defs = `
    <clipPath id="${id}-clip">
      <rect x="${inset}" y="${inset}" width="${rw}" height="${rh}" rx="${radius}" />
    </clipPath>
    <linearGradient id="${id}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${theme.bgTop}" />
      <stop offset="52%" stop-color="${theme.bgMid}" />
      <stop offset="100%" stop-color="${theme.bgBottom}" />
    </linearGradient>
    <linearGradient id="${id}-rim" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${theme.topHighlightFade}" />
      <stop offset="28%" stop-color="${theme.topHighlight}" />
      <stop offset="68%" stop-color="${glowA === 'violet' ? theme.accentViolet : theme.accentCyan}" stop-opacity="0.45" />
      <stop offset="100%" stop-color="${theme.topHighlightFade}" />
    </linearGradient>
    <radialGradient id="${id}-glow-a" cx="${glowAPos.cx}" cy="${glowAPos.cy}" r="${glowAPos.r}">
      <stop offset="0%" stop-color="${colorA}" stop-opacity="${opA}" />
      <stop offset="100%" stop-color="${colorA}" stop-opacity="0" />
    </radialGradient>
    <radialGradient id="${id}-glow-b" cx="${glowBPos.cx}" cy="${glowBPos.cy}" r="${glowBPos.r}">
      <stop offset="0%" stop-color="${colorB}" stop-opacity="${opB}" />
      <stop offset="100%" stop-color="${colorB}" stop-opacity="0" />
    </radialGradient>
    ${
      showGrid
        ? `<pattern id="${id}-grid" width="24" height="24" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1" fill="${theme.gridDot}" />
    </pattern>`
        : ''
    }
  `;

  const back = `
    <g clip-path="url(#${id}-clip)">
      <rect x="${inset}" y="${inset}" width="${rw}" height="${rh}" fill="url(#${id}-bg)" />
      <rect x="${inset}" y="${inset}" width="${rw}" height="${rh}" fill="url(#${id}-glow-a)" />
      <rect x="${inset}" y="${inset}" width="${rw}" height="${rh}" fill="url(#${id}-glow-b)" />
      ${showGrid ? `<rect x="${inset}" y="${inset}" width="${rw}" height="${rh}" fill="url(#${id}-grid)" opacity="0.65" />` : ''}
      <line x1="${radius}" y1="${inset + 0.5}" x2="${width - radius}" y2="${inset + 0.5}" stroke="url(#${id}-rim)" stroke-width="1.2" />
    </g>
    <rect x="${inset}" y="${inset}" width="${rw}" height="${rh}" rx="${radius}" fill="none" stroke="${theme.border}" stroke-width="1.2" />
  `;

  return { defs, back };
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

export function renderFallbackArt(kind, x, y, w, h, theme, artId) {
  const dark = theme.mode === 'dark';

  if (kind === 'aurora') {
    const skyA = dark ? '#081226' : '#0F172A';
    const skyB = dark ? '#112244' : '#1E293B';
    const skyC = dark ? '#060A14' : '#0C1222';
    return `
      <g>
        <defs>
          <linearGradient id="${artId}-sky" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="${skyA}" />
            <stop offset="58%" stop-color="${skyB}" />
            <stop offset="100%" stop-color="${skyC}" />
          </linearGradient>
          <linearGradient id="${artId}-ribbon1" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38BDF8" stop-opacity="0" />
            <stop offset="35%" stop-color="#2DD4BF" stop-opacity="0.62" />
            <stop offset="68%" stop-color="#818CF8" stop-opacity="0.58" />
            <stop offset="100%" stop-color="#C084FC" stop-opacity="0" />
          </linearGradient>
          <radialGradient id="${artId}-orb" cx="72%" cy="32%" r="40%">
            <stop offset="0%" stop-color="#7DD3FC" stop-opacity="0.45" />
            <stop offset="100%" stop-color="#38BDF8" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${artId}-sky)" />
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${artId}-orb)" />
        <g fill="#E2E8F0">
          <circle cx="${x + w * 0.14}" cy="${y + h * 0.18}" r="1.2" opacity="0.7" />
          <circle cx="${x + w * 0.28}" cy="${y + h * 0.11}" r="0.9" opacity="0.55" />
          <circle cx="${x + w * 0.41}" cy="${y + h * 0.24}" r="1.1" opacity="0.65" />
          <circle cx="${x + w * 0.56}" cy="${y + h * 0.13}" r="1.4" opacity="0.8" />
          <circle cx="${x + w * 0.68}" cy="${y + h * 0.22}" r="0.8" opacity="0.5" />
          <circle cx="${x + w * 0.84}" cy="${y + h * 0.15}" r="1.3" opacity="0.72" />
          <circle cx="${x + w * 0.91}" cy="${y + h * 0.29}" r="0.9" opacity="0.45" />
          <circle cx="${x + w * 0.21}" cy="${y + h * 0.34}" r="0.8" opacity="0.4" />
        </g>
        <path d="M ${x - 20} ${y + h * 0.56} C ${x + w * 0.22} ${y + h * 0.12}, ${x + w * 0.52} ${y + h * 0.66}, ${x + w + 20} ${y + h * 0.18} L ${x + w + 20} ${y + h * 0.58} C ${x + w * 0.62} ${y + h * 0.85}, ${x + w * 0.26} ${y + h * 0.40}, ${x - 20} ${y + h * 0.72} Z" fill="url(#${artId}-ribbon1)" />
        <path d="M ${x} ${y + h * 0.68} L ${x + w * 0.22} ${y + h * 0.54} L ${x + w * 0.42} ${y + h * 0.64} L ${x + w * 0.68} ${y + h * 0.48} L ${x + w * 0.88} ${y + h * 0.60} L ${x + w} ${y + h * 0.56} L ${x + w} ${y + h} L ${x} ${y + h} Z" fill="#0B1325" opacity="0.88" />
        <path d="M ${x} ${y + h * 0.78} L ${x + w * 0.18} ${y + h * 0.68} L ${x + w * 0.50} ${y + h * 0.74} L ${x + w * 0.78} ${y + h * 0.63} L ${x + w} ${y + h * 0.72} L ${x + w} ${y + h} L ${x} ${y + h} Z" fill="#050811" />
        <line x1="${x}" y1="${y + h * 0.74}" x2="${x + w}" y2="${y + h * 0.74}" stroke="#38BDF8" stroke-opacity="0.24" stroke-width="0.8" />
      </g>
    `;
  }

  if (kind === 'pcb') {
    const cx = x + w * 0.52;
    const cy = y + h * 0.46;
    return `
      <g>
        <defs>
          <linearGradient id="${artId}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#071923" />
            <stop offset="100%" stop-color="#0A1224" />
          </linearGradient>
          <radialGradient id="${artId}-glow" cx="52%" cy="46%" r="55%">
            <stop offset="0%" stop-color="#2DD4BF" stop-opacity="0.28" />
            <stop offset="100%" stop-color="#38BDF8" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${artId}-bg)" />
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${artId}-glow)" />
        <g stroke="#38BDF8" stroke-opacity="0.34" stroke-width="1.4" fill="none" stroke-linecap="round">
          <path d="M ${x} ${cy - 34} H ${cx - 48} L ${cx - 32} ${cy - 18} H ${cx - 22}" />
          <path d="M ${x} ${cy - 12} H ${cx - 56} L ${cx - 44} ${cy} H ${cx - 22}" />
          <path d="M ${x} ${cy + 14} H ${cx - 42} L ${cx - 28} ${cy + 28} H ${cx - 12} V ${y + h}" />
          <path d="M ${cx + 22} ${cy - 16} H ${cx + 48} L ${cx + 66} ${cy - 34} H ${x + w}" />
          <path d="M ${cx + 22} ${cy} H ${cx + 58} L ${cx + 76} ${cy + 18} H ${x + w}" />
          <path d="M ${cx + 22} ${cy + 16} H ${cx + 38} L ${cx + 54} ${cy + 32} H ${x + w}" />
          <path d="M ${cx - 10} ${y} V ${cy - 34} L ${cx} ${cy - 24} V ${cy - 22}" />
          <path d="M ${cx + 10} ${y} V ${cy - 22}" />
          <path d="M ${cx + 6} ${cy + 22} V ${cy + 46} L ${cx + 22} ${cy + 62} V ${y + h}" />
        </g>
        <g stroke="#2DD4BF" stroke-opacity="0.72" stroke-width="1.5" fill="none">
          <path d="M ${x + w * 0.08} ${y + h * 0.22} H ${cx - 38} L ${cx - 22} ${cy - 6}" />
          <path d="M ${cx + 22} ${cy + 8} L ${cx + 40} ${cy + 8} L ${cx + 58} ${cy - 10} H ${x + w * 0.92}" />
        </g>
        <rect x="${cx - 24}" y="${cy - 24}" width="48" height="48" rx="6" fill="#0D1F33" stroke="#5EEAD4" stroke-width="1.5" />
        <rect x="${cx - 12}" y="${cy - 12}" width="24" height="24" rx="3" fill="#132D46" stroke="#38BDF8" stroke-width="1" stroke-opacity="0.7" />
        <circle cx="${cx}" cy="${cy}" r="3.5" fill="#2DD4BF" />
        <g fill="#0A1224" stroke="#38BDF8" stroke-width="1.4">
          <circle cx="${x + w * 0.08}" cy="${y + h * 0.22}" r="3.5" />
          <circle cx="${x + w * 0.92}" cy="${cy - 10}" r="3.5" />
          <circle cx="${cx - 48}" cy="${cy - 34}" r="2.8" />
          <circle cx="${cx + 54}" cy="${cy + 32}" r="2.8" />
          <circle cx="${cx - 10}" cy="${cy - 34}" r="2.8" />
        </g>
      </g>
    `;
  }

  if (kind === 'blueprint') {
    const cx = x + w * 0.5;
    const cy = y + h * 0.48;
    const s = Math.min(w, h) * 0.28;
    return `
      <g>
        <defs>
          <linearGradient id="${artId}-bg" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#0D1029" />
            <stop offset="100%" stop-color="#0A1631" />
          </linearGradient>
          <radialGradient id="${artId}-glow" cx="50%" cy="48%" r="52%">
            <stop offset="0%" stop-color="#818CF8" stop-opacity="0.34" />
            <stop offset="100%" stop-color="#818CF8" stop-opacity="0" />
          </radialGradient>
        </defs>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${artId}-bg)" />
        <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${artId}-glow)" />
        <g stroke="#818CF8" stroke-opacity="0.14" stroke-width="0.8">
          <line x1="${x}" y1="${cy}" x2="${x + w}" y2="${cy}" />
          <line x1="${cx}" y1="${y}" x2="${cx}" y2="${y + h}" />
          <circle cx="${cx}" cy="${cy}" r="${s * 1.45}" fill="none" stroke-dasharray="3 4" />
          <circle cx="${cx}" cy="${cy}" r="${s * 1.85}" fill="none" stroke-opacity="0.09" />
        </g>
        <g fill="none" stroke="#A5B4FC" stroke-width="1.35" stroke-linejoin="round">
          <polygon points="${cx},${cy - s * 1.05} ${cx + s * 0.95},${cy - s * 0.48} ${cx},${cy + s * 0.08} ${cx - s * 0.95},${cy - s * 0.48}" fill="#818CF8" fill-opacity="0.12" />
          <polygon points="${cx - s * 0.95},${cy - s * 0.48} ${cx},${cy + s * 0.08} ${cx},${cy + s * 1.05} ${cx - s * 0.95},${cy + s * 0.48}" fill="#38BDF8" fill-opacity="0.08" />
          <polygon points="${cx + s * 0.95},${cy - s * 0.48} ${cx},${cy + s * 0.08} ${cx},${cy + s * 1.05} ${cx + s * 0.95},${cy + s * 0.48}" fill="#6366F1" fill-opacity="0.18" />
          <polygon points="${cx},${cy - s * 0.56} ${cx + s * 0.48},${cy - s * 0.28} ${cx},${cy} ${cx - s * 0.48},${cy - s * 0.28}" stroke="#38BDF8" stroke-dasharray="3 2" />
          <line x1="${cx}" y1="${cy}" x2="${cx}" y2="${cy + s * 0.56}" stroke="#38BDF8" stroke-dasharray="3 2" />
        </g>
        <g fill="#38BDF8">
          <circle cx="${cx}" cy="${cy - s * 1.05}" r="2.6" />
          <circle cx="${cx + s * 0.95}" cy="${cy - s * 0.48}" r="2.6" />
          <circle cx="${cx - s * 0.95}" cy="${cy - s * 0.48}" r="2.6" />
          <circle cx="${cx}" cy="${cy + s * 1.05}" r="2.6" />
          <circle cx="${cx}" cy="${cy + s * 0.08}" r="3" fill="#C4B5FD" />
        </g>
      </g>
    `;
  }

  // skyline
  const horizon = y + h * 0.64;
  return `
    <g>
      <defs>
        <linearGradient id="${artId}-bg" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stop-color="#090D1F" />
          <stop offset="60%" stop-color="#1A1640" />
          <stop offset="64%" stop-color="#22305A" />
          <stop offset="100%" stop-color="#050814" />
        </linearGradient>
        <linearGradient id="${artId}-beam" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#38BDF8" stop-opacity="0" />
          <stop offset="50%" stop-color="#38BDF8" stop-opacity="0.55" />
          <stop offset="100%" stop-color="#818CF8" stop-opacity="0" />
        </linearGradient>
      </defs>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="url(#${artId}-bg)" />
      <circle cx="${x + w * 0.78}" cy="${y + h * 0.24}" r="${Math.min(w, h) * 0.14}" fill="#818CF8" fill-opacity="0.22" />
      <circle cx="${x + w * 0.78}" cy="${y + h * 0.24}" r="${Math.min(w, h) * 0.075}" fill="#E0E7FF" fill-opacity="0.65" />
      <g fill="#0C1226">
        <rect x="${x + w * 0.06}" y="${horizon - h * 0.24}" width="${w * 0.07}" height="${h * 0.24}" />
        <rect x="${x + w * 0.14}" y="${horizon - h * 0.36}" width="${w * 0.09}" height="${h * 0.36}" />
        <rect x="${x + w * 0.25}" y="${horizon - h * 0.20}" width="${w * 0.08}" height="${h * 0.20}" />
        <rect x="${x + w * 0.35}" y="${horizon - h * 0.44}" width="${w * 0.07}" height="${h * 0.44}" />
        <rect x="${x + w * 0.44}" y="${horizon - h * 0.31}" width="${w * 0.11}" height="${h * 0.31}" />
        <rect x="${x + w * 0.58}" y="${horizon - h * 0.38}" width="${w * 0.06}" height="${h * 0.38}" />
        <rect x="${x + w * 0.67}" y="${horizon - h * 0.25}" width="${w * 0.10}" height="${h * 0.25}" />
        <rect x="${x + w * 0.80}" y="${horizon - h * 0.33}" width="${w * 0.08}" height="${h * 0.33}" />
      </g>
      <g fill="#38BDF8" opacity="0.6">
        <rect x="${x + w * 0.16}" y="${horizon - h * 0.30}" width="4" height="3" />
        <rect x="${x + w * 0.19}" y="${horizon - h * 0.24}" width="4" height="3" />
        <rect x="${x + w * 0.37}" y="${horizon - h * 0.37}" width="3" height="3" />
        <rect x="${x + w * 0.37}" y="${horizon - h * 0.29}" width="3" height="3" />
        <rect x="${x + w * 0.47}" y="${horizon - h * 0.24}" width="5" height="3" fill="#C4B5FD" />
        <rect x="${x + w * 0.51}" y="${horizon - h * 0.18}" width="5" height="3" fill="#2DD4BF" />
        <rect x="${x + w * 0.82}" y="${horizon - h * 0.26}" width="4" height="3" fill="#C4B5FD" />
      </g>
      <rect x="${x}" y="${horizon}" width="${w}" height="1.5" fill="url(#${artId}-beam)" />
      <g opacity="0.35">
        <rect x="${x + w * 0.16}" y="${horizon + 8}" width="${w * 0.05}" height="2" rx="1" fill="#38BDF8" />
        <rect x="${x + w * 0.35}" y="${horizon + 14}" width="${w * 0.08}" height="2" rx="1" fill="#818CF8" />
        <rect x="${x + w * 0.46}" y="${horizon + 22}" width="${w * 0.10}" height="2" rx="1" fill="#2DD4BF" />
        <rect x="${x + w * 0.72}" y="${horizon + 10}" width="${w * 0.07}" height="2" rx="1" fill="#38BDF8" />
        <rect x="${x + w * 0.26}" y="${horizon + 28}" width="${w * 0.12}" height="2" rx="1" fill="#818CF8" />
      </g>
    </g>
  `;
}
