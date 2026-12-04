# DNA Web | Google Review QR

Create printable QR codes that open a business's actual Google review form. The QR contains the Google URL itself, not a DNA Web redirect. No accounts, API keys, tracking, or customer data collection.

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
2. Paste that link into the generator. Enter an optional business name for the printable sign.
3. Generate a QR code, download a PNG or SVG, or print the sign.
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

MIT license. Independent tool; not affiliated with Google.

## Vercel deployment

The repository includes a Vercel configuration and a Python function adapter. Import this repository as a standalone project (framework: Other), with the repository's build settings. The public output contains only the HTML and assets; the QR endpoint is `/api/qr`. Use an appropriate commercial hosting plan if deploying for business use. No Google API key or database is required. Verify the deployed endpoint before assigning a custom domain.
