"""Minimal WSGI QR generator. No Google credentials or review submission APIs."""
import io
import json
import re
from pathlib import Path
from wsgiref.simple_server import make_server

import qrcode
from qrcode.image.svg import SvgPathFillImage

ROOT = Path(__file__).resolve().parent
MAX_BODY = 4096
PATTERNS = (
    re.compile(r"https://g\.page/(?:r/)?[A-Za-z0-9_-]+/review"),
    re.compile(r"https://search\.google\.com/local/writereview\?placeid=[A-Za-z0-9_-]+"),
)
STATIC = {
    "/": ("index.html", "text/html; charset=utf-8"),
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
    if path != "/api/qr":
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
        fmt = data.get("format", "png")
        img = make_qr(data.get("url"), fmt)
    except (ValueError, UnicodeError, RecursionError) as exc:
        message = str(exc) if type(exc) is ValueError else "Invalid request."
        return error(start_response, "400 Bad Request", message)
    return reply(start_response, "200 OK", img, "image/png" if fmt == "png" else "image/svg+xml")


if __name__ == "__main__":
    print("DNA Web Review QR: http://127.0.0.1:8000", flush=True)
    with make_server("127.0.0.1", 8000, application) as server:
        server.serve_forever()
