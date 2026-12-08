"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const test = require("node:test");
const live = require("../app/web/core.js");
const studio = require("../docs/client-reviews/core.js");

const sources = ["Listing", "Review evidence", "SEO evidence", "Financial evidence"].map(name => ({
  name, date: "2026-12-04", url: "https://example.org/evidence",
}));
const bakery = {
  name: "Aveiro Bakery", date: "2026-12-04", city: "Oakville, ON",
  address: "2530 Sixth Line, Unit 12, Oakville, ON, Canada",
  website: "https://aveirobakery.ca", websiteHost: "aveirobakery.ca", categoryLabel: "Bakery",
  rating: 4.5, reviewCount: 816, distribution: [195, 13, 13, 3, 36],
  distributionScope: "sample", distributionApprox: true, distributionSource: "Restaurantji sample",
  scoreOverrides: { local: 4, onpage: 3, keywords: 3, service: 4, reputation: 3 },
  revenueEvidence: "luca-restaurants", sources,
};
const toronto = {
  ...bakery, name: "ДП Документ Торонто", city: "Toronto, ON",
  address: "99 Six Point Rd, Etobicoke, ON, Canada", categoryLabel: "Passport and document services",
  distribution: null, scoreOverrides: { local: 4, keywords: 4, service: 4 },
  website: "https://toronto.pasport.org.ua/", websiteHost: "toronto.pasport.org.ua",
};

test("all consumers render identical audits and preserve QR behavior", () => {
  assert.equal(studio.reportDocument(studio.buildReport(bakery)), live.reportDocument(live.buildReport(bakery)));
  assert.doesNotMatch(live.landingHTML({ name: "Client", review: "https://g.page/r/client/review" }), /name="rating"[^>]*checked/);
});
test("benchmark with ties uses competition rank and requires peers", () => {
  const target = { name: "Target", rating: 4.5, reviewCount: 30 };
  const peers = [4.9, 4.5, 4.4, 4.1].map((rating, i) => ({ name: "Peer " + i, rating, count: 100 }));
  const bm = live.benchmark(target, peers);
  assert.deepEqual([bm.rank, bm.total, bm.higher, bm.tied, bm.lower], [2, 5, 1, 1, 2]);
  assert.equal(bm.median, 4.45);
  assert.equal(live.benchmark(target, []).rank, null);
  assert.equal(live.benchmark({ ...target, rating: null }, peers).rank, null);
});
test("Aveiro reference arithmetic and currency", () => {
  const report = live.buildReport(bakery);
  assert.equal(report.seoOverall, 3.4);
  assert.equal(report.currency, "CAD");
  assert.equal(report.revenue.baseLow, 25000);
  assert.equal(report.revenue.baseHigh, 45000);
  assert.equal(live.validateReport(report).status, "AMBER");
  assert.match(live.reportDocument(report), /74%|75%/);
  assert.match(live.reportDocument(report), /\$1,275,000–\$1,295,000/);
});
test("Toronto keeps the five neutral rows and omits unsupported forecasts", () => {
  const report = live.buildReport(toronto);
  const html = live.reportDocument(report);
  assert.equal(report.currency, "CAD");
  assert.match(html, /ДП Документ Торонто/);
  assert.match(html, /Keyword content/);
  assert.match(html, /appointment completion/);
  assert.doesNotMatch(html, /Rating-related sales uplift|takeout|1 \/ 1/);
  for (let star = 1; star <= 5; star++) assert.match(html, new RegExp(star + ' star</div><div class="bar"></div>'));
});
test("invalid data fails the gate", () => {
  for (const input of [
    { rating: 6 }, { reviewCount: -1 }, { date: "2026-02-30" },
    { distributionScope: "population" }, { distribution: [-1, 0, 1, 2, 8] },
    { scoreOverrides: { keywords: 6 } }, { sources: [] },
  ]) {
    assert.equal(live.validateReport(live.buildReport({ ...bakery, ...input })).status, "RED");
  }
});
test("unavailable and conflicting inputs do not turn into verified scores", () => {
  const report = live.factsFromData("Unknown", {
    f: { title: toronto.name, address: toronto.address, type: toronto.categoryLabel, rating: 4.8, reviews: 89 },
    w: { onpage: 2, keywordScore: 1, status: 403 },
  }, { date: toronto.date });
  assert.equal(report.scores.onpage, null);
  assert.equal(report.scores.keywords, null);
  assert.equal(report.reviewCount, 89);
  assert.equal(report.benchmark.rank, null);
  assert.equal(report.sources[0].date, null);
});

const categories = ["Restaurant", "Retail", "Hotel", "Healthcare", "Legal services", "Government",
  "Real estate", "Professional services", "E-commerce"];
