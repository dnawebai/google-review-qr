#!/usr/bin/env node
"use strict";
/* Build audit reports from a collected data file (Google Maps via SerpApi + homepage audit):
     node scripts/build-reports.cjs reports/data-YYYY-MM-DD.json
   Writes reports/<slug>/report.html and report.pdf (reports/ is gitignored: reports are private). */
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "..");
const C = require(path.join(root, "docs/client-reviews/core.js"));

const file = process.argv[2];
const date = (file.match(/(\d{4}-\d{2}-\d{2})/) || [])[1] || new Date().toISOString().slice(0, 10);
const data = JSON.parse(fs.readFileSync(file, "utf8"));
const pretty = C.fmtDate(date).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());

function facts(name, d) {
  return C.factsFromData(name, d, { date, source: "via SerpApi" });
}

(async () => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const index = [];
  for (const [name, d] of Object.entries(data)) {
    const r = facts(name, d), slug = C.slugify(name), dir = path.join(root, "reports", slug);
    fs.mkdirSync(dir, { recursive: true });
    const html = C.reportDocument(r);
    const base = C.reportFileName(r.name);
    for (const old of fs.readdirSync(dir)) if (/^report\.(html|pdf|png)$|Business Performance Audit/.test(old)) fs.unlinkSync(path.join(dir, old));
    fs.writeFileSync(path.join(dir, base + ".html"), html);
    fs.writeFileSync(path.join(dir, "facts.json"), JSON.stringify(r, null, 2));
    await page.setContent(html, { waitUntil: "load" });
    await page.setViewportSize({ width: 860, height: 1120 });
    await page.emulateMedia({ media: "print" });
    await page.evaluate(() => document.fonts.ready);
    const zoom = await page.evaluate(src => (0, eval)("(" + src + ")")(document), C.fitOnePage.toString());
    await page.pdf({ path: path.join(dir, base + ".pdf"), format: "Letter", printBackground: true, margin: { top: 0, bottom: 0, left: 0, right: 0 } });
    await page.emulateMedia({ media: "screen" });
    await page.locator(".page").screenshot({ path: path.join(dir, base + ".png") });
    if (zoom < 1) console.warn(`${name}: scaled to ${Math.round(zoom * 100)}% to fit one page`);
    index.push(`${name}: ${r.rating ?? "no rating"}★ (${r.reviewCount ?? 0}) · rank ${r.benchmark.rank ?? "–"}/${r.benchmark.total} · SEO ${r.seoOverall} · uplift ${r.revenue.low}-${r.revenue.high}%`);
  }
  await browser.close();
  console.log(index.join("\n"));
})().catch(e => { console.error(e); process.exit(1); });
