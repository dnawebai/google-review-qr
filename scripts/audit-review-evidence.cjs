"use strict";

const normalize = input => String(input || "").normalize("NFKD")
  .replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function restaurantjiUrl(input) {
  const url = new URL(input);
  if (url.origin !== "https://www.restaurantji.com" || url.username || url.password ||
      !/^\/(?:[a-z]{2}\/){1}[a-z0-9-]+\/[a-z0-9-]+\/$/.test(url.pathname) || url.search || url.hash) {
    throw Error("Expected a location-specific Restaurantji listing URL.");
  }
  return url;
}

function readRestaurantji(html, facts) {
  let listing;
  for (const script of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const item = JSON.parse(script[1]);
      if (item["@type"] === "Restaurant" && item.aggregateRating) { listing = item; break; }
    } catch { /* Skip malformed, unrelated structured data. */ }
  }
  const address = normalize(facts.address);
  const street = normalize(listing?.address?.streetAddress);
  const locality = normalize(listing?.address?.addressLocality);
  const postal = normalize(listing?.address?.postalCode).replaceAll(" ", "");
  if (!listing || normalize(listing.name) !== normalize(facts.name) ||
      !street || !locality || !postal ||
      !address.includes(street) || !address.includes(locality) ||
      !address.replaceAll(" ", "").includes(postal)) {
    throw Error("Directory listing could not be matched to this location.");
  }
  const total = Number(listing.aggregateRating.ratingCount);
  const bars = Array.from(html.matchAll(/class="star-count">([1-5])<\/span>\s*<div class="progress-bar">[\s\S]*?<span class="rating-percentage">(\d+)%<\/span>/g),
    ([, star, share]) => [Number(star), Number(share)]);
  const unique = new Map(bars);
  const shares = [5, 4, 3, 2, 1].map(star => unique.get(star));
  if (!Number.isSafeInteger(total) || total <= 0 || bars.length !== 5 ||
      shares.some(share => !Number.isInteger(share) || share < 0 || share > 100)) {
    throw Error("Directory has no complete five-star distribution.");
  }
  const sum = shares.reduce((left, right) => left + right, 0);
  if (Math.abs(sum - 100) > 2) throw Error("Published shares do not reconcile.");
  const scaled = shares.map(share => share * total / sum);
  const counts = scaled.map(Math.floor);
  const remainder = total - counts.reduce((left, right) => left + right, 0);
  const largestFractions = scaled.map((value, i) => [value - counts[i], i]).sort((left, right) => right[0] - left[0]);
  for (const [, i] of largestFractions.slice(0, remainder)) counts[i]++;
  return { counts, shares, total };
}

async function researchReviewDistribution(facts, candidates, fetchPage = fetch) {
  if (facts.distribution) return { facts, attempts: [] };
  const attempts = [];
  for (const candidate of candidates || []) {
    try {
      const url = restaurantjiUrl(candidate);
      const response = await fetchPage(url, { redirect: "error", signal: AbortSignal.timeout(10000) });
      if (!response.ok) throw Error("Directory returned HTTP " + response.status + ".");
      const html = await response.text();
      const sample = readRestaurantji(html, facts);
      const date = new Date().toISOString().slice(0, 10);
      const distributionSource = "Restaurantji sample";
      const sources = [...(facts.sources || [])];
      sources[1] = { name: distributionSource, date, url: url.href };
      attempts.push({ url: url.href, status: "accepted", retrievedAt: new Date().toISOString(), ...sample });
      return {
        facts: {
          ...facts, sources, distributionSource, distribution: sample.counts,
          distributionScope: "sample", distributionApprox: true,
          distributionNote: "Counts are approximate and derived from published percentages. The sample is separate from Google reviews.",
        },
        attempts,
      };
    } catch (error) {
      attempts.push({ url: candidate, status: "unavailable", reason: error.message });
    }
  }
  return { facts, attempts };
}

module.exports = { readRestaurantji, researchReviewDistribution };
