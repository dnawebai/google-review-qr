import json
import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import MagicMock, Mock, patch
from scripts import gbp_export as g


LOCATION = "accounts/123/locations/456"


def row(key, rating="FIVE", comment="Example"):
    return {"name": LOCATION + "/reviews/" + key, "reviewId": key,
            "starRating": rating, "comment": comment,
            "reviewer": {"displayName": "Private reviewer"}, "reviewReply": {"comment": "Private reply"}}


class ExportTests(unittest.TestCase):
    def test_complete_pagination_and_privacy(self):
        fetch = Mock(side_effect=[
            {"reviews": [row("a")], "totalReviewCount": 2, "nextPageToken": "next"},
            {"reviews": [row("b", "TWO")], "totalReviewCount": 2},
        ])
        self.assertEqual(g.fetch_reviews(LOCATION, "token", fetch),
                         [{"rating": 5, "comment": "Example"}, {"rating": 2, "comment": "Example"}])
        self.assertEqual(fetch.call_args_list[1].args, (LOCATION, "token", "next"))

    def test_no_reviews(self):
        self.assertEqual(g.fetch_reviews(LOCATION, "token", Mock(return_value={"totalReviewCount": 0})), [])

    def test_invalid_location(self):
        for location in ["https://example.com", "accounts/a/locations/b?x=1", "accounts/a/locations/../b"]:
            with self.assertRaises(g.ExportError):
                g.validate_location(location)

    def test_repeated_review_and_incomplete_page(self):
        for response in [
            {"reviews": [row("a"), row("a")], "totalReviewCount": 2},
            {"reviews": [row("a")], "totalReviewCount": 2},
            {"reviews": [row("a", "STAR_RATING_UNSPECIFIED")], "totalReviewCount": 1},
            {"reviews": [{"reviewId": "a", "name": "accounts/other/locations/x/reviews/a", "starRating": "FIVE"}], "totalReviewCount": 1},
        ]:
            with self.assertRaises(g.ExportError):
                g.fetch_reviews(LOCATION, "token", Mock(return_value=response))

    def test_count_changes_and_cursor_loop(self):
        for pages in [
            [{"reviews": [row("a")], "totalReviewCount": 2, "nextPageToken": "n"},
             {"reviews": [row("b")], "totalReviewCount": 3}],
            [{"reviews": [row("a")], "totalReviewCount": 3, "nextPageToken": "n"},
             {"reviews": [row("b")], "totalReviewCount": 3, "nextPageToken": "n"}],
        ]:
            with self.assertRaises(g.ExportError):
                g.fetch_reviews(LOCATION, "token", Mock(side_effect=pages))

    def test_get_only_fixed_endpoint(self):
        opener = MagicMock()
        opener.open.return_value.__enter__.return_value.read.return_value = b'{"totalReviewCount":0}'
        with patch.object(g, "build_opener", return_value=opener):
            g.request_page(LOCATION, "dummy", "next&x=1")
        req = opener.open.call_args.args[0]
        self.assertEqual(req.get_method(), "GET")
        self.assertTrue(req.full_url.startswith("https://mybusiness.googleapis.com/v4/" + LOCATION + "/reviews?"))
        self.assertIn("pageToken=next%26x%3D1", req.full_url)
        self.assertEqual(req.get_header("Authorization"), "Bearer dummy")

    @unittest.skipUnless(os.name == "posix", "POSIX private permissions")
    def test_private_output_and_public_directory_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            output = root / "reviews.json"
            data = [{"rating": 5, "comment": "Example"}]
            g.write_private_export(output, data)
            self.assertEqual(json.loads(output.read_text()), data)
            self.assertEqual(stat.S_IMODE(output.stat().st_mode), 0o600)
            root.chmod(0o755)
            with self.assertRaises(g.ExportError):
                g.write_private_export(output, [])
            self.assertEqual(json.loads(output.read_text()), data)

    def test_git_export_rejected(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ".git").mkdir()
            with self.assertRaises(g.ExportError):
                g.write_private_export(root / "reviews.json", [])

    def test_unknown_rating_and_empty_token(self):
        with self.assertRaises(g.ExportError):
            g.request_page(LOCATION, "")
        with self.assertRaises(g.ExportError):
            g.fetch_reviews(LOCATION, "token", Mock(return_value={
                "totalReviewCount": 1, "reviews": [row("a", "ZERO")]}))


if __name__ == "__main__":
    unittest.main()
