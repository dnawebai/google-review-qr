/* DNA WEB Client Reviews QR: free audit -> blurred report -> QR sign with automatic test -> login -> Stripe -> full report. */
"use strict";
(() => {
  const C = ClientReviews; // global from core.js (top-level const)
  const SB = "https://ehiznzqtibypasieujyi.supabase.co";
  const KEY = "sb_publishable__0OSsHNOWRf5SP-o40Naiw_CDSshuti";
  const FN = SB + "/functions/v1/crq";
  const $ = id => document.getElementById(id);
  const esc = C.esc;
  const money = n => "$" + Math.round(n).toLocaleString("en-US");
  const k = n => n >= 1e6 ? "$" + (n / 1e6).toFixed(2).replace(/0+$/, "").replace(/\.$/, "") + "M" : "$" + Math.round(n / 1000) + "k";
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const store = {
    get: (k2, d) => { try { return JSON.parse(localStorage.getItem(k2)) ?? d; } catch { return d; } },
    set: (k2, v) => { try { v == null ? localStorage.removeItem(k2) : localStorage.setItem(k2, JSON.stringify(v)); } catch { /* private mode */ } },
  };

  function toast(msg, ms = 3800) {
    const t = $("toast"); t.textContent = msg; t.hidden = false;
    clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), ms);
  }
  function show(view) {
    for (const v of ["start", "scan", "result", "mine"]) $(v).hidden = v !== view;
    $("how").hidden = $("pricing").hidden = view === "scan";
    if (view !== "scan") scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------- auth (Supabase GoTrue REST) ---------- */
  let session = store.get("crq.session", null);
  async function gotrue(path, body) {
    const r = await fetch(SB + "/auth/v1/" + path, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.error_description || j.message || "Sign-in failed.");
    return j;
  }
  function keep(j) {
    if (!j.access_token) throw new Error("Check your email to confirm the account, then sign in.");
    session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user?.email };
    store.set("crq.session", session); paintNav();
  }
  async function token() {
    if (!session) return null;
    if (Date.now() > session.expires_at - 60000) {
      try { keep(await gotrue("token?grant_type=refresh_token", { refresh_token: session.refresh_token })); }
      catch { session = null; store.set("crq.session", null); paintNav(); return null; }
    }
    return session.access_token;
  }
  function signOut() { session = null; store.set("crq.session", null); paintNav(); toast("Signed out."); }
  function paintNav() {
    $("navAuth").textContent = session ? "Sign out" : "Sign in";
    $("navMine").hidden = !session;
  }
  let authMode = "up", authResolve = null;
  function setAuthMode(m) {
    authMode = m;
    $("authTitle").textContent = m === "up" ? "Create your account" : "Sign in";
    $("authGo").textContent = m === "up" ? "Create account" : "Sign in";
    $("authSwap").textContent = m === "up" ? "Sign in" : "Create an account";
    $("authSwap").parentElement.firstChild.textContent = m === "up" ? "Already have an account? " : "New here? ";
    $("authPass").autocomplete = m === "up" ? "new-password" : "current-password";
  }
  function needLogin(why) {
    if (session) return Promise.resolve(true);
    $("authSub").textContent = why || "Save your reports and access them from any device.";
    $("authErr").hidden = true; setAuthMode(store.get("crq.hasAccount", false) ? "in" : "up");
    $("auth").showModal();
    return new Promise(res => (authResolve = res));
  }
  $("authSwap").onclick = () => setAuthMode(authMode === "up" ? "in" : "up");
  $("authForm").addEventListener("submit", async e => {
    if (e.submitter && e.submitter.value === "cancel") { authResolve && authResolve(false); authResolve = null; return; }
    e.preventDefault();
    const email = $("authEmail").value.trim(), password = $("authPass").value;
    $("authGo").disabled = true; $("authErr").hidden = true;
    try {
      if (authMode === "up") {
        try { keep(await gotrue("signup", { email, password })); }
        catch (x) { if (/already|registered|exists/i.test(x.message)) keep(await gotrue("token?grant_type=password", { email, password })); else throw x; }
      } else keep(await gotrue("token?grant_type=password", { email, password }));
      store.set("crq.hasAccount", true);
      $("auth").close(); toast("Signed in as " + session.email);
      authResolve && authResolve(true); authResolve = null;
      if (current) { await api("claim", { id: current.id }).catch(() => {}); }
    } catch (x) { $("authErr").textContent = x.message; $("authErr").hidden = false; }
    finally { $("authGo").disabled = false; }
  });
  $("navAuth").onclick = () => (session ? signOut() : needLogin().then(ok => ok && openMine()));
  $("navMine").onclick = () => openMine();

  /* ---------- API ---------- */
  async function api(action, payload) {
    const t = await token();
    const r = await fetch(FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY, ...(t ? { Authorization: "Bearer " + t } : {}) },
      body: JSON.stringify({ action, ...payload }),
    });
    const j = await r.json().catch(() => ({ error: "The server did not answer. Please try again." }));
    if (!r.ok) { const e = new Error(j.error || "Request failed."); e.status = r.status; throw e; }
    return j;
  }

  /* ---------- 1. start ---------- */
  const EXAMPLE = "https://www.google.com/maps/place/Casa+Cipriani+New+York/@40.7010955,-74.0118779,17z/data=!3m1!4b1!4m6!3m5!1s0x89c25a14a047d5d1:0x1723e16babcfba81!8m2!3d40.7010955!4d-74.0118779";
  $("tryExample").onclick = () => { $("q").value = EXAMPLE; $("go").requestSubmit(); };
  $("go").addEventListener("submit", e => { e.preventDefault(); analyze($("q").value); });
  $("newAudit").onclick = () => { history.pushState(null, "", "/"); show("start"); $("q").focus(); };

  /* ---------- 2. scanning animation ---------- */
  const STEPS = [
    "Reading your Google Maps link", "Finding the business on Google", "Checking rating and review volume",
    "Benchmarking competitors within 5 km", "Running 10 website SEO checks", "Testing mobile speed (Google PageSpeed)",
    "Estimating your revenue opportunity", "Building your QR sign and 5-star page",
  ];
  function countUp(el, to, dec = 0) {
    const t0 = performance.now(), dur = 900;
    const f = now => { const p = Math.min(1, (now - t0) / dur), v = to * (1 - Math.pow(1 - p, 3)); el.textContent = dec ? v.toFixed(dec) : Math.round(v).toLocaleString("en-US"); if (p < 1) requestAnimationFrame(f); };
    requestAnimationFrame(f);
  }
  async function analyze(q) {
    q = String(q || "").trim();
    $("goErr").hidden = true;
    if (q.length < 3) { $("goErr").textContent = "Paste the Google Maps link of your business, or type its name and city."; $("goErr").hidden = false; return; }
    show("scan");
    const guess = (q.match(/\/maps\/place\/([^/]+)/) || [])[1];
    $("scanName").textContent = guess ? decodeURIComponent(guess.replace(/\+/g, " ")) : /^https?:/i.test(q) ? "your business" : q;
    for (const id of ["lvRating", "lvReviews", "lvComp", "lvSeo"]) $(id).textContent = "–";
    $("steps").innerHTML = STEPS.map(s => `<li>${esc(s)}</li>`).join("");
    const lis = [...$("steps").children];
    let done = false, result = null, error = null;
    const req = api("analyze", { query: q }).then(r => (result = r), e => (error = e)).finally(() => (done = true));
    for (let i = 0; i < lis.length; i++) {
      lis[i].className = "on"; $("meterBar").style.transform = "scaleX(" + ((i + 0.5) / lis.length) + ")";
      if (i === 2) { while (!done) await sleep(150); }
      if (error) break;
      if (i === 2 && result?.data) {
        const f = result.data.f || {};
        $("scanName").textContent = result.name;
        if (f.rating != null) countUp($("lvRating"), f.rating, 1); else $("lvRating").textContent = "none";
        countUp($("lvReviews"), f.reviews || 0);
      }
      if (i === 3 && result?.data) countUp($("lvComp"), (result.data.c || []).length);
      if (i === 4 && result?.data) { const n = (result.data.w?.issues || []).length; $("lvSeo").textContent = result.data.w?.onpage == null ? "n/a" : (10 - Math.min(10, n)) + "/10"; }
      await sleep(i < 2 ? 650 : 750);
      lis[i].className = "done";
    }
    await req;
    if (error) { show("start"); $("goErr").textContent = error.message; $("goErr").hidden = false; return; }
    $("meterBar").style.transform = "scaleX(1)"; await sleep(300);
    open(result, true);
  }

  /* ---------- 3. result ---------- */
  let current = null, model = null, brand = { accent: C.DEFAULT_ACCENT, logo: null };
  function open(rep, fresh) {
    current = rep; store.set("crq.last", rep.id);
    history.replaceState(null, "", "/?r=" + rep.id);
    brand = { accent: rep.accent || C.DEFAULT_ACCENT, logo: rep.logo || null };
    $("accent").value = brand.accent; $("logoClear").hidden = !brand.logo;
    show("result");
    $("resName").textContent = rep.name;
    if (rep.status !== "ready" || !rep.data) return openQueued(rep);
    model = C.factsFromData(rep.name, rep.data, {});
    $("resAddr").textContent = [model.address, model.websiteHost].filter(Boolean).join(" · ");
    $("resEyebrow").textContent = "Business performance audit · " + C.fmtDate(model.date).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());
    paintPaid(); paintKpis(); paintGain(); paintReport(); paintOffers(); paintSetup();
    renderPoster().then(runTest);
    if (fresh && !rep.full) setTimeout(() => toast("Your free audit is ready. Scroll down to see your QR sign test."), 400);
  }
  function openQueued(rep) {
    $("resAddr").textContent = "";
    for (const id of ["kpis", "gain"]) $(id).innerHTML = "";
    $("paidBar").hidden = false; $("paidBar").className = "paidbar wait";
    $("paidBar").innerHTML = `<b>We are preparing this audit by hand.</b> We could not read this business automatically. ${esc(rep.error || "")} ${session ? "It will appear under My reports." : "Create a free account so we can send it to you."}`;
    $("gain").innerHTML = ""; $("reportFrame").srcdoc = ""; $("offers").innerHTML = "";
  }
  const isFull = () => !!current?.full;
  function paintPaid() {
    const pb = $("paidBar");
    if (current.paid && current.full) {
      pb.hidden = false; pb.className = "paidbar ok";
      pb.innerHTML = `<b>Unlocked.</b> Your full report and print-ready QR sign are below.${current.plan === "kit" ? " Your Google Business Profile setup is booked: see the steps further down." : ""}`;
    } else if (current.pending) {
      pb.hidden = false; pb.className = "paidbar wait";
      pb.innerHTML = `<b>Payment received, thank you.</b> Your report unlocks as soon as Stripe confirms the payment. This page refreshes by itself; you will also find it under My reports.`;
    } else pb.hidden = true;
    $("resActions").innerHTML = current.full ? `<button class="btn" id="raPrint">Print report</button><button class="btn ghost" id="raSign">Download QR sign</button>`
      : `<button class="btn primary" data-buy="kit">Unlock report + QR kit</button>`;
    if (current.full) { $("raPrint").onclick = printReport; $("raSign").onclick = () => downloadPng(); }
    $("reportLock").hidden = isFull(); $("reportBtns").hidden = !isFull(); $("qrBtns").hidden = !isFull();
    $("posterWm").hidden = isFull();
    $("reportTag").textContent = isFull() ? "Full report" : "Preview"; $("reportTag").className = "tag" + (isFull() ? " ok" : "");
  }
  function paintKpis() {
    const m = model, b = m.benchmark;
    const tone = (v, g, mid) => v == null ? "" : v >= g ? "green" : v >= mid ? "amber" : "red";
    const rank = b.rank && b.total ? `${b.rank} / ${b.total}` : "–";
    const rTone = b.rank && b.total ? (b.rank <= Math.ceil(b.total / 3) ? "green" : b.rank <= Math.ceil(b.total * 2 / 3) ? "amber" : "red") : "";
    $("kpis").innerHTML = [
      ["Google rating", m.rating == null ? "–" : m.rating.toFixed(1) + " ★", `${(m.reviewCount || 0).toLocaleString("en-US")} reviews`, tone(m.rating, 4.7, 4.3)],
      ["Local rank", rank, b.peers ? `among ${b.peers} nearby competitors` : "no nearby peers found", rTone],
      ["SEO score", m.seoOverall == null ? "–" : m.seoOverall.toFixed(1) + " / 5", m.seoLabel, tone(m.seoOverall, 4.3, 3)],
      ["Mobile speed", m.scores.speed == null ? "n/t" : m.scores.speed + " / 5", m.scores.speed == null ? "not tested yet" : "Google PageSpeed", tone(m.scores.speed, 4, 3)],
    ].map(([a, v, s, t]) => `<div class="kpi"><small>${esc(a)}</small><b class="${t}">${esc(v)}</b><span>${esc(s)}</span></div>`).join("");
  }
  /* Income areas: what each weak spot is worth to the owner, and the matching service. */
  function areas() {
    const m = model, s = m.scores, rev = m.revenue, out = [];
    if (m.rating == null) out.push(["Reviews", "first 20 reviews", "Unlocks stars in search results"]);
    else if (rev.gap > 0) out.push(["Reviews & rating", "+" + k(rev.baseLow) + "–" + k(rev.baseHigh) + "/yr", `+${rev.gap.toFixed(1)}★ to ${rev.target.toFixed(1)}: ${rev.low}–${rev.high}% more sales (Luca, HBS)`]);
    else out.push(["Reviews & rating", "protect", "Keep volume steady so one bad review can't move the rating"]);
    if (s.onpage == null || s.onpage < 4) out.push(["Local SEO", "more Maps & search visits", s.onpage == null ? "Website could not be checked" : `${10 - (m.seoIssues || []).length}/10 on-page checks passed`]);
    if (s.local != null && s.local < 5) out.push(["Google Business Profile", "more calls & directions", "Profile is incomplete"]);
    if (s.speed == null || s.speed < 4) out.push(["Mobile speed", "fewer lost visitors", s.speed == null ? "Speed test pending" : `Speed score ${s.speed}/5`]);
    if (s.service != null && s.service < 4) out.push(["Website ordering", "online orders & bookings", "No online ordering or booking found"]);
    return out;
  }
  function paintGain() {
    const m = model, rev = m.revenue;
    const head = m.rating == null ? "First reviews" : rev.gap > 0 ? `+${k(rev.baseLow)} to +${k(rev.baseHigh)} / year` : "Protect your lead";
    const note = m.rating == null ? "No Google rating yet: the first genuine reviews make the listing eligible for stars in search."
      : rev.gap > 0 ? `If ${esc(m.name)} reached ${rev.target.toFixed(1)}★, research shows +${rev.low}–${rev.high}% sales. Shown on an illustrative ${k(rev.base)} annual revenue; your own figure scales it.`
      : `${m.rating.toFixed(1)}★ already meets the ${rev.target.toFixed(1)} target. The opportunity is review volume and visibility.`;
    $("gain").innerHTML = `<div><h2>Potential gain</h2><div class="big">${head}</div><p>${note}</p></div>
      <div class="areas">${areas().map(([a, v, s]) => `<div class="area"><b>${esc(a)}</b><em>${esc(v)}</em><small>${esc(s)}</small></div>`).join("")}</div>`;
  }
  const PREVIEW_CSS = `.dist,.grid2 table,.seo .vr+div,.src,.srow .r{filter:blur(5px);user-select:none}.lede{filter:none}`;
  function paintReport() {
    let html = C.reportDocument(model);
    if (!isFull()) html = html.replace("</style>", PREVIEW_CSS + "</style>");
    const f = $("reportFrame");
    f.onload = () => {
      try { const d = f.contentDocument, w = f.clientWidth; d.documentElement.style.zoom = String(Math.min(1, (w - 8) / 860)); d.documentElement.style.overflowX = "hidden"; } catch { /* sandboxed */ }
    };
    f.srcdoc = html;
  }
  function printReport() {
    const w = window.open("", "_blank");
    if (!w) return toast("Allow pop-ups to print the report.");
    w.document.open(); w.document.write(C.reportDocument(model)); w.document.close();
    w.document.title = C.reportFileName(model.name);
    setTimeout(() => { C.fitOnePage(w.document); w.focus(); w.print(); }, 400);
  }
  $("printReport").onclick = printReport;
  $("dlReport").onclick = () => save(new Blob([C.reportDocument(model)], { type: "text/html" }), C.reportFileName(model.name) + ".html");
  function save(blob, name) {
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  }
  function paintOffers() {
    const list = C.offers(model);
    if (!list.length) list.push(Object.assign({ key: "reviews" }, C.SERVICES.reviews));
    $("offers").innerHTML = list.map(o => `<div class="offer"><span class="score ${o.score == null ? "" : o.score >= 4 ? "green" : o.score >= 3 ? "amber" : "red"}">${o.score == null ? "Not measured" : "Score " + o.score + "/5"}</span>
      <h3>${esc(o.title)}</h3><p>${esc(o.why)}</p><div class="pr">US$${o.price}<small>${esc(o.unit)}</small></div>
      <button class="btn ghost sm" data-lead="${esc(o.key)}">Request</button></div>`).join("");
  }
  function paintSetup() {
    const p = $("setupPanel");
    if (!(current.full && current.plan === "kit")) { p.hidden = true; return; }
    const st = { requested: "Booked: we will contact you within 1 business day", in_progress: "In progress", done: "Done ✓", not_started: "Not started" }[current.setup_status] || current.setup_status;
    p.hidden = false; p.className = "panel setup";
    p.innerHTML = `<div class="panel-h"><h2>Google Business Profile setup (done by our team)</h2><span class="tag ${current.setup_status === "done" ? "ok" : ""}">${esc(st)}</span></div>
      <p>Everything else is automatic. This one step needs a person, because Google only lets the owner grant access. Here is what happens:</p>
      <ol><li><b>We email you</b> (${esc(current.email || "your account email")}) with the manager address to add.</li>
      <li><b>You add us as Manager</b>: Google Business Profile → <i>⋮ Business Profile settings</i> → <i>Managers</i> → <i>Add</i>. It takes one minute and you can remove us any time.</li>
      <li><b>We configure your profile within 48 hours</b>: primary and secondary categories, hours, attributes, 10+ photos, products or services, a welcome post and your review link.</li>
      <li><b>You put up the QR sign</b> at the counter, on receipts and on tables. Print the PNG at 4×6 in or larger.</li></ol>`;
  }

  /* ---------- QR sign + automatic test ---------- */
  const landingUrl = () => location.origin + "/r/" + current.slug;
  let posterSvg = "";
  const flagCache = {};
  function flagFor(address) {
    const cc = C.countryCode(address);
    if (!cc) return Promise.resolve("");
    const k = cc.toLowerCase();
    return flagCache[k] || (flagCache[k] = fetch("/vendor/flags/" + k + ".svg").then(r => r.ok ? r.text() : "").catch(() => ""));
  }
  async function renderPoster() {
    const flagSvg = await flagFor(model.address);
    posterSvg = C.posterSVG({ name: model.name, accent: brand.accent, landingUrl: landingUrl(), logoDataUri: brand.logo, flagSvg }, { qrcode: window.qrcode });
    $("posterImg").src = URL.createObjectURL(new Blob([posterSvg], { type: "image/svg+xml" }));
  }
  function svgToCanvas(svg, scale) {
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => { const c = document.createElement("canvas"); c.width = 1024 * scale; c.height = 1536 * scale; const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height); res(c); };
      img.onerror = () => rej(new Error("Could not draw the sign."));
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    });
  }
  let testRun = 0;
  async function runTest() {
    const run = ++testRun, url = landingUrl(), list = $("testList");
    const steps = [["scan", "QR code scans"], ["url", "Opens " + url.replace(/^https?:\/\//, "")], ["page", "Review page is online"], ["stars", "5 stars pre-selected"], ["google", "“Post on Google” opens this business's review form"]];
    list.innerHTML = steps.map(([id, t]) => `<li id="t-${id}">${esc(t)}</li>`).join("");
    const mark = (id, ok, extra) => { const li = $("t-" + id); if (!li) return; li.className = ok ? "ok" : "bad"; if (extra) li.textContent += " · " + extra; };
    let allOk = true;
    try {
      const c = await svgToCanvas(posterSvg, 1);
      const img = c.getContext("2d").getImageData(250, 450, 526, 526);
      const code = window.jsQR(img.data, img.width, img.height);
      if (run !== testRun) return;
      mark("scan", !!code); mark("url", code && code.data === url);
      allOk = !!code && code.data === url;
      const r = await fetch(url, { cache: "no-store" });
      const html = await r.text();
      if (run !== testRun) return;
      mark("page", r.ok);
      mark("stars", /value="5" aria-label="5 stars" checked/.test(html));
      const placeOk = html.includes("writereview?placeid=" + encodeURIComponent(model.placeId || "")) || html.includes("writereview?placeid=" + (model.placeId || ""));
      mark("google", placeOk);
      allOk = allOk && r.ok && placeOk;
      $("phoneFrame").src = url + "?t=" + Date.now();
    } catch (e) { allOk = false; for (const [id] of steps) { const li = $("t-" + id); if (li && !li.className) li.className = "bad"; } }
    $("qrTag").textContent = allOk ? "Auto-tested ✓" : "Test failed"; $("qrTag").className = "tag " + (allOk ? "ok" : "bad");
  }
  let brandTimer = null;
  function saveBrand(patch) {
    Object.assign(brand, patch);
    renderPoster();
    clearTimeout(brandTimer);
    brandTimer = setTimeout(async () => {
      try { const r = await api("brand", { id: current.id, ...patch }); current = Object.assign(current, { accent: r.accent, logo: r.logo }); runTest(); }
      catch (e) { toast(e.status === 403 ? "Sign in to the account that owns this report to change its sign." : e.message); }
    }, 500);
  }
  $("accent").addEventListener("input", e => saveBrand({ accent: e.target.value }));
  $("logo").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return toast("Please choose a PNG, JPG or WebP image.");
    const bmp = await createImageBitmap(f).catch(() => null); if (!bmp) return toast("That image could not be read.");
    const s = Math.min(1, 640 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas"); c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s);
    c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
    let uri = c.toDataURL("image/png"); if (uri.length > 540000) uri = c.toDataURL("image/webp", 0.85);
    if (uri.length > 540000) return toast("That logo is too large. Try a smaller image.");
    $("logoClear").hidden = false; saveBrand({ logo: uri });
  });
  $("logoClear").onclick = () => { $("logo").value = ""; $("logoClear").hidden = true; saveBrand({ logo: null }); };
  async function downloadPng() {
    const c = await svgToCanvas(posterSvg, 2);
    c.toBlob(b => save(b, model.name + " - QR review sign.png"), "image/png");
  }
  $("dlPng").onclick = downloadPng;
  $("dlSvg").onclick = () => save(new Blob([posterSvg], { type: "image/svg+xml" }), model.name + " - QR review sign.svg");
  $("copyLink").onclick = () => navigator.clipboard.writeText(landingUrl()).then(() => toast("Link copied: " + landingUrl()));

  /* ---------- buying ---------- */
  document.addEventListener("click", async e => {
    const b = e.target.closest("[data-buy]"); if (b) { e.preventDefault(); buy(b.dataset.buy, b); return; }
    const l = e.target.closest("[data-lead]"); if (l) { e.preventDefault(); askLead(l.dataset.lead); }
  });
  async function buy(plan, btn) {
    if (!current || !model) { show("start"); $("q").focus(); return toast("Start with your free audit: paste your Google Maps link."); }
    if (current.full) return toast("This report is already unlocked.");
    const ok = await needLogin(plan === "kit" ? "Create your account to get the Review Booster Kit. Your audit is saved to it." : "Create your account to unlock the full report. Your audit is saved to it.");
    if (!ok) return;
    if (btn) btn.disabled = true;
    try {
      const r = await api("checkout", { id: current.id, plan });
      store.set("crq.last", current.id);
      location.href = r.url;
    } catch (x) { toast(x.message); }
    finally { if (btn) btn.disabled = false; }
  }
  let leadKey = null;
  function askLead(key) {
    leadKey = key; const s = C.SERVICES[key] || { title: key };
    $("leadTitle").textContent = s.title; $("leadSub").textContent = (s.why || "") + (s.price ? " From US$" + s.price + (s.unit || "") + "." : "");
    $("leadEmail").value = session?.email || ""; $("leadNote").value = "";
    $("leadDlg").showModal();
  }
  $("leadForm").addEventListener("submit", async e => {
    if (e.submitter && e.submitter.value === "cancel") return;
    try { await api("lead", { id: current?.id, service: leadKey, email: $("leadEmail").value, note: $("leadNote").value }); toast("Request sent. We will reply within one business day."); }
    catch (x) { toast(x.message); }
  });

  /* ---------- 4. my reports ---------- */
  async function openMine() {
    if (!(await needLogin("Sign in to see your reports."))) return;
    show("mine"); history.replaceState(null, "", "/?mine=1");
    const all = $("adminAll").checked;
    $("mineList").innerHTML = `<p class="sub">Loading…</p>`;
    try {
      const r = await api("mine", { all });
      $("adminAllWrap").hidden = !r.admin;
      if (!r.reports.length) { $("mineList").innerHTML = `<p class="sub">No reports yet. Run your first free audit.</p>`; return; }
      $("mineList").innerHTML = r.reports.map(x => {
        const state = x.paid_at ? (x.plan === "kit" ? "Kit · paid" : "Report · paid") : x.stripe_session ? "Payment pending" : x.status === "ready" ? "Free audit" : "Being prepared";
        const admin = r.admin ? `${!x.paid_at ? `<button class="btn ghost sm" data-mark="${x.id}">Mark paid (kit)</button>` : ""}
          ${x.plan === "kit" ? `<select data-setup="${x.id}" aria-label="Setup status">${["requested", "in_progress", "done", "not_started"].map(s => `<option ${s === x.setup_status ? "selected" : ""}>${s}</option>`).join("")}</select>` : ""}` : "";
        return `<div class="item"><div><b>${esc(x.name)}</b><br><small>${esc(state)} · ${new Date(x.created_at).toLocaleDateString()}${r.admin && x.email ? " · " + esc(x.email) : ""}${x.plan === "kit" ? " · setup: " + esc(x.setup_status) : ""}</small></div>
          <div class="acts"><a class="btn sm" href="/?r=${x.id}">Open</a>${admin}</div></div>`;
      }).join("");
    } catch (x) { $("mineList").innerHTML = `<p class="err">${esc(x.message)}</p>`; }
  }
  $("adminAll").onchange = openMine;
  $("mineList").addEventListener("click", async e => {
    const m = e.target.closest("[data-mark]"); if (!m) return;
    if (!confirm("Mark this report as paid (Review Booster Kit)?")) return;
    try { await api("markpaid", { id: m.dataset.mark, plan: "kit" }); toast("Marked as paid."); openMine(); } catch (x) { toast(x.message); }
  });
  $("mineList").addEventListener("change", async e => {
    const s = e.target.closest("[data-setup]"); if (!s) return;
    try { await api("setup", { id: s.dataset.setup, setup_status: s.value }); toast("Setup status saved."); } catch (x) { toast(x.message); }
  });

  /* ---------- boot ---------- */
  async function load(id) {
    try { open(await api("report", { id })); return true; }
    catch (x) { toast(x.message); show("start"); return false; }
  }
  async function afterPayment(sessionId) {
    const id = store.get("crq.last", null);
    if (!id) { show("start"); return toast("Payment received. Sign in and open My reports to see your report."); }
    if (!session) { await needLogin("Sign in with the account you paid with to open your report."); }
    let r;
    try { r = await api("confirm", { id, session: sessionId }); } catch (x) { r = null; toast(x.message); }
    if (!r) return load(id);
    open(r);
    for (let i = 0; i < 40 && current && !current.full; i++) {
      await sleep(i < 10 ? 3000 : 8000);
      try { const n = await api("report", { id }); if (n.full) { open(n); toast("Your report is unlocked."); break; } } catch { /* keep waiting */ }
    }
  }
  paintNav(); setAuthMode("up");
  const P = new URLSearchParams(location.search);
  if (P.get("paid")) afterPayment(P.get("paid"));
  else if (P.get("r")) load(P.get("r"));
  else if (P.get("mine")) openMine();
  else if (P.get("q")) { $("q").value = P.get("q"); analyze(P.get("q")); }
  else show("start");
})();
