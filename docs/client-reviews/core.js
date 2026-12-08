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
    ["speed", "Mobile speed"],
    ["service", "Ordering & services"],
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
    const all = peers.concat([{ name: client.name, rating: client.rating, count: client.reviewCount, self: true }])
      .filter(c => num(c.rating) !== null)
      .sort((a, b) => b.rating - a.rating || (b.count || 0) - (a.count || 0));
    const rank = all.findIndex(c => c.self) + 1;
    const higher = peers.filter(c => c.rating > client.rating).length;
    return { rank: rank || null, total: all.length, higher, peers: peers.length, median: median(peers.map(p => p.rating)), medianCount: median(peers.map(p => p.count)) };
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
  function scoreService(p) {
    if (p.hasTakeout == null && p.hasDelivery == null && p.hasDineIn == null) return p.website ? 3 : null;
    return clamp(1 + (p.website ? 1 : 0) + (p.hasTakeout ? 1 : 0) + (p.hasDelivery ? 1 : 0) + (p.hasDineIn ? 1 : 0), 1, 5);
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
    return x == null ? "Not tested" : x >= 4.3 ? "Strong" : x >= 3.4 ? "Moderate" : x >= 2.5 ? "Needs work" : "Weak";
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
    if (s.onpage != null && s.onpage < 4) out.push("fix on-page basics" + (d.seoIssues && d.seoIssues.length ? " (" + d.seoIssues.slice(0, 3).join(", ") + ")" : "") + " and build local product and category pages");
    if (s.speed != null && s.speed < 4) out.push("speed up the mobile site (compress images, defer heavy scripts)");
    if (s.service != null && s.service < 4) out.push("list online ordering, takeout and delivery options on Google and the website");
    if (num(d.rating) === null || !d.reviewCount) out.push("start collecting the first genuine Google reviews with the in-store QR program");
    else {
      if (s.reputation != null && s.reputation < 4) out.push((d.reviewCount < 50 ? "grow review volume past 50 and " : "") + "reply to recent reviews and address recurring complaints");
      out.push("request genuine feedback from every customer with the in-store QR program");
    }
    const t = out.join("; ");
    return t.charAt(0).toUpperCase() + t.slice(1) + ".";
  }

  /* Build the full report model from raw facts gathered by the studio. */
  function buildReport(f) {
    const minReviews = num(f.minPeerReviews) ?? 15;
    const competitors = (f.competitors || []).filter(c => c && c.name && num(c.rating) !== null && (c.count || 0) >= minReviews);
    const bm = benchmark({ name: f.name, rating: f.rating, reviewCount: f.reviewCount }, competitors);
    const scores = Object.assign({
      local: scoreLocal(f),
      onpage: scoreLighthouse(f.lighthouse && f.lighthouse.seo, "seo"),
      speed: scoreLighthouse(f.lighthouse && f.lighthouse.performance, "perf"),
      service: scoreService(f),
      reputation: scoreReputation(f.rating, f.reviewCount, bm.medianCount)
    }, f.scoreOverrides || {});
    const d = Object.assign({}, f, { competitors, benchmark: bm, scores });
    d.seoOverall = overall(scores);
    d.seoLabel = overallLabel(d.seoOverall);
    d.revenue = revenue(f.rating, f.target, f.baseline);
    d.summary = f.summaryOverride || summary(d);
    d.actions = f.actionsOverride || actions(d);
    return d;
  }

  /* City label ("Oakville, ON") and currency from a Google formatted address. */
  function placeOf(address) {
    const parts = String(address || "").split(",").map(s => s.trim()).filter(Boolean);
    const country = parts.length > 1 ? parts[parts.length - 1] : "";
    const i = parts.findIndex(p => /^[A-Z]{2}(\s+[A-Z0-9][A-Z0-9 -]{2,9})?$/.test(p));
    const city = i > 0 ? parts[i - 1] + ", " + parts[i].slice(0, 2) : parts.length > 2 ? parts[parts.length - 2] : "";
    return { city, currency: /canada/i.test(country) ? "CAD" : /united states|usa/i.test(country) ? "USD" : "CAD", short: parts.filter(p => !/^(canada|usa|united states)$/i.test(p)).join(", ") };
  }

  /* Raw collected data { f: listing, w: website audit, c: [[name, rating, count]] } -> report model.
     Shared by the batch builder, the studio and the online app. */
  function factsFromData(name, d, o) {
    o = o || {};
    const f = d.f || {}, w = d.w || { onpage: null, issues: [] }, c = d.c || [];
    const date = o.date || new Date().toISOString().slice(0, 10);
    const pretty = fmtDate(date).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());
    const brand = String(name).toLowerCase().split(/\s+/).slice(0, 2).join(" ");
    const competitors = c.filter(([n]) => !String(n).toLowerCase().includes(brand)).map(([n, r, k]) => ({ name: n, rating: r, count: k }));
    const host = (() => { try { return new URL(f.website).hostname.replace(/^www\./, ""); } catch (e) { return ""; } })();
    const where = placeOf(f.address);
    const local = Math.max(1, (f.website ? 1 : 0) + (f.phone ? 1 : 0) + (f.hours ? 1 : 0) + (f.unclaimed ? 0 : 1) + ((f.reviews || 0) >= 100 ? 1 : 0));
    const service = Math.min(5, 1 + (f.website ? 1 : 0) + (w.shop ? 2 : 0) + (f.order_online ? 1 : 0));
    const speed = num(w.speed) === null ? null : scoreLighthouse(w.speed, "perf");
    const issues = w.issues || [];
    const tested = ["Mobile speed", "backlinks", "organic traffic"].filter((x, i) => !(i === 0 && speed !== null));
    const x = {
      date, name, placeId: f.place_id, review: f.place_id ? reviewFromPlaceId(f.place_id) : "",
      address: where.short || f.address || "", city: o.city || where.city, currency: o.currency || where.currency,
      website: f.website, websiteHost: host, rating: f.rating ?? null, reviewCount: f.reviews ?? 0,
      categoryLabel: String(f.type || "business").toLowerCase(), competitors,
      distribution: f.dist || null, distributionApprox: false,
      distributionSource: f.dist ? "Google Maps star breakdown, all " + f.reviews + " reviews" : "Star breakdown not published for this listing",
      distributionNote: f.dist ? "Exact Google star counts at the snapshot date." : "Google does not publish a star breakdown for this listing.",
      seoIssues: issues,
      scoreOverrides: Object.assign({ local, onpage: w.onpage ?? null, speed, service }, f.rating == null ? { reputation: 1 } : {}),
      seoNote: (num(w.onpage) === null ? "Website could not be checked" : "On-page score from 10 homepage checks (" + (issues.length ? "failed: " + issues.join(", ") : "all passed") + ")") +
        (speed !== null ? ". Mobile speed from Google PageSpeed (" + Math.round(w.speed) + "/100)" : "") + ". " + tested.join(", ").replace(/^./, m => m.toUpperCase()) + " not tested.",
      sources: [
        "Google Maps listing data" + (o.source ? " (" + o.source + ")" : "") + ", snapshot " + pretty,
        (f.dist ? "Google Maps star breakdown, " : "Google Maps listing, ") + pretty,
        "DNA WEB homepage audit of " + (host || "website") + (speed !== null ? " + Google PageSpeed" : "") + ", " + pretty,
        "Michael Luca, HBS Working Paper 12-016, Yelp study"
      ]
    };
    const r = buildReport(x);
    const b = r.benchmark;
    const area = (where.city || "local").split(",")[0];
    r.peerNote = b.peers ? `${b.higher} of ${b.peers} competitors rate higher (Google Maps “${f.type || "category"}” search, ${area} area, 15+ reviews). Not a live Google Maps rank.` : "";
    return r;
  }

  /* Paid services matched to the weak areas of a report (prices in the report's currency). */
  const SERVICES = {
    reviews: { title: "Review growth program", price: 97, unit: "/month", why: "More genuine 5-star reviews lift the rating, the local rank and conversions." },
    onpage: { title: "Local SEO fixes", price: 490, unit: " one-time", why: "Fix titles, descriptions, headings and local schema so Google matches you to nearby searches." },
    local: { title: "Google Business Profile optimization", price: 290, unit: " one-time", why: "Complete hours, categories, photos, products and posts: the profile is the first thing customers see." },
    speed: { title: "Mobile speed optimization", price: 390, unit: " one-time", why: "Faster mobile pages keep visitors who arrive from Google Maps." },
    service: { title: "Website ordering & booking upgrade", price: 990, unit: " one-time", why: "Let customers order, book or buy online from the profile and the website." }
  };
  function offers(r) {
    const s = r.scores || {}, out = [];
    const add = (k, score) => out.push(Object.assign({ key: k, score }, SERVICES[k]));
    if (num(r.rating) === null || (r.revenue && r.revenue.gap > 0) || (r.reviewCount || 0) < 100) add("reviews", s.reputation);
    if (s.onpage == null || s.onpage < 4) add("onpage", s.onpage);
    if (s.local != null && s.local < 5) add("local", s.local);
    if (s.speed == null || s.speed < 4) add("speed", s.speed);
    if (s.service != null && s.service < 4) add("service", s.service);
    return out;
  }

  /* ---------- formatting ---------- */
  const fmtInt = n => (num(n) === null ? "–" : Math.round(n).toLocaleString("en-US"));
  const fmtMoney = n => "$" + Math.round(n).toLocaleString("en-US");
  const fmtK = n => "$" + Math.round(n / 1000) + "k";
  const fmtRating = r => (num(r) === null ? "–" : r.toFixed(1));
  const fmtPct = p => p.toFixed(1) + "%";
  const fmtM = n => "$" + (n / 1e6).toFixed(3).replace(/0+$/, "").replace(/\.$/, "") + "M";
  function fmtDate(iso) {
    const d = new Date(iso + "T12:00:00Z");
    return d.toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "UTC" }).toUpperCase();
  }

  const DNA_MARK = '<svg class="mark" viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r="32" fill="#2563eb"/><g transform="rotate(-35 32 32)"><g fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round"><path d="M12 32c4-9 8-9 10 0s6 9 10 0 8-9 10 0 6 9 10 0"/><path d="M12 32c4 9 8 9 10 0s6-9 10 0 8 9 10 0 6-9 10 0"/></g><g stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".8"><path d="M16 27.5v9M27 27.5v9M37 27.5v9M48 27.5v9"/></g></g></svg>';

  const REPORT_CSS = `
*{box-sizing:border-box}body{margin:0;background:#eef1f5;font:14px/1.45 Inter,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;color:#0f1b2d}
.page{width:8.5in;min-height:11in;margin:16px auto;background:#fff;padding:.45in .5in .35in;box-shadow:0 2px 12px rgba(15,27,45,.12)}
@page{size:letter;margin:0}@media print{body{background:#fff}.page{margin:0;box-shadow:none}}
header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #e3e8ef;padding-bottom:12px}
.brandbox{display:flex;gap:12px;align-items:center}.mark{width:46px;height:46px}.brandname{font-weight:800;font-size:25px;letter-spacing:-.02em;line-height:1}.brandsub{font-size:12.5px;color:#475569}
.meta{text-align:right;font-size:12.5px;color:#475569;letter-spacing:.02em}.meta b{display:block;color:#2563eb;letter-spacing:.04em;font-size:12.5px}
h1{font-size:40px;letter-spacing:-.035em;margin:14px 0 0;line-height:1.05}.addr{color:#475569;margin:2px 0 8px}.lede{font-weight:500;margin:0 0 14px;font-size:14.5px}
.cards{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;margin-bottom:12px}.card{border:1px solid #e3e8ef;border-radius:12px;padding:12px 16px}
.kicker{font-size:11px;font-weight:700;letter-spacing:.04em;color:#334155;text-transform:uppercase}.big{font-size:34px;font-weight:800;letter-spacing:-.03em;line-height:1.1}.sub{color:#475569;font-size:12px}
.green{color:#15803d}.amber{color:#d97706}.red{color:#dc2626}.blue{color:#2563eb}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-bottom:12px}.box{border:1px solid #e3e8ef;border-radius:12px;padding:12px 16px}
.box h2{font-size:17px;margin:0;display:flex;gap:10px;align-items:baseline}.box h2 span{color:#2563eb;font-size:13px}.note{font-size:11px;color:#64748b;margin-top:6px}
.dist{display:grid;grid-template-columns:44px 1fr 44px 40px;align-items:center;gap:4px 10px;margin-top:6px}.bar{height:9px;background:#f1f5f9;border-radius:6px;overflow:hidden}.bar i{display:block;height:100%;border-radius:6px}.r{text-align:right}
table{width:100%;border-collapse:collapse;margin-top:4px}td{padding:3px 6px}td.n{text-align:right}tr.me td{background:#e0ecff;color:#1d4ed8;font-weight:600}
.seo{display:grid;grid-template-columns:1.1fr 1px 1fr;gap:18px}.seo .vr{background:#e3e8ef}.srow{display:grid;grid-template-columns:1fr 130px 30px;align-items:center;margin:5px 0}.pips{display:flex;gap:5px}.pips i{width:21px;height:10px;border-radius:3px;background:#f1f5f9}
.rev .hero{display:flex;justify-content:space-between;align-items:center;background:#e8f0fe;border-radius:10px;padding:10px 18px;margin:8px 0}.hero .pct{font-size:32px;font-weight:800;color:#2563eb;letter-spacing:-.02em}.hero .usd{font-size:26px;font-weight:800;color:#15803d;text-align:right}
.cols{display:grid;grid-template-columns:1fr 1fr 1fr;gap:0 12px}.cols div:nth-child(3n){text-align:right}
.ev h3{color:#2563eb;font-size:12.5px;letter-spacing:.03em;margin:4px 0}.ev p{font-size:11px;color:#475569;margin:2px 0}.src{display:grid;grid-template-columns:1fr 1fr;gap:0 18px;font-size:11px;color:#475569}
footer{display:flex;justify-content:space-between;border-top:1px solid #e3e8ef;margin-top:10px;padding-top:8px;font-size:12px;color:#475569}footer b{color:#0f1b2d}
[contenteditable]:hover{outline:1px dashed #93c5fd}`;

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
    const dist = d.distribution || null;
    const distTotal = dist ? dist.reduce((a, x) => a + (x || 0), 0) : 0;
    const colors = ["#15803d", "#15803d", "#e8930c", "#e8930c", "#dc2626"];
    let distRows = "";
    if (dist && distTotal) {
      for (let i = 0; i < 5; i++) {
        const pct = (dist[i] || 0) / distTotal * 100;
        distRows += `<div>${5 - i} star</div><div class="bar"><i style="width:${pct.toFixed(1)}%;background:${colors[i]}"></i></div><div class="r">${Math.round(pct)}%</div><div class="r">${d.distributionApprox ? "~" : ""}${fmtInt(dist[i] || 0)}</div>`;
      }
    } else distRows = d.distributionNote ? "" : '<div style="grid-column:1/-1" class="note">Star breakdown not available from Google. Add counts in the studio to show it.</div>';
    const peers = (d.competitors || []).filter(c => (c.count || 0) >= (o.minPeerReviews ?? 15))
      .sort((x, y) => y.rating - x.rating || (y.count || 0) - (x.count || 0)).slice(0, 5);
    const table = peers.map(c => `<tr><td>${esc(c.name)}</td><td class="n green">${fmtRating(c.rating)}</td><td class="n">${fmtInt(c.count)}</td></tr>`).join("")
      + `<tr class="me"><td>${esc(d.name)}</td><td class="n">${fmtRating(d.rating)}</td><td class="n">${fmtInt(d.reviewCount)}</td></tr>`;
    const seoRows = SCORE_KEYS.map(([k, label]) => `<div class="srow"><div>${label}</div>${pips(d.scores[k])}<div class="r">${d.scores[k] == null ? "n/t" : d.scores[k] + "/5"}</div></div>`).join("");
    const benchTone = b.rank && b.total ? (b.rank <= Math.ceil(b.total / 3) ? "green" : b.rank <= Math.ceil(b.total * 2 / 3) ? "amber" : "red") : "";
    const revRows = rev.rows.map(r => `<div>${fmtMoney(r.base)}</div><div class="green">${fmtMoney(r.low)}–${fmtMoney(r.high)}</div><div>${fmtMoney(r.base + r.low)}–${fmtMoney(r.base + r.high)}</div>`).join("");
    const sources = d.sources || [];
    const srcHtml = sources.map((s, i) => `<div>[${i + 1}] ${esc(s)}</div>`).join("");
    const revenueBlock = num(d.rating) === null ? `<p>No Google rating yet. The first 10–20 genuine reviews matter most: they make the listing eligible to show stars in search and give future customers a reason to choose it.</p>` : rev.gap > 0 ? `
<div class="hero"><div><div class="kicker blue">Rating-related sales uplift [4]</div><div class="pct">+${fmtPct(rev.low)} to +${fmtPct(rev.high)}</div></div>
<div><div class="kicker r">Illustrative ${fmtM(rev.base)} baseline</div><div class="usd">+${fmtK(rev.baseLow)} to +${fmtK(rev.baseHigh)} / year</div><div class="sub r" style="color:#0f1b2d">Projected annual sales: ${fmtM(rev.base + rev.baseLow)}–${fmtM(rev.base + rev.baseHigh)}</div></div></div>
<div class="cols kicker" style="margin-top:8px"><div>Current annual sales</div><div>Potential increase</div><div>Projected sales</div></div>
<div class="cols">${revRows}</div>` : (d.reviewCount || 0) < 50 ? `<p>The ${fmtRating(d.rating)} rating already meets the ${rev.target.toFixed(1)} target, but it rests on only ${fmtInt(d.reviewCount)} reviews. Peers have a median of ${fmtInt(b.medianCount)}. The opportunity is volume: more genuine reviews make the rating credible to new customers and harder to move with a single bad review.</p>` : `<p>The Google rating is already at or above ${rev.target.toFixed(1)}. The opportunity is protecting it: keep review volume steady and reply to every review.</p>`;
    return `<div class="page">
<header><div class="brandbox">${DNA_MARK}<div><div class="brandname">DNA WEB</div><div class="brandsub">Reputation intelligence</div></div></div>
<div class="meta"><b>BUSINESS PERFORMANCE AUDIT</b>${esc(fmtDate(d.date))}${d.city ? " / " + esc(d.city.toUpperCase()) : ""}</div></header>
<h1${edit}>${esc(d.name)}</h1>
<div class="addr"${edit}>${esc([d.address, d.websiteHost].filter(Boolean).join(" · "))}</div>
<p class="lede"${edit}>${esc(d.summary)}</p>
<div class="cards">
<div class="card"><div class="kicker">Google rating</div><div class="big">${fmtRating(d.rating)} / 5</div><div class="sub">${fmtInt(d.reviewCount)} Google reviews [1]</div></div>
<div class="card"><div class="kicker">Local benchmark</div><div class="big ${benchTone}">${b.rank ? b.rank + " / " + b.total : "–"}</div><div class="sub">Nearby median: ${fmtRating(b.median)} [1]</div></div>
<div class="card"><div class="kicker">SEO assessment</div><div class="big ${tone(d.seoOverall, 4.3, 3)}">${d.seoOverall == null ? "–" : d.seoOverall.toFixed(1) + " / 5"}</div><div class="sub">${esc(d.seoLabel)} · preliminary [3]</div></div>
</div>
<div class="grid2">
<div class="box"><h2><span>01</span>Customer reviews</h2><div class="sub">${esc(d.distributionSource || "Google review sample")} [2]</div>
<div class="dist">${distRows}</div><div class="note"${edit}>${esc(d.distributionNote || "Google does not publish exact star counts. Shares above come from the sample named, not from every Google review.")}</div></div>
<div class="box"><h2><span>02</span>${esc(d.city ? d.city.split(",")[0] + " competitors" : "Nearby competitors")}</h2><div class="sub">Google rating / total reviews [1]</div>
<table>${table}</table><div class="note">${d.peerNote ? esc(d.peerNote) : b.peers ? `${b.higher} of ${b.peers} nearby ${esc(d.categoryLabel || "similar")} businesses rate higher. Google Places sample within ${esc(d.radiusKm || 5)} km; not a live Google Maps rank.` : "No nearby peers found in Google Places."}</div></div>
</div>
<div class="box" style="margin-bottom:12px"><h2><span>03</span>Search engine optimization <small class="sub" style="margin-left:auto;font-weight:400">1 = poor / 5 = excellent</small></h2>
<div class="seo"><div>${seoRows}</div><div class="vr"></div><div><div style="color:#2563eb;font-weight:700;margin-top:6px">Priority actions</div><p style="margin:4px 0"${edit}>${esc(d.actions)}</p>
<p class="note">${esc(d.seoNote || "Backlinks and organic traffic not tested. Score is a preliminary public-facing assessment.")}</p></div></div></div>
<div class="box rev"><h2><span>04</span>Revenue opportunity at ${rev.target.toFixed(1)} stars</h2>${revenueBlock}</div>
<div class="ev"><h3>EVIDENCE &amp; LIMITATIONS</h3><p>${num(d.rating) === null ? "No revenue scenario: the business has no Google rating yet." : "Scenario only: " + rev.gap.toFixed(1) + " stars"}${num(d.rating) === null ? "" : " × 5–9% per star (historical Yelp restaurant research). Not a Google-specific forecast."} Actual ${esc(d.categoryLabel || "business")} revenue is unknown; all figures in ${esc(d.currency || "CAD")}.</p>
<div class="src">${srcHtml}</div></div>
<footer><div><b>DNA WEB</b> / dnaweb.ai</div><div>Evidence first, pressure never. · 1/1</div></footer>
</div>`;
  }
  function reportDocument(d) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>${esc(d.name)} — DNA WEB Business Performance Audit</title><style>${REPORT_CSS}</style></head><body>${reportBody(d)}<script>(${FIT_SOURCE})(document);addEventListener("beforeprint",()=>(${FIT_SOURCE})(document));</script></body></html>`;
  }

  /* Scale the report so it always prints on one Letter page (96 px/in, 11 in tall). The page keeps
     its full 8.5 in width: width and min-height are divided by the zoom, so text reflows wider. */
  function fitOnePage(doc) {
    const p = doc.querySelector(".page"); if (!p) return 1;
    const max = 1056 - 4;
    const set = z => { p.style.zoom = z < 1 ? String(z) : ""; p.style.width = z < 1 ? "calc(8.5in / " + z + ")" : ""; p.style.minHeight = z < 1 ? "calc(11in / " + z + ")" : ""; };
    const fits = z => { set(z); p.style.minHeight = ""; const h = p.getBoundingClientRect().height; set(z); return h <= max; };
    if (fits(1)) { set(1); return 1; }
    let lo = 0.5, hi = 1; /* largest zoom that still fits, to 0.5% */
    for (let i = 0; i < 9; i++) { const m = (lo + hi) / 2; if (fits(m)) lo = m; else hi = m; }
    set(lo); return lo;
  }
  const FIT_SOURCE = fitOnePage.toString();

  /* File name for a client's report: "<Business> - Business Performance Audit" (safe on every OS). */
  function reportFileName(name) {
    const n = String(name || "Client").replace(/[\\/:*?"<>|\u0000-\u001f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Client";
    return n + " - Business Performance Audit";
  }

  /* ---------- customer landing page (pre-selected 5 stars) ---------- */
  const LANDING_SCRIPT = String.raw`"use strict";(()=>{const r=[...document.querySelectorAll('input[name="rating"]')],c=document.getElementById("chosen"),t=document.getElementById("comment"),w=document.getElementById("reviewguard-warning"),b=document.getElementById("copy-comment");function paint(){const s=r.find(i=>i.checked),v=s?Number(s.value):0;r.forEach(i=>i.parentElement.classList.toggle("on",Number(i.value)<=v));c.textContent=v?v+" / 5 selected":"No rating selected";}function check(){const x=t.value.normalize("NFKC"),issues=[];if(/https?:\/\/|\bwww\./i.test(x))issues.push("website links");if(/\b[A-Z0-9._%+\-]+@[A-Z0-9.\-]+\.[A-Z]{2,}\b/i.test(x))issues.push("email addresses");if(/(?:^|[^\d])(?:\+?1[ .\-]?)?(?:\(\d{3}\)|\d{3})[ .\-]?\d{3}[ .\-]?\d{4}(?!\d)/.test(x))issues.push("phone numbers");const msg=issues.length?"Possible Google review policy issue: "+issues.join(", ")+". Please check before posting. Honest positive and negative experiences are welcome.":"";if(w.textContent!==msg)w.textContent=msg;w.hidden=!msg;return issues;}r.forEach(i=>i.addEventListener("change",paint));t.addEventListener("input",()=>{b.textContent="Copy comment";check();});paint();check();b.addEventListener("click",async()=>{if(!t.value.trim()){b.textContent="Copy comment";return;}check();try{await navigator.clipboard.writeText(t.value.trim());b.textContent="Copied — paste on Google";}catch{t.focus();t.select();b.textContent="Select and copy manually";}});})();`;

  const LANDING_SCRIPT_HASH = "bwXmJMWkTsqh3XJB/DRXPASM18JqUxnAWueL/uvPYOg="; /* sha256 of LANDING_SCRIPT, checked by test.cjs */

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
.choices{display:flex;justify-content:center;gap:clamp(0px,1.5vw,6px)}.star{position:relative;cursor:pointer}
.star input{position:absolute;inset:0;opacity:0;margin:0;cursor:pointer}.star span{display:inline-block;font-size:clamp(36px,11vw,52px);line-height:1.2;color:#d5d9de;transition:color 150ms ease,transform 160ms cubic-bezier(.23,1,.32,1)}.star:active span{transform:scale(.9)}
.star.on span{color:${accent}}.star input:focus-visible+span{outline:3px solid #1967d2;border-radius:6px}
#chosen{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
label.c{display:block;text-align:left;font-weight:700;font-size:18px;margin:22px 0 8px}
textarea{display:block;width:100%;min-height:96px;font:inherit;border:1px solid #bdc1c6;border-radius:12px;padding:12px;resize:vertical}
textarea:focus-visible{outline:3px solid #1967d2;outline-offset:2px}
.primary{display:block;margin-top:18px;background:#1967d2;border-radius:12px;padding:15px;color:#fff;font-weight:700;font-size:18px;text-decoration:none;transition:transform 160ms cubic-bezier(.23,1,.32,1)}.primary:active{transform:scale(.97)}
.primary:focus-visible{outline:3px solid #202124;outline-offset:4px}
.reviewguard-warning{color:#7a3e00;background:#fff4db;padding:10px;border-radius:8px;text-align:left;font-size:14px}.copy-comment{margin-top:10px;padding:10px 14px;border:1px solid #bdc1c6;border-radius:8px;background:white;color:#202124;font:inherit;cursor:pointer}.copy-comment:focus-visible{outline:3px solid #1967d2;outline-offset:2px}
.tip{font-size:13px;color:#5f6368;margin:12px 0 0}
</style>
</head>
<body>
<main>
<h1>${logo}</h1>
<p class="lead"><strong>Your feedback helps ${esc(c.name)} <em>grow</em>.</strong><br>Every voice makes a difference!</p>
<fieldset><legend>Rate your experience</legend><div class="choices">${stars}</div></fieldset>
<p id="chosen" aria-live="polite">No rating selected</p>
<label class="c" for="comment">Optional comment</label>
<textarea id="comment" maxlength="4000" placeholder="Write about your own experience"></textarea>
<p id="reviewguard-warning" class="reviewguard-warning" role="status" aria-live="polite" hidden></p>
<button id="copy-comment" type="button" class="copy-comment">Copy comment</button>
<a id="go" class="primary" href="${esc(c.review)}" rel="noopener noreferrer">Post on Google</a>
<p class="tip" id="tip">Optional draft check runs on this device. Choose your rating and publish on Google; you can paste your draft if you wish.</p>
</main>
<script>${LANDING_SCRIPT}</script>
</body>
</html>
`;
  }

  /* ---------- printable QR poster (same layout as the Aveiro Bakery sign) ---------- */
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

  return { DEFAULT_BASE, DEFAULT_ACCENT, SCORE_KEYS, LANDING_SCRIPT, LANDING_SCRIPT_HASH, REPORT_CSS, esc, validReview, reviewFromPlaceId, slugify, validSlug, validColor, landingUrl, parseInput, median, benchmark, scoreLocal, scoreLighthouse, scoreService, scoreReputation, overall, overallLabel, revenue, summary, actions, buildReport, reportBody, reportDocument, fitOnePage, reportFileName, placeOf, countryCode, factsFromData, offers, SERVICES, landingHTML, qrMatrix, qrSVG, posterSVG, fmtDate };
})();
if (typeof module !== "undefined" && module.exports) module.exports = ClientReviews;
