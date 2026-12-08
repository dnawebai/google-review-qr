// Private outreach screen: talks to the crq-outreach edge function with the outreach key.
(() => {
  const API = "https://ehiznzqtibypasieujyi.supabase.co/functions/v1/crq-outreach";
  const $ = (id) => document.getElementById(id);
  const TABS = [["draft", "To review"], ["approved", "Approved"], ["sent", "Sent"], ["no_email", "Call or visit"], ["skipped", "Skipped"], ["unsubscribed", "Unsubscribed"], ["failed", "Failed"]];
  let key = sessionStorage.getItem("crq.outreach") || "";
  let tab = "draft", last = null;

  const toast = (msg) => { const t = $("toast"); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => (t.hidden = true), 3200); };
  async function call(body) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json", "x-outreach-token": key }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (r.status === 403) { sessionStorage.removeItem("crq.outreach"); key = ""; show(false); throw new Error("Wrong key."); }
    if (!r.ok) throw new Error(d.error || "Error " + r.status);
    return d;
  }
  const el = (tag, props = {}, kids = []) => { const e = Object.assign(document.createElement(tag), props); for (const k of [].concat(kids)) e.append(k); return e; };

  function show(on) { $("login").hidden = on; $("app").hidden = !on; }

  async function load() {
    const d = await call({ action: "list", status: tab });
    last = d;
    $("warn").textContent = d.ready.ok ? "" : d.ready.why.join(" ") + " You can still review and approve; sending waits until this is fixed.";
    $("today").textContent = `Sent today: ${d.sent_today} of ${d.cap}`;
    $("sendBtn").disabled = !d.ready.ok || !d.counts.approved;
    $("sendBtn").textContent = d.counts.approved ? `Send ${Math.min(d.counts.approved, 10, Math.max(d.cap - d.sent_today, 0))} approved` : "Send approved";
    $("approveSel").hidden = tab !== "draft";
    const tabs = $("tabs"); tabs.replaceChildren();
    for (const [s, label] of TABS) {
      const b = el("button", { type: "button" }, [label + " ", el("b", { textContent: d.counts[s] ?? 0 })]);
      b.setAttribute("aria-pressed", String(s === tab));
      b.onclick = () => { tab = s; load().catch(e => toast(e.message)); };
      tabs.append(b);
    }
    const list = $("list"); list.replaceChildren();
    if (!d.rows.length) { list.append(el("p", { className: "empty", textContent: tab === "draft" ? "No drafts to review. Find new businesses above." : "Nothing here yet." })); return; }
    for (const r of d.rows) list.append(card(r));
  }

  function card(r) {
    const c = el("article", { className: "card" });
    const pick = el("input", { type: "checkbox", value: r.id, ariaLabel: "Select " + r.name });
    const who = el("div", { className: "lead" }, [
      el("b", { textContent: r.name }),
      el("span", { textContent: [r.email || r.phone || "", r.rating ? `${r.rating}★ · ${r.reviews} reviews` : "", r.address].filter(Boolean).join(" · ") }),
    ]);
    if (r.note) who.append(el("span", { textContent: " · " + r.note }));
    const head = el("header", {}, [...(r.status === "draft" ? [pick] : []), who, el("span", { className: "tag " + r.status, textContent: r.status.replace("_", " ") })]);
    c.append(head);
    if (r.subject) {
      c.append(el("div", { className: "subj", textContent: r.subject }), el("pre", { textContent: r.body }));
      const acts = el("div", { className: "acts" });
      const btn = (label, fn, cls = "") => { const b = el("button", { type: "button", textContent: label, className: cls }); b.onclick = () => fn().then(load).catch(e => toast(e.message)); return b; };
      if (r.status === "draft") acts.append(btn("Approve", () => call({ action: "approve", ids: [r.id] }), "go"));
      if (r.status === "approved") acts.append(btn("Back to review", () => call({ action: "unapprove", ids: [r.id] })));
      if (["draft", "approved"].includes(r.status)) {
        const e = el("button", { type: "button", textContent: "Edit" });
        e.onclick = () => editMode(c, r);
        acts.append(e, btn("Skip", () => call({ action: "skip", ids: [r.id] })),
          btn("Never contact", () => call({ action: "block", email: r.email, reason: "blocked by you" })));
      }
      if (r.report_id) acts.append(el("a", { href: "/reviews/qr/?r=" + r.report_id, target: "_blank", rel: "noopener", textContent: "Their free check" }));
      if (r.maps) acts.append(el("a", { href: r.maps, target: "_blank", rel: "noopener", textContent: "Google Maps" }));
      c.append(acts);
    } else if (r.maps) {
      c.append(el("div", { className: "acts" }, [el("a", { href: r.maps, target: "_blank", rel: "noopener", textContent: "Google Maps" })]));
    }
    return c;
  }

  function editMode(c, r) {
    const s = el("input", { className: "subjin", value: r.subject, ariaLabel: "Subject" });
    const t = el("textarea", { value: r.body, ariaLabel: "Email text" });
    const save = el("button", { type: "button", className: "go", textContent: "Save" });
    save.onclick = () => call({ action: "edit", id: r.id, subject: s.value, body: t.value }).then(() => { toast("Saved. Approve it again to send."); return load(); }).catch(e => toast(e.message));
    const cancel = el("button", { type: "button", textContent: "Cancel" });
    cancel.onclick = () => load();
    c.replaceChildren(c.firstChild, s, t, el("div", { className: "acts" }, [save, cancel]));
    t.focus();
  }

  $("loginForm").onsubmit = (e) => {
    e.preventDefault(); key = $("key").value.trim();
    load().then(() => { sessionStorage.setItem("crq.outreach", key); show(true); }).catch(err => toast(err.message));
  };
  $("findForm").onsubmit = async (e) => {
    e.preventDefault();
    const b = $("findBtn"); b.disabled = true; $("findOut").textContent = "Searching Google Maps, reading websites and running free checks. This takes one to two minutes.";
    try {
      const d = await call({ action: "prepare", query: $("q").value, limit: Number($("lim").value) });
      $("findOut").textContent = `Found ${d.found} places. New drafts: ${d.drafted}. Call or visit: ${d.no_email}. Skipped: ${d.skipped}. Already seen before: ${d.already_known}.` + (d.left_for_next_run ? ` Run again for ${d.left_for_next_run} more.` : "");
      tab = "draft"; await load();
    } catch (err) { $("findOut").textContent = err.message; }
    b.disabled = false;
  };
  $("approveSel").onclick = () => {
    const ids = [...document.querySelectorAll("#list input[type=checkbox]:checked")].map(i => i.value);
    if (!ids.length) return toast("Tick the emails you want to approve.");
    call({ action: "approve", ids }).then(d => { toast(`Approved ${d.changed}.`); return load(); }).catch(e => toast(e.message));
  };
  $("sendBtn").onclick = async () => {
    if (!confirm("Send the approved emails now? This cannot be undone.")) return;
    $("sendBtn").disabled = true;
    try { const d = await call({ action: "send" }); toast(d.note || `Sent ${d.sent}. Failed ${d.failed}.`); } catch (e) { toast(e.message); }
    tab = "sent"; await load().catch(() => {});
  };

  if (key) load().then(() => show(true)).catch(() => show(false)); else show(false);
})();
