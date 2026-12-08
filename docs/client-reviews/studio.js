"use strict";
(() => {
  const C = ClientReviews, $ = id => document.getElementById(id);
  const clients = []; let current = null, mapsPromise = null, mapsKey = "", running = false;
  const today = () => new Date().toISOString().slice(0, 10);
  const status = t => { $("status").textContent = t; };
  $("base").value = C.DEFAULT_BASE;

  /* ---------- Google (Places + PageSpeed) ---------- */
  function loadMaps(key) {
    if (mapsPromise && key === mapsKey) return mapsPromise;
    if (mapsPromise) return Promise.reject(Error("Reload the page to use a different API key."));
    mapsKey = key;
    mapsPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Google Maps took too long to load.")), 20000);
      window.dnawebStudioMaps = async () => {
        try { clearTimeout(timer); resolve(await google.maps.importLibrary("places")); }
        catch { reject(Error("Places API unavailable: check the key's API restrictions and billing.")); }
      };
      const s = document.createElement("script");
      s.async = true;
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(key) + "&v=weekly&loading=async&callback=dnawebStudioMaps";
      s.onerror = () => { clearTimeout(timer); reject(Error("Google Maps failed to load.")); };
      document.head.append(s);
    });
    mapsPromise.catch(() => { mapsPromise = null; });
    return mapsPromise;
  }
  const FIELDS = ["id", "displayName", "formattedAddress", "addressComponents", "location", "rating", "userRatingCount", "websiteURI", "nationalPhoneNumber", "regularOpeningHours", "photos", "reviews", "primaryType", "primaryTypeDisplayName", "googleMapsURI", "googleMapsLinks", "businessStatus", "hasTakeout", "hasDelivery", "hasDineIn"];
  const comp = (p, type, short) => { const c = (p.addressComponents || []).find(x => (x.types || []).includes(type)); return c ? (short ? c.shortText : c.longText) : ""; };

  async function placesFacts(input, key) {
    const lib = await loadMaps(key);
    const { Place } = lib;
    let place;
    if (input.placeId) place = new Place({ id: input.placeId });
    else {
      const q = input.query;
      if (!q) throw Error("Short links can't be read here. Paste the full Google Maps link or 'Name, City'.");
      const req = { textQuery: q, fields: ["id"], maxResultCount: 1 };
      if (input.bias) req.locationBias = input.bias;
      const { places } = await Place.searchByText(req);
      if (!places.length) throw Error("No Google Maps match for “" + q + "”.");
      place = places[0];
    }
    await place.fetchFields({ fields: FIELDS });
    const reviews = place.reviews || [];
    const dist = [0, 0, 0, 0, 0];
    reviews.forEach(r => { if (r.rating >= 1 && r.rating <= 5) dist[5 - Math.round(r.rating)]++; });
    let website = place.websiteURI || null, websiteHost = "";
    try { websiteHost = website ? new URL(website).hostname.replace(/^www\./, "") : ""; } catch { website = null; }
    const locality = comp(place, "locality") || comp(place, "postal_town") || comp(place, "sublocality");
    const region = comp(place, "administrative_area_level_1", true), country = comp(place, "country", true);
    const facts = {
      date: today(), name: input.label || place.displayName || "Business", placeId: place.id,
      address: place.formattedAddress || "",
      city: [locality, region].filter(Boolean).join(", "), country,
      currency: C.placeOf(place.formattedAddress).currency,
      website, websiteHost, phone: place.nationalPhoneNumber || null, hasHours: !!place.regularOpeningHours,
      photoCount: (place.photos || []).length, rating: place.rating ?? null, reviewCount: place.userRatingCount ?? null,
      hasTakeout: place.hasTakeout ?? null, hasDelivery: place.hasDelivery ?? null, hasDineIn: place.hasDineIn ?? null,
      review: C.validReview(place.googleMapsLinks && place.googleMapsLinks.writeAReviewURI) ? place.googleMapsLinks.writeAReviewURI : (input.review || C.reviewFromPlaceId(place.id)),
      mapsUrl: place.googleMapsURI || null, categoryLabel: (place.primaryTypeDisplayName || "").toLowerCase() || null,
      distribution: reviews.length ? dist : null, distributionApprox: false, distributionScope: "sample",
      distributionSource: reviews.length ? "Google sample: " + reviews.length + " most relevant reviews" : "No review sample returned",
      competitors: []
    };
    facts.distributionNote = "Google does not publish exact star counts. These shares come from the " + reviews.length + " reviews Google returns, not from all " + (facts.reviewCount || "") + " reviews.";
    status(facts.name + ": finding nearby competitors…");
    const research = await competitors(lib, place);
    facts.competitors = research.peers;
    facts.peerResearch = { radiusKm: research.radiusKm, status: research.status };
    return facts;
  }
  async function competitors(lib, place) {
    const { researchLocalPeers } = await import("./local-peers.mjs");
    const { Place, SearchNearbyRankPreference } = lib;
    const fields = ["id", "displayName", "rating", "userRatingCount", "primaryType", "businessStatus", "location", "addressComponents"];
    const adapt = entry => ({
      id: entry.id, name: entry.displayName, rating: entry.rating, userRatingCount: entry.userRatingCount,
      primaryType: entry.primaryType, businessStatus: entry.businessStatus, addressComponents: entry.addressComponents,
      location: entry.location ? { latitude: entry.location.lat(), longitude: entry.location.lng() } : null,
    });
    return researchLocalPeers(adapt(place), async (_, radius, category) => {
      const { places } = await Place.searchNearby({
        fields, locationRestriction: { center: place.location, radius },
        includedPrimaryTypes: [category], maxResultCount: 20, rankPreference: SearchNearbyRankPreference?.DISTANCE,
      });
      return places.map(adapt);
    });
  }
  const ISSUE = { "document-title": "page title", "meta-description": "meta description", "viewport": "mobile viewport", "http-status-code": "HTTP status", "is-crawlable": "indexing blocked", "image-alt": "image alt text", "link-text": "descriptive links", "crawlable-anchors": "crawlable links", "canonical": "canonical URL", "robots-txt": "robots.txt" };
  async function pageSpeed(url, key) {
    const api = "https://www.googleapis.com/pagespeedonline/v5/runPagespeed?strategy=mobile&category=performance&category=seo&url=" + encodeURIComponent(url);
    for (const k of [key, ""]) {
      const ctrl = new AbortController(), t = setTimeout(() => ctrl.abort(), 120000);
      try {
        const r = await fetch(api + (k ? "&key=" + encodeURIComponent(k) : ""), { signal: ctrl.signal });
        if (!r.ok) continue;
        const j = await r.json(), lh = j.lighthouseResult || {}, cats = lh.categories || {}, audits = lh.audits || {};
        return {
          seo: cats.seo ? cats.seo.score : null, performance: cats.performance ? cats.performance.score : null,
          issues: Object.keys(ISSUE).filter(id => audits[id] && audits[id].score === 0).map(id => ISSUE[id])
        };
      } catch { /* try next */ } finally { clearTimeout(t); }
    }
    return null;
  }
  function sources(f) {
    const date = f.date;
    return [
      { name: f.mapsUrl ? "Google Places API" : "Business data entered manually", date, url: f.mapsUrl },
      { name: f.distributionSource || "Review distribution availability", date, url: f.distributionUrl || f.mapsUrl },
      { name: f.lighthouse ? "Google PageSpeed Insights and DNA WEB" : "DNA WEB assessment", date, url: f.website },
    ];
  }

  /* ---------- client lifecycle ---------- */
  function rebuild(cl) {
    cl.facts.sources = sources(cl.facts);
    cl.report = C.buildReport(cl.facts);
  }
  async function gather(cl) {
    const key = $("key").value.trim();
    cl.state = "working"; renderList();
    try {
      if (key) {
        status(cl.label + ": reading Google Maps…");
        cl.facts = await placesFacts(cl.input, key);
        if (cl.facts.website) {
          status(cl.facts.name + ": testing website with PageSpeed (up to a minute)…");
          const lh = await pageSpeed(cl.facts.website, key);
          if (lh) { cl.facts.lighthouse = lh; cl.facts.seoIssues = lh.issues; }
        }
      } else {
        cl.facts = Object.assign({ date: today(), name: cl.input.label || cl.input.query || "Client", review: cl.input.review || null, currency: "CAD", competitors: [], distributionSource: "Entered manually" }, cl.facts || {});
        cl.note = "No API key: fill the data on the right.";
      }
      rebuild(cl);
      cl.state = "ready";
    } catch (e) {
      cl.facts = cl.facts || { date: today(), name: cl.input.label || cl.input.query || "Client", review: cl.input.review || null, competitors: [] };
      rebuild(cl);
      cl.state = "error"; cl.note = e.message;
    }
    cl.label = cl.facts.name;
    renderList();
    if (current === cl) open(cl);
  }
  $("addform").addEventListener("submit", async e => {
    e.preventDefault();
    if (running) return;
    const lines = [...new Set($("lines").value.split(/\r?\n/).map(s => s.trim()).filter(Boolean))].slice(0, 30);
    if (!lines.length) { status("Paste at least one client link."); return; }
    const batch = [];
    for (const line of lines) {
      try { const input = C.parseInput(line); const cl = { input, label: input.label || input.query || "Client", state: "queued" }; clients.push(cl); batch.push(cl); }
      catch (err) { status(line + ": " + err.message); }
    }
    $("lines").value = ""; renderList();
    if (!current && batch[0]) open(batch[0]);
    running = true; $("run").disabled = true;
    try { for (const cl of batch) await gather(cl); }
    finally { running = false; $("run").disabled = false; }
    status("Done: " + batch.length + " report" + (batch.length > 1 ? "s" : "") + " ready to review.");
  });

  const STATE = { queued: ["Queued", ""], working: ["Working…", "wait"], ready: ["Report ready", "ready"], error: ["Check data", "err"], approved: ["Approved", "ok"] };
  function renderList() {
    $("list").replaceChildren(...clients.map(cl => {
      const li = document.createElement("li"), nm = document.createElement("span"), meta = document.createElement("span"), pill = document.createElement("span");
      const st = cl.approved ? STATE.approved : STATE[cl.state];
      nm.className = "nm"; nm.textContent = cl.label;
      meta.className = "meta"; meta.textContent = cl.report && cl.report.rating != null ? cl.report.rating.toFixed(1) + "★ · " + (cl.report.reviewCount || 0) + " reviews" : (cl.note || "");
      pill.className = "pill " + st[1]; pill.textContent = st[0];
      li.tabIndex = 0; li.setAttribute("aria-current", cl === current);
      li.append(nm, meta, pill);
      li.addEventListener("click", () => open(cl));
      li.addEventListener("keydown", e => { if (e.key === "Enter") open(cl); });
      return li;
    }));
    $("zipall").disabled = !clients.some(c => c.approved);
  }

  /* ---------- workspace ---------- */
  function tab(name) {
    document.querySelectorAll(".tabs button").forEach(b => b.setAttribute("aria-selected", b.dataset.tab === name));
    $("tab-report").hidden = name !== "report"; $("tab-assets").hidden = name !== "assets";
    if (name === "assets" && current && current.approved) renderAssets();
  }
  document.querySelectorAll(".tabs button").forEach(b => b.addEventListener("click", () => tab(b.dataset.tab)));
  function open(cl) {
    current = cl; renderList();
    $("work").hidden = false;
    $("wname").textContent = cl.label;
    const st = cl.approved ? STATE.approved : STATE[cl.state];
    $("wstate").className = "pill " + st[1]; $("wstate").textContent = st[0] + (cl.note && !cl.approved ? " · " + cl.note : "");
    if (cl.report) { $("report").srcdoc = C.reportDocument(cl.report); fillForm(cl.report); }
    else $("report").srcdoc = "<p style='font:16px system-ui;padding:24px'>Working on this report…</p>";
    $("approve").disabled = !cl.report || cl.approved;
    $("approve").textContent = cl.approved ? "Approved" : "Approve report";
    $("locked").hidden = !!cl.approved; $("assets").hidden = !cl.approved;
    if (!cl.approved) tab("report");
  }
  const scoreBox = $("scorefields");
  C.SCORE_KEYS.forEach(([k, label]) => {
    const l = document.createElement("span"); l.textContent = label;
    const s = document.createElement("select"); s.name = "s_" + k;
    ["", "1", "2", "3", "4", "5"].forEach(v => { const o = document.createElement("option"); o.value = v; o.textContent = v || "n/t"; s.append(o); });
    scoreBox.append(l, s);
  });
  function fillForm(d) {
    const f = $("adjust").elements, set = (n, v) => { f[n].value = v == null ? "" : v; };
    ["name", "address", "city", "websiteHost", "rating", "reviewCount", "review", "distributionSource", "currency", "baseline"].forEach(n => set(n, d[n]));
    set("target", d.revenue.target);
    const dist = d.distribution || [];
    [5, 4, 3, 2, 1].forEach((s, i) => set("d" + s, dist[i]));
    f.distributionApprox.checked = !!d.distributionApprox;
    set("competitors", (d.competitors || []).map(c => [c.name, c.rating, c.count].join(" | ")).join("\n"));
    C.SCORE_KEYS.forEach(([k]) => set("s_" + k, d.scores[k]));
    set("summary", d.summary); set("actions", d.actions);
  }
  $("adjust").addEventListener("submit", e => {
    e.preventDefault();
    const cl = current; if (!cl) return;
    const f = $("adjust").elements, v = n => f[n].value.trim(), n = x => (v(x) === "" ? null : Number(v(x)));
    const F = cl.facts, before = cl.report;
    Object.assign(F, { name: v("name") || F.name, address: v("address"), city: v("city"), websiteHost: v("websiteHost"), rating: n("rating"), reviewCount: n("reviewCount"), currency: v("currency") || "CAD", target: n("target"), baseline: n("baseline"), distributionSource: v("distributionSource"), distributionApprox: f.distributionApprox.checked });
    if (v("review")) {
      if (!C.validReview(v("review"))) { alert("That is not a Google review link. Use https://search.google.com/local/writereview?placeid=… or https://g.page/r/…/review"); return; }
      F.review = v("review");
    }
    const dist = [5, 4, 3, 2, 1].map(s => n("d" + s) || 0);
    F.distribution = dist.some(Boolean) ? dist : null;
    F.distributionScope = "sample";
    F.competitors = v("competitors").split(/\n/).map(l => l.split("|").map(s => s.trim())).filter(p => p[0] && p[1] && !isNaN(+p[1])).map(p => ({ name: p[0], rating: +p[1], count: +(p[2] || 0) }));
    if (F.address !== before?.address || F.city !== before?.city ||
      JSON.stringify(F.competitors) !== JSON.stringify((before?.competitors || []).map(({ name, rating, count }) => ({ name, rating, count })))) {
      delete F.peerResearch;
    }
    F.scoreOverrides = {}; C.SCORE_KEYS.forEach(([k]) => { const x = v("s_" + k); F.scoreOverrides[k] = x === "" ? null : +x; });
    F.summaryOverride = before && v("summary") !== before.summary ? v("summary") : F.summaryOverride;
    F.actionsOverride = before && v("actions") !== before.actions ? v("actions") : F.actionsOverride;
    rebuild(cl); cl.label = F.name; if (cl.state === "error") { cl.state = "ready"; cl.note = ""; }
    open(cl);
  });
  $("refresh").addEventListener("click", () => {
    if (!current || running) return;
    const cl = current; cl.approved = false;
    if (cl.facts && cl.facts.placeId) cl.input = Object.assign({}, cl.input, { placeId: cl.facts.placeId });
    gather(cl);
  });
  function exportable(cl) {
    if (!cl?.report || C.validateReport(cl.report).status === "RED") return false;
    return !!C.fitOnePage($("report").contentDocument);
  }
  $("print").addEventListener("click", () => {
    if (exportable(current)) $("report").contentWindow.print();
    else alert("Review the report evidence and layout before exporting.");
  });
  $("dlreport").addEventListener("click", () => { if (exportable(current)) save(new Blob([C.reportDocument(current.report)], { type: "text/html" }), C.reportFileName(current.report.name, current.report.date) + ".html"); });
  $("approve").addEventListener("click", () => {
    const cl = current; if (!exportable(cl)) { alert("Review the report evidence and layout before approving."); return; }
    if (!C.validReview(cl.facts.review)) { alert("Add the client's Google review link (Adjust data → Google review link) before approving."); return; }
    cl.approved = true;
    cl.brand = cl.brand || { slug: C.slugify(cl.facts.name), accent: C.DEFAULT_ACCENT, logo: null };
    open(cl); tab("assets");
  });

  /* ---------- sign + customer page ---------- */
  const slugOf = cl => (cl.brand && cl.brand.slug) || C.slugify(cl.facts ? cl.facts.name : cl.label);
  const measureCtx = document.createElement("canvas").getContext("2d");
  const measure = (t, font) => { measureCtx.font = font; return measureCtx.measureText(t).width; };
  function clientSpec(cl) {
    const url = C.landingUrl($("base").value.trim() || C.DEFAULT_BASE, cl.brand.slug);
    return { name: cl.facts.name, review: cl.facts.review, accent: C.DEFAULT_ACCENT, logoDataUri: cl.brand.logo, landingUrl: url, slug: cl.brand.slug, flagSvg: flagOf(cl) };
  }
  // Country flag for the sign: Google's country code first, then the address. Fetched once per country.
  const flags = {};
  function flagOf(cl) {
    const cc = String((cl.facts && cl.facts.country) || C.countryCode((cl.facts && cl.facts.address) || "") || "").toLowerCase();
    if (!/^[a-z]{2}$/.test(cc)) return "";
    if (typeof flags[cc] === "string") return flags[cc];
    if (!flags[cc]) flags[cc] = fetch("../vendor/flags/" + cc + ".svg").then(r => (r.ok ? r.text() : "")).catch(() => "")
      .then(t => { flags[cc] = t; if (t && current === cl) renderAssets(); return t; });
    return "";
  }
  function renderAssets() {
    const cl = current; if (!cl || !cl.approved) return;
    $("slug").value = cl.brand.slug;
    try {
      const spec = clientSpec(cl);
      $("lurl").textContent = "QR opens: " + spec.landingUrl;
      $("poster").innerHTML = C.posterSVG(spec, { measure });
      $("landing").srcdoc = C.landingHTML(spec);
      $("openreview").href = spec.review;
    } catch (e) { $("lurl").textContent = e.message; }
  }
  $("slug").addEventListener("change", () => {
    const s = C.slugify($("slug").value);
    if (current && current.brand) { current.brand.slug = s; renderAssets(); }
  });
  $("base").addEventListener("change", () => renderAssets());
  $("logo").addEventListener("change", () => {
    const file = $("logo").files[0]; if (!file || !current) return;
    if (file.size > 400 * 1024 || !/^image\/(png|jpeg|webp|svg\+xml)$/.test(file.type)) { alert("Use a PNG, JPG, WEBP or SVG up to 400 KB."); return; }
    const r = new FileReader();
    r.onload = () => { current.brand.logo = r.result; renderAssets(); };
    r.readAsDataURL(file);
  });

  function save(blob, name) {
    const a = document.createElement("a"), u = URL.createObjectURL(blob);
    a.href = u; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 3000);
  }
  function svgToPng(svg, w, h) {
    return new Promise((resolve, reject) => {
      const img = new Image(), u = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
      img.onload = () => {
        const c = document.createElement("canvas"); c.width = w; c.height = h;
        const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, w, h); x.drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(u); c.toBlob(b => (b ? resolve(b) : reject(Error("PNG export failed"))), "image/png");
      };
      img.onerror = () => { URL.revokeObjectURL(u); reject(Error("Could not draw the sign")); };
      img.src = u;
    });
  }
  async function pack(cl) {
    if (C.validateReport(cl.report).status === "RED") throw Error("Review the report evidence before packaging.");
    const frame = document.createElement("iframe");
    frame.style.cssText = "position:fixed;left:-10000px;width:860px;height:1150px";
    const html = C.reportDocument(cl.report);
    try {
      await new Promise(resolve => {
        frame.addEventListener("load", resolve, { once: true });
        frame.srcdoc = html;
        document.body.append(frame);
      });
      await frame.contentDocument.fonts.ready;
      if (!C.fitOnePage(frame.contentDocument)) throw Error("Review the report layout before packaging.");
    } finally {
      frame.remove();
    }
    const spec = clientSpec(cl), poster = C.posterSVG(spec, { measure }), qr = C.qrSVG(spec.landingUrl);
    return {
      spec, files: {
        [C.reportFileName(cl.report.name, cl.report.date) + ".html"]: html,
        "page/index.html": C.landingHTML(spec),
        "sign.svg": poster, "sign.png": await svgToPng(poster, 2048, 3072),
        "qr.svg": qr, "qr.png": await svgToPng(qr, 1200, 1200),
        "client.json": JSON.stringify({ name: spec.name, slug: spec.slug, review: spec.review, landingUrl: spec.landingUrl, accent: spec.accent, approved: today(), facts: cl.facts }, null, 2)
      }
    };
  }
  const act = async (fn) => { try { await fn(); } catch (e) { alert(e.message); } };
  $("dlpng").addEventListener("click", () => act(async () => { const s = clientSpec(current); save(await svgToPng(C.posterSVG(s, { measure }), 2048, 3072), s.slug + "-qr-sign.png"); }));
  $("dlsvg").addEventListener("click", () => act(async () => { const s = clientSpec(current); save(new Blob([C.posterSVG(s, { measure })], { type: "image/svg+xml" }), s.slug + "-qr-sign.svg"); }));
  $("dlqr").addEventListener("click", () => act(async () => { const s = clientSpec(current); save(await svgToPng(C.qrSVG(s.landingUrl), 1200, 1200), s.slug + "-qr.png"); }));
  $("dlpage").addEventListener("click", () => act(async () => { const s = clientSpec(current); save(new Blob([C.landingHTML(s)], { type: "text/html" }), "index.html"); }));
  $("dlzip").addEventListener("click", () => act(async () => {
    const { spec, files } = await pack(current), zip = new JSZip();
    for (const [n, v] of Object.entries(files)) zip.file(spec.slug + "/" + n, v);
    save(await zip.generateAsync({ type: "blob" }), spec.slug + "-dnaweb.zip");
  }));
  $("zipall").addEventListener("click", () => act(async () => {
    const zip = new JSZip();
    for (const cl of clients.filter(c => c.approved)) { const { spec, files } = await pack(cl); for (const [n, v] of Object.entries(files)) zip.file(spec.slug + "/" + n, v); }
    save(await zip.generateAsync({ type: "blob" }), "dnaweb-clients-" + today() + ".zip");
  }));
  $("import").addEventListener("change", () => {
    const f = $("import").files[0]; if (!f) return;
    f.text().then(t => {
      const j = JSON.parse(t); if (!j.facts) throw Error("Not a DNA WEB client.json");
      const cl = { input: { label: j.name, placeId: j.facts.placeId }, label: j.name, state: "ready", facts: j.facts, approved: true, brand: { slug: j.slug, accent: j.accent || C.DEFAULT_ACCENT, logo: null } };
      rebuild(cl); clients.push(cl); open(cl);
    }).catch(e => alert(e.message)).finally(() => { $("import").value = ""; });
  });

  /* ---------- publish customer page to GitHub Pages ---------- */
  const b64 = s => { const bytes = new TextEncoder().encode(s); let bin = ""; for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(bin); };
  async function put(repo, branch, token, p, content, msg) {
    const api = "https://api.github.com/repos/" + repo + "/contents/" + p, h = { Authorization: "Bearer " + token, Accept: "application/vnd.github+json" };
    let sha;
    const g = await fetch(api + "?ref=" + encodeURIComponent(branch), { headers: h });
    if (g.ok) sha = (await g.json()).sha;
    const r = await fetch(api, { method: "PUT", headers: h, body: JSON.stringify({ message: msg, content: b64(content), branch, sha }) });
    if (!r.ok) throw Error("GitHub refused " + p + " (" + r.status + "). Check the token's repository access.");
  }
  $("publish").addEventListener("click", () => act(async () => {
    const token = $("ghtoken").value.trim(), repo = $("ghrepo").value.trim(), branch = $("ghbranch").value.trim() || "main";
    if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo)) throw Error("Add a GitHub token and repository in Settings → Publish to GitHub.");
    const s = clientSpec(current), dir = "docs/r/" + s.slug + "/", msg = "Publish review page for " + s.name;
    $("publish").disabled = true; $("publish").textContent = "Publishing…";
    try {
      await put(repo, branch, token, dir + "index.html", C.landingHTML(s), msg);
      await put(repo, branch, token, dir + "poster.svg", C.posterSVG(s, { measure }), msg);
      await put(repo, branch, token, dir + "client.json", JSON.stringify({ name: s.name, slug: s.slug, review: s.review, landingUrl: s.landingUrl, accent: s.accent }, null, 2) + "\n", msg);
      $("lurl").textContent = "Published. Live in about a minute at " + s.landingUrl;
    } finally { $("publish").disabled = false; $("publish").textContent = "Publish to GitHub"; }
  }));
})();
