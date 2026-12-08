"use strict";
/* DNA WEB Client Reviews: pure functions shared by the studio (browser) and the build script (Node).
   Nothing here touches the network or the DOM. */
const ClientReviews = (() => {
  const REVIEW_PATTERNS = [
    /^https:\/\/g\.page\/(?:r\/)?[A-Za-z0-9_-]+\/review$/,
    /^https:\/\/search\.google\.com\/local\/writereview\?placeid=[A-Za-z0-9_-]+$/,
    /^https:\/\/www\.google\.com\/maps\/place\/\/data=!4m3!3m2!1s0x[0-9a-fA-F]+:0x[0-9a-fA-F]+!12e1$/
  ];
  const DEFAULT_BASE = "https://dnawebai.github.io/google-review-qr/r/";
  const DEFAULT_ACCENT = "#E8B10A";
  const SCORE_KEYS = [
    ["local", "Local visibility"],
    ["onpage", "On-page SEO"],
    ["keywords", "Keyword content"],
    ["service", "Online ordering or digital services"],
    ["reputation", "Reputation"]
  ];

  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const num = v => (typeof v === "number" && Number.isFinite(v) ? v : null);

  function validReview(url) {
    return typeof url === "string" && url.length <= 512 && REVIEW_PATTERNS.some(p => p.test(url));
  }
  function reviewFromPlaceId(id) {
    return typeof id === "string" && /^[A-Za-z0-9_-]{5,256}$/.test(id) ? "https://search.google.com/local/writereview?placeid=" + id : null;
  }
  function slugify(name) {
    return String(name || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
      .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "client";
  }
  function validSlug(s) { return typeof s === "string" && /^[a-z0-9](?:[a-z0-9-]{0,58}[a-z0-9])?$/.test(s); }
  function validColor(c) { return typeof c === "string" && /^#[0-9a-fA-F]{6}$/.test(c); }
  function landingUrl(base, slug) {
    const b = String(base || DEFAULT_BASE);
    const u = new URL(b);
    if (u.protocol !== "https:" || u.search || u.hash || u.username || u.password) throw Error("Landing base must be a plain https:// address.");
    if (!validSlug(slug)) throw Error("Slug must use a-z, 0-9 and dashes.");
    return u.href.replace(/\/?$/, "/") + slug + "/";
  }

  /* Interpret what the user pasted for one client. */
  function parseInput(raw) {
    const line = String(raw || "").trim();
    if (!line || line.length > 600) throw Error("Enter a Google Maps link, a review link, a Place ID or a name and city.");
    const [maybeLabel, ...rest] = line.split("|");
    const label = rest.length ? maybeLabel.trim() : "";
    const value = (rest.length ? rest.join("|") : maybeLabel).trim();
    if (/^ChIJ[A-Za-z0-9_-]{10,250}$/.test(value)) return { label, placeId: value, review: reviewFromPlaceId(value) };
    if (validReview(value)) {
      const m = value.match(/placeid=([A-Za-z0-9_-]+)/);
      return { label, review: value, placeId: m ? m[1] : null, query: label || null };
    }
    if (/^https?:\/\//i.test(value)) {
      let u; try { u = new URL(value); } catch { throw Error("That link could not be read."); }
      const host = u.hostname.replace(/^www\./, "");
      const isMaps = host === "maps.google.com" || (/^google\.[a-z.]+$/.test(host) && u.pathname.startsWith("/maps"));
      if (isMaps) {
        const pid = u.searchParams.get("query_place_id") || u.searchParams.get("place_id");
        if (pid && /^[A-Za-z0-9_-]{5,256}$/.test(pid)) return { label, placeId: pid, review: reviewFromPlaceId(pid) };
        const m = u.pathname.match(/\/maps\/place\/([^/]+)/);
        const name = m ? decodeURIComponent(m[1]).replace(/\+/g, " ") : (u.searchParams.get("query") || u.searchParams.get("q"));
        const at = u.pathname.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
        if (name) return { label, query: name, bias: at ? { lat: +at[1], lng: +at[2] } : null };
      }
      if (["maps.app.goo.gl", "goo.gl", "g.co"].includes(host)) return { label, short: value, query: label || null };
      return { label, query: (label ? label + " " : "") + host, website: value, domain: host };
    }
    return { label, query: value };
  }

  /* ---------- scoring ---------- */
  function median(list) {
    const a = list.filter(x => num(x) !== null).sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  function benchmark(client, competitors) {
    const peers = (competitors || []).filter(c => num(c.rating) !== null);
    const higher = peers.filter(c => c.rating > client.rating).length;
    const tied = peers.filter(c => c.rating === client.rating).length;
    const comparable = peers.length > 0 && num(client.rating) !== null;
    return {
      rank: comparable ? higher + 1 : null, total: peers.length + 1, peers: peers.length,
      higher: comparable ? higher : null, tied: comparable ? tied : null,
      lower: comparable ? peers.length - higher - tied : null,
      median: median(peers.map(p => p.rating)), medianCount: median(peers.map(p => p.count)),
    };
  }
  function scoreLocal(p) {
    let s = 0;
    if (p.website) s++;
    if (p.phone) s++;
    if (p.hasHours) s++;
    if ((p.photoCount || 0) >= 10) s++;
    if ((p.reviewCount || 0) >= 100) s++;
    return clamp(s, 1, 5);
  }
  function scoreLighthouse(score, kind) {
    if (num(score) === null) return null;
    const x = score > 1 ? score / 100 : score;
    if (kind === "seo") return x >= 1 ? 5 : x >= 0.92 ? 4 : x >= 0.8 ? 3 : x >= 0.6 ? 2 : 1;
    return x >= 0.9 ? 5 : x >= 0.75 ? 4 : x >= 0.5 ? 3 : x >= 0.3 ? 2 : 1;
  }
  function scoreReputation(rating, count, peerMedianCount) {
    if (num(rating) === null) return null;
    let s = rating >= 4.8 ? 5 : rating >= 4.6 ? 4 : rating >= 4.3 ? 3 : rating >= 4.0 ? 2 : 1;
    if ((count || 0) < 50 || (num(peerMedianCount) !== null && count < peerMedianCount / 3)) s--;
    return clamp(s, 1, 5);
  }
  function overall(scores) {
    const v = SCORE_KEYS.map(([k]) => scores[k]).filter(x => num(x) !== null);
    if (!v.length) return null;
    return Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10;
  }
  function overallLabel(x) {
    return x == null ? "Not tested" : x >= 4.5 ? "Excellent" : x >= 4 ? "Good" : x >= 3 ? "Moderate" : x >= 2 ? "Weak" : "Poor";
  }
  function revenue(rating, target, baseline) {
    const t = num(target) ?? 4.9;
    const gap = num(rating) === null ? 0 : Math.max(0, Math.round((t - rating) * 10) / 10);
    const low = Math.round(gap * 5 * 10) / 10, high = Math.round(gap * 9 * 10) / 10;
    const rows = [500000, 1000000, 1500000].map(b => ({ base: b, low: b * low / 100, high: b * high / 100 }));
    const base = num(baseline) ?? 1250000;
    return { target: t, gap, low, high, rows, base, baseLow: base * low / 100, baseHigh: base * high / 100 };
  }
  function summary(d) {
    const b = d.benchmark || {};
    const r = d.rating, n = d.reviewCount;
    if (num(d.rating) === null) return "No Google reviews yet. Collecting the first genuine reviews and fixing local SEO basics are the fastest ways to be found and chosen.";
    const parts = ["A stronger reputation and local SEO could attract more customers and increase sales."];
    if (num(r) !== null && num(b.median) !== null) {
      const vol = num(b.medianCount) !== null && n >= b.medianCount ? "Review volume is strong" : "Review volume trails nearby peers";
      const rate = b.higher > b.peers / 2 ? "most peers have a higher rating" : b.higher > 0 ? "some peers rate higher" : "the rating already leads nearby peers";
      parts.push(vol + (b.higher > 0 ? ", but " : ", and ") + rate + ".");
    }
    return parts.join(" ");
  }
  function actions(d) {
    const s = d.scores || {}, out = [];
    if (s.local != null && s.local < 4) out.push("complete the Google Business Profile (hours, phone, website and 10+ recent photos)");
    if (s.onpage != null && s.onpage < 4) out.push("fix on-page basics" + (d.seoIssues && d.seoIssues.length ? " (" + d.seoIssues.slice(0, 3).join(", ") + ")" : "") + " and clarify the main services and service areas");
    if (s.speed != null && s.speed < 4) out.push("speed up the mobile site (compress images, defer heavy scripts)");
    if (d.serviceRecommendation) out.push(d.serviceRecommendation);
    if (num(d.rating) === null || !d.reviewCount) out.push("start collecting the first genuine Google reviews with the in-store QR program");
    else {
      if (s.reputation != null && s.reputation < 4) out.push((d.reviewCount < 50 ? "grow review volume past 50 and " : "") + "reply to recent reviews and address recurring complaints");
      out.push("request genuine feedback from every customer with the in-store QR program");
    }
    const t = out.slice(0, 5).join(". ").replace(/(^|\. )([a-z])/g, (_, p, x) => p + x.toUpperCase());
    return t ? t + "." : "";
  }

  /* Build the full report model from raw facts gathered by the studio. */
  function buildReport(f) {
    const minReviews = num(f.minPeerReviews) ?? 15;
    const seen = new Set([String(f.name).trim().toLowerCase()]);
    const competitors = (f.competitors || []).filter(c => {
      if (!c?.name?.trim() || num(c.rating) === null || c.rating < 1 || c.rating > 5 ||
          !Number.isSafeInteger(c.count) || c.count < minReviews) return false;
      const key = c.name.trim().toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const bm = benchmark({ name: f.name, rating: f.rating, reviewCount: f.reviewCount }, competitors);
    const scores = Object.assign({
      local: f.website || f.phone || f.hasHours != null || f.photoCount != null ? scoreLocal(f) : null,
      onpage: scoreLighthouse(f.lighthouse && f.lighthouse.seo, "seo"),
      keywords: null,
      speed: scoreLighthouse(f.lighthouse && f.lighthouse.performance, "perf"),
      service: null,
      reputation: scoreReputation(f.rating, f.reviewCount, bm.medianCount)
    }, f.scoreOverrides || {});
    const d = Object.assign({}, f, { competitors, benchmark: bm, scores });
    d.seoOverall = overall(scores);
    d.seoLabel = overallLabel(d.seoOverall);
    d.revenueEvidence = f.revenueEvidence === "luca-restaurants" &&
      /bakery|restaurant|cafe|café|pizzeria|coffee shop/i.test(f.categoryLabel || "");
    d.revenue = revenue(d.revenueEvidence ? f.rating : null, 4.9, 1250000);
    d.currency = f.currency || placeOf(f.address).currency;
    d.templateVersion = "DNA-WEB-AUDIT-1.0";
    if (d.peerResearch) {
      const scope = d.peerResearch.radiusKm ? ` within ${d.peerResearch.radiusKm} km` : "";
      const incomplete = d.peerResearch.status === "incomplete" ? " Some searches could not be completed." : "";
      d.peerNote = bm.rank
        ? `${bm.higher} of ${bm.peers} comparable Google listings rate higher. Same-market, same-category sample${scope}.${incomplete}`
        : bm.peers && d.rating == null ? "Ranking unavailable because the audited business has no verified Google rating."
          : `No verified same-market, same-category peers were available${scope}.${incomplete}`;
    }
    d.summary = f.summaryOverride || summary(d);
    d.actions = f.actionsOverride || actions(d);
    return d;
  }

  /* City label ("Oakville, ON") and currency from a Google formatted address. */
  function placeOf(address) {
    const parts = String(address || "").split(",").map(s => s.trim()).filter(Boolean);
    const i = parts.findIndex(p => /^[A-Z]{2}(\s+[A-Z0-9][A-Z0-9 -]{2,9})?$/.test(p));
    const city = i > 0 ? parts[i - 1] + ", " + parts[i].slice(0, 2) : parts.length > 1 ? parts[parts.length - 2] : "";
    const currencies = { CA: "CAD", US: "USD", GB: "GBP", BR: "BRL", UA: "UAH", AU: "AUD", NZ: "NZD", MX: "MXN", CH: "CHF", JP: "JPY", IN: "INR" };
    const region = countryCode(address);
    const eurozone = "AT BE BG HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES".split(" ");
    return { city, currency: currencies[region] || (eurozone.includes(region) ? "EUR" : null), short: parts.filter(p => !/^(canada|usa|united states)$/i.test(p)).join(", ") };
  }

  /* Raw collected data { f: listing, w: website audit, c: [[name, rating, count]] } -> report model.
     Shared by the batch builder, the studio and the online app. */
  function factsFromData(name, d, o) {
    o = o || {};
    const f = d.f || {}, w = d.w || { onpage: null, issues: [] }, c = d.c || [];
    const date = o.date || (d.collectedAt || o.evidenceDate || "").slice(0, 10) || new Date().toISOString().slice(0, 10);
    const evidenceDate = (d.collectedAt || o.evidenceDate || "").slice(0, 10) || null;
    const competitors = c.map(([n, r, k]) => ({ name: n, rating: r, count: k }));
    const host = (() => { try { return new URL(f.website).hostname.replace(/^www\./, ""); } catch (e) { return ""; } })();
    const where = placeOf(f.address);
    const localSignals = [f.website, f.phone, f.hours, f.address, f.type && f.type !== "business"];
    const local = f.address ? Math.max(1, localSignals.filter(Boolean).length) : null;
    const websiteTested = w.status >= 200 && w.status < 300;
    const keywords = websiteTested && Number.isInteger(w.keywordScore) ? w.keywordScore : null;
    const assessedService = w.serviceAssessment;
    const service = websiteTested && Number.isInteger(assessedService?.score) &&
      assessedService.score >= 1 && assessedService.score <= 5 ? assessedService.score : null;
    const speed = num(w.speed) === null ? null : scoreLighthouse(w.speed, "perf");
    const issues = w.issues || [];
    const tested = ["Mobile speed", "backlinks", "organic traffic"].filter((x, i) => !(i === 0 && speed !== null));
    const x = {
      date, name: f.title || name, placeId: f.place_id, review: f.place_id ? reviewFromPlaceId(f.place_id) : "",
      address: f.address || "", city: o.city || where.city, currency: o.currency || where.currency,
      website: f.website, websiteHost: host, rating: f.rating ?? null, reviewCount: f.reviews ?? null,
      categoryLabel: String(f.type || "business").toLowerCase(), competitors, peerResearch: f.peerResearch,
      distribution: f.dist || null, distributionApprox: !!f.distributionApprox,
      distributionSource: f.distributionSource || (f.dist ? "Google review distribution" : "No verified star distribution"),
      distributionNote: f.distributionNote || (f.dist ? "Snapshot of the Google listing." : "The available listing did not include star counts."),
      distributionScope: f.distributionScope || (f.dist ? "population" : null),
      revenueEvidence: o.revenueEvidence,
      seoIssues: websiteTested ? issues : [],
      serviceRecommendation: service !== null ? assessedService.recommendation : null,
      scoreOverrides: { local, onpage: websiteTested ? w.onpage ?? null : null, speed, keywords, service },
      seoNote: (websiteTested ? "Preliminary homepage and listing assessment." : "The homepage could not be assessed.")
        + (keywords !== null && w.keywordChecks ? " Keyword score checks category terms in the title, description and heading, plus locality." : "")
        + (service !== null ? " Digital services score checks homepage links for an action, details, guidance and help. Linked flows were not tested." : "")
        + (speed !== null ? " Mobile PageSpeed: " + Math.round(w.speed) + "/100." : "")
        + " " + tested.join(", ").replace(/^./, m => m.toUpperCase()) + " not tested.",
      sources: [
        { name: "Google listing and comparable listings" + (o.source ? " (" + o.source + ")" : ""), date: evidenceDate, url: f.maps || f.review },
        { name: f.distributionSource || "Review distribution availability", date: evidenceDate },
        { name: "DNA WEB homepage and listing assessment", date: evidenceDate, url: service !== null && safeWebUrl(assessedService.homepage) ? assessedService.homepage : f.website },
        ...(o.revenueEvidence === "luca-restaurants" ? [{ name: "Michael Luca, HBS Working Paper 12-016", url: "https://www.hbs.edu/faculty/Pages/item.aspx?num=41233" }] : []),
      ]
    };
    const r = buildReport(x);
    const b = r.benchmark;
    const area = (where.city || "local").split(",")[0];
    if (!r.peerResearch) r.peerNote = b.rank ? `${b.higher} of ${b.peers} competitors rate higher (Google listing sample, ${area} area, 15+ reviews). This is a sample benchmark.` : "";
    return r;
  }

  /* Paid services matched to the weak areas of a report (prices in the report's currency). */
  const SERVICES = {
    removal: { title: "Fake review removal assistance", why: "Assess suspected violations, document evidence and get help reporting them. Google decides whether to remove a review." },
    reviewguard: { title: "ReviewGuard monitoring", why: "Spot suspicious review patterns early and get guidance on how to respond." },
    reviews: { title: "Review growth program", why: "More genuine reviews lift the rating, the local rank and conversions." },
    onpage: { title: "Local SEO fixes", why: "Fix titles, descriptions, headings and local schema so Google matches you to nearby searches." },
    local: { title: "Google Business Profile optimization", why: "Complete hours, categories, photos, products and posts: the profile is the first thing customers see." },
    speed: { title: "Mobile speed optimization", why: "Faster mobile pages keep visitors who arrive from Google Maps." },
    service: { title: "Website ordering & booking upgrade", why: "Let customers order, book or buy online from the profile and the website." }
  };
  function offers(r) {
    const s = r.scores || {}, out = [];
    const add = (k, score) => out.push(Object.assign({ key: k, score }, SERVICES[k]));
    add("reviews", s.reputation);
    if (s.onpage == null || s.onpage < 4) add("onpage", s.onpage);
    if (s.local != null && s.local < 5) add("local", s.local);
    if (s.speed == null || s.speed < 4) add("speed", s.speed);
    if (r.serviceRecommendation) out.push({ key: "service", score: s.service, title: "Digital service improvement", why: r.serviceRecommendation });
    add("removal", null);
    add("reviewguard", null);
    return out;
  }

  /* ---------- formatting ---------- */
  const fmtInt = n => (num(n) === null ? "–" : Math.round(n).toLocaleString("en-US"));
  const fmtRating = r => (num(r) === null ? "–" : r.toFixed(1));
  const fmtPct = p => p.toFixed(1) + "%";
  function fmtDate(iso, locale = "en-GB") {
    const d = new Date(iso + "T12:00:00Z");
    return d.toLocaleDateString(locale, { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" }).toUpperCase();
  }

  const DNA_MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#2563eb"/><g transform="rotate(-35 32 32)"><g fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"><path d="M12 32c4-9 8-9 10 0s6 9 10 0 8-9 10 0 6 9 10 0"/><path d="M12 32c4 9 8 9 10 0s6-9 10 0 8 9 10 0 6-9 10 0"/></g><g stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".8"><path d="M16 27.5v9M27 27.5v9M37 27.5v9M48 27.5v9"/></g></g></svg>';

  const REPORT_CSS = `
*{box-sizing:border-box}body{margin:0;background:#eef1f5;font:14px/1.45 Inter,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#0f1b2d}
.page{width:210mm;min-height:297mm;margin:16px auto;background:#f8fafb;padding:8mm 11mm;box-shadow:0 2px 12px rgba(15,27,45,.12)}
@page{size:A4 portrait;margin:0}@media print{body{background:#fff}.page{margin:0;box-shadow:none}}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #e3e8ef;padding-bottom:12px}
.brandbox{display:flex;gap:12px;align-items:center}.mark{width:46px;height:46px}.brandname{font-weight:800;font-size:25px;letter-spacing:-.02em;line-height:1}.brandsub{font-size:12.5px;color:#475569}
.meta{text-align:right;font-size:12.5px;color:#475569;letter-spacing:.02em}.meta b{display:block;color:#2563eb;letter-spacing:.04em;font-size:12.5px}
h1{overflow-wrap:anywhere;font-size:38px;letter-spacing:-.035em;margin:14px 0 0;line-height:1.05}.addr{color:#475569;margin:2px 0 8px}.lede{font-weight:500;margin:0 0 14px;font-size:14.5px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px}.card{border:1px solid #e3e8ef;border-radius:12px;padding:12px 16px;background:#fff}
.kicker{font-size:11px;font-weight:700;letter-spacing:.04em;color:#334155;text-transform:uppercase}.big{font-size:clamp(20px,4vw,34px);font-weight:800;letter-spacing:-.03em;line-height:1.1}.sub{color:#475569;font-size:12px}
.green{color:#15803d}.amber{color:#d97706}.red{color:#dc2626}.blue{color:#2563eb}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}.box{border:1px solid #e3e8ef;border-radius:12px;padding:12px 16px;background:#fff}
.box h2{font-size:17px;margin:0;display:flex;gap:10px;align-items:baseline}.box h2 span{color:#2563eb;font-size:13px}.note{font-size:11px;color:#64748b;margin-top:6px}
.dist{display:grid;grid-template-columns:44px 1fr 44px 40px;align-items:center;gap:4px 10px;margin-top:6px}.bar{height:9px;background:#f1f5f9;border-radius:6px;overflow:hidden}.bar i{display:block;height:100%;border-radius:6px}.r{text-align:right}
table{width:100%;border-collapse:collapse;margin-top:4px}td{padding:3px 6px;overflow-wrap:anywhere}.source-link{color:inherit;text-decoration:underline}.note{overflow-wrap:anywhere}.identity{display:flex;align-items:center;gap:12px}.clientmark{margin-left:auto;max-width:62px;max-height:42px;object-fit:contain}td.n{text-align:right}tr.me td{background:#e0ecff;color:#1d4ed8;font-weight:600}
.seo{display:grid;grid-template-columns:1.1fr 1px 1fr;gap:18px}.seo .vr{background:#e3e8ef}.srow{display:grid;grid-template-columns:minmax(0,1fr) 98px 30px;align-items:center;margin:5px 0}.pips{display:flex;gap:5px}.pips i{width:15px;height:10px;border-radius:3px;background:#f1f5f9}
.rev .hero{display:flex;justify-content:space-between;align-items:center;background:#e8f0fe;border-radius:10px;padding:10px 18px;margin:8px 0}.hero .pct{font-size:32px;font-weight:800;color:#2563eb;letter-spacing:-.02em}.hero .usd{font-size:26px;font-weight:800;color:#15803d;text-align:right}
.cols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 12px}.cols div:nth-child(3n){text-align:right}
.ev h3{color:#2563eb;font-size:12.5px;letter-spacing:.03em;margin:4px 0}.ev p{font-size:11px;color:#475569;margin:2px 0}.src{display:grid;grid-template-columns:1fr 1fr;gap:0 18px;font-size:11px;color:#475569}
footer{display:flex;justify-content:space-between;border-top:1px solid #e3e8ef;margin-top:10px;padding-top:8px;font-size:12px;color:#475569}footer b{color:#0f1b2d}
[contenteditable]:hover{outline:1px dashed #93c5fd}`;

  function safeWebUrl(value) {
    try {
      const url = new URL(value);
      return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url.href : null;
    } catch { return null; }
  }

  function validDistribution(d) {
    const counts = d.distribution;
    if (!Array.isArray(counts) || counts.length !== 5 ||
        !counts.every(value => Number.isSafeInteger(value) && value >= 0)) return false;
    const total = counts.reduce((sum, value) => sum + value, 0);
    return !!d.distributionSource && total > 0 &&
      (d.distributionScope === "sample" || (d.distributionScope === "population" && total === d.reviewCount));
  }

  function validateReport(d) {
    const errors = [], limitations = [];
    if (typeof d.name !== "string" || !d.name.trim() || typeof d.address !== "string" || !d.address.trim()) errors.push("Business name or address is missing.");
    const time = Date.parse(d.date);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || "") || !Number.isFinite(time) ||
        new Date(time).toISOString().slice(0, 10) !== d.date) errors.push("Report date is invalid.");
    if (d.rating != null && (!Number.isFinite(d.rating) || d.rating < 1 || d.rating > 5)) errors.push("Google rating is invalid.");
    if (d.reviewCount != null && (!Number.isSafeInteger(d.reviewCount) || d.reviewCount < 0)) errors.push("Review count is invalid.");
    if (d.distribution != null && !validDistribution(d)) errors.push("Review distribution does not reconcile with its documented scope.");
    if (!Array.isArray(d.sources) || d.sources.length < 3) errors.push("Listing, reviews and SEO evidence records are required.");
    for (const [key] of SCORE_KEYS) {
      const score = d.scores?.[key];
      if (score == null) limitations.push(key + " was not assessed.");
      else if (!Number.isInteger(score) || score < 1 || score > 5) errors.push(key + " score is invalid.");
    }
    if (!d.benchmark.rank) limitations.push("No verified local benchmark.");
    else if (d.benchmark.rank !== d.benchmark.higher + 1 ||
      d.benchmark.higher + d.benchmark.tied + d.benchmark.lower !== d.benchmark.peers) {
      errors.push("Peer benchmark does not reconcile.");
    }
    if (!d.distribution) limitations.push("No verified star distribution.");
    if (!d.currency) limitations.push("Local currency was not resolved.");
    else if (!/^[A-Z]{3}$/.test(d.currency)) errors.push("Currency is invalid.");
    if (!d.website) limitations.push("Official website unavailable.");
    if (overall(d.scores || {}) !== d.seoOverall) errors.push("SEO score does not reconcile.");
    if (!d.seoComplete) limitations.push("SEO assessment is preliminary.");
    if (d.revenueEvidence && JSON.stringify(d.revenue) !== JSON.stringify(revenue(d.rating))) {
      errors.push("Financial scenario does not reconcile.");
    }
    if (d.revenueEvidence && (!d.sources?.[3] || !safeWebUrl(d.sources[3].url))) errors.push("Financial evidence is missing.");
    if (d.rating == null || d.reviewCount == null) limitations.push("Google rating or review volume unavailable.");
    if ((Array.isArray(d.sources) ? d.sources : []).some(s => !s || typeof s === "string" || !s.date || !safeWebUrl(s.url))) {
      limitations.push("One or more evidence records lack a URL or collection date.");
    }
    return { status: errors.length ? "RED" : limitations.length ? "AMBER" : "GREEN", errors, limitations };
  }

  function pips(v) {
    if (v == null) return '<div class="pips" aria-hidden="true">' + "<i></i>".repeat(5) + "</div>";
    const c = v >= 4 ? "#15803d" : v >= 3 ? "#e8930c" : "#dc2626";
    let s = "";
    for (let i = 1; i <= 5; i++) s += '<i style="background:' + (i <= v ? c : "#f1f5f9") + '"></i>';
    return '<div class="pips" aria-hidden="true">' + s + "</div>";
  }
  function tone(v, good, mid) { return v == null ? "" : v >= good ? "green" : v >= mid ? "amber" : "red"; }

  function reportBody(d, opts) {
    const o = opts || {};
    const edit = o.editable ? ' contenteditable="true"' : "";
    const b = d.benchmark, rev = d.revenue;
    const dist = validDistribution(d) ? d.distribution : null;
    const distTotal = dist ? dist.reduce((a, x) => a + (x || 0), 0) : 0;
    const colors = ["#15803d", "#15803d", "#e8930c", "#e8930c", "#dc2626"];
    let distRows = "";
    if (dist && distTotal) {
      for (let i = 0; i < 5; i++) {
        const pct = (dist[i] || 0) / distTotal * 100;
        distRows += `<div>${5 - i} star</div><div class="bar"><i style="width:${pct.toFixed(1)}%;background:${colors[i]}"></i></div><div class="r">${Math.round(pct)}%</div><div class="r">${d.distributionApprox ? "~" : ""}${fmtInt(dist[i] || 0)}</div>`;
      }
    } else {
      for (let star = 5; star >= 1; star--) distRows += `<div>${star} star</div><div class="bar"></div><div class="r">–</div><div class="r">–</div>`;
    }
    const peers = (d.competitors || []).slice()
      .sort((x, y) => y.rating - x.rating || (y.count || 0) - (x.count || 0)).slice(0, 5);
    const table = peers.map(c => `<tr><td>${esc(c.name)}</td><td class="n green">${fmtRating(c.rating)}</td><td class="n">${fmtInt(c.count)}</td></tr>`).join("")
      + `<tr class="me"><td>${esc(d.name)}</td><td class="n">${fmtRating(d.rating)}</td><td class="n">${fmtInt(d.reviewCount)}</td></tr>`;
    const seoRows = SCORE_KEYS.map(([k, label]) => `<div class="srow"><div>${label}</div>${pips(d.scores[k])}<div class="r">${d.scores[k] == null ? "n/t" : d.scores[k] + "/5"}</div></div>`).join("");
    const benchTone = b.rank && b.total ? (b.rank <= Math.ceil(b.total / 3) ? "green" : b.rank <= Math.ceil(b.total * 2 / 3) ? "amber" : "red") : "";
    const sources = Array.isArray(d.sources) ? d.sources.filter(Boolean) : [];
    const number = new Intl.NumberFormat(d.locale || "en-CA");
    const money = new Intl.NumberFormat(d.locale || "en-CA", { style: "currency", currency: /^[A-Z]{3}$/.test(d.currency || "") ? d.currency : "CAD", maximumFractionDigits: 0 });
    const srcHtml = sources.map((s, i) => {
      const source = typeof s === "string" ? { name: s } : s;
      const label = esc([source.name, source.date].filter(Boolean).join(", "));
      const url = safeWebUrl(source.url);
      return `<div>[${i + 1}] ${url ? `<a class="source-link" href="${esc(url)}">${label}</a>` : label}</div>`;
    }).join("");
    const revRows = rev.rows.map(r => `<div>${money.format(r.base)}</div><div class="green">${money.format(r.low)}–${money.format(r.high)}</div><div>${money.format(r.base + r.low)}–${money.format(r.base + r.high)}</div>`).join("");
    const hasScenario = d.revenueEvidence && /^[A-Z]{3}$/.test(d.currency || "") && rev.gap > 0;
    const revenueBlock = hasScenario ? `
<div class="hero"><div><div class="kicker blue">Rating-related sales uplift [4]</div><div class="pct">+${fmtPct(rev.low)} to +${fmtPct(rev.high)}</div></div>
<div><div class="kicker r">Illustrative ${money.format(rev.base)} baseline · ${esc(d.currency)}</div><div class="usd">+${money.format(rev.baseLow)} to +${money.format(rev.baseHigh)} / year</div><div class="sub r">Projected annual sales: ${money.format(rev.base + rev.baseLow)}–${money.format(rev.base + rev.baseHigh)}</div></div></div>
<div class="cols kicker"><div>Current annual sales</div><div>Potential increase</div><div>Projected sales</div></div>
<div class="cols">${revRows}</div>` : `<div class="hero"><div><div class="kicker blue">Opportunity assessment</div><strong>${d.rating >= 4.9 ? "Maintain reputation and review volume" : "Track customer experience and service access"}</strong></div></div>
<p>${/document|passport|паспорт|документ/i.test(d.categoryLabel + " " + d.name) ? "Measure appointment completion and clarify document requirements." : "Monitor recent feedback, response times and review volume."} ${d.currency ? "Local currency: " + esc(d.currency) + "." : ""}</p>`;
    const financeNote = hasScenario
      ? `Illustrative ${rev.gap.toFixed(1)}-star change × 5–9% per star (historical Yelp restaurant study). Actual revenue is unknown. Figures in ${esc(d.currency)}. The study does not forecast Google-specific sales.`
      : "The available evidence does not support a revenue forecast.";
    const logo = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(d.verifiedLogo || "") ? d.verifiedLogo : null;
    return `<div class="page">
<header><div class="brandbox">${DNA_MARK}<div><div class="brandname">DNA WEB</div><div class="brandsub">Reputation intelligence</div></div></div>
<div class="meta"><b>BUSINESS PERFORMANCE AUDIT</b>${esc(fmtDate(d.date, d.locale))}${d.city ? " / " + esc(d.city.toUpperCase()) : ""}</div></header>
<div class="identity"><h1${edit}>${esc(d.name)}</h1>${logo ? `<img class="clientmark" src="${logo}" alt="">` : ""}</div>
<div class="addr"${edit}>${esc([d.address, d.websiteHost, d.categoryLabel !== "business" ? d.categoryLabel : null].filter(Boolean).join(" · "))}</div>
<p class="lede"${edit}>${esc(d.summary)}</p>
<div class="cards">
<div class="card"><div class="kicker">Google rating</div><div class="big">${d.rating == null ? "–" : new Intl.NumberFormat(d.locale || "en-CA", { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(d.rating) + " / 5"}</div><div class="sub">${fmtInt(d.reviewCount)} Google reviews [1]</div></div>
<div class="card"><div class="kicker">Local benchmark</div><div class="big ${benchTone}">${b.rank ? b.rank + " / " + b.total : "–"}</div><div class="sub">Nearby median: ${fmtRating(b.median)} [1]</div></div>
<div class="card"><div class="kicker">SEO assessment</div><div class="big ${tone(d.seoOverall, 4.3, 3)}">${d.seoOverall == null ? "–" : d.seoOverall.toFixed(1) + " / 5"}</div><div class="sub">${esc(d.seoLabel)}${d.seoComplete ? "" : " · preliminary"} [3]</div></div>
</div>
<div class="grid2">
<div class="box"><h2><span>01</span>Customer reviews</h2><div class="sub">${esc(d.distributionSource || "No verified star distribution")} [2]${distTotal ? " · " + number.format(distTotal) + " ratings" : ""}</div>
<div class="dist">${distRows}</div><div class="note"${edit}>${esc(d.distributionNote || "Google does not publish exact star counts. Shares above come from the sample named, not from every Google review.")}</div></div>
<div class="box"><h2><span>02</span>${esc(d.city ? d.city.split(",")[0] + " competitors" : "Nearby competitors")}</h2><div class="sub">Google rating / total reviews [1]</div>
<table>${table}</table><div class="note">${d.peerNote ? esc(d.peerNote) : b.rank ? `${b.higher} of ${b.peers} nearby ${esc(d.categoryLabel || "similar")} businesses rate higher. Selected local comparison group. This is a sample benchmark.` : "No verified peer group was available for ranking."}</div></div>
</div>
<div class="box" style="margin-bottom:12px"><h2><span>03</span>Search engine optimization <small class="sub" style="margin-left:auto;font-weight:400">1 = poor / 5 = excellent</small></h2>
<div class="seo"><div>${seoRows}</div><div class="vr"></div><div><div style="color:#2563eb;font-weight:700;margin-top:6px">Priority actions</div><p style="margin:4px 0"${edit}>${esc(d.actions)}</p>
<p class="note">${esc(d.seoNote || "Backlinks and organic traffic not tested. Score is a preliminary public-facing assessment.")}</p></div></div></div>
<div class="box rev"><h2><span>04</span>${hasScenario ? "Revenue opportunity at 4.9 stars" : "Business opportunity"}</h2>${revenueBlock}</div>
<div class="ev"><h3>EVIDENCE &amp; LIMITATIONS</h3><p>${financeNote}</p>
<div class="src">${srcHtml}</div></div>
<footer><div><b>DNA WEB</b> / dnaweb.ai</div><div>Evidence first, pressure never. · 1/1</div></footer>
</div>`;
  }
  function reportDocument(d) {
    return `<!doctype html><html lang="${esc(d.locale || "en")}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(d.name)} — DNA WEB Business Performance Audit</title><style>${REPORT_CSS}</style></head><body>${reportBody(d)}<script>(${FIT_SOURCE})(document);addEventListener("beforeprint",()=>(${FIT_SOURCE})(document));</script></body></html>`;
  }

  function fitOnePage(doc) {
    const page = doc.querySelector(".page");
    if (!page) return 0;
    const height = 297 * 96 / 25.4;
    for (const scale of [1, 0.98, 0.96, 0.94, 0.92, 0.90]) {
      page.style.zoom = String(scale);
      page.style.width = `calc(210mm / ${scale})`;
      page.style.minHeight = "0";
      if (page.getBoundingClientRect().height < height - 2) {
        page.style.minHeight = `calc((297mm - 1px) / ${scale})`;
        return scale;
      }
    }
    return 0;
  }
  const FIT_SOURCE = fitOnePage.toString();

  /* File name for a client's report: "<Business> - Business Performance Audit" (safe on every OS). */
  function reportFileName(name, date) {
    const n = String(name || "Client").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Client";
    return "DNA_WEB_" + n.replace(/ /g, "_") + "_Business_Performance_Audit" + (date ? "_" + date : "");
  }

  /* ---------- customer landing page: the customer picks any rating, every rating goes to Google ---------- */
  const LANDING_SCRIPT = `"use strict";(()=>{const r=[...document.querySelectorAll('input[name="rating"]')],c=document.getElementById("chosen"),t=document.getElementById("comment"),g=document.getElementById("go"),n=document.getElementById("tip");function paint(){const s=r.find(i=>i.checked),v=s?Number(s.value):0;r.forEach(i=>i.parentElement.classList.toggle("on",Number(i.value)<=v));c.textContent=v?v+" / 5 selected":"No stars selected yet";}r.forEach(i=>i.addEventListener("change",paint));paint();g.addEventListener("click",e=>{const x=t.value.trim();if(!x||!navigator.clipboard)return;e.preventDefault();const go=()=>{location.href=g.href;};navigator.clipboard.writeText(x).then(()=>{n.textContent="Comment copied. Paste it on Google.";setTimeout(go,800);},go);});})();`;

  const LANDING_SCRIPT_HASH = "fIaKL3lbW3vmUuUgDUunHAAkl1qUrcOfDDaAzJVEkwg="; /* sha256 of LANDING_SCRIPT, checked by test.cjs */

  function wordmarkHTML(name, accent) {
    const words = String(name).trim().split(/\s+/);
    const first = words.length > 1 ? words.slice(0, Math.ceil(words.length / 2)).join(" ") : words[0];
    const rest = words.length > 1 ? words.slice(Math.ceil(words.length / 2)).join(" ") : "";
    return `<span class="wm" style="color:${accent}"><span class="wm1">${esc(first)}</span>${rest ? `<span class="wm2">${esc(rest)}</span>` : ""}</span>`;
  }
  function landingHTML(c) {
    if (!validReview(c.review)) throw Error("A valid Google review link is required for " + c.name + ".");
    const accent = validColor(c.accent) ? c.accent : DEFAULT_ACCENT;
    let logo;
    if (c.logoSvg) logo = c.logoSvg;
    else if (c.logoDataUri && /^data:image\/(png|jpeg|webp|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(c.logoDataUri)) logo = `<img class="logo" src="${c.logoDataUri}" alt="${esc(c.name)}">`;
    else logo = wordmarkHTML(c.name, accent);
    const stars = [1, 2, 3, 4, 5].map(v => `<label class="star"><input type="radio" name="rating" value="${v}" aria-label="${v} star${v > 1 ? "s" : ""}"><span aria-hidden="true">★</span></label>`).join("");
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="robots" content="noindex,nofollow">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'sha256-${LANDING_SCRIPT_HASH}'; connect-src 'none'; form-action 'none'; base-uri 'none'">
<title>${esc(c.name)} — Customer feedback</title>
<style>
:root{font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#202124;background:#f7f8fa}
*{box-sizing:border-box}body{margin:0;padding:24px 16px}
main{max-width:440px;margin:4vh auto;padding:clamp(20px,6vw,28px) clamp(14px,5vw,24px);background:#fff;border:1px solid #dadce0;border-radius:24px;text-align:center}
h1{margin:4px 0 14px;font-size:inherit}.logo{display:block;width:min(260px,90%);max-height:150px;height:auto;margin:auto;object-fit:contain}
.wm{display:flex;flex-direction:column;align-items:center;line-height:1}.wm1{font:italic 700 clamp(40px,13vw,64px)/1.05 "Snell Roundhand","Segoe Script","Brush Script MT","Dancing Script",cursive}.wm2{font:600 clamp(34px,11vw,54px)/1.1 system-ui,sans-serif}
.lead{font-size:18px;margin:0 0 18px}.lead strong{font-weight:700}
fieldset{border:0;margin:0;padding:0}legend{font-weight:700;font-size:19px;margin:0 auto 6px}
.choices{display:flex;justify-content:center;gap:clamp(0px,1.5vw,6px)}.star{position:relative;cursor:pointer;display:grid;place-items:center;min-width:44px;min-height:44px}
.star input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer}.star span{display:inline-block;pointer-events:none;font-size:clamp(34px,10vw,48px);line-height:1.2;color:#d5d9de;transition:color 150ms ease,transform 160ms cubic-bezier(.23,1,.32,1)}.star:active span{transform:scale(.9)}
.star.on span{color:${accent}}.star input:focus-visible+span{outline:3px solid #1967d2;border-radius:6px}
#chosen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
label.c{display:block;text-align:left;font-weight:700;font-size:18px;margin:22px 0 8px}
textarea{display:block;width:100%;min-height:96px;font:inherit;border:1px solid #bdc1c6;border-radius:12px;padding:12px;resize:vertical}
textarea:focus-visible{outline:3px solid #1967d2;outline-offset:2px}
.primary{display:block;margin-top:18px;background:#1967d2;border-radius:12px;padding:15px;color:#fff;font-weight:700;font-size:18px;text-decoration:none;transition:transform 160ms cubic-bezier(.23,1,.32,1)}.primary:active{transform:scale(.97)}
.primary:focus-visible{outline:3px solid #202124;outline-offset:4px}
.tip{font-size:13px;color:#5f6368;margin:12px 0 0}
@media(max-width:340px){body{padding-inline:8px}main{padding-inline:8px}.choices{gap:0}}
@media(prefers-reduced-motion:reduce){.star span,.primary{transition:none}.star:active span,.primary:active{transform:none}}
#lovable-badge{display:none!important}
</style>
</head>
<body>
<main>
<h1>${logo}</h1>
<p class="lead"><strong>Your feedback helps ${esc(c.name)} <em>grow</em>.</strong><br>Every voice makes a difference!</p>
<fieldset><legend>Rate your experience</legend><div class="choices">${stars}</div></fieldset>
<p id="chosen" aria-live="polite">No stars selected yet</p>
<label class="c" for="comment">Optional comment</label>
<textarea id="comment" maxlength="4000" placeholder="Write about your own experience"></textarea>
<a id="go" class="primary" href="${esc(c.review)}" rel="noopener noreferrer">Post on Google</a>
<p class="tip" id="tip">Every rating, good or bad, goes to Google. On Google, tap your stars and paste your comment to post.</p>
</main>
<script>${LANDING_SCRIPT}</script>
</body>
</html>
`;
  }

  /* ---------- printable QR poster (same layout as the Casa Cipriani New York example sign) ---------- */
  function qrMatrix(text, qrcodeLib) {
    const lib = qrcodeLib || (typeof qrcode !== "undefined" ? qrcode : null);
    if (!lib) throw Error("QR library missing");
    const q = lib(0, "Q"); q.addData(text, "Byte"); q.make();
    const n = q.getModuleCount();
    return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, col) => q.isDark(r, col)));
  }
  function qrPath(m, x, y, size) {
    const s = size / m.length; let d = "";
    for (let r = 0; r < m.length; r++) {
      let c = 0;
      while (c < m.length) {
        if (!m[r][c]) { c++; continue; }
        let e = c; while (e < m.length && m[r][e]) e++;
        d += `M${(x + c * s).toFixed(2)} ${(y + r * s).toFixed(2)}h${((e - c) * s).toFixed(2)}v${s.toFixed(2)}h${(-(e - c) * s).toFixed(2)}z`;
        c = e;
      }
    }
    return d;
  }
  function qrSVG(text, qrcodeLib) {
    const m = qrMatrix(text, qrcodeLib), n = m.length + 8;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${n * 10}" height="${n * 10}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" fill="#fff"/><path fill="#000" d="${qrPath(m, 4, 4, m.length)}"/></svg>`;
  }
  function star5(cx, cy, r) { const p = []; for (let i = 0; i < 10; i++) { const a = Math.PI / 5 * i - Math.PI / 2, d = i % 2 ? r * .45 : r; p.push((cx + d * Math.cos(a)).toFixed(1) + " " + (cy + d * Math.sin(a)).toFixed(1)); } return "M" + p.join("L") + "Z"; }
  /* ISO 3166 code ("US", "CA", "BR") from the last part of a Google formatted address.
     Google writes the country in English ("USA", "Canada", "Brazil"); local spellings are covered too. */
  const COUNTRY_ALIAS = { usa: "US", "united states of america": "US", "u.s.a.": "US", uk: "GB", "great britain": "GB", england: "GB", scotland: "GB", wales: "GB", "northern ireland": "GB", uae: "AE", brasil: "BR", espana: "ES", mexico: "MX", deutschland: "DE", italia: "IT", nederland: "NL", belgique: "BE", belgie: "BE", schweiz: "CH", suisse: "CH", svizzera: "CH", osterreich: "AT", sverige: "SE", norge: "NO", danmark: "DK", suomi: "FI", polska: "PL", ellada: "GR", turkiye: "TR", "south korea": "KR", "korea": "KR", "czechia": "CZ", "czech republic": "CZ", "hong kong": "HK", "ivory coast": "CI", "cote d'ivoire": "CI", russia: "RU", vietnam: "VN", "viet nam": "VN" };
  let regionNames = null;
  const fold = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
  function countryCode(address) {
    const parts = String(address || "").split(",").map(s => s.trim()).filter(Boolean);
    const tail = String(parts[parts.length - 1] || "").split(/\s+-\s+/);
    if (parts.length < 2 && tail.length < 2) return null;
    const last = tail[tail.length - 1].replace(/^\d[\d -]*\s+|\s+\d[\d -]*$/g, "");
    const key = fold(last);
    if (COUNTRY_ALIAS[key]) return COUNTRY_ALIAS[key];
    if (!regionNames && typeof Intl !== "undefined" && Intl.DisplayNames) {
      regionNames = {};
      const dn = new Intl.DisplayNames(["en"], { type: "region" });
      for (let a = 65; a < 91; a++) for (let b = 65; b < 91; b++) {
        const code = String.fromCharCode(a, b);
        try { const n = dn.of(code); if (n && n !== code) regionNames[fold(n)] = code; } catch (e) { /* not a region */ }
      }
    }
    return (regionNames && regionNames[key]) || null;
  }
  /* A vendored flag SVG (flag-icons, MIT) nested into the poster at (x, y), w x h, with a hairline frame. */
  function flagMark(svgText, cx, cy, w, h) {
    const m = String(svgText || "").match(/^\s*<svg\b([^>]*)>([\s\S]*)<\/svg>\s*$/);
    if (!m || /<script|<foreignObject|\son\w+\s*=|href\s*=\s*["']\s*(?:https?|javascript):/i.test(svgText)) return "";
    let attrs = m[1].replace(/\s(?:id|width|height|x|y|preserveAspectRatio)="[^"]*"/g, "");
    if (!/viewBox=/.test(attrs)) attrs += ' viewBox="0 0 640 480"';
    const x = cx - w / 2, y = cy - h / 2;
    return `<clipPath id="crq-flag-clip"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="5"/></clipPath>`
      + `<g clip-path="url(#crq-flag-clip)"><svg x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"${attrs}>${m[2]}</svg></g>`
      + `<rect x="${x + .5}" y="${y + .5}" width="${w - 1}" height="${h - 1}" rx="5" fill="none" stroke="rgba(0,0,0,.14)"/>`;
  }
  function arc(cx, cy, r, a1, a2) {
    const p = a => [cx + r * Math.cos(a * Math.PI / 180), cy + r * Math.sin(a * Math.PI / 180)].map(v => v.toFixed(2)).join(" ");
    return `M${p(a1)}A${r} ${r} 0 ${a2 - a1 > 180 ? 1 : 0} 1 ${p(a2)}`;
  }
  function googleG(cx, cy) {
    const r = 33, w = 15;
    return `<g fill="none" stroke-width="${w}"><path d="${arc(cx, cy, r, 215, 320)}" stroke="#EA4335"/><path d="${arc(cx, cy, r, 145, 215)}" stroke="#FBBC05"/><path d="${arc(cx, cy, r, 35, 145)}" stroke="#34A853"/><path d="${arc(cx, cy, r, 0, 35)}" stroke="#4285F4"/></g><rect x="${cx}" y="${cy - w / 2}" width="${r + w / 2}" height="${w}" fill="#4285F4"/>`;
  }
  const estimate = (text, size, factor) => text.length * size * (factor || 0.56);
  function fit(text, max, size, min, measure, font) {
    let s = size;
    while (s > min && (measure ? measure(text, font(s)) : estimate(text, s)) > max) s -= 1;
    return s;
  }
  function posterSVG(c, opts) {
    const o = opts || {};
    const accent = validColor(c.accent) ? c.accent : DEFAULT_ACCENT;
    const ink = "#2B1512", sans = "Inter,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";
    const script = "'Snell Roundhand','Segoe Script','Brush Script MT','Dancing Script',cursive";
    const url = c.landingUrl;
    if (!/^https:\/\//.test(url || "")) throw Error("Landing URL missing");
    const m = qrMatrix(url, o.qrcode);
    let logo = "", lw = 364;
    if (c.logoDataUri) {
      // Optical sizing: every logo gets about the same visual area, so wide wordmarks and square marks weigh the same.
      const ar = c.logoAspect > 0 ? Math.min(8, Math.max(.25, c.logoAspect)) : 364 / 220;
      let w = Math.sqrt(52000 * ar), h = w / ar;
      if (w > 600) { w = 600; h = w / ar; } if (h > 210) { h = 210; w = h * ar; }
      const x = 512 - w / 2, y = 138 - h / 2;
      lw = w;
      logo = (c.logoLight ? `<rect x="${(x - 22).toFixed(1)}" y="${(y - 16).toFixed(1)}" width="${(w + 44).toFixed(1)}" height="${(h + 32).toFixed(1)}" rx="18" fill="${ink}"/>` : "")
        + `<image href="${c.logoDataUri}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" preserveAspectRatio="xMidYMid meet"/>`;
      if (c.logoLight) lw += 44;
    } else if (c.logoSvgInner) {
      logo = c.logoSvgInner;
    } else {
      const words = String(c.name).trim().split(/\s+/);
      const h = words.length > 1 ? Math.ceil(words.length / 2) : 1;
      const l1 = words.slice(0, h).join(" "), l2 = words.slice(h).join(" ");
      const s1 = fit(l1, 620, l2 ? 118 : 140, 48, o.measure, s => `italic 700 ${s}px ${script}`);
      const s2 = l2 ? fit(l2, 620, 88, 36, o.measure, s => `600 ${s}px ${sans}`) : 0;
      const w1 = o.measure ? o.measure(l1, `italic 700 ${s1}px ${script}`) : estimate(l1, s1, .5);
      const w2 = l2 ? (o.measure ? o.measure(l2, `600 ${s2}px ${sans}`) : estimate(l2, s2)) : 0;
      lw = Math.max(w1, w2);
      const y1 = l2 ? 150 : 175;
      logo = `<text x="512" y="${y1}" text-anchor="middle" fill="${accent}" font-family="${script}" font-style="italic" font-weight="700" font-size="${s1}">${esc(l1)}</text>`
        + (l2 ? `<text x="512" y="236" text-anchor="middle" fill="${accent}" font-family="${sans}" font-weight="600" font-size="${s2}">${esc(l2)}</text>` : "");
    }
    const gap = Math.max(lw / 2 + 28, 182);
    const lines = gap < 420 ? `<path d="M${(512 - gap - 134).toFixed(0)} 147H${(512 - gap).toFixed(0)}M${(512 + gap).toFixed(0)} 147H${(512 + gap + 134).toFixed(0)}" stroke="${accent}" stroke-width="3"/>` : "";
    const head = `Your feedback helps ${c.name} grow.`;
    const hs = fit(head, 950, 47, 26, o.measure, s => `800 ${s}px ${sans}`);
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536">
<rect width="1024" height="1536" fill="#FFFFFF"/>
${logo}
${lines}
<text x="512" y="308" text-anchor="middle" fill="${ink}" font-family="${sans}" font-weight="800" font-size="${hs}" letter-spacing="-0.5">${esc(head)}</text>
<path d="M245 382H455M569 382H779" stroke="${accent}" stroke-width="3"/>
${(c.flagSvg && flagMark(c.flagSvg, 512, 382, 72, 54)) || `<path d="${star5(512, 384, 30)}" fill="#FBBC05"/>`}
<rect x="268" y="468" width="490" height="490" fill="#fff"/>
<path fill="#000" d="${qrPath(m, 284, 484, 458)}"/>
<circle cx="308" cy="1090" r="60" fill="#FCE9D8"/>
<g fill="none" stroke="${ink}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M278 1076v-14a8 8 0 0 1 8-8h14M316 1054h14a8 8 0 0 1 8 8v14M338 1104v14a8 8 0 0 1-8 8h-14M300 1126h-14a8 8 0 0 1-8-8v-14"/></g>
<circle cx="238" cy="1046" r="24" fill="#E08A00"/><text x="238" y="1057" text-anchor="middle" fill="#fff" font-family="${sans}" font-weight="700" font-size="30">1</text>
<path d="M498 1052V1190" stroke="${accent}" stroke-width="3"/>
<circle cx="718" cy="1090" r="60" fill="#FCE9D8"/>
${googleG(718, 1090)}
<circle cx="649" cy="1046" r="24" fill="#E08A00"/><text x="649" y="1057" text-anchor="middle" fill="#fff" font-family="${sans}" font-weight="700" font-size="30">2</text>
<text x="308" y="1182" text-anchor="middle" fill="${ink}" font-family="${sans}" font-weight="700" font-size="36">Scan the code</text>
<text x="708" y="1182" text-anchor="middle" fill="${ink}" font-family="${sans}" font-weight="700" font-size="36">Post on Google</text>
<rect x="234" y="1249" width="556" height="70" rx="35" fill="#FCE1B8"/>
<text x="512" y="1297" text-anchor="middle" fill="${ink}" font-family="${sans}" font-style="italic" font-weight="800" font-size="40">Simple. Fast. Helpful.</text>
<text x="512" y="1353" text-anchor="middle" fill="${ink}" font-family="${sans}" font-size="21">Choose and submit your rating on Google.</text>
<path d="M200 1404H392M632 1404H824" stroke="${accent}" stroke-width="2.5"/>
<text x="512" y="1415" text-anchor="middle" fill="${ink}" font-family="${sans}" font-weight="500" font-size="30" letter-spacing="9">DNA WEB</text>
</svg>`;
  }

  return { DEFAULT_BASE, DEFAULT_ACCENT, SCORE_KEYS, LANDING_SCRIPT, LANDING_SCRIPT_HASH, REPORT_CSS, validateReport, esc, validReview, reviewFromPlaceId, slugify, validSlug, validColor, landingUrl, parseInput, median, benchmark, scoreLocal, scoreLighthouse, scoreReputation, overall, overallLabel, revenue, summary, actions, buildReport, reportBody, reportDocument, fitOnePage, reportFileName, placeOf, countryCode, factsFromData, offers, SERVICES, landingHTML, qrMatrix, qrSVG, posterSVG, fmtDate };
})();
if (typeof module !== "undefined" && module.exports) module.exports = ClientReviews;
