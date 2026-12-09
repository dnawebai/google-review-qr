#!/usr/bin/env node
"use strict";
/* Build a client review pack from a JSON file:
     node scripts/build-client.cjs clients/aveiro-bakery.json [--png]
   Writes docs/r/<slug>/index.html (customer review page), poster.svg, qr.svg and, with --png,
   poster.png and qr.png rendered by the preinstalled Chromium (Playwright). */
const fs = require("node:fs"), path = require("node:path");
const root = path.resolve(__dirname, "..");
const C = require(path.join(root, "docs/client-reviews/core.js"));
const qrcode = require(path.join(root, "docs/vendor/qrcode-generator.js"));

async function main() {
  const file = process.argv[2];
  if (!file) { console.error("usage: build-client.cjs <client.json> [--png]"); process.exit(2); }
  const cfg = JSON.parse(fs.readFileSync(file, "utf8"));
  const slug = cfg.slug || C.slugify(cfg.name);
  const client = Object.assign({}, cfg, { slug, landingUrl: C.landingUrl(cfg.base || C.DEFAULT_BASE, slug) });
  if (!client.review && cfg.placeId) client.review = C.reviewFromPlaceId(cfg.placeId);
  if (cfg.logoSvgFile) {
    const svg = fs.readFileSync(path.resolve(path.dirname(file), cfg.logoSvgFile), "utf8").trim();
    const vb = (svg.match(/viewBox="([^"]+)"/) || [])[1];
    const inner = svg.replace(/^[\s\S]*?<svg[^>]*>/, "").replace(/<\/svg>\s*$/, "");
    client.logoSvg = `<svg class="logo" viewBox="${vb}" role="img" aria-label="${C.esc(cfg.name)}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
    client.logoSvgInner = `<svg x="330" y="28" width="364" height="220" viewBox="${vb}">${inner}</svg>`;
  }
  const out = path.join(root, "docs/r", slug);
  fs.mkdirSync(out, { recursive: true });
  const landing = C.landingHTML(client);
  fs.writeFileSync(path.join(out, "index.html"), landing);
  for (const extra of cfg.alsoWrite || []) fs.writeFileSync(path.join(root, extra), landing);
  const poster = C.posterSVG(client, { qrcode });
  fs.writeFileSync(path.join(out, "poster.svg"), poster);
  fs.writeFileSync(path.join(out, "qr.svg"), C.qrSVG(client.landingUrl, qrcode));
  fs.writeFileSync(path.join(out, "client.json"), JSON.stringify({ name: client.name, slug, review: client.review, landingUrl: client.landingUrl, accent: client.accent || C.DEFAULT_ACCENT }, null, 2) + "\n");
  if (process.argv.includes("--png")) {
    const { chromium } = require("playwright");
    const browser = await chromium.launch();
    const page = await browser.newPage({ viewport: { width: 1024, height: 1536 }, deviceScaleFactor: 2 });
    await page.setContent(`<html><body style="margin:0">${poster}</body></html>`);
    await page.locator("svg").first().screenshot({ path: path.join(out, "poster.png") });
    await page.setViewportSize({ width: 600, height: 600 });
    await page.setContent(`<html><body style="margin:0">${C.qrSVG(client.landingUrl, qrcode).replace(/width="\d+" height="\d+"/, 'width="600" height="600"')}</body></html>`);
    await page.locator("svg").screenshot({ path: path.join(out, "qr.png") });
    await browser.close();
  }
  console.log(`Built ${slug}: ${client.landingUrl} -> ${client.review}`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
