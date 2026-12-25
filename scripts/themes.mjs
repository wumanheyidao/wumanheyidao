export const FONT_SANS =
  "'Helvetica Neue', Helvetica, 'Inter', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', Arial, sans-serif";

export const FONT_MONO =
  "ui-monospace, SFMono-Regular, 'JetBrains Mono', Menlo, Monaco, Consolas, 'Liberation Mono', monospace";

export const THEMES = {
  light: {
    mode: 'light',
    bg: '#F2F2F0',
    surfaceAlt: '#EBEBE8',
    ink: '#111111',
    textPrimary: '#111111',
    textSecondary: '#555555',
    textMuted: '#8A8A88',
    rule: '#DCDCD9',
    ruleStrong: '#B8B8B3',
    diagonal: '#E4E4E0',
    heatLevels: ['#E5E5E2', '#C7C7C3', '#969691', '#52524F', '#111111'],
    heatStrokes: ['#DCDCD9', '#BCBCB8', '#8A8A85', '#444441', '#111111'],
    plateBg: '#E6E6E2',
    plateInk: '#111111',
    plateMid: '#7A7A76',
    plateSoft: '#C6C6C1',
    plateLine: '#2B2B29',
    plateGrid: '#D1D1CC',
    tagBg: 'transparent',
    tagBorder: '#111111',
    tagText: '#111111',
  },
  dark: {
    mode: 'dark',
    bg: '#111111',
    surfaceAlt: '#171715',
    ink: '#F2F2F0',
    textPrimary: '#F2F2F0',
    textSecondary: '#A3A3A0',
    textMuted: '#6E6E6B',
    rule: '#262624',
    ruleStrong: '#444441',
    diagonal: '#1D1D1B',
    heatLevels: ['#1C1C1A', '#363633', '#63635F', '#A6A6A1', '#F2F2F0'],
    heatStrokes: ['#262624', '#40403C', '#70706B', '#B2B2AC', '#F2F2F0'],
    plateBg: '#191917',
    plateInk: '#F2F2F0',
    plateMid: '#7A7A76',
    plateSoft: '#3A3A37',
    plateLine: '#D4D4CF',
    plateGrid: '#282825',
    tagBg: 'transparent',
    tagBorder: '#F2F2F0',
    tagText: '#F2F2F0',
  },
};

export function langColor(_language, theme) {
  return theme.ink;
}
