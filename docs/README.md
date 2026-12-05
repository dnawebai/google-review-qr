# Static QR Studio

This edition runs entirely in a browser. Direct review URLs and explicit Place IDs require no service credentials. Names and domains can be looked up manually using Google Maps or automatically using an optional website-restricted browser API key. The latter requires Maps JavaScript API and Places API (New), and may incur charges. The key is kept in the page session, never written to storage or source control. The Google Places data is presented for immediate confirmation only.

The customer always chooses and submits their own rating directly on Google. Review comments can be edited later.

Vendored browser libraries: qrcode-generator 1.4.4 (MIT), JSZip 3.10.1 (MIT), with original licenses and headers under vendor/.

## Review Insights

Open `insights.html` to analyze authentic reviews imported as JSON or CSV. Calculations and keyword-based theme detection run in the browser, without sending imported text to DNA Web. The page provides editable, rule-based business-response drafts and aggregate export. No review is posted, modified, or deleted. This tool does not fetch live Google reviews, represent Google affiliation, or guarantee SEO gains. Automatic synchronization requires authorized Business Profile access.

Run `node --test docs/insights.test.cjs` from the repository root to test the analysis engine.
