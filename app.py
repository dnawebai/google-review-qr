"""Minimal WSGI QR generator. No Google credentials or review submission APIs."""
import io
import os
import hmac
import zipfile
import urllib.request
import urllib.error
from urllib.parse import urlsplit, parse_qs, unquote
import json
import re
from pathlib import Path
from wsgiref.simple_server import make_server

import qrcode
from qrcode.image.svg import SvgPathFillImage

ROOT = Path(__file__).resolve().parent
MAX_BODY = 32768
LOCAL_LOOKUP = False
MAX_BATCH = 20
PATTERNS = (
    re.compile(r"https://g\.page/(?:r/)?[A-Za-z0-9_-]+/review"),
    re.compile(r"https://search\.google\.com/local/writereview\?placeid=[A-Za-z0-9_-]+"),
    re.compile(r"https://www\.google\.com/maps/place//data=!4m3!3m2!1s0x[0-9a-fA-F]+:0x[0-9a-fA-F]+!12e1"),
)
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/assets/dna-system/tokens.css": ("assets/dna-system/tokens.css", "text/css; charset=utf-8"),
    "/assets/machine/casa-cipriani-new-york-gold.webp": ("assets/machine/casa-cipriani-new-york-gold.webp", "image/webp"),
    "/assets/machine/review-machine.css": ("assets/machine/review-machine.css", "text/css; charset=utf-8"),
    "/assets/machine/review-machine.js": ("assets/machine/review-machine.js", "text/javascript; charset=utf-8"),
    "/assets/machine/review-machine-loop-hd.mp4": ("assets/machine/review-machine-loop-hd.mp4", "video/mp4"),
    "/assets/machine/review-machine-loop-mobile.mp4": ("assets/machine/review-machine-loop-mobile.mp4", "video/mp4"),
    "/assets/machine/review-machine-poster-960.webp": ("assets/machine/review-machine-poster-960.webp", "image/webp"),
    "/assets/machine/review-machine-loop.mp4": ("assets/machine/review-machine-loop.mp4", "video/mp4"),
    "/assets/machine/review-machine-scan.png": ("assets/machine/review-machine-scan.png", "image/png"),
    "/assets/machine/review-machine-mobile.webp": ("assets/machine/review-machine-mobile.webp", "image/webp"),
    "/assets/machine/review-machine-poster.webp": ("assets/machine/review-machine-poster.webp", "image/webp"),
    "/assets/dna-mark.svg": ("assets/dna-mark.svg", "image/svg+xml"),
    "/assets/studio-qr.png": ("assets/studio-qr.png", "image/png"),
    "/assets/reception-counter.webp": ("assets/reception-counter.webp", "image/webp"),
    "/assets/bulk.js": ("assets/bulk.js", "text/javascript; charset=utf-8"),
    "/assets/app.js": ("assets/app.js", "text/javascript; charset=utf-8"),
    "/assets/style.css": ("assets/style.css", "text/css; charset=utf-8"),
}


def validate_review_url(value):
    if not isinstance(value, str):
        raise ValueError("Enter a direct Google review link.")
    value = value.strip()
    if len(value) > 512 or not any(p.fullmatch(value) for p in PATTERNS):
        raise ValueError("Paste a direct Google review link from Get more reviews (not a Maps share link).")
    return value


def make_qr(url, fmt="png"):
    url = validate_review_url(url)
    if fmt not in ("png", "svg"):
        raise ValueError("Choose PNG or SVG.")
    qr = qrcode.QRCode(error_correction=qrcode.constants.ERROR_CORRECT_M,
                       box_size=12, border=4)
    qr.add_data(url)
    qr.make(fit=True)
    if fmt == "svg":
        img = qr.make_image(image_factory=SvgPathFillImage)
    else:
        img = qr.make_image(fill_color="black", back_color="white")
    output = io.BytesIO()
    img.save(output)
    return output.getvalue()


