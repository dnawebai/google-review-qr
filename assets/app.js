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
  const logoFile = $("business-logo");
  const printLogo = $("print-logo");
  const logoStatus = $("logo-status");
  let logoUrl = null;
  function clearLogo() {
    if (logoUrl) URL.revokeObjectURL(logoUrl);
    logoUrl = null;
    logoFile.value = "";
    printLogo.removeAttribute("src");
    printLogo.hidden = true;
    $("remove-logo").hidden = true;
    logoStatus.textContent = "";
  }
  logoFile.addEventListener("change", async () => {
    const file = logoFile.files[0];
    if (!file) return;
    clearLogo();
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 2 * 1024 * 1024) {
      logoStatus.textContent = "Choose a PNG, JPG or WebP under 2 MB.";
      return;
    }
    const source = URL.createObjectURL(file);
    logoUrl = source;
    const preview = new Image();
    preview.src = source;
    try {
      await preview.decode();
      if (logoUrl !== source) return;
      printLogo.src = source;
      printLogo.hidden = false;
      $("remove-logo").hidden = false;
      logoStatus.textContent = "Logo ready for your printed sign.";
    } catch {
      if (logoUrl !== source) return;
      clearLogo();
      logoStatus.textContent = "We could not open that image. Please choose another file.";
    }
  });
  $("remove-logo").addEventListener("click", clearLogo);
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
