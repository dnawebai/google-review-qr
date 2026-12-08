"""Stamp ?v=<content hash> on every local CSS/JS link in app/web/*.html.

Cloudflare in front of dnaweb.ai keeps CSS and JS in browsers for 4 hours, so a page
could load fresh HTML with stale styles and code. A new hash means a new address,
so browsers fetch the new file the moment it changes. Run after editing any asset:
    python3 app/stamp-assets.py
"""
import hashlib
import re
from pathlib import Path

WEB = Path(__file__).resolve().parent / "web"
REF = re.compile(r'(/reviews/qr/)([\w.-]+\.(?:css|js))(\?v=[0-9a-f]+)?')


def stamp(match: re.Match) -> str:
    name = match.group(2)
    f = WEB / name
    if not f.exists():
        return match.group(0)
    digest = hashlib.sha256(f.read_bytes()).hexdigest()[:10]
    return f"{match.group(1)}{name}?v={digest}"


for page in sorted(WEB.glob("*.html")):
    html = page.read_text()
    new = REF.sub(stamp, html)
    if new != html:
        page.write_text(new)
        print("stamped", page.name)
