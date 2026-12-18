"""Import the revised March 2025 Government of Nunavut workbook. Requires openpyxl."""
import argparse
from decimal import Decimal, ROUND_HALF_UP
from hashlib import sha256
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
CREDIT = "Copyright © Government of Nunavut"
TERMS = "https://www.gov.nu.ca/en/copyright"
REGIONS = ("Qikiqtaaluk", "Kivalliq", "Kitikmeot")
SOURCE = "https://www.gov.nu.ca/sites/default/files/documents/2026-08/2025-_Nunavut_Food_Price_Survey-24_Select_Food_Basket_Items_-Revised.xlsx"
REPORT = "https://www.gov.nu.ca/sites/default/files/documents/2026-08/2025_Nunavut_Food_Price_Survey_Report-Nunavummit_Kiglisiniartiit-Revised_.pdf"


def cents(value):
    if value is None or isinstance(value, str) and value.strip() in ("", "..."):
        return None
    amount = Decimal(str(value))
    if not amount.is_finite() or amount < 0:
        raise ValueError("Unexpected survey amount")
    return int((amount * 100).quantize(Decimal(1), rounding=ROUND_HALF_UP))


def import_workbook(path):
    import openpyxl
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    summary = list(book["Food Basket - Community Summary"].values)
    totals = {row[0].removesuffix(" Average").strip(): cents(row[1]) for row in summary
              if isinstance(row[0],str) and isinstance(row[1],(float,int))}
    territory = list(book["Nunavut Basket"].values)
    if tuple(territory[1][:5]) != ("Item", *(r+" Average" for r in REGIONS), "Nunavut Average"):
        raise ValueError("Unexpected territorial table")
    names = [row[0].strip() for row in territory[2:26]]
    if len(set(names)) != 24 or territory[27][0].strip() != "Total Basket Price":
        raise ValueError("Unexpected basket item list")
    places = {}
    products = []
    for offset, region in enumerate(REGIONS,1):
        rows = list(book[region+" Food Basket"].values)
        headers = [str(value).strip() for value in rows[1] if value is not None]
        if headers[:2] != ["Item","Size"] or not headers[-1].endswith(" Average"):
            raise ValueError("Unexpected community columns")
        by_name = {row[0].strip(): row for row in rows if isinstance(row[0],str) and row[0].strip() in names}
        units = [by_name[name][1].strip() for name in names]
        items = [{"name": re.sub(r"(?<=\D)6$", "", name), "unit": size} for name, size in zip(names,units)]
        if products and items != products:
            raise ValueError("Regional table uses different packages")
        products = items
        detail_rows = [row for row in rows if row[0] == "Total Cost of Food Basket"]
        if region == "Kitikmeot" and len(detail_rows) != 1:
            raise ValueError("Recheck Kitikmeot regional sheet totals against the summary")
        for index, name in enumerate(headers[2:-1],2):
            if name in places:
                raise ValueError("Duplicate community")
            places[name] = {"type":"community", "region":region, "basket":totals[name],
                            "prices":[cents(by_name[item][index]) for item in names]}
            if detail_rows and cents(detail_rows[0][index]) != totals[name]:
                places[name]["detailBasket"] = cents(detail_rows[0][index])
        places[region] = {"type":"region", "region":region, "basket":totals[region],
                          "prices":[cents(row[offset]) for row in territory[2:26]]}
    places["Nunavut"] = {"type":"territory","region":None,"basket":totals["Nunavut"],
                         "prices":[cents(row[4]) for row in territory[2:26]]}
    if len(places) != 29 or set(places) != set(totals):
        raise ValueError("Incomplete community, regional or territorial coverage")
    return {"period":"2025-03","credit":CREDIT,"terms":TERMS,"source":SOURCE,"report":REPORT,"sha256":sha256(path.read_bytes()).hexdigest(),
            "products":products,"places":places}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("workbook",type=Path)
    args = parser.parse_args()
    result = import_workbook(args.workbook)
    (ROOT/"data/nunavut-2025.json").write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n")
