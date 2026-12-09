(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const selected = new Map();
  const status = $("bulk-status"), find = $("find-businesses"), download = $("download-all");
  function element(tag, value) {
    const n = document.createElement(tag);
    if (value !== undefined) n.textContent = value;
    return n;
  }
  function button(text, callback) {
    const n = element("button", text); n.type = "button"; n.className = "secondary";
    n.addEventListener("click", callback); return n;
  }
  async function request(path, data) {
    const response = await fetch(path, {method:"POST", headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)});
    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.error || "Request failed. Try again.");
    }
    return response;
  }
  function renderSelected() {
    const list = $("selected-locations"); list.replaceChildren();
    for (const [url, name] of selected) {
      const row = element("div"); row.className = "match-row";
      row.append(element("strong", name), button("Remove", () => {selected.delete(url); renderSelected();}));
      const link = element("a", "Verify Google review form"); link.href = url; link.target = "_blank"; link.rel = "noopener noreferrer";
      row.append(link);
      row.append(button("Preview", () => {
        $("url").value = url; $("url").dispatchEvent(new Event("input"));
        $("business").value = name.slice(0,100); $("business").dispatchEvent(new Event("input"));
        $("generator").requestSubmit(); $("generator").scrollIntoView({behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth"});
      }));
      list.append(row);
    }
    $("selected-count").textContent = selected.size;
    download.disabled = selected.size === 0;
  }
  function renderMatch(parent, candidate, raw) {
    const row = element("div"); row.className = "match-row";
    row.append(element("strong", candidate.name === raw ? "Direct review link" : candidate.name), element("p", candidate.address || ""));
    if (candidate.website_match) row.append(element("p", "Website domain matches"));
    const link = element("a", "Open Google review form");
    link.href = candidate.review_url; link.target = "_blank"; link.rel = "noopener noreferrer"; row.append(link);
    row.append(button("Confirm location", () => {
      if (selected.size >= 20 && !selected.has(candidate.review_url)) {status.textContent = "Maximum 20 confirmed locations."; return;}
      const label = candidate.name === raw ? raw : candidate.name;
      selected.set(candidate.review_url, label); renderSelected();
      status.textContent = "Location confirmed. " + selected.size + " ready.";
    }));
    parent.append(row);
  }
  $("bulk-form").addEventListener("submit", async event => {
    event.preventDefault();
    const lines = [...new Set($("business-list").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
    if (!lines.length || lines.length > 20 || lines.some(x=>x.length>512)) {status.textContent = "Enter 1–20 lines, up to 512 characters each."; return;}
    find.disabled = true; $("matches").replaceChildren();
    const token = $("lookup-token").value;
    try {
      for (let i=0; i<lines.length; i++) {
        const raw = lines[i], group = element("section"); group.className = "match-group";
        group.append(element("h3", raw)); $("matches").append(group);
        status.textContent = "Finding business " + (i+1) + " of " + lines.length + "…";
        try {
          const payload = await (await request("/api/lookup", {input:raw, token})).json();
          if (!payload.matches.length) group.append(element("p", "No match. Try the name and city."));
          for (const candidate of payload.matches) renderMatch(group,candidate,raw);
        } catch (error) {group.append(element("p", error.message));}
      }
      status.textContent = "Search finished. Confirm the correct locations.";
    } finally {find.disabled = false; $("lookup-token").value = "";}
  });
  download.addEventListener("click", async () => {
    if (!selected.size) return;
    download.disabled = true;
    try {
      const response = await request("/api/batch",{items:[...selected].map(([url,name])=>({url,name}))});
      const object = URL.createObjectURL(await response.blob());
      const a = element("a"); a.href=object; a.download="dnaweb-review-qr-codes.zip";
      document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(object),1500);
      status.textContent = "QR code ZIP ready.";
    } catch(error) {status.textContent = error.message;} finally {download.disabled = selected.size === 0;}
  });
})();