def classify_business(value):
    """Resolve explicit review links/place IDs without network access; otherwise build a search query."""
    if not isinstance(value, str) or not value.strip() or len(value) > 512:
        raise ValueError("Enter a business name, URL or Google Maps link (maximum 512 characters).")
    value = value.strip()
    try:
        return {"review_url": validate_review_url(value), "name": value}
    except ValueError:
        pass
    raw, sep, location = value.partition(",")
    raw = raw.strip()
    suffix = " " + location.strip() if sep else ""
    if raw.startswith(("https://", "http://")) or re.fullmatch(r"(?:www\.)?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+", raw):
        parsed = urlsplit(raw if "://" in raw else "https://" + raw)
        host = (parsed.hostname or "").lower()
        if parsed.username or parsed.password or not host:
            raise ValueError("Invalid business website URL.")
        is_maps = host == "maps.google.com" or (host in ("www.google.com", "google.com") and parsed.path.startswith("/maps"))
        if is_maps:
            params = parse_qs(parsed.query)
            for key in ("query_place_id", "place_id"):
                ids = params.get(key, [])
                if len(ids) == 1 and re.fullmatch(r"[A-Za-z0-9_-]{5,256}", ids[0]):
                    return {"review_url": validate_review_url("https://search.google.com/local/writereview?placeid=" + ids[0]), "name": raw}
            match = re.search(r"/maps/place/([^/]+)", parsed.path)
            if match:
                return {"query": unquote(match[1]).replace("+", " ") + suffix}
            query = (params.get("query") or params.get("q") or [""])[0]
            if query:
                return {"query": query + suffix}
            raise ValueError("Open the Google Maps listing and enter its business name and city, or use a URL with a Place ID.")
        if host in ("maps.app.goo.gl", "goo.gl", "g.page"):
            raise ValueError("For a shortened Maps link, open it and enter the full listing URL or the business name and city.")
        return {"query": host + suffix, "website": host.removeprefix("www.")}
    return {"query": value}


class LookupUnavailable(Exception):
    pass


class LookupDenied(Exception):
    pass


class LookupFailed(Exception):
    pass


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def google_lookup(query, api_key):
    """Fixed Google endpoint; never fetch arbitrary user-supplied websites."""
    req = urllib.request.Request(
        "https://places.googleapis.com/v1/places:searchText",
        data=json.dumps({"textQuery": query, "pageSize": 5}).encode(),
        headers={"Content-Type": "application/json", "X-Goog-Api-Key": api_key,
                 "X-Goog-FieldMask": "places.id,places.displayName,places.formattedAddress,places.websiteUri,places.googleMapsLinks.writeAReviewUri"},
        method="POST")
    try:
        with urllib.request.build_opener(NoRedirect()).open(req, timeout=10) as response:
            return json.loads(response.read(262144)).get("places", [])
    except (OSError, ValueError, AttributeError):
        raise LookupFailed("Google business lookup failed. Check Places API access, billing and quotas.") from None


def lookup_business(value, token=""):
    classified = classify_business(value)
    if "review_url" in classified:
        return [{"name": classified["name"], "address": "Direct link supplied; verify the location before printing.",
                 "review_url": classified["review_url"], "source": "input"}]
    key = os.environ.get("GOOGLE_PLACES_API_KEY", "")
    secret = os.environ.get("DNAWEB_LOOKUP_TOKEN", "")
    if not key or (not LOCAL_LOOKUP and not secret):
        raise LookupUnavailable("Business discovery is not configured. Use a direct review link, a Maps URL with a Place ID, or configure Google Places API.")
    if secret and (not isinstance(token, str) or not hmac.compare_digest(token.encode(), secret.encode())):
        raise LookupDenied("Enter the authorized lookup access code.")
    result = []
    for place in google_lookup(classified["query"], key):
        if not isinstance(place, dict):
            continue
        pid = place.get("id", "")
        if not isinstance(pid, str) or not re.fullmatch(r"[A-Za-z0-9_-]{5,256}", pid):
            continue
        supplied = (place.get("googleMapsLinks") or {}).get("writeAReviewUri")
        try:
            review = validate_review_url(supplied)
        except ValueError:
            review = validate_review_url("https://search.google.com/local/writereview?placeid=" + pid)
        website = place.get("websiteUri") or ""
        try:
            website_host = (urlsplit(website).hostname or "").lower().removeprefix("www.")
        except ValueError:
            website_host = ""
        result.append({"name": (place.get("displayName") or {}).get("text") or "Unnamed location",
                       "address": place.get("formattedAddress") or "",
                       "place_id": pid, "review_url": review, "source": "Google Maps",
                       "website_match": bool(classified.get("website") and website_host == classified["website"])})
    return result


