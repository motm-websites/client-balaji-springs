// Builds everything that depends on the list of guides: related guides, the guides page, the homepage blocks,
// both sitemaps, index.json and llms.txt. Dates come from the guides, never from git.
import { SITE, SITE_NAME, BRAND, EMAIL, HOME_UPDATED, MIN_INBOUND, OWNER_INBOUND, OG_IMAGE, ORG_ID, TITLE_SUFFIX,
  exists, read, write, warn, done, loadGuides, loadIndex, words, esc, ld, url, waLink, humanDate, indiaDate, stamp } from './lib.mjs';

const guides = loadGuides().sort((a, b) => new Date(b.published) - new Date(a.published) || a.slug.localeCompare(b.slug));
const bySlug = new Map(guides.map((g) => [g.slug, g]));
const oldIndex = loadIndex();
const entry = new Map(oldIndex.map((e) => [e.slug, e]));
for (const e of oldIndex) if (!bySlug.has(e.slug)) warn(`index.json lists "${e.slug}" but the page does not exist. The entry was left out.`);

// ---- index.json follows the pages ----
write('pseo-pages/index.json', `${JSON.stringify(guides.map((g) => ({
  ...entry.get(g.slug), slug: g.slug, path: `/pseo-pages/${g.slug}.html`, title: g.short, keyword: entry.get(g.slug)?.keyword || g.short,
  description: g.description, publishedAt: g.published, dateModified: g.modified })), null, 2)}\n`);
const keyword = (g) => entry.get(g.slug)?.keyword || g.short;

