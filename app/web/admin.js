/* DNA WEB Client Reviews QR back office: orders, setups, service requests, every check, outreach totals.
   Staff only: the server checks the logged-in email against the admin_emails setting on every call. */
"use strict";
(() => {
  const SB = "https://ehiznzqtibypasieujyi.supabase.co";
  const KEY = "sb_publishable__0OSsHNOWRf5SP-o40Naiw_CDSshuti";
  const FN = SB + "/functions/v1/crq";
  const BASE = "/reviews/qr";
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const day = d => d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "";
  const usd = n => "US$" + Math.round(n).toLocaleString("en-US");
  const PRICE = { report: 49, kit: 197 };
  const PLAN = { report: "Full report", kit: "Review Kit" };
  const SETUP = { not_started: "Not started", requested: "Requested", in_progress: "In progress", done: "Done" };

  function toast(msg) { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3500); }

  /* session: the same one the public site keeps, so a staff member logged in there is logged in here */
  const store = {
    get: () => { try { return JSON.parse(localStorage.getItem("crq.session")); } catch { return null; } },
    set: v => { try { v ? localStorage.setItem("crq.session", JSON.stringify(v)) : localStorage.removeItem("crq.session"); } catch { /* private mode */ } },
  };
  let session = store.get();
  async function gotrue(path, body) {
    const r = await fetch(SB + "/auth/v1/" + path, { method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.msg || j.error_description || j.message || "Could not log in.");
    return j;
  }
  function keep(j) {
    session = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + (j.expires_in || 3600) * 1000, email: j.user?.email || session?.email };
    store.set(session);
  }
  async function token() {
    if (!session) return null;
    if (Date.now() > session.expires_at - 60e3) {
      try { keep(await gotrue("token?grant_type=refresh_token", { refresh_token: session.refresh_token })); }
      catch { session = null; store.set(null); return null; }
    }
    return session.access_token;
  }
  async function api(action, payload = {}) {
    const t = await token();
    const r = await fetch(FN, { method: "POST", headers: { "Content-Type": "application/json", apikey: KEY, ...(t ? { Authorization: "Bearer " + t } : {}) }, body: JSON.stringify({ action, ...payload }) });
    const j = await r.json().catch(() => ({ error: "The server did not answer." }));
    if (!r.ok) { const e = new Error(j.error || "Request failed."); e.status = r.status; throw e; }
    return j;
  }

  function gate(msg) {
    $("app").hidden = true; $("gate").hidden = false; $("logout").hidden = !session;
    if (msg) $("gateMsg").textContent = msg;
    if (session?.email) $("em").value = session.email;
  }
  $("login").addEventListener("submit", async e => {
    e.preventDefault(); $("err").textContent = "";
    const btn = e.submitter; btn.disabled = true;
    try { keep(await gotrue("token?grant_type=password", { email: $("em").value.trim(), password: $("pw").value })); $("pw").value = ""; await load(); }
    catch (x) { $("err").textContent = x.message; }
    finally { btn.disabled = false; }
  });
  $("logout").onclick = () => { session = null; store.set(null); gate("Logged out."); };

  /* data */
  let D = null, tab = "orders";
  async function load() {
    try { D = await api("admin"); }
    catch (x) {
      if (x.status === 401) return gate("Log in with a DNA WEB staff account.");
      if (x.status === 403) return gate("This account (" + (session?.email || "") + ") is not a staff account. Log in with a staff account.");
      return toast(x.message);
    }
    $("gate").hidden = true; $("app").hidden = false; $("logout").hidden = false;
    $("who").textContent = "Logged in as " + (session?.email || "") + " · updated " + new Date().toLocaleTimeString();
    paintKpi(); paint();
  }
  $("refresh").onclick = load;

  function paintKpi() {
    const t = D.totals;
    const cells = [
      ["Revenue (list price)", usd(t.revenue), `${t.ordersReport} reports · ${t.ordersKit} kits`],
      ["Free checks", t.checks, `${t.checks7} in the last 7 days`],
      ["Accounts", t.accounts, `${t.accounts7} in the last 7 days`],
      ["Started checkout, not paid", t.pendingCheckout, "Worth a follow-up"],
      ["Setups to do", t.setupsOpen, "Paid kits not done"],
      ["Service requests", t.leads, "From the offers"],
    ];
    $("kpi").innerHTML = cells.map(([a, b, c]) => `<div><small>${esc(a)}</small><b>${esc(b)}</b><span>${esc(c)}</span></div>`).join("");
    $("cOrders").textContent = D.orders.length;
    $("cSetups").textContent = t.setupsOpen;
    $("cLeads").textContent = D.leads.length;
    $("cReports").textContent = D.reports.length;
  }

  const match = (q, ...xs) => !q || xs.some(x => String(x ?? "").toLowerCase().includes(q));
  const openLink = r => `<a href="${BASE}/?r=${esc(r.id)}" target="_blank" rel="noopener">${esc(r.name || r.query || "Untitled")}</a>`;
  const pageLink = r => r.slug ? `<small><a href="${BASE}/r/${esc(r.slug)}" target="_blank" rel="noopener">review page</a></small>` : "";
  const setupSel = r => `<select data-setup="${esc(r.id)}" aria-label="Setup status for ${esc(r.name)}">${Object.entries(SETUP).map(([k, v]) => `<option value="${k}"${r.setup_status === k ? " selected" : ""}>${v}</option>`).join("")}</select>`;
  const pill = r => r.paid_at ? `<span class="pill paid">${esc(PLAN[r.plan] || "Paid")}</span>` : r.stripe_session ? `<span class="pill open">Checkout started</span>` : `<span class="pill">Free</span>`;

  function table(head, rows) {
    if (!rows.length) return `<p class="empty">Nothing here yet.</p>`;
    return `<table class="tbl"><thead><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table>`;
  }

  function paint() {
    for (const b of $("tabs").querySelectorAll("button")) b.setAttribute("aria-selected", String(b.dataset.tab === tab));
    const q = $("q").value.trim().toLowerCase();
    $("tools").hidden = tab === "outreach";
    let html = "", n = 0, total = 0;
    if (tab === "orders" || tab === "setups") {
      let rows = D.orders;
      if (tab === "setups") rows = rows.filter(r => r.plan === "kit" && r.setup_status !== "done");
      total = rows.length; rows = rows.filter(r => match(q, r.name, r.email, r.query)); n = rows.length;
      html = table(["Paid", "Business", "Customer", "Plan", "Amount", "Setup"], rows.map(r => `<tr>
        <td class="n">${day(r.paid_at)}</td><td>${openLink(r)}${pageLink(r)}</td>
        <td>${r.email ? `<a href="mailto:${esc(r.email)}">${esc(r.email)}</a>` : ""}</td>
        <td>${esc(PLAN[r.plan] || r.plan || "")}</td><td class="n">${usd(PRICE[r.plan] || 0)}</td>
        <td>${r.plan === "kit" ? setupSel(r) : "<small>No setup</small>"}</td></tr>`));
    } else if (tab === "leads") {
      let rows = D.leads; total = rows.length;
      rows = rows.filter(l => match(q, l.email, l.service, l.note, l.report_name)); n = rows.length;
      html = table(["Date", "Service", "Email", "Business", "Note"], rows.map(l => `<tr>
        <td class="n">${day(l.created_at)}</td><td>${esc(l.service)}</td>
        <td>${l.email ? `<a href="mailto:${esc(l.email)}?subject=${encodeURIComponent(l.service)}">${esc(l.email)}</a>` : "<small>No email</small>"}</td>
        <td>${l.report_id ? `<a href="${BASE}/?r=${esc(l.report_id)}" target="_blank" rel="noopener">${esc(l.report_name || "Open check")}</a>` : ""}</td>
        <td><small>${esc(l.note || "")}</small></td></tr>`));
    } else if (tab === "reports") {
      let rows = D.reports; total = rows.length;
      rows = rows.filter(r => match(q, r.name, r.email, r.query)); n = rows.length;
      html = table(["Date", "Business", "Account", "Status", ""], rows.map(r => `<tr>
        <td class="n">${day(r.created_at)}</td><td>${openLink(r)}${pageLink(r)}</td>
        <td>${r.email ? esc(r.email) : "<small>No account</small>"}</td><td>${pill(r)}</td>
        <td>${!r.paid_at ? `<button class="btn ghost sm" data-mark="${esc(r.id)}" title="Use only when the customer paid outside Stripe">Mark kit paid</button>` : ""}</td></tr>`));
    } else {
      const o = D.outreach, keys = ["draft", "approved", "sent", "failed", "no_email", "skipped", "unsubscribed"];
      html = `<div class="out">${keys.map(k => `<div><small>${esc(k.replace("_", " "))}</small><b>${o[k] || 0}</b></div>`).join("")}</div>
        <p class="sub">Every email is read and approved before it goes out, at most 50 a day. <a class="btn primary sm" href="${BASE}/outreach">Open outreach</a></p>`;
    }
    $("shown").textContent = tab === "outreach" ? "" : q ? `${n} of ${total}` : `${total} total`;
    $("view").innerHTML = html;
  }
  $("tabs").onclick = e => { const b = e.target.closest("button[data-tab]"); if (b) { tab = b.dataset.tab; paint(); } };
  $("q").oninput = paint;

  $("view").addEventListener("change", async e => {
    const s = e.target.closest("select[data-setup]"); if (!s) return;
    s.disabled = true;
    try {
      await api("setup", { id: s.dataset.setup, setup_status: s.value });
      const r = D.orders.find(x => x.id === s.dataset.setup); if (r) r.setup_status = s.value;
      D.totals.setupsOpen = D.orders.filter(x => x.plan === "kit" && x.setup_status !== "done").length;
      paintKpi(); toast("Setup status saved."); if (tab === "setups") paint();
    } catch (x) { toast(x.message); } finally { s.disabled = false; }
  });
  $("view").addEventListener("click", async e => {
    const b = e.target.closest("button[data-mark]"); if (!b) return;
    if (!confirm("Mark this check as a paid Review Kit? Use this only when the customer paid outside Stripe.")) return;
    b.disabled = true;
    try { await api("markpaid", { id: b.dataset.mark, plan: "kit" }); toast("Marked as paid."); await load(); }
    catch (x) { toast(x.message); b.disabled = false; }
  });

  if (session) load(); else gate();
})();
