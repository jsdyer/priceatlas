import json
from pathlib import Path
import sys
import unittest
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import grocery_watch as watch


class ChartTests(unittest.TestCase):
    def setUp(self):
        self.seed = json.loads(watch.SEED.read_text())
        self.csv = "month,captured_on,prices_through,city_slug,city,province,chain_key,chain,basket_total_cad,items_observed,items_estimated,city_result,in_lowest_group\n2027-01,2027-01-05,2027-01-02,halifax,Halifax,NS,a,Shop,287.43,48,2,too_close_to_call,true\n"

    def test_totals(self):
        row = watch.baskets(self.csv)[0]
        self.assertEqual(
            (row["cents"], row["through"], row["low"], row["estimated"]),
            (28743, "2027-01-02", True, 2),
        )
        for bad in [
            "",
            self.csv.replace(",48,", ",47,"),
            self.csv.replace("287.43", "-1"),
        ]:
            with self.assertRaises(ValueError):
                watch.baskets(bad)

    def test_weekly_release(self):
        text = '<tr><th><a href="/index/weekly/2026-03-16">Week</a> · Setup period</th><td>100.0</td><td>—</td><td>—</td></tr><tr><th><a href="/index/weekly/2026-03-30">Week</a></th><td>99.8</td><td>-1.0%</td><td>351,257</td></tr>'
        a, b = watch.releases(text)
        self.assertTrue(a["setup"])
        self.assertIsNone(a["items"])
        self.assertEqual((b["items"], b["change"]), (351257, "-1.0%"))
        for bad in ["<html>busy</html>", text + text, text.replace("99.8", "NaN")]:
            with self.assertRaises(ValueError):
                watch.releases(bad)

    @patch("builtins.print")
    def test_partial_failure_keeps_last_success_and_original_date(self, log):
        def first(url):
            if url == watch.SOURCES["week"]:
                return self.csv
            raise OSError("offline")

        prev = watch.update(self.seed, "2027-01-06", first)
        self.assertTrue(prev["index"]["fallback"])
        self.assertFalse(prev["week"]["fallback"])
        result = watch.update(
            self.seed,
            "2027-01-13",
            lambda url: json.dumps(prev) if url.endswith(".json") else "blocked",
        )
        self.assertTrue(result["week"]["fallback"])
        self.assertEqual(result["week"]["accessed"], "2027-01-06")
        self.assertEqual(watch.latest(result["week"]), "2027-01-05")
