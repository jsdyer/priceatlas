"""Check each archived area's rounded amounts, units, coverage and provenance."""
import csv
from copy import deepcopy
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import import_nunavut_archive as archive
from nunavut_archive import ARCHIVE, FILE, WARNINGS
from nunavut_guides import BASE, PREVIOUS, ROUTE, write_nunavut


class NunavutArchiveTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.archive = json.loads(archive.DATA.read_text())
        cls.reference = json.loads(PREVIOUS.read_text())

    def test_coverage_and_discrepancies(self):
        archive.validate(self.archive, self.reference)
        years = self.archive["years"]
        self.assertEqual(list(years), list(map(str, range(2013, 2019))))
        self.assertEqual([len(y["places"]) for y in years.values()], [11] + [29] * 5)
        self.assertEqual(years["2013"]["places"]["Iqaluit"]["prices"][2], 416)
        self.assertNotIn("Naujaat", years["2013"]["places"])
        self.assertEqual(years["2014"]["places"]["Naujaat"]["label"], "Repulse Bay")
        self.assertEqual(years["2017"]["places"]["Nunavut"]["basket"], 17101)
        for (year, area), (summary, detail) in archive.DETAIL.items():
            row = years[str(year)]["places"][area]
            self.assertEqual((row["basket"], row["detailBasket"]), (summary, detail))
            self.assertIn((year, area), WARNINGS)
        self.assertEqual(archive.observed(6.1049999999999995), 611)
        self.assertEqual(archive.observed("5,14"), 514)

    def test_detects_changes_before_build(self):
        for change in [
            lambda d: d["years"].pop("2016"),
            lambda d: d["years"]["2014"].update(source="2014"),
            lambda d: d["years"]["2017"]["places"]["Qikiqtarjuaq"].pop("detailBasket"),
            lambda d: d["years"]["2018"]["places"]["Iqaluit"]["prices"].__setitem__(8, 0),
            lambda d: d["years"]["2017"]["places"]["Iqaluit"].update(column="AA"),
            lambda d: d["sources"]["2014"].update(sha256="wrong"),
        ]:
            changed = deepcopy(self.archive)
            change(changed)
            with self.assertRaises(ValueError):
                archive.validate(changed, self.reference)

    def test_every_price_and_cell_in_export(self):
        with TemporaryDirectory() as temp:
            stage = Path(temp)
            urls = write_nunavut(stage)
            self.assertIn(BASE + ROUTE + ARCHIVE, urls)
            for html in (stage / ROUTE).rglob("index.html"):
                content = html.read_text()
                self.assertIn(archive.CREDIT, content)
                self.assertIn(archive.TERMS, content)
                self.assertIn(ARCHIVE, content)
            for path in (stage / ROUTE).rglob("*.csv"):
                with path.open() as f:
                    for row in csv.DictReader(f):
                        self.assertEqual(row["copyright"], archive.CREDIT)
                        self.assertEqual(row["terms"], archive.TERMS)
            with (stage / ROUTE / ARCHIVE / FILE).open() as f:
                rows = list(csv.DictReader(f))
        self.assertEqual(len(rows), 3900)
        self.assertEqual(len({(r["survey_month"], r["geography"], r["measure"]) for r in rows}), 3900)
        missing = set()
        products = self.reference["products"]
        index = {p["name"]: i for i, p in enumerate(products)}
        for row in rows:
            stamp = row["survey_month"]
            self.assertTrue(stamp.endswith("-03"))
            year = int(stamp[:4])
            edition = self.archive["years"][stamp[:4]]
            area, measure = row["geography"], row["measure"]
            data = edition["places"][area]
            source = self.archive["sources"][edition["source"]]
            self.assertEqual(row["source_workbook"], source["workbook"])
            self.assertEqual(row["workbook_sha256"], source["sha256"])
            self.assertEqual(row["media_url"], source["media"])
            self.assertEqual(row["workbook_prepared"], source["prepared"])
            self.assertEqual(row["retrieved"], self.archive["retrieved"])
            self.assertEqual(row["source_note"], WARNINGS.get((year, area), ""))
            if measure == "Published basket total":
                label, cell = data["summaryLabel"], data["summaryCell"]
                price, size, sheet = data["basket"], "24 items", "Food Basket Comparisons"
            else:
                i = index[measure]
                price, sheet = data["prices"][i], data["sheet"]
                label, cell = data["label"], data["column"] + str(i + 5)
                size = "per Unit" if measure == "Frozen Pizza" and year <= 2016 else products[i]["unit"]
            self.assertEqual((row["source_label"], row["sheet"], row["cell"]), (label, sheet, cell))
            self.assertEqual(row["survey_size"], size)
            self.assertEqual(row["price_cad"], "" if price is None else f"{price/100:.2f}")
            if not row["price_cad"]:
                missing.add((year, area, measure))
        self.assertEqual(missing, {(2018, "Iqaluit", "Canned Baked Beans"), (2018, "Sanirajak", "Bananas")})
