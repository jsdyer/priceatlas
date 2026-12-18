"""Read paired Government of Nunavut workbooks by date, preserving the source coordinates."""
import argparse
import json
from hashlib import sha256
from pathlib import Path
import re

from import_nunavut import ROOT, CREDIT, TERMS, cents
from import_nunavut_2018 import amount, name_for

DATA = ROOT / "data/nunavut-archive.json"
SUMMARY = "Food Basket Comparisons"
ORIGIN = "https://www.gov.nu.ca/sites/default/files/documents/2022-11/"
# End year, preparation date, media reference, file name, workbook digest.
SOURCES = {
    2014: ("2015-10-01", 1950, "2014-2013_nunavut_food_price_survey_comparison_of_24_select_food_items_basket_5.xlsx",
           "be74464761ea2251d534199460249486b204a9aeef03ec00f03c9c2f918deeee"),
    2015: ("2015-10-01", 1945, "2015-2014_nunavut_food_price_survey_comparison_of_24_select_food_items_basket_5.xlsx",
           "f1ff9e26cdfeb630f1bb9c5f5832bda75f7c9a976ce794a37b6b300596013a27"),
    2016: ("2016-07-21", 1937, "2016-2015_nunavut_food_price_survey_comparison_of_24_select_food_items_basket_1.xlsx",
           "e6b037a982bd69344e4f95311636e3c8086dfe2b39e29aa432ad779999d8c875"),
    2018: ("2018-09-20", 1927, "2018-2017_nunavut_food_price_survey_-_comparison_of_24_select_food_items_basket.xlsx",
           "45194c5f12db0e6de4839c11e3ebdfe97ee637648f3c50d1214a18d2f8a305a9"),
}
YEARS = tuple(range(2013, 2019))
PILOT = {"Igloolik", "Iqaluit", "Pangnirtung", "Arctic Bay", "Pond Inlet", "Arviat", "Baker Lake",
         "Rankin Inlet", "Gjoa Haven", "Kugluktuk", "Nunavut"}
DETAIL = {(2017, "Qikiqtarjuaq"): (18004, 17442), (2018, "Kitikmeot"): (18115, 17961)}
ZEROES = {(2018, "Iqaluit", "Canned Baked Beans"), (2018, "Sanirajak", "Bananas")}


def require(ok, message):
    if not ok:
        raise ValueError("Nunavut archive · " + message)


def canonical(label):
    return "Naujaat" if label == "Repulse Bay" else name_for(label)


def sources():
    return {str(y): {"prepared": stamp, "media": f"https://www.gov.nu.ca/en/media/{ref}",
                     "workbook": ORIGIN + filename, "sha256": digest}
            for y, (stamp, ref, filename, digest) in SOURCES.items()}


def unit(product, year):
    if product["name"] == "Frozen Pizza" and year <= 2016:
        return "per Unit"
    return product["unit"]


def observed(value):
    # Normalize spreadsheet floating point noise at half a cent before rounding to CAD.
    return cents(format(value, ".15g")) if isinstance(value, float) else amount(value)


def collect(tables, end, reference):
    """Read the two summary columns and both labelled columns per place, regardless of their order."""
    from openpyxl.utils import get_column_letter
    summary = tables[SUMMARY]
    columns = {summary[2][i]: i for i in (1, 3)}
    require(set(columns) == {end-1, end} and all(summary[3][i] == "Cost of Food Basket" for i in columns.values()),
            "unexpected summary dates")
    totals = {}
    places = PILOT if end == 2014 else set(reference["places"])
    for number, row in enumerate(summary[5:36], 6):
        if not isinstance(row[1], (int, float)):
            continue
        name = canonical(row[0])
        require(name in places and name not in totals, "unknown or repeated area")
        totals[name] = (number, row)
    require(totals.keys() == places, "missing summary area")
    found = {year: {} for year in columns}
    for sheet, rows in tables.items():
        if sheet == SUMMARY:
            continue
        require(tuple(rows[1][:2]) == ("Item", "Size") and rows[29][0] == "Total Cost of Food Basket",
                "unexpected detail sheet")
        names = [re.sub(r"(?<=\D)6$", "", r[0].strip()) for r in rows[4:28]]
        products = reference["products"]
        require([p["name"] for p in products] == names and
                [unit(p, end) for p in products] == [r[1].strip() for r in rows[4:28]], "changed package labels")
        for c, label in enumerate(rows[1][2:], 2):
            if not label:
                continue
            name = canonical(label)
            summary_number, summary_row = totals[name]
            date_cols = {}
            for j in (c, c + 1):
                match = re.fullmatch(r"Mar[- ](\d{4})", str(rows[2][j]))
                require(match, "missing March label")
                date_cols[int(match[1])] = j
            require(date_cols.keys() == columns.keys(), "repeated or unmatched dates")
            for year, col in date_cols.items():
                summary_col = columns[year]
                basket = observed(summary_row[summary_col])
                detail = observed(rows[29][col])
                require((basket, detail) == DETAIL.get((year, name), (basket, basket)), "unreviewed worksheet discrepancy")
                prices = []
                for r, item in zip(rows[4:28], names, strict=True):
                    value = observed(r[col])
                    if (year, name, item) in ZEROES:
                        require(value == 0, "changed zero marker")
                        value = None
                    else:
                        require(value and value > 0, "empty or zero item")
                    prices.append(value)
                entry = dict(label=label, summaryLabel=summary_row[0],
                             summaryCell=get_column_letter(summary_col + 1) + str(summary_number),
                             sheet=sheet, column=get_column_letter(col + 1), basket=basket, prices=prices)
                if detail != basket:
                    entry["detailBasket"] = detail
                previous = found[year].setdefault(name, entry)
                require(previous is entry or (name == "Nunavut" and previous["prices"] == prices),
                        "repeated community or inconsistent territory")
    for records in found.values():
        require(records.keys() == places, "incomplete regional data")
    return found