test("representative industries and rating targets preserve one A4 page", async () => {
  const { chromium } = require("playwright");
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try {
    const page = await browser.newPage({ viewport: { width: 860, height: 1150 } });
    await page.emulateMedia({ media: "print" });
    const inputs = [bakery, toronto, ...categories.map((categoryLabel, i) => ({
      ...bakery, categoryLabel, revenueEvidence: null, website: i % 2 ? null : bakery.website,
      name: i === 8 ? "Міжнародний центр обслуговування " + "та підтримки ".repeat(6) : "Reporting fixture",
      rating: i % 2 ? 4.9 : 5, locale: ["en-CA", "fr-CA", "pt-BR", "es-ES", "uk-UA"][i % 5],
    }))];
    for (const input of inputs) {
      await page.setContent(live.reportDocument(live.buildReport(input)));
      await page.evaluate(() => document.fonts.ready);
      const layout = await page.evaluate(() => {
        const page = document.querySelector(".page");
        return {
          order: Array.from(page.querySelectorAll("header,.cards,.grid2,.box,.ev,footer"))
            .map(element => element.tagName === "DIV" ? element.className : element.tagName),
          footer: page.contains(document.querySelector("footer")),
          widthOverflow: page.scrollWidth > page.clientWidth + 1,
        };
      });
      assert.deepEqual(layout.order, ["HEADER", "cards", "grid2", "box", "box", "box", "box rev", "ev", "FOOTER"]);
      assert.equal(layout.footer, true);
      assert.equal(layout.widthOverflow, false);
      const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
      const info = execFileSync("pdfinfo", ["-"], { input: pdf, encoding: "utf8" });
      assert.match(info, /^Pages:\s+1$/m, input.categoryLabel);
      assert.match(info, /^Page size:.*\(A4\)$/m, input.categoryLabel);
      const txt = execFileSync("pdftotext", ["-", "-"], { input: pdf, encoding: "utf8" });
      assert.match(txt, /Evidence first, pressure never/);
      if (input === toronto) assert.match(txt, /ДП Документ Торонто/);
    }
  } finally {
    await browser.close();
  }
});

test("authorized directory fallback rejects other locations and reconciles approximate counts", async () => {
  const { researchReviewDistribution } = require("../scripts/audit-review-evidence.cjs");
  const facts = { ...bakery, address: "2530 Sixth Line, Unit 12, Oakville, ON L6H 6W5, Canada", distribution: null };
  const markup = (streetAddress = "2530 Sixth Line Unit 12") =>
    '<script type="application/ld+json">' + JSON.stringify({
      "@type": "Restaurant", name: facts.name,
      address: { streetAddress, addressLocality: "Oakville", postalCode: "L6H 6W5" },
      aggregateRating: { ratingCount: "277" },
    }) + '</script>' + [74, 4, 7, 1, 14].map((n, i) =>
      '<span class="star-count">' + (5 - i) +
      '</span><div class="progress-bar"></div><span class="rating-percentage">' + n + '%</span>').join("");
  const prefix = "https://www.restaurantji.com/on/oakville/";
  const result = await researchReviewDistribution(facts,
    [prefix + "slow/", prefix + "other/", prefix + "aveiro/"], async url => {
      if (url.pathname.endsWith("/slow/")) throw Error("Timed out");
      return { ok: true, text: async () => markup(url.pathname.endsWith("/other/") ? "2500 Sixth Line" : undefined) };
    });
  assert.deepEqual(result.attempts.map(x => x.status), ["unavailable", "unavailable", "accepted"]);
  assert.equal(result.facts.distributionScope, "sample");
  assert.equal(result.facts.distribution.reduce((left, right) => left + right, 0), 277);
  assert.equal(result.facts.reviewCount, facts.reviewCount);
});

test("homepage keyword evidence requires a specific category and matches whole words", async () => {
  const { assessHomepageKeywords } = await import("../app/supabase/functions/_shared/audit-keywords.ts");
  const input = { category: "Bakery", city: "São Paulo", title: "Bakery in São Paulo",
    description: "Visit our bakery for fresh bread", heading: "An artisan bakery" };
  assert.equal(assessHomepageKeywords(input).keywordScore, 5);
  assert.equal(assessHomepageKeywords({ ...input, category: "Business services" }).keywordScore, null);
  assert.equal(assessHomepageKeywords({ ...input, category: "bar" }).keywordScore, 2);
  const result = assessHomepageKeywords({ category: "Паспорт", city: "Торонто",
    title: "Паспорт · Торонто", description: "", heading: "" });
  assert.equal(result.keywordScore, 3);
});