// ---- related guides: closest topics first, then balanced ----
const RELATED = /<!-- related-guides:start -->[\s\S]*?<!-- related-guides:end -->/;
const groups = [/garage|door|shutter/, /agricultur|farm|tractor|tine/, /automotive|vehicle|iatf|ppap|tier/, /torsion|wound/, /compression/, /extension/, /cost|quotation|bulk|spare/, /import|export|oversea|incoterm|hs-code|european|sourcing/, /coating|material|corrosion|embrittle/, /manufacturer|supplier|audit|iso/, /select|choose|types|specif|measure|deflection|force/];
const tags = (g) => groups.map((re) => re.test(`${g.slug} ${keyword(g).toLowerCase()}`));
const info = new Map(guides.map((g) => [g.slug, { w: words(`${keyword(g)} ${g.short}`), t: tags(g) }]));
const df = {};
for (const { w } of info.values()) for (const x of w) df[x] = (df[x] || 0) + 1;
const score = (a, b) => {
  const A = info.get(a), B = info.get(b);
  let s = 0;
  for (const x of A.w) if (B.w.includes(x)) s += Math.log(1 + guides.length / df[x]);
  A.t.forEach((v, i) => { if (v && B.t[i]) s += 1.5; });
  return s;
};
const slugs = guides.map((g) => g.slug).sort();
const inText = new Map(guides.map((g) => [g.slug, new Set([...g.main.replace(RELATED, '').matchAll(/href="\/pseo-pages\/([a-z0-9-]+)\.html/g)].map((m) => m[1]).filter((s) => s !== g.slug && bySlug.has(s)))]));
const ranked = new Map(slugs.map((s) => [s, slugs.filter((o) => o !== s && !inText.get(s).has(o)).sort((x, y) => score(s, y) - score(s, x) || x.localeCompare(y))]));
const rel = new Map(slugs.map((s) => [s, ranked.get(s).slice(0, 4)]));
const need = (s) => OWNER_INBOUND[s] || MIN_INBOUND;
const inbound = (s) => slugs.filter((o) => o !== s && (inText.get(o).has(s) || rel.get(o).includes(s))).length;
for (let pass = 0; pass < 20; pass++) {
  const short = slugs.filter((s) => inbound(s) < need(s));
  if (!short.length) break;
  for (const s of short) {
    const sources = slugs.filter((o) => o !== s && !inText.get(o).has(s) && !rel.get(o).includes(s)).sort((x, y) => score(y, s) - score(x, s) || x.localeCompare(y));
    for (const o of sources) {
      if (inbound(s) >= need(s)) break;
      const list = rel.get(o);
      const drop = [...list].reverse().find((t) => inbound(t) > need(t));
      if (drop) list[list.indexOf(drop)] = s;
    }
  }
}
for (const s of slugs) if (inbound(s) < need(s)) warn(`${s} has only ${inbound(s)} inbound links (needs ${need(s)}).`);
for (const g of guides) {
  const items = rel.get(g.slug).map((s) => `        <li><a href="/pseo-pages/${s}.html">${esc(bySlug.get(s).short)}</a></li>`).join('\n');
  const block = `<!-- related-guides:start -->
    <section class="bs-related">
      <h2>Related guides</h2>
      <ul>
${items}
      </ul>
    </section>
    <!-- related-guides:end -->`;
  write(`pseo-pages/${g.slug}.html`, g.html.replace(RELATED, () => block));
}

// ---- guides page ----
const newest = guides.map((g) => indiaDate(g.modified)).sort().pop();
const pageTitle = `Spring Buying & Design Guides${TITLE_SUFFIX}`;
const pageDesc = 'Practical guides for spring buyers and design engineers: how to choose, specify, test and source compression, extension and torsion springs from India.';
const pageUrl = `${SITE}/pseo-pages/`;
const card = (g) => `<li class="bs-card"><h2><a href="/pseo-pages/${g.slug}.html">${esc(g.short)}</a></h2><p>${esc(g.description)}</p><p class="bs-updated">Updated: <time datetime="${indiaDate(g.modified)}">${humanDate(indiaDate(g.modified))}</time></p></li>`;
write('pseo-pages/index.html', stamp(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<!-- lpb-head:start --><!-- lpb-head:end -->
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(pageTitle)}</title>
<meta name="description" content="${esc(pageDesc)}">
<link rel="canonical" href="${pageUrl}">
<link rel="icon" href="/favicon.ico" sizes="any">
<link rel="stylesheet" href="/assets/pseo.css">
${Object.entries({ 'og:title': pageTitle, 'og:description': pageDesc, 'og:url': pageUrl, 'og:image': OG_IMAGE, 'og:type': 'website', 'og:site_name': SITE_NAME }).map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`).join('\n')}
<meta name="twitter:card" content="summary_large_image">
${ld({ '@context': 'https://schema.org', '@type': 'ItemList', name: SITE_NAME, numberOfItems: guides.length, itemListElement: guides.map((g, i) => ({ '@type': 'ListItem', position: i + 1, name: g.short, url: url(g.slug) })) })}
${ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE}/` }, { '@type': 'ListItem', position: 2, name: 'Guides', item: pageUrl }] })}
</head>
<body>
<!-- lpb-header:start --><!-- lpb-header:end -->
<main class="bs-guides">
  <div class="bs-wrap">
    <nav class="bs-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">›</span> <span aria-current="page">Guides</span></nav>
    <h1>Spring Buying &amp; Design Guides</h1>
    <p class="bs-intro">These guides help engineers and purchase teams choose, specify and source springs. They are written by Balaji Springs, a custom spring manufacturer in India since 1967.</p>
    <p class="bs-search"><label for="bs-q">Search the guides</label><input id="bs-q" type="search" placeholder="For example: torsion, cost, export" autocomplete="off"></p>
    <p id="bs-count" class="bs-updated" aria-live="polite">${guides.length} guides</p>
    <ul class="bs-cards" id="bs-list">
${guides.map((g) => `      ${card(g)}`).join('\n')}
    </ul>
  </div>
  <section class="bs-band">
    <h2>Need a spring made to your drawing?</h2>
    <p>Send us your drawing, sample details or application, and we will review the requirement with you.</p>
    <p class="bs-cta-actions"><a class="pseo-cta-button" href="/#contact">Request a Quote</a> <a class="pseo-cta-button bs-cta-wa" href="${waLink('Hello, I have a spring requirement.')}" target="_blank" rel="noopener">Send your drawing on WhatsApp</a></p>
  </section>
</main>
<script>
(function () {
  var q = document.getElementById('bs-q'), n = document.getElementById('bs-count'), li = [].slice.call(document.querySelectorAll('#bs-list li'));
  q.addEventListener('input', function () {
    var w = q.value.toLowerCase().split(/\\s+/).filter(Boolean), c = 0;
    li.forEach(function (el) {
      var t = el.textContent.toLowerCase(), ok = w.every(function (x) { return t.indexOf(x) > -1; });
      el.hidden = !ok; if (ok) c++;
    });
    n.textContent = c === 1 ? '1 guide' : c + ' guides';
  });
})();
</script>
<!-- lpb-footer:start --><!-- lpb-footer:end -->
</body>
</html>
`));

// ---- homepage: latest guides and site schema ----
if (exists('index.html')) {
  let home = read('index.html');
  const latest = guides.slice(0, 6).map((g) => `            <li><a href="/pseo-pages/${g.slug}.html">${esc(g.short)}</a></li>`).join('\n');
  home = home.replace(/<!-- latest-guides:start -->[\s\S]*?<!-- latest-guides:end -->/, () => `<!-- latest-guides:start -->
          <ul class="bs-links">
${latest}
          </ul>
          <!-- latest-guides:end -->`);
  // LATER: add parentOrganization + sameAs for the main site after it is cleaned
  const sameAs = [...read('partials/footer.html').matchAll(/href="(https:\/\/(?:www\.)?(?:linkedin|facebook|x|instagram|youtube)\.com\/[^"]+)"/g)].map((m) => m[1]);
  home = home.replace(/<!-- site-schema:start -->[\s\S]*?<!-- site-schema:end -->/, () => `<!-- site-schema:start -->
${ld({ '@context': 'https://schema.org', '@graph': [
    { '@type': 'Organization', '@id': ORG_ID, name: BRAND, alternateName: SITE_NAME, url: `${SITE}/`, logo: `${SITE}/assets/Balaji_Logo.webp`, foundingDate: '1967', email: EMAIL, sameAs },
    { '@type': 'WebSite', '@id': `${SITE}/#website`, name: SITE_NAME, url: `${SITE}/`, publisher: { '@id': ORG_ID } }] })}
<!-- site-schema:end -->`);
  write('index.html', home);
}

// ---- sitemaps and llms.txt ----
const map = (rows) => `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows.map(([loc, mod]) => `  <url>\n    <loc>${loc}</loc>\n    <lastmod>${mod}</lastmod>\n  </url>`).join('\n')}\n</urlset>\n`;
write('pseo-sitemap.xml', map([[pageUrl, newest], ...[...guides].sort((a, b) => a.slug.localeCompare(b.slug)).map((g) => [url(g.slug), indiaDate(g.modified)])]));
const homeDate = [HOME_UPDATED, ...guides.map((g) => indiaDate(g.published))].sort().pop();
write('sitemap.xml', map([[`${SITE}/`, homeDate]]));
write('llms.txt', `# ${SITE_NAME}

> ${BRAND} is a custom spring manufacturer in India since 1967. It makes compression, extension, torsion and double-torsion springs to customer-approved drawings and specifications.

## Contact

- [Enquiry form](${SITE}/#contact)
- [WhatsApp](${waLink('Hello, I have a spring requirement.')})
- Email: ${EMAIL}

## Guides

${guides.map((g) => `- [${g.short}](${url(g.slug)}): ${g.description}`).join('\n')}
`);
done('build');
