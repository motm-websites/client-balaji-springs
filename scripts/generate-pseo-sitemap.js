#!/usr/bin/env node
// Builds pseo-sitemap.xml from every .html file in pseo-pages/. Run: node scripts/generate-pseo-sitemap.js
const fs = require("node:fs");
const path = require("node:path");
const { execFileSync } = require("node:child_process");

const SITE = "https://balajisprings.co.in";
const root = path.resolve(__dirname, "..");
const dir = path.join(root, "pseo-pages");

const xmlEscape = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

// Last commit date of the file; falls back to file mtime for uncommitted pages.
function lastmod(file) {
  try {
    const d = execFileSync("git", ["log", "-1", "--format=%cI", "--", file], { cwd: root, encoding: "utf8" }).trim();
    if (d) return d.slice(0, 10);
  } catch {}
  return fs.statSync(file).mtime.toISOString().slice(0, 10);
}

const urls = fs.readdirSync(dir)
  .filter((f) => f.endsWith(".html"))
  .sort()
  .map((f) => {
    const file = path.join(dir, f);
    const html = fs.readFileSync(file, "utf8");
    const tag = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*>/i);
    const href = tag && tag[0].match(/href=["']([^"']+)["']/i);
    const loc = href ? href[1] : `${SITE}/pseo-pages/${f}`;
    return `  <url>\n    <loc>${xmlEscape(loc)}</loc>\n    <lastmod>${lastmod(file)}</lastmod>\n  </url>`;
  });

const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join("\n")}\n</urlset>\n`;
fs.writeFileSync(path.join(root, "pseo-sitemap.xml"), xml);
console.log(`pseo-sitemap.xml: ${urls.length} URLs`);
