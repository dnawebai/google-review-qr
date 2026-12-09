# DNA WEB Client Reviews Studio

`/client-reviews/` turns a client's Google Maps link into three deliverables:

1. **Business Performance Audit** (report): Google rating, nearby competitors, review sample, SEO scores, revenue scenario. Editable, printable to PDF.
2. **QR sign** (after you approve the report): same layout as the Aveiro Bakery sign. PNG (2048×3072) and SVG.
3. **Customer page** `r/<slug>/`: client logo, rating selected by the visitor, optional comment, "Write a review on Google" button to the client's Google review form.

## Data sources
- Google Places API (New) through Maps JavaScript: rating, review count, profile completeness, up to 5 review samples, competitors within 5 km of the same primary type.
- Google PageSpeed Insights (mobile Lighthouse): on-page SEO and speed.
- Revenue scenario: (4.9 − rating) × 5–9% per star (Luca, HBS 12-016).

The Google API key needs Maps JavaScript API, Places API (New) and PageSpeed Insights API, restricted to this site's address. It stays in the browser tab.

## Files
- `core.js` pure logic (report model, landing page, poster, QR). `test.cjs` tests it: `node docs/client-reviews/test.cjs`.
- `studio.js` / `index.html` / `studio.css` the studio UI.
- `../r/<slug>/` published customer pages. `scripts/build-client.cjs clients/<name>.json --png` builds one from the command line.

Every star choice opens the same Google review form; Google asks the customer to tap their rating there. Nothing is filtered or posted on the customer's behalf.
