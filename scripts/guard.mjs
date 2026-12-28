// Runs first. Protects existing guides from the pSEO tool and warns about problem guides.
// It never forwards, noindexes, deletes or rewrites a guide.
import { execFileSync } from 'node:child_process';
import { ROOT, GENTLE, read, exists, write, warn, done, loadGuides, loadIndex, words, keywordKey, mainOf, textOf } from './lib.mjs';

const TOOL = (c) => c.author === 'fropel' && c.subject.startsWith('pseo:');
const NEW_SINCE = process.env.GUARD_NEW_SINCE || '2026-12-28T12:00:00+05:30'; // guides published after this count as new
const git = (...a) => execFileSync('git', a, { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'ignore'] });
const show = (sha, p) => { try { return git('show', `${sha}:${p}`); } catch { return null; } };

// 1. Restore guides that the tool changed or deleted, looking only at commits made after this script was added.
let base = '';
try { base = git('log', '--no-renames', '--diff-filter=A', '--format=%H', '--', 'scripts/guard.mjs').trim().split('\n').pop(); } catch { /* not a git checkout */ }
if (base) {
  const log = git('log', '--no-merges', '--no-renames', '--name-only', '--format=@%H%x09%an%x09%s', `${base}..HEAD`, '--', 'pseo-pages');
  const touched = new Map(); // file -> commits, newest first
  let c;
  for (const line of log.split('\n')) {
    if (line.startsWith('@')) { const [sha, author, ...s] = line.slice(1).split('\t'); c = { sha, author, subject: s.join('\t') }; }
    else if (line) touched.set(line, [...(touched.get(line) || []), c]);
  }
  const goodVersion = (file) => { // last version not written by the tool
    const human = (touched.get(file) || []).find((x) => !TOOL(x));
    return show(human ? human.sha : base, file);
  };
  for (const [file, commits] of touched) {
    if (!file.endsWith('.html') || !TOOL(commits[0])) continue;
    const good = goodVersion(file);
    if (good === null) continue; // a new guide: allowed
    if (write(file, good)) warn(`The pSEO tool changed or deleted ${file} (${commits[0].sha.slice(0, 7)}). The earlier version was restored.`);
  }
  const idx = 'pseo-pages/index.json';
  if (touched.has(idx) && TOOL(touched.get(idx)[0])) {
    const good = JSON.parse(goodVersion(idx) || '[]');
    const now = loadIndex();
    let fixed = 0;
    for (const e of good) {
      if (!exists(`pseo-pages/${e.slug}.html`)) continue;
      const i = now.findIndex((x) => x.slug === e.slug);
      if (i >= 0 && JSON.stringify(now[i]) === JSON.stringify(e)) continue;
      if (i >= 0) now[i] = e; else now.push(e);
      fixed++;
      warn(`The pSEO tool changed or removed the index.json entry "${e.slug}". It was restored.`);
    }
    if (fixed) write(idx, `${JSON.stringify(now, null, 2)}\n`);
  }
}

// 2. New guides that repeat an existing guide stay live, with a comment and a warning.
const guides = loadGuides();
const kw = Object.fromEntries(loadIndex().map((e) => [e.slug, e.keyword || e.title]));
const when = (g) => new Date(g.published || Date.now()).getTime();
for (const g of guides) {
  if (when(g) <= new Date(NEW_SINCE).getTime()) continue;
  const key = kw[g.slug] || g.short;
  const mine = words(key);
  const older = guides.filter((o) => o !== g && (when(o) < when(g) || (when(o) === when(g) && o.slug < g.slug)));
  const same = older.find((o) => keywordKey(kw[o.slug] || o.short) === keywordKey(key));
  let note;
  if (same) note = ['DUPLICATE-KEYWORD', same.slug, 'has the same keyword as'];
  else {
    const best = older.map((o) => { const w = new Set(words(kw[o.slug] || o.short)); return [mine.filter((x) => w.has(x)).length / (mine.length || 1), o.slug]; }).sort((a, b) => b[0] - a[0])[0];
    if (best && best[0] >= 0.6) note = ['DUPLICATE-TOPIC', best[1], `shares ${Math.round(best[0] * 100)}% of its words with`];
  }
  if (!note) continue;
  warn(`New guide "${g.slug}" ${note[2]} "${note[1]}". It stays live. Please review it.`);
  if (!g.html.includes('<!-- DUPLICATE-')) write(`pseo-pages/${g.slug}.html`, g.html.replace(/<\/head>/i, () => `<!-- ${note[0]}: ${note[1]} -->\n</head>`));
}

// 3. Quality warnings.
for (const g of guides) {
  const text = textOf(mainOf(g.html));
  const all = g.html.replace(/https:\/\/wa\.me\/[^"]*/g, '');
  const bad = [];
  if (g.title.length > 60) bad.push(`title is ${g.title.length} characters`);
  if (!GENTLE.has(g.slug) && /\?|^(how do|how can|how are|what|which|why|when|can|do|does|is|are|should)\b/i.test(g.title)) bad.push('question-style title');
  if (/\[(STAT|enter|insert|placeholder)|YOUR_LIVE_DOMAIN|lorem ipsum|image alt text/i.test(text)) bad.push('placeholder text');
  if (/<t[dh][^>]*>\s*<\/t[dh]>/.test(g.main)) bad.push('empty table cell');
  if (/href="tel:/i.test(all) || /(?:\+91[\s-]?|\b0)?\b[6-9]\d{4}[\s-]?\d{5}\b/.test(text)) bad.push('phone number');
  if (/\b(plot|gat|survey|shed) no\b|\bpin ?code\b|[a-z] ?[-–] ?[1-9]\d{2} ?\d{3}\b/i.test(text)) bad.push('possible address');
  if (/(?:https?:)?\/\/(?:www\.)?balajisprings\.com/i.test(all)) bad.push('link to balajisprings.com');
  if (bad.length) warn(`${g.slug}: ${bad.join('; ')}`);
}
done('guard');
