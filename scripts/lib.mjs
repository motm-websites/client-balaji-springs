// Shared helpers for guard.mjs, normalize.mjs and build.mjs. Node only, no npm packages.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const SITE_NAME = 'Balaji Springs Guides'; // the name of this site, defined once
export const BRAND = 'Balaji Springs';
export const TITLE_SUFFIX = ` | ${BRAND}`;
export const SITE = 'https://balajisprings.co.in';
export const EMAIL = 'bsplsales@balajisprings.com';
export const WA_BASE = 'https://wa.me/918484932492?text=';
export const HOME_UPDATED = '2026-12-28'; // change this when the homepage text changes
export const MIN_INBOUND = 3;
export const OWNER_INBOUND = {
  'agricultural-spring-manufacturers-in-india': 8,
  'torsion-spring-manufacturer-supplier-india': 6,
  'automotive-spring-manufacturer-in-india': 6,
  'spring-manufacturers-and-exporters-in-india': 6,
  'best-spring-manufacturers-in-india': 6,
};
// Pages that already rank: their H1, first paragraph and question-style titles stay as they are.
export const GENTLE = new Set(`what-is-a-torsion-spring what-is-a-compression-spring-and-how-does-it-work
how-to-select-the-right-spring-for-your-application what-springs-are-used-in-agricultural-machinery
complete-guide-to-compression-springs spring-selection-guide-for-design-engineers what-is-rapid-spring-prototyping
compression-springs-vs-extension-springs spring-coating-and-surface-treatment-guide
what-are-working-load-and-deflection-in-a-spring disc-spring-vs-coil-spring types-of-springs-and-their-applications
how-much-do-custom-springs-cost-in-india how-springs-are-manufactured
wire-forms-vs-springs-what-is-the-difference`.split(/\s+/));

export const ROOT = process.env.SITE_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const at = (...p) => path.join(ROOT, ...p);
export const read = (p) => fs.readFileSync(at(p), 'utf8');
export const exists = (p) => fs.existsSync(at(p));
let changed = 0;
export function write(p, text) {
  if (exists(p) && read(p) === text) return false;
  fs.mkdirSync(path.dirname(at(p)), { recursive: true });
  fs.writeFileSync(at(p), text);
  changed++;
  console.log(`  wrote ${p}`);
  return true;
}
export const done = (name) => console.log(`${name}: ${changed} file(s) changed`);
export function warn(msg) {
  console.log(`\n!!!!!!!!!! WARNING: ${msg}`);
  if (process.env.GITHUB_ACTIONS) console.log(`::warning::${msg}`);
}

export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export const unesc = (s) => s.replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&#0?39;|&apos;|&#x27;/gi, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
export const textOf = (h) => unesc(h.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').replace(/ ([.,;:?!])/g, '$1').trim();
export const waLink = (msg) => esc(WA_BASE + encodeURIComponent(msg));
export const ld = (o) => `<script type="application/ld+json">${JSON.stringify(o).replace(/</g, '\\u003c')}</script>`;
export const ORG_ID = `${SITE}/#organization`;
export const orgRef = { '@type': 'Organization', '@id': ORG_ID, name: BRAND };
export const OG_IMAGE = `${SITE}/assets/og-image.jpg`;
export const url = (slug) => `${SITE}/pseo-pages/${slug}.html`;
export const humanDate = (d) => {
  const [y, m, day] = d.slice(0, 10).split('-').map(Number);
  return `${day} ${'January February March April May June July August September October November December'.split(' ')[m - 1]} ${y}`;
};
// Calendar date in India for any ISO date string.
export const indiaDate = (iso) => (/^\d{4}-\d\d-\d\d$/.test(iso) ? iso : new Date(new Date(iso).getTime() + 19800000).toISOString().slice(0, 10));

export const mainOf = (h) => (h.match(/<main class="pseo-generated-content[\s\S]*<\/main>/) || [''])[0];
export const headOf = (h) => h.slice(0, h.search(/<\/head>/i));
export const stripSuffix = (t) => t.replace(/\s*\|\s*Balaji Springs( Guides)?\s*$/, '');

export function parseGuide(html, slug) {
  const head = headOf(html);
  const main = mainOf(html);
  const lds = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return {}; } });
  const article = lds.find((o) => o['@type'] === 'Article') || {};
  const title = unesc((head.match(/<title>([\s\S]*?)<\/title>/) || [, ''])[1]).trim();
  const faqs = [...main.matchAll(/<details class="faq-item"[^>]*>\s*<summary>([\s\S]*?)<\/summary>([\s\S]*?)<\/details>/g)].map((m) => ({ q: textOf(m[1]), a: textOf(m[2]) }));
  return {
    slug, html, main, title, short: stripSuffix(title),
    description: unesc((head.match(/<meta name="description" content="([^"]*)"/) || [, ''])[1]),
    h1: textOf((main.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [, ''])[1]),
    published: article.datePublished || '', modified: article.dateModified || article.datePublished || '', faqs,
  };
}
export const guideFiles = () => fs.readdirSync(at('pseo-pages')).filter((f) => f.endsWith('.html') && f !== 'index.html').sort();
export const loadGuides = () => guideFiles().map((f) => parseGuide(read(`pseo-pages/${f}`), f.slice(0, -5)));
export const loadIndex = () => JSON.parse(read('pseo-pages/index.json'));

// ---- header/footer/head partials: same result as the deploy service, so the repo is correct on its own ----
const MARK = Object.fromEntries(['head', 'header', 'footer'].map((n) => [n, [`<!-- lpb-${n}:start — edit partials/${n}.html, not this block -->`, `<!-- lpb-${n}:end -->`]]));
export function stamp(html) {
  for (const n of ['head', 'header', 'footer']) {
    const block = `${MARK[n][0]}\n${read(`partials/${n}.html`).trim()}\n${MARK[n][1]}`;
    const re = new RegExp(`<!-- lpb-${n}:start[^>]*-->[\\s\\S]*?<!-- lpb-${n}:end -->`);
    if (re.test(html)) html = html.replace(re, () => block);
    else if (n === 'head') {
      html = html.replace(/<script\b[^>]*>[\s\S]*?<\/script>\s*/gi, (s) => (/G-9QQGJND1RY/.test(s) ? '' : s));
      html = html.replace(/(<head[^>]*>[\s\S]*?<meta\b[^>]*charset[^>]*>)/i, (m) => `${m}\n${block}`);
    } else if (n === 'header') html = html.replace(/(<body[^>]*>)\s*(?:<(header|nav)\b[\s\S]*?<\/\2>)?/i, (m, b) => `${b}\n${block}`);
    else html = html.replace(/(?:<footer\b(?:(?!<footer\b)[\s\S])*?<\/footer>\s*)?<\/body>/i, () => `${block}\n</body>`);
  }
  return html;
}

// ---- words and similarity ----
const STOP = new Set('a an and are as at be by can do does for from how in into is it its of on or should the their them there to vs we what when which why with you your spring springs guide explained'.split(' '));
const MAKER = new Set('best top leading company manufacturer manufacturing maker supplier supply'.split(' '));
const singular = (w) => (w.length > 3 && w.endsWith('ies') ? `${w.slice(0, -3)}y` : w.length > 3 && w.endsWith('s') && !w.endsWith('ss') ? w.slice(0, -1) : w);
export const words = (s) => [...new Set(s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').map(singular).filter((w) => w && !STOP.has(w)).map((w) => (MAKER.has(w) ? 'maker' : w)))];
export const keywordKey = (s) => words(s).filter((w) => w !== 'maker').sort().join(' ');
