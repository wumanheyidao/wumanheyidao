import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const CONFIG_PATH = join(ROOT, 'data', 'config.json');
const STATS_PATH = join(ROOT, 'data', 'stats.json');

const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8'));
const user = config.user;
const timezone = config.timezone || 'Asia/Shanghai';
const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '';

function formatUpdatedAt(date, tz) {
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
    return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
  } catch {
    return date.toISOString().slice(0, 16).replace('T', ' ');
  }
}

function computeStreaks(days) {
  if (!days.length) {
    return { activeDays: 0, bestStreak: 0, currentStreak: 0 };
  }
  const activeDays = days.filter((d) => d.count > 0).length;

  let bestStreak = 0;
  let running = 0;
  for (const d of days) {
    if (d.count > 0) {
      running += 1;
      if (running > bestStreak) bestStreak = running;
    } else {
      running = 0;
    }
  }

  // Current streak: count backwards from the last day, allowing today to be 0 if yesterday was active.
  let idx = days.length - 1;
  if (days[idx].count === 0 && idx > 0) idx -= 1;
  let currentStreak = 0;
  while (idx >= 0 && days[idx].count > 0) {
    currentStreak += 1;
    idx -= 1;
  }

  return { activeDays, bestStreak, currentStreak };
}

function countToLevel(count) {
  if (count <= 0) return 0;
  if (count <= 2) return 1;
  if (count <= 5) return 2;
  if (count <= 9) return 3;
  return 4;
}

function normalizeDays(rawDays) {
  const byDate = new Map();
  for (const d of rawDays) {
    if (!d?.date || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) continue;
    const count = Math.max(0, Number(d.count) || 0);
    const level =
      Number.isInteger(d.level) && d.level >= 0 && d.level <= 4 ? d.level : countToLevel(count);
    byDate.set(d.date, { date: d.date, count, level });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

function buildHeaders(extra = {}) {
  return {
    'User-Agent': `${user}-profile-builder`,
    Accept: 'application/vnd.github+json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  };
}

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    headers: buildHeaders(options.headers),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`HTTP ${res.status} for ${url}: ${body.slice(0, 200)}`);
  }
  return res.json();
}

async function fetchViaGraphQL() {
  const worksRepos = (config.works || []).map((w) => w.repo).filter(Boolean);
  const repoAliases = worksRepos.map((full, i) => {
    const [owner, name] = full.split('/');
    return `repo_${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {
      nameWithOwner
      name
      description
      stargazerCount
      forkCount
      pushedAt
      updatedAt
      url
      isPrivate
      primaryLanguage { name color }
    }`;
  });

  const query = `
    query ($login: String!) {
      user(login: $login) {
        login
        name
        bio
        followers { totalCount }
        repositories(first: 100, privacy: PUBLIC, ownerAffiliations: OWNER, orderBy: { field: PUSHED_AT, direction: DESC }) {
          totalCount
          nodes {
            nameWithOwner
            name
            description
            stargazerCount
            forkCount
            pushedAt
            isFork
            primaryLanguage { name color }
          }
        }
        contributionsCollection {
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
                contributionLevel
              }
            }
          }
        }
      }
      ${repoAliases.join('\n')}
    }
  `;

  const levelMap = {
    NONE: 0,
    FIRST_QUARTILE: 1,
    SECOND_QUARTILE: 2,
    THIRD_QUARTILE: 3,
    FOURTH_QUARTILE: 4,
  };

  const json = await fetchJson('https://api.github.com/graphql', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: user } }),
  });

  if (json.errors?.length) {
    throw new Error(`GraphQL error: ${json.errors.map((e) => e.message).join('; ')}`);
  }

  const u = json.data?.user;
  if (!u) throw new Error(`User ${user} not found via GraphQL`);

  const allRepos = u.repositories?.nodes || [];
  const totalStars = allRepos.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);
  const publicRepos = u.repositories?.totalCount ?? allRepos.length;

  const calendar = u.contributionsCollection?.contributionCalendar;
  const rawDays = [];
  for (const w of calendar?.weeks || []) {
    for (const d of w.contributionDays || []) {
      rawDays.push({
        date: d.date,
        count: d.contributionCount || 0,
        level: levelMap[d.contributionLevel] ?? countToLevel(d.contributionCount || 0),
      });
    }
  }
  const days = normalizeDays(rawDays);
  const totalContributions =
    calendar?.totalContributions ?? days.reduce((sum, d) => sum + d.count, 0);

  const repos = {};
  worksRepos.forEach((full, i) => {
    const r = json.data?.[`repo_${i}`];
    if (r) {
      repos[full] = {
        fullName: r.nameWithOwner,
        name: r.name,
        description: r.description || '',
        stars: r.stargazerCount || 0,
        forks: r.forkCount || 0,
        language: r.primaryLanguage?.name || '',
        languageColor: r.primaryLanguage?.color || '',
        pushedAt: r.pushedAt || r.updatedAt || '',
        url: r.url || `https://github.com/${full}`,
      };
    }
  });

  const nonForkRepos = allRepos.filter((r) => !r.isFork);
  const latest = nonForkRepos[0] || allRepos[0] || null;

  return {
    source: 'graphql',
    user: u.login,
    name: u.name || config.name || u.login,
    bio: u.bio || '',
    followers: u.followers?.totalCount || 0,
    publicRepos,
    totalStars,
    latestPushedRepo: latest
      ? {
          fullName: latest.nameWithOwner,
          name: latest.name,
          pushedAt: latest.pushedAt || '',
        }
      : null,
    repos,
    contributions: {
      total: totalContributions,
      ...computeStreaks(days),
      days,
    },
  };
}

