"use strict";
const assert = require("node:assert/strict"), crypto = require("node:crypto");
const C = require("./core.js"), qrcode = require("../vendor/qrcode-generator.js");

// CSP hash in the landing page matches the inline script
assert.equal(crypto.createHash("sha256").update(C.LANDING_SCRIPT).digest("base64"), C.LANDING_SCRIPT_HASH);

// Existing printed signs must still resolve to the configured business after a template change.
const fs = require("node:fs");
const path = require("node:path");
const clientDir = path.resolve(__dirname, "../../clients");
for (const name of fs.readdirSync(clientDir).filter(name => name.endsWith(".json"))) {
  const client = JSON.parse(fs.readFileSync(path.join(clientDir, name), "utf8"));
  const published = fs.readFileSync(path.join(__dirname, "../r", client.slug, "index.html"), "utf8");
  const target = client.review || C.reviewFromPlaceId(client.placeId);
  assert(published.includes('id="go" class="primary" href="' + C.esc(target) + '"'));
  assert(!/type="radio"[^>]*\bchecked/.test(published));
  assert(published.includes("<script>" + C.LANDING_SCRIPT + "</script>"));
  assert(published.includes("sha256-" + C.LANDING_SCRIPT_HASH));
}

// input parsing
assert.equal(C.parseInput("ChIJ4WNZeE5dK4gRlYtszhMUFUY").review, "https://search.google.com/local/writereview?placeid=ChIJ4WNZeE5dK4gRlYtszhMUFUY");
const maps = C.parseInput("https://www.google.com/maps/place/Aveiro+Bakery/@43.4337,-79.7310,17z/data=!3m1");
assert.equal(maps.query, "Aveiro Bakery"); assert.deepEqual(maps.bias, { lat: 43.4337, lng: -79.731 });
assert.equal(C.parseInput("https://www.google.com/maps/search/?api=1&query=X&query_place_id=ChIJabcdef").placeId, "ChIJabcdef");
assert.equal(C.parseInput("Dalia Cake, Oakville").query, "Dalia Cake, Oakville");
assert.equal(C.parseInput("Dalia | https://maps.app.goo.gl/abc").query, "Dalia");
assert.equal(C.parseInput("https://maps.app.goo.gl/abc").query, null);
assert.equal(C.parseInput("https://aveirobakery.ca").domain, "aveirobakery.ca");
assert.throws(() => C.parseInput(""));

// links and slugs
assert.equal(C.slugify("Flüf Soufflé Cheesecake & Co."), "fluf-souffle-cheesecake-and-co");
assert.equal(C.landingUrl(C.DEFAULT_BASE, "aveiro-bakery"), "https://dnawebai.github.io/google-review-qr/r/aveiro-bakery/");
assert.throws(() => C.landingUrl("http://x.com/", "a"));
assert.throws(() => C.landingUrl(C.DEFAULT_BASE, "../etc"));
assert(!C.validReview("javascript:alert(1)")); assert(!C.validReview("https://g.page.evil.com/r/x/review"));

// Aveiro numbers from the December audit reproduce: 0.4 stars x 5-9% = 2.0-3.6%, +$25k to +$45k on $1.25M
const rev = C.revenue(4.5, 4.9, 1250000);
assert.equal(rev.low, 2); assert.equal(rev.high, 3.6);
assert.equal(Math.round(rev.baseLow), 25000); assert.equal(Math.round(rev.baseHigh), 45000);
assert.deepEqual(rev.rows.map(r => [r.low, r.high].map(Math.round)), [[10000, 18000], [20000, 36000], [30000, 54000]]);
assert.equal(C.revenue(4.95, 4.9).gap, 0);

const peers = [["Dalia Cake", 4.9, 521], ["Patisserie Royale", 4.9, 419], ["Flüf", 4.8, 949], ["Bake On", 4.7, 405], ["Crown Pastries", 4.7, 1800], ["Low", 4.2, 80]].map(([name, rating, count]) => ({ name, rating, count }));
const bm = C.benchmark({ name: "Aveiro Bakery", rating: 4.5, reviewCount: 816 }, peers);
assert.equal(bm.rank, 6); assert.equal(bm.total, 7); assert.equal(bm.higher, 5);

const d = C.buildReport({ date: "2026-12-04", name: "Aveiro <Bakery>", city: "Oakville, ON", rating: 4.5, reviewCount: 816, website: "https://aveirobakery.ca", phone: "1", hasHours: true, photoCount: 10, competitors: peers, lighthouse: { seo: 0.92, performance: 0.55 }, hasTakeout: true, hasDelivery: true, hasDineIn: false, sources: ["a", "b", "c", "d"] });
assert.equal(d.scores.local, 5); assert.equal(d.scores.onpage, 4); assert.equal(d.scores.speed, 3); assert.equal(d.scores.service, 4); assert.equal(d.scores.reputation, 3);
assert.equal(d.seoOverall, 3.8); assert.equal(d.seoLabel, "Moderate");
assert.match(d.summary, /most peers have a higher rating/);
const html = C.reportDocument(d);
assert(html.includes("Aveiro &lt;Bakery&gt;") && !html.includes("Aveiro <Bakery>"));
assert(html.includes("+2.0% to +3.6%") && html.includes("+$25k to +$45k / year"));

// All five initially empty choices hand off to the same Google destination.
const page = C.landingHTML({ name: "Tom & Jerry's", review: "https://g.page/r/Abc123/review", accent: "#123456" });
assert.equal((page.match(/type="radio" name="rating"/g) || []).length, 5);
assert(!/type="radio"[^>]*\bchecked/.test(page));
assert(page.includes('Write a review on Google'));
assert(page.includes('href="https://g.page/r/Abc123/review"'));
assert(page.includes("Tom &amp; Jerry&#39;s"));
assert.throws(() => C.landingHTML({ name: "x", review: "https://evil.example/review" }));

// poster encodes the landing URL
const url = "https://dnawebai.github.io/google-review-qr/r/test-client/";
const svg = C.posterSVG({ name: "Test Client", landingUrl: url }, { qrcode });
assert(svg.startsWith("<svg") && svg.includes("Your feedback helps Test Client grow."));
assert(C.qrSVG(url, qrcode).includes("<path"));
console.log("client-reviews: all assertions passed");
