import csv
import json
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from xml.etree import ElementTree as ET

sys.path.insert(0, str(Path(__file__).resolve().parents[1]/"scripts"))
from nunavut_guides import DATA, ROUTE, difference, slug, write_nunavut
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
            self.assertEqual(len(set(locations)), 26)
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
