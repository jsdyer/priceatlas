"""Import the March 2018 columns of the September 2018 Nunavut basket workbook."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import re

from import_nunavut import ROOT, REGIONS, cents, CREDIT, TERMS

SOURCE = "https://www.gov.nu.ca/sites/default/files/documents/2022-11/2018-2017_nunavut_food_price_survey_-_comparison_of_24_select_food_items_basket.xlsx"
ALIASES = {"Cape Dorset": "Kinngait", "Hall Beach": "Sanirajak", "Baffin": "Qikiqtaaluk"}


def name_for(value):
    name = value.strip().removesuffix(" Average")
    return ALIASES.get(name, name)


def amount(value):
    # Two published Kivalliq prices are decimal-comma text, not missing cells.
    if isinstance(value, str) and re.fullmatch(r"\d+,\d\d", value):
        value = value.replace(",", ".")
    if value == "…":
        return None
    return cents(value)


def extract(tables):
    summary = tables["Food Basket Comparisons"]
    if summary[2][1] != 2018 or summary[3][1] != "Cost of Food Basket":
        raise ValueError("Unexpected 2018 summary columns")
    totals = {}
    for label, value, *_ in summary[5:36]:
        if not label and value is None:
            continue
        name = name_for(label)
        if name in totals or not amount(value):
            raise ValueError("Duplicate or empty summary total")
        totals[name] = amount(value)
    products, places = [], {}
    for region in REGIONS:
        rows = tables[region + " Food Basket"]
        if tuple(rows[1][:2]) != ("Item", "Size") or rows[29][0] != "Total Cost of Food Basket":
            raise ValueError("Unexpected regional table")
        packages = [{"name": re.sub(r"(?<=\D)6$", "", r[0].strip()), "unit": r[1].strip()}
                    for r in rows[4:28]]
        if len({p["name"] for p in packages}) != 24 or (products and products != packages):
            raise ValueError("Duplicate or inconsistent regional package labels")
        products = packages
        for col, label in enumerate(rows[1][2:], 2):
            if not label:
                continue
            if rows[2][col + 1] != "Mar-2018":
                raise ValueError("Expected March 2018 in second column for " + label)
            name = name_for(label)
            kind = "territory" if name == "Nunavut" else "region" if name == region else "community"
            place = {"type": kind, "region": None if kind == "territory" else region,
                     "sourceLabel": label, "basket": totals[name],
                     "prices": [amount(r[col + 1]) for r in rows[4:28]]}
            for i, price in enumerate(place["prices"]):
                if price == 0:
                    if (name, packages[i]["name"]) not in {("Iqaluit", "Canned Baked Beans"),
                                                            ("Sanirajak", "Bananas")}:
                        raise ValueError("Unreviewed zero price")
                    place["prices"][i] = None
                    place["zeroItem"] = packages[i]["name"]
            detail = amount(rows[29][col + 1])
            if detail != totals[name]:
                if (name, detail, totals[name]) != ("Kitikmeot", 17961, 18115):
                    raise ValueError("Unreviewed summary difference for " + name)
                place["detailBasket"] = detail
            if name in places and (kind != "territory" or places[name] != place):
                raise ValueError("Duplicate place or inconsistent territorial average")
            places[name] = place
    if len(places) != 29 or set(places) != set(totals):
        raise ValueError("Incomplete survey coverage")
    return {"period": "2018-03", "credit": CREDIT, "terms": TERMS, "source": SOURCE, "products": products, "places": places}


def import_workbook(path):
    import openpyxl
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        result = extract({sheet.title: list(sheet.values) for sheet in book})
    finally:
        book.close()
    result["sha256"] = sha256(path.read_bytes()).hexdigest()
    return result


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook", type=Path)
    result = import_workbook(parser.parse_args().workbook)
    (ROOT / "data/nunavut-2018.json").write_text(json.dumps(result, ensure_ascii=False, indent=2) + "\n")
