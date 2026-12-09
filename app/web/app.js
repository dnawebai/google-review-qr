/* DNA WEB Client Reviews QR: free audit -> blurred report -> QR sign with automatic test -> login -> Stripe -> full report. */
"use strict";
(() => {
  const C = ClientReviews; // global from core.js (top-level const)
  const SB = "https://ehiznzqtibypasieujyi.supabase.co";
  const KEY = "sb_publishable__0OSsHNOWRf5SP-o40Naiw_CDSshuti";
  const FN = SB + "/functions/v1/crq";
  const BASE = "/reviews/qr"; // the app lives at dnaweb.ai/reviews/qr (and the same path on Vercel)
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
    $("how").hidden = $("made").hidden = $("pricing").hidden = $("faq").hidden = view === "scan";
    if (view !== "scan") scrollTo({ top: 0, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }

  /* ---------- accounts (Supabase GoTrue REST): email first, then log in, sign up, forgot, reset ---------- */
  let session = store.get("crq.session", null);
  async function gotrue(path, body, method = "POST", bearer = null) {
    const r = await fetch(SB + "/auth/v1/" + path, {
      method, headers: { apikey: KEY, "Content-Type": "application/json", ...(bearer ? { Authorization: "Bearer " + bearer } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(j.msg || j.error_description || j.message || "Something went wrong. Please try again."); e.status = r.status; e.code = j.error_code || j.code; throw e; }
    return j;
  }
  function keep(j) {
    if (!j.access_token) throw new Error("Check your email to confirm the account, then log in.");
    session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user?.email || session?.email };
    store.set("crq.session", session); store.set("crq.hasAccount", true); paintNav();
  }
  async function token() {
    if (!session) return null;
    if (Date.now() > session.expires_at - 60000) {
      try { keep(await gotrue("token?grant_type=refresh_token", { refresh_token: session.refresh_token })); }
      catch { session = null; store.set("crq.session", null); paintNav(); return null; }
    }
    return session.access_token;
  }
  async function logOut() {
    const t = session?.access_token;
    session = null; store.set("crq.session", null); paintNav(); closeMenu();
    if (t) gotrue("logout", null, "POST", t).catch(() => {});
    if (!$("mine").hidden) { history.pushState(null, "", BASE + "/"); show("start"); }
    toast("You are logged out.");
  }
  function paintNav() {
    $("navOut").hidden = !!session; $("navIn").hidden = !session;
    if (session) { $("navEmail").textContent = session.email || ""; $("navInitial").textContent = (session.email || "?").charAt(0).toUpperCase(); }
  }

  /* account menu */
  function closeMenu() { $("acctMenu").hidden = true; $("navAccount").setAttribute("aria-expanded", "false"); }
  $("navAccount").onclick = e => {
    e.stopPropagation();
    const open = $("acctMenu").hidden;
    $("acctMenu").hidden = !open; $("navAccount").setAttribute("aria-expanded", String(open));
    if (open) $("acctMenu").querySelector("button").focus();
  };
  document.addEventListener("click", e => { if (!$("acctMenu").hidden && !$("acctMenu").contains(e.target)) closeMenu(); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("acctMenu").hidden) { closeMenu(); $("navAccount").focus(); } });
  $("menuMine").onclick = () => { closeMenu(); openMine(); };
  $("menuLogout").onclick = () => logOut();
  $("menuReset").onclick = () => { closeMenu(); openAuth("change"); };
  $("navMine").onclick = () => openMine();
  $("navLogin").onclick = () => openAuth("email", { intent: "login" }).then(ok => ok && openMine());
  $("navSignup").onclick = () => openAuth("email", { intent: "signup" }).then(ok => ok && openMine());

  /* the dialog */
  const A = { state: "email", intent: "login", email: "", resetHash: null, resolve: null, why: "", resendAt: 0 };
  const COPY = {
    email: () => A.intent === "signup"
      ? ["Create your account", A.why || "Save your audits and reach them from any device.", "Continue"]
      : ["Log in", A.why || "Welcome back. Enter your email to continue.", "Continue"],
    login: () => ["Welcome back", A.note || "Enter your password to log in.", "Log in"],
    signup: () => ["Create your account", A.note || "Choose a password to finish creating your account.", "Create account"],
    forgot: () => ["Reset your password", "Enter the email you signed up with. We will send you a link to choose a new password.", "Send reset link"],
    sent: () => ["Check your email", "", "Back to log in"],
    reset: () => ["Choose a new password", "Pick a password you have not used here before.", "Save new password"],
    change: () => ["Change your password", "Choose a new password for " + (session?.email || "your account") + ".", "Save new password"],
  };
  function setState(st, note) {
    A.state = st; A.note = note || "";
    const [title, sub, go] = COPY[st]();
    const has = (id, on) => ($(id).hidden = !on);
    $("authTitle").textContent = title; $("authSub").textContent = sub; $("authSub").hidden = !sub; $("authGo").textContent = go;
    const pw = st === "login" || st === "signup" || st === "reset" || st === "change";
    has("authEmailWrap", st === "email" || st === "forgot");
    has("authWho", st === "login" || st === "signup");
    $("authWhoEmail").textContent = A.email;
    has("authPassWrap", pw); has("authPass2Wrap", st === "reset" || st === "change");
    has("authForgot", st === "login"); has("authHint", st !== "login" && pw);
    has("authLegal", st === "signup");
    $("authPassLabel").textContent = st === "login" ? "Password" : st === "signup" ? "Create a password" : "New password";
    $("authPass").autocomplete = st === "login" ? "current-password" : "new-password";
    $("authPass").required = pw; $("authPass2").required = st === "reset" || st === "change"; $("authEmail").required = st === "email" || st === "forgot";
    $("authPass").value = ""; $("authPass2").value = ""; eye(false);
    $("authErr").hidden = true; $("authOk").hidden = st !== "sent";
    if (st === "sent") $("authOk").textContent = "If an account exists for " + A.email + ", a reset link is on its way. It works once and expires in 1 hour. Check your spam folder if you do not see it within a minute.";
    const alt = {
      email: A.intent === "signup" ? ["Already have an account?", "Log in", () => { A.intent = "login"; setState("email"); }] : ["New to DNA WEB?", "Create an account", () => { A.intent = "signup"; setState("email"); }],
      login: ["Not you?", "Use another email", () => setState("email")],
      signup: ["Not you?", "Use another email", () => setState("email")],
      forgot: ["Remembered it?", "Back to log in", () => setState(A.email ? "login" : "email")],
      sent: ["Did not get it?", "Send it again", () => resend()],
      reset: null, change: null,
    }[st];
    $("authAlt").hidden = !alt;
    if (alt) { $("authAltText").textContent = alt[0]; $("authAltBtn").textContent = alt[1]; $("authAltBtn").onclick = alt[2]; }
    requestAnimationFrame(() => (pw ? $("authPass") : st === "sent" ? $("authGo") : $("authEmail")).focus());
  }
  function openAuth(st, o = {}) {
    if (A.resolve) A.resolve(false);
    A.intent = o.intent || A.intent; A.why = o.why || ""; A.resetHash = o.resetHash || null;
    A.email = $("authEmail").value = o.email || A.email || store.get("crq.lastEmail", "") || "";
    setState(st);
    if (!$("auth").open) $("auth").showModal();
    return new Promise(res => (A.resolve = res));
  }
  function needLogin(why) {
    if (session) return Promise.resolve(true);
    return openAuth("email", { intent: store.get("crq.hasAccount", false) ? "login" : "signup", why });
  }
  function finish(ok, msg) {
    $("auth").close();
    if (msg) toast(msg);
    const r = A.resolve; A.resolve = null; r && r(ok);
  }
  $("authClose").onclick = () => finish(false);
  $("auth").addEventListener("cancel", e => { e.preventDefault(); finish(false); });
  $("auth").addEventListener("click", e => { if (e.target === $("auth")) finish(false); });
  $("authChange").onclick = () => setState("email");
  $("authForgot").onclick = () => { $("authEmail").value = A.email; setState("forgot"); };
  function eye(on) { $("authPass").type = $("authPass2").type = on ? "text" : "password"; $("authEye").textContent = on ? "Hide" : "Show"; $("authEye").setAttribute("aria-pressed", String(on)); $("authEye").setAttribute("aria-label", on ? "Hide password" : "Show password"); }
  $("authEye").onclick = () => eye($("authPass").type === "password");
  function fail(msg) { $("authErr").textContent = msg; $("authErr").hidden = false; }
  async function resend() {
    const wait = Math.ceil((A.resendAt - Date.now()) / 1000);
    if (wait > 0) return fail("You can ask for another link in " + wait + " seconds.");
    try { await api("forgot", { email: A.email }); A.resendAt = Date.now() + 30000; toast("We sent another link."); } catch (x) { fail(x.message); }
  }
  async function signedIn(msg) {
    store.set("crq.lastEmail", session.email);
    if (current) await api("claim", { id: current.id }).catch(() => {});
    finish(true, msg);
  }
  $("authForm").addEventListener("submit", async e => {
    e.preventDefault();
    const go = $("authGo"), pass = $("authPass").value;
    $("authErr").hidden = true;
    if (A.state === "email" || A.state === "forgot") {
      const email = $("authEmail").value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return fail("Enter a valid email address, like name@company.com.");
      A.email = email;
    }
    if ((A.state === "signup" || A.state === "reset" || A.state === "change") && pass.length < 8) return fail("Use at least 8 characters.");
    if ((A.state === "reset" || A.state === "change") && pass !== $("authPass2").value) return fail("The two passwords do not match.");
    go.disabled = true; go.setAttribute("aria-busy", "true");
    try {
      switch (A.state) {
        case "email": {
          const { exists } = await api("email_status", { email: A.email });
          if (exists) setState("login", A.intent === "signup" ? "You already have an account with this email. Enter your password to log in." : "");
          else setState("signup", A.intent === "login" ? "There is no account with this email yet. Choose a password to create one." : "");
          break;
        }
        case "login":
          try { keep(await gotrue("token?grant_type=password", { email: A.email, password: pass })); }
          catch (x) { if (x.status === 400) throw new Error("That password is not right. Try again, or use “Forgot password?” to reset it."); throw x; }
          await signedIn("Welcome back, you are logged in.");
          break;
        case "signup":
          try { keep(await gotrue("signup", { email: A.email, password: pass })); }
          catch (x) {
            if (/already|registered|exists/i.test(x.message)) { setState("login", "You already have an account with this email. Enter your password to log in."); break; }
            if (/weak|password/i.test(x.message)) throw new Error("Choose a stronger password: at least 8 characters, not a common one.");
            throw x;
          }
          await signedIn("Your account is ready. You are logged in.");
          break;
        case "forgot":
          await api("forgot", { email: A.email }); A.resendAt = Date.now() + 30000;
          setState("sent");
          break;
        case "sent":
          setState(A.email ? "login" : "email");
          break;
        case "reset": {
          let j;
          try { j = await gotrue("verify", { type: "recovery", token_hash: A.resetHash }); }
          catch { A.resetHash = null; setState("forgot"); throw new Error("This reset link has expired or was already used. Enter your email to get a new one."); }
          keep(j);
          await gotrue("user", { password: pass }, "PUT", session.access_token);
          A.resetHash = null;
          await signedIn("Password updated. You are logged in.");
          break;
        }
        case "change": {
          const t = await token();
          if (!t) { setState("email"); throw new Error("Your session ended. Please log in again."); }
          try { await gotrue("user", { password: pass }, "PUT", t); }
          catch (x) { if (/different|same/i.test(x.message)) throw new Error("Choose a password different from your current one."); throw x; }
          finish(true, "Password updated.");
          break;
        }
      }
    } catch (x) { fail(x.status === 429 ? "Too many attempts. Please wait a minute and try again." : x.message); }
    finally { go.disabled = false; go.removeAttribute("aria-busy"); }
  });
  paintNav();
  // Reset link from the email: /#reset=<token hash>. The token is only spent when the new password is saved.
  function checkResetLink() {
    const h = (location.hash.match(/^#reset=([^&]+)/) || [])[1];
    if (!h) return;
    history.replaceState(null, "", location.pathname + location.search);
    setTimeout(() => openAuth("reset", { resetHash: decodeURIComponent(h) }), 0);
  }
  checkResetLink();
  addEventListener("hashchange", checkResetLink);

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
  $("newAudit").onclick = () => { history.pushState(null, "", BASE + "/"); show("start"); $("q").focus(); };

  /* ---------- 2. scanning animation ---------- */
  const STEPS = [
    "Reading your Google Maps link", "Finding the business on Google", "Checking rating and review volume",
    "Benchmarking competitors within 5 km", "Running 10 website SEO checks", "Testing mobile speed (Google PageSpeed)",
    "Estimating your revenue opportunity", "Building your QR sign and review page",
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
    history.replaceState(null, "", BASE + "/?r=" + rep.id);
    brand = { accent: C.DEFAULT_ACCENT, logo: rep.logo || null }; // sign colours are fixed
    show("result");
    $("resName").textContent = rep.name;
    if (rep.status !== "ready" || !rep.data) return openQueued(rep);
    model = C.factsFromData(rep.name, rep.data, {});
    $("resAddr").textContent = [model.address, model.websiteHost].filter(Boolean).join(" · ");
    $("resEyebrow").textContent = "Business performance audit · " + C.fmtDate(model.date).toLowerCase().replace(/(^|\s)\S/g, m => m.toUpperCase());
    paintPaid(); paintKpis(); paintGain(); paintReport(); paintOffers(); paintSetup();
    renderPoster().then(runTest); autoLogo(rep);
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
    if (!(current.full && current.paid)) { p.hidden = true; return; }
    const report = current;
    p.hidden = false; p.className = "panel setup";
    p.innerHTML = `<div class="panel-h"><h2>Connect your Google Business Profile</h2><span class="tag" id="gbpStatus">Checking…</span></div>
      <p>Connect the Google account that manages this location to verify your business, link your QR code to the correct Google review form and enable authorized review monitoring.</p>
      <p>Customers publish their own reviews directly on Google. You can revoke your business authorization at any time.</p>
      <button type="button" class="btn primary" id="gbpConnect" disabled>Connect Google Business Profile</button>
      <p id="gbpMessage" role="status" aria-live="polite">Checking your authorization…</p>`;
    const button = $("gbpConnect"), status = $("gbpStatus"), message = $("gbpMessage");
    button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await api("qr_connect_start", { id: report.id });
        if (current !== report) return;
        const url = new URL(result.redirect_url);
        if (url.protocol !== "https:" || url.username || url.password) throw Error("Invalid connection destination.");
        location.assign(url.href);
      } catch (e) {
        message.textContent = e.message || "Could not start Google authorization.";
        button.disabled = false;
      }
    };
    api("qr_authorization", { id: report.id }).then(result => {
      if (current !== report || !p.contains(button)) return;
      const authorized = result.authorized === true;
      status.textContent = authorized ? "Connected" : "Connection required";
      status.className = authorized ? "tag ok" : "tag";
      message.textContent = authorized ? "Your business connection is verified." : "Authorization is required before downloading your QR code.";
      button.hidden = authorized;
      button.disabled = authorized;
    }).catch(() => {
      if (current !== report || !p.contains(button)) return;
      status.textContent = "Unavailable";
      message.textContent = "Authorization could not be checked. Refresh this page to retry.";
    });
  }

  /* ---------- QR sign + automatic test ---------- */
  const landingUrl = () => location.origin + BASE + "/r/" + current.slug;
  let posterSvg = "";
  const flagCache = {};
  function flagFor(address) {
    const cc = C.countryCode(address);
    if (!cc) return Promise.resolve("");
    const k = cc.toLowerCase();
    return flagCache[k] || (flagCache[k] = fetch(BASE + "/vendor/flags/" + k + ".svg").then(r => r.ok ? r.text() : "").catch(() => ""));
  }
  async function renderPoster() {
    const [flagSvg, meta] = await Promise.all([flagFor(current?.data?.f?.address || model.address), brand.logo ? logoMeta(brand.logo).catch(() => null) : null]);
    posterSvg = C.posterSVG({ name: model.name, accent: brand.accent, landingUrl: landingUrl(), logoDataUri: brand.logo, logoAspect: meta?.aspect, logoLight: meta?.light, flagSvg }, { qrcode: window.qrcode });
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
  // Keep all guest controls visible even when an uploaded logo or a long business name wraps.
  const phonePreview = $("phoneFrame");
  let phoneSizeObserver;
  phonePreview.addEventListener("load", () => {
    phoneSizeObserver?.disconnect();
    const body = phonePreview.contentDocument?.body;
    if (!body) {
      phonePreview.style.removeProperty("height");
      return;
    }
    const fit = () => {
      const height = Math.ceil(body.getBoundingClientRect().height);
      if (height > 0 && phonePreview.style.height !== height + "px") phonePreview.style.height = height + "px";
    };
    fit();
    if ("ResizeObserver" in window) {
      phoneSizeObserver = new ResizeObserver(fit);
      phoneSizeObserver.observe(body);
    }
  });

  let testRun = 0;
  async function runTest() {
    const run = ++testRun, url = landingUrl(), list = $("testList");
    const steps = [["scan", "QR code scans"], ["url", "Opens " + url.replace(/^https?:\/\//, "")], ["page", "Review page is online"], ["stars", "Visitors choose their rating"], ["google", "Google opens the review form for this business"]];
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
      const guest = new DOMParser().parseFromString(html, "text/html");
      const options = [...guest.querySelectorAll('input[name="rating"]')];
      const honestChoice = options.map(option => option.value).sort().join("") === "12345" && options.every(option => !option.defaultChecked);
      mark("stars", honestChoice);
      allOk = allOk && honestChoice;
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
      try { const r = await api("brand", { id: current.id, ...patch }); current = Object.assign(current, { logo: r.logo }); runTest(); }
      catch (e) { toast(e.status === 403 ? "Log in to the account that owns this report to change its sign." : e.message); }
    }, 500);
  }
  /* ---------- logo: trim, measure and fit (colours are never changed) ---------- */
  function loadImage(src) {
    return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error("That image could not be read.")); i.src = src; });
  }
  const readAsDataURL = f => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error("That file could not be read.")); r.readAsDataURL(f); });
  // Returns a PNG (or WebP if large) data URI cropped to the logo itself, longest side at most 900 px.
  async function prepareLogo(src) {
    const img = await loadImage(src);
    let w = img.naturalWidth || 1200, h = img.naturalHeight || 600;
    const up = /^data:image\/svg/.test(src) ? 1400 / Math.max(w, h) : Math.min(1, 1400 / Math.max(w, h));
    w = Math.max(1, Math.round(w * up)); h = Math.max(1, Math.round(h * up));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data, px = (i, j) => (j * w + i) * 4;
    const corners = [px(0, 0), px(w - 1, 0), px(0, h - 1), px(w - 1, h - 1)].map(k => [d[k], d[k + 1], d[k + 2], d[k + 3]]);
    const transparentBg = corners.every(p => p[3] < 16);
    const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    const solidBg = !transparentBg && corners.every(p => p[3] > 240 && dist(p, corners[0]) < 30) ? corners[0] : null;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const k = px(i, j); if (d[k + 3] < 16) continue;
      if (solidBg && dist([d[k], d[k + 1], d[k + 2]], solidBg) < 40) continue;
      if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j;
    }
    if (x1 < 0) throw new Error("That image looks empty.");
    const pad = Math.round(Math.max(x1 - x0, y1 - y0) * .02);
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, s = Math.min(1, 900 / Math.max(cw, ch));
    const o = document.createElement("canvas"); o.width = Math.max(1, Math.round(cw * s)); o.height = Math.max(1, Math.round(ch * s));
    const ox = o.getContext("2d"); ox.imageSmoothingQuality = "high"; ox.drawImage(c, x0, y0, cw, ch, 0, 0, o.width, o.height);
    let uri = o.toDataURL("image/png"); if (uri.length > 540000) uri = o.toDataURL("image/webp", .9);
    if (uri.length > 540000) throw new Error("That logo is too detailed to fit. Try a simpler or smaller file.");
    return uri;
  }
  // Shape and lightness of a prepared logo: a white logo on a transparent background needs a dark plate on a white sign.
  const metaCache = new Map();
  async function logoMeta(uri) {
    if (metaCache.has(uri)) return metaCache.get(uri);
    const img = await loadImage(uri), w = Math.min(200, img.naturalWidth), h = Math.max(1, Math.round(w * img.naturalHeight / img.naturalWidth));
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
    const d = x.getImageData(0, 0, w, h).data; let lum = 0, n = 0, clear = 0;
    for (let k = 0; k < d.length; k += 4) { if (d[k + 3] < 128) { clear++; continue; } lum += (.2126 * d[k] + .7152 * d[k + 1] + .0722 * d[k + 2]) / 255; n++; }
    const m = { aspect: img.naturalWidth / img.naturalHeight, light: clear / (w * h) > .15 && n > 0 && lum / n > .86 };
    metaCache.set(uri, m); return m;
  }
  function paintLogoPanel(note) {
    const has = !!brand.logo;
    $("logoPrevImg").hidden = !has; $("logoPrevNone").hidden = has;
    if (has) $("logoPrevImg").src = brand.logo;
    $("logoPrev").classList.toggle("dark", !!(has && metaCache.get(brand.logo)?.light));
    $("logoClear").hidden = !has; $("logoPick").textContent = has ? "Replace logo" : "Upload logo";
    if (note) $("logoNote").textContent = note;
  }
  async function useLogo(src, note) {
    const uri = await prepareLogo(src);
    await logoMeta(uri);
    saveBrand({ logo: uri });
    paintLogoPanel(note);
  }
  $("logo").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    if (!/^image\/(png|jpeg|webp|svg\+xml)$/.test(f.type)) return toast("Please choose a PNG, JPG, WebP or SVG file.");
    if (f.size > 8e6) return toast("That file is over 8 MB. Please choose a smaller one.");
    try { await useLogo(await readAsDataURL(f), "Your logo is on the sign. We trimmed the empty edges and fitted it."); }
    catch (x) { toast(x.message); }
  });
  $("logoClear").onclick = () => { saveBrand({ logo: null }); paintLogoPanel("Logo removed. The sign shows your business name instead."); };
  // Look for the logo on the business's own website once per report.
  async function autoLogo(rep) {
    if (brand.logo || !model.website || store.get("crq.logoTried." + rep.id, false)) return paintLogoPanel();
    store.set("crq.logoTried." + rep.id, true);
    paintLogoPanel("Looking for your logo on " + (model.websiteHost || "your website") + "…");
    try {
      const r = await api("logo_find", { id: rep.id });
      if (current !== rep || brand.logo) return;
      if (!r.logo) return paintLogoPanel("We could not find a logo on your website. Upload yours: PNG, JPG, WebP or SVG.");
      await useLogo(r.logo, "We found your logo on " + r.from + ". Not the right one? Upload yours.");
    } catch { if (current === rep) paintLogoPanel("Upload your logo: PNG, JPG, WebP or SVG. We trim the empty edges and fit it to the sign."); }
  }
  async function requireQrAuthorization() {
    const report = current;
    if (!report?.id || !report.full || !report.paid) {
      toast("Complete payment before activating your QR code.");
      return false;
    }
    try {
      const result = await api("qr_authorization", { id: report.id });
      if (current !== report) return false;
      if (result.authorized !== true) {
        toast("Connect and verify your Google Business Profile before activating your QR code.");
        return false;
      }
      return true;
    } catch {
      toast("QR authorization could not be verified. Please try again.");
      return false;
    }
  }
  async function downloadPng() {
    if (!(await requireQrAuthorization())) return;
    const c = await svgToCanvas(posterSvg, 2);
    c.toBlob(b => save(b, model.name + " - QR review sign.png"), "image/png");
  }
  $("dlPng").onclick = downloadPng;
  $("dlSvg").onclick = async () => {
    if (!(await requireQrAuthorization())) return;
    save(new Blob([posterSvg], { type: "image/svg+xml" }), model.name + " - QR review sign.svg");
  };
  $("copyLink").onclick = async () => {
    if (!(await requireQrAuthorization())) return;
    navigator.clipboard.writeText(landingUrl()).then(() => toast("Link copied: " + landingUrl()));
  };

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
  function openContact() {
    leadKey = "Contact";
    $("leadTitle").textContent = "Contact us";
    $("leadSub").textContent = "Questions about an audit, a payment or your sign? Write to us and we reply within one business day.";
    $("leadEmail").value = session?.email || ""; $("leadNote").value = "";
    $("leadDlg").showModal();
  }
  document.addEventListener("click", e => { const a = e.target.closest("[data-contact]"); if (a) { e.preventDefault(); openContact(); } });
  $("leadForm").addEventListener("submit", async e => {
    if (e.submitter && e.submitter.value === "cancel") return;
    try { await api("lead", { id: current?.id, service: leadKey, email: $("leadEmail").value, note: $("leadNote").value }); toast(leadKey === "Contact" ? "Message sent. We will reply within one business day." : "Request sent. We will reply within one business day."); }
    catch (x) { toast(x.message); }
  });

  /* ---------- 4. my reports ---------- */
  async function openMine() {
    if (!(await needLogin("Log in to see your reports."))) return;
    show("mine"); history.replaceState(null, "", BASE + "/?mine=1");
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
          <div class="acts"><a class="btn sm" href="${BASE}/?r=${x.id}">Open</a>${admin}</div></div>`;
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
    if (!id) { show("start"); return toast("Payment received. Log in and open My reports to see your report."); }
    if (!session) { await needLogin("Log in with the account you paid with to open your report."); }
    let r;
    try { r = await api("confirm", { id, session: sessionId }); } catch (x) { r = null; toast(x.message); }
    if (!r) return load(id);
    open(r);
    for (let i = 0; i < 40 && current && !current.full; i++) {
      await sleep(i < 10 ? 3000 : 8000);
      try { const n = await api("report", { id }); if (n.full) { open(n); toast("Your report is unlocked."); break; } } catch { /* keep waiting */ }
    }
  }

  const P = new URLSearchParams(location.search);
  if (P.get("paid")) afterPayment(P.get("paid"));
  else if (P.get("r")) load(P.get("r"));
  else if (P.get("mine")) openMine();
  else if (P.get("contact")) { show("start"); openContact(); }
  else if (P.get("q")) { $("q").value = P.get("q"); analyze(P.get("q")); }
  else show("start");
})();


// "Made for local businesses" strip: a fresh order on every visit, two rows in opposite directions.
(function madeStrip() {
  const wrap = document.querySelector("#made [data-shuffle]");
  if (!wrap) return;
  const ic = (d) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>";
  const B = [
    ["Restaurants", '<path d="M7 3v8a2 2 0 0 0 4 0V3M9 11v10M17 3c-2 2-2 6 0 8v10"/>'],
    ["Cafés", '<path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9ZM17 11h1a3 3 0 0 1 0 6h-1M8 3v3M12 3v3"/>'],
    ["Hair salons", '<circle cx="6" cy="7" r="3"/><circle cx="6" cy="17" r="3"/><path d="M8.5 8.5 20 19M8.5 15.5 20 5"/>'],
    ["Dental clinics", '<path d="M7 3c-2.5 0-4 2-4 4.5 0 3 1.5 4 2 7S6 21 8 21s2-5 4-5 2 5 4 5 2.5-3.5 3-6.5 2-4 2-7C21 5 19.5 3 17 3c-2 0-3 1-5 1S9 3 7 3Z"/>'],
    ["Hotels", '<path d="M3 21V6l9-3 9 3v15M8 21v-4h8v4M8 9h.01M12 9h.01M16 9h.01M8 13h.01M12 13h.01M16 13h.01"/>'],
    ["Gyms", '<path d="M6 7v10M3 9v6M18 7v10M21 9v6M6 12h12"/>'],
    ["Bakeries", '<path d="M4 15c0-5 3.5-9 8-9s8 4 8 9v3H4v-3ZM9 7v5M15 7v5M12 6v6"/>'],
    ["Auto repair", '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4 2.5-2.5Z"/>'],
    ["Medical clinics", '<path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6V3Z"/>'],
    ["Spas", '<path d="M12 21c-5 0-8-3-8-7 3 0 6 1.5 8 4 2-2.5 5-4 8-4 0 4-3 7-8 7ZM12 18c-2-3-2-8 0-12 2 4 2 9 0 12Z"/>'],
    ["Real estate", '<path d="M3 11 12 4l9 7M5 10v10h14V10M10 20v-6h4v6"/>'],
    ["Pet care", '<circle cx="5" cy="10" r="2"/><circle cx="9" cy="5.5" r="2"/><circle cx="15" cy="5.5" r="2"/><circle cx="19" cy="10" r="2"/><path d="M12 12c-3 0-6 4-6 6.5S8 21 12 19c4 2 6 .5 6-.5 0-2.5-3-6.5-6-6.5Z"/>'],
    ["Boutiques", '<path d="M6 7h12l1 14H5L6 7ZM9 7a3 3 0 0 1 6 0"/>'],
    ["Law firms", '<path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0L5 7ZM19 7l-3 7a3 3 0 0 0 6 0l-3-7Z"/>'],
    ["Florists", '<circle cx="12" cy="8" r="3"/><path d="M12 5V3M15 8h2M12 11v10M7 8h2M12 16c-2-2-5-2-6 0M12 18c2-2 5-2 6 0"/>'],
    ["Barbershops", '<path d="M8 3h8v18H8zM8 7l8 3M8 12l8 3M8 17l8 3"/>'],
  ];
  // Fisher-Yates shuffle so the order changes on every visit
  for (let i = B.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [B[i], B[k]] = [B[k], B[i]]; }
  const chip = ([name, d]) => '<li class="biz"><i>' + ic(d) + "</i><span><b>" + name + "</b><small>★★★★★</small></span></li>";
  const half = Math.ceil(B.length / 2), a = B.slice(0, half), b = B.slice(half);
  const rows = wrap.querySelectorAll(".row");
  // each row is doubled so the loop is seamless; the copy is hidden from screen readers
  rows[0].innerHTML = a.map(chip).join("") + a.map(chip).join("").replace(/<li class="biz">/g, '<li class="biz" aria-hidden="true">');
  rows[1].innerHTML = b.map(chip).join("").repeat(2);
})();
