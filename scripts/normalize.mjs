// Brings every guide to the site standard: schema, og tags, breadcrumb, updated line, one CTA, shared CSS, partials.
// It never rewrites body text and never changes dateModified.
import { createHash } from 'node:crypto';
import { SITE, SITE_NAME, OG_IMAGE, orgRef, read, exists, write, warn, done, guideFiles, parseGuide, stamp, esc, ld, url, waLink, humanDate, indiaDate } from './lib.mjs';

const md5 = (s) => createHash('md5').update(s).digest('hex');
// The inline CSS blocks the pSEO tool puts in every guide. All of them are in /assets/pseo.css.
const KNOWN_CSS = new Set(JSON.parse(read('scripts/known-css.json')));

// The pSEO tool repeats the figures of a chart three times: in the picture, its hidden title and a hidden table.
// Keep one heading, one visible table and the source line.
function cleanChart(fig) {
  const table = (fig.match(/<table[^>]*>([\s\S]*?)<\/table>/) || [])[1];
  if (!table) return fig;
  const heading = (fig.match(/<caption>([\s\S]*?)<\/caption>/) || [, 'Key figures at a glance'])[1];
  const source = (fig.match(/<figcaption[^>]*>([\s\S]*?)<\/figcaption>/) || [])[1];
  return `<h3>${heading}</h3>\n<table>${table.replace(/<caption>[\s\S]*?<\/caption>/, '')}</table>${source ? `\n<p>${source}</p>` : ''}\n`;
}