test("digital service scores use homepage link evidence and category-specific recommendations", async () => {
  const { assessDigitalServices } = await import("../app/supabase/functions/_shared/audit-services.ts");
  const homepage = "https://example.org/";
  const documentLinks = '<a href="/appointments">Запис</a><a href="/requirements">Документи</a><a href="/faq">FAQ</a><a href="/contact">Contact</a>';
  const completed = assessDigitalServices(documentLinks, homepage, "Passport service");
  assert.equal(completed.score, 5);
  assert.equal(completed.recommendation, null);
  assert.equal(completed.checks.action, "Запис");
  assert.equal(assessDigitalServices(documentLinks, homepage, "unknown"), null);

  const markup = '<script>const link = \'<a href="/book">Book</a>\';</script>' +
    '<a href="#book">Book</a><a aria-hidden="true" href="/book">Reservations</a>' +
    '<a hidden href="/book">Book</a><a href="javascript:void(0)">Book</a><a href="/rooms">Rooms</a>';
  const hotel = assessDigitalServices(markup, homepage, "Hotel");
  assert.equal(hotel.score, 2);
  assert.equal(hotel.checks.action, null);
  assert.match(hotel.recommendation, /room booking/);
  assert.doesNotMatch(hotel.recommendation, /ordering/);

  const input = { f: { title: "An Inn", type: "Hotel", address: "A Road, Oakville, ON, Canada", website: homepage },
    w: { status: 200, serviceAssessment: hotel }, c: [] };
  const report = live.factsFromData("An Inn", input);
  assert.equal(report.scores.service, 2);
  assert.match(report.actions, /add a clear link for room booking/i);
  assert.match(report.seoNote, /Linked flows were not tested/);
  assert.equal(report.sources[2].url, homepage);
  assert.match(live.reportDocument(report), /room booking/);
  assert.ok(live.offers(report).some(offer => offer.key === "service" && offer.why === hotel.recommendation));
  for (const w of [{ status: 503, serviceAssessment: hotel }, { status: 200, shop: true }, { status: 200 }]) {
    const unassessed = live.factsFromData("An Inn", { ...input, w });
    assert.equal(unassessed.scores.service, null);
    assert.doesNotMatch(unassessed.actions, /room booking/i);
    assert.ok(!live.offers(unassessed).some(offer => offer.key === "service"));
  }
});

function peerListing(id, overrides = {}) {
  return {
    id, name: id, primaryType: "bakery", businessStatus: "OPERATIONAL", rating: 4.7, userRatingCount: 30,
    location: { latitude: 43.45, longitude: -79.65 },
    addressComponents: [
      { types: ["locality"], shortText: "Oakville" },
      { types: ["administrative_area_level_1"], shortText: "ON" },
      { types: ["country"], shortText: "CA" },
    ],
    ...overrides,
  };
}

test("local peer research expands, then stops at a sufficient verified same-market sample", async () => {
  const { researchLocalPeers } = await import("../app/supabase/functions/_shared/local-peers.mjs");
  const target = peerListing("target");
  const calls = [];
  const east = { latitude: 43.52, longitude: -79.65 };
  const differentMarket = target.addressComponents.map((component, i) => i === 0 ? { ...component, shortText: "Burlington" } : component);
  const result = await researchLocalPeers(target, async (center, radius, category) => {
    assert.deepEqual(center, target.location);
    assert.equal(category, "bakery");
    calls.push(radius);
    const local = [peerListing("a"), target, peerListing("low", { userRatingCount: 14 }),
      peerListing("no-rating", { rating: null }), peerListing("other-city", { addressComponents: differentMarket }),
      peerListing("closed", { businessStatus: "CLOSED_TEMPORARILY" }), peerListing("other-category", { primaryType: "cafe" }),
      peerListing("unverified", { businessStatus: null }), peerListing("far", { location: east })];
    return radius === 5000 ? local : [peerListing("a"), peerListing("b", { location: east }), peerListing("c", { location: east })];
  });
  assert.deepEqual(calls, [5000, 10000]);
  assert.deepEqual(result.peers.map(peer => peer.id), ["a", "b", "c"]);
  assert.equal(result.radiusKm, 10);
  assert.equal(result.status, "searched");
});

test("missing market and failed searches produce no rank and disclose the gap", async () => {
  const { researchLocalPeers } = await import("../app/supabase/functions/_shared/local-peers.mjs");
  const unknown = await researchLocalPeers(peerListing("target", { addressComponents: [] }), () => assert.fail("Unverified target"));
  assert.equal(unknown.status, "unverified-target");
  const calls = [];
  const result = await researchLocalPeers(peerListing("target"), async (_, radius) => {
    calls.push(radius);
    if (radius === 10000) throw Error("Provider timeout");
    return [];
  });
  assert.deepEqual(calls, [5000, 10000, 20000]);
  assert.equal(result.status, "incomplete");
  const report = live.factsFromData("Target", {
    f: { title: "Target", address: "Oakville, ON, Canada", rating: 4.6, reviews: 44, peerResearch: result },
    c: [],
  });
  assert.equal(report.benchmark.rank, null);
  assert.match(report.peerNote, /No verified same-market, same-category peers/);
  assert.match(report.peerNote, /Some searches could not be completed/);
  assert.doesNotMatch(live.reportDocument(report), />1 \/ 1</);
});
