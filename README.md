# DNA Web | Google Review QR

Create printable QR codes that open a business's actual Google review form. The QR contains the Google URL itself, not a DNA Web redirect. Direct QR generation requires no API key, accounts or customer data collection. Optional business discovery uses the Google Places API.

## Run locally

Requires Python 3.10+.

```sh
python -m venv .venv
# macOS/Linux
source .venv/bin/activate
# Windows: .venv\Scripts\activate
python -m pip install -r requirements.txt
python app.py
```

Open http://127.0.0.1:8000. The included server is for local development; use a production WSGI server and TLS if hosting publicly.

## Business workflow

1. In Google Business Profile, open Read reviews → Get more reviews and copy the review link.
2. Paste that link into the generator. Enter an optional business name and upload a PNG, JPG or WebP logo (up to 2 MB) for the printable sign. Logo processing stays in the browser.
3. Generate a QR code. Download the code as a PNG or SVG, or use Print / save PDF for the complete branded sign.
4. Scan the code with a phone to open the business's Google review form. Verify the business name before distributing.
5. The customer chooses their rating and posts it with their Google account. They may optionally add written feedback or photos.

## Add a comment after posting

On a phone: Google Maps → profile → Your profile / Contributions → Reviews → find the business → three-dot menu → Edit review → add or change the text → Post. Exact menu labels may vary by device. This edits the original review rather than creating a duplicate.

The sign includes this guidance and the generator links to Google's official editing instructions. Google does not provide a supported way to preselect a rating or post a review on behalf of a customer. All ratings and review content remain under the customer's control. No rating manipulation, automated submissions, review gating, or incentives.

Accepted link formats:
- `https://g.page/r/<token>/review`
- `https://g.page/<legacy-business-slug>/review`
- `https://search.google.com/local/writereview?placeid=<place-id>`

Only direct Google review links are accepted. Ordinary Maps profile links are not guaranteed to open the review form. The generator validates the URL format but does not verify the business exists or that Google will resolve it.

## Tests
```sh
python -m pip install -r requirements-dev.txt
python -m unittest discover -s tests -v
```

The development dependencies enable independent OpenCV decoding of PNG and rendered SVG for all three supported URL formats. CairoSVG may require libcairo2 on Linux. No live reviews are posted during testing.

## Google documentation
- [Create a Google link or QR code to request reviews](https://support.google.com/business/answer/16816815)
- [Edit or delete your Google Maps review](https://support.google.com/maps/answer/6230175)
- [Google Maps contribution policy](https://support.google.com/contributionpolicy/answer/7400114)

The source code uses the MIT license. This independent tool has no affiliation with Google.

The guest invitation in the product demonstration identifies Casa Cipriani New York using the property’s official gold logo. The artwork remains the property of its owner. The illustration demonstrates a sample invitation and makes no claim about a commercial relationship. [Property website](https://www.casaciprianinewyork.com/) · [Original logo](https://irp.cdn-website.com/40d0c94b/dms3rep/multi/CasaCiprianiNYLogogold.png)

## Vercel deployment

The repository includes a Vercel configuration and a Python function adapter. Import this repository as a standalone project (framework: Other), with the repository's build settings. The public output contains only the HTML and assets; the QR endpoint is `/api/qr`. Use an appropriate commercial hosting plan if deploying for business use. No database is required. Direct link generation requires no Google API key; optional discovery requires the credentials described below. Verify the deployed endpoint before assigning a custom domain.

## Bulk business discovery and export

Enter up to 20 businesses, one per line: a business name and city, business website (optionally followed by a city), expanded Google Maps place URL, direct review URL, or a Google Maps URL with a `query_place_id` or `place_id` parameter. Confirm the matching name and address before adding a location. Website domains are search hints, not proof of business identity. When Google reports a matching website domain, the interface highlights it. Shortened Google Maps links must be expanded in your browser or replaced with the name and city. No untrusted website is fetched by the backend.

The bulk ZIP contains a PNG and SVG per distinct confirmed review URL. No intermediate landing page, rating preselection, or automatic review posting is used.

To enable search by name/domain/Maps name, enable Places API (New) in your Google Cloud project, restrict the key to that API and set the server environment variable `GOOGLE_PLACES_API_KEY`. Google can bill searches according to the requested field mask. Configure quotas and billing limits before enabling this feature. For hosted deployments, also set a strong `DNAWEB_LOOKUP_TOKEN` and provide it only to authorized staff; without this token, public hosted discovery is disabled. Keep both secrets out of the repository. The browser clears the token input after lookup. Google Maps results are presented for immediate confirmation, not stored in a database.

Direct review URLs and Maps URLs with explicit Place IDs work without the API key. Customer comments are added through Google Maps' Edit review feature.

## Authorized review monitoring

The optional [Google Business Profile exporter and Hermes skill](integrations/hermes/README.md) provide a read-only review snapshot for the Review Insights dashboard and a draft-only owner-response workflow. Live use requires authorization from the business owner or manager and a private runtime. No Google review or reply is submitted by this integration.

### Preview verification

The redesigned generator keeps the printable sign, individual PNG and SVG downloads, and the ZIP bundle. Test with a public review URL, download a sign and scan the generated code. The PNG and SVG in the ZIP should resolve to the same public review destination as their individual downloads. The hosted generator serves the root tool. The current DNA WEB audit and package workflow is available at https://dnaweb.ai/reviews/qr/.

The hero uses self-hosted original artwork and an illustrative Cipriani New York sample. Its film pauses offscreen, offers a pause control and stays unloaded when reduced motion or reduced data is selected. The QR tool and sign printing operate independently of the demonstration.

## Design review

The Design System 2.0 branch includes the motion poster, reduced-motion controls and printable local logo. Verify the independent PNG/SVG QR destinations and all issued sign links before promoting this revision.
