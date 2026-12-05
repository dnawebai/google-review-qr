"""Read-only exporter for an explicitly authorized, verified Google Business Profile.

Requires an OAuth access token supplied by the user's private runtime, with
Google Business Profile access. Never submits or changes customer reviews or
merchant replies. Output is private, sanitized and compatible with Review Insights.
"""
import argparse
import json
import os
import re
import stat
import sys
import tempfile
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler

LOCATION = re.compile(r"accounts/[A-Za-z0-9_-]{1,128}/locations/[A-Za-z0-9_-]{1,128}")
RATINGS = {"ONE": 1, "TWO": 2, "THREE": 3, "FOUR": 4, "FIVE": 5}
MAX_REVIEWS = 10000
MAX_EXPORT = 2097152
MAX_PAGE = 2097152
MAX_PAGES = 200


class ExportError(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def validate_location(location):
    if not isinstance(location, str) or not LOCATION.fullmatch(location):
        raise ExportError("Use an authorized accounts/<account>/locations/<location> resource.")
    return location


def request_page(location, token, cursor=None):
    validate_location(location)
    if not isinstance(token, str) or not token.strip() or any(c in token for c in "\r\n"):
        raise ExportError("A valid private OAuth access token is required.")
    params = {"pageSize": 50, "orderBy": "updateTime desc"}
    if cursor:
        params["pageToken"] = cursor
    url = "https://mybusiness.googleapis.com/v4/" + location + "/reviews?" + urlencode(params)
    request = Request(url, headers={"Authorization": "Bearer " + token, "Accept": "application/json"}, method="GET")
    try:
        with build_opener(NoRedirect()).open(request, timeout=20) as response:
            raw = response.read(MAX_PAGE + 1)
            if len(raw) > MAX_PAGE:
                raise ExportError("Google response exceeded the page size limit.")
            return json.loads(raw)
    except HTTPError as error:
        raise ExportError(f"Google review access failed (HTTP {error.code}). Verify authorization and API access.") from None
    except (URLError, OSError, ValueError):
        raise ExportError("Could not retrieve a valid Google review page.") from None


def fetch_reviews(location, token, get_page=request_page):
    validate_location(location)
    reviews, ids, cursors = [], set(), set()
    cursor, expected_total = None, None
    for _ in range(MAX_PAGES):
        page = get_page(location, token, cursor)
        if not isinstance(page, dict):
            raise ExportError("Invalid Google response.")
        total = page.get("totalReviewCount")
        if type(total) is not int or not 0 <= total <= MAX_REVIEWS:
            raise ExportError("Review count is missing or exceeds the 10,000-review limit.")
        if expected_total is None:
            expected_total = total
        if total != expected_total:
            raise ExportError("Review count changed during retrieval; retry the export.")
        rows = page.get("reviews", [])
        if not isinstance(rows, list) or len(rows) > 50:
            raise ExportError("Invalid Google review list.")
        for row in rows:
            if not isinstance(row, dict):
                raise ExportError("Invalid Google review record.")
            review_id = row.get("reviewId")
            if not isinstance(review_id, str) or not review_id or review_id in ids:
                raise ExportError("Missing or repeated review identifier; retry the export.")
            resource = row.get("name")
            if resource is not None and resource != location + "/reviews/" + review_id:
                raise ExportError("Review location mismatch.")
            rating = row.get("starRating")
            if not isinstance(rating, str) or rating not in RATINGS:
                raise ExportError("Google returned an unspecified or invalid star rating.")
            comment = row.get("comment", "")
            if not isinstance(comment, str) or len(comment) > 10000:
                raise ExportError("Review comment is invalid or exceeds the dashboard limit.")
            ids.add(review_id)
            # Intentionally omit reviewer names, photos, review IDs, and reply text.
            reviews.append({"rating": RATINGS[rating], "comment": comment})
            if len(reviews) > expected_total:
                raise ExportError("Review count mismatch; retry the export.")
        cursor = page.get("nextPageToken")
        if not cursor:
            if len(reviews) != expected_total:
                raise ExportError("Incomplete review export; no output written.")
            if len(json.dumps(reviews, ensure_ascii=False).encode("utf-8")) > MAX_EXPORT:
                raise ExportError("Export exceeds the dashboard's 2 MB import limit.")
            return reviews
        if not isinstance(cursor, str) or cursor in cursors or not rows:
            raise ExportError("Invalid or repeated pagination token.")
        cursors.add(cursor)
    raise ExportError("Pagination limit reached; no partial export written.")


def write_private_export(path, reviews):
    path = Path(path).expanduser()
    if path.suffix.lower() != ".json":
        raise ExportError("Export filename must end in .json.")
    parent = path.parent.resolve(strict=True)
    if not parent.is_dir() or any((p / ".git").exists() for p in (parent, *parent.parents)):
        raise ExportError("Export to an existing private directory outside Git repositories.")
    if os.name == "posix":
        mode = parent.stat()
        if mode.st_uid != os.getuid() or stat.S_IMODE(mode.st_mode) & 0o077:
            raise ExportError("Export directory must be owned by the runtime user and private (mode 0700).")
    destination = parent / path.name
    data = json.dumps(reviews, ensure_ascii=False).encode("utf-8")
    if len(data) > MAX_EXPORT:
        raise ExportError("Export exceeds 2 MB.")
    temporary = None
    try:
        with tempfile.NamedTemporaryFile(mode="wb", dir=parent, prefix=".reviews-", delete=False) as handle:
            temporary = Path(handle.name)
            if os.name == "posix":
                os.fchmod(handle.fileno(), 0o600)
            handle.write(data)
            handle.flush()
            os.fsync(handle.fileno())
        os.replace(temporary, destination)
    finally:
        if temporary and temporary.exists():
            temporary.unlink()


def main():
    parser = argparse.ArgumentParser(description="Export authorized Google reviews without modifying Google.")
    parser.add_argument("--location", required=True, help="Verified Google Business Profile location resource")
    parser.add_argument("--output", required=True, help="JSON file in a private directory outside Git")
    args = parser.parse_args()
    try:
        token = os.environ.get("GBP_ACCESS_TOKEN", "")
        if not token:
            raise ExportError("Configure GBP_ACCESS_TOKEN in the private runtime; do not paste it in chat or commit it.")
        reviews = fetch_reviews(args.location, token)
        write_private_export(args.output, reviews)
        print(f"Exported {len(reviews)} authentic reviews to a private JSON file.")
        return 0
    except (ExportError, OSError):
        # Avoid logging raw response bodies, tokens, review text, or private paths.
        error = sys.exc_info()[1]
        print(str(error) if isinstance(error, ExportError) else "Unable to write the private export.", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
