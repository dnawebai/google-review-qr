import io
import json
import unittest
from wsgiref.util import setup_testing_defaults
from app import application, validate_review_url, make_qr, classify_business, lookup_business, make_batch, LookupUnavailable, LookupDenied
from unittest.mock import patch
import zipfile
import os

LINK = "https://g.page/r/Example_123/review"


def call(path, method="GET", payload=None, content_type="application/json"):
    environ = {}
    setup_testing_defaults(environ)
    body = json.dumps(payload).encode() if payload is not None else b""
    environ.update(PATH_INFO=path, REQUEST_METHOD=method, CONTENT_LENGTH=str(len(body)),
                   CONTENT_TYPE=content_type)
    environ["wsgi.input"] = io.BytesIO(body)
    result = {}
    def start(status, headers):
        result.update(status=status, headers=dict(headers))
    result["body"] = b"".join(application(environ, start))
    return result


class ReviewQRTests(unittest.TestCase):
    def test_direct_links(self):
        for url in (LINK, "https://g.page/business/review",
                    "https://search.google.com/local/writereview?placeid=ChIJ_example"):
            self.assertEqual(validate_review_url(" " + url + " "), url)

    def test_reject_non_review_and_malicious_urls(self):
        for url in ("https://maps.app.goo.gl/example", "http://g.page/r/x/review",
                    "https://g.page.evil.com/r/x/review", "https://g.page@evil.com/r/x/review",
                    LINK + "?rating=5", LINK + "#fragment", LINK + "\nother",
                    "javascript:alert(1)", None, 5, "a" * 513):
            with self.subTest(url=url), self.assertRaises(ValueError):
                validate_review_url(url)

    def test_png_and_svg(self):
        self.assertTrue(make_qr(LINK).startswith(b"\x89PNG\r\n\x1a\n"))
        svg = make_qr(LINK, "svg")
        self.assertIn(b"<svg", svg)
        self.assertIn(b"<path", svg)

    def test_routes(self):
        self.assertIn(b"Edit review", call("/")["body"])
        self.assertEqual(call("/assets/app.js")["status"], "200 OK")
        self.assertEqual(call("/assets/style.css")["status"], "200 OK")
        self.assertEqual(call("/../app.py")["status"], "404 Not Found")
        self.assertEqual(call("/api/qr")["status"], "405 Method Not Allowed")

    def test_studio_assets(self):
        for filename, mime in (
            ("dna-mark.svg", "image/svg+xml"),
            ("dna-system/tokens.css", "text/css; charset=utf-8"),
            ("machine/casa-cipriani-new-york-gold.webp", "image/webp"),
            ("machine/review-machine-poster-960.webp", "image/webp"),
            ("machine/review-machine-loop-hd.mp4", "video/mp4"),
            ("machine/review-machine-loop-mobile.mp4", "video/mp4"),
            ("machine/review-machine-poster.webp", "image/webp"),
            ("machine/review-machine-mobile.webp", "image/webp"),
            ("reception-counter.webp", "image/webp"),
            ("studio-qr.png", "image/png"),
        ):
            with self.subTest(filename=filename):
                response = call("/assets/" + filename)
                self.assertEqual(response["status"], "200 OK")
                self.assertEqual(response["headers"]["Content-Type"], mime)
                self.assertTrue(response["body"])

    def test_api_png(self):
        r = call("/api/qr", "POST", {"url": LINK, "format": "png"})
        self.assertEqual(r["status"], "200 OK")
        self.assertEqual(r["headers"]["Content-Type"], "image/png")
        self.assertEqual(r["headers"]["Cache-Control"], "no-store")
        self.assertTrue(r["body"].startswith(b"\x89PNG"))

    def test_api_svg(self):
        r = call("/api/qr", "POST", {"url": LINK, "format": "svg"})
        self.assertEqual(r["status"], "200 OK")
        self.assertEqual(r["headers"]["Content-Type"], "image/svg+xml")
        self.assertIn(b"<svg", r["body"])

    def test_bad_requests(self):
        for payload in ([], {"url": "https://evil.example"}, {"url": LINK, "format": []}):
            self.assertEqual(call("/api/qr", "POST", payload)["status"], "400 Bad Request")
        self.assertEqual(call("/api/qr", "POST", {"url": LINK}, "text/plain")["status"],
                         "415 Unsupported Media Type")
        self.assertEqual(call("/api/qr", "POST", {"url": "a" * 33000})["status"],
                         "413 Payload Too Large")

    def test_business_classification(self):
        self.assertEqual(classify_business("Example Bakery, Oakville")["query"], "Example Bakery, Oakville")
        self.assertEqual(classify_business("https://www.example.com/menu, Oakville")["website"], "example.com")
        self.assertEqual(classify_business("https://www.google.com/maps/place/Example+Bakery/")["query"], "Example Bakery")
        self.assertEqual(classify_business("https://www.google.com/maps/search/?api=1&query=Example&query_place_id=ChIJ_example")["review_url"], "https://search.google.com/local/writereview?placeid=ChIJ_example")
        self.assertEqual(classify_business(LINK)["review_url"], LINK)
        with self.assertRaises(ValueError):
            classify_business("https://maps.app.goo.gl/example")

    def test_lookup_without_credentials(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(lookup_business(LINK)[0]["review_url"], LINK)
            with self.assertRaises(LookupUnavailable):
                lookup_business("Example Bakery")

    def test_lookup_confirmed_candidates_and_access(self):
        sample = [{"id":"ChIJ_example","displayName":{"text":"Example Bakery"},"formattedAddress":"Oakville",
                   "websiteUri":"https://www.example.com","googleMapsLinks":{"writeAReviewUri":"https://www.google.com/maps/place//data=!4m3!3m2!1s0x123:0x456!12e1"}}]
        with patch.dict(os.environ, {"GOOGLE_PLACES_API_KEY":"test","DNAWEB_LOOKUP_TOKEN":"secret"}, clear=True):
            with self.assertRaises(LookupDenied):
                lookup_business("example.com","wrong")
            with patch("app.google_lookup", return_value=sample) as mock:
                result=lookup_business("example.com","secret")
                self.assertEqual(result[0]["name"],"Example Bakery")
                self.assertTrue(result[0]["website_match"])
                self.assertEqual(result[0]["review_url"],sample[0]["googleMapsLinks"]["writeAReviewUri"])
                mock.assert_called_once_with("example.com","test")

    def test_batch_export_and_validation(self):
        other="https://search.google.com/local/writereview?placeid=ChIJ_example"
        items=[{"name":"../Example","url":LINK},{"name":"Second","url":other},{"name":"Duplicate","url":LINK}]
        with zipfile.ZipFile(io.BytesIO(make_batch(items))) as archive:
            self.assertEqual(len(archive.namelist()),4)
            self.assertTrue(all("/" not in name for name in archive.namelist()))
            self.assertTrue(archive.read("01-Example.png").startswith(b"\x89PNG"))
        self.assertEqual(call("/api/batch","POST",{"items":items})["status"],"200 OK")
        self.assertEqual(call("/api/batch","POST",{"items":[]})["status"],"400 Bad Request")

    def test_scan_exact_google_destination(self):
        try:
            import cairosvg
            import cv2
            import numpy as np
        except ImportError:
            self.skipTest("Install requirements-dev.txt for independent QR decoding")
        for link in (LINK, "https://g.page/business/review",
                     "https://search.google.com/local/writereview?placeid=ChIJ_example"):
            for fmt in ("png", "svg"):
                with self.subTest(link=link, format=fmt):
                    data = make_qr(link, fmt)
                    if fmt == "svg":
                        data = cairosvg.svg2png(bytestring=data, output_width=600, output_height=600)
                    image = cv2.imdecode(np.frombuffer(data, dtype=np.uint8), cv2.IMREAD_GRAYSCALE)
                    decoded, _, _ = cv2.QRCodeDetector().detectAndDecode(image)
                    self.assertEqual(decoded, link)


if __name__ == "__main__":
    unittest.main()