def make_batch(items):
    if not isinstance(items, list) or not 1 <= len(items) <= MAX_BATCH:
        raise ValueError("Select between 1 and 20 business locations.")
    output = io.BytesIO()
    seen = set()
    with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
        for index, item in enumerate(items, 1):
            if not isinstance(item, dict):
                raise ValueError("Invalid location.")
            url = validate_review_url(item.get("url"))
            if url in seen:
                continue
            seen.add(url)
            name = item.get("name", "")
            if not isinstance(name, str):
                raise ValueError("Invalid business name.")
            slug = re.sub(r"[^A-Za-z0-9_-]+", "-", name[:100]).strip("-_")[:70] or "business"
            prefix = f"{index:02d}-{slug}"
            for fmt in ("png", "svg"):
                archive.writestr(prefix + "." + fmt, make_qr(url, fmt))
    return output.getvalue()


def reply(start_response, status, body, mime):
    start_response(status, [
        ("Content-Type", mime), ("Content-Length", str(len(body))),
        ("Cache-Control", "no-store"), ("X-Content-Type-Options", "nosniff"),
        ("Referrer-Policy", "no-referrer"),
        ("Content-Security-Policy", "default-src 'self'; img-src 'self' blob:; "
         "base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'"),
    ])
    return [body]


def error(start_response, status, message):
    return reply(start_response, status, json.dumps({"error": message}).encode(), "application/json")


def application(environ, start_response):
    method, path = environ.get("REQUEST_METHOD"), environ.get("PATH_INFO")
    if path in STATIC and method == "GET":
        name, mime = STATIC[path]
        return reply(start_response, "200 OK", (ROOT / name).read_bytes(), mime)
    if path not in ("/api/qr", "/api/lookup", "/api/batch"):
        return error(start_response, "404 Not Found", "Not found.")
    if method != "POST":
        return error(start_response, "405 Method Not Allowed", "Use POST.")
    if environ.get("CONTENT_TYPE", "").split(";", 1)[0].strip().lower() != "application/json":
        return error(start_response, "415 Unsupported Media Type", "Use JSON.")
    try:
        size = int(environ.get("CONTENT_LENGTH") or 0)
    except ValueError:
        return error(start_response, "400 Bad Request", "Invalid request length.")
    if not 0 < size <= MAX_BODY:
        return error(start_response, "413 Payload Too Large", "Request is empty or too large.")
    try:
        data = json.loads(environ["wsgi.input"].read(size))
        if not isinstance(data, dict):
            raise ValueError("Expected a JSON object.")
        if path == "/api/lookup":
            matches = lookup_business(data.get("input"), data.get("token", ""))
            return reply(start_response, "200 OK", json.dumps({"matches": matches}).encode(), "application/json")
        if path == "/api/batch":
            return reply(start_response, "200 OK", make_batch(data.get("items")), "application/zip")
        fmt = data.get("format", "png")
        img = make_qr(data.get("url"), fmt)
    except LookupUnavailable as exc:
        return error(start_response, "503 Service Unavailable", str(exc))
    except LookupDenied as exc:
        return error(start_response, "403 Forbidden", str(exc))
    except LookupFailed as exc:
        return error(start_response, "502 Bad Gateway", str(exc))
    except (ValueError, UnicodeError, RecursionError) as exc:
        message = str(exc) if type(exc) is ValueError else "Invalid request."
        return error(start_response, "400 Bad Request", message)
    return reply(start_response, "200 OK", img, "image/png" if fmt == "png" else "image/svg+xml")


if __name__ == "__main__":
    LOCAL_LOOKUP = True
    print("DNA Web Review QR: http://127.0.0.1:8000", flush=True)
    with make_server("127.0.0.1", 8000, application) as server:
        server.serve_forever()
