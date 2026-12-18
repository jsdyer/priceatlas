import csv
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
from nunavut_guides import DATA, ROUTE, difference, slug, write_nunavut, HISTORY, PREVIOUS, EXPORT, compare_editions
from import_nunavut_2018 import amount, extract, name_for
from grocery_guides import write_guides


class NunavutTests(unittest.TestCase):
    def test_every_community_and_export_has_its_published_figures(self):
        data = json.loads(DATA.read_text())
        communities = [n for n,r in data["places"].items() if r["type"] == "community"]
        self.assertEqual(len(communities), 25)
        self.assertEqual(len(data["products"]), 24)
        self.assertEqual(data["places"]["Iqaluit"]["basket"], 20043)
        self.assertEqual(data["places"]["Arviat"]["basket"], 17245)
        self.assertEqual(data["places"]["Nunavut"]["basket"], 19795)
        with TemporaryDirectory() as temp:
            out = Path(temp)
            urls = write_nunavut(out)
            write_guides(out, {"products":[]}, urls)
            locations = [v.text for v in ET.parse(out/"sitemap.xml").findall(".//{*}loc")]
            self.assertEqual(len(set(locations)), 26 + 29 + 1)
            directory = (out/ROUTE/"index.html").read_text()
            self.assertIn("Nunavut Food Price Survey", directory)
            self.assertIn("$71.85 more", directory)
            self.assertIn("?a=Clyde+River&amp;b=Resolute#compare", directory)
            self.assertEqual(directory.count('class="survey-bar"'), len(communities))
            for name in communities:
                url = "https://coolcode.ca/priceatlas/"+ROUTE+slug(name)+"/"
                html = (out/ROUTE/slug(name)/"index.html").read_text()
                if name == "Arctic Bay":
                    self.assertIn("8 cost less", html)
                    self.assertIn("16 cost more", html)
                    self.assertIn("$199.44", html)
                if name == "Iqaluit":
                    self.assertIn("$2.48 above the Nunavut figure", html)
                    self.assertIn("../#community-baskets", html)
                self.assertIn(url, locations)
                self.assertIn(f'rel="canonical" href="{url}"',html)
                self.assertIn(f'${data["places"][name]["basket"]/100:.2f}',html)
                self.assertIn('Eggs, Large · 12 Eggs',html)
            with (out/ROUTE/"nunavut-prices-march-2025.csv").open() as csv_file:
                rows = list(csv.DictReader(csv_file))
            self.assertEqual(len(rows), 29*25)
            for record in rows:
                place = data["places"][record["geography"]]
                self.assertEqual(record["survey_month"],"2025-03")
                self.assertEqual(record["source_workbook"],data["source"])
                if record["measure"] == "Published basket total":
                    cents = place["basket"]
                else:
                    index = next(i for i, p in enumerate(data["products"]) if p["name"]==record["measure"])
                    self.assertEqual(record["survey_size"],data["products"][index]["unit"])
                    cents = place["prices"][index]
                self.assertEqual(record["price_cad"], "" if cents is None else f"{cents/100:.2f}")
        self.assertEqual(difference(20043,17245),"+$27.98")
        self.assertEqual(difference(17245,20043),"−$27.98")
        self.assertEqual(difference(None,17245),"Unavailable")

    def test_both_editions_every_area_and_export(self):
        earlier, revised = json.loads(PREVIOUS.read_text()), json.loads(DATA.read_text())
        self.assertEqual(earlier["sha256"], "45194c5f12db0e6de4839c11e3ebdfe97ee637648f3c50d1214a18d2f8a305a9")
        self.assertEqual(earlier["places"]["Arviat"]["prices"][9], 337)
        self.assertEqual(earlier["places"]["Baker Lake"]["prices"][7], 514)
        self.assertEqual(earlier["places"]["Kinngait"]["basket"], 19922)
        self.assertEqual(earlier["places"]["Nunavut"]["basket"], 17413)
        with TemporaryDirectory() as temp:
            out = Path(temp)
            urls = write_nunavut(out)
            root = out / ROUTE / HISTORY
            names = set()
            for name, place in earlier["places"].items():
                path = "" if name == "Nunavut" else slug(name) + "/"
                url = "https://coolcode.ca/priceatlas/" + ROUTE + HISTORY + path
                html = (root / path / "index.html").read_text()
                self.assertIn(url, urls)
                self.assertIn(f'rel="canonical" href="{url}"', html)
                self.assertIn("new baseline", html)
                self.assertIn(place["sourceLabel"], html)
                self.assertIn(earlier["source"], html)
                self.assertIn(revised["source"], html)
                self.assertIn(f'${place["basket"]/100:.2f}', html)
                self.assertEqual(html.count('<tr id="item-'), 24)
                if "edition-warning" in html:
                    names.add(name)
            self.assertEqual(names, {"Arviat", "Baker Lake", "Kitikmeot", "Sanirajak", "Iqaluit",
                                     "Cambridge Bay", "Gjoa Haven", "Kugaaruk", "Kugluktuk", "Taloyoak"})
            self.assertIn("$179.61", (root / "kitikmeot/index.html").read_text())
            self.assertIn("$181.15", (root / "kitikmeot/index.html").read_text())
            with (root / EXPORT).open() as f:
                records = list(csv.DictReader(f))
            self.assertEqual(len(records), 29*25)
            self.assertEqual(len({(r["geography"],r["measure"]) for r in records}), 29*25)
            missing = []
            for record in records:
                name, item = record["geography"], record["measure"]
                self.assertIn("new baseline", record["comparison_limit"])
                self.assertEqual(record["2018_workbook"], earlier["source"])
                self.assertEqual(record["2025_workbook"], revised["source"])
                def stored(data):
                    place = data["places"][name]
                    if item == "Published basket total":
                        return place["basket"]
                    product = {"name":item, "unit":record["survey_size"]}
                    return place["prices"][data["products"].index(product)]
                old, new = stored(earlier), stored(revised)
                self.assertEqual(record["march_2025_cad"], f"{new/100:.2f}")
                if old is None:
                    missing.append((name,item))
                    self.assertEqual(record["march_2018_cad"], "")
                    self.assertEqual(record["2025_minus_2018_cad"], "")
                    self.assertIn("zero", record["basket_note"])
                else:
                    self.assertEqual(record["march_2018_cad"], f"{old/100:.2f}")
                    self.assertEqual(record["2025_minus_2018_cad"], f"{(new-old)/100:.2f}")
            self.assertEqual(missing, [("Iqaluit","Canned Baked Beans"),("Sanirajak","Bananas")])

    def test_reordered_missing_or_changed_packages(self):
        earlier, revised = json.loads(PREVIOUS.read_text()), json.loads(DATA.read_text())
        pairs = compare_editions(earlier, revised)
        earlier["products"].reverse()
        for place in earlier["places"].values():
            place["prices"].reverse()
        self.assertEqual(compare_editions(earlier, revised), pairs)
        earlier["products"][1]["unit"] = "1kg"
        with self.assertRaisesRegex(ValueError, "size"):
            compare_editions(earlier, revised)
        earlier = json.loads(PREVIOUS.read_text())
        earlier["places"]["Iqaluit"]["prices"].pop()
        with self.assertRaisesRegex(ValueError, "Incomplete"):
            compare_editions(earlier, revised)
        earlier["places"].pop("Iqaluit")
        with self.assertRaisesRegex(ValueError, "geographies"):
            compare_editions(earlier, revised)

    def test_historical_labels_and_source_formats(self):
        self.assertEqual(name_for("Hall Beach"), "Sanirajak")
        self.assertEqual(name_for("Cape Dorset"), "Kinngait")
        self.assertEqual(name_for("Baffin Average"), "Qikiqtaaluk")
        self.assertEqual(amount("3,37"), 337)
        self.assertEqual(amount("5,14"), 514)
        self.assertIsNone(amount("…"))
        summary = [[None]*4 for _ in range(36)]
        summary[2][1], summary[3][1] = 2017, "Cost of Food Basket"
        with self.assertRaisesRegex(ValueError, "2018 summary"):
            extract({"Food Basket Comparisons":summary})

    def test_prior_import_uses_only_march_2018_even_when_columns_move(self):
        prior = json.loads(PREVIOUS.read_text())
        summary = [[None]*4 for _ in range(36)]
        summary[2][1], summary[3][1] = 2018, "Cost of Food Basket"
        for i, (name, place) in enumerate(prior["places"].items(), 5):
            label = name + " Average" if place["type"] != "community" else place["sourceLabel"]
            summary[i][:2] = label, place["basket"] / 100
        sheets = {"Food Basket Comparisons": summary}
        for region in ("Qikiqtaaluk", "Kivalliq", "Kitikmeot"):
            group = [p for p in prior["places"].values() if p["region"] in (None, region)]
            rows = [[None] * (2+2*len(group)) for _ in range(30)]
            rows[1][:2] = ["Item", "Size"]
            rows[29][0] = "Total Cost of Food Basket"
            for i, product in enumerate(prior["products"], 4):
                rows[i][:2] = [product["name"], product["unit"]]
            for j, place in enumerate(reversed(group)):
                col = 2*j + 2
                rows[1][col] = place["sourceLabel"]
                rows[2][col:col+2] = ["Mar 2017", "Mar-2018"]
                rows[29][col+1] = place.get("detailBasket", place["basket"])/100
                for i, value in enumerate(place["prices"], 4):
                    rows[i][col:col+2] = [999, (value or 0)/100]
            sheets[region+" Food Basket"] = rows
        self.assertEqual(extract(sheets)["places"], prior["places"])
        sheets["Qikiqtaaluk Food Basket"][2][3] = "Mar 2017"
        with self.assertRaisesRegex(ValueError, "March 2018"):
            extract(sheets)
