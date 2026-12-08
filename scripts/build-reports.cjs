#!/usr/bin/env node
"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { execFileSync } = require("node:child_process");
const { chromium } = require("playwright");
const C = require("../app/web/core.js");
const { researchReviewDistribution } = require("./audit-review-evidence.cjs");

const root = path.resolve(__dirname, "..");

function verifyPdf(pdf) {
  const info = execFileSync("pdfinfo", ["-"], { input: pdf, encoding: "utf8" });
  const dimensions = info.match(/^Page size:\s+([\d.]+) x ([\d.]+) pts/m);
  if (!/^Pages:\s+1\s*$/m.test(info) || !dimensions ||
      Math.abs(Number(dimensions[1]) - 595.28) > 1 || Math.abs(Number(dimensions[2]) - 841.89) > 1) {
    throw Error("PDF is not exactly one A4 portrait page.");
  }
  const printText = execFileSync("pdftotext", ["-layout", "-", "-"], { input: pdf, encoding: "utf8" });
  if (!printText.includes("EVIDENCE & LIMITATIONS") || !printText.includes("1/1")) {
    throw Error("Required text is missing from the PDF.");
  }
}

async function build() {
  const [file, directory] = process.argv.slice(2);
  if (!file) throw Error("Usage: node scripts/build-reports.cjs <research.json> [output-directory]");
  const output = directory ? path.resolve(directory) : path.join(root, "reports");
  const data = JSON.parse(await fs.readFile(file, "utf8"));
  const fallbackDate = path.basename(file).match(/\d{4}-\d{2}-\d{2}/)?.[0];
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 860, height: 1150 }, deviceScaleFactor: 2 });
    let failed = false;
    for (const [name, evidence] of Object.entries(data)) {
      try {
        const researched = evidence.facts
          ? await researchReviewDistribution(evidence.facts, evidence.reviewDirectoryCandidates)
          : null;
        const report = researched
          ? C.buildReport(researched.facts)
          : C.factsFromData(name, evidence, { evidenceDate: fallbackDate, source: evidence.source });
        const quality = C.validateReport(report);
        if (quality.status === "RED") throw Error(quality.errors.join(" "));
        if (quality.status === "AMBER" && evidence.reviewed !== true) {
          throw Error("Evidence review required. " + quality.limitations.join(" "));
        }
        const html = C.reportDocument(report);
        await page.setContent(html, { waitUntil: "load" });
        await page.emulateMedia({ media: "print" });
        await page.evaluate(() => document.fonts.ready);
        const scale = await page.evaluate(src => (0, eval)("(" + src + ")")(document), C.fitOnePage.toString());
        if (!scale) throw Error("Report exceeds the approved A4 layout.");
        const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
        verifyPdf(pdf);
        const png = await page.locator(".page").screenshot();
        const id = report.placeId || [report.name, report.address].join("|");
        const discriminator = createHash("sha256").update(id).digest("hex").slice(0, 10);
        const base = C.reportFileName(report.name, report.date);
        const dir = path.join(output, C.slugify(report.name) + "-" + discriminator, report.date);
        await fs.mkdir(dir, { recursive: true });
        await fs.writeFile(path.join(dir, base + ".pdf"), pdf);
        await fs.writeFile(path.join(dir, base + ".png"), png);
        await fs.writeFile(path.join(dir, base + ".html"), html);
        await fs.writeFile(path.join(dir, "evidence.json"), JSON.stringify({ evidence, reviewResearch: researched?.attempts, report, quality }, null, 2), { mode: 0o600 });
        console.log(quality.status + " " + name + " " + report.date);
      } catch (error) {
        failed = true;
        console.error("RED " + name + " " + error.message);
      }
    }
    if (failed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

build().catch(error => { console.error(error.message); process.exitCode = 1; });