export function normalizeGuide(html, slug) {
  const g = parseGuide(html, slug);
  let end = html.search(/<\/head>/i);
  let head = html.slice(0, end);
  let rest = html.slice(end);

  // Shared CSS: replaced only when every inline block is a known one.
  const partial = (head.match(/<!-- lpb-head:start[\s\S]*?<!-- lpb-head:end -->/) || [''])[0];
  const own = partial ? head.replace(partial, () => '') : head;
  const styles = [...own.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)];
  if (styles.length) {
    if (styles.every((m) => KNOWN_CSS.has(md5(m[1])))) {
      let first = true;
      head = head.replace(/<style[^>]*>([\s\S]*?)<\/style>\n?/g, () => { if (!first) return ''; first = false; return '<link rel="stylesheet" href="/assets/pseo.css">\n'; });
    } else warn(`${slug}: inline CSS is not the usual pSEO CSS, so it was left in the page.`);
  }
  if (!partial) head = head.replace(/<link\b[^>]*fonts\.(?:googleapis|gstatic)\.com[^>]*>\s*/g, '');

  // Meta and schema
  head = head.replace(/<!-- bs-seo:start -->[\s\S]*?<!-- bs-seo:end -->\n?/, '')
    .replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '')
    .replace(/<meta (?:property="(?:og|article):|name="twitter:)[^>]*>\s*/g, '')
    .replace(/<link\b[^>]*rel="(?:shortcut )?icon"[^>]*>\s*/g, '');
  const published = g.published || new Date().toISOString();
  const modified = g.modified || published;
  const seo = ['<!-- bs-seo:start -->',
    '<link rel="icon" href="/favicon.ico" sizes="any">',
    ...Object.entries({ 'og:title': g.title, 'og:description': g.description, 'og:url': url(slug), 'og:image': OG_IMAGE, 'og:type': 'article', 'og:site_name': SITE_NAME }).map(([k, v]) => `<meta property="${k}" content="${esc(v)}">`),
    '<meta name="twitter:card" content="summary_large_image">',
    ld({ '@context': 'https://schema.org', '@type': 'Article', headline: g.h1, description: g.description, image: OG_IMAGE, mainEntityOfPage: url(slug), datePublished: published, dateModified: modified, author: orgRef, publisher: orgRef }),
    ld({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [['Home', `${SITE}/`], ['Guides', `${SITE}/pseo-pages/`], [g.short, url(slug)]].map(([name, item], i) => ({ '@type': 'ListItem', position: i + 1, name, item })) }),
    ...(g.faqs.length ? [ld({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) })] : []),
    '<!-- bs-seo:end -->'].join('\n');
  head = `${head.trimEnd()}\n${seo}\n`;

  // Visible parts
  const m0 = rest.indexOf('<main class="pseo-generated-content');
  const m1 = rest.lastIndexOf('</main>');
  if (m0 < 0 || m1 < 0) { warn(`${slug}: no guide content area found.`); return html; }
  let main = rest.slice(m0, m1);
  main = main.replace(/<script type="application\/ld\+json">[\s\S]*?<\/script>\s*/g, '')
    .replace(/<nav class="bs-crumbs"[\s\S]*?<\/nav>\s*/, '')
    .replace(/\s*<p class="bs-updated">[\s\S]*?<\/p>/, '')
    .replace(/<div class="pseo-aside-cta">[\s\S]*?<\/div>/g, '')
    .replace(/<a\b[^>]*class="pseo-floating-cta[^>]*>[\s\S]*?<\/a>/g, '')
    .replace(/<div class="pseo-resource-cta">[\s\S]*?<\/div>/g, '')
    .replace(/<section class="pseo-related-pages">[\s\S]*?<\/section>\s*/g, '')
    .replace(/href="#contact"/g, 'href="/#contact"')
    .replace(/<figure class="pseo-figure pseo-chart"[\s\S]*?<\/figure>/g, cleanChart);
  const day = indiaDate(modified);
  main = main.replace(/<h1[^>]*>[\s\S]*?<\/h1>/, (h1) => `<nav class="bs-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> <span aria-hidden="true">›</span> <a href="/pseo-pages/">Guides</a> <span aria-hidden="true">›</span> <span aria-current="page">${esc(g.short)}</span></nav>
    ${h1}
    <p class="bs-updated">Updated: <time datetime="${day}">${humanDate(day)}</time></p>`);
  const ctas = [...main.matchAll(/<section class="pseo-cta"[^>]*>([\s\S]*?)<\/section>\s*/g)];
  const old = ctas.length ? ctas[ctas.length - 1][1] : '';
  const ctaHead = (old.match(/<h2[^>]*>[\s\S]*?<\/h2>/) || ['<h2>Discuss your spring requirement</h2>'])[0];
  const ctaText = (old.match(/<p[^>]*>[\s\S]*?<\/p>/) || ['<p>Share your drawing, sample or application details with Balaji Springs.</p>'])[0];
  const cta = `<section class="pseo-cta">
      ${ctaHead}
      ${ctaText}
      <p class="bs-cta-actions"><a class="pseo-cta-button" href="/#contact">Request a Quote</a> <a class="pseo-cta-button bs-cta-wa" href="${waLink(`Hello, I'm enquiring about: ${g.h1}`)}" target="_blank" rel="noopener">Send your drawing on WhatsApp</a></p>
    </section>`;
  main = main.replace(/<section class="pseo-cta"[^>]*>[\s\S]*?<\/section>\s*/g, '');
  let related = '<!-- related-guides:start -->\n<!-- related-guides:end -->';
  main = main.replace(/<!-- related-guides:start -->[\s\S]*?<!-- related-guides:end -->\s*/, (r) => { related = r.trim(); return ''; });
  main = main.trimEnd().replace(/(?:\s*<\/div>)*$/, (tail) => `\n    ${related}\n    ${cta}${tail.replace(/\s+/g, '')}\n`);
  rest = rest.slice(0, m0) + main + rest.slice(m1);
  return stamp(head + rest);
}

for (const f of guideFiles()) {
  const p = `pseo-pages/${f}`;
  write(p, normalizeGuide(read(p), f.slice(0, -5)));
}
if (exists('index.html')) write('index.html', stamp(read('index.html')));
done('normalize');
