(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const form = $("generator"), url = $("url"), business = $("business");
  const generate = $("generate"), status = $("status"), result = $("result");
  const svgButton = $("svg");
  let version = 0, active = null, pngObject = null;
  function message(text, error = false) {
    status.textContent = text;
    status.classList.toggle("error", error);
  }
  function clear() {
    version++;
    active = null;
    if (pngObject) URL.revokeObjectURL(pngObject);
    pngObject = null;
    $("qr").removeAttribute("src");
    $("png").removeAttribute("href");
    $("test-link").removeAttribute("href");
    result.hidden = true;
    $("placeholder").hidden = false;
    generate.disabled = false;
    svgButton.disabled = false;
    message("");
  }
  async function requestQr(link, format) {
    const response = await fetch("/api/qr", {
      method: "POST", headers: {"Content-Type": "application/json"},
      body: JSON.stringify({url: link, format})
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      throw new Error(payload.error || "QR generation failed.");
    }
    return response.blob();
  }
  url.addEventListener("input", clear);
  business.addEventListener("input", () => {
    $("sign-name").textContent = business.value.trim() || "Share your experience";
  });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    clear();
    const requestVersion = version, link = url.value.trim();
    generate.disabled = true;
    message("Generating…");
    try {
      const blob = await requestQr(link, "png");
      if (version !== requestVersion) return;
      pngObject = URL.createObjectURL(blob);
      active = link;
      $("qr").src = pngObject;
      $("png").href = pngObject;
      $("test-link").href = active;
      $("sign-name").textContent = business.value.trim() || "Share your experience";
      $("placeholder").hidden = true;
      result.hidden = false;
      message("QR ready. Scan it to verify the business before printing.");
    } catch (err) {
      if (version === requestVersion) message(err.message, true);
    } finally {
      if (version === requestVersion) generate.disabled = false;
    }
  });
  svgButton.addEventListener("click", async () => {
    if (!active) return;
    const link = active, requestVersion = version;
    svgButton.disabled = true;
    try {
      const blob = await requestQr(link, "svg");
      if (version !== requestVersion) return;
      const object = URL.createObjectURL(blob), anchor = document.createElement("a");
      anchor.href = object;
      anchor.download = "google-review-qr.svg";
      document.body.append(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(object), 1000);
    } catch (err) {
      if (version === requestVersion) message(err.message, true);
    } finally {
      if (version === requestVersion) svgButton.disabled = false;
    }
  });
  $("print").addEventListener("click", () => { if (active) window.print(); });
})();
