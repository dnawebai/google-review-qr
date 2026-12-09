/* Reviews & QR landing motion: scroll reveals, the product preview scenes and real QR art.
   Independent of app.js; nothing here touches the audit, checkout or account flows. */
"use strict";
(() => {
  const doc = document.documentElement;
  doc.classList.add("js");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");

  // Real, scannable QR art that opens this page, so the preview never shows a fake code.
  const qrSvg = text => {
    if (typeof qrcode === "undefined") return "";
    const q = qrcode(0, "M"); q.addData(text); q.make();
    const n = q.getModuleCount(); let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
    return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges" aria-hidden="true"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#202124"/></svg>`;
  };
  for (const id of ["stageQr", "journeyQr"]) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = qrSvg("https://dnaweb.ai/reviews/qr/");
  }

  // Scroll reveals
  const items = document.querySelectorAll(".reveal");
  if (!("IntersectionObserver" in window) || reduce.matches) items.forEach(el => el.classList.add("in"));
  else {
    const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    items.forEach(el => io.observe(el));
  }

  // Product preview: tabs choose a scene; it advances on its own unless paused or reduced motion is set.
  const stage = document.querySelector(".stage");
  if (stage) {
    const tabs = [...stage.querySelectorAll('[role="tab"]')];
    const cards = [...stage.querySelectorAll("[data-card]")];
    const pause = stage.querySelector(".stage-pause");
    const stars = [...stage.querySelectorAll(".sc-phone .ph-stars i")];
    let i = 0, timer = null, paused = reduce.matches, starTimer = null;
    const scene = (to, focus) => {
      i = Math.max(0, tabs.findIndex(t => t.dataset.to === to));
      stage.dataset.scene = to;
      tabs.forEach(t => { const on = t.dataset.to === to; t.setAttribute("aria-selected", String(on)); t.tabIndex = on ? 0 : -1; });
      cards.forEach(c => c.classList.toggle("is-on", c.dataset.card === to));
      if (focus) tabs[i].focus();
      // the guest scene fills stars one by one, then clears: any rating is a valid choice
      clearInterval(starTimer); stars.forEach(s => s.classList.remove("on"));
      if (to === "guest" && !reduce.matches) {
        let n = 0, target = 1 + Math.floor(Math.random() * 5);
        starTimer = setInterval(() => { if (n < target) stars[n++].classList.add("on"); else clearInterval(starTimer); }, 260);
      }
    };
    const run = () => { clearInterval(timer); if (!paused) timer = setInterval(() => scene(tabs[(i + 1) % tabs.length].dataset.to), 4200); };
    tabs.forEach((t, k) => {
      t.addEventListener("click", () => { scene(t.dataset.to); run(); });
      t.addEventListener("keydown", e => {
        const d = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
        if (d) { e.preventDefault(); scene(tabs[(k + d + tabs.length) % tabs.length].dataset.to, true); run(); }
      });
    });
    const paintPause = () => { pause.setAttribute("aria-pressed", String(paused)); pause.setAttribute("aria-label", paused ? "Play the preview" : "Pause the preview"); pause.firstElementChild.textContent = paused ? "▶" : "❚❚"; };
    pause.addEventListener("click", () => { paused = !paused; paintPause(); run(); });
    stage.addEventListener("pointerenter", () => clearInterval(timer));
    stage.addEventListener("pointerleave", run);
    document.addEventListener("visibilitychange", () => (document.hidden ? clearInterval(timer) : run()));
    paintPause(); scene("qr"); run();
  }

  // Hero CTA focuses the search field so the generator starts immediately.
  document.querySelectorAll('a[href="#go"]').forEach(a => a.addEventListener("click", e => {
    const q = document.getElementById("q"); if (!q || document.getElementById("start").hidden) return;
    e.preventDefault();
    document.getElementById("go").scrollIntoView({ behavior: reduce.matches ? "auto" : "smooth", block: "center" });
    setTimeout(() => q.focus({ preventScroll: true }), reduce.matches ? 0 : 450);
  }));

  // Keep the product navigation directly under the header at every width.
  const top = document.querySelector(".top");
  const fit = () => top && doc.style.setProperty("--top-h", top.offsetHeight + "px");
  fit(); addEventListener("resize", fit, { passive: true });

  // Product navigation: mark the section in view.
  const links = [...document.querySelectorAll(".pnav a[href*='#']")];
  const secs = links.map(a => document.getElementById(a.hash.slice(1))).filter(Boolean);
  if ("IntersectionObserver" in window && secs.length) {
    const nav = new IntersectionObserver(es => es.forEach(e => {
      if (!e.isIntersecting) return;
      links.forEach(a => (a.hash === "#" + e.target.id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
    }), { rootMargin: "-45% 0px -50% 0px" });
    secs.forEach(s => nav.observe(s));
  }
})();