def validate(data, reference):
    require(data["sources"] == sources() and data["credit"] == CREDIT and data["terms"] == TERMS,
            "source changed")
    years = data["years"]
    require(set(years) == set(map(str, YEARS)), "missing or extra edition")
    for y in YEARS:
        edition = years[str(y)]
        require(edition["source"] == str({2013: 2014, 2014: 2015, 2015: 2016, 2016: 2016, 2017: 2018, 2018: 2018}[y]),
                "unexpected workbook")
        entries = edition["places"]
        require(entries.keys() == (PILOT if y == 2013 else set(reference["places"])), "unexpected coverage")
        for name, row in entries.items():
            require(canonical(row["label"]) == canonical(row["summaryLabel"]) == name, "label mismatch")
            basket = row["basket"]
            detail = row.get("detailBasket", basket)
            require(type(basket) is int and basket > 0 and (basket, detail) == DETAIL.get((y, name), (basket, basket)),
                    "bad total")
            require(len(row["prices"]) == 24, "missing package")
            for p, v in zip(reference["products"], row["prices"], strict=True):
                require(v is None if (y, name, p["name"]) in ZEROES else type(v) is int and v > 0,
                        "invalid package amount")
            if y == 2018:
                old = reference["places"][name]
                require((basket, row["prices"]) == (old["basket"], old["prices"]), "2018 reference differs")
            elif abs(sum(row["prices"])-detail) > 12:
                raise ValueError("Check detail sheet rounding")
    require([years[str(y)]["places"]["Nunavut"]["basket"] for y in YEARS] == [15566, 15735, 16531, 17290, 17101, 17413],
            "unexpected territorial total")
    require(sha256(json.dumps(data, sort_keys=True).encode()).hexdigest() == REVIEWED, "check reviewed values")


def assemble(directory):
    import openpyxl
    reference = json.loads((ROOT/"data/nunavut-2018.json").read_text())
    data = {"credit": CREDIT, "terms": TERMS, "retrieved": "2026-12-18", "sources": sources(), "years": {}}
    for y, (_, _, filename, digest) in SOURCES.items():
        path = directory/filename
        require(sha256(path.read_bytes()).hexdigest() == digest, "review workbook changes before import")
        book = openpyxl.load_workbook(path, read_only=True, data_only=True, keep_links=False)
        try:
            tables = {s.title: list(s.values) for s in book if s.sheet_state == "visible"}
        finally:
            book.close()
        for year, records in collect(tables, y, reference).items():
            previous = data["years"].get(str(year))
            if previous:
                for name, prior in previous["places"].items():
                    require(all(prior[k] == records[name][k] for k in ["prices", "basket"]),
                            "unreviewed change between workbooks")
            data["years"][str(year)] = {"source": str(y), "places": records}
    validate(data, reference)
    return data


REVIEWED = "22248a1727e8fd5241e8e6f1505e88f1a6c4323c04a1adf188b83ca77ed798a3"


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("directory", type=Path)
    result = assemble(parser.parse_args().directory)
    DATA.write_text(json.dumps(result, ensure_ascii=False, sort_keys=True, separators=(",", ":")) + "\n", encoding="utf-8")