function parseContributionsHtml(html) {
  const tooltipCounts = new Map();
  const tipRegex = /<tool-tip[^>]*for="([^"]+)"[^>]*>([^<]+)<\/tool-tip>/g;
  for (const m of html.matchAll(tipRegex)) {
    const id = m[1];
    const text = m[2].trim();
    if (/^No contributions\b/i.test(text)) {
      tooltipCounts.set(id, 0);
    } else {
      const c = text.match(/([\d,]+)\s+contributions?/i);
      if (c) tooltipCounts.set(id, Number(c[1].replace(/,/g, '')) || 0);
    }
  }

  const rawDays = [];
  const tdRegex = /<td\b[^>]*data-date="(\d{4}-\d{2}-\d{2})"[^>]*>/g;
  for (const m of html.matchAll(tdRegex)) {
    const tag = m[0];
    const date = m[1];
    const idMatch = tag.match(/\bid="([^"]+)"/);
    const levelMatch = tag.match(/\bdata-level="(\d)"/);
    const id = idMatch ? idMatch[1] : '';
    const level = levelMatch ? Number(levelMatch[1]) : 0;
    const count = id && tooltipCounts.has(id) ? tooltipCounts.get(id) : level > 0 ? level : 0;
    rawDays.push({ date, count, level });
  }

  // GitHub renders cells row-by-row (by weekday), so normalizeDays MUST sort chronologically.
  const days = normalizeDays(rawDays);
  const totalMatch = html.match(/([\d,]+)\s+contributions?\s+in\s+the\s+last\s+year/i);
  const sumCounts = days.reduce((sum, d) => sum + d.count, 0);
  const total = totalMatch ? Number(totalMatch[1].replace(/,/g, '')) || sumCounts : sumCounts;

  return { total, days };
}

async function fetchViaPublicEndpoints() {
  const [profile, repoList, contribRes] = await Promise.all([
    fetchJson(`https://api.github.com/users/${encodeURIComponent(user)}`),
    fetchJson(`https://api.github.com/users/${encodeURIComponent(user)}/repos?sort=pushed&per_page=100`),
    fetch(`https://github.com/users/${encodeURIComponent(user)}/contributions`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; ProfileBuilder/1.0)',
        Accept: 'text/html',
      },
    }),
  ]);

  if (!contribRes.ok) {
    throw new Error(`HTTP ${contribRes.status} for contributions HTML`);
  }
  const contribHtml = await contribRes.text();
  const { total, days } = parseContributionsHtml(contribHtml);
  if (!days.length) {
    throw new Error('Could not parse any contribution cells from GitHub HTML');
  }

  const repoMap = new Map();
  for (const r of repoList) {
    repoMap.set(r.full_name.toLowerCase(), r);
  }

  const repos = {};
  for (const w of config.works || []) {
    const full = w.repo;
    if (!full) continue;
    let r = repoMap.get(full.toLowerCase());
    if (!r) {
      try {
        r = await fetchJson(`https://api.github.com/repos/${full}`);
      } catch {
        r = null;
      }
    }
    if (r) {
      repos[full] = {
        fullName: r.full_name,
        name: r.name,
        description: r.description || '',
        stars: r.stargazers_count || 0,
        forks: r.forks_count || 0,
        language: r.language || '',
        languageColor: '',
        pushedAt: r.pushed_at || r.updated_at || '',
        url: r.html_url || `https://github.com/${full}`,
      };
    }
  }

  const totalStars = repoList.reduce((sum, r) => sum + (r.stargazers_count || 0), 0);
  const nonFork = repoList.filter((r) => !r.fork);
  const latest = nonFork[0] || repoList[0] || null;

  return {
    source: 'public',
    user: profile.login || user,
    name: profile.name || config.name || user,
    bio: profile.bio || '',
    followers: profile.followers || 0,
    publicRepos: profile.public_repos ?? repoList.length,
    totalStars,
    latestPushedRepo: latest
      ? {
          fullName: latest.full_name,
          name: latest.name,
          pushedAt: latest.pushed_at || '',
        }
      : null,
    repos,
    contributions: {
      total,
      ...computeStreaks(days),
      days,
    },
  };
}

async function main() {
  let stats = null;

  if (token) {
    try {
      console.log(`Fetching stats for @${user} via GitHub GraphQL API...`);
      stats = await fetchViaGraphQL();
    } catch (err) {
      console.warn(`GraphQL fetch failed (${err.message}); falling back to public endpoints...`);
    }
  }

  if (!stats) {
    try {
      console.log(`Fetching stats for @${user} via public GitHub endpoints...`);
      stats = await fetchViaPublicEndpoints();
    } catch (err) {
      if (existsSync(STATS_PATH)) {
        console.warn(`Fetch failed (${err.message}). Keeping existing data/stats.json.`);
        return;
      }
      throw err;
    }
  }

  const now = new Date();
  const payload = {
    version: 1,
    updatedAt: formatUpdatedAt(now, timezone),
    updatedAtIso: now.toISOString(),
    timezone,
    ...stats,
  };

  mkdirSync(dirname(STATS_PATH), { recursive: true });
  writeFileSync(STATS_PATH, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
  console.log(
    `Saved data/stats.json (source=${payload.source}, repos=${payload.publicRepos}, stars=${payload.totalStars}, contributions=${payload.contributions.total}, days=${payload.contributions.days.length}, bestStreak=${payload.contributions.bestStreak}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
