// Hosted review page for each business: /r/<slug>. Customers choose their own stars; every rating goes to Google.
// Reads the page settings from the Supabase edge function and renders the same landing page as the QR studio.
const C = require("../core.js");

const FN = "https://ehiznzqtibypasieujyi.supabase.co/functions/v1/crq";
const KEY = "sb_publishable__0OSsHNOWRf5SP-o40Naiw_CDSshuti";

function notFound(res, msg) {
  res.statusCode = 404;
  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.end(`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Page not found</title><style>#lovable-badge{display:none!important}</style><body style="font:16px system-ui;text-align:center;padding:12vh 20px;color:#202124"><h1>Page not found</h1><p>${C.esc(msg)}</p><p><a href="https://dnaweb.ai/reviews/qr/">DNA WEB Client Reviews QR</a></p></body>`);
}

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || "").toLowerCase();
  if (!/^[a-z0-9][a-z0-9-]{0,62}$/.test(slug)) return notFound(res, "This review page address is not valid.");
  try {
    const r = await fetch(FN, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: KEY },
      body: JSON.stringify({ action: "page", slug }),
    });
    const p = await r.json().catch(() => ({}));
    if (!r.ok || !p.placeId) return notFound(res, "This review page does not exist yet.");
    const html = C.landingHTML({ name: p.name, review: p.review, accent: p.accent, logoDataUri: p.logo || null });
    res.statusCode = 200;
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.setHeader("Cache-Control", "public, max-age=0, s-maxage=60, stale-while-revalidate=600");
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.end(html);
  } catch (e) {
    res.statusCode = 502;
    res.setHeader("Content-Type", "text/plain; charset=utf-8");
    res.end("The review page is temporarily unavailable. Please try again.");
  }
};
